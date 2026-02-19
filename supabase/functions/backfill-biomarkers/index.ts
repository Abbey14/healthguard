// supabase/functions/backfill-biomarkers/index.ts
// Deno Edge Function — Populate biomarker_history from medical_record_results
// Deploy: supabase functions deploy backfill-biomarkers --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { normalizeBiomarkerValue, convertRefRange } from "../_shared/biomarker-units.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ============================================================
// CATEGORY MAPPING — Map test_catalog categories to internal codes
// test_catalog uses display names like "Lipid Profile", "Blood Sugar"
// biomarker_history uses short codes like "lipid", "diabetes"
// ============================================================

const CATEGORY_MAP: Record<string, string> = {
  "lipid profile": "lipid",
  "blood sugar": "diabetes",
  "thyroid": "thyroid",
  "liver function": "liver",
  "kidney function": "kidney",
  "vitamins": "vitamin",
  "complete blood count": "blood_count",
  "cardiac markers": "cardiac",
  "hormones": "hormone",
  "urine analysis": "urine",
  "inflammatory markers": "inflammation",
  "hormone panel": "hormone",
  "iron studies": "vitamin",
  "vital signs": "other",
  "electrolytes": "kidney",
  "other": "other",
};

/**
 * Map a test_catalog category (e.g., "Lipid Profile") to an internal
 * category code (e.g., "lipid"). Falls back to "other" if unknown.
 */
function mapCategory(catalogCategory: string): string {
  return CATEGORY_MAP[catalogCategory.toLowerCase()] || "other";
}

/**
 * Generate a short alphanumeric code from a standardized name.
 * e.g. "CA 72.4" → "CA72_4", "Apolipoprotein B" → "APOB"
 */
function generateCode(name: string): string {
  return name
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_|_$/g, "")
    .substring(0, 20);
}

// ============================================================
// Dynamic Alias Lookup — built from test_catalog at runtime
// ============================================================

interface BiomarkerInfo {
  name: string;
  code: string;
  category: string;
}

/**
 * Normalize a name for fuzzy matching:
 * - lowercase, strip hyphens/dots/brackets, collapse whitespace
 * e.g., "CA-72.4" → "ca 72 4", "CA 72.4" → "ca 72 4"
 */
function normalizeForMatch(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[-–—]/g, " ")     // hyphens → spaces
    .replace(/\./g, " ")         // dots → spaces
    .replace(/[()[\]{}]/g, "")   // remove brackets
    .replace(/\s+/g, " ")       // collapse whitespace
    .trim();
}

/**
 * Load the full test_catalog from Supabase and build a lookup map.
 * Keys are BOTH lowercase AND normalized (fuzzy) forms.
 * This replaces the old hardcoded BIOMARKER_ALIASES dictionary.
 */
async function buildAliasLookup(
  supabaseAdmin: ReturnType<typeof createClient>,
): Promise<Record<string, BiomarkerInfo>> {
  const { data: catalog, error } = await supabaseAdmin
    .from("test_catalog")
    .select("standardized_name, aliases, category");

  if (error) {
    console.error("[backfill-biomarkers] Failed to load test_catalog:", error.message);
    throw new Error(`Failed to load test_catalog: ${error.message}`);
  }

  const lookup: Record<string, BiomarkerInfo> = {};

  for (const entry of catalog || []) {
    const stdName = entry.standardized_name as string;
    const category = mapCategory(entry.category as string);
    const code = generateCode(stdName);

    const info: BiomarkerInfo = { name: stdName, code, category };

    // Add exact lowercase AND normalized form
    lookup[stdName.toLowerCase()] = info;
    lookup[normalizeForMatch(stdName)] = info;

    // Add all aliases (exact lowercase AND normalized)
    const aliases = entry.aliases as string[];
    if (Array.isArray(aliases)) {
      for (const alias of aliases) {
        if (alias && typeof alias === "string") {
          lookup[alias.toLowerCase().trim()] = info;
          lookup[normalizeForMatch(alias)] = info;
        }
      }
    }
  }

  console.log(`[backfill-biomarkers] Loaded ${catalog?.length ?? 0} catalog entries → ${Object.keys(lookup).length} aliases`);
  return lookup;
}

/**
 * Normalize a test name to its canonical biomarker using the dynamic lookup.
 * Tries exact match, then normalized match, then stripped prefix/suffix variants.
 * Returns null if the test is not found in the catalog.
 */
function normalizeBiomarker(
  testName: string,
  lookup: Record<string, BiomarkerInfo>,
): BiomarkerInfo | null {
  const key = testName.toLowerCase().trim();

  // 1. Direct exact match
  if (lookup[key]) return lookup[key];

  // 2. Normalized match (strips hyphens, dots, brackets)
  const normalized = normalizeForMatch(testName);
  if (lookup[normalized]) return lookup[normalized];

  // 3. Strip common prefixes/suffixes and try both exact + normalized
  const stripped = key
    .replace(/^serum\s+/i, "")
    .replace(/^s\.\s*/i, "")
    .replace(/^sr\.\s*/i, "")
    .replace(/\s*\(.*\)\s*$/, "") // remove parenthetical like "(Direct)"
    .trim();

  if (lookup[stripped]) return lookup[stripped];
  const strippedNorm = normalizeForMatch(stripped);
  if (lookup[strippedNorm]) return lookup[strippedNorm];

  // 4. Try removing "serum" from end
  const stripped2 = key.replace(/\s+serum$/i, "").trim();
  if (lookup[stripped2]) return lookup[stripped2];

  return null;
}

/**
 * Determine status from value + reference range.
 */
function determineStatus(
  value: number,
  refMin: number | null,
  refMax: number | null,
  existingStatus: string | null,
): string {
  // If we already have a good status from the processing pipeline, use it
  if (existingStatus && existingStatus !== "unknown") {
    return existingStatus;
  }

  if (refMin == null && refMax == null) return "normal";

  if (refMin != null && refMax != null) {
    const range = Math.max(refMax - refMin, 1);
    const borderlineBuffer = range * 0.1;

    if (value < refMin - range * 0.5) return "critical_low";
    if (value < refMin) return "low";
    if (value < refMin + borderlineBuffer) return "borderline_low";
    if (value > refMax + range * 0.5) return "critical_high";
    if (value > refMax) return "high";
    if (value > refMax - borderlineBuffer) return "borderline_high";
    return "normal";
  }

  if (refMax != null && value > refMax) return "high";
  if (refMin != null && value < refMin) return "low";
  return "normal";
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
    const body = await req.json();
    const { user_id, report_id, profile_id } = body;

    if (!user_id) {
      return new Response(
        JSON.stringify({ success: false, error: "user_id required" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    // Profile fallback: get default profile if not provided
    let effectiveProfileId = profile_id;
    if (!effectiveProfileId && user_id) {
      const { data: defaultProfile } = await supabaseAdmin
        .from('health_profiles')
        .select('id')
        .eq('auth_user_id', user_id)
        .eq('is_default', true)
        .maybeSingle();
      effectiveProfileId = defaultProfile?.id || '';
    }

    console.log(`[backfill-biomarkers] Starting for user=${user_id}, report_id=${report_id ?? "ALL"}, profile_id=${effectiveProfileId}`);

    // 0a. Self-heal: Ensure commonly missing catalog entries exist
    // These inserts use upsert with onConflict to avoid duplicates
    const missingEntries = [
      { standardized_name: "GFR Category", aliases: ["GFR Stage", "CKD Stage", "eGFR Category", "eGFR Stage", "Kidney Stage"], category: "Kidney Function", unit: "", reference_range: {} },
      { standardized_name: "Urine Specific Gravity", aliases: ["Specific Gravity (Urine)", "SG (Urine)", "Urine SG", "Specific Gravity"], category: "Urine Analysis", unit: "", reference_range: { default: { low: 1.005, high: 1.030 } } },
      { standardized_name: "Urine pH", aliases: ["pH (Urine)"], category: "Urine Analysis", unit: "", reference_range: { default: { low: 4.5, high: 8.0 } } },
      { standardized_name: "Urine Protein", aliases: ["Protein (Urine)", "Proteinuria"], category: "Urine Analysis", unit: "", reference_range: {} },
      { standardized_name: "Urine Glucose", aliases: ["Glucose (Urine)", "Sugar (Urine)", "Urine Sugar"], category: "Urine Analysis", unit: "", reference_range: {} },
      { standardized_name: "AST/ALT Ratio", aliases: ["De Ritis Ratio", "SGOT/SGPT Ratio", "AST ALT Ratio"], category: "Liver Function", unit: "", reference_range: { default: { low: 0.7, high: 1.5 } } },
      { standardized_name: "CK-MB", aliases: ["Creatine Kinase MB", "CK MB", "CKMB"], category: "Cardiac Markers", unit: "U/L", reference_range: { default: { low: 0, high: 25 } } },
      { standardized_name: "Troponin I", aliases: ["Troponin", "cTnI", "Cardiac Troponin I", "High Sensitivity Troponin"], category: "Cardiac Markers", unit: "ng/mL", reference_range: { default: { low: 0, high: 0.04 } } },
      { standardized_name: "D-Dimer", aliases: ["D Dimer", "DDimer", "Fibrin Degradation Products"], category: "Cardiac Markers", unit: "ng/mL", reference_range: { default: { low: 0, high: 500 } } },
      { standardized_name: "Urine Others", aliases: ["Others (Urine)", "Other Findings (Urine)"], category: "Urine Analysis", unit: "", reference_range: {} },
      { standardized_name: "Random Blood Sugar", aliases: ["Random Glucose", "RBS", "Random Blood Glucose", "Blood Sugar Random"], category: "Blood Sugar", unit: "mg/dL", reference_range: { default: { low: 70, high: 140 } } },
      { standardized_name: "PDW", aliases: ["Platelet Distribution Width"], category: "Complete Blood Count", unit: "fL", reference_range: { default: { low: 9.0, high: 17.0 } } },
      { standardized_name: "Plateletcrit", aliases: ["PCT", "Platelet Crit"], category: "Complete Blood Count", unit: "%", reference_range: { default: { low: 0.15, high: 0.40 } } },
      { standardized_name: "P-LCR", aliases: ["Platelet Large Cell Ratio", "PLCR"], category: "Complete Blood Count", unit: "%", reference_range: { default: { low: 15, high: 35 } } },
      { standardized_name: "Average Blood Glucose", aliases: ["ABG", "Mean Blood Glucose", "Average Glucose", "Average Estimated Glucose", "Estimated Average Glucose", "eAG"], category: "Blood Sugar", unit: "mg/dL", reference_range: { default: { low: 70, high: 126 } } },
      // Newly discovered unmatched tests
      { standardized_name: "SHBG", aliases: ["Sex Hormone Binding Globulin", "Sex Hormone-Binding Globulin"], category: "Hormone Panel", unit: "nmol/L", reference_range: { default: { low: 10, high: 57 } } },
      { standardized_name: "Rheumatoid Factor", aliases: ["RF", "RA Factor", "Rheumatoid Factor Quantitative"], category: "Inflammatory Markers", unit: "IU/mL", reference_range: { default: { low: 0, high: 14 } } },
      { standardized_name: "RDW-SD", aliases: ["Red Cell Distribution Width SD", "RDW SD"], category: "Complete Blood Count", unit: "fL", reference_range: { default: { low: 35, high: 56 } } },
      { standardized_name: "Total IgE", aliases: ["Immunoglobulin E", "IgE Total", "Serum IgE"], category: "Inflammatory Markers", unit: "IU/mL", reference_range: { default: { low: 0, high: 100 } } },
      { standardized_name: "Total Cholesterol/HDL Ratio", aliases: ["Total Cholesterol / HDL Ratio", "Cholesterol/HDL Ratio", "TC/HDL Ratio", "TC/HDL"], category: "Lipid Panel", unit: "", reference_range: { default: { low: 0, high: 5 } } },
      { standardized_name: "HDL/LDL Ratio", aliases: ["HDL / LDL Ratio", "HDL LDL Ratio"], category: "Lipid Panel", unit: "", reference_range: { default: { low: 0.3, high: 1.0 } } },
      { standardized_name: "LDL/HDL Ratio", aliases: ["LDL / HDL Ratio", "LDL HDL Ratio"], category: "Lipid Panel", unit: "", reference_range: { default: { low: 0, high: 3.5 } } },
      { standardized_name: "UIBC", aliases: ["Unsaturated Iron Binding Capacity", "Unsaturated IBC"], category: "Iron Studies", unit: "ug/dL", reference_range: { default: { low: 150, high: 375 } } },
      { standardized_name: "Urine Volume", aliases: ["Volume (Urine)"], category: "Urine Analysis", unit: "mL", reference_range: {} },
      { standardized_name: "Systolic Blood Pressure", aliases: ["SBP", "Systolic BP"], category: "Vital Signs", unit: "mmHg", reference_range: { default: { low: 90, high: 120 } } },
      { standardized_name: "Urea/Creatinine Ratio", aliases: ["BUN/Creatinine Ratio", "Urea Creatinine Ratio"], category: "Kidney Function", unit: "", reference_range: { default: { low: 10, high: 20 } } },
      // Important clinical tests found as unmatched
      { standardized_name: "Fasting Insulin", aliases: ["Insulin, Fasting", "Insulin Fasting", "Serum Insulin"], category: "Blood Sugar", unit: "uU/mL", reference_range: { default: { low: 2.6, high: 24.9 } } },
      { standardized_name: "FIB-4 Index", aliases: ["FIB4 Index", "FIB-4", "Fibrosis-4 Index"], category: "Liver Function", unit: "", reference_range: { default: { low: 0, high: 1.3 } } },
      { standardized_name: "HOMA-S", aliases: ["Insulin Sensitivity HOMA", "HOMA Sensitivity"], category: "Blood Sugar", unit: "%", reference_range: { default: { low: 50, high: 150 } } },
      { standardized_name: "Liver Stiffness", aliases: ["Liver Stiffness Measurement (E)", "Liver Stiffness (Median)", "Fibroscan Liver Stiffness", "LSM"], category: "Liver Function", unit: "kPa", reference_range: { default: { low: 0, high: 7 } } },
      { standardized_name: "CAP Score", aliases: ["Controlled Attenuation Parameter (CAP)", "Controlled Attenuation Parameter (Median)", "CAP", "Fibroscan CAP"], category: "Liver Function", unit: "dB/m", reference_range: { default: { low: 0, high: 238 } } },
      { standardized_name: "Active B12", aliases: ["Holotranscobalamin", "Active Vitamin B12"], category: "Vitamins", unit: "pmol/L", reference_range: { default: { low: 37.5, high: 188 } } },
      { standardized_name: "Methylmalonic Acid", aliases: ["MMA", "Serum MMA"], category: "Vitamins", unit: "nmol/L", reference_range: { default: { low: 0, high: 378 } } },
      { standardized_name: "Microalbumin", aliases: ["Urine Microalbumin", "MAU"], category: "Kidney Function", unit: "mg/L", reference_range: { default: { low: 0, high: 30 } } },
      { standardized_name: "Albumin/Creatinine Ratio", aliases: ["ACR", "Microalbumin/Creatinine Ratio", "Urine ACR"], category: "Kidney Function", unit: "mg/g creatinine", reference_range: { default: { low: 0, high: 30 } } },
      { standardized_name: "Apo B/Apo A1 Ratio", aliases: ["Apo B / Apo A1 Ratio", "ApoB/ApoA1 Ratio"], category: "Lipid Panel", unit: "", reference_range: { default: { low: 0, high: 0.9 } } },
      { standardized_name: "RBC Folate", aliases: ["Red Cell Folate", "Erythrocyte Folate"], category: "Vitamins", unit: "ng/mL", reference_range: { default: { low: 280, high: 791 } } },
      { standardized_name: "IgE", aliases: ["Immunoglobulin E", "Serum IgE"], category: "Inflammatory Markers", unit: "IU/mL", reference_range: { default: { low: 0, high: 100 } } },
    ];
    for (const entry of missingEntries) {
      await supabaseAdmin.from("test_catalog").upsert(
        {
          standardized_name: entry.standardized_name,
          aliases: entry.aliases,
          category: entry.category,
          related_tests: [],
          interpretation_context: {},
          unit: entry.unit,
          reference_range: entry.reference_range,
          conditions_affected_by: [],
        },
        { onConflict: "standardized_name" },
      );
    }

    // 0a2. Add missing aliases to existing catalog entries
    // Some entries exist but are missing certain alias variants
    const aliasUpdates: { name: string; newAliases: string[] }[] = [
      { name: "PSA", newAliases: ["Prostate Specific Antigen", "Total PSA", "PSA Total", "S. PSA"] },
      { name: "CA 72.4", newAliases: ["Cancer Antigen 72.4", "CA72.4", "CA 72-4", "CA72-4", "CA-72.4", "Tumor Associated Glycoprotein 72", "TAG-72"] },
      { name: "CA 19.9", newAliases: ["Cancer Antigen 19-9", "CA19.9", "CA 19-9", "CA-19.9", "CA19-9", "Carbohydrate Antigen 19-9"] },
    ];
    for (const update of aliasUpdates) {
      await supabaseAdmin.from("test_catalog")
        .update({ aliases: update.newAliases })
        .eq("standardized_name", update.name);
    }

    // 0b. Fix orphaned results: set profile_id for records with null profile_id
    // This happens for data processed before the profile_id feature was added
    const { data: orphanFix, error: orphanError } = await supabaseAdmin
      .from("medical_record_results")
      .update({ profile_id: effectiveProfileId })
      .eq("user_id", user_id)
      .is("profile_id", null);
    if (orphanError) {
      console.warn(`[backfill-biomarkers] Could not fix orphan profile_ids: ${orphanError.message}`);
    } else {
      console.log(`[backfill-biomarkers] Fixed orphan results with null profile_id`);
    }

    // 0c. Also fix orphaned medical_records with null profile_id
    const { error: orphanRecError } = await supabaseAdmin
      .from("medical_records")
      .update({ profile_id: effectiveProfileId })
      .eq("user_id", user_id)
      .is("profile_id", null);
    if (orphanRecError) {
      console.warn(`[backfill-biomarkers] Could not fix orphan medical_records: ${orphanRecError.message}`);
    }

    // 0d. Load the test_catalog and build dynamic alias lookup
    const aliasLookup = await buildAliasLookup(supabaseAdmin);

    const debugMode = body.debug === true;

    // 1. Fetch medical_record_results (with parent medical_record for metadata)
    // NOTE: We fetch ALL rows (not just numeric) so we can recover numeric values
    // that were mistakenly stored in value_text by the AI extraction.
    let query = supabaseAdmin
      .from("medical_record_results")
      .select(`
        id,
        medical_record_id,
        user_id,
        test_name_standardized,
        test_name_original,
        value,
        value_text,
        unit,
        reference_range_low,
        reference_range_high,
        status_flag,
        report_date,
        medical_records!inner(id, report_date, lab_name, report_type)
      `)
      .eq("user_id", user_id)
      // Include results with matching profile_id OR null profile_id (legacy data)
      .or(`profile_id.eq.${effectiveProfileId},profile_id.is.null`);

    if (report_id) {
      // report_id here is the medical_record_id
      query = query.eq("medical_record_id", report_id);
    }

    const { data: results, error: fetchError } = await query;

    if (fetchError) {
      console.error("[backfill-biomarkers] Fetch error:", fetchError.message);
      throw new Error(`Failed to fetch results: ${fetchError.message}`);
    }

    if (!results || results.length === 0) {
      console.log("[backfill-biomarkers] No numeric results found");
      return new Response(
        JSON.stringify({ success: true, message: "No numeric results to backfill", count: 0 }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    console.log(`[backfill-biomarkers] Found ${results.length} results to process`);

    // 2. Build biomarker_history rows
    const rows: Record<string, unknown>[] = [];
    let normalized = 0;
    let skipped = 0;
    let recoveredFromText = 0;
    const unmatchedTests = new Set<string>();
    const debugInfo: Record<string, unknown>[] = [];
    // Track medical_record_results rows where we recovered value from value_text
    // so we can fix the source data too
    const sourceRowsToFix: { id: string; value: number }[] = [];

    for (const result of results) {
      const testName = result.test_name_standardized || result.test_name_original;
      if (!testName) {
        skipped++;
        continue;
      }

      // Try to get a numeric value. Priority:
      // 1. result.value (already numeric)
      // 2. Parse from result.value_text (AI sometimes puts numbers in text field)
      let numericValue: number | null = result.value;
      if (numericValue == null && result.value_text) {
        // Try to extract a number from value_text
        // Handle formats like "31.94", "< 6.9", ">200", "3-4", "1.02", etc.
        const cleaned = result.value_text.trim()
          .replace(/^[<>≤≥]+\s*/, "")  // strip comparison operators
          .replace(/,/g, "");           // strip commas from "1,000"
        const parsed = parseFloat(cleaned);
        if (!isNaN(parsed) && isFinite(parsed)) {
          numericValue = parsed;
          recoveredFromText++;
          // Track for source data fix
          sourceRowsToFix.push({ id: result.id, value: parsed });
        }
      }

      if (numericValue == null) {
        // Truly non-numeric (e.g., "Negative", "None seen", "G1")
        skipped++;
        continue;
      }

      // Normalize the biomarker name using dynamic lookup
      const bio = normalizeBiomarker(testName, aliasLookup);
      if (!bio) {
        // Not found in test_catalog — log for debugging
        unmatchedTests.add(testName);
        if (debugMode) {
          debugInfo.push({
            test_name: testName,
            value: numericValue,
            value_text: result.value_text,
            unit: result.unit,
            report_date: result.report_date,
            reason: "no_catalog_match",
          });
        }
        skipped++;
        continue;
      }

      // Get report metadata from the join
      const record = result.medical_records as any;
      const reportDate = result.report_date || record?.report_date;
      if (!reportDate) {
        skipped++;
        continue;
      }

      // Normalize units to standard form
      const normResult = normalizeBiomarkerValue(
        bio.code,
        numericValue,
        result.unit,
      );

      // CRITICAL: Convert reference ranges using the SAME conversion factor
      const convertedRefs = convertRefRange(
        bio.code,
        result.reference_range_low,
        result.reference_range_high,
        result.unit,
      );

      const status = determineStatus(
        normResult.normalizedValue,
        convertedRefs.ref_min,
        convertedRefs.ref_max,
        result.status_flag,
      );

      rows.push({
        user_id: user_id,
        profile_id: effectiveProfileId,
        report_id: result.medical_record_id,
        report_date: reportDate,
        report_name: record?.report_type ?? null,
        lab_name: record?.lab_name ?? null,
        biomarker_name: bio.name,
        biomarker_code: bio.code,
        category: bio.category,
        value: normResult.normalizedValue,
        unit: normResult.standardUnit,
        ref_min: convertedRefs.ref_min,
        ref_max: convertedRefs.ref_max,
        status: status,
        original_value: normResult.wasConverted ? normResult.originalValue : null,
        original_unit: normResult.wasConverted ? normResult.originalUnit : null,
        was_converted: normResult.wasConverted,
      });
      normalized++;
      if (normResult.wasConverted) {
        console.log(`[backfill-biomarkers] Converted ${bio.name}: ${normResult.originalValue} ${normResult.originalUnit} → ${normResult.normalizedValue} ${normResult.standardUnit}`);
      }
    }

    // Log unmatched tests for debugging
    if (unmatchedTests.size > 0) {
      console.log(`[backfill-biomarkers] Unmatched tests (${unmatchedTests.size}): ${[...unmatchedTests].join(", ")}`);
    }

    console.log(`[backfill-biomarkers] Normalized: ${normalized}, Skipped: ${skipped}`);

    // 3. Deduplicate rows before upsert
    // The same (profile_id, report_id, biomarker_name) can appear multiple times
    // when the same report was processed twice or contains duplicate tests.
    // Keep the last occurrence (most recent extraction) for each combo.
    const deduped = new Map<string, Record<string, unknown>>();
    for (const row of rows) {
      const key = `${row.profile_id}|${row.report_id}|${row.biomarker_name}`;
      deduped.set(key, row); // last wins
    }
    const dedupedRows = [...deduped.values()];
    const duplicatesRemoved = rows.length - dedupedRows.length;
    if (duplicatesRemoved > 0) {
      console.log(`[backfill-biomarkers] Removed ${duplicatesRemoved} duplicate rows (${rows.length} → ${dedupedRows.length})`);
    }

    // 4. Upsert into biomarker_history (batch)
    const upsertErrors: string[] = [];
    if (dedupedRows.length > 0) {
      const batchSize = 100;
      let totalUpserted = 0;

      for (let i = 0; i < dedupedRows.length; i += batchSize) {
        const batch = dedupedRows.slice(i, i + batchSize);
        const { data: upsertData, error: upsertError } = await supabaseAdmin
          .from("biomarker_history")
          .upsert(batch, { onConflict: "profile_id,report_id,biomarker_name" })
          .select("id");

        if (upsertError) {
          const errMsg = `Batch ${i}: ${upsertError.message} (code: ${upsertError.code}, details: ${upsertError.details})`;
          console.error(`[backfill-biomarkers] Upsert batch error:`, errMsg);
          upsertErrors.push(errMsg);
        } else {
          totalUpserted += (upsertData?.length ?? batch.length);
        }
      }

      console.log(`[backfill-biomarkers] Upserted ${totalUpserted} biomarker records`);
    }

    // 4. Fix source medical_record_results: set value for rows where we recovered from value_text
    // This ensures future queries don't have the same issue
    let sourceFixed = 0;
    if (sourceRowsToFix.length > 0) {
      console.log(`[backfill-biomarkers] Fixing ${sourceRowsToFix.length} source records (value_text → value)`);
      for (const fix of sourceRowsToFix) {
        const { error: fixError } = await supabaseAdmin
          .from("medical_record_results")
          .update({ value: fix.value })
          .eq("id", fix.id);
        if (fixError) {
          console.warn(`[backfill-biomarkers] Could not fix source row ${fix.id}: ${fixError.message}`);
        } else {
          sourceFixed++;
        }
      }
      console.log(`[backfill-biomarkers] Fixed ${sourceFixed}/${sourceRowsToFix.length} source records`);
    }

    // Verify final count
    const { count: finalCount } = await supabaseAdmin
      .from("biomarker_history")
      .select("id", { count: "exact", head: true })
      .eq("user_id", user_id)
      .eq("profile_id", effectiveProfileId);

    const response: Record<string, unknown> = {
      success: true,
      total_results: results.length,
      normalized: normalized,
      skipped: skipped,
      recovered_from_text: recoveredFromText,
      source_records_fixed: sourceFixed,
      upserted: dedupedRows.length,
      duplicates_removed: duplicatesRemoved,
      verified_bh_count: finalCount,
      upsert_errors: upsertErrors.length > 0 ? upsertErrors : undefined,
      unmatched_tests: [...unmatchedTests],
      sample_row: dedupedRows.length > 0 ? dedupedRows[0] : null,
    };
    if (debugMode) {
      response.debug_unmatched = debugInfo;
    }

    return new Response(
      JSON.stringify(response),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[backfill-biomarkers] ERROR:", msg);
    return new Response(
      JSON.stringify({ success: false, error: msg }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  }
});
