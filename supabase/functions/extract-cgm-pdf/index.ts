// supabase/functions/extract-cgm-pdf/index.ts
// Extract glucose data from CGM report PDFs (Libre AGP, Dexcom Clarity, etc.)
// Deploy: npx supabase functions deploy extract-cgm-pdf --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { callOpenRouter, estimateCost } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";
import { VISION_MODEL, estimateModelCost } from "../_shared/model-config.ts";
import { getApiKey } from "../_shared/get-api-key.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const SYSTEM_PROMPT = `You are extracting glucose data from a CGM (Continuous Glucose Monitor) report PDF.

These reports typically contain:
- AGP (Ambulatory Glucose Profile) charts
- Daily glucose traces
- Summary statistics (avg glucose, GMI, time in range, etc.)
- Sometimes raw data tables

EXTRACT everything you can find:

1. SUMMARY STATISTICS (if visible):
   - Average glucose (in mg/dL)
   - GMI / estimated HbA1c
   - Time in range percentages (very low / low / in range / high / very high)
   - Coefficient of variation
   - Standard deviation
   - Sensor usage / active days

2. DAILY DATA (if visible in tables or charts):
   - For each day: date, avg glucose, min, max
   - If individual readings are shown: timestamp + glucose value

3. PATTERNS (from AGP chart):
   - Typical glucose range (median, 25th-75th percentile)
   - Typical fasting glucose
   - Post-meal peak patterns

RESPOND IN JSON:
{
  "report_type": "libre_agp" | "dexcom_clarity" | "other",
  "date_range": { "start": "YYYY-MM-DD", "end": "YYYY-MM-DD" },
  "summary": {
    "avg_glucose_mg_dl": 142,
    "gmi": 6.8,
    "time_in_range": { "very_low": 0, "low": 2, "in_range": 68, "high": 25, "very_high": 5 },
    "cv": 34.2,
    "std_dev": 48.6,
    "sensor_days": 14
  },
  "daily_summaries": [
    { "date": "2026-01-15", "avg": 138, "min": 72, "max": 210, "readings_count": 96 }
  ],
  "individual_readings": [
    { "timestamp": "2026-01-15T07:30:00", "glucose_mg_dl": 112 }
  ],
  "patterns": {
    "typical_fasting": 105,
    "post_breakfast_peak": 165,
    "post_lunch_peak": 158,
    "post_dinner_peak": 172,
    "overnight_avg": 110
  },
  "confidence": 80,
  "extraction_notes": "Some data estimated from chart, not exact values"
}

IMPORTANT:
- All glucose values in mg/dL. If report uses mmol/L, convert by multiplying by 18.
- If you can see exact data tables, extract those (higher confidence).
- If estimating from charts, note lower confidence.
- Include as many individual readings as you can find/estimate.
- If you can't find daily summaries, return empty array, not omit the field.`;

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    const { file_base64, file_name, profile_id } = await req.json();

    if (!file_base64 || !profile_id) {
      return errorResponse("Missing file_base64 or profile_id", 400);
    }

    // Get user for API key lookup
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.replace("Bearer ", "");
    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { data: { user } } = await supabaseAdmin.auth.getUser(token);
    const userId = user?.id;

    // Get API key
    const apiKey = await getApiKey("openrouter", userId);
    if (!apiKey) {
      return errorResponse("No API key configured", 400);
    }

    console.log(`[extract-cgm-pdf] Processing PDF: ${file_name}`);

    // Call Vision model with PDF image
    const result = await callOpenRouter({
      model: VISION_MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            {
              type: "text",
              text: `Extract all glucose data from this CGM report PDF (${file_name}). Be thorough — extract every data point you can find.`,
            },
            {
              type: "image_url",
              image_url: { url: `data:application/pdf;base64,${file_base64}` },
            },
          ] as any,
        },
      ],
      temperature: 0.1,
      max_tokens: 8192,
      api_key: apiKey,
    });

    if (!result.success) {
      console.error(`[extract-cgm-pdf] AI error: ${result.error}`);
      return errorResponse(`AI extraction failed: ${result.error}`, 500);
    }

    const extracted = extractJSON<any>(result.content);
    if (!extracted) {
      return errorResponse("Failed to parse AI response as JSON", 500);
    }

    const costUsd = estimateModelCost(VISION_MODEL, result.usage);
    console.log(`[extract-cgm-pdf] Extracted: ${extracted.individual_readings?.length || 0} readings, ${extracted.daily_summaries?.length || 0} daily summaries. Cost: $${costUsd}`);

    // Log AI usage
    await supabaseAdmin.from("ai_usage_log").insert({
      user_id: userId,
      profile_id,
      function_name: "extract-cgm-pdf",
      model_used: VISION_MODEL,
      tokens_used: result.usage?.total_tokens || 0,
      cost_usd: costUsd,
    }).catch(() => {});

    return jsonResponse({
      ...extracted,
      model_used: VISION_MODEL,
      tokens_used: result.usage?.total_tokens || 0,
    });

  } catch (err: any) {
    console.error("[extract-cgm-pdf] Error:", err.message);
    return errorResponse(err.message, 500);
  }
});
