import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { callOpenRouter, getModelJsonInstruction } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MODEL = "google/gemini-3.7-flash";

// ========== CORS ==========
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-region",
};

function corsJson(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function corsError(message: string, status = 400): Response {
  return corsJson({ error: message }, status);
}

// ========== System Prompt ==========

const SYSTEM_PROMPT = `You are converting a health treatment plan into a daily action checklist for an Indian user.

Extract EVERY actionable daily item and assign a time slot.

TIME SLOTS:
- morning (6-10 AM): Wake-up routines, morning supplements, morning exercise, breakfast-related
- midday (10 AM-3 PM): Lunch-related, midday supplements, post-lunch activity
- evening (3-8 PM): Evening supplements, evening exercise, dinner-related
- night (8 PM+): Night supplements, sleep routine, bedtime
- anytime: Daily targets (steps, water, general avoidance)

CATEGORIES: supplement, medication, lifestyle, diet, exercise, sleep
- Use 'supplement' for supplements and nutraceuticals (e.g., Berberine, Omega-3, Vitamin D, Ashwagandha)
- Use 'medication' for prescription drugs (e.g., Metformin, statins, thyroid medication, antihypertensives)

RULES:
1. Each supplement/medication gets its OWN item with specific dosage
2. If taken multiple times daily (e.g., Berberine 2x/day), create SEPARATE items for each dose
3. Include lifestyle items: post-meal walks, meal timing, chai restrictions
4. Make titles SHORT and actionable (max 50 chars)
5. Description includes WHY briefly + practical tips
6. Choose appropriate emoji icons: 💊 supplement/medication, 🌿 lifestyle, 🥗 diet, 🏃 exercise, 🚶 walking, 😴 sleep, 💧 water
7. For each item, provide a suggested_time based on a typical Indian daily schedule:
   - Morning supplements/medication: 07:00 (before breakfast around 7:30 AM)
   - Post-breakfast: 08:00
   - Midday supplements: 12:30 (before lunch around 1:00 PM)
   - Post-lunch walk: 13:30
   - Evening exercise: 17:00 or 18:00
   - Evening supplements: 18:30 (30 min before dinner around 7:00 PM)
   - With dinner: 19:00
   - Night supplements/medication: 21:30 (before bed)
   - Adjust based on category/time_slot logically

${getModelJsonInstruction(MODEL)}

Return ONLY valid JSON array:
[{
  "title": "string (max 50 chars, actionable)",
  "description": "string (brief why + tips)",
  "category": "supplement|medication|lifestyle|diet|exercise|sleep",
  "time_slot": "morning|midday|evening|night|anytime",
  "suggested_time": "HH:MM format (e.g., 07:00, 13:30, 21:30)",
  "icon": "emoji",
  "source_finding": "which health finding this addresses",
  "source_item_type": "supplement|lifestyle|medication",
  "sort_order": "number (1-based, ordered by time within each slot)"
}]`;

// ========== Handler ==========

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  try {
    const { treatment_plan_id, profile_id } = await req.json();

    if (!treatment_plan_id) {
      return corsError("treatment_plan_id is required");
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // 1. Fetch the treatment plan
    const { data: plan, error: planError } = await supabase
      .from("treatment_plans")
      .select("id, user_id, final_plan, finalized_plan, status")
      .eq("id", treatment_plan_id)
      .single();

    if (planError || !plan) {
      return corsError("Treatment plan not found", 404);
    }

    // Use finalized_plan if exists, otherwise final_plan
    const planData = plan.finalized_plan ?? plan.final_plan;
    if (!planData) {
      return corsError("Treatment plan has no final/finalized plan data", 400);
    }

    const userId = plan.user_id;

    // Profile fallback: get default profile if not provided
    let effectiveProfileId = profile_id;
    if (!effectiveProfileId && userId) {
      const { data: defaultProfile } = await supabase
        .from('health_profiles')
        .select('id')
        .eq('auth_user_id', userId)
        .eq('is_default', true)
        .maybeSingle();
      effectiveProfileId = defaultProfile?.id || '';
    }

    console.log(`[generate-checklist] Generating checklist for plan ${treatment_plan_id}, user ${userId}, profile ${effectiveProfileId}`);

    // 2. Call AI to extract checklist items
    const result = await callOpenRouter({
      model: MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: JSON.stringify(planData) },
      ],
      temperature: 0.2,
      max_tokens: 3000,
      user_id: userId,
    });

    if (!result.success) {
      console.error(`[generate-checklist] AI call failed:`, result.error);
      return corsError(`AI extraction failed: ${result.error}`, 500);
    }

    const items = extractJSON<any[]>(result.content);
    if (!items || !Array.isArray(items) || items.length === 0) {
      console.error(`[generate-checklist] Failed to parse AI response`);
      return corsError("Failed to extract checklist items from plan", 500);
    }

    console.log(`[generate-checklist] AI extracted ${items.length} checklist items`);

    // 3. Delete existing checklist_items for this plan (for regeneration)
    await supabase
      .from("checklist_items")
      .delete()
      .eq("user_id", userId)
      .eq("profile_id", effectiveProfileId)
      .eq("treatment_plan_id", treatment_plan_id);

    // 4. Insert new checklist_items
    const validCategories = ["supplement", "medication", "lifestyle", "diet", "exercise", "sleep", "custom"];
    const validTimeSlots = ["morning", "midday", "evening", "night", "anytime"];

    const rows = items.map((item: any, idx: number) => ({
      user_id: userId,
      profile_id: effectiveProfileId,
      treatment_plan_id: treatment_plan_id,
      title: (item.title ?? "Untitled").substring(0, 100),
      description: item.description ?? null,
      category: validCategories.includes(item.category) ? item.category : "custom",
      time_slot: validTimeSlots.includes(item.time_slot) ? item.time_slot : "anytime",
      suggested_time: item.suggested_time ?? null,
      source: "treatment_plan",
      source_finding: item.source_finding ?? null,
      source_item_type: item.source_item_type ?? null,
      icon: item.icon ?? null,
      sort_order: item.sort_order ?? (idx + 1),
      is_active: true,
    }));

    const { data: inserted, error: insertError } = await supabase
      .from("checklist_items")
      .insert(rows)
      .select();

    if (insertError) {
      console.error(`[generate-checklist] Insert error:`, insertError);
      return corsError(`Failed to save checklist items: ${insertError.message}`, 500);
    }

    console.log(`[generate-checklist] Saved ${inserted?.length ?? 0} items`);

    return corsJson({
      success: true,
      items_count: inserted?.length ?? 0,
      items: inserted,
    });
  } catch (err) {
    console.error("[generate-checklist] Unexpected error:", err);
    return corsError(`Server error: ${err instanceof Error ? err.message : String(err)}`, 500);
  }
});
