// ============================================
// generate-treatment-alternative
// Generates 2-3 alternative supplement/medication
// options for treatment negotiation.
// Called on-demand when user declines an item.
// ============================================

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { callOpenRouter, getModelJsonInstruction } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";
import { buildFullPatientBodyContext } from "../_shared/build-patient-context.ts";

// ========== CORS ==========
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-region",
};

function corsJson(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function corsError(message: string, status = 500): Response {
  return corsJson({ error: message }, status);
}

// ========== CONFIG ==========
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const SINGLE_MODEL = "anthropic/claude-sonnet-5"; // Cheaper/faster for alternatives

// ========== DECLINE REASON CONTEXT ==========
const DECLINE_REASON_CONTEXT: Record<string, string> = {
  too_expensive: "The patient declined this because it is too expensive. Generate CHEAPER alternatives with lower-cost Indian brands. Prioritize affordability.",
  not_practical: "The patient declined because it does not fit their schedule or lifestyle. Generate alternatives that are simpler to follow — fewer doses, easier timing, or more convenient forms.",
  medical_limitation: "The patient has a medical or physical limitation that prevents them from using this. Generate alternatives that avoid common contraindications and offer different mechanisms of action.",
  already_tried: "The patient has already tried this and it did not work for them. Generate alternatives with DIFFERENT active ingredients or mechanisms. Do NOT suggest the same compound in a different brand.",
  dietary_cultural: "The patient has dietary or cultural restrictions. Generate vegetarian/vegan alternatives, avoid gelatin capsules, and respect cultural food preferences (e.g., no beef-derived supplements for Hindu patients).",
  other: "The patient declined for personal reasons. Generate varied alternatives with different approaches.",
};

// ========== MAIN ==========
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }

  const startTime = Date.now();

  try {
    const body = await req.json();
    const { treatment_plan_id, finding_name, original_item, item_type, decline_reason, profile_id } = body;

    if (!treatment_plan_id || !finding_name || !original_item || !item_type) {
      return corsError("Missing required fields: treatment_plan_id, finding_name, original_item, item_type", 400);
    }

    if (!["supplement", "medication"].includes(item_type)) {
      return corsError("item_type must be 'supplement' or 'medication'", 400);
    }

    console.log(`[generate-treatment-alternative] Finding: ${finding_name}, Type: ${item_type}, Reason: ${decline_reason ?? "none"}`);

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Load treatment plan for context
    const { data: plan, error: planError } = await supabase
      .from("treatment_plans")
      .select("user_id, tier_assessments, specialist_recommendations")
      .eq("id", treatment_plan_id)
      .single();

    if (planError || !plan) return corsError("Treatment plan not found", 404);

    // Resolve effective profile for multi-profile data isolation
    let effectiveProfileId = profile_id || '';
    if (!effectiveProfileId && plan.user_id) {
      const { data: defaultProfile } = await supabase
        .from('health_profiles')
        .select('id')
        .eq('auth_user_id', plan.user_id)
        .eq('is_default', true)
        .maybeSingle();
      effectiveProfileId = defaultProfile?.id || '';
    }

    // Build full patient context for better alternatives
    const fullPatientContext = await buildFullPatientBodyContext(supabase, plan.user_id, effectiveProfileId).catch(() => "");

    // Find the tier assessment for this finding
    const tierAssessment = (plan.tier_assessments ?? []).find(
      (a: any) => a.finding === finding_name
    );

    // Build decline context
    const reasonContext = decline_reason
      ? (DECLINE_REASON_CONTEXT[decline_reason] ?? DECLINE_REASON_CONTEXT["other"])
      : "Generate varied alternatives with different approaches.";

    const systemPrompt = `You are a treatment specialist at DocAway, a PREVENTIVE health platform in India. A patient has DECLINED a ${item_type} recommendation and needs alternatives.

${reasonContext}

Important:
- Generate 2-3 alternatives, NOT the original item
- Each alternative must be a genuinely different option (different active ingredient or mechanism)
- Include Indian brand names and costs in INR
- Match the same JSON structure as the original ${item_type}
- Be practical and evidence-based

${getModelJsonInstruction(SINGLE_MODEL)}`;

    const originalJson = JSON.stringify(original_item, null, 2);

    let outputSchema: string;
    if (item_type === "supplement") {
      outputSchema = `{
  "alternatives": [
    {
      "name": "Indian brand name",
      "generic": "Generic compound name",
      "dosage": "Exact dosage",
      "timing": "When to take",
      "duration": "How long to take",
      "expected_improvement": "Expected improvement",
      "evidence": "Evidence level",
      "indian_brands": ["Brand1", "Brand2"],
      "approx_monthly_cost": "Rs 400"
    }
  ]
}`;
    } else {
      outputSchema = `{
  "alternatives": [
    {
      "name": "Medication name (Indian brand)",
      "generic": "Generic drug name",
      "dosage": "Dosage",
      "timing": "When to take",
      "note": "Important notes"
    }
  ]
}`;
    }

    const userPrompt = `Generate 2-3 alternative ${item_type}s for this finding.

FINDING: ${finding_name}
${tierAssessment ? `TIER: ${tierAssessment.tier}\nCURRENT VALUE: ${tierAssessment.current_value} ${tierAssessment.unit}\nNORMAL RANGE: ${tierAssessment.normal_range}` : ""}

DECLINED ${item_type.toUpperCase()}:
${originalJson}

${decline_reason ? `DECLINE REASON: ${decline_reason}` : ""}
${fullPatientContext ? `\nPATIENT CONTEXT:\n${fullPatientContext}` : ""}

Return ONLY this JSON:
${outputSchema}`;

    const result = await callOpenRouter({
      model: SINGLE_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.4,
      max_tokens: 1500,
      timeout_ms: 30_000,
      user_id: plan.user_id,
    });

    if (result.success && result.content) {
      const parsed = extractJSON<any>(result.content);
      if (parsed?.alternatives) {
        const elapsed = Math.round((Date.now() - startTime) / 1000);
        console.log(`[generate-treatment-alternative] Generated ${parsed.alternatives.length} alternatives in ${elapsed}s`);

        return corsJson({
          success: true,
          alternatives: parsed.alternatives,
          elapsed_seconds: elapsed,
        });
      } else {
        console.warn("[generate-treatment-alternative] Failed to parse response");
        return corsError("Failed to parse alternatives response", 500);
      }
    } else {
      console.error(`[generate-treatment-alternative] API failed: ${result.error}`);
      return corsError(`Alternative generation failed: ${result.error}`, 500);
    }
  } catch (err) {
    console.error("[generate-treatment-alternative] Fatal error:", err);
    return corsError(`Internal error: ${err instanceof Error ? err.message : String(err)}`);
  }
});
