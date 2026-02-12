// supabase/functions/backfill-biomarkers/index.ts
// Deno Edge Function — Populate biomarker_history from medical_record_results
// Deploy: supabase functions deploy backfill-biomarkers --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// ============================================================
// BIOMARKER ALIASES — Normalize names to canonical form
// Keys must be lowercase. Maps to { name, code, category }
// ============================================================

const BIOMARKER_ALIASES: Record<string, { name: string; code: string; category: string }> = {
  // Lipid
  "triglycerides": { name: "Triglycerides", code: "TG", category: "lipid" },
  "serum triglycerides": { name: "Triglycerides", code: "TG", category: "lipid" },
  "tg": { name: "Triglycerides", code: "TG", category: "lipid" },
  "total cholesterol": { name: "Total Cholesterol", code: "TC", category: "lipid" },
  "hdl cholesterol": { name: "HDL Cholesterol", code: "HDL", category: "lipid" },
  "hdl-c": { name: "HDL Cholesterol", code: "HDL", category: "lipid" },
  "hdl": { name: "HDL Cholesterol", code: "HDL", category: "lipid" },
  "ldl cholesterol": { name: "LDL Cholesterol", code: "LDL", category: "lipid" },
  "ldl-c": { name: "LDL Cholesterol", code: "LDL", category: "lipid" },
  "ldl-c (direct)": { name: "LDL Cholesterol", code: "LDL", category: "lipid" },
  "ldl cholesterol (direct)": { name: "LDL Cholesterol", code: "LDL", category: "lipid" },
  "ldl": { name: "LDL Cholesterol", code: "LDL", category: "lipid" },
  "vldl": { name: "VLDL", code: "VLDL", category: "lipid" },
  "vldl cholesterol": { name: "VLDL", code: "VLDL", category: "lipid" },
  "non-hdl cholesterol": { name: "Non-HDL Cholesterol", code: "NON_HDL", category: "lipid" },
  "tc/hdl ratio": { name: "TC/HDL Ratio", code: "TC_HDL", category: "lipid" },
  "ldl/hdl ratio": { name: "LDL/HDL Ratio", code: "LDL_HDL", category: "lipid" },

  // Diabetes
  "fasting glucose": { name: "Fasting Glucose", code: "FG", category: "diabetes" },
  "fasting blood sugar": { name: "Fasting Glucose", code: "FG", category: "diabetes" },
  "fbs": { name: "Fasting Glucose", code: "FG", category: "diabetes" },
  "blood sugar fasting": { name: "Fasting Glucose", code: "FG", category: "diabetes" },
  "glucose fasting": { name: "Fasting Glucose", code: "FG", category: "diabetes" },
  "glucose, fasting": { name: "Fasting Glucose", code: "FG", category: "diabetes" },
  "blood glucose fasting": { name: "Fasting Glucose", code: "FG", category: "diabetes" },
  "hba1c": { name: "HbA1c", code: "HBA1C", category: "diabetes" },
  "glycated haemoglobin": { name: "HbA1c", code: "HBA1C", category: "diabetes" },
  "glycosylated hemoglobin": { name: "HbA1c", code: "HBA1C", category: "diabetes" },
  "fasting insulin": { name: "Fasting Insulin", code: "FI", category: "diabetes" },
  "insulin fasting": { name: "Fasting Insulin", code: "FI", category: "diabetes" },
  "insulin, fasting": { name: "Fasting Insulin", code: "FI", category: "diabetes" },
  "homa-ir": { name: "HOMA-IR", code: "HOMA_IR", category: "diabetes" },
  "pp glucose": { name: "PP Glucose", code: "PPG", category: "diabetes" },
  "post prandial glucose": { name: "PP Glucose", code: "PPG", category: "diabetes" },
  "post-prandial glucose": { name: "PP Glucose", code: "PPG", category: "diabetes" },
  "random glucose": { name: "Random Glucose", code: "RG", category: "diabetes" },
  "average blood glucose": { name: "Average Blood Glucose", code: "ABG", category: "diabetes" },

  // Thyroid
  "tsh": { name: "TSH", code: "TSH", category: "thyroid" },
  "thyroid stimulating hormone": { name: "TSH", code: "TSH", category: "thyroid" },
  "t3": { name: "T3", code: "T3", category: "thyroid" },
  "total t3": { name: "T3", code: "T3", category: "thyroid" },
  "free t3": { name: "Free T3", code: "FT3", category: "thyroid" },
  "ft3": { name: "Free T3", code: "FT3", category: "thyroid" },
  "t4": { name: "T4", code: "T4", category: "thyroid" },
  "total t4": { name: "T4", code: "T4", category: "thyroid" },
  "free t4": { name: "Free T4", code: "FT4", category: "thyroid" },
  "ft4": { name: "Free T4", code: "FT4", category: "thyroid" },

  // Liver
  "sgot": { name: "SGOT (AST)", code: "AST", category: "liver" },
  "sgot (ast)": { name: "SGOT (AST)", code: "AST", category: "liver" },
  "ast": { name: "SGOT (AST)", code: "AST", category: "liver" },
  "sgpt": { name: "SGPT (ALT)", code: "ALT", category: "liver" },
  "sgpt (alt)": { name: "SGPT (ALT)", code: "ALT", category: "liver" },
  "alt": { name: "SGPT (ALT)", code: "ALT", category: "liver" },
  "alkaline phosphatase": { name: "Alkaline Phosphatase", code: "ALP", category: "liver" },
  "alp": { name: "Alkaline Phosphatase", code: "ALP", category: "liver" },
  "ggt": { name: "GGT", code: "GGT", category: "liver" },
  "gamma gt": { name: "GGT", code: "GGT", category: "liver" },
  "ggtp": { name: "GGT", code: "GGT", category: "liver" },
  "total bilirubin": { name: "Total Bilirubin", code: "TBIL", category: "liver" },
  "direct bilirubin": { name: "Direct Bilirubin", code: "DBIL", category: "liver" },
  "indirect bilirubin": { name: "Indirect Bilirubin", code: "IBIL", category: "liver" },
  "total protein": { name: "Total Protein", code: "TP", category: "liver" },
  "albumin": { name: "Albumin", code: "ALB", category: "liver" },
  "globulin": { name: "Globulin", code: "GLOB", category: "liver" },
  "a/g ratio": { name: "A/G Ratio", code: "AG", category: "liver" },
  "albumin/globulin ratio": { name: "A/G Ratio", code: "AG", category: "liver" },

  // Kidney
  "creatinine": { name: "Creatinine", code: "CREAT", category: "kidney" },
  "serum creatinine": { name: "Creatinine", code: "CREAT", category: "kidney" },
  "blood urea": { name: "Blood Urea", code: "UREA", category: "kidney" },
  "bun": { name: "BUN", code: "BUN", category: "kidney" },
  "blood urea nitrogen": { name: "BUN", code: "BUN", category: "kidney" },
  "uric acid": { name: "Uric Acid", code: "UA", category: "kidney" },
  "egfr": { name: "eGFR", code: "EGFR", category: "kidney" },

  // Vitamins & Minerals
  "vitamin d": { name: "Vitamin D", code: "VIT_D", category: "vitamin" },
  "vitamin d (25-oh)": { name: "Vitamin D", code: "VIT_D", category: "vitamin" },
  "25-oh vitamin d": { name: "Vitamin D", code: "VIT_D", category: "vitamin" },
  "25 hydroxy vitamin d": { name: "Vitamin D", code: "VIT_D", category: "vitamin" },
  "vitamin d total": { name: "Vitamin D", code: "VIT_D", category: "vitamin" },
  "vitamin b12": { name: "Vitamin B12", code: "VIT_B12", category: "vitamin" },
  "b12": { name: "Vitamin B12", code: "VIT_B12", category: "vitamin" },
  "folate": { name: "Folate", code: "FOLATE", category: "vitamin" },
  "folic acid": { name: "Folate", code: "FOLATE", category: "vitamin" },
  "iron": { name: "Iron", code: "IRON", category: "vitamin" },
  "serum iron": { name: "Iron", code: "IRON", category: "vitamin" },
  "ferritin": { name: "Ferritin", code: "FERRITIN", category: "vitamin" },
  "tibc": { name: "TIBC", code: "TIBC", category: "vitamin" },
  "total iron binding capacity": { name: "TIBC", code: "TIBC", category: "vitamin" },
  "transferrin saturation": { name: "Transferrin Saturation", code: "TSAT", category: "vitamin" },
  "calcium": { name: "Calcium", code: "CA", category: "vitamin" },
  "serum calcium": { name: "Calcium", code: "CA", category: "vitamin" },
  "magnesium": { name: "Magnesium", code: "MG", category: "vitamin" },
  "serum magnesium": { name: "Magnesium", code: "MG", category: "vitamin" },
  "phosphorus": { name: "Phosphorus", code: "PHOS", category: "vitamin" },
  "serum phosphorus": { name: "Phosphorus", code: "PHOS", category: "vitamin" },
  "sodium": { name: "Sodium", code: "NA", category: "vitamin" },
  "potassium": { name: "Potassium", code: "K", category: "vitamin" },
  "chloride": { name: "Chloride", code: "CL", category: "vitamin" },

  // Blood Count
  "hemoglobin": { name: "Hemoglobin", code: "HB", category: "blood_count" },
  "haemoglobin": { name: "Hemoglobin", code: "HB", category: "blood_count" },
  "hb": { name: "Hemoglobin", code: "HB", category: "blood_count" },
  "rbc count": { name: "RBC Count", code: "RBC", category: "blood_count" },
  "total rbc": { name: "RBC Count", code: "RBC", category: "blood_count" },
  "wbc count": { name: "WBC Count", code: "WBC", category: "blood_count" },
  "total leucocyte count": { name: "WBC Count", code: "WBC", category: "blood_count" },
  "tlc": { name: "WBC Count", code: "WBC", category: "blood_count" },
  "platelet count": { name: "Platelet Count", code: "PLT", category: "blood_count" },
  "platelets": { name: "Platelet Count", code: "PLT", category: "blood_count" },
  "pcv": { name: "PCV (Hematocrit)", code: "HCT", category: "blood_count" },
  "hematocrit": { name: "PCV (Hematocrit)", code: "HCT", category: "blood_count" },
  "hct": { name: "PCV (Hematocrit)", code: "HCT", category: "blood_count" },
  "mcv": { name: "MCV", code: "MCV", category: "blood_count" },
  "mch": { name: "MCH", code: "MCH", category: "blood_count" },
  "mchc": { name: "MCHC", code: "MCHC", category: "blood_count" },
  "rdw": { name: "RDW", code: "RDW", category: "blood_count" },
  "rdw-cv": { name: "RDW", code: "RDW", category: "blood_count" },
  "esr": { name: "ESR", code: "ESR", category: "blood_count" },
  "erythrocyte sedimentation rate": { name: "ESR", code: "ESR", category: "blood_count" },
  "neutrophils": { name: "Neutrophils", code: "NEUT", category: "blood_count" },
  "lymphocytes": { name: "Lymphocytes", code: "LYMPH", category: "blood_count" },
  "monocytes": { name: "Monocytes", code: "MONO", category: "blood_count" },
  "eosinophils": { name: "Eosinophils", code: "EOS", category: "blood_count" },
  "basophils": { name: "Basophils", code: "BASO", category: "blood_count" },
  "mpv": { name: "MPV", code: "MPV", category: "blood_count" },
  "mean platelet volume": { name: "MPV", code: "MPV", category: "blood_count" },

  // Inflammation
  "crp": { name: "CRP", code: "CRP", category: "inflammation" },
  "hs-crp": { name: "hs-CRP", code: "HSCRP", category: "inflammation" },
  "c-reactive protein": { name: "CRP", code: "CRP", category: "inflammation" },
  "high sensitivity crp": { name: "hs-CRP", code: "HSCRP", category: "inflammation" },

  // Hormones
  "testosterone": { name: "Testosterone", code: "TESTO", category: "hormone" },
  "free testosterone": { name: "Free Testosterone", code: "FTESTO", category: "hormone" },
  "dhea-s": { name: "DHEA-S", code: "DHEAS", category: "hormone" },
  "cortisol": { name: "Cortisol", code: "CORTISOL", category: "hormone" },
  "prolactin": { name: "Prolactin", code: "PRL", category: "hormone" },
  "lh": { name: "LH", code: "LH", category: "hormone" },
  "fsh": { name: "FSH", code: "FSH", category: "hormone" },
  "estradiol": { name: "Estradiol", code: "E2", category: "hormone" },
  "progesterone": { name: "Progesterone", code: "PROG", category: "hormone" },
  "psa": { name: "PSA", code: "PSA", category: "hormone" },
  "prostate specific antigen": { name: "PSA", code: "PSA", category: "hormone" },
};

/**
 * Normalize a test name to its canonical biomarker name/code/category.
 * Returns null if the test is not a trackable numeric biomarker.
 */
function normalizeBiomarker(testName: string): { name: string; code: string; category: string } | null {
  const key = testName.toLowerCase().trim();

  // Direct match
  if (BIOMARKER_ALIASES[key]) return BIOMARKER_ALIASES[key];

  // Partial match — try stripping common prefixes/suffixes
  const stripped = key
    .replace(/^serum\s+/i, "")
    .replace(/^s\.\s*/i, "")
    .replace(/^sr\.\s*/i, "")
    .replace(/\s*\(.*\)\s*$/, "") // remove parenthetical like "(Direct)"
    .trim();

  if (BIOMARKER_ALIASES[stripped]) return BIOMARKER_ALIASES[stripped];

  // Check if any alias key is contained in the test name
  for (const [alias, info] of Object.entries(BIOMARKER_ALIASES)) {
    if (key === alias || stripped === alias) return info;
  }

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

  const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    const body = await req.json();
    const { user_id, report_id } = body;

    if (!user_id) {
      return new Response(
        JSON.stringify({ success: false, error: "user_id required" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    console.log(`[backfill-biomarkers] Starting for user=${user_id}, report_id=${report_id ?? "ALL"}`);

    // 1. Fetch medical_record_results (with parent medical_record for metadata)
    let query = supabaseAdmin
      .from("medical_record_results")
      .select(`
        id,
        medical_record_id,
        user_id,
        test_name_standardized,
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
      .not("value", "is", null); // Only numeric values for trending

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

    for (const result of results) {
      const testName = result.test_name_standardized;
      if (!testName || result.value == null) {
        skipped++;
        continue;
      }

      // Normalize the biomarker name
      const bio = normalizeBiomarker(testName);
      if (!bio) {
        // Not a recognized biomarker — skip (e.g., qualitative tests, obscure markers)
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

      const status = determineStatus(
        result.value,
        result.reference_range_low,
        result.reference_range_high,
        result.status_flag,
      );

      rows.push({
        user_id: user_id,
        report_id: result.medical_record_id,
        report_date: reportDate,
        report_name: record?.report_type ?? null,
        lab_name: record?.lab_name ?? null,
        biomarker_name: bio.name,
        biomarker_code: bio.code,
        category: bio.category,
        value: result.value,
        unit: result.unit,
        ref_min: result.reference_range_low,
        ref_max: result.reference_range_high,
        status: status,
      });
      normalized++;
    }

    console.log(`[backfill-biomarkers] Normalized: ${normalized}, Skipped: ${skipped}`);

    // 3. Upsert into biomarker_history (batch)
    if (rows.length > 0) {
      // Process in batches of 100
      const batchSize = 100;
      let totalUpserted = 0;

      for (let i = 0; i < rows.length; i += batchSize) {
        const batch = rows.slice(i, i + batchSize);
        const { error: upsertError } = await supabaseAdmin
          .from("biomarker_history")
          .upsert(batch, { onConflict: "user_id,report_id,biomarker_name" });

        if (upsertError) {
          console.error(`[backfill-biomarkers] Upsert batch error (offset ${i}):`, upsertError.message);
        } else {
          totalUpserted += batch.length;
        }
      }

      console.log(`[backfill-biomarkers] Upserted ${totalUpserted} biomarker records`);
    }

    return new Response(
      JSON.stringify({
        success: true,
        total_results: results.length,
        normalized: normalized,
        skipped: skipped,
        upserted: rows.length,
      }),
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
