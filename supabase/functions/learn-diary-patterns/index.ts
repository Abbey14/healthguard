import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { callOpenRouter } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MODEL = "google/gemini-3.7-flash";

// ============================
// System Prompt
// ============================

const SYSTEM_PROMPT = `You are a lifestyle pattern analyzer for an Indian health app. Given a user's recent diary entries (last 30 days), identify RECURRING patterns that the user would want as quick-tap buttons for one-tap logging.

RULES:
1. Only suggest patterns that appear 3+ times in the data.
2. Prioritize Indian habits: chai, poha, upma, roti-sabzi, dal-rice, paratha, morning walk, yoga, pranayama, etc.
3. Group by time_of_day: morning (6-11am), afternoon (11am-4pm), evening (4-8pm), night (8pm-6am), anytime.
4. Category must be: meal, snack, beverage, activity, sleep, symptom, medication, mood, custom.
5. For each pattern, provide:
   - A short label (2-5 words, how the user would say it)
   - An emoji that represents it
   - The full diary_text (what would be logged)
   - Pre-computed extracted_data matching the app's extraction schema
   - frequency: how many times it appeared
6. Maximum 20 patterns total.
7. Prioritize variety — don't suggest 5 chai buttons, just one "Chai" button.
8. If user has specific meal combos (e.g., always has poha+chai for breakfast), create a COMBO button.
9. Sort by frequency (most common first).

Respond with valid JSON only. No markdown wrapping.

Return this JSON structure:
{
  "patterns": [
    {
      "label": "Poha + Chai",
      "emoji": "🍳",
      "category": "meal",
      "time_of_day": "morning",
      "diary_text": "Had poha and chai for breakfast",
      "frequency": 12,
      "extracted_data": {
        "wake_time": null,
        "sleep_time": null,
        "sleep_quality": null,
        "meals": [
          {
            "type": "breakfast",
            "time": "~08:30",
            "items": ["poha", "chai"],
            "tags": ["home_cooked", "light"],
            "portion": "normal"
          }
        ],
        "snacks": [],
        "beverages": {
          "chai": { "count": 1, "times": ["~08:30"] },
          "coffee": { "count": 0, "times": [] },
          "water": { "glasses": null, "adequate_mentioned": false },
          "alcohol": { "type": null, "units": 0 },
          "other": []
        },
        "activity": [],
        "energy_mood": [],
        "stress_notes": [],
        "symptoms": [],
        "medications_taken": [],
        "medications_missed": [],
        "skipped": [],
        "fasting": false,
        "special_notes": [],
        "screen_time_before_bed": null,
        "day_tags": []
      }
    }
  ]
}`;

// ============================
// Indian Defaults
// ============================

const INDIAN_DEFAULTS = [
  {
    label: "Morning Chai",
    emoji: "☕",
    category: "beverage",
    time_of_day: "morning",
    diary_text: "Had a cup of chai in the morning",
    frequency: 0,
    extracted_data: {
      wake_time: null, sleep_time: null, sleep_quality: null,
      meals: [], snacks: [],
      beverages: {
        chai: { count: 1, times: ["~07:30"] },
        coffee: { count: 0, times: [] },
        water: { glasses: null, adequate_mentioned: false },
        alcohol: { type: null, units: 0 },
        other: [],
      },
      activity: [], energy_mood: [], stress_notes: [], symptoms: [],
      medications_taken: [], medications_missed: [], skipped: [],
      fasting: false, special_notes: [], screen_time_before_bed: null, day_tags: [],
    },
  },
  {
    label: "Morning Walk",
    emoji: "🚶",
    category: "activity",
    time_of_day: "morning",
    diary_text: "Went for a 30 minute morning walk",
    frequency: 0,
    extracted_data: {
      wake_time: null, sleep_time: null, sleep_quality: null,
      meals: [], snacks: [],
      beverages: {
        chai: { count: 0, times: [] },
        coffee: { count: 0, times: [] },
        water: { glasses: null, adequate_mentioned: false },
        alcohol: { type: null, units: 0 },
        other: [],
      },
      activity: [{ type: "walking", duration_min: 30, time: "morning", context: "park", intensity: "moderate" }],
      energy_mood: [], stress_notes: [], symptoms: [],
      medications_taken: [], medications_missed: [], skipped: [],
      fasting: false, special_notes: [], screen_time_before_bed: null, day_tags: [],
    },
  },
  {
    label: "Dal Rice Lunch",
    emoji: "🍛",
    category: "meal",
    time_of_day: "afternoon",
    diary_text: "Had dal and rice for lunch, home cooked",
    frequency: 0,
    extracted_data: {
      wake_time: null, sleep_time: null, sleep_quality: null,
      meals: [{ type: "lunch", time: "~13:00", items: ["dal", "rice"], tags: ["home_cooked", "balanced"], portion: "normal" }],
      snacks: [],
      beverages: {
        chai: { count: 0, times: [] },
        coffee: { count: 0, times: [] },
        water: { glasses: null, adequate_mentioned: false },
        alcohol: { type: null, units: 0 },
        other: [],
      },
      activity: [], energy_mood: [], stress_notes: [], symptoms: [],
      medications_taken: [], medications_missed: [], skipped: [],
      fasting: false, special_notes: [], screen_time_before_bed: null, day_tags: [],
    },
  },
  {
    label: "Roti Sabzi Dinner",
    emoji: "🫓",
    category: "meal",
    time_of_day: "evening",
    diary_text: "Had roti and sabzi for dinner, home cooked",
    frequency: 0,
    extracted_data: {
      wake_time: null, sleep_time: null, sleep_quality: null,
      meals: [{ type: "dinner", time: "~20:00", items: ["roti", "sabzi"], tags: ["home_cooked", "balanced"], portion: "normal" }],
      snacks: [],
      beverages: {
        chai: { count: 0, times: [] },
        coffee: { count: 0, times: [] },
        water: { glasses: null, adequate_mentioned: false },
        alcohol: { type: null, units: 0 },
        other: [],
      },
      activity: [], energy_mood: [], stress_notes: [], symptoms: [],
      medications_taken: [], medications_missed: [], skipped: [],
      fasting: false, special_notes: [], screen_time_before_bed: null, day_tags: [],
    },
  },
  {
    label: "Evening Chai",
    emoji: "☕",
    category: "beverage",
    time_of_day: "evening",
    diary_text: "Had evening chai",
    frequency: 0,
    extracted_data: {
      wake_time: null, sleep_time: null, sleep_quality: null,
      meals: [], snacks: [],
      beverages: {
        chai: { count: 1, times: ["~17:00"] },
        coffee: { count: 0, times: [] },
        water: { glasses: null, adequate_mentioned: false },
        alcohol: { type: null, units: 0 },
        other: [],
      },
      activity: [], energy_mood: [], stress_notes: [], symptoms: [],
      medications_taken: [], medications_missed: [], skipped: [],
      fasting: false, special_notes: [], screen_time_before_bed: null, day_tags: [],
    },
  },
  {
    label: "Yoga Session",
    emoji: "🧘",
    category: "activity",
    time_of_day: "morning",
    diary_text: "Did yoga for 30 minutes",
    frequency: 0,
    extracted_data: {
      wake_time: null, sleep_time: null, sleep_quality: null,
      meals: [], snacks: [],
      beverages: {
        chai: { count: 0, times: [] },
        coffee: { count: 0, times: [] },
        water: { glasses: null, adequate_mentioned: false },
        alcohol: { type: null, units: 0 },
        other: [],
      },
      activity: [{ type: "yoga", duration_min: 30, time: "morning", context: "home", intensity: "moderate" }],
      energy_mood: [], stress_notes: [], symptoms: [],
      medications_taken: [], medications_missed: [], skipped: [],
      fasting: false, special_notes: [], screen_time_before_bed: null, day_tags: [],
    },
  },
];

// ============================
// Handler
// ============================

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  const corsResp = handleCors(req);
  if (corsResp) return corsResp;

  try {
    const { user_id, profile_id } = await req.json();

    if (!user_id || !profile_id) {
      return errorResponse("user_id and profile_id are required", 400);
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Fetch last 30 days of completed diary entries
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const { data: entries } = await supabase
      .from("lifestyle_diary")
      .select("raw_text, extracted_data, entry_time, date, input_source")
      .eq("user_id", user_id)
      .eq("profile_id", profile_id)
      .eq("extraction_status", "completed")
      .gte("date", thirtyDaysAgo.toISOString().split("T")[0])
      .order("date", { ascending: false });

    let patterns: typeof INDIAN_DEFAULTS;

    if (!entries || entries.length < 5) {
      // Not enough data — use Indian defaults
      patterns = INDIAN_DEFAULTS;
    } else {
      // Build context from diary entries for AI
      const entryTexts = entries
        .map((e) => `[${e.date} ${e.entry_time || ""}] ${e.raw_text}`)
        .join("\n");

      const result = await callOpenRouter({
        model: MODEL,
        messages: [
          { role: "system", content: SYSTEM_PROMPT },
          {
            role: "user",
            content: `Here are the user's diary entries from the last 30 days (${entries.length} entries):\n\n${entryTexts}\n\nAnalyze these entries and generate quick-tap patterns.`,
          },
        ],
        temperature: 0.2,
        max_tokens: 4096,
        user_id,
      });

      if (result.success) {
        const parsed = extractJSON<{ patterns: typeof INDIAN_DEFAULTS }>(
          result.content,
        );
        if (parsed?.patterns?.length) {
          patterns = parsed.patterns;
        } else {
          patterns = INDIAN_DEFAULTS;
        }
      } else {
        console.error("[learn-diary-patterns] AI call failed:", result.error);
        patterns = INDIAN_DEFAULTS;
      }
    }

    // Delete existing AI-learned patterns for this profile
    await supabase
      .from("quick_tap_patterns")
      .delete()
      .eq("user_id", user_id)
      .eq("profile_id", profile_id)
      .eq("source", "ai_learned");

    // Insert new patterns
    const insertRows = patterns.map((p, idx) => ({
      user_id,
      profile_id,
      label: p.label,
      emoji: p.emoji,
      category: p.category,
      time_of_day: p.time_of_day,
      diary_text: p.diary_text,
      extracted_data: p.extracted_data,
      source: "ai_learned",
      frequency: p.frequency || 1,
      sort_order: idx,
      is_active: true,
    }));

    const { error: insertError } = await supabase
      .from("quick_tap_patterns")
      .insert(insertRows);

    if (insertError) {
      console.error(
        "[learn-diary-patterns] Insert error:",
        insertError,
      );
      return errorResponse(insertError.message, 500);
    }

    return jsonResponse({
      success: true,
      count: patterns.length,
      source: entries && entries.length >= 5 ? "ai_learned" : "defaults",
    });
  } catch (err) {
    console.error("learn-diary-patterns error:", err);
    return errorResponse(String(err), 500);
  }
});
