// supabase/functions/audit-test-statuses/index.ts
// Deno Edge Function — Comprehensive AI-powered audit of ALL test result statuses
// Uses Claude Opus via OpenRouter for highest accuracy clinical review
// Deploy: supabase functions deploy audit-test-statuses

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const AUDIT_MODEL = "anthropic/claude-opus-4.6";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

interface AuditRequest {
  user_id: string;
  profile_id?: string;
  record_id?: string; // Optional: audit specific record, or ALL if omitted
}

interface TestResult {
  id: string;
  medical_record_id: string;
  test_name_standardized: string;
  test_name_original: string;
  value: number | null;
  value_text: string | null;
  unit: string | null;
  reference_range_low: number | null;
  reference_range_high: number | null;
  reference_range_text: string | null;
  status_flag: string;
  ai_validated: boolean;
  ai_validation_notes: string | null;
}

interface AICorrectionItem {
  test_name: string;
  current_status: string;
  corrected_status: string;
  corrected_reference_low?: number | null;
  corrected_reference_high?: number | null;
  reasoning: string;
}

function buildAuditPrompt(
  results: TestResult[],
  userSex: string | null,
  userAge: number | null,
  batchNum: number,
  totalBatches: number,
): string {
  const sexInfo = userSex
    ? `Patient sex: ${userSex}.`
    : "Patient sex: unknown.";
  const ageInfo = userAge ? ` Age: ${userAge} years.` : "";

  const resultLines = results
    .map((r, i) => {
      const val =
        r.value != null ? String(r.value) : r.value_text ?? "N/A";
      const unit = r.unit ?? "";
      const refRange =
        r.reference_range_low != null && r.reference_range_high != null
          ? `${r.reference_range_low}-${r.reference_range_high}`
          : r.reference_range_text ?? "No range";
      return `${i + 1}. ${r.test_name_standardized} (original: "${r.test_name_original}"): ${val} ${unit} | Ref: ${refRange} | Current status: ${r.status_flag}`;
    })
    .join("\n");

  return `You are a senior clinical pathologist reviewing lab test results and their assigned status tags for accuracy. This is batch ${batchNum} of ${totalBatches}.

${sexInfo}${ageInfo} Based in India. Use Indian clinical reference ranges where applicable.

For each test below, verify the status is clinically correct.

STATUS DEFINITIONS (from least to most severe):
- excellent: Value is in the optimal zone, better than just normal
- good: Value is solidly within the optimal range OR is 0/Negative for a "zero is ideal" test (bacteria, casts, crystals in urine)
- normal: Value is within standard reference range
- borderline_low / borderline_high: Within 10% of the range boundary, INSIDE the range
- low / high: Outside the reference range but not dangerous
- critical_low / critical_high: Dangerously outside range, potentially life-threatening

CRITICAL RULES — FOLLOW THESE EXACTLY:

1. URINE MICROSCOPY (bacteria, casts, crystals, epithelial cells, pus cells, RBC, WBC in urine):
   - Value of 0, "Nil", "None Seen", "Absent", or "Negative" = GOOD (not borderline_low, not low)
   - Very low values (0.1-1.0) = GOOD (negligible)
   - These are "zero is ideal" tests where absence is the best result

2. QUALITATIVE TESTS:
   - "Negative" / "Non-Reactive" for HBsAg, HIV, VDRL, Hepatitis = GOOD
   - "Positive" / "Reactive" = HIGH or CRITICAL_HIGH depending on test

3. URINE APPEARANCE TESTS:
   - Urine Color "Pale Yellow" or "Light Yellow" = GOOD
   - Urine Color "Yellow" = NORMAL
   - Urine Clarity "Clear" = GOOD
   - Urine pH 4.5-8.0 is normal range

4. COMMON MISCLASSIFICATIONS TO WATCH FOR:
   - WBC Count 4.0-11.0 thou/mm3 is the normal range. 6.1 is perfectly NORMAL, not critical_low
   - Platelet Count 150-400 thou/mm3 is normal. 145 is BORDERLINE_LOW (just below 150), not critical_high
   - Vitamin D 30-100 ng/mL is normal. 107 is slightly HIGH but not critical
   - TIBC 250-450 ug/dL is normal. 406 is NORMAL (well within range)
   - Hemoglobin male 13.0-17.0 g/dL: 17.4 is slightly HIGH, not critical
   - RBC Count male 4.5-5.5 million/uL: 5.97 is HIGH
   - Hematocrit male 40-50%: 52.8 is slightly HIGH
   - ESR male 0-15 mm/hr: 2 is GOOD (very low inflammation)
   - Fasting glucose 70-100 mg/dL: 95 is NORMAL (borderline_high only if >= 90)

5. CRITICAL STATUS should ONLY be for truly dangerous values needing immediate medical attention:
   - Glucose > 400 or < 40 mg/dL
   - Potassium > 6.0 or < 2.5 mEq/L
   - Sodium > 160 or < 120 mEq/L
   - Hemoglobin < 7 or > 20 g/dL
   - Platelets < 50 or > 1000 thou/mm3
   - WBC < 2.0 or > 30 thou/mm3
   - Creatinine > 4.0 mg/dL
   - Total Bilirubin > 5.0 mg/dL

TESTS TO REVIEW:

${resultLines}

Return a JSON array with ONLY the tests that need correction. If a test's status is already correct, do NOT include it.

RESPOND WITH ONLY VALID JSON (no markdown, no code fences):
[
  {
    "test_name": "exact test_name_standardized from above",
    "current_status": "the status shown above",
    "corrected_status": "the correct status",
    "corrected_reference_low": null,
    "corrected_reference_high": null,
    "reasoning": "brief clinical reasoning"
  }
]

If everything is correct, return: []`;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // Auth gate — reject unauthenticated requests
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }
  const supabaseClient = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!
  );
  const { data: { user }, error: authError } = await supabaseClient.auth.getUser(
    authHeader.replace('Bearer ', '')
  );
  if (authError || !user) {
    return new Response(JSON.stringify({ error: 'Unauthorized' }), {
      status: 401,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    });
  }

  const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    if (!OPENROUTER_API_KEY) {
      console.error("[audit-test-statuses] OPENROUTER_API_KEY not set");
      return new Response(
        JSON.stringify({ success: false, error: "API key not configured" }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 200,
        },
      );
    }

    const body: AuditRequest = await req.json();
    const { user_id, profile_id, record_id } = body;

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

    console.log(
      `[audit-test-statuses] Starting comprehensive audit for user ${user_id}, profile ${effectiveProfileId}${record_id ? `, record ${record_id}` : " (all records)"}`,
    );

    // 1. Load ALL test results for user (or specific record)
    let query = supabaseAdmin
      .from("medical_record_results")
      .select(
        "id, medical_record_id, test_name_standardized, test_name_original, value, value_text, unit, reference_range_low, reference_range_high, reference_range_text, status_flag, ai_validated, ai_validation_notes",
      )
      .eq("user_id", user_id)
      .eq("profile_id", effectiveProfileId);

    if (record_id) {
      query = query.eq("medical_record_id", record_id);
    }

    const { data: allResults, error: resultsError } = await query;

    if (resultsError || !allResults || allResults.length === 0) {
      console.warn(
        "[audit-test-statuses] No results found:",
        resultsError?.message,
      );
      return new Response(
        JSON.stringify({
          success: true,
          corrections_count: 0,
          total_results: 0,
          message: "No results to audit",
        }),
        {
          headers: { ...corsHeaders, "Content-Type": "application/json" },
          status: 200,
        },
      );
    }

    // 2. Get user profile for sex/age
    let userSex: string | null = null;
    let userAge: number | null = null;
    const { data: profileData } = await supabaseAdmin
      .from("user_profiles")
      .select("sex, date_of_birth")
      .eq("user_id", user_id)
      .eq("profile_id", effectiveProfileId)
      .maybeSingle();

    userSex = profileData?.sex ?? null;
    if (profileData?.date_of_birth) {
      const dob = new Date(profileData.date_of_birth);
      userAge = Math.floor(
        (Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000),
      );
    }

    console.log(
      `[audit-test-statuses] Found ${allResults.length} results to audit (sex: ${userSex}, age: ${userAge})`,
    );

    // 3. Process in batches of 25
    const BATCH_SIZE = 25;
    const batches: TestResult[][] = [];
    for (let i = 0; i < allResults.length; i += BATCH_SIZE) {
      batches.push(allResults.slice(i, i + BATCH_SIZE) as TestResult[]);
    }

    console.log(
      `[audit-test-statuses] Processing ${batches.length} batches of up to ${BATCH_SIZE} tests each`,
    );

    const allCorrections: (AICorrectionItem & { result_id: string })[] = [];
    let totalCost = 0;

    for (let batchIdx = 0; batchIdx < batches.length; batchIdx++) {
      const batch = batches[batchIdx];
      const prompt = buildAuditPrompt(
        batch,
        userSex,
        userAge,
        batchIdx + 1,
        batches.length,
      );

      console.log(
        `[audit-test-statuses] Batch ${batchIdx + 1}/${batches.length}: ${batch.length} tests`,
      );

      try {
        const response = await fetch(
          "https://openrouter.ai/api/v1/chat/completions",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${OPENROUTER_API_KEY}`,
              "HTTP-Referer": "https://healthguard.app",
              "X-Title": "HealthGuard Status Audit",
            },
            body: JSON.stringify({
              model: AUDIT_MODEL,
              messages: [{ role: "user", content: prompt }],
              max_tokens: 8192,
              temperature: 0.1,
            }),
          },
        );

        if (!response.ok) {
          const errText = await response.text();
          console.error(
            `[audit-test-statuses] Batch ${batchIdx + 1} API error (${response.status}):`,
            errText.substring(0, 300),
          );
          continue; // Skip this batch, don't fail entire audit
        }

        const responseData = await response.json();

        if (responseData.error) {
          console.error(
            `[audit-test-statuses] Batch ${batchIdx + 1} returned error:`,
            JSON.stringify(responseData.error).substring(0, 300),
          );
          continue;
        }

        // Track cost
        const usage = responseData.usage;
        if (usage) {
          const costMap: Record<string, { input: number; output: number }> = {
            "anthropic/claude-opus-4.6": { input: 5 / 1e6, output: 25 / 1e6 },
          };
          const rates = costMap[AUDIT_MODEL] ?? {
            input: 10 / 1e6,
            output: 30 / 1e6,
          };
          totalCost +=
            (usage.prompt_tokens ?? 0) * rates.input +
            (usage.completion_tokens ?? 0) * rates.output;
        }

        const rawContent =
          responseData.choices?.[0]?.message?.content ?? "";

        // Parse JSON
        let jsonStr = rawContent.trim();
        if (jsonStr.startsWith("```json")) jsonStr = jsonStr.slice(7);
        else if (jsonStr.startsWith("```")) jsonStr = jsonStr.slice(3);
        if (jsonStr.endsWith("```")) jsonStr = jsonStr.slice(0, -3);
        jsonStr = jsonStr.trim();

        let corrections: AICorrectionItem[];
        try {
          corrections = JSON.parse(jsonStr);
        } catch {
          const firstBracket = rawContent.indexOf("[");
          const lastBracket = rawContent.lastIndexOf("]");
          if (firstBracket !== -1 && lastBracket > firstBracket) {
            corrections = JSON.parse(
              rawContent.substring(firstBracket, lastBracket + 1),
            );
          } else {
            console.error(
              `[audit-test-statuses] Batch ${batchIdx + 1}: Could not parse JSON`,
              rawContent.substring(0, 300),
            );
            corrections = [];
          }
        }

        if (!Array.isArray(corrections)) corrections = [];

        console.log(
          `[audit-test-statuses] Batch ${batchIdx + 1}: ${corrections.length} corrections found`,
        );

        // Match corrections to result IDs
        for (const correction of corrections) {
          const matchingResult = batch.find(
            (r) =>
              r.test_name_standardized === correction.test_name ||
              r.test_name_original === correction.test_name,
          );
          if (matchingResult) {
            allCorrections.push({
              ...correction,
              result_id: matchingResult.id,
            });
          } else {
            console.warn(
              `[audit-test-statuses] No match for "${correction.test_name}"`,
            );
          }
        }
      } catch (batchErr) {
        console.error(
          `[audit-test-statuses] Batch ${batchIdx + 1} failed:`,
          batchErr instanceof Error ? batchErr.message : String(batchErr),
        );
      }
    }

    // 4. Apply all corrections
    const validStatuses = [
      "excellent",
      "good",
      "normal",
      "borderline_low",
      "borderline_high",
      "low",
      "high",
      "critical_low",
      "critical_high",
      "unknown",
    ];
    let appliedCount = 0;
    const appliedCorrections: {
      test_name: string;
      from: string;
      to: string;
      reasoning: string;
    }[] = [];

    for (const correction of allCorrections) {
      if (!validStatuses.includes(correction.corrected_status)) {
        console.warn(
          `[audit-test-statuses] Skipping invalid status "${correction.corrected_status}" for ${correction.test_name}`,
        );
        continue;
      }

      // Skip if corrected status is the same as current
      if (correction.corrected_status === correction.current_status) {
        continue;
      }

      const updateObj: Record<string, unknown> = {
        status_flag: correction.corrected_status,
        ai_validated: true,
        ai_validation_notes: `[Audit] ${correction.reasoning}`,
      };

      if (correction.corrected_reference_low != null) {
        updateObj.reference_range_low = correction.corrected_reference_low;
      }
      if (correction.corrected_reference_high != null) {
        updateObj.reference_range_high = correction.corrected_reference_high;
      }

      const { error: updateError } = await supabaseAdmin
        .from("medical_record_results")
        .update(updateObj)
        .eq("id", correction.result_id)
        .eq("profile_id", effectiveProfileId);

      if (updateError) {
        console.error(
          `[audit-test-statuses] Failed to update ${correction.test_name}:`,
          updateError.message,
        );
      } else {
        console.log(
          `[audit-test-statuses] CORRECTED: ${correction.test_name}: ${correction.current_status} → ${correction.corrected_status} (${correction.reasoning})`,
        );
        appliedCount++;
        appliedCorrections.push({
          test_name: correction.test_name,
          from: correction.current_status,
          to: correction.corrected_status,
          reasoning: correction.reasoning,
        });
      }
    }

    // 5. Mark all non-corrected results as AI validated
    const correctedIds = allCorrections.map((c) => c.result_id);
    const uncorrectedResults = (allResults as TestResult[]).filter(
      (r) => !correctedIds.includes(r.id),
    );
    if (uncorrectedResults.length > 0) {
      const uncorrectedIds = uncorrectedResults.map((r) => r.id);
      // Update in batches of 100 to avoid query limits
      for (let i = 0; i < uncorrectedIds.length; i += 100) {
        const batch = uncorrectedIds.slice(i, i + 100);
        await supabaseAdmin
          .from("medical_record_results")
          .update({ ai_validated: true })
          .in("id", batch)
          .eq("profile_id", effectiveProfileId);
      }
    }

    console.log(
      `[audit-test-statuses] COMPLETE — ${appliedCount} corrections applied out of ${allResults.length} total results. Cost: $${totalCost.toFixed(4)}`,
    );

    return new Response(
      JSON.stringify({
        success: true,
        corrections_count: appliedCount,
        total_results: allResults.length,
        total_cost: totalCost,
        corrections: appliedCorrections,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      },
    );
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[audit-test-statuses] ERROR:`, errorMessage);

    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 200,
      },
    );
  }
});
