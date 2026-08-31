// ============================================
// run-treatment-synthesis — Treatment Module Step 4
// Final CMO synthesis: unified treatment plan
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
const SINGLE_MODEL = "openai/gpt-5.6-sol";

// ========== MAIN ==========
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }

  const startTime = Date.now();

  try {
    const body = await req.json();
    const { treatment_plan_id, profile_id } = body;

    if (!treatment_plan_id) {
      return corsError("Missing treatment_plan_id", 400);
    }

    console.log(`[run-treatment-synthesis] Starting final synthesis for plan=${treatment_plan_id}`);
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Load treatment plan with all data
    const { data: plan, error: planError } = await supabase
      .from("treatment_plans")
      .select("*")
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

    const tierAssessments = plan.tier_assessments ?? [];
    const specialistRecs = plan.specialist_recommendations ?? [];
    const pharmacologistReview = plan.pharmacologist_review ?? {};

    if (tierAssessments.length === 0 || specialistRecs.length === 0) {
      return corsError("Incomplete data. Need tier assessments and specialist recommendations.", 400);
    }

    // Load current health score + body context in parallel
    let currentHealthScore = 0;
    const [healthScoreResult, bodyContext] = await Promise.all([
      plan.report_id
        ? supabase.from("diagnostic_reports").select("d2_cmo_summary").eq("id", plan.report_id).eq("profile_id", effectiveProfileId).single()
        : Promise.resolve({ data: null }),
      buildFullPatientBodyContext(supabase, plan.user_id, effectiveProfileId).catch(() => ""),
    ]);
    currentHealthScore = healthScoreResult?.data?.d2_cmo_summary?.health_score ?? 0;

    const systemPrompt = `You are the Chief Medical Officer at DocAway, creating the FINAL unified treatment plan for an Indian patient. Your plan must be comprehensive, practical, encouraging, and safety-reviewed.

You have:
1. Tier assessments — severity classification for each finding
2. Specialist recommendations — detailed treatment per finding
3. Pharmacologist review — safety check, interactions, timing schedule

Your job:
- Incorporate ALL pharmacologist modifications (safety takes priority)
- Order findings by priority (Tier 4 first, then 3, 2, 1)
- Create a unified daily supplement/medication schedule (resolving any timing conflicts)
- Write an encouraging, patient-friendly summary with Indian context
- Project realistic health score improvement based on compliance

IMPORTANT RULES:
- Tier 4 findings: ONLY doctor visit recommendations, no self-treatment
- Tier 3 findings: Include "Discuss with your doctor" disclaimer
- Supplements: Use Indian brand names and prices in INR
- Be realistic about timelines — most improvements take 2-3 months
- Monthly cost should be practical for middle-class Indian patients
- If body composition, wearable, and lifestyle diary data is available, use it to set MEASURABLE targets (e.g., "increase daily steps from 4000 to 7000", "improve sleep from 5.2 to 7 hours", "reduce visceral fat from 12 to below 10")
- Reference the patient's actual body composition numbers, daily health metrics, and lifestyle diary patterns when explaining WHY each lifestyle change matters
- If lifestyle diary shows specific patterns (late dinners, high chai, skipped breakfast, frequent outside food), address these directly with practical Indian-context recommendations

${getModelJsonInstruction(SINGLE_MODEL)}`;

    const userPrompt = `Create the final unified treatment plan.

CURRENT HEALTH SCORE: ${currentHealthScore}/100

TIER ASSESSMENTS:
${JSON.stringify(tierAssessments)}

SPECIALIST RECOMMENDATIONS:
${JSON.stringify(specialistRecs)}

PHARMACOLOGIST REVIEW:
${JSON.stringify(pharmacologistReview)}
${bodyContext ? `\nPATIENT BODY COMPOSITION, WEARABLE, LIFESTYLE & ADHERENCE DATA:\n${bodyContext}\n\nUse the above data to:\n1. Set specific, measurable lifestyle targets based on current metrics (e.g., "Increase steps from current 4000 avg to 7000/day")\n2. Reference body composition in your overall_summary (e.g., "Your visceral fat level of 12 is a key driver of your metabolic findings")\n3. Include wearable-based monitoring in retest_schedule (e.g., "Track daily steps and sleep via wearable — target 7000+ steps and 7+ hours sleep")\n4. Factor body composition into health_score_projection\n5. Address lifestyle diary patterns directly (e.g., "Your diary shows you skip breakfast 40% of the time — eating a protein-rich breakfast helps stabilize morning glucose")\n6. If chai consumption is high, mention separating iron supplements from chai by 2+ hours\n7. Reference adherence data in the final plan summary — highlight what the user is doing well and what needs attention\n8. If overall adherence is above 80%, commend consistency. If below 50%, simplify the plan and reduce total daily items\n` : ""}
Return ONLY this JSON:
{
  "overall_summary": "2-3 paragraph patient-friendly summary. Start positive, acknowledge findings, explain the plan is manageable. Use warm language. Mention Indian context where relevant.",
  "health_score_projection": {
    "current": ${currentHealthScore},
    "projected_3_months": 0,
    "projected_6_months": 0,
    "confidence": "moderate"
  },
  "findings_treated": [
    {
      "priority": 1,
      "finding": "Finding name",
      "tier": 2,
      "tier_label": "Supplementation",
      "current_value": "Value + unit",
      "target_value": "Target value + unit",
      "lifestyle": [
        {"action": "Specific action", "why": "Why it helps", "impact": "high/medium/low", "frequency": "daily/weekly"}
      ],
      "supplements": [
        {"name": "Brand name", "generic": "Generic name", "dosage": "Exact dose", "timing": "When", "duration": "How long", "monthly_cost": "Rs 500"}
      ],
      "medications": [],
      "retest": {"tests": ["Test names"], "after_months": 3, "what_to_check": "What to look for"},
      "safety_notes": ["Any relevant safety notes from pharmacologist"],
      "expected_timeline": "3 months"
    }
  ],
  "unified_daily_schedule": {
    "morning_empty": {"items": [{"name": "Item", "dosage": "Dose", "note": "Why empty stomach"}], "time": "7:00 AM - before breakfast"},
    "morning_with_food": {"items": [{"name": "Item", "dosage": "Dose", "note": "Take with breakfast"}], "time": "8:00 AM - with breakfast"},
    "after_lunch": {"items": [{"name": "Item", "dosage": "Dose", "note": "Reason"}], "time": "1:00 PM - after lunch"},
    "evening": {"items": [{"name": "Item", "dosage": "Dose", "note": "Reason"}], "time": "8:00 PM - with dinner"},
    "weekly": {"items": [{"name": "Item", "dosage": "Dose", "day": "Sunday", "note": "Reason"}], "time": "Morning, once a week"}
  },
  "retest_schedule": [
    {"test": "Test name", "when": "After 3 months", "why": "Monitor improvement in X"}
  ],
  "doctor_visits_needed": [
    {"specialist": "Type", "reason": "Why", "urgency": "Within X weeks", "what_to_discuss": "Key points"}
  ],
  "total_monthly_supplement_cost": "Rs 1,500",
  "key_message": "One encouraging sentence summarizing the key takeaway for the patient"
}`;

    console.log(`[run-treatment-synthesis] Calling AI for final synthesis... system_prompt=${systemPrompt.length} chars, user_prompt=${userPrompt.length} chars, total≈${Math.round((systemPrompt.length + userPrompt.length) / 4)} tokens`);

    const result = await callOpenRouter({
      model: SINGLE_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.3,
      max_tokens: 16384,
      timeout_ms: 180_000,
      user_id: plan.user_id,
    });

    let finalPlan: any;

    if (result.success && result.content) {
      const parsed = extractJSON<any>(result.content);
      if (parsed) {
        finalPlan = parsed;
        console.log(`[run-treatment-synthesis] Final plan: ${(parsed.findings_treated?.length ?? 0)} findings, score projection: ${currentHealthScore} → ${parsed.health_score_projection?.projected_3_months ?? "?"} → ${parsed.health_score_projection?.projected_6_months ?? "?"}`);
      } else {
        console.error("[run-treatment-synthesis] Failed to parse final plan JSON");
        return corsError("Failed to parse treatment synthesis response", 500);
      }
    } else {
      console.error(`[run-treatment-synthesis] API failed: ${result.error}`);
      return corsError(`Treatment synthesis failed: ${result.error}`, 500);
    }

    // Track cost
    let costDelta = 0;
    if (result.usage) {
      const costPer1M = { input: 1.75, output: 14.0 }; // GPT-5.2 pricing
      costDelta = (result.usage.prompt_tokens * costPer1M.input + result.usage.completion_tokens * costPer1M.output) / 1_000_000;
    }

    const elapsed = Math.round((Date.now() - startTime) / 1000);
    const totalCost = Math.round(((plan.total_cost ?? 0) + costDelta) * 10000) / 10000;

    // Save final plan and mark as completed
    await supabase
      .from("treatment_plans")
      .update({
        final_plan: finalPlan,
        status: "completed",
        total_cost: totalCost,
        generation_time_seconds: elapsed,
        updated_at: new Date().toISOString(),
      })
      .eq("id", treatment_plan_id)
      .eq("profile_id", effectiveProfileId);

    // Upsert supplement suggestions to formulary (fire-and-forget)
    try {
      const findingsTreated = finalPlan.findings_treated ?? [];
      for (const finding of findingsTreated) {
        const conditionKey = finding.finding.toLowerCase().replace(/[^a-z0-9]/g, "_");
        for (const supp of (finding.supplements ?? [])) {
          supabase
            .from("supplement_formulary")
            .upsert(
              {
                condition_key: conditionKey,
                tier: finding.tier,
                supplement_name: supp.generic ?? supp.name,
                dosage: supp.dosage,
                timing: supp.timing,
                duration: supp.duration,
                expected_improvement: supp.expected_improvement ?? finding.expected_timeline,
                evidence_level: "moderate",
                times_recommended: 1,
              },
              { onConflict: "condition_key,tier,supplement_name", ignoreDuplicates: false }
            )
            .then(() => {})
            .catch((e: unknown) =>
              console.warn(`[formulary] upsert failed: ${e}`)
            );
        }
      }
    } catch (e) {
      console.warn("[run-treatment-synthesis] Formulary upsert error (non-fatal):", e);
    }

    console.log(`[run-treatment-synthesis] COMPLETED in ${elapsed}s. Total cost: $${totalCost}`);

    return corsJson({
      success: true,
      status: "completed",
      findings_treated: finalPlan.findings_treated?.length ?? 0,
      health_score_current: currentHealthScore,
      health_score_projected_3m: finalPlan.health_score_projection?.projected_3_months,
      health_score_projected_6m: finalPlan.health_score_projection?.projected_6_months,
      total_cost: totalCost,
      elapsed_seconds: elapsed,
    });
  } catch (err) {
    console.error("[run-treatment-synthesis] Fatal error:", err);
    return corsError(`Internal error: ${err instanceof Error ? err.message : String(err)}`);
  }
});
