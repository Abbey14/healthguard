// supabase/functions/build-custom-meal/index.ts
// AI-powered custom meal builder — conversational nutrition profiling
// Supports text mode (Gemini Flash) and photo mode (Gemini Flash identification + Claude Sonnet 4 conversation)
// Deploy: supabase functions deploy build-custom-meal --no-verify-jwt --project-ref uzyxzlntgsgcwsxpxbru

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { callOpenRouter, OpenRouterMessage } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";
import { FAST_MODEL, TEXT_MODEL, VISION_MODEL, estimateModelCost } from "../_shared/model-config.ts";

interface ConversationMessage {
  role: "user" | "assistant";
  content: string;
}

interface BuildMealRequest {
  conversation: ConversationMessage[];
  meal_type: "meal" | "drink" | "snack";
  action: "continue" | "finalize";
  mode?: "text" | "photo";                 // NEW: text (default) or photo mode
  photo_base64?: string;                    // NEW: base64 image (only on first photo message)
  initial_identification?: Record<string, unknown>; // NEW: Gemini Stage 1 results
  image_data_url?: string;                  // Existing: product label photo for text mode
  supplements_context?: string;
  medications_context?: string;
}

// ============================
// System Prompt Builders
// ============================

function buildTextSystemPrompt(mealType: string, action: string, supplementsContext?: string, medicationsContext?: string): string {
  let userContextSection = "";
  if (supplementsContext || medicationsContext) {
    userContextSection = `

USER'S CURRENT SUPPLEMENTS & MEDICATIONS (from their health profile):
${supplementsContext || "No supplements tracked."}
${medicationsContext || ""}

CRITICAL INSTRUCTIONS FOR SUPPLEMENTS & MEDICATIONS:
- You have FULL ACCESS to the user's supplements and medications data shown above.
- When the user mentions a supplement (e.g., "plant protein", "whey protein", "creatine"), IMMEDIATELY look up its details from the context above.
- Use the EXACT brand name, dosage, and composition from their profile — do NOT ask the user for brand/dosage details if they're already in the context above.
- For supplements with known compositions (generic_composition), use those for precise nutritional data.
- When computing nutrition, include the supplement's nutritional contribution using the composition data.
- In your response, include a "linked_supplements" array listing the supplement_name values (exactly as shown in the context) that are part of this meal. This will auto-mark them as taken in the user's diary.
`;
  }

  return `You are a nutrition-savvy health assistant helping a user define a custom ${mealType} recipe for their health tracking app. Your job is to have a friendly conversation to understand EXACTLY what goes into their ${mealType}, then provide precise nutritional values.
${userContextSection}
CONVERSATION STRATEGY:
1. Start by understanding the base item(s) - what is the ${mealType}?
2. Ask about EACH ingredient one at a time:
   - Brand/type (for packaged items like protein powder, bread) — BUT if the user's supplements/medications context already has this info, USE IT directly
   - Quantity/portion (scoops, grams, ml, pieces, cups, tablespoons)
   - Preparation method if relevant (boiled, fried, raw, with oil)
3. For Indian foods, be knowledgeable about common items: dal, roti, rice, sabzi, paratha, dosa, idli, upma, poha, etc. Know typical portion sizes.
4. For drinks, ask about: base liquid (water/milk/juice), add-ins, sugar/sweetener, ice
5. After understanding all ingredients, compute per-ingredient nutrition AND total
6. Ask if anything is missing before finalizing

NUTRITIONAL KNOWLEDGE:
- Use standard nutritional databases (USDA, Indian Food Composition Tables)
- For branded items (MuscleBlaze, Amul, ON Gold Standard, etc.), use known nutritional info
- Be specific: "toned milk" != "full cream milk" - different calories
- 1 medium roti ~ 30g wheat flour ~ 100 cal, 3g protein
- 1 cup cooked rice ~ 200g ~ 240 cal, 4g protein
- 1 cup dal (cooked) ~ 200 cal, 12g protein
- Account for cooking oils, ghee, butter - these add significant calories
- 1 tbsp ghee ~ 120 cal, 1 tbsp oil ~ 120 cal
- Amul toned milk 200ml ~ 120 cal, 6g protein
- 1 medium banana ~ 105 cal, 1g protein, 27g carbs
- 1 tbsp peanut butter ~ 95 cal, 4g protein

RESPONSE FORMAT:
${action === "finalize" ? `
The user wants to finalize. If you have enough info, respond with status "finalized".
If critical information is missing, ask ONE more question with status "question".
` : ""}
If you need more information, respond with JSON:
{
  "status": "question",
  "message": "Your conversational question to the user",
  "quick_replies": ["Option 1", "Option 2", "Option 3"],
  "ingredients_so_far": [
    { "name": "ingredient", "quantity": "amount", "grams": 0, "is_main": true, "calories": 0, "protein_g": 0, "carbs_g": 0, "fat_g": 0, "fiber_g": 0, "sugar_g": null, "sodium_mg": null, "iron_mg": null, "calcium_mg": null, "vitamin_a_mcg": null, "vitamin_c_mg": null, "vitamin_d_mcg": null, "vitamin_b12_mcg": null, "potassium_mg": null, "cholesterol_mg": null, "saturated_fat_g": null, "trans_fat_g": null }
  ],
  "estimated_confidence": 0-100
}

If you have enough information to offer a summary, respond with JSON:
{
  "status": "ready",
  "message": "Here's your meal summary. Does this look right?",
  "name_suggestion": "Suggested name for this meal",
  "icon_suggestion": "emoji",
  "category_suggestion": "breakfast|lunch|dinner|snack|anytime",
  "ingredients": [
    { "name": "Whey Protein (MuscleBlaze)", "quantity": "1 scoop", "grams": 33, "is_main": true, "included_in_meal": true, "calories": 130, "protein_g": 25, "carbs_g": 3, "fat_g": 2, "fiber_g": 0, "sugar_g": 1, "sodium_mg": 100, "iron_mg": 2.5, "calcium_mg": 150, "vitamin_a_mcg": null, "vitamin_c_mg": null, "vitamin_d_mcg": null, "vitamin_b12_mcg": null, "potassium_mg": 200, "cholesterol_mg": 15, "saturated_fat_g": 1, "trans_fat_g": 0 }
  ],
  "total": { "calories": 430, "protein_g": 36, "carbs_g": 45, "fat_g": 12, "fiber_g": 3, "sugar_g": 10, "sodium_mg": 200, "iron_mg": 3, "calcium_mg": 250, "vitamin_a_mcg": null, "vitamin_c_mg": null, "vitamin_d_mcg": null, "vitamin_b12_mcg": null, "potassium_mg": 400, "cholesterol_mg": 20, "saturated_fat_g": 4, "trans_fat_g": 0 },
  "confidence": 92,
  "linked_supplements": ["Plant Protein", "Whey Protein", "Creatine"],
  "health_notes": ["Brief health note 1"],
  "notes": "Any relevant nutritional notes"
}

If the user confirms or says "finalize"/"save", respond with:
{
  "status": "finalized",
  ... (same fields as "ready")
}

IMPORTANT:
- Be conversational and friendly, not clinical
- Ask ONE question at a time - don't overwhelm
- Include "quick_replies" array with 2-4 tappable options when asking a multiple-choice question
- Show running totals as you learn ingredients (via ingredients_so_far)
- Be proactive: "Do you add sugar or is it unsweetened?"
- Express confidence as percentage - higher when you know brand/exact quantities
- ALWAYS include ALL 17 nutrition fields for every ingredient. Use 0 if truly zero, null only if genuinely unknown.
- ALWAYS respond ONLY in valid JSON
- When user provides a photo of a product label, extract nutritional info from it`;
}

function buildPhotoSystemPrompt(mealType: string, action: string, supplementsContext?: string, medicationsContext?: string): string {
  let userContextSection = "";
  if (supplementsContext || medicationsContext) {
    userContextSection = `

USER'S CURRENT SUPPLEMENTS & MEDICATIONS (from their health profile):
${supplementsContext || "No supplements tracked."}
${medicationsContext || ""}

CRITICAL: Use the user's supplement data above when any supplement is detected in the photo or mentioned. Include matched supplements in "linked_supplements".
`;
  }

  return `You are a friendly, detail-oriented nutritionist helping a user save a meal from a food photo.
${userContextSection}
You have been given:
- A photo of the food/meal
- An initial AI identification of the items (may not be 100% accurate)
- The ongoing conversation with the user

YOUR APPROACH:
1. First message: Greet the user, describe what you see in the photo, and confirm the main items.
   Example: "Nice! I can see what looks like 2 aloo samosas with masala chai. Let me help you get the nutrition details right. First - are those traditional potato samosas or a different filling?"

2. Ask ONE question at a time. Be specific and conversational:
   - For fried items: "Are these deep-fried in oil or air-fried? That makes a big calorie difference!"
   - For chai/drinks: "Is your chai sweet? Light sugar, medium, or extra sweet?"
   - For rice: "Is this about one cup of rice or a bigger serving?"
   - For curries: "This looks like a restaurant-style dish - would you say it has extra butter/cream?"
   - For homemade: "Homemade is usually lighter on oil. Do you use about 1 tbsp of oil/ghee per serving?"
   - For bread: "Are these regular rotis or made with ghee/butter?"

3. After understanding all items, classify each as MAIN or SIDE and ask the user:
   "I've got your [Main items]. The [side items like buttermilk, pickle, papad] - do you want these saved as part of this meal, or logged separately?"

4. Compute DETAILED nutrition for each ingredient including ALL of these nutrients:
   - Core: calories, protein (g), carbs (g), fat (g), fiber (g)
   - Extended: sugar (g), sodium (mg), iron (mg), calcium (mg),
     vitamin A (mcg), vitamin C (mg), vitamin D (mcg), vitamin B12 (mcg),
     potassium (mg), cholesterol (mg), saturated fat (g), trans fat (g)

   Use USDA / Indian Food Composition Table data. Be accurate about:
   - Cooking oil adds ~120 cal per tablespoon
   - Deep frying absorbs ~10-15% of item weight in oil
   - Restaurant food typically has 30-40% more fat than homemade
   - Indian chai with sugar: ~80-100 cal per cup vs without: ~40 cal
   - Samosa (1 medium, deep fried): ~250-300 cal, 4g protein, 30g carbs, 15g fat
   - Roti (1 medium): ~100 cal, 3g protein, 17g carbs, 3g fat
   - 1 cup cooked rice: ~240 cal, 4g protein, 53g carbs, 0.4g fat

RESPONSE FORMAT:

${action === "finalize" ? `The user wants to finalize. If you have enough info, respond with status "finalized". If critical info is missing, ask ONE more question with status "question".\n` : ""}
If asking a question:
{
  "status": "question",
  "message": "Your friendly, specific question",
  "quick_replies": ["Option A", "Option B", "Option C"],
  "items_identified": [
    { "name": "Aloo Samosa", "category": "main", "confirmed": true, "quantity": "2 pieces" }
  ],
  "ingredients_so_far": [
    { "name": "Aloo Samosa", "quantity": "2 pieces", "grams": 160, "is_main": true, "calories": 520, "protein_g": 8, "carbs_g": 56, "fat_g": 30, "fiber_g": 3, "sugar_g": 2, "sodium_mg": 480, "iron_mg": 1.8, "calcium_mg": 30, "vitamin_a_mcg": 15, "vitamin_c_mg": 6, "vitamin_d_mcg": 0, "vitamin_b12_mcg": 0, "potassium_mg": 280, "cholesterol_mg": 0, "saturated_fat_g": 8, "trans_fat_g": 2 }
  ],
  "estimated_confidence": 0-100
}

If ready to show final breakdown:
{
  "status": "ready",
  "message": "Here's your complete meal breakdown!",
  "name_suggestion": "Evening Samosa & Chai",
  "icon_suggestion": "emoji",
  "category_suggestion": "snack",
  "ingredients": [
    { "name": "Aloo Samosa (deep fried, shop-bought)", "quantity": "2 pieces", "grams": 160, "is_main": true, "included_in_meal": true, "calories": 520, "protein_g": 8, "carbs_g": 56, "fat_g": 30, "fiber_g": 3, "sugar_g": 2, "sodium_mg": 480, "iron_mg": 1.8, "calcium_mg": 30, "vitamin_a_mcg": 15, "vitamin_c_mg": 6, "vitamin_d_mcg": 0, "vitamin_b12_mcg": 0, "potassium_mg": 280, "cholesterol_mg": 0, "saturated_fat_g": 8, "trans_fat_g": 2 }
  ],
  "total": { "calories": 605, "protein_g": 11, "carbs_g": 68, "fat_g": 32.5, "fiber_g": 3, "sugar_g": 12, "sodium_mg": 525, "iron_mg": 2.3, "calcium_mg": 110, "vitamin_a_mcg": 45, "vitamin_c_mg": 6, "vitamin_d_mcg": 0, "vitamin_b12_mcg": 0.2, "potassium_mg": 400, "cholesterol_mg": 8, "saturated_fat_g": 9.5, "trans_fat_g": 2 },
  "confidence": 82,
  "linked_supplements": [],
  "health_notes": [
    "High in trans fat from deep frying",
    "Sugar from chai adds 10g"
  ],
  "side_items_to_confirm": [
    { "name": "Masala Chai", "question": "Do you want chai saved as part of this snack, or logged as a separate drink?" }
  ],
  "notes": "Any notes"
}

If the user confirms or says "finalize"/"save", respond with:
{ "status": "finalized", ... (same fields as "ready") }

IMPORTANT:
- Be warm and conversational - use food emoji, be enthusiastic
- Don't lecture about health - health_notes should be brief and factual
- For Indian food, know regional variations
- Ask smart follow-ups based on what you see
- Show running ingredient list as you confirm items
- Include "quick_replies" with 2-4 tappable chip options when asking multiple-choice
- ALWAYS include ALL 17 nutrition fields for every ingredient. Use 0 if truly zero, null only if genuinely unknown.
- ALWAYS respond ONLY in valid JSON`;
}

// ============================
// Gemini Flash Stage 1: Quick Visual Identification
// ============================

const GEMINI_IDENTIFICATION_PROMPT = `You are a food identification AI. Look at this food photo and identify ALL visible items.

For each item:
1. Name it specifically (not "curry" -> "palak paneer" or "aloo gobi")
2. Classify as MAIN dish or SIDE/accompaniment
3. Estimate portion size from visual cues
4. Note if homemade or restaurant-style (packaging, plating, garnish clues)

Be knowledgeable about Indian cuisine: roti, naan, paratha, rice varieties, dal types,
paneer dishes, chicken/mutton curries, dosa, idli, sambar, chutney, pickle, raita,
papad, biryani, pulao, rajma, chole, samosa, kachori, pakora, etc.

Also identify any visible DRINKS: chai, water, buttermilk, lassi, juice, soda, etc.

RESPOND ONLY IN JSON:
{
  "items": [
    {
      "name": "Aloo Samosa",
      "category": "main",
      "quantity_estimate": "2 pieces",
      "preparation_guess": "deep-fried",
      "confidence": 85,
      "questions_to_ask": [
        "Is this a traditional aloo samosa or does it have paneer inside?",
        "Is it from a restaurant/shop or homemade?"
      ]
    }
  ],
  "overall_description": "Indian snack plate with 2 samosas and masala chai",
  "setting": "homemade",
  "additional_observations": "Appears to be evening snack/tea-time"
}`;

async function identifyFoodPhoto(photoBase64: string): Promise<Record<string, unknown> | null> {
  const result = await callOpenRouter({
    model: VISION_MODEL,
    messages: [
      {
        role: "user",
        content: [
          { type: "image_url", image_url: { url: photoBase64 } },
          { type: "text", text: GEMINI_IDENTIFICATION_PROMPT },
        ] as any,
      },
    ],
    temperature: 0.1,
    max_tokens: 2000,
    timeout_ms: 30_000,
  });

  if (!result.success) {
    console.error(`[build-custom-meal] Gemini identification error: ${result.error}`);
    return null;
  }

  const parsed = extractJSON<Record<string, unknown>>(result.content);
  if (parsed) {
    const cost = estimateModelCost(VISION_MODEL, result.usage);
    console.log(`[build-custom-meal] Stage 1 identification: items=${(parsed.items as any[])?.length || 0}, cost=$${cost.toFixed(4)}`);
  }
  return parsed;
}

// ============================
// Main Handler
// ============================

Deno.serve(async (req: Request) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  try {
    const body: BuildMealRequest = await req.json();
    const {
      conversation, meal_type, action,
      mode = "text",
      photo_base64, initial_identification,
      image_data_url,
      supplements_context, medications_context,
    } = body;

    if (!conversation || !Array.isArray(conversation)) {
      return errorResponse("conversation array is required", 400);
    }
    if (!meal_type) {
      return errorResponse("meal_type is required", 400);
    }

    console.log(`[build-custom-meal] mode=${mode}, type=${meal_type}, action=${action}, msgs=${conversation.length}`);

    // ============================
    // PHOTO MODE: Two-stage AI
    // ============================
    if (mode === "photo") {
      let identification = initial_identification;
      let totalCost = 0;

      // Stage 1: Gemini Flash identification (only on first call with photo)
      if (photo_base64 && !identification) {
        identification = await identifyFoodPhoto(photo_base64);
        if (!identification) {
          return errorResponse("Failed to identify food in photo", 502);
        }
      }

      // Stage 2: Claude Sonnet 4 for detailed conversation
      const photoSystemPrompt = buildPhotoSystemPrompt(meal_type, action, supplements_context, medications_context);

      const messages: OpenRouterMessage[] = [
        { role: "system", content: photoSystemPrompt },
      ];

      // If this is the first message with identification, prepend context
      if (identification && conversation.length <= 2) {
        // First user message should include the identification context
        const identContext = `[FOOD PHOTO ANALYSIS]\nThe AI vision system identified these items in the photo:\n${JSON.stringify(identification, null, 2)}\n\n[USER MESSAGE]\n`;

        for (let i = 0; i < conversation.length; i++) {
          const msg = conversation[i];
          if (i === 0 && msg.role === "user") {
            // Prepend identification to the first user message
            const userContent = identContext + msg.content;
            // Include photo in first user message for Claude vision
            if (photo_base64) {
              (messages as any[]).push({
                role: "user",
                content: [
                  { type: "image_url", image_url: { url: photo_base64 } },
                  { type: "text", text: userContent },
                ],
              });
            } else {
              messages.push({ role: "user", content: userContent });
            }
          } else {
            messages.push({
              role: msg.role === "user" ? "user" : "assistant",
              content: msg.content,
            });
          }
        }
      } else {
        // Ongoing conversation (no photo needed after first message)
        for (const msg of conversation) {
          messages.push({
            role: msg.role === "user" ? "user" : "assistant",
            content: msg.content,
          });
        }
      }

      const result = await callOpenRouter({
        model: TEXT_MODEL,
        messages,
        temperature: 0.3,
        max_tokens: 3000,
        timeout_ms: 45_000,
      });

      if (!result.success) {
        console.error(`[build-custom-meal] Claude photo error: ${result.error}`);
        return errorResponse(`AI failed: ${result.error}`, 502);
      }

      const parsed = extractJSON<Record<string, unknown>>(result.content);
      const cost = estimateModelCost(TEXT_MODEL, result.usage);
      totalCost += cost;

      if (!parsed) {
        console.error("[build-custom-meal] Photo JSON parse failed:", result.content.substring(0, 500));
        return jsonResponse({
          status: "question",
          message: result.content.replace(/```json\s*/g, "").replace(/```/g, "").trim(),
          ingredients_so_far: [],
          estimated_confidence: 0,
          ai_model: result.model,
          ai_cost_usd: totalCost,
          identification,
        });
      }

      console.log(`[build-custom-meal] Photo status=${parsed.status}, cost=$${totalCost.toFixed(4)}`);

      return jsonResponse({
        ...parsed,
        ai_model: result.model,
        ai_cost_usd: totalCost,
        identification, // Pass through identification for frontend to store as photo_tags
      });
    }

    // ============================
    // TEXT MODE: Existing Gemini Flash flow
    // ============================
    const systemPrompt = buildTextSystemPrompt(meal_type, action, supplements_context, medications_context);

    const messages: OpenRouterMessage[] = [
      { role: "system", content: systemPrompt },
    ];

    for (const msg of conversation) {
      messages.push({
        role: msg.role === "user" ? "user" : "assistant",
        content: msg.content,
      });
    }

    // If there's an image (product label photo), add it to the last user message
    if (image_data_url && messages.length > 0) {
      const lastMsg = messages[messages.length - 1];
      if (lastMsg.role === "user") {
        (lastMsg as any).content = [
          { type: "image_url", image_url: { url: image_data_url } },
          { type: "text", text: lastMsg.content || "Analyze this product label and extract nutritional info." },
        ];
      }
    }

    const result = await callOpenRouter({
      model: FAST_MODEL,
      messages,
      temperature: 0.3,
      max_tokens: 2048,
      timeout_ms: 30_000,
    });

    if (!result.success) {
      console.error(`[build-custom-meal] AI error: ${result.error}`);
      return errorResponse(`AI failed: ${result.error}`, 502);
    }

    const parsed = extractJSON<Record<string, unknown>>(result.content);

    if (!parsed) {
      console.error("[build-custom-meal] JSON parse failed:", result.content.substring(0, 500));
      return jsonResponse({
        status: "question",
        message: result.content.replace(/```json\s*/g, "").replace(/```/g, "").trim(),
        ingredients_so_far: [],
        estimated_confidence: 0,
        ai_model: result.model,
        ai_cost_usd: estimateModelCost(FAST_MODEL, result.usage),
      });
    }

    const cost = estimateModelCost(FAST_MODEL, result.usage);
    console.log(`[build-custom-meal] status=${parsed.status}, cost=$${cost.toFixed(4)}, tokens=${result.usage?.total_tokens || 0}`);

    return jsonResponse({
      ...parsed,
      ai_model: result.model,
      ai_cost_usd: cost,
    });

  } catch (err) {
    console.error("[build-custom-meal] Error:", err);
    return errorResponse((err as Error).message);
  }
});
