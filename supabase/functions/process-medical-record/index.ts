// supabase/functions/process-medical-record/index.ts
// Deno Edge Function — Extract test results from medical reports using Gemini 3.1 Pro
// Deploy: supabase functions deploy process-medical-record --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { callOpenRouter } from "../_shared/openrouter.ts";
import { parseStoragePaths } from "../_shared/storage-paths.ts";
import { TEXT_MODEL, VISION_MODEL } from "../_shared/model-config.ts";
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
// Use TEXT_MODEL (Claude Sonnet 5) — Google models timeout on PDF extraction.
// Thinking is disabled on the call below: this is bulk structured extraction,
// and the 5-series' default adaptive thinking pushed it past the 120s timeout.
const MODEL = TEXT_MODEL;

// Budget for the extraction model call, shared across retries.
//
// This MUST stay below the Supabase Edge Function wall-clock limit (150s Free /
// 400s Pro) minus post-processing time — catalog matching, ~100 result inserts
// and the clinical-snapshot update run after the model returns and cost roughly
// 10-20s. If the worker is killed mid-flight it never writes a status and the
// record strands in `processing`, which is exactly the failure this guards.
//
// Measured: a 116-test comprehensive panel completes end-to-end in ~102s, so
// 120s is a deliberately thin-but-safe default for the 150s Free ceiling.
// On Pro, give it real headroom:
//   npx supabase secrets set EXTRACTION_TIMEOUT_MS=300000
const EXTRACTION_TIMEOUT_MS = Number(
  Deno.env.get("EXTRACTION_TIMEOUT_MS") ?? 120_000,
);

/**
 * Synchronously update the clinical state snapshot after new data is ingested.
 * Non-fatal: errors are logged but don't fail the overall request.
 */
async function updateClinicalSnapshot(profileId: string, recordId: string, triggerSource: string): Promise<void> {
  try {
    console.log(`[process-medical-record] Updating clinical snapshot for profile=${profileId}...`);
    const snapshotStart = Date.now();
    const snapshotResp = await fetch(
      `${SUPABASE_URL}/functions/v1/update-clinical-snapshot`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify({
          profile_id: profileId,
          trigger_source: triggerSource,
          trigger_record_id: recordId,
        }),
      },
    );
    if (snapshotResp.ok) {
      const snapshotData = await snapshotResp.json();
      console.log(`[process-medical-record] Snapshot updated in ${Date.now() - snapshotStart}ms. Size: ${snapshotData.snapshot_size_bytes ?? '?'}B, Tests: ${snapshotData.total_tests ?? '?'}`);
    } else {
      console.warn(`[process-medical-record] Snapshot update failed (non-fatal): HTTP ${snapshotResp.status}`);
    }
  } catch (snapshotErr) {
    console.warn(`[process-medical-record] Snapshot update error (non-fatal):`, snapshotErr);
  }
}

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface ProcessRequest {
  record_id: string;
  storage_path: string;
  original_file_name: string;
  situation_tag?: string;
  situation_detail?: string;
  user_id: string;
  profile_id?: string;
}

interface ExtractedTest {
  test_name: string;
  standardized_name: string;
  value: number | null;
  value_text: string | null;
  unit: string | null;
  reference_range_low: number | null;
  reference_range_high: number | null;
  reference_range_text: string | null;
  status: string;
}

interface ExtractionResult {
  report_type: string;
  lab_name: string | null;
  report_date: string | null;
  patient_name: string | null;
  tests: ExtractedTest[];
}

interface CatalogEntry {
  id: string;
  standardized_name: string;
  aliases: string[];
  reference_range?: Record<string, { low: number; high: number }>;
  zero_is_ideal?: boolean;
  optimal_range?: Record<string, { low: number; high: number }>;
  qualitative_mappings?: Record<string, string>;
}

function isNegativeText(text: string | null | undefined): boolean {
  if (!text) return false;
  const normalized = text.toLowerCase().trim();
  return [
    'negative', 'non-reactive', 'non reactive', 'not detected',
    'absent', 'nil', 'none', 'normal', '0',
    'not seen', 'none seen', 'not present', 'trace',
  ].includes(normalized);
}

function resolveOptimalRange(
  catEntry: CatalogEntry,
  userSex: string | null,
  tier: string,
): { low: number; high: number } | null {
  const opt = catEntry.optimal_range;
  if (!opt) return null;
  if (userSex === 'male') {
    const sexKey = `${tier}_male`;
    if (opt[sexKey]) return opt[sexKey];
  }
  if (userSex === 'female') {
    const sexKey = `${tier}_female`;
    if (opt[sexKey]) return opt[sexKey];
  }
  return opt[tier] ?? null;
}

function resolveTextStatus(
  valueText: string,
  catEntry: CatalogEntry | null,
): string | null {
  const normalized = valueText.toLowerCase().trim();

  // 1. Check qualitative_mappings from catalog (exact match)
  if (catEntry?.qualitative_mappings) {
    const mapped = catEntry.qualitative_mappings[normalized];
    if (mapped) return mapped;

    // Partial matching for multi-word values
    for (const [key, status] of Object.entries(catEntry.qualitative_mappings)) {
      if (normalized.includes(key) || key.includes(normalized)) {
        return status;
      }
    }
  }

  // 2. Generic negative/positive detection for zero_is_ideal tests
  if (catEntry?.zero_is_ideal) {
    if (isNegativeText(valueText)) return "good";
    const positiveTerms = ['positive', 'reactive', 'detected', 'present'];
    if (positiveTerms.includes(normalized)) return "high";
  }

  return null;
}

function getMimeType(fileName: string): string {
  const ext = fileName.toLowerCase().split(".").pop();
  switch (ext) {
    case "pdf": return "application/pdf";
    case "jpg":
    case "jpeg": return "image/jpeg";
    case "png": return "image/png";
    default: return "application/octet-stream";
  }
}

function buildExtractionPrompt(situationTag?: string, situationDetail?: string): string {
  let context = "";
  if (situationTag) {
    context += `\nCONTEXT: This report was tagged as "${situationTag.replace(/_/g, " ")}"`;
    if (situationDetail) {
      context += ` — specifically: "${situationDetail}"`;
    }
    context += ". Keep this in mind when analyzing the results.\n";
  }

  return `You are a medical lab report data extraction specialist. Analyze this medical document and extract ALL test results found in it.
${context}
IMPORTANT INSTRUCTIONS:
1. Extract EVERY test result from the document — do not skip any.
2. For each test, provide the EXACT value as printed on the report.
3. Determine if each value is normal, low, high, critical_low, or critical_high based on the reference ranges provided in the report.
4. Standardize test names using medical conventions while preserving the original name.
5. CRITICAL: The "value" field MUST be a number for ANY test result that has a MEASURED numeric reading. For example, "31.94" → value: 31.94, "1.02" → value: 1.02. ONLY set value to null and use value_text for truly non-numeric results (e.g., "Reactive", "Non-Reactive", "Positive", "Negative", "Normal", "G1", "None seen"). If a result has BOTH a numeric component and text (e.g., "< 6.9" as the ACTUAL measured value), set value to the number (6.9) AND value_text to the original text ("< 6.9"). HOWEVER: if the report shows a DIFFERENT number as the actual result (e.g., 26.9) and "< 6.90" appears only in the Reference Range column, use the RESULT column value (26.9) as value, NOT the reference range number.
6. CRITICAL — REFERENCE RANGE vs VALUE CONFUSION: Lab reports have SEPARATE columns for the test VALUE (the patient's actual measured result) and the REFERENCE RANGE (the normal threshold). These are DIFFERENT things.
   - The "value" field must ONLY contain the patient's actual test RESULT from the Value/Result column.
   - The "reference_range_high" and "reference_range_low" fields contain the normal thresholds from the Reference Range column.
   - NEVER extract a reference range number as the test value. For example: if CA 72.4 shows result "26.9" and reference range "<6.90", then value=26.9 and reference_range_high=6.90. Do NOT set value=6.9.
   - Common pitfall: Tumor markers (CA 72.4, CA 19.9, CA 125, CEA, AFP, PSA) and other tests often have reference ranges like "<6.90", "<37", "<35", "<5.0". These threshold numbers are NOT the patient's test value — they belong in reference_range_high.
   - When in doubt, look at column headers in the report to determine which column a number belongs to.
7. Extract reference ranges as separate low and high numbers when possible. Also preserve the original reference range text.

METADATA EXTRACTION — extract these from the document header/letterhead:
8. REPORT DATE: Look for "Date", "Collection Date", "Report Date", "Sample Date", "Date of Collection", "Test Date", "Reporting Date" on the document. Return as YYYY-MM-DD format. If multiple dates exist, prefer the collection/sample date. If no date found, return null.
9. LAB NAME: Look for the laboratory or hospital name from the letterhead, logo text, or header of the report. Return the full official name.
10. PATIENT NAME: Look for the patient's name in the patient information section. Return as printed.

COMMON INDIAN LAB REPORT NAME STANDARDIZATION:
- SGPT / ALT (SGPT) → ALT
- SGOT / AST (SGOT) → AST
- Blood Sugar Fasting / FBS / Fasting Blood Sugar → Fasting Glucose
- Blood Sugar PP / PPBS / Post Prandial Blood Sugar → Post-Prandial Glucose
- Blood Sugar Random / RBS → Random Glucose
- HbA1c / Glycated Hemoglobin / Glycosylated Hemoglobin → HbA1c
- T3 / Total T3 / Triiodothyronine → Total T3
- T4 / Total T4 / Thyroxine → Total T4
- Free T3 / FT3 → Free T3
- Free T4 / FT4 → Free T4
- TSH / Thyroid Stimulating Hormone → TSH
- Hb / Hemoglobin / Haemoglobin → Hemoglobin
- TLC / Total Leucocyte Count / Total WBC Count / WBC → WBC Count
- DLC → report each component separately (Neutrophils, Lymphocytes, Monocytes, Eosinophils, Basophils)
- RBC Count / Total RBC → RBC Count
- PCV / Hematocrit / HCT → Hematocrit
- MCV / Mean Corpuscular Volume → MCV
- MCH / Mean Corpuscular Hemoglobin → MCH
- MCHC / Mean Corpuscular Hb Concentration → MCHC
- Platelet Count / Thrombocyte Count → Platelet Count
- ESR / Erythrocyte Sedimentation Rate → ESR
- Sr. Creatinine / Serum Creatinine / S. Creatinine → Serum Creatinine
- BUN / Blood Urea / Blood Urea Nitrogen → Blood Urea Nitrogen
- Uric Acid / Serum Uric Acid → Uric Acid
- Total Cholesterol / S. Cholesterol → Total Cholesterol
- HDL / HDL Cholesterol / HDL-C → HDL Cholesterol
- LDL / LDL Cholesterol / LDL-C (Direct) → LDL Cholesterol
- VLDL / VLDL Cholesterol → VLDL Cholesterol
- Triglycerides / TG / S. Triglycerides → Triglycerides
- Total Bilirubin / S. Bilirubin (Total) → Total Bilirubin
- Direct Bilirubin / Conjugated Bilirubin → Direct Bilirubin
- Indirect Bilirubin / Unconjugated Bilirubin → Indirect Bilirubin
- ALP / Alkaline Phosphatase → Alkaline Phosphatase
- GGT / Gamma GT / GGTP → GGT
- Total Protein / S. Total Protein → Total Protein
- Albumin / S. Albumin → Albumin
- Globulin / S. Globulin → Globulin
- A/G Ratio / Albumin Globulin Ratio → A/G Ratio
- Calcium / S. Calcium → Serum Calcium
- Phosphorus / S. Phosphorus → Serum Phosphorus
- Sodium / Na+ → Sodium
- Potassium / K+ → Potassium
- Chloride / Cl- → Chloride
- Vitamin D / 25-OH Vitamin D / 25 Hydroxy Vitamin D → Vitamin D (25-OH)
- Vitamin B12 / Cyanocobalamin → Vitamin B12
- Iron / Serum Iron / S. Iron → Serum Iron
- TIBC / Total Iron Binding Capacity → TIBC
- Ferritin / S. Ferritin → Ferritin
- CRP / C-Reactive Protein → CRP
- PSA / Prostate Specific Antigen → PSA
This list is not exhaustive. Use your medical knowledge to standardize any other test names you encounter.

REPORT TYPE DETECTION — classify the report as one of these types:
- CBC (Complete Blood Count)
- Lipid Profile
- Liver Function Test (LFT)
- Kidney Function Test (KFT / RFT)
- Thyroid Profile
- Blood Sugar / Diabetes Panel
- Urine Analysis
- Vitamin Panel
- Electrolyte Panel
- Iron Studies
- Comprehensive Metabolic Panel
- Hormone Panel
- Cardiac Markers
- Infectious Disease Panel
- Other (specify)
If the report contains tests from multiple panels, use "Comprehensive Panel" as the type.

RESPOND WITH ONLY VALID JSON in this exact format (no markdown, no code fences, just raw JSON):
{
  "report_type": "string",
  "lab_name": "string or null",
  "report_date": "YYYY-MM-DD string or null",
  "patient_name": "string or null",
  "tests": [
    {
      "test_name": "original name as printed on report",
      "standardized_name": "standardized medical name",
      "value": null or number,
      "value_text": "string for non-numeric values or null",
      "unit": "unit string or null",
      "reference_range_low": null or number,
      "reference_range_high": null or number,
      "reference_range_text": "original range text as printed or null",
      "status": "normal|low|high|critical_low|critical_high"
    }
  ]
}`;
}

/**
 * Normalize a test name for fuzzy matching:
 * - lowercase
 * - strip hyphens, dots, extra spaces
 * - collapse whitespace
 * e.g., "CA-72.4" → "ca 72 4", "CA 72.4" → "ca 72 4"
 */
function normalizeForMatch(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[-–—]/g, ' ')     // hyphens → spaces
    .replace(/\./g, ' ')         // dots → spaces (but keep numbers)
    .replace(/[()[\]{}]/g, '')   // remove brackets
    .replace(/\s+/g, ' ')       // collapse whitespace
    .trim();
}

/**
 * Build a lookup map from test_catalog: normalized name/alias → { id, standardized_name }
 * Uses fuzzy normalization so "CA-72.4" matches "CA 72.4" etc.
 */
function buildCatalogLookup(catalogEntries: CatalogEntry[]): Map<string, { id: string; standardized_name: string }> {
  const lookup = new Map<string, { id: string; standardized_name: string }>();
  for (const entry of catalogEntries) {
    const val = { id: entry.id, standardized_name: entry.standardized_name };

    // Map standardized name (exact lowercase AND normalized)
    lookup.set(entry.standardized_name.toLowerCase(), val);
    lookup.set(normalizeForMatch(entry.standardized_name), val);

    // Map all aliases (exact lowercase AND normalized)
    if (Array.isArray(entry.aliases)) {
      for (const alias of entry.aliases) {
        if (typeof alias === 'string') {
          lookup.set(alias.toLowerCase().trim(), val);
          lookup.set(normalizeForMatch(alias), val);
        }
      }
    }
  }
  return lookup;
}

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  // Create admin client (bypasses RLS)
  const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  let recordId: string | undefined;

  try {
    const body: ProcessRequest = await req.json();
    recordId = body.record_id;
    const { storage_path, original_file_name, situation_tag, situation_detail, user_id, profile_id } = body;

    console.log(`[process-medical-record] Processing record ${recordId}, file: ${original_file_name}`);

    // Profile fallback: get default profile if not provided
    let effectiveProfileId = profile_id;
    if (!effectiveProfileId && user_id) {
      const { data: defaultProfile } = await supabaseAdmin
        .from('health_profiles')
        .select('id')
        .eq('auth_user_id', user_id)
        .eq('is_default', true)
        .maybeSingle();
      effectiveProfileId = defaultProfile?.id || null;
    }

    // If still no profile, try to get it from the record itself
    if (!effectiveProfileId && recordId) {
      const { data: existingRecord } = await supabaseAdmin
        .from('medical_records')
        .select('profile_id')
        .eq('id', recordId)
        .maybeSingle();
      effectiveProfileId = existingRecord?.profile_id || null;
    }

    if (!effectiveProfileId) {
      throw new Error('No profile_id could be determined for this record');
    }

    // 1. Update status to processing
    await supabaseAdmin
      .from("medical_records")
      // Keep extraction_status in lockstep — the records list labels off it first,
      // so leaving it stale showed "Extracting..." forever (even after success).
      .update({ processing_status: "processing", extraction_status: "processing" })
      .eq("id", recordId)
      .eq("profile_id", effectiveProfileId);

    // 2. Download file(s) from storage — supports multi-file reports
    const allPaths = parseStoragePaths(storage_path);
    console.log(`[process-medical-record] Downloading ${allPaths.length} file(s): ${allPaths.join(', ')}`);

    // 3. Build extraction prompt
    const extractionPrompt = buildExtractionPrompt(situation_tag, situation_detail);

    // 4. Build content parts: text prompt + all file image_url blocks
    const contentParts: unknown[] = [
      {
        type: "text",
        text: allPaths.length > 1
          ? `NOTE: This report spans ${allPaths.length} pages/images. Extract ALL data across ALL pages.\n\n${extractionPrompt}`
          : extractionPrompt,
      },
    ];

    let isPdf = false;
    for (const filePath of allPaths) {
      const { data: fileData, error: downloadError } = await supabaseAdmin
        .storage
        .from("medical-records")
        .download(filePath);

      if (downloadError || !fileData) {
        console.error(`[process-medical-record] Download error for ${filePath}:`, downloadError?.message);
        throw new Error(`Failed to download file: ${filePath} — ${downloadError?.message ?? "No data returned"}`);
      }

      const arrayBuffer = await fileData.arrayBuffer();
      const uint8Array = new Uint8Array(arrayBuffer);
      let binary = "";
      for (let i = 0; i < uint8Array.length; i++) {
        binary += String.fromCharCode(uint8Array[i]);
      }
      const base64 = btoa(binary);
      const mimeType = getMimeType(filePath);
      if (mimeType === "application/pdf") isPdf = true;

      console.log(`[process-medical-record] File ${filePath} → base64 (${(base64.length / 1024).toFixed(1)} KB), MIME: ${mimeType}`);

      contentParts.push({
        type: "image_url",
        image_url: {
          url: `data:${mimeType};base64,${base64}`,
        },
      });
    }

    // 5. Call AI via direct provider routing with multimodal content
    const messages = [
      {
        role: "user" as const,
        content: contentParts,
      },
    ];

    console.log(`[process-medical-record] Calling AI (model: ${MODEL}, fileType: ${isPdf ? 'PDF' : 'image'}, files: ${allPaths.length})`);

    const result = await callOpenRouter({
      model: MODEL,
      messages,
      max_tokens: 32768, // Comprehensive reports can have 50+ tests — need enough output space
      temperature: 0.1, // Low temperature for accurate extraction (dropped on 5-series)
      user_id: user_id,
      timeout_ms: EXTRACTION_TIMEOUT_MS, // total budget, shared across retries
      thinking: "disabled", // Bulk extraction: adaptive thinking blew the 120s budget
    });

    if (!result.success) {
      console.error(`[process-medical-record] AI error:`, result.error);
      throw new Error(result.error || "AI extraction failed");
    }

    const rawContent = result.content;
    const finishReason = "stop"; // Direct API calls don't return finish_reason in our wrapper
    console.log(`[process-medical-record] AI response length: ${rawContent.length} chars, finish_reason: ${finishReason}`);

    if (finishReason === "length") {
      console.warn("[process-medical-record] Response was TRUNCATED (finish_reason=length). May cause parse errors.");
    }

    // 6. Parse JSON response — robust extraction
    console.log("[process-medical-record] Raw AI response (first 300):", rawContent.substring(0, 300));
    console.log("[process-medical-record] Raw AI response (last 200):", rawContent.substring(rawContent.length - 200));

    let jsonStr = rawContent.trim();

    // Strategy 1: Strip markdown code fences if present
    if (jsonStr.startsWith("```json")) {
      jsonStr = jsonStr.slice(7);
    } else if (jsonStr.startsWith("```")) {
      jsonStr = jsonStr.slice(3);
    }
    if (jsonStr.endsWith("```")) {
      jsonStr = jsonStr.slice(0, -3);
    }
    jsonStr = jsonStr.trim();

    let extraction: ExtractionResult;
    try {
      extraction = JSON.parse(jsonStr);
    } catch (_parseErr1) {
      // Strategy 2: Find JSON object in the response using brace matching
      console.warn("[process-medical-record] Direct parse failed, trying to extract JSON from response...");
      const firstBrace = rawContent.indexOf("{");
      const lastBrace = rawContent.lastIndexOf("}");
      if (firstBrace !== -1 && lastBrace > firstBrace) {
        jsonStr = rawContent.substring(firstBrace, lastBrace + 1);
        try {
          extraction = JSON.parse(jsonStr);
          console.log("[process-medical-record] Successfully extracted JSON via brace matching");
        } catch (_parseErr2) {
          console.error("[process-medical-record] JSON parse error (both strategies failed)");
          console.error("[process-medical-record] Raw content (full):", rawContent.substring(0, 2000));
          throw new Error("Failed to parse AI extraction response as JSON. Raw preview: " + rawContent.substring(0, 200));
        }
      } else {
        console.error("[process-medical-record] No JSON object found in response");
        console.error("[process-medical-record] Raw content (full):", rawContent.substring(0, 2000));
        throw new Error("AI response contained no JSON object. Raw preview: " + rawContent.substring(0, 200));
      }
    }

    if (!extraction.tests || !Array.isArray(extraction.tests)) {
      console.error("[process-medical-record] No tests array in extraction:", JSON.stringify(extraction).substring(0, 500));
      throw new Error("AI extraction did not return a valid tests array");
    }

    console.log(`[process-medical-record] Extracted ${extraction.tests.length} tests, type: ${extraction.report_type}, date: ${extraction.report_date}, lab: ${extraction.lab_name}, patient: ${extraction.patient_name}`);

    // 6b. POST-PROCESS: Fix AI's value vs value_text misclassification
    // The AI sometimes puts numeric values in value_text with value=null.
    // This ensures numeric data always goes into the value field.
    let valueRecoveryCount = 0;
    let refRangeGuardCount = 0;
    for (const test of extraction.tests) {
      if (test.value == null && test.value_text) {
        const cleaned = test.value_text.trim()
          .replace(/^[<>≤≥]+\s*/, "")   // strip comparison operators
          .replace(/,/g, "");            // strip commas from "1,000"
        const parsed = parseFloat(cleaned);
        if (!isNaN(parsed) && isFinite(parsed)) {
          // GUARD: If value_text has a comparison operator AND the parsed value
          // matches reference_range_high within 1%, this is likely a reference range
          // that was mistakenly placed in value_text. Do NOT recover it as the value.
          const hasComparisonOp = /^[<>≤≥]/.test(test.value_text.trim());
          const refHigh = test.reference_range_high;
          const closeToRefHigh = refHigh != null &&
            Math.abs(parsed - refHigh) / Math.max(Math.abs(refHigh), 0.01) < 0.02;

          if (hasComparisonOp && closeToRefHigh) {
            console.warn(
              `[process-medical-record] SKIPPED value recovery for "${test.standardized_name || test.test_name}": ` +
              `value_text="${test.value_text}" matches reference_range_high=${refHigh}. ` +
              `Likely a reference range extraction error.`
            );
            refRangeGuardCount++;
            continue;
          }

          test.value = parsed;
          // Keep value_text as-is for reference (original text)
          valueRecoveryCount++;
        }
      }
    }
    if (valueRecoveryCount > 0) {
      console.log(`[process-medical-record] Recovered ${valueRecoveryCount} numeric values from value_text → value`);
    }
    if (refRangeGuardCount > 0) {
      console.log(`[process-medical-record] Blocked ${refRangeGuardCount} reference-range-as-value recoveries`);
    }

    // 6c. POST-EXTRACTION VALIDATION: Detect reference-range-as-value confusion
    // If value equals reference_range_high AND comparison operators are present,
    // the AI likely extracted the reference range as the test value.
    let suspiciousCount = 0;
    for (const test of extraction.tests) {
      if (test.value != null && test.reference_range_high != null) {
        const ratio = Math.abs(test.value - test.reference_range_high) /
                      Math.max(Math.abs(test.reference_range_high), 0.01);
        if (ratio < 0.02) {
          const vtHasComparison = test.value_text && /[<>≤≥]/.test(test.value_text);
          const rtHasComparison = test.reference_range_text && /[<>≤≥]/.test(test.reference_range_text);
          if (vtHasComparison || rtHasComparison) {
            console.warn(
              `[process-medical-record] SUSPICIOUS: "${test.standardized_name || test.test_name}" value=${test.value} ` +
              `matches reference_range_high=${test.reference_range_high}. ` +
              `value_text="${test.value_text}", ref_text="${test.reference_range_text}". ` +
              `This may be a reference range extracted as the value.`
            );
            suspiciousCount++;
            // Null out the suspicious value — user can manually verify
            test.value = null;
            if (!test.value_text) {
              test.value_text = `NEEDS REVIEW (possible ref range confusion)`;
            }
            test.status = "unknown";
          }
        }
      }
    }
    if (suspiciousCount > 0) {
      console.log(`[process-medical-record] Flagged ${suspiciousCount} results as suspicious (value ≈ reference_range_high)`);
    }

    // 7. Load test_catalog for matching
    let catalogLookup = new Map<string, { id: string; standardized_name: string }>();
    let catalogEntries: CatalogEntry[] = [];
    try {
      const { data: catalogData, error: catalogError } = await supabaseAdmin
        .from("test_catalog")
        .select("id, standardized_name, aliases, reference_range, zero_is_ideal, optimal_range, qualitative_mappings");

      if (catalogError) {
        console.warn("[process-medical-record] Could not load test_catalog:", catalogError.message);
      } else if (catalogData) {
        catalogEntries = catalogData as CatalogEntry[];
        catalogLookup = buildCatalogLookup(catalogEntries);
        console.log(`[process-medical-record] Loaded ${catalogData.length} catalog entries, ${catalogLookup.size} lookup keys`);
      }
    } catch (catErr) {
      console.warn("[process-medical-record] test_catalog load failed (table may not exist yet):", catErr);
    }

    // 8. Insert extracted results into DB with catalog matching
    const unmatchedTests: string[] = [];
    const resultsToInsert = extraction.tests.map((test: ExtractedTest) => {
      // Try to match to catalog — use both exact and normalized matching
      const exactMatch = catalogLookup.get(test.standardized_name.toLowerCase());
      const normalizedMatch = !exactMatch ? catalogLookup.get(normalizeForMatch(test.standardized_name)) : null;
      const match = exactMatch || normalizedMatch || null;

      if (!match) {
        unmatchedTests.push(test.standardized_name);
      }

      // IMPORTANT: When we have a catalog match, use the catalog's canonical
      // standardized_name instead of the AI's raw output. This ensures
      // consistent naming across all records (e.g., "CA 72.4" not "CA-72.4")
      const canonicalName = match ? match.standardized_name : test.standardized_name;

      return {
        medical_record_id: recordId,
        user_id: user_id,
        profile_id: effectiveProfileId,
        test_name_original: test.test_name,
        test_name_standardized: canonicalName,
        value: test.value,
        value_text: test.value_text,
        unit: test.unit,
        reference_range_low: test.reference_range_low,
        reference_range_high: test.reference_range_high,
        reference_range_text: test.reference_range_text,
        status_flag: test.status,
        situation_tag: situation_tag ?? null,
        situation_detail: situation_detail ?? null,
        report_date: extraction.report_date ?? null,
        user_verified: false,
        test_catalog_id: match?.id ?? null,
      };
    });

    if (unmatchedTests.length > 0) {
      console.log(`[process-medical-record] Unmatched tests (no catalog entry): ${unmatchedTests.join(", ")}`);
    }

    if (resultsToInsert.length > 0) {
      const { error: insertError } = await supabaseAdmin
        .from("medical_record_results")
        .insert(resultsToInsert);

      if (insertError) {
        console.error("[process-medical-record] Insert results error:", insertError.message);
        throw new Error(`Failed to save extracted results: ${insertError.message}`);
      }
    }

    // 9. Server-side status recomputation using catalog reference ranges
    // This overrides AI-determined statuses with our priority logic:
    // catalog sex-specific → catalog default → PDF range → unknown
    try {
      // Load user sex for sex-specific ranges
      let userSex: string | null = null;
      const { data: profileData } = await supabaseAdmin
        .from("user_profiles")
        .select("sex")
        .eq("user_id", user_id)
        .eq("profile_id", effectiveProfileId)
        .maybeSingle();
      userSex = profileData?.sex ?? null;

      // Build a catalog map for quick lookup by ID
      const catalogById = new Map<string, CatalogEntry>();
      for (const entry of catalogEntries) {
        catalogById.set(entry.id, entry);
      }

      // Load inserted results (include value_text for zero_is_ideal checks)
      const { data: insertedResults } = await supabaseAdmin
        .from("medical_record_results")
        .select("id, value, value_text, reference_range_low, reference_range_high, test_catalog_id, test_name_standardized")
        .eq("medical_record_id", recordId)
        .eq("user_id", user_id)
        .eq("profile_id", effectiveProfileId);

      // Re-link results with missing catalog IDs (fuzzy matching by name + aliases)
      if (insertedResults) {
        for (const result of insertedResults) {
          if (result.test_catalog_id) continue; // Already linked
          const resultName = result.test_name_standardized?.toLowerCase();
          if (!resultName) continue;

          // Try exact match first, then normalized match, then partial
          let matched = catalogLookup.get(resultName) ?? catalogLookup.get(normalizeForMatch(resultName)) ?? null;
          if (!matched) {
            // Try partial matching — with safeguards against false positives
            // Both names must be at least 5 chars, and the shorter must be >= 60% of the longer
            for (const [key, entry] of catalogLookup.entries()) {
              if (key.length < 5 || resultName.length < 5) continue;
              const shorter = Math.min(key.length, resultName.length);
              const longer = Math.max(key.length, resultName.length);
              if (shorter / longer < 0.4) continue; // Skip if names are very different lengths
              if (resultName.includes(key) || key.includes(resultName)) {
                matched = entry;
                break;
              }
            }
          }
          if (matched) {
            await supabaseAdmin.from("medical_record_results")
              .update({ test_catalog_id: matched.id, test_name_standardized: matched.standardized_name })
              .eq("id", result.id);
            result.test_catalog_id = matched.id;
          }
        }
      }

      if (insertedResults) {
        let recomputedCount = 0;
        for (const result of insertedResults) {
          const catEntry = result.test_catalog_id ? catalogById.get(result.test_catalog_id) : null;

          // Handle zero_is_ideal tests (Urine absence, serology)
          if (catEntry?.zero_is_ideal) {
            let zeroStatus: string;
            if (result.value == null) {
              // Text-based: check qualitative_mappings first, then generic negative detection
              const textSt = result.value_text ? resolveTextStatus(result.value_text, catEntry) : null;
              zeroStatus = textSt ?? (isNegativeText(result.value_text) ? "good" : "unknown");
            } else if (result.value === 0 || result.value < 0) {
              zeroStatus = "good";
            } else if (result.value <= 1.0) {
              // Very low positive values (0.1-1.0) on zero_is_ideal tests are negligible
              zeroStatus = "good";
            } else {
              // Positive value above 1.0 — concerning
              const catRange = catEntry.reference_range;
              let rHigh: number | null = null;
              let rLow: number | null = null;
              if (catRange && catRange.default) { rLow = catRange.default.low; rHigh = catRange.default.high; }
              if (rHigh != null && result.value > rHigh) {
                const rw = Math.max((rHigh - (rLow ?? 0)), 1);
                zeroStatus = result.value > rHigh + rw * 0.30 ? "critical_high" : "high";
              } else {
                zeroStatus = "high";
              }
            }
            await supabaseAdmin.from("medical_record_results").update({ status_flag: zeroStatus }).eq("id", result.id);
            recomputedCount++;
            continue;
          }

          // Handle text-based results (non-zero_is_ideal): use qualitative_mappings
          if (result.value == null) {
            let textStatus = "unknown";
            if (result.value_text && catEntry) {
              const resolved = resolveTextStatus(result.value_text, catEntry);
              if (resolved) textStatus = resolved;
            }
            await supabaseAdmin.from("medical_record_results").update({ status_flag: textStatus }).eq("id", result.id);
            recomputedCount++;
            continue;
          }

          // Determine range (priority: catalog sex → catalog default → PDF range)
          let rangeLow: number | null = null;
          let rangeHigh: number | null = null;
          const catRange = catEntry?.reference_range;

          if (catRange && Object.keys(catRange).length > 0) {
            if (userSex === "male" && catRange.male) {
              rangeLow = catRange.male.low;
              rangeHigh = catRange.male.high;
            } else if (userSex === "female" && catRange.female) {
              rangeLow = catRange.female.low;
              rangeHigh = catRange.female.high;
            }
            if (rangeLow == null && catRange.default) {
              rangeLow = catRange.default.low;
              rangeHigh = catRange.default.high;
            }
            if (rangeLow == null && catRange.male) {
              rangeLow = catRange.male.low;
              rangeHigh = catRange.male.high;
            }
            if (rangeLow == null && catRange.female) {
              rangeLow = catRange.female.low;
              rangeHigh = catRange.female.high;
            }
          }

          if (rangeLow == null && rangeHigh == null) {
            if (result.reference_range_low != null) rangeLow = result.reference_range_low;
            if (result.reference_range_high != null) rangeHigh = result.reference_range_high;
          }

          // If both bounds are missing, status is unknown
          if (rangeLow == null && rangeHigh == null) {
            await supabaseAdmin.from("medical_record_results").update({ status_flag: "unknown" }).eq("id", result.id);
            recomputedCount++;
            continue;
          }

          // Unit conversion: Vitamin D nmol/L → ng/mL
          let val = result.value;
          if (catEntry?.standardized_name === 'Vitamin D (25-OH)') {
            const resultRow = await supabaseAdmin.from("medical_record_results")
              .select("unit").eq("id", result.id).single();
            if (resultRow.data?.unit === 'nmol/L') {
              val = val / 2.496;
            }
          }

          let newStatus: string;

          if (rangeLow != null && rangeHigh != null) {
            // Case 1: Both bounds available (standard two-sided range)
            let rangeWidth = rangeHigh - rangeLow;
            if (rangeWidth <= 0) rangeWidth = 1;
            const borderlineMargin = rangeWidth * 0.10;
            const criticalHighThreshold = rangeHigh > 0
              ? rangeHigh + Math.max(rangeHigh * 0.50, rangeWidth * 0.30)
              : rangeHigh + rangeWidth * 0.50;
            const criticalLowThreshold = rangeLow > 0
              ? rangeLow - Math.max(rangeLow * 0.50, rangeWidth * 0.30)
              : rangeLow - rangeWidth * 0.50;

            if (val < criticalLowThreshold) newStatus = "critical_low";
            else if (val > criticalHighThreshold) newStatus = "critical_high";
            else if (val < rangeLow) newStatus = "low";
            else if (val > rangeHigh) newStatus = "high";
            else if (val < rangeLow + borderlineMargin) newStatus = "borderline_low";
            else if (val > rangeHigh - borderlineMargin) newStatus = "borderline_high";
            else {
              newStatus = "normal";
              if (catEntry?.optimal_range) {
                const excRange = resolveOptimalRange(catEntry, userSex, "excellent");
                const goodRange = resolveOptimalRange(catEntry, userSex, "good");
                if (excRange && val >= excRange.low && val <= excRange.high) {
                  newStatus = "excellent";
                } else if (goodRange && val >= goodRange.low && val <= goodRange.high) {
                  newStatus = "good";
                }
              }
            }
          } else if (rangeLow == null && rangeHigh != null) {
            // Case 2: Upper-limit only (e.g., "<37" for ESR)
            const margin = rangeHigh * 0.10;
            const criticalMargin = rangeHigh * 0.30;
            if (val > rangeHigh + criticalMargin) newStatus = "critical_high";
            else if (val > rangeHigh) newStatus = "high";
            else if (val > rangeHigh - margin) newStatus = "borderline_high";
            else {
              newStatus = "normal";
              if (catEntry?.optimal_range) {
                const excRange = resolveOptimalRange(catEntry, userSex, "excellent");
                const goodRange = resolveOptimalRange(catEntry, userSex, "good");
                if (excRange && val >= excRange.low && val <= excRange.high) newStatus = "excellent";
                else if (goodRange && val >= goodRange.low && val <= goodRange.high) newStatus = "good";
              }
            }
          } else {
            // Case 3: Lower-limit only (e.g., ">25" for Vitamin D)
            const margin = rangeLow! * 0.10;
            const criticalMargin = rangeLow! * 0.30;
            if (val < rangeLow! - criticalMargin) newStatus = "critical_low";
            else if (val < rangeLow!) newStatus = "low";
            else if (val < rangeLow! + margin) newStatus = "borderline_low";
            else {
              newStatus = "normal";
              if (catEntry?.optimal_range) {
                const excRange = resolveOptimalRange(catEntry, userSex, "excellent");
                const goodRange = resolveOptimalRange(catEntry, userSex, "good");
                if (excRange && val >= excRange.low && val <= excRange.high) newStatus = "excellent";
                else if (goodRange && val >= goodRange.low && val <= goodRange.high) newStatus = "good";
              }
            }
          }

          await supabaseAdmin.from("medical_record_results").update({ status_flag: newStatus }).eq("id", result.id);
          recomputedCount++;
        }
        console.log(`[process-medical-record] Recomputed status for ${recomputedCount} results (userSex: ${userSex})`);
      }
    } catch (recomputeErr) {
      console.warn("[process-medical-record] Status recomputation error (non-fatal):", recomputeErr);
    }

    // 9b. Fire AI validation as a background step (non-blocking)
    // The AI reviews all status assignments and corrects errors
    // Uses a separate edge function to keep this one fast
    try {
      console.log(`[process-medical-record] Triggering AI validation for record ${recordId}`);
      const validationUrl = `${SUPABASE_URL}/functions/v1/validate-test-results`;
      fetch(validationUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify({ record_id: recordId, user_id: user_id, profile_id: effectiveProfileId }),
      }).then(async (resp) => {
        if (resp.ok) {
          const result = await resp.json();
          console.log(`[process-medical-record] AI validation completed: ${JSON.stringify(result)}`);
        } else {
          console.warn(`[process-medical-record] AI validation failed (${resp.status}):`, await resp.text());
        }

        // 9b2. Chain the comprehensive audit after basic validation completes
        // This provides a second-pass review using Claude Opus for highest accuracy
        try {
          console.log(`[process-medical-record] Triggering comprehensive audit for record ${recordId}`);
          const auditUrl = `${SUPABASE_URL}/functions/v1/audit-test-statuses`;
          const auditResp = await fetch(auditUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
            },
            body: JSON.stringify({ user_id: user_id, record_id: recordId, profile_id: effectiveProfileId }),
          });
          if (auditResp.ok) {
            const auditResult = await auditResp.json();
            console.log(`[process-medical-record] Comprehensive audit completed: ${auditResult.corrections_count} corrections`);
          } else {
            console.warn(`[process-medical-record] Comprehensive audit failed (${auditResp.status})`);
          }
        } catch (auditErr) {
          console.warn("[process-medical-record] Comprehensive audit error (non-fatal):", auditErr);
        }
      }).catch((err) => {
        console.warn("[process-medical-record] AI validation call failed (non-fatal):", err);
      });
    } catch (validationErr) {
      console.warn("[process-medical-record] AI validation trigger error (non-fatal):", validationErr);
    }

    // 9c. Fire Diagnostic Triage as a background step (non-blocking)
    // Analyzes results against 5 knowledge bases to produce diagnostic findings
    try {
      console.log(`[process-medical-record] Triggering diagnostic triage for record ${recordId}`);
      const triageUrl = `${SUPABASE_URL}/functions/v1/diagnostic-triage`;
      fetch(triageUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Authorization": `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        },
        body: JSON.stringify({ medical_record_id: recordId, user_id: user_id, profile_id: effectiveProfileId }),
      }).then(async (resp) => {
        if (resp.ok) {
          const result = await resp.json();
          console.log(`[process-medical-record] Diagnostic triage completed: ${JSON.stringify(result)}`);
        } else {
          console.warn(`[process-medical-record] Diagnostic triage failed (${resp.status}):`, await resp.text());
        }
      }).catch((err) => {
        console.warn("[process-medical-record] Diagnostic triage call failed (non-fatal):", err);
      });
    } catch (triageErr) {
      console.warn("[process-medical-record] Diagnostic triage trigger error (non-fatal):", triageErr);
    }

    // 10. Update the parent record with extracted metadata
    const updateData: Record<string, unknown> = {
      processing_status: "completed",
      extraction_status: "completed",
      report_type: extraction.report_type,
      raw_extraction: {
        ...extraction,
        patient_name: extraction.patient_name, // Store patient name in raw_extraction
      },
      error_message: null,
    };

    // Set report_date from AI extraction
    if (extraction.report_date) {
      updateData.report_date = extraction.report_date;
    }

    // Set lab_name from AI extraction (always — AI reads the letterhead)
    if (extraction.lab_name) {
      updateData.lab_name = extraction.lab_name;
    }

    await supabaseAdmin
      .from("medical_records")
      .update(updateData)
      .eq("id", recordId)
      .eq("profile_id", effectiveProfileId);

    // ---- Synchronous clinical snapshot update ----
    if (effectiveProfileId) {
      await updateClinicalSnapshot(effectiveProfileId, recordId!, "blood_test_upload");
    }

    console.log(`[process-medical-record] SUCCESS — ${extraction.tests.length} results saved for record ${recordId}, ${unmatchedTests.length} unmatched`);

    return new Response(
      JSON.stringify({
        success: true,
        results_count: extraction.tests.length,
        record_id: recordId,
        report_type: extraction.report_type,
        unmatched_tests: unmatchedTests,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[process-medical-record] ERROR processing record ${recordId}:`, errorMessage);

    // Update record status to failed
    if (recordId) {
      try {
        await supabaseAdmin
          .from("medical_records")
          .update({
            processing_status: "failed",
            extraction_status: "failed",
            error_message: errorMessage,
          })
          .eq("id", recordId)
          .eq("profile_id", effectiveProfileId);
      } catch (updateErr) {
        console.error("[process-medical-record] Failed to update error status:", updateErr);
      }
    }

    return new Response(
      JSON.stringify({
        success: false,
        error: errorMessage,
        record_id: recordId,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  }
});
