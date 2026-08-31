// ============================================
// run-treatment-pharmacologist — Treatment Module Step 3
// Reviews all proposed treatments for safety and interactions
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
const SINGLE_MODEL = "anthropic/claude-opus-5"; // Use Opus for safety reviews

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

    console.log(`[run-treatment-pharmacologist] Starting for plan=${treatment_plan_id}`);
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Load treatment plan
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

    const specialistRecs = plan.specialist_recommendations ?? [];
    if (specialistRecs.length === 0) {
      return corsError("No specialist recommendations found. Run treatment specialist first.", 400);
    }

    // Load all current medications with full composition + body context
    const [{ data: medications }, bodyContext] = await Promise.all([
      supabase
        .from("medications_tracker")
        .select("medication_name, generic_name, dosage, frequency, timing_instructions, medicines(generic_composition, drug_class, brand_name, dosage_form)")
        .eq("user_id", plan.user_id)
        .eq("profile_id", effectiveProfileId)
        .eq("is_active", true),
      buildFullPatientBodyContext(supabase, plan.user_id, effectiveProfileId).catch(() => ""),
    ]);

    // Format current medications with full detail
    const medsDetail = (medications ?? []).map((m: any) => {
      const comp = m.medicines?.generic_composition;
      const compStr = Array.isArray(comp)
        ? comp.map((c: any) => `${c.salt ?? "unknown"} ${c.strength ?? ""}`).join(" + ")
        : "composition unknown";
      return {
        name: m.medication_name,
        brand: m.medicines?.brand_name ?? m.medication_name,
        dosage: m.dosage,
        frequency: m.frequency,
        timing: m.timing_instructions,
        composition: compStr,
        drug_class: m.medicines?.drug_class ?? "unknown",
        form: m.medicines?.dosage_form ?? "unknown",
      };
    });

    // Collect all proposed new treatments
    const proposedTreatments = specialistRecs.flatMap((rec: any) => {
      const items: any[] = [];
      for (const s of (rec.supplements ?? [])) {
        items.push({
          type: "supplement",
          finding: rec.finding,
          name: s.name ?? s.generic,
          generic: s.generic,
          dosage: s.dosage,
          timing: s.timing,
          duration: s.duration,
        });
      }
      for (const m of (rec.medications ?? [])) {
        items.push({
          type: "medication",
          finding: rec.finding,
          name: m.name ?? m.generic,
          generic: m.generic,
          dosage: m.dosage,
          timing: m.timing,
        });
      }
      return items;
    });

    if (proposedTreatments.length === 0) {
      // No supplements or medications proposed — skip pharmacologist
      const safeResult = {
        status: "approved",
        interactions: [],
        timing_schedule: {
          morning_empty: [],
          morning_with_food: [],
          after_lunch: [],
          evening: [],
          weekly: [],
        },
        duplicate_check: { duplicates_found: false, details: [] },
        modifications: [],
        overall_safety: "safe",
        note: "No supplements or medications proposed — lifestyle-only plan",
      };

      await supabase
        .from("treatment_plans")
        .update({
          pharmacologist_review: safeResult,
          updated_at: new Date().toISOString(),
        })
        .eq("id", treatment_plan_id)
        .eq("profile_id", effectiveProfileId);

      return corsJson({ success: true, status: "approved", note: "Lifestyle-only plan, no interactions to check" });
    }

    const systemPrompt = `You are a clinical pharmacologist reviewing treatment safety for an Indian patient. You are thorough, cautious, and prioritize patient safety.

Your review must be comprehensive:
1. Check ALL drug-drug interactions (current meds vs proposed meds)
2. Check ALL drug-supplement interactions (current meds vs proposed supplements)
3. Check supplement-supplement interactions (proposed supplements vs each other)
4. CRITICAL — Identify DUPLICATES: If a specialist recommended something the patient ALREADY takes, mark it as DUPLICATE in the modifications array and remove it from the plan
5. Check for duplicate ingredients across multiple supplements (e.g., both a multivitamin and separate Vitamin D)
6. Check cumulative dosage — if the patient takes 1000mg Vitamin C and a specialist recommends 500mg more, flag the total (1500mg) against the Upper Tolerable Limit
7. Check absorption conflicts (supplements that interfere with each other or medications)
8. Verify total daily nutrient intake stays within Upper Tolerable Limits
9. Flag any contraindications based on the patient's conditions

Be specific about severity levels:
- "high": Clinically significant, could cause harm. MUST be addressed.
- "moderate": May reduce efficacy or cause minor adverse effects. Should be addressed.
- "low": Theoretical or minor interaction. Monitor but generally safe.
- "none": No interaction found.

${getModelJsonInstruction(SINGLE_MODEL)}`;

    const userPrompt = `Review the safety of these proposed treatments.

CURRENT MEDICATIONS & SUPPLEMENTS (patient is ALREADY taking these — do NOT approve duplicates):
${JSON.stringify(medsDetail, null, 2)}

PROPOSED NEW TREATMENTS (we want to ADD these — check for duplicates against current medications above):
${JSON.stringify(proposedTreatments, null, 2)}
${bodyContext ? `\nPATIENT BODY COMPOSITION, WEARABLE, LIFESTYLE & ADHERENCE DATA:\n${bodyContext}\n\nConsider the patient's body composition data when reviewing supplement safety — for example, kidney function considerations for patients with specific body composition profiles, or metabolic rate when evaluating supplement dosages. Also consider lifestyle patterns: high chai consumption may require separating iron supplements from tea by 2+ hours; late dinners may affect fasting lab results; frequent outside food may increase sodium/oil intake relevant to cardiovascular supplements.\n` : ""}
Check ALL of the following:
1. Drug-drug interactions between current meds and proposed treatments
2. Drug-supplement interactions
3. Supplement-supplement interactions between ALL proposed supplements
4. Duplicate active ingredients (e.g., Omega-3 from multiple sources)
5. Absorption conflicts — which items need time separation?
   - Iron and Calcium: separate by 2+ hours
   - Thyroid meds and supplements: separate by 4+ hours
   - Fat-soluble vitamins: take with food
   - Probiotics: away from antibiotics
6. Total daily intake vs Upper Limits (e.g., Vitamin D, Iron, Zinc)
7. Contraindications based on the patient's conditions

Create an optimal timing schedule that avoids all conflicts.

Return ONLY this JSON:
{
  "status": "approved" or "approved_with_modifications" or "rejected",
  "interactions": [
    {
      "item1": "First item name",
      "item2": "Second item name",
      "type": "drug-drug" or "drug-supplement" or "supplement-supplement",
      "severity": "high" or "moderate" or "low" or "none",
      "effect": "What happens if taken together",
      "recommendation": "How to manage this interaction"
    }
  ],
  "timing_schedule": {
    "morning_empty": [{"item": "Name", "dosage": "Dose", "note": "Why empty stomach"}],
    "morning_with_food": [{"item": "Name", "dosage": "Dose", "note": "Take with breakfast"}],
    "after_lunch": [{"item": "Name", "dosage": "Dose", "note": "Reason"}],
    "evening": [{"item": "Name", "dosage": "Dose", "note": "Reason"}],
    "weekly": [{"item": "Name", "dosage": "Dose", "day": "Sunday", "note": "Reason"}]
  },
  "duplicate_check": {
    "duplicates_found": true or false,
    "details": [{"ingredient": "Omega-3", "sources": ["Supp1", "Supp2"], "total_daily": "3000mg", "upper_limit": "3000mg", "action": "Remove from one source"}]
  },
  "modifications": [
    {
      "original": "Original recommendation",
      "modified": "Modified recommendation",
      "reason": "Why the change was needed"
    }
  ],
  "overall_safety": "safe" or "caution" or "concern"
}`;

    console.log(`[run-treatment-pharmacologist] Reviewing ${proposedTreatments.length} proposed treatments against ${medsDetail.length} current meds`);

    const result = await callOpenRouter({
      model: SINGLE_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.2,
      max_tokens: 4000,
      timeout_ms: 60_000,
      user_id: plan.user_id,
    });

    let pharmacologistReview: any;

    if (result.success && result.content) {
      const parsed = extractJSON<any>(result.content);
      if (parsed) {
        pharmacologistReview = parsed;
        console.log(`[run-treatment-pharmacologist] Status: ${parsed.status}, Safety: ${parsed.overall_safety}, Interactions: ${(parsed.interactions?.length ?? 0)}, Modifications: ${(parsed.modifications?.length ?? 0)}`);
      } else {
        console.warn("[run-treatment-pharmacologist] Failed to parse response");
        pharmacologistReview = {
          status: "approved_with_modifications",
          interactions: [],
          timing_schedule: { morning_empty: [], morning_with_food: [], after_lunch: [], evening: [], weekly: [] },
          duplicate_check: { duplicates_found: false, details: [] },
          modifications: [],
          overall_safety: "caution",
          _error: "Parse failure — manual review recommended",
        };
      }
    } else {
      console.error(`[run-treatment-pharmacologist] API failed: ${result.error}`);
      pharmacologistReview = {
        status: "approved_with_modifications",
        interactions: [],
        timing_schedule: { morning_empty: [], morning_with_food: [], after_lunch: [], evening: [], weekly: [] },
        duplicate_check: { duplicates_found: false, details: [] },
        modifications: [],
        overall_safety: "caution",
        _error: `API error: ${result.error}`,
      };
    }

    // Track cost
    let costDelta = 0;
    if (result.usage) {
      const costPer1M = { input: 5.0, output: 25.0 }; // Opus pricing
      costDelta = (result.usage.prompt_tokens * costPer1M.input + result.usage.completion_tokens * costPer1M.output) / 1_000_000;
    }

    const elapsed = Math.round((Date.now() - startTime) / 1000);
    await supabase
      .from("treatment_plans")
      .update({
        pharmacologist_review: pharmacologistReview,
        total_cost: Math.round(((plan.total_cost ?? 0) + costDelta) * 10000) / 10000,
        updated_at: new Date().toISOString(),
      })
      .eq("id", treatment_plan_id)
      .eq("profile_id", effectiveProfileId);

    console.log(`[run-treatment-pharmacologist] Completed in ${elapsed}s`);

    return corsJson({
      success: true,
      status: pharmacologistReview.status,
      overall_safety: pharmacologistReview.overall_safety,
      interactions_found: pharmacologistReview.interactions?.length ?? 0,
      modifications: pharmacologistReview.modifications?.length ?? 0,
      cost: Math.round(costDelta * 10000) / 10000,
      elapsed_seconds: elapsed,
    });
  } catch (err) {
    console.error("[run-treatment-pharmacologist] Fatal error:", err);
    return corsError(`Internal error: ${err instanceof Error ? err.message : String(err)}`);
  }
});
