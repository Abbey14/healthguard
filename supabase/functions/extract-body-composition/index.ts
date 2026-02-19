// supabase/functions/extract-body-composition/index.ts
// Deno Edge Function — Body Composition Report Extraction via AI Vision
// Extracts body composition data from InBody, Tanita, Omron, Fitdays printout photos
// Deploy: supabase functions deploy extract-body-composition --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { extractJSON } from "../_shared/json-parser.ts";
import { VISION_MODEL } from "../_shared/model-config.ts";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Gemini Flash for fast, cheap vision extraction
const MODEL = VISION_MODEL;

interface ExtractRequest {
  image_url: string;        // Public URL or storage path
  device_hint?: string;     // Optional: 'inbody' | 'tanita' | 'omron' | 'fitdays'
  storage_path?: string;    // Alternative: storage path to download
}

// ==========================================================
// VISION PROMPT — Extracts ALL body composition metrics
// ==========================================================
const EXTRACTION_PROMPT = `You are a body composition report extraction AI. Analyze this photo of a body composition printout/screen and extract ALL visible metrics.

This could be from any device: InBody, Tanita, Omron, Fitdays, or other body composition analyzers.

Extract ALL of the following metrics if visible (return null for any metric not shown):

CORE METRICS:
1. weight_kg — Total body weight in kg
2. height_cm — Height in cm
3. bmi — Body Mass Index
4. body_fat_percent — Body fat percentage
5. visceral_fat_level — Visceral fat level/rating (integer, typically 1-59)
6. muscle_mass_kg — Skeletal muscle mass in kg
7. fat_free_body_weight — Fat-free body weight in kg
8. basal_metabolic_rate — BMR in kcal (integer)
9. body_age — Body age (integer)
10. score — Overall score/rating (integer, if shown)
11. body_type — Body type classification (e.g., "Slightly fat", "Standard", "Fit", "Athletes", "Obese", "Thin")
12. smi — Skeletal Muscle Index in kg/m2
13. waist_hip_ratio — Waist-to-hip ratio

FITDAYS/EXTENDED METRICS:
14. body_water_percent — Total body water percentage
15. bone_mass_kg — Bone mineral content in kg
16. metabolic_age — Metabolic age (integer)
17. protein_percent — Body protein percentage
18. subcutaneous_fat_percent — Subcutaneous fat percentage

SEGMENTAL ANALYSIS (for each of: left_arm, right_arm, left_leg, right_leg, trunk):
19. segmental_lean — Lean mass per segment with:
    - mass: mass value in kg
    - pct_of_standard: percentage of standard (e.g., 85.3, 120.5, 256.4)
    - rating: assessment text ("Normal", "High", "Low", "Very High")
20. segmental_fat — Fat per segment with same structure

WEIGHT CONTROL / TARGET:
21. weight_control — Weight management targets:
    - target_weight: recommended target weight in kg
    - weight_change: weight to change (negative = lose)
    - fat_change: fat mass to change (negative = lose)
    - muscle_change: muscle to change (positive = gain)

BODY BALANCE:
22. body_balance — Balance assessment:
    - upper: "Balanced" or "Imbalanced"
    - lower: "Balanced" or "Imbalanced"
    - upper_lower: "Balanced" or "Imbalanced"

HISTORICAL DATA:
23. historical_readings — Any trend/history data visible (array of {date, weight, body_fat, muscle_mass})

IMPEDANCE:
24. impedance_data — Any raw bioelectrical impedance values visible (object with any keys)

DEVICE INFO:
25. device_brand — Brand name identified from printout (InBody, Tanita, Omron, Fitdays, etc.)
26. device_model — Specific model if visible
27. measured_date — Date of measurement from printout (YYYY-MM-DD format)

RULES:
- Extract EXACT numeric values as shown on the printout
- If a metric is not visible, set it to null
- For segmental data, include pct_of_standard and rating — these are critical
- Look carefully for percentage-of-standard values (e.g., "256.4%" next to trunk fat)
- Identify the device brand from the printout design, logo, or header text
- If you see a body type chart/spectrum, read the indicated body type
- Weight control targets are often shown as recommended changes
- Historical data may appear as a graph or table with dates and values
- Confidence: 85-100 if clearly readable, 50-84 if partially readable, below 50 if mostly unreadable

Return ONLY valid JSON (no markdown, no explanation):
{
  "weight_kg": number | null,
  "height_cm": number | null,
  "bmi": number | null,
  "body_fat_percent": number | null,
  "visceral_fat_level": number | null,
  "muscle_mass_kg": number | null,
  "fat_free_body_weight": number | null,
  "basal_metabolic_rate": number | null,
  "body_age": number | null,
  "score": number | null,
  "body_type": "string | null",
  "smi": number | null,
  "waist_hip_ratio": number | null,
  "body_water_percent": number | null,
  "bone_mass_kg": number | null,
  "metabolic_age": number | null,
  "protein_percent": number | null,
  "subcutaneous_fat_percent": number | null,
  "segmental_lean": {
    "left_arm": { "mass": number, "pct_of_standard": number, "rating": "string" },
    "right_arm": { "mass": number, "pct_of_standard": number, "rating": "string" },
    "left_leg": { "mass": number, "pct_of_standard": number, "rating": "string" },
    "right_leg": { "mass": number, "pct_of_standard": number, "rating": "string" },
    "trunk": { "mass": number, "pct_of_standard": number, "rating": "string" }
  } | null,
  "segmental_fat": { ... same structure ... } | null,
  "weight_control": {
    "target_weight": number,
    "weight_change": number,
    "fat_change": number,
    "muscle_change": number
  } | null,
  "body_balance": {
    "upper": "Balanced | Imbalanced",
    "lower": "Balanced | Imbalanced",
    "upper_lower": "Balanced | Imbalanced"
  } | null,
  "historical_readings": [{ "date": "YYYY-MM-DD", "weight": number, "body_fat": number, "muscle_mass": number }] | null,
  "impedance_data": {} | null,
  "device_brand": "string | null",
  "device_model": "string | null",
  "measured_date": "YYYY-MM-DD | null",
  "confidence": number,
  "notes": "string"
}`;


// ==========================================================
// MAIN SERVER
// ==========================================================
Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  try {
    if (!OPENROUTER_API_KEY) {
      return errorResponse("OPENROUTER_API_KEY not configured", 500);
    }

    const body: ExtractRequest = await req.json();
    const { image_url, device_hint, storage_path } = body;

    if (!image_url && !storage_path) {
      return errorResponse("image_url or storage_path is required", 400);
    }

    console.log("=== EXTRACT BODY COMPOSITION ===");
    console.log(`[extract-body-comp] image_url: ${image_url?.substring(0, 100)}`);
    console.log(`[extract-body-comp] device_hint: ${device_hint || "none"}`);

    // --------------------------------------------------------
    // STEP 1: Get the image data
    // --------------------------------------------------------
    let base64: string;
    let mimeType = "image/jpeg";

    if (storage_path) {
      // Download from Supabase Storage
      const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
      const { data: fileData, error: downloadError } = await supabase
        .storage
        .from("body-composition-scans")
        .download(storage_path);

      if (downloadError || !fileData) {
        console.error("[extract-body-comp] Storage download error:", downloadError?.message);
        return errorResponse(`Failed to download file: ${downloadError?.message}`, 500);
      }

      mimeType = fileData.type || "image/jpeg";
      const arrayBuffer = await fileData.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);

      let binary = "";
      const chunkSize = 8192;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
        binary += String.fromCharCode(...chunk);
      }
      base64 = btoa(binary);
    } else {
      // Fetch from URL
      const imageResponse = await fetch(image_url!);
      if (!imageResponse.ok) {
        return errorResponse(`Failed to fetch image: ${imageResponse.status}`, 500);
      }

      const contentType = imageResponse.headers.get("content-type");
      if (contentType && contentType.startsWith("image/")) {
        mimeType = contentType;
      }

      const arrayBuffer = await imageResponse.arrayBuffer();
      const bytes = new Uint8Array(arrayBuffer);

      let binary = "";
      const chunkSize = 8192;
      for (let i = 0; i < bytes.length; i += chunkSize) {
        const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
        binary += String.fromCharCode(...chunk);
      }
      base64 = btoa(binary);
    }

    // --------------------------------------------------------
    // STEP 2: Build prompt with optional device hint
    // --------------------------------------------------------
    let prompt = EXTRACTION_PROMPT;
    if (device_hint) {
      prompt += `\n\nDEVICE HINT: The user indicated this is from a "${device_hint}" device. Pay special attention to ${device_hint}-specific metrics and layout patterns.`;
    }

    // --------------------------------------------------------
    // STEP 3: Call Claude Vision via OpenRouter
    // --------------------------------------------------------
    const dataUrl = `data:${mimeType};base64,${base64}`;
    console.log(`[extract-body-comp] Sending to ${MODEL}, payload ~${Math.round(dataUrl.length / 1024)}KB`);

    const openRouterResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://healthguard.app",
        "X-Title": "HealthGuard Body Composition Extractor",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: dataUrl } },
              { type: "text", text: prompt },
            ],
          },
        ],
        max_tokens: 3000,
        temperature: 0.1,
      }),
    });

    console.log(`[extract-body-comp] AI response status: ${openRouterResponse.status}`);

    if (!openRouterResponse.ok) {
      const errorText = await openRouterResponse.text();
      console.error("[extract-body-comp] AI error:", openRouterResponse.status, errorText);
      return jsonResponse({
        success: false,
        extracted_data: null,
        confidence: 0,
        error: `AI extraction failed (${openRouterResponse.status}): ${errorText.substring(0, 300)}`,
      });
    }

    const aiResult = await openRouterResponse.json();
    const rawContent = aiResult.choices?.[0]?.message?.content ?? "";
    const tokensUsed = aiResult.usage ?? {};

    console.log(`[extract-body-comp] Tokens: ${JSON.stringify(tokensUsed)}`);
    console.log(`[extract-body-comp] Raw AI (first 500): ${rawContent.substring(0, 500)}`);

    // --------------------------------------------------------
    // STEP 4: Parse AI response using robust JSON parser
    // --------------------------------------------------------
    const extracted = extractJSON<Record<string, unknown>>(rawContent);

    if (!extracted) {
      console.error("[extract-body-comp] JSON parse failed:", rawContent.substring(0, 300));
      return jsonResponse({
        success: false,
        extracted_data: null,
        confidence: 0,
        error: `Failed to parse AI response`,
      });
    }

    const confidence = (extracted.confidence as number) || 0;

    // --------------------------------------------------------
    // STEP 5: Determine source from device brand or hint
    // --------------------------------------------------------
    let source = "photo_scan";
    const deviceBrand = ((extracted.device_brand as string) || device_hint || "").toLowerCase();
    if (deviceBrand.includes("fitdays")) source = "fitdays";
    else if (deviceBrand.includes("inbody")) source = "inbody";
    else if (deviceBrand.includes("tanita")) source = "tanita";
    else if (deviceBrand.includes("omron")) source = "omron";

    // --------------------------------------------------------
    // STEP 6: Build response
    // --------------------------------------------------------
    const extractedData = {
      source,
      device_model: extracted.device_model || null,
      measured_at: extracted.measured_date
        ? new Date(extracted.measured_date as string).toISOString()
        : new Date().toISOString(),

      // Core metrics
      weight_kg: extracted.weight_kg ?? null,
      height_cm: extracted.height_cm ?? null,
      bmi: extracted.bmi ?? null,
      body_fat_percent: extracted.body_fat_percent ?? null,
      visceral_fat_level: extracted.visceral_fat_level ?? null,
      muscle_mass_kg: extracted.muscle_mass_kg ?? null,
      fat_free_body_weight: extracted.fat_free_body_weight ?? null,
      basal_metabolic_rate: extracted.basal_metabolic_rate ?? null,
      body_age: extracted.body_age ?? null,
      score: extracted.score ?? null,
      body_type: extracted.body_type ?? null,
      smi: extracted.smi ?? null,
      waist_hip_ratio: extracted.waist_hip_ratio ?? null,

      // Fitdays-specific
      body_water_percent: extracted.body_water_percent ?? null,
      bone_mass_kg: extracted.bone_mass_kg ?? null,
      metabolic_age: extracted.metabolic_age ?? null,
      protein_percent: extracted.protein_percent ?? null,
      subcutaneous_fat_percent: extracted.subcutaneous_fat_percent ?? null,

      // Segmental
      segmental_lean: extracted.segmental_lean ?? null,
      segmental_fat: extracted.segmental_fat ?? null,

      // Composite
      weight_control: extracted.weight_control ?? null,
      body_balance: extracted.body_balance ?? null,
      impedance_data: extracted.impedance_data ?? null,
      historical_readings: extracted.historical_readings ?? null,

      // Raw scan data for reference
      raw_scan_data: extracted,
    };

    console.log(
      `[extract-body-comp] DONE: confidence=${confidence}, source=${source}, ` +
      `weight=${extracted.weight_kg}, bmi=${extracted.bmi}, ` +
      `body_fat=${extracted.body_fat_percent}, muscle=${extracted.muscle_mass_kg}`,
    );

    return jsonResponse({
      success: confidence >= 30,
      extracted_data: extractedData,
      confidence,
      source,
      notes: extracted.notes || null,
    });

  } catch (err) {
    console.error("[extract-body-comp] Error:", err);
    return errorResponse((err as Error).message, 500);
  }
});
