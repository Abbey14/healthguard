// supabase/functions/validate-test-results/index.ts
// Deno Edge Function — AI Clinical Validation of test results and statuses
// Uses Claude Sonnet via OpenRouter to review rule-based status assignments
// Deploy: supabase functions deploy validate-test-results

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const VALIDATION_MODEL = "anthropic/claude-sonnet-4.6";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ValidationRequest {
  record_id: string;
  user_id: string;
  profile_id?: string;
}

interface ResultForValidation {
  id: string;
  test_name_standardized: string;
  test_name_original: string;
  value: number | null;
  value_text: string | null;
  unit: string | null;
  reference_range_low: number | null;
  reference_range_high: number | null;
  reference_range_text: string | null;
  status_flag: string;
}

interface AICorrectionItem {
  test_name: string;
  current_status: string;
  corrected_status: string;
  corrected_reference_range_low?: number | null;
  corrected_reference_range_high?: number | null;
  reasoning: string;
}

function buildValidationPrompt(
  results: ResultForValidation[],
  userSex: string | null,
): string {
  const sexInfo = userSex ? `Patient sex: ${userSex}. Use sex-appropriate reference ranges.` : "Patient sex: unknown.";

  const resultLines = results.map((r, i) => {
    const val = r.value != null ? String(r.value) : (r.value_text ?? "N/A");
    const unit = r.unit ?? "";
    const refRange = r.reference_range_text
      ? r.reference_range_text
      : (r.reference_range_low != null && r.reference_range_high != null
          ? `${r.reference_range_low}-${r.reference_range_high}`
          : "No range");
    return `${i + 1}. ${r.test_name_standardized} (original: "${r.test_name_original}"): ${val} ${unit} | Ref: ${refRange} | Status: ${r.status_flag}`;
  }).join("\n");

  return `You are a clinical pathologist reviewing lab test results and their computer-assigned status tags.

${sexInfo}

For each test below, verify:
a) Is the reference range correct and clinically reasonable for an adult? If the reference range looks like it was incorrectly extracted from a report (e.g., bacteria count range of 0-80 is nonsensical), provide the correct standard reference range.
b) Is the status tag (normal/high/low/good/excellent/borderline_low/borderline_high/critical_low/critical_high/unknown) clinically accurate given the value and correct reference range?
c) For urine microscopy tests (bacteria, casts, crystals, epithelial cells, pus cells, RBC, WBC in urine): zero, very low values (0.1-1.0), or "Negative" is the IDEAL result. These should be tagged "good", NOT "low" or "borderline_low". Any positive value above normal indicates a problem and should be "high" or "critical_high".
d) For qualitative tests (Negative/Positive, Reactive/Non-Reactive): "Negative" or "Non-Reactive" on tests like HBsAg, HIV, VDRL should be "good". "Positive" should be "high" or "critical_high".
e) For tests like Urine Color: "Pale Yellow" is "good", "Yellow" is "normal", "Dark Yellow" is "borderline_high", "Amber"/"Brown" is "high", "Red" is "critical_high".
f) For tests like Urine Clarity/Appearance: "Clear" is "good", "Slightly Turbid" is "borderline_high", "Turbid" is "high".
g) Flag any values that are clinically concerning even if technically within range, or any values tagged as concerning that are actually fine.

VALID STATUS VALUES: excellent, good, normal, borderline_low, borderline_high, low, high, critical_low, critical_high, unknown

HERE ARE THE TEST RESULTS TO REVIEW:

${resultLines}

RESPOND WITH ONLY VALID JSON (no markdown, no code fences). Return a JSON array of corrections only — tests where the status or reference range needs to change. If everything looks correct, return an empty array [].

For each correction, use this format:
[
  {
    "test_name": "exact test_name_standardized from the list above",
    "current_status": "the status shown above",
    "corrected_status": "the correct status",
    "corrected_reference_range_low": null or number (only if range needs correction),
    "corrected_reference_range_high": null or number (only if range needs correction),
    "reasoning": "brief clinical reasoning for the correction"
  }
]`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    if (!OPENROUTER_API_KEY) {
      console.error("[validate-test-results] OPENROUTER_API_KEY not set");
      return new Response(
        JSON.stringify({ success: false, error: "API key not configured" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    const body: ValidationRequest = await req.json();
    const { record_id, user_id, profile_id } = body;

    // Resolve effective profile ID (fallback to default profile)
    let effectiveProfileId = profile_id || '';
    if (!effectiveProfileId && user_id) {
      const { data: defaultProfile } = await supabaseAdmin
        .from('health_profiles')
        .select('id')
        .eq('auth_user_id', user_id)
        .eq('is_default', true)
        .maybeSingle();
      effectiveProfileId = defaultProfile?.id || '';
    }

    console.log(`[validate-test-results] Starting AI validation for record ${record_id}, profile ${effectiveProfileId}`);

    // 1. Load all results for this record
    const { data: results, error: resultsError } = await supabaseAdmin
      .from("medical_record_results")
      .select("id, test_name_standardized, test_name_original, value, value_text, unit, reference_range_low, reference_range_high, reference_range_text, status_flag")
      .eq("medical_record_id", record_id)
      .eq("user_id", user_id)
      .eq("profile_id", effectiveProfileId);

    if (resultsError || !results || results.length === 0) {
      console.warn("[validate-test-results] No results found:", resultsError?.message);
      return new Response(
        JSON.stringify({ success: true, corrections_count: 0, message: "No results to validate" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    // 2. Get user sex for sex-specific validation
    let userSex: string | null = null;
    const { data: profileData } = await supabaseAdmin
      .from("user_profiles")
      .select("sex")
      .eq("user_id", user_id)
      .eq("profile_id", effectiveProfileId)
      .maybeSingle();
    userSex = profileData?.sex ?? null;

    // 3. Build validation prompt
    const prompt = buildValidationPrompt(results as ResultForValidation[], userSex);

    console.log(`[validate-test-results] Sending ${results.length} results to ${VALIDATION_MODEL} for review`);

    // 4. Call Claude Sonnet via OpenRouter
    const openRouterResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://healthguard.app",
        "X-Title": "HealthGuard AI Validation",
      },
      body: JSON.stringify({
        model: VALIDATION_MODEL,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 8192,
        temperature: 0.1, // Low temp for clinical accuracy
      }),
    });

    if (!openRouterResponse.ok) {
      const errText = await openRouterResponse.text();
      console.error(`[validate-test-results] OpenRouter error (${openRouterResponse.status}):`, errText);
      throw new Error(`AI validation failed: ${errText.substring(0, 200)}`);
    }

    const responseData = await openRouterResponse.json();

    if (responseData.error) {
      console.error("[validate-test-results] OpenRouter returned error:", JSON.stringify(responseData.error));
      throw new Error(`AI validation error: ${responseData.error.message ?? JSON.stringify(responseData.error)}`);
    }

    const rawContent = responseData.choices?.[0]?.message?.content ?? "";
    console.log(`[validate-test-results] AI response length: ${rawContent.length} chars`);

    // 5. Parse corrections JSON
    let jsonStr = rawContent.trim();
    if (jsonStr.startsWith("```json")) jsonStr = jsonStr.slice(7);
    else if (jsonStr.startsWith("```")) jsonStr = jsonStr.slice(3);
    if (jsonStr.endsWith("```")) jsonStr = jsonStr.slice(0, -3);
    jsonStr = jsonStr.trim();

    let corrections: AICorrectionItem[];
    try {
      corrections = JSON.parse(jsonStr);
    } catch (_parseErr) {
      // Try to find JSON array in response
      const firstBracket = rawContent.indexOf("[");
      const lastBracket = rawContent.lastIndexOf("]");
      if (firstBracket !== -1 && lastBracket > firstBracket) {
        jsonStr = rawContent.substring(firstBracket, lastBracket + 1);
        corrections = JSON.parse(jsonStr);
      } else {
        console.error("[validate-test-results] Could not parse corrections JSON:", rawContent.substring(0, 500));
        corrections = [];
      }
    }

    if (!Array.isArray(corrections)) {
      console.warn("[validate-test-results] Corrections is not an array, defaulting to empty");
      corrections = [];
    }

    console.log(`[validate-test-results] AI returned ${corrections.length} corrections`);

    // 6. Apply corrections
    const validStatuses = ['excellent', 'good', 'normal', 'borderline_low', 'borderline_high', 'low', 'high', 'critical_low', 'critical_high', 'unknown'];
    let appliedCount = 0;

    for (const correction of corrections) {
      // Validate the corrected_status is a valid value
      if (!validStatuses.includes(correction.corrected_status)) {
        console.warn(`[validate-test-results] Skipping invalid status "${correction.corrected_status}" for ${correction.test_name}`);
        continue;
      }

      // Find the matching result by test_name
      const matchingResult = results.find(
        (r: ResultForValidation) =>
          r.test_name_standardized === correction.test_name ||
          r.test_name_original === correction.test_name,
      );

      if (!matchingResult) {
        console.warn(`[validate-test-results] Could not find result for "${correction.test_name}"`);
        continue;
      }

      // Build update object
      const updateObj: Record<string, unknown> = {
        status_flag: correction.corrected_status,
        ai_validated: true,
        ai_validation_notes: correction.reasoning,
      };

      // Update reference ranges if corrected
      if (correction.corrected_reference_range_low != null) {
        updateObj.reference_range_low = correction.corrected_reference_range_low;
      }
      if (correction.corrected_reference_range_high != null) {
        updateObj.reference_range_high = correction.corrected_reference_range_high;
      }

      const { error: updateError } = await supabaseAdmin
        .from("medical_record_results")
        .update(updateObj)
        .eq("id", matchingResult.id)
        .eq("profile_id", effectiveProfileId);

      if (updateError) {
        console.error(`[validate-test-results] Failed to update ${correction.test_name}:`, updateError.message);
      } else {
        console.log(`[validate-test-results] Corrected ${correction.test_name}: ${correction.current_status} → ${correction.corrected_status} (${correction.reasoning})`);
        appliedCount++;
      }
    }

    // 7. Mark remaining results as AI-validated (no correction needed)
    const correctedIds = corrections
      .map(c => results.find(
        (r: ResultForValidation) => r.test_name_standardized === c.test_name || r.test_name_original === c.test_name,
      )?.id)
      .filter(Boolean);

    const uncorrectedIds = results
      .map((r: ResultForValidation) => r.id)
      .filter((id: string) => !correctedIds.includes(id));

    if (uncorrectedIds.length > 0) {
      await supabaseAdmin
        .from("medical_record_results")
        .update({ ai_validated: true })
        .in("id", uncorrectedIds)
        .eq("profile_id", effectiveProfileId);
    }

    console.log(`[validate-test-results] SUCCESS — ${appliedCount} corrections applied, ${uncorrectedIds.length} results confirmed OK`);

    return new Response(
      JSON.stringify({
        success: true,
        corrections_count: appliedCount,
        total_results: results.length,
        corrections: corrections.map(c => ({
          test_name: c.test_name,
          from: c.current_status,
          to: c.corrected_status,
          reasoning: c.reasoning,
        })),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[validate-test-results] ERROR:`, errorMessage);

    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  }
});
