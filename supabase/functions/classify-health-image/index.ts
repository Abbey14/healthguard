// supabase/functions/classify-health-image/index.ts
// Deno Edge Function — Universal Health Image Classifier + Data Extractor
// Single AI vision call: classifies image type AND extracts structured data
// Deploy: supabase functions deploy classify-health-image --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { extractJSON } from "../_shared/json-parser.ts";
import { VISION_MODEL, estimateModelCost } from "../_shared/model-config.ts";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Gemini Flash for fast, cheap vision classification + extraction
const MODEL = VISION_MODEL;

interface ClassifyRequest {
  image_data_url: string;       // data:image/jpeg;base64,...
  context_hint?: string;        // 'wearable' | 'body_composition' | 'medical_report' | etc.
  user_id: string;
  profile_id?: string;
}

interface ClassifyResponse {
  success: boolean;
  image_type: string;
  classification_confidence: number;
  extracted_data: Record<string, unknown>;
  routing_suggestion: string;
  summary: string;
  ai_model: string;
  ai_cost_usd: number;
  processing_time_ms: number;
  error?: string;
}

// ==========================================================
// VISION PROMPT — Classifies + Extracts in one call
// ==========================================================
function buildPrompt(contextHint?: string): string {
  const hintLine = contextHint
    ? `\nCONTEXT HINT: The user captured this image from the "${contextHint}" section of a health app. Prioritize this category but override if the image clearly belongs elsewhere.`
    : '';

  return `You are a universal health image classifier and data extractor. Analyze this image and:
1. CLASSIFY what type of health-related image this is
2. EXTRACT all structured data visible in the image
${hintLine}

## STEP 1: CLASSIFICATION

Classify the image into exactly ONE of these types:

- **wearable_screenshot**: Smartwatch/fitness tracker screenshot showing health metrics (sleep data, heart rate, steps, SpO2, stress, activity rings, etc.). Common apps: Apple Health, Google Fit, Samsung Health, Fitbit, Garmin, Noise, boAt, Amazfit, Mi Fitness.
- **medical_report**: Lab test report / blood work / pathology report showing test results with values and reference ranges.
- **body_composition**: Body composition printout or screen from InBody, Tanita, Omron, Fitdays, smart scale apps showing body fat %, muscle mass, BMI, etc.
- **food_photo**: Photo of food, meal, snack, or drink for dietary logging.
- **medicine_photo**: Photo of medicine packaging, pill bottle, supplement container, prescription drug.
- **prescription**: Handwritten or printed doctor's prescription.
- **exercise_screenshot**: Workout summary screenshot showing exercise metrics (distance, pace, calories, route map, etc.).
- **skin_condition**: Photo of skin showing a rash, mole, lesion, or other dermatological concern.
- **unknown**: Image that doesn't fit any health category above.

## STEP 2: EXTRACTION

Based on the classified type, extract structured data as follows:

### For wearable_screenshot:
Extract ALL visible metrics into these fields (use null if not visible):
\`\`\`
{
  "date": "YYYY-MM-DD or null (date shown on screen)",
  "device_name": "string or null (app/device name visible)",
  "source": "manual | apple_health | google_health | fitbit | samsung | garmin | noise | boat | other",
  "sleep_duration_minutes": number or null,
  "sleep_score": number or null,
  "deep_sleep_minutes": number or null,
  "light_sleep_minutes": number or null,
  "rem_sleep_minutes": number or null,
  "awake_minutes": number or null,
  "sleep_start": "HH:MM" or null,
  "sleep_end": "HH:MM" or null,
  "snoring_minutes": number or null,
  "sleep_apnea_events": number or null,
  "sleep_breathing_rate": number or null,
  "resting_heart_rate": number or null,
  "avg_heart_rate": number or null,
  "max_heart_rate": number or null,
  "min_heart_rate": number or null,
  "heart_rate_variability": number or null,
  "hrv_during_sleep": number or null,
  "spo2_avg": number or null,
  "spo2_min": number or null,
  "steps": number or null,
  "distance_km": number or null,
  "active_minutes": number or null,
  "calories_burned": number or null,
  "exercise_minutes": number or null,
  "stress_score": number or null,
  "energy_level": number or null,
  "respiratory_rate": number or null,
  "skin_temperature_deviation": number or null,
  "systolic_bp": number or null,
  "diastolic_bp": number or null,
  "water_intake_ml": number or null,
  "body_temperature": number or null,
  "blood_glucose": number or null
}
\`\`\`

IMPORTANT for wearable screenshots:
- Convert all time durations to MINUTES (e.g., "7h 30m" = 450 minutes, "2:15" hours = 135 minutes)
- For sleep times like "11:30 PM - 6:45 AM", convert to sleep_start: "23:30" and sleep_end: "06:45"
- Steps should be plain numbers without commas (e.g., 8543 not "8,543")
- SpO2 is a percentage (e.g., 97 not 0.97)
- If you see multiple days of data, extract ONLY the most recent/prominent day
- Identify the app/device from UI design: Samsung Health has blue theme, Apple Health has red/pink rings, Google Fit has green circles, Noise/boAt have their branded UI

### For medical_report:
\`\`\`
{
  "report_name": "string — lab name or report title",
  "report_date": "YYYY-MM-DD or null",
  "patient_name": "string or null",
  "tests": [
    {
      "test_name": "string",
      "value": "string (as shown)",
      "numeric_value": number or null,
      "unit": "string or null",
      "reference_range": "string or null",
      "status": "normal | low | high | critical"
    }
  ]
}
\`\`\`

### For body_composition:
\`\`\`
{
  "device_model": "string or null (InBody, Tanita, Fitdays, etc.)",
  "measured_at": "YYYY-MM-DD or null",
  "weight_kg": number or null,
  "height_cm": number or null,
  "bmi": number or null,
  "body_fat_percent": number or null,
  "visceral_fat_level": number or null,
  "muscle_mass_kg": number or null,
  "fat_free_body_weight": number or null,
  "basal_metabolic_rate": number or null,
  "body_age": number or null,
  "score": number or null,
  "body_type": "string or null",
  "body_water_percent": number or null,
  "bone_mass_kg": number or null,
  "metabolic_age": number or null,
  "protein_percent": number or null,
  "subcutaneous_fat_percent": number or null
}
\`\`\`

### For food_photo:
\`\`\`
{
  "food_items": [
    {
      "name": "string",
      "portion": "string (estimated)",
      "calories_est": number,
      "protein_g": number or null,
      "carbs_g": number or null,
      "fat_g": number or null
    }
  ],
  "meal_type": "breakfast | lunch | dinner | snack",
  "total_calories_est": number,
  "description": "string — brief description for diary"
}
\`\`\`

### For medicine_photo:
\`\`\`
{
  "brand_name": "string",
  "generic_name": "string or null",
  "manufacturer": "string or null",
  "dosage_form": "string (tablet, capsule, syrup, etc.)",
  "strength": "string or null",
  "is_supplement": boolean
}
\`\`\`

### For prescription:
\`\`\`
{
  "doctor_name": "string or null",
  "date": "YYYY-MM-DD or null",
  "diagnosis": "string or null",
  "medications": [
    {
      "name": "string",
      "dosage": "string",
      "frequency": "string",
      "duration": "string or null"
    }
  ]
}
\`\`\`

### For exercise_screenshot:
\`\`\`
{
  "exercise_type": "string (running, walking, cycling, etc.)",
  "duration_minutes": number or null,
  "distance_km": number or null,
  "calories_burned": number or null,
  "avg_heart_rate": number or null,
  "avg_pace": "string or null",
  "date": "YYYY-MM-DD or null"
}
\`\`\`

### For skin_condition:
\`\`\`
{
  "body_area": "string (face, arm, leg, back, etc.)",
  "description": "string — clinical description of what's visible",
  "possible_conditions": ["string — top 3 possibilities"],
  "urgency": "routine | soon | urgent"
}
\`\`\`

### For unknown:
\`\`\`
{
  "description": "string — what the image appears to show"
}
\`\`\`

## OUTPUT FORMAT

Return ONLY valid JSON:
{
  "image_type": "one of the types above",
  "classification_confidence": number (0-100),
  "extracted_data": { ... type-specific extraction object ... },
  "routing_suggestion": "wearable_data | medical_records | body_composition | diary_entries | medications_tracker | none",
  "summary": "One-line human-readable summary of what was extracted"
}

RULES:
- classification_confidence: 90+ if clearly identifiable, 60-89 if somewhat clear, below 60 if uncertain
- routing_suggestion maps as: wearable_screenshot→wearable_data, medical_report→medical_records, body_composition→body_composition, food_photo→diary_entries, medicine_photo→medications_tracker, exercise_screenshot→wearable_data, prescription→medical_records, skin_condition→none, unknown→none
- Always try to extract SOMETHING even if confidence is moderate
- Return valid JSON only, no markdown wrapping`;
}

// ==========================================================
// MAIN SERVER
// ==========================================================
Deno.serve(async (req: Request) => {
  // CORS
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  const startTime = Date.now();

  try {
    if (!OPENROUTER_API_KEY) {
      throw new Error("OPENROUTER_API_KEY not configured");
    }

    const body: ClassifyRequest = await req.json();
    const { image_data_url, context_hint, user_id, profile_id } = body;

    if (!user_id) {
      return errorResponse("user_id is required", 400);
    }
    if (!image_data_url) {
      return errorResponse("image_data_url is required", 400);
    }

    // Profile fallback: get default profile if not provided
    const supabaseFallback = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    let effectiveProfileId = profile_id || '';
    if (!effectiveProfileId && user_id) {
      const { data: defaultProfile } = await supabaseFallback
        .from('health_profiles')
        .select('id')
        .eq('auth_user_id', user_id)
        .eq('is_default', true)
        .maybeSingle();
      effectiveProfileId = defaultProfile?.id || '';
    }

    console.log("=== CLASSIFY HEALTH IMAGE ===");
    console.log(`[classify] User: ${user_id}, hint: ${context_hint || 'none'}, image size: ~${Math.round(image_data_url.length / 1024)}KB`);

    // --------------------------------------------------------
    // Call AI Vision — single call for classify + extract
    // Timeout: 50 seconds to prevent stuck "Processing" state
    // --------------------------------------------------------
    const prompt = buildPrompt(context_hint);
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 50_000);

    let aiResponse: Response;
    try {
      aiResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
          "HTTP-Referer": "https://healthguard.app",
          "X-Title": "HealthGuard Image Classifier",
        },
        body: JSON.stringify({
          model: MODEL,
          messages: [
            {
              role: "user",
              content: [
                { type: "image_url", image_url: { url: image_data_url } },
                { type: "text", text: prompt },
              ],
            },
          ],
          max_tokens: 3000,
          temperature: 0.1,
        }),
        signal: controller.signal,
      });
    } catch (fetchErr) {
      clearTimeout(timeoutId);
      const isTimeout = fetchErr instanceof DOMException && fetchErr.name === "AbortError";
      console.error(`[classify] ${isTimeout ? 'TIMEOUT' : 'Fetch error'}:`, fetchErr);
      return errorResponse(
        isTimeout ? "Classification timed out. Please try again." : `AI request failed: ${(fetchErr as Error).message}`,
        isTimeout ? 504 : 502,
      );
    } finally {
      clearTimeout(timeoutId);
    }

    if (!aiResponse.ok) {
      const errText = await aiResponse.text();
      console.error(`[classify] AI error ${aiResponse.status}:`, errText.substring(0, 300));
      return errorResponse(`AI classification failed: ${aiResponse.status}`, 502);
    }

    const aiResult = await aiResponse.json();
    const rawContent = aiResult.choices?.[0]?.message?.content ?? "";
    const usage = aiResult.usage ?? {};

    console.log(`[classify] Tokens: prompt=${usage.prompt_tokens}, completion=${usage.completion_tokens}`);
    console.log(`[classify] Raw (first 300): ${rawContent.substring(0, 300)}`);

    // --------------------------------------------------------
    // Parse AI response
    // --------------------------------------------------------
    const parsed = extractJSON<{
      image_type: string;
      classification_confidence: number;
      extracted_data: Record<string, unknown>;
      routing_suggestion: string;
      summary: string;
    }>(rawContent);

    if (!parsed) {
      console.error("[classify] JSON parse failed:", rawContent.substring(0, 500));
      return errorResponse("Failed to parse AI classification response", 500);
    }

    // --------------------------------------------------------
    // Estimate cost
    // --------------------------------------------------------
    const totalCost = estimateModelCost(MODEL, usage);
    const processingTime = Date.now() - startTime;

    // --------------------------------------------------------
    // Save capture record to DB
    // --------------------------------------------------------
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    const { data: captureRecord, error: insertError } = await supabase
      .from("health_image_captures")
      .insert({
        user_id,
        profile_id: effectiveProfileId,
        image_url: image_data_url.substring(0, 100) + "...", // Don't store full base64 in DB
        image_type: parsed.image_type,
        classification_confidence: parsed.classification_confidence,
        context_hint: context_hint || null,
        extracted_data: parsed.extracted_data,
        ai_model: MODEL,
        ai_cost_usd: totalCost,
        processing_time_ms: processingTime,
        routed_to: parsed.routing_suggestion === "none" ? "none" : parsed.routing_suggestion,
        routing_status: "pending",
      })
      .select("id")
      .single();

    if (insertError) {
      console.warn("[classify] DB insert warning:", insertError.message);
      // Non-fatal — still return the classification
    }

    // --------------------------------------------------------
    // Build response
    // --------------------------------------------------------
    const response: ClassifyResponse = {
      success: true,
      image_type: parsed.image_type,
      classification_confidence: parsed.classification_confidence,
      extracted_data: parsed.extracted_data,
      routing_suggestion: parsed.routing_suggestion,
      summary: parsed.summary,
      ai_model: MODEL,
      ai_cost_usd: totalCost,
      processing_time_ms: processingTime,
    };

    console.log(
      `[classify] DONE: type=${parsed.image_type}, confidence=${parsed.classification_confidence}, ` +
      `route=${parsed.routing_suggestion}, cost=$${totalCost.toFixed(4)}, time=${processingTime}ms` +
      (captureRecord ? `, capture_id=${captureRecord.id}` : "")
    );

    return jsonResponse(response);
  } catch (err) {
    console.error("[classify] Error:", err);
    return errorResponse((err as Error).message);
  }
});
