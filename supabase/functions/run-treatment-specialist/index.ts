// ============================================
// run-treatment-specialist — Treatment Module Step 2
// Generates treatment recommendations per finding based on tier
// Supports single-finding mode (finding_index) for safe execution within time limits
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

// ========== PROMPT BUILDER ==========
function buildPrompts(
  assessment: any,
  medsText: string,
  formularyText: string,
  bodyContext: string,
): { systemPrompt: string; userPrompt: string } {
  const systemPrompt = `You are a treatment specialist at DocAway, a PREVENTIVE health platform in India. You create personalized, actionable treatment plans.

${getModelJsonInstruction(SINGLE_MODEL)}`;

  const userPrompt = `Generate a treatment recommendation for this finding.

FINDING: ${assessment.finding}
TIER: ${assessment.tier}
CURRENT VALUE: ${assessment.current_value} ${assessment.unit}
NORMAL RANGE: ${assessment.normal_range}
TIER RATIONALE: ${assessment.rationale}

PATIENT'S CURRENT MEDICATIONS & SUPPLEMENTS (DO NOT RECOMMEND THESE AGAIN):
  - ${medsText}

CRITICAL: Review the patient's current medications list above.
- Do NOT recommend supplements or medications the patient is already taking.
- If a current medication needs a dosage change, mark it as "ADJUST EXISTING: [medication name]" with rationale — do NOT list it as a new recommendation.
- Only recommend NEW additions that complement the current regimen.
- Flag any potential interactions between existing medications and new recommendations.

PRIOR FORMULARY DATA:
  ${formularyText}
${bodyContext ? `\nPATIENT BODY COMPOSITION, WEARABLE, LIFESTYLE & ADHERENCE DATA:\n${bodyContext}\n\nIMPORTANT: Use the body composition, wearable, and lifestyle diary data above to create MEASURABLE, PERSONALIZED recommendations. For example:\n- If steps are low (<5000/day), set specific step targets based on current level\n- If sleep is poor (<6 hrs), include sleep hygiene recommendations with target hours\n- If visceral fat is high, emphasize visceral fat reduction exercises\n- If stress is high, include stress management techniques\n- If late dinners are frequent, recommend specific dinner timing with rationale\n- If chai consumption is high, address iron absorption timing around chai\n- If post-meal crashes are common, recommend post-meal walks and meal composition changes\n- If breakfast is frequently skipped, address this with practical suggestions\n- If outside food is frequent, suggest specific healthier ordering strategies\n- Reference the patient's actual numbers from the diary (e.g., "Your diary shows chai 3.2 cups/day — the tannins are likely blocking your iron supplement absorption")\n\nADHERENCE-AWARE RECOMMENDATIONS:\nWhen adherence data is available, adapt recommendations to the user's actual compliance patterns.\n- If exercise adherence is below 50%, suggest easier or shorter alternatives rather than increasing difficulty\n- If supplement adherence is high but lifestyle adherence is low, acknowledge supplement consistency and focus motivation on lifestyle changes\n- If a specific time slot has low adherence (e.g., evening items often skipped), suggest consolidating critical items to higher-adherence time slots where possible\n- If overall adherence is above 80%, commend consistency and consider advancing targets\n` : ""}
RULES BY TIER:

TIER 1 (LIFESTYLE ONLY):
- 2-3 SPECIFIC lifestyle changes with Indian context
- Explain WHY each helps this specific finding physiologically
- NO supplements, NO medications
- Include frequency and measurable targets
- For EACH lifestyle action, also generate 2 alternative actions in an "alternatives" array (same structure). These alternatives should achieve the same health goal but through different approaches.
- Include an "escalation_if_all_declined" object with a supplement suggestion in case the patient cannot follow any lifestyle recommendation.

TIER 2 (SUPPLEMENTATION):
- Lifestyle changes (as in Tier 1) + specific supplements
- For each supplement: exact product name, dosage, timing, duration
- Expected improvement % and timeline
- Indian brand names and approximate monthly cost in INR
- Clear escalation criteria (when to move to Tier 3)
- Evidence level for each supplement
- For EACH lifestyle action, also generate 2 alternative actions in an "alternatives" array (same structure).

TIER 3 (MEDICATION):
- Lifestyle + supplements + specific medication
- Drug name with Indian brand
- ALWAYS include "Discuss with your doctor before starting"
- Titration plan if applicable
- Monitoring requirements

TIER 4 (URGENT):
- NO self-treatment recommendations
- Specific specialist type to visit (e.g., Endocrinologist, Cardiologist)
- Timeframe for appointment
- What to tell the doctor
- Interim safety measures only

SUPPLEMENT EXAMPLES BY CONDITION:
- Triglycerides elevated: Omega-3 2000mg/day (EPA+DHA), HealthVit brand ~Rs 600/month
- Vitamin D low: Cholecalciferol 60K IU/week x8 weeks then monthly, D-Rise brand ~Rs 300/8 weeks
- B12 low: Methylcobalamin 1500mcg daily, Methycobal ~Rs 350/month
- Iron low: Iron bisglycinate 60mg + Vitamin C 500mg
- Uric acid high: Vitamin C 500mg + Cherry extract
- hs-CRP elevated: Curcumin 500mg twice daily + Omega-3
- Liver enzymes mild: Milk Thistle (Silymarin) 500mg, Himalaya Liv.52
- Low HDL: Omega-3 + exercise focus
- Borderline glucose: Berberine 500mg or Chromium picolinate

Return ONLY this JSON:
{
  "finding": "${assessment.finding}",
  "tier": ${assessment.tier},
  "lifestyle": [
    {
      "action": "Specific action description",
      "why": "Physiological explanation",
      "impact": "high",
      "frequency": "daily",
      "indian_alternatives": "Context-specific alternatives",
      "alternatives": [
        {
          "action": "Alternative action that achieves the same goal differently",
          "why": "Why this also helps",
          "impact": "high",
          "frequency": "daily",
          "indian_alternatives": "Context-specific alternatives"
        },
        {
          "action": "Another alternative approach",
          "why": "Why this also helps",
          "impact": "medium",
          "frequency": "3x/week",
          "indian_alternatives": "Context-specific alternatives"
        }
      ]
    }
  ],
  "supplements": [
    {
      "name": "Supplement name",
      "generic": "Generic compound name",
      "dosage": "Exact dosage",
      "timing": "When to take",
      "duration": "How long",
      "expected_improvement": "Expected % improvement in timeline",
      "evidence": "Evidence level and key studies",
      "indian_brands": ["Brand1", "Brand2"],
      "approx_monthly_cost": "Rs 500"
    }
  ],
  "medications": [],
  "retest": {
    "tests": ["Test names to repeat"],
    "after_months": 3,
    "what_to_check": "What improvement to look for"
  },
  "escalation": {
    "if_no_improvement": "What to do if no improvement after retest",
    "if_worsened": "What to do if condition worsens"
  },
  "escalation_if_all_declined": {
    "suggestion": "Brief explanation of why a supplement might help if lifestyle changes aren't feasible",
    "supplement": {
      "name": "Supplement brand name",
      "generic": "Generic compound",
      "dosage": "Exact dosage",
      "timing": "When to take",
      "duration": "How long",
      "approx_monthly_cost": "Rs 500"
    }
  }
}`;

  return { systemPrompt, userPrompt };
}

// ========== CALL AI + PARSE ==========
function makeFallbackSkeleton(assessment: any, errorMsg: string): any {
  return {
    finding: assessment.finding,
    tier: assessment.tier,
    lifestyle: [],
    supplements: [],
    medications: [],
    retest: { tests: [], after_months: 3, what_to_check: "Retest values" },
    escalation: { if_no_improvement: "Consult doctor", if_worsened: "Seek medical attention" },
    _error: errorMsg,
  };
}

async function processOneFinding(
  assessment: any,
  medsText: string,
  formularyText: string,
  bodyContext: string,
  userId: string,
): Promise<{ recommendation: any; cost: number }> {
  const { systemPrompt, userPrompt } = buildPrompts(assessment, medsText, formularyText, bodyContext);

  console.log(`[run-treatment-specialist] Generating for: ${assessment.finding} (Tier ${assessment.tier})`);

  const result = await callOpenRouter({
    model: SINGLE_MODEL,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    temperature: 0.3,
    max_tokens: 3000,
    timeout_ms: 90_000,
    user_id: userId,
  });

  let recommendation: any;
  let cost = 0;

  if (result.success && result.content) {
    const parsed = extractJSON<any>(result.content);
    if (parsed) {
      recommendation = parsed;
      console.log(`[run-treatment-specialist] ${assessment.finding}: ${(parsed.lifestyle?.length ?? 0)} lifestyle, ${(parsed.supplements?.length ?? 0)} supplements, ${(parsed.medications?.length ?? 0)} medications`);
    } else {
      console.warn(`[run-treatment-specialist] Failed to parse for ${assessment.finding}`);
      recommendation = makeFallbackSkeleton(assessment, "Parse failure");
    }
  } else {
    console.error(`[run-treatment-specialist] API failed for ${assessment.finding}: ${result.error}`);
    recommendation = makeFallbackSkeleton(assessment, result.error ?? "API call failed");
  }

  if (result.usage) {
    const costPer1M = { input: 3.0, output: 15.0 };
    cost = (result.usage.prompt_tokens * costPer1M.input + result.usage.completion_tokens * costPer1M.output) / 1_000_000;
  }

  return { recommendation, cost };
}

// ========== MAIN ==========
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }

  const startTime = Date.now();

  try {
    const body = await req.json();
    const { treatment_plan_id, profile_id, finding_index } = body;

    if (!treatment_plan_id) {
      return corsError("Missing treatment_plan_id", 400);
    }

    console.log(`[run-treatment-specialist] Starting for plan=${treatment_plan_id}${typeof finding_index === "number" ? ` finding_index=${finding_index}` : " (all findings)"}`);
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Load treatment plan with tier assessments
    const { data: plan, error: planError } = await supabase
      .from("treatment_plans")
      .select("*, diagnostic_reports!treatment_plans_report_id_fkey(d2_cmo_summary)")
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
    if (tierAssessments.length === 0) {
      return corsError("No tier assessments found. Run tier assessment first.", 400);
    }

    // Load medications with composition + body context
    const [{ data: medications }, bodyContext] = await Promise.all([
      supabase
        .from("medications_tracker")
        .select("medication_name, generic_name, dosage, frequency, medicines(generic_composition, drug_class, brand_name)")
        .eq("user_id", plan.user_id)
        .eq("profile_id", effectiveProfileId)
        .eq("is_active", true),
      buildFullPatientBodyContext(supabase, plan.user_id, effectiveProfileId).catch(() => ""),
    ]);

    // Load formulary for reference
    const conditionKeys = tierAssessments.map((a: any) =>
      a.finding.toLowerCase().replace(/[^a-z0-9]/g, "_")
    );
    const { data: formulary } = await supabase
      .from("supplement_formulary")
      .select("*")
      .in("condition_key", conditionKeys);

    const medsText = (medications ?? []).length > 0
      ? (medications ?? []).map((m: any) => {
          const comp = m.medicines?.generic_composition;
          const compStr = Array.isArray(comp)
            ? comp.map((c: any) => `${c.salt ?? ""} ${c.strength ?? ""}`).join(" + ")
            : "";
          return `${m.medication_name} ${m.dosage ?? ""} (${m.frequency ?? ""})${compStr ? ` [${compStr}]` : ""}`;
        }).join("\n  - ")
      : "None reported";

    const formularyText = (formulary ?? []).length > 0
      ? (formulary ?? []).map((f: any) =>
          `${f.condition_key}: ${f.supplement_name} ${f.dosage} (${f.evidence_level} evidence, recommended ${f.times_recommended}x)`
        ).join("\n  ")
      : "No prior formulary data";

    // ==========================================
    // SINGLE-FINDING MODE (finding_index provided)
    // ==========================================
    if (typeof finding_index === "number") {
      if (finding_index < 0 || finding_index >= tierAssessments.length) {
        return corsError(`finding_index ${finding_index} out of range (0-${tierAssessments.length - 1})`, 400);
      }

      const assessment = tierAssessments[finding_index];
      const { recommendation, cost: findingCost } = await processOneFinding(
        assessment, medsText, formularyText, bodyContext, plan.user_id,
      );

      // INCREMENTAL SAVE: Read current array, insert/replace at index, write back
      const { data: currentPlan } = await supabase
        .from("treatment_plans")
        .select("specialist_recommendations, total_cost")
        .eq("id", treatment_plan_id)
        .single();

      const existingRecs: any[] = currentPlan?.specialist_recommendations ?? [];
      // Extend array with nulls if needed
      while (existingRecs.length <= finding_index) existingRecs.push(null);
      existingRecs[finding_index] = recommendation;

      const newTotalCost = Math.round(((currentPlan?.total_cost ?? 0) + findingCost) * 10000) / 10000;

      await supabase
        .from("treatment_plans")
        .update({
          specialist_recommendations: existingRecs,
          total_cost: newTotalCost,
          updated_at: new Date().toISOString(),
        })
        .eq("id", treatment_plan_id)
        .eq("profile_id", effectiveProfileId);

      const elapsed = Math.round((Date.now() - startTime) / 1000);
      console.log(`[run-treatment-specialist] Single finding ${finding_index} (${assessment.finding}) done in ${elapsed}s`);

      return corsJson({
        success: true,
        finding_index,
        finding: assessment.finding,
        recommendation,
        cost: Math.round(findingCost * 10000) / 10000,
        elapsed_seconds: elapsed,
      });
    }

    // ==========================================
    // LEGACY FULL-LOOP MODE (no finding_index)
    // ==========================================

    // Safety guard: reject if too many findings for a single call
    if (tierAssessments.length > 2) {
      return corsError(
        `Too many findings (${tierAssessments.length}) for single call. Use finding_index parameter to process one at a time.`,
        400,
      );
    }

    // Generate recommendations for each finding (≤2 findings only)
    const recommendations: any[] = [];
    let totalCost = plan.total_cost ?? 0;

    for (let idx = 0; idx < tierAssessments.length; idx++) {
      const assessment = tierAssessments[idx];
      const { recommendation, cost: findingCost } = await processOneFinding(
        assessment, medsText, formularyText, bodyContext, plan.user_id,
      );
      recommendations.push(recommendation);
      totalCost += findingCost;

      // Delay between calls
      if (idx < tierAssessments.length - 1) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }

    // Save results
    const elapsed = Math.round((Date.now() - startTime) / 1000);
    await supabase
      .from("treatment_plans")
      .update({
        specialist_recommendations: recommendations,
        total_cost: Math.round(totalCost * 10000) / 10000,
        updated_at: new Date().toISOString(),
      })
      .eq("id", treatment_plan_id)
      .eq("profile_id", effectiveProfileId);

    const totalSupplements = recommendations.reduce((sum: number, r: any) => sum + (r.supplements?.length ?? 0), 0);
    const totalLifestyle = recommendations.reduce((sum: number, r: any) => sum + (r.lifestyle?.length ?? 0), 0);

    console.log(`[run-treatment-specialist] Done: ${recommendations.length} findings, ${totalLifestyle} lifestyle, ${totalSupplements} supplements in ${elapsed}s`);

    return corsJson({
      success: true,
      recommendations: recommendations.length,
      total_lifestyle: totalLifestyle,
      total_supplements: totalSupplements,
      cost: Math.round(totalCost * 10000) / 10000,
      elapsed_seconds: elapsed,
    });
  } catch (err) {
    console.error("[run-treatment-specialist] Fatal error:", err);
    return corsError(`Internal error: ${err instanceof Error ? err.message : String(err)}`);
  }
});
