// ============================================
// run-tier-assessment — Treatment Module Step 1
// Assesses treatment tier for each diagnostic finding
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
const MULTI_MODEL_ENABLED = false;
const SINGLE_MODEL = "anthropic/claude-sonnet-5";

// ========== TYPES ==========
interface TierAssessment {
  finding: string;
  test_name: string;
  current_value: number | string;
  unit: string;
  normal_range: string;
  tier: number;
  rationale: string;
  confidence: number;
  escalation_threshold: string;
  deescalation_threshold: string;
}

interface TierThreshold {
  test_name: string;
  unit: string;
  direction: string;
  tier_1_min: number | null;
  tier_1_max: number | null;
  tier_1_label: string | null;
  tier_2_min: number | null;
  tier_2_max: number | null;
  tier_2_label: string | null;
  tier_3_min: number | null;
  tier_3_max: number | null;
  tier_3_label: string | null;
  tier_4_min: number | null;
  tier_4_label: string | null;
  indian_context: string | null;
}

// ========== MAIN ==========
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }

  const startTime = Date.now();

  try {
    const body = await req.json();
    const { treatment_plan_id, report_id, profile_id } = body;

    if (!treatment_plan_id || !report_id) {
      return corsError("Missing treatment_plan_id or report_id", 400);
    }

    console.log(`[run-tier-assessment] Starting for plan=${treatment_plan_id}, report=${report_id}`);
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Load treatment plan + tier thresholds in parallel
    const [planRes, thresholdsRes] = await Promise.all([
      supabase
        .from("treatment_plans")
        .select("user_id")
        .eq("id", treatment_plan_id)
        .single(),
      supabase.from("tier_thresholds").select("*"),
    ]);

    if (!planRes.data) return corsError("Treatment plan not found", 404);

    const userId = planRes.data.user_id;

    // Resolve effective profile for multi-profile data isolation
    let effectiveProfileId = profile_id || '';
    if (!effectiveProfileId && userId) {
      const { data: defaultProfile } = await supabase
        .from('health_profiles')
        .select('id')
        .eq('auth_user_id', userId)
        .eq('is_default', true)
        .maybeSingle();
      effectiveProfileId = defaultProfile?.id || '';
    }

    // Load diagnostic report with profile isolation
    const reportRes = await supabase
      .from("diagnostic_reports")
      .select("d2_cmo_summary, medical_record_id, user_id")
      .eq("id", report_id)
      .eq("profile_id", effectiveProfileId)
      .single();

    const report = reportRes.data;
    if (!report) return corsError("Diagnostic report not found", 404);

    const cmo = report.d2_cmo_summary;
    if (!cmo || !cmo.primary_concerns?.length) {
      return corsError("No diagnostic findings to assess", 400);
    }

    // Load medications, test results, and body context in parallel
    const [medsRes, resultsRes, bodyContext] = await Promise.all([
      supabase
        .from("medications_tracker")
        .select("medication_name, dosage, frequency, medicines(generic_composition, drug_class)")
        .eq("user_id", userId)
        .eq("profile_id", effectiveProfileId)
        .eq("is_active", true),
      supabase
        .from("medical_record_results")
        .select("test_name_standardized, test_name_extracted, value_text, value, unit, reference_range_low, reference_range_high, status_flag")
        .eq("medical_record_id", report.medical_record_id)
        .eq("profile_id", effectiveProfileId),
      buildFullPatientBodyContext(supabase, userId, effectiveProfileId).catch(() => ""),
    ]);

    const medications = medsRes.data ?? [];
    const testResults = resultsRes.data ?? [];
    const thresholds: TierThreshold[] = thresholdsRes.data ?? [];

    // Build test results lookup
    const testLookup = new Map<string, typeof testResults[0]>();
    for (const r of testResults) {
      const key = (r.test_name_standardized ?? r.test_name_extracted ?? "").toLowerCase().replace(/[^a-z0-9]/g, "_");
      testLookup.set(key, r);
    }

    // Format medications for prompt
    const medsText = medications.length > 0
      ? medications.map((m: any) => `${m.medication_name} ${m.dosage ?? ""} (${m.frequency ?? ""})`).join(", ")
      : "None reported";

    // Format all findings for context
    const allFindingsText = cmo.primary_concerns
      .map((c: any) => `${c.condition} (confidence: ${Math.round((c.confidence ?? 0) * 100)}%)`)
      .join(", ");

    // Update progress
    await supabase
      .from("treatment_plans")
      .update({
        progress: cmo.primary_concerns.map((c: any) => ({
          finding: c.condition,
          step: "tier_assessment",
          status: "pending",
        })),
        updated_at: new Date().toISOString(),
      })
      .eq("id", treatment_plan_id)
      .eq("profile_id", effectiveProfileId);

    // Assess each finding
    const tierAssessments: TierAssessment[] = [];
    let totalCost = 0;

    for (const concern of cmo.primary_concerns) {
      const conditionKey = concern.condition.toLowerCase().replace(/[^a-z0-9]/g, "_");

      // Find matching test result
      let matchedTest = testLookup.get(conditionKey);
      if (!matchedTest) {
        // Try fuzzy match
        for (const [key, val] of testLookup) {
          if (key.includes(conditionKey) || conditionKey.includes(key)) {
            matchedTest = val;
            break;
          }
        }
      }

      // Find matching tier threshold
      const matchedThreshold = thresholds.find(
        (t) => conditionKey.includes(t.test_name.toLowerCase().replace(/[^a-z0-9]/g, "_"))
          || t.test_name.toLowerCase().replace(/[^a-z0-9]/g, "_").includes(conditionKey)
      );

      const currentValue = matchedTest
        ? (matchedTest.value_text ?? String(matchedTest.value ?? "N/A"))
        : "N/A";
      const unit = matchedTest?.unit ?? "";
      const normalRange = matchedTest?.reference_range_low != null && matchedTest?.reference_range_high != null
        ? `${matchedTest.reference_range_low} - ${matchedTest.reference_range_high}`
        : "Standard reference";

      const thresholdText = matchedThreshold
        ? `Tier 1 (${matchedThreshold.tier_1_label ?? "Borderline"}): ${matchedThreshold.tier_1_min ?? "N/A"}-${matchedThreshold.tier_1_max ?? "N/A"} ${matchedThreshold.unit ?? ""}
Tier 2 (${matchedThreshold.tier_2_label ?? "Moderate"}): ${matchedThreshold.tier_2_min ?? "N/A"}-${matchedThreshold.tier_2_max ?? "N/A"} ${matchedThreshold.unit ?? ""}
Tier 3 (${matchedThreshold.tier_3_label ?? "Significant"}): ${matchedThreshold.tier_3_min ?? "N/A"}-${matchedThreshold.tier_3_max ?? "N/A"} ${matchedThreshold.unit ?? ""}
Tier 4 (${matchedThreshold.tier_4_label ?? "Critical"}): >${matchedThreshold.tier_4_min ?? "N/A"} ${matchedThreshold.unit ?? ""}
Direction: ${matchedThreshold.direction}
Indian context: ${matchedThreshold.indian_context ?? "None"}`
        : "No specific thresholds in database. Use clinical judgment.";

      const systemPrompt = `You are a preventive medicine specialist at DocAway, a preventive health platform in India. Assess the treatment tier for diagnostic findings.

${getModelJsonInstruction(SINGLE_MODEL)}`;

      const userPrompt = `Assess the treatment tier for this finding.

FINDING: ${concern.condition}
ROOT CAUSE EXPLANATION: ${concern.root_cause_explanation ?? "Not specified"}
CURRENT VALUE: ${currentValue} ${unit}
NORMAL RANGE: ${normalRange}
STATUS: ${matchedTest?.status_flag ?? "abnormal"}

TIER GUIDELINES:
Tier 1 — LIFESTYLE ONLY: Borderline values manageable with diet/exercise alone.
Tier 2 — SUPPLEMENTATION: Moderately abnormal. Evidence-based supplements + lifestyle can normalize. PREFER supplements over medication when evidence supports it.
Tier 3 — MEDICATION: Significantly abnormal. Pharmaceutical intervention needed. Always recommend doctor consultation.
Tier 4 — URGENT MEDICAL: Critical values requiring immediate medical attention.

DB TIER THRESHOLDS:
${thresholdText}

PATIENT MEDICATIONS: ${medsText}
OTHER FINDINGS: ${allFindingsText}
CONSEQUENCE IF UNTREATED: ${concern.consequence_if_untreated ?? "Not specified"}
${bodyContext ? `\nPATIENT BODY COMPOSITION, WEARABLE, LIFESTYLE & ADHERENCE DATA:\n${bodyContext}\n` : ""}
IMPORTANT:
- In India, preventive supplementation is preferred over early medication
- If in doubt between tiers, choose LOWER tier — we can escalate later
- Consider the full picture: multiple borderline findings together may warrant higher tier
- If no matching threshold exists, use clinical judgment based on the value and condition

Return ONLY this JSON:
{
  "finding": "${concern.condition}",
  "test_name": "standardized test name",
  "current_value": "${currentValue}",
  "unit": "${unit}",
  "normal_range": "${normalRange}",
  "tier": 2,
  "rationale": "Clear explanation of why this tier was chosen",
  "confidence": 85,
  "escalation_threshold": "When to move to next tier",
  "deescalation_threshold": "When this finding can be considered resolved"
}`;

      console.log(`[run-tier-assessment] Assessing: ${concern.condition}`);

      const result = await callOpenRouter({
        model: SINGLE_MODEL,
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: 0.2,
        max_tokens: 1000,
        timeout_ms: 30_000,
        user_id: userId,
      });

      if (result.success && result.content) {
        const parsed = extractJSON<TierAssessment>(result.content);
        if (parsed) {
          // Clamp tier to 1-4
          parsed.tier = Math.max(1, Math.min(4, parsed.tier));
          tierAssessments.push(parsed);
          console.log(`[run-tier-assessment] ${concern.condition} → Tier ${parsed.tier} (${parsed.confidence}% confidence)`);
        } else {
          console.warn(`[run-tier-assessment] Failed to parse JSON for ${concern.condition}`);
          // Default assessment
          tierAssessments.push({
            finding: concern.condition,
            test_name: conditionKey,
            current_value: currentValue,
            unit,
            normal_range: normalRange,
            tier: 2,
            rationale: "Default tier assigned due to parsing error",
            confidence: 50,
            escalation_threshold: "Consult doctor if worsening",
            deescalation_threshold: "Retest in 3 months",
          });
        }
      } else {
        console.error(`[run-tier-assessment] API call failed for ${concern.condition}: ${result.error}`);
        tierAssessments.push({
          finding: concern.condition,
          test_name: conditionKey,
          current_value: currentValue,
          unit,
          normal_range: normalRange,
          tier: 2,
          rationale: `Default tier assigned — API error: ${result.error}`,
          confidence: 30,
          escalation_threshold: "Consult doctor if worsening",
          deescalation_threshold: "Retest in 3 months",
        });
      }

      // Track cost
      if (result.usage) {
        const costPer1M = { input: 3.0, output: 15.0 }; // Claude Sonnet
        totalCost += (result.usage.prompt_tokens * costPer1M.input + result.usage.completion_tokens * costPer1M.output) / 1_000_000;
      }

      // Small delay between calls
      if (cmo.primary_concerns.indexOf(concern) < cmo.primary_concerns.length - 1) {
        await new Promise((r) => setTimeout(r, 300));
      }
    }

    // Calculate tier distribution
    const tierDistribution: Record<string, number> = { tier_1: 0, tier_2: 0, tier_3: 0, tier_4: 0 };
    for (const a of tierAssessments) {
      tierDistribution[`tier_${a.tier}`]++;
    }

    // Save results
    const elapsed = Math.round((Date.now() - startTime) / 1000);
    await supabase
      .from("treatment_plans")
      .update({
        tier_assessments: tierAssessments,
        tier_distribution: tierDistribution,
        total_findings_treated: tierAssessments.length,
        total_cost: Math.round(totalCost * 10000) / 10000,
        progress: tierAssessments.map((a) => ({
          finding: a.finding,
          step: "tier_assessment",
          status: "completed",
          tier: a.tier,
        })),
        updated_at: new Date().toISOString(),
      })
      .eq("id", treatment_plan_id)
      .eq("profile_id", effectiveProfileId);

    console.log(`[run-tier-assessment] Completed ${tierAssessments.length} assessments in ${elapsed}s. Distribution: ${JSON.stringify(tierDistribution)}`);

    return corsJson({
      success: true,
      assessments: tierAssessments.length,
      tier_distribution: tierDistribution,
      cost: Math.round(totalCost * 10000) / 10000,
      elapsed_seconds: elapsed,
    });
  } catch (err) {
    console.error("[run-tier-assessment] Fatal error:", err);
    return corsError(`Internal error: ${err instanceof Error ? err.message : String(err)}`);
  }
});
