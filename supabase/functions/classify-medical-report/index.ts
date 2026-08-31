// supabase/functions/classify-medical-report/index.ts
// Deno Edge Function — AI-powered medical report classification
// Analyzes uploaded PDF/images to detect report types for composite reports.
// Returns detected sections with categories, confidence, and page ranges.
// Deploy: supabase functions deploy classify-medical-report --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { callOpenRouter, logAIUsage } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";
import { parseStoragePaths } from "../_shared/storage-paths.ts";
import { VISION_MODEL } from "../_shared/model-config.ts";
import { getModelJsonInstruction } from "../_shared/openrouter.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Classification is the first step of EVERY smart upload, so a single-provider
// outage here blocks all uploads. Mirror the primary/fallback pattern used by
// process-categorized-report. The fallback must also be vision-capable —
// openrouter.ts converts image_url parts into Anthropic image/document blocks.
const PRIMARY_MODEL = VISION_MODEL;
const FALLBACK_MODEL = "anthropic/claude-sonnet-5";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// ============================
// Classification prompt
// ============================

const CLASSIFICATION_PROMPT = `You are a medical report classifier. Analyze this document and identify ALL distinct report types it contains.

IMPORTANT RULES:
- A single PDF/document may contain MULTIPLE report types (composite health checkup packages)
- Physical exam data (height, weight, BMI, blood pressure) should be classified under "blood_test"
- Urine analysis should be classified under "blood_test" (sub_type: "Urine Analysis")
- If a section contains lab values with numbers, units, and reference ranges → "blood_test"
- Each distinct report type gets its own entry in the sections array
- Even if there's only ONE report type, still return it in the sections array

VALID CATEGORY IDs (use exactly these):
- blood_test — CBC, Lipid Panel, LFT, KFT, Thyroid, Metabolic, Hormonal, Vitamins, Urine, Physical Exam
- fibroscan — Liver elastography (stiffness kPa, CAP dB/m)
- ecg — ECG/EKG heart rhythm
- echo_2d — 2D Echocardiogram
- tmt — TMT / Treadmill Stress Test
- ultrasound — Abdominal, Thyroid, Renal, Pelvic, Carotid Doppler
- ct_scan — CT/HRCT scans
- mri — MRI scans
- xray — X-Ray imaging
- dexa — DEXA bone density scan
- spirometry — Spirometry / PFT lung function
- endoscopy — Endoscopy, Colonoscopy, Bronchoscopy
- holter — Holter Monitor (24-48hr ECG)
- sleep_study — Polysomnography
- eye_test — Fundoscopy, OCT, Visual Field
- other — Anything not matching above

VALID SUB-TYPES (only if applicable):
- blood_test: "CBC (Complete Blood Count)", "Lipid Profile", "Liver Function Test (LFT)", "Kidney Function Test (KFT / RFT)", "Thyroid Panel", "Metabolic Panel (HbA1c, Glucose, Insulin)", "Hormone Panel", "Vitamin & Mineral Panel", "Iron Studies", "Inflammatory Markers (CRP, ESR)", "Tumor Markers", "Urine Analysis", "Coagulation Profile", "Other Blood Test"
- ultrasound: "Abdominal Ultrasound", "Thyroid Ultrasound", "Renal Ultrasound", "Pelvic Ultrasound", "Carotid Doppler", "Other Ultrasound"
- ct_scan: "CT Coronary Angiography / Calcium Score", "CT Chest / HRCT", "CT Abdomen", "CT Brain", "CT Spine", "CT KUB (Kidney-Ureter-Bladder)", "Other CT Scan"
- mri: "MRI Brain", "MRI Spine (Cervical/Thoracic/Lumbar)", "MRI Cardiac", "MRI Abdomen", "MRI Joint (Knee/Shoulder/etc.)", "MRI Whole Body", "Other MRI"
- xray: "Chest X-Ray", "Spine X-Ray", "Extremity X-Ray", "Abdominal X-Ray", "Other X-Ray"
- endoscopy: "Upper GI Endoscopy (EGD)", "Colonoscopy", "Bronchoscopy", "Other Endoscopy"
- eye_test: "Fundoscopy / Retinal Imaging", "OCT (Optical Coherence Tomography)", "Visual Field Test", "Refraction / Vision Test", "Other Eye Test"

For blood_test category: if the document contains multiple blood panel types (CBC + Lipid + LFT + KFT etc.), merge them into ONE section with category "blood_test" and sub_type null. Do NOT create separate sections for each blood panel.

Return JSON:
{
  "is_composite": true/false,
  "total_pages_detected": <number>,
  "sections": [
    {
      "category": "<category_id>",
      "sub_type": "<sub_type or null>",
      "confidence": <0.0 to 1.0>,
      "page_range": "<e.g. 1-8 or 9-10>",
      "title_hint": "<brief description of what was found>",
      "summary": "<one-line summary of key findings>"
    }
  ]
}`;

// ============================
// Types
// ============================

interface ClassificationSection {
  category: string;
  sub_type: string | null;
  confidence: number;
  page_range: string;
  title_hint: string;
  summary: string;
}

interface ClassificationResult {
  is_composite: boolean;
  total_pages_detected: number;
  sections: ClassificationSection[];
}

// ============================
// Main handler
// ============================

Deno.serve(async (req: Request) => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const startTime = Date.now();

  try {
    const {
      storage_paths,
      original_file_names,
      user_id,
      profile_id,
    } = await req.json();

    console.log(
      `[classify-medical-report] Starting classification for ${
        storage_paths?.length ?? 0
      } files, user=${user_id?.substring(0, 8)}`
    );

    if (!storage_paths?.length || !user_id || !profile_id) {
      return new Response(
        JSON.stringify({
          error: "Missing required fields: storage_paths, user_id, profile_id",
        }),
        {
          status: 400,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // ---- Step 1: Download all files from storage ----
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Flatten all storage paths (each may be a JSON array or single string)
    const allPaths: string[] = [];
    for (const sp of storage_paths) {
      allPaths.push(...parseStoragePaths(sp));
    }

    console.log(
      `[classify-medical-report] Downloading ${allPaths.length} file(s): ${allPaths.join(", ")}`
    );

    const contentParts: { type: string; text?: string; image_url?: { url: string } }[] = [
      {
        type: "text",
        text: `${getModelJsonInstruction(PRIMARY_MODEL)}\n\n${CLASSIFICATION_PROMPT}`,
      },
    ];

    for (const filePath of allPaths) {
      const { data: fileData, error: downloadError } = await supabase.storage
        .from("medical-records")
        .download(filePath);

      if (downloadError || !fileData) {
        console.error(
          `[classify-medical-report] Download error for ${filePath}:`,
          downloadError?.message
        );
        // Return a degraded result — can't classify what we can't read
        return new Response(
          JSON.stringify({
            success: false,
            error: `File download failed: ${filePath} — ${downloadError?.message}`,
            fallback: true,
          }),
          {
            status: 500,
            headers: { ...corsHeaders, "Content-Type": "application/json" },
          }
        );
      }

      // Determine MIME type from extension
      const ext = filePath.toLowerCase().split(".").pop();
      const mimeType =
        ext === "pdf"
          ? "application/pdf"
          : ext === "png"
            ? "image/png"
            : "image/jpeg";

      const arrayBuffer = await fileData.arrayBuffer();
      const uint8Array = new Uint8Array(arrayBuffer);
      let binary = "";
      for (let i = 0; i < uint8Array.length; i++) {
        binary += String.fromCharCode(uint8Array[i]);
      }
      const base64 = btoa(binary);

      console.log(
        `[classify-medical-report] File ${filePath} → base64 (${(
          base64.length / 1024
        ).toFixed(1)} KB), MIME: ${mimeType}`
      );

      contentParts.push({
        type: "image_url",
        image_url: { url: `data:${mimeType};base64,${base64}` },
      });
    }

    // ---- Step 2: Call AI for classification (primary, then fallback) ----
    const messages = [
      {
        role: "user" as const,
        content: contentParts,
      },
    ];

    console.log(
      `[classify-medical-report] Calling ${PRIMARY_MODEL} for classification...`
    );

    let usedModel = PRIMARY_MODEL;
    let aiResult = await callOpenRouter({
      model: PRIMARY_MODEL,
      messages,
      temperature: 0.1,
      max_tokens: 2048,
      user_id,
    });

    // Log the primary attempt regardless of outcome, so failures stay visible
    // in ai_usage_log rather than being masked by a successful fallback.
    logAIUsage(supabase, {
      user_id,
      profile_id,
      function_name: "classify-medical-report",
      result: aiResult,
    });

    if (!aiResult.success || !aiResult.content?.trim()) {
      console.warn(
        `[classify-medical-report] Primary model (${PRIMARY_MODEL}) failed: ` +
          `${aiResult.error || "empty response"}. Trying fallback ${FALLBACK_MODEL}...`
      );

      const fallbackResult = await callOpenRouter({
        model: FALLBACK_MODEL,
        thinking: "disabled", // structured extraction — skip 5-series adaptive thinking
        messages,
        temperature: 0.1,
        max_tokens: 2048,
        user_id,
      });

      logAIUsage(supabase, {
        user_id,
        profile_id,
        function_name: "classify-medical-report",
        result: fallbackResult,
      });

      if (fallbackResult.success && fallbackResult.content?.trim()) {
        console.log(
          `[classify-medical-report] Fallback ${FALLBACK_MODEL} succeeded.`
        );
        aiResult = fallbackResult;
        usedModel = FALLBACK_MODEL;
      } else {
        aiResult = {
          ...fallbackResult,
          error:
            `All models failed. Primary (${PRIMARY_MODEL}): ${aiResult.error || "empty"}. ` +
            `Fallback (${FALLBACK_MODEL}): ${fallbackResult.error || "empty"}`,
        };
      }
    }

    if (!aiResult.success) {
      console.error(
        `[classify-medical-report] AI classification failed:`,
        aiResult.error
      );
      return new Response(
        JSON.stringify({
          success: false,
          error: `AI classification failed: ${aiResult.error}`,
          fallback: true,
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // ---- Step 3: Parse classification result ----
    const classification = extractJSON<ClassificationResult>(aiResult.content);

    if (!classification || !classification.sections?.length) {
      console.error(
        `[classify-medical-report] Failed to parse classification JSON. Raw:`,
        aiResult.content.substring(0, 500)
      );
      return new Response(
        JSON.stringify({
          success: false,
          error: "Failed to parse classification response",
          fallback: true,
          raw_response: aiResult.content.substring(0, 500),
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Validate categories — remove any with invalid IDs
    const validCategories = new Set([
      "blood_test", "fibroscan", "ecg", "echo_2d", "tmt", "ultrasound",
      "ct_scan", "mri", "xray", "dexa", "spirometry", "endoscopy",
      "holter", "sleep_study", "eye_test", "other",
    ]);

    classification.sections = classification.sections.filter((s) => {
      if (!validCategories.has(s.category)) {
        console.warn(
          `[classify-medical-report] Dropping invalid category: ${s.category}`
        );
        return false;
      }
      return true;
    });

    if (classification.sections.length === 0) {
      // All sections had invalid categories — return fallback
      return new Response(
        JSON.stringify({
          success: false,
          error: "No valid categories detected",
          fallback: true,
        }),
        {
          status: 500,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        }
      );
    }

    // Mark as composite if more than one section
    classification.is_composite = classification.sections.length > 1;

    const elapsed = Date.now() - startTime;
    console.log(
      `[classify-medical-report] Classification complete in ${elapsed}ms: ` +
        `${classification.sections.length} section(s), composite=${classification.is_composite}`,
      classification.sections.map((s) => `${s.category}(${s.confidence})`).join(", ")
    );

    return new Response(
      JSON.stringify({
        success: true,
        ...classification,
        latency_ms: elapsed,
        model: usedModel,
        usage: aiResult.usage,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  } catch (err) {
    console.error(
      `[classify-medical-report] Unhandled error:`,
      err instanceof Error ? err.message : String(err)
    );
    return new Response(
      JSON.stringify({
        success: false,
        error: `Classification error: ${err instanceof Error ? err.message : String(err)}`,
        fallback: true,
      }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      }
    );
  }
});
