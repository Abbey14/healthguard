// ============================
// Edge Function: interpret-routine-item
// AI-powered natural language → structured routine slot interpreter
// Uses FAST_MODEL (Gemini Flash) for instant interpretation
// ============================

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { callOpenRouter, logAIUsage } from "../_shared/openrouter.ts";
import { FAST_MODEL } from "../_shared/model-config.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) {
      return new Response(JSON.stringify({ error: "Missing auth header" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    const { data: { user } } = await createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    ).auth.getUser();

    if (!user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json();
    const {
      profile_id,
      input_text,
      existing_medications = [],
      existing_custom_meals = [],
      existing_slots = [],
    } = body;

    if (!profile_id || !input_text) {
      return new Response(JSON.stringify({ error: "profile_id and input_text are required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Build medications context
    let medsContext = "NONE";
    if (existing_medications.length > 0) {
      medsContext = existing_medications.map((m: any) =>
        `- ID: ${m.id} | Name: ${m.medication_name}${m.generic_name ? ` (${m.generic_name})` : ""}${m.dosage ? ` | Dosage: ${m.dosage}` : ""}${m.frequency ? ` | ${m.frequency}` : ""}${m.reason_purpose ? ` | For: ${m.reason_purpose}` : ""}`
      ).join("\n");
    }

    // Build custom meals context
    let mealsContext = "NONE";
    if (existing_custom_meals.length > 0) {
      mealsContext = existing_custom_meals.map((m: any) =>
        `- ID: ${m.id} | Name: ${m.name} | Type: ${m.meal_type}${m.total_calories ? ` | ${m.total_calories} cal` : ""}${m.total_protein_g ? ` | ${m.total_protein_g}g protein` : ""}`
      ).join("\n");
    }

    // Build existing slots context
    let slotsContext = "NONE";
    if (existing_slots.length > 0) {
      slotsContext = existing_slots.map((s: any) =>
        `- ${s.time} | ${s.category} | ${s.label}`
      ).join("\n");
    }

    const systemPrompt = `You are a routine interpreter for a health app. The user describes their daily routine in natural language. You must convert it into structured slot entries.

AVAILABLE MEDICATIONS (from user's tracker):
${medsContext}

AVAILABLE CUSTOM MEALS (user's saved meals):
${mealsContext}

EXISTING ROUTINE SLOTS (to avoid duplicates):
${slotsContext}

USER INPUT: "${input_text}"

INTERPRET the input into one or more routine slots. For each slot:

1. IDENTIFY the time (or estimate from context like "first thing in the morning" → 07:00-09:00, "after lunch" → 14:00, "before bed" → 22:00)
2. IDENTIFY the category: meal, supplement, exercise, drink, wake, sleep, rest, work, custom
3. IDENTIFY specific items and CROSS-REFERENCE with their medications and meals:
   - "acidity medicine" → search medications for PPIs (Pantoprazole, Omeprazole, Rabeprazole, Ranitidine)
   - "BP medicine" → search for antihypertensives (Amlodipine, Telmisartan, Losartan, etc.)
   - "sugar medicine" → search for antidiabetics (Metformin, Glimepiride, Sitagliptin, etc.)
   - "thyroid medicine" → search for Levothyroxine, Thyroxine
   - "my usual breakfast" → check custom meals for breakfast items
   - "protein shake" → check custom meals or use standard nutrition
4. ESTIMATE full nutrition for food items (using Indian food knowledge):
   - Standard portions unless specified
   - Include: calories, protein_g, carbs_g, fat_g, fiber_g, sugar_g, sodium_mg
5. If AMBIGUOUS (multiple matching medications, unclear food item), set clarification_needed

RESPONSE FORMAT (strict JSON, no markdown):
{
  "interpreted_slots": [
    {
      "time": "HH:MM",
      "category": "meal|supplement|exercise|drink|wake|sleep|rest|work|custom",
      "label": "Short descriptive label",
      "is_auto_log": true,
      "auto_log_config": {
        "diary_entries": [
          {
            "type": "food|supplement|drink|exercise",
            "name": "Item name",
            "meal_slot": "breakfast|lunch|dinner|snack (for food only)",
            "medication_id": "uuid-if-matched (for supplements only)",
            "dosage": "dosage string (for supplements only)",
            "auto_mark_taken": true (for medication supplements only),
            "matched_from": "medications_tracker|custom_meals|estimated (for supplements/food)",
            "match_confidence": "high|medium|low",
            "custom_meal_id": "uuid-if-matched (for food only)",
            "quantity_ml": 250 (for drinks only),
            "glasses": 1 (for drinks only),
            "duration_minutes": 30 (for exercise only),
            "intensity": "light|moderate|intense (for exercise only)",
            "calories_burned": 150 (for exercise only),
            "nutrition": {
              "calories": 350,
              "protein_g": 12,
              "carbs_g": 58,
              "fat_g": 8,
              "fiber_g": 6,
              "sugar_g": 22,
              "sodium_mg": 5
            }
          }
        ]
      }
    }
  ],
  "clarification_needed": null,
  "assumptions_made": ["list of assumptions for user to confirm"]
}

When clarification is needed, use this format:
"clarification_needed": {
  "question": "I found two matching medicines. Which one do you take?",
  "options": [
    { "label": "Medicine A", "medication_id": "uuid-a" },
    { "label": "Medicine B", "medication_id": "uuid-b" },
    { "label": "Both", "medication_ids": ["uuid-a", "uuid-b"] }
  ]
}

RULES:
- Always prefer matching to existing medications/meals over creating new entries
- For medications: include medication_id so we can auto-mark adherence
- For food: estimate nutrition generously (Indian portion sizes)
- For drinks: convert to ml (1 glass = 250ml, 1 cup = 200ml, 1 bottle = 500ml)
- For exercise: estimate calories from type + duration
- If user says "around 9" → use "09:00"
- If user describes multiple activities at same time, group into one slot with multiple diary_entries
- Never ask for clarification unless truly ambiguous (2+ equally likely medications match)
- Only include fields relevant to the entry type (don't add nutrition to drinks, don't add medication_id to food)
- Return ONLY valid JSON, no markdown code blocks`;

    const result = await callOpenRouter({
      model: FAST_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: input_text },
      ],
      temperature: 0.3,
      max_tokens: 2000,
    });

    // Log AI usage (fire-and-forget)
    logAIUsage(supabase, {
      user_id: user.id,
      profile_id,
      function_name: "interpret-routine-item",
      result,
    }).catch(() => {});

    if (!result.success) {
      return new Response(JSON.stringify({
        error: "AI interpretation failed",
        details: result.error,
      }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Parse AI response
    let parsed;
    try {
      // Strip markdown code blocks if present
      let content = result.content.trim();
      if (content.startsWith("```")) {
        content = content.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
      }
      parsed = JSON.parse(content);
    } catch (parseErr) {
      console.error("[interpret-routine-item] JSON parse error:", parseErr);
      console.error("[interpret-routine-item] Raw content:", result.content);
      return new Response(JSON.stringify({
        error: "Failed to parse AI response",
        raw_content: result.content,
      }), {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    return new Response(JSON.stringify({
      ...parsed,
      model_used: result.model,
      tokens_used: result.usage?.total_tokens || 0,
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });

  } catch (err) {
    console.error("[interpret-routine-item] Error:", err);
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
