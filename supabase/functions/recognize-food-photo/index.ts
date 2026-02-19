// supabase/functions/recognize-food-photo/index.ts
// AI-powered food photo recognition with nutritional estimation
// Deploy: supabase functions deploy recognize-food-photo --no-verify-jwt --project-ref uzyxzlntgsgcwsxpxbru

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { extractJSON } from "../_shared/json-parser.ts";
import { VISION_MODEL, estimateModelCost } from "../_shared/model-config.ts";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY");
const MODEL = VISION_MODEL;

interface RecognizeRequest {
  image_data_url: string; // data:image/jpeg;base64,...
  context_hint?: string;  // e.g. "breakfast", "dinner", "snack"
}

const FOOD_RECOGNITION_PROMPT = `You are a food recognition AI for a health tracking app used primarily in India. Analyze this photo and identify all visible food and drink items.

For EACH item you can identify:
1. Name the food/drink item specifically (not just "curry" - say "palak paneer" or "chicken curry")
2. Estimate the portion size based on visual cues (plate size, comparison to other items)
3. Estimate nutritional values based on the identified item and portion
4. Rate your confidence for each item (0-100)

Be knowledgeable about Indian cuisine - many photos will contain Indian food items:
roti, naan, paratha, rice (plain/jeera/biryani), dal (arhar/moong/masoor/chana), paneer dishes,
chicken curry, egg curry, fish curry, biryani, dosa, idli, sambar, chutney, pickle, raita,
sabzi variations (bhindi, gobi, aloo, baingan, beans), chole, rajma, kadhi, khichdi, poha,
upma, pulao, kheer, gulab jamun, jalebi, halwa, lassi, chaas/buttermilk, nimbu pani, chai, etc.

Account for cooking methods that affect calories:
- Tadka/tempering in dal adds ~60-80 cal (1 tbsp oil/ghee)
- Deep-fried items (pakora, puri, samosa) have 2-3x calories of baked/steamed versions
- Restaurant food typically has 30-50% more oil/ghee than home-cooked

RESPOND ONLY IN JSON:
{
  "items": [
    {
      "food_name": "Palak Paneer",
      "quantity": "1 bowl (~200g)",
      "meal_slot_guess": "lunch",
      "calories": 280,
      "protein_g": 14,
      "carbs_g": 12,
      "fat_g": 20,
      "fiber_g": 4,
      "confidence": 75,
      "notes": "Estimated as home-style with moderate oil"
    }
  ],
  "drinks_visible": [
    {
      "drink_name": "Water",
      "drink_type": "water",
      "quantity_ml": 250,
      "quantity_count": 1,
      "quantity_unit": "glass"
    }
  ],
  "overall_description": "Brief description of the meal/photo",
  "overall_confidence": 70,
  "meal_slot_guess": "breakfast|lunch|dinner|snack",
  "total_estimated_calories": 900,
  "total_estimated_protein": 30,
  "suggestions": "Tips for more accurate tracking"
}

RULES:
- Always try to identify SOMETHING, even if uncertain
- For unidentifiable items, use generic descriptions
- Estimate conservatively for portion sizes
- If the image is not food, return items as empty array with a note in suggestions
- Return valid JSON only, no markdown wrapping`;

Deno.serve(async (req: Request) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  const startTime = Date.now();

  try {
    if (!OPENROUTER_API_KEY) {
      throw new Error("OPENROUTER_API_KEY not configured");
    }

    const body: RecognizeRequest = await req.json();
    const { image_data_url, context_hint } = body;

    if (!image_data_url) {
      return errorResponse("image_data_url is required", 400);
    }

    console.log(`[recognize-food] hint=${context_hint || "none"}, image_size=~${Math.round(image_data_url.length / 1024)}KB`);

    let prompt = FOOD_RECOGNITION_PROMPT;
    if (context_hint) {
      prompt += `\n\nCONTEXT: The user indicated this is likely a ${context_hint} photo.`;
    }

    // Call AI Vision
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
          "X-Title": "HealthGuard Food Recognition",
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
      return errorResponse(
        isTimeout ? "Food recognition timed out. Try again." : `AI request failed: ${(fetchErr as Error).message}`,
        isTimeout ? 504 : 502,
      );
    } finally {
      clearTimeout(timeoutId);
    }

    if (!aiResponse.ok) {
      const errText = await aiResponse.text();
      console.error(`[recognize-food] AI error ${aiResponse.status}:`, errText.substring(0, 300));
      return errorResponse(`AI recognition failed: ${aiResponse.status}`, 502);
    }

    const aiResult = await aiResponse.json();
    const rawContent = aiResult.choices?.[0]?.message?.content ?? "";
    const usage = aiResult.usage ?? {};

    console.log(`[recognize-food] Tokens: prompt=${usage.prompt_tokens}, completion=${usage.completion_tokens}`);

    const parsed = extractJSON<Record<string, unknown>>(rawContent);

    if (!parsed) {
      console.error("[recognize-food] JSON parse failed:", rawContent.substring(0, 500));
      return errorResponse("Failed to parse food recognition response", 500);
    }

    const cost = estimateModelCost(MODEL, usage);
    const processingTime = Date.now() - startTime;

    console.log(
      `[recognize-food] items=${(parsed.items as any[])?.length || 0}, ` +
      `confidence=${parsed.overall_confidence}, cost=$${cost.toFixed(4)}, time=${processingTime}ms`
    );

    return jsonResponse({
      ...parsed,
      ai_model: MODEL,
      ai_cost_usd: cost,
      processing_time_ms: processingTime,
    });

  } catch (err) {
    console.error("[recognize-food] Error:", err);
    return errorResponse((err as Error).message);
  }
});
