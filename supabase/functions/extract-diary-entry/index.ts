import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { callOpenRouter } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const MODEL = "anthropic/claude-sonnet-4";

// ============================
// System Prompt
// ============================

const SYSTEM_PROMPT = `You are a lifestyle data extractor for an Indian health app. The user has written a diary entry about their day in plain English, Hindi, or Hinglish. Extract structured data from their entry.

RULES:
1. Extract ONLY what is explicitly mentioned. Do NOT infer or assume.
2. If time is not mentioned, estimate with "~" prefix based on typical Indian meal times (breakfast ~8-9am, lunch ~1-2pm, snack ~4-5pm, dinner ~8-9pm).
3. Recognize Indian foods: dal, roti, chapati, rice, paratha, poha, upma, idli, dosa, biryani, thali, sabzi, dahi, curd, paneer, samosa, chai, lassi, buttermilk, rajma, chole, pulao, khichdi, puri, etc.
4. Recognize Indian activities: morning walk, yoga, pranayama, gym, cricket, badminton, swimming.
5. Tag meals: home_cooked/outside_food/office_canteen/restaurant, heavy/moderate/light, high_carb/balanced/protein_rich/fiber_rich.
6. Recognize supplement/medication mentions: "took my omega-3", "had my vitamins", "forgot my medicine".
7. Recognize mood/energy cues: "felt tired", "was energetic", "sleepy after lunch" (tag as post_meal_crash), "stressed", "angry", "happy", "anxious".
8. Recognize symptoms: "headache", "acidity", "bloating", "gas", "constipation", "loose motions", "body pain", "back pain", "neck pain".
9. Handle Hinglish: "subah 7 baje utha" = wake_time 07:00. "Raat ko 12 baje soya" = sleep_time 00:00. "Chai pi" = chai consumed.
10. Count chai/coffee mentions — this is critical for iron absorption analysis.
11. DO NOT provide any health advice or suggestions. Just extract data.

Respond with valid JSON only. No markdown wrapping.

Return this JSON structure:
{
  "wake_time": "07:30" or null,
  "sleep_time": "23:00" or null,
  "sleep_quality": "good"|"okay"|"poor"|null,
  "meals": [
    {
      "type": "breakfast"|"lunch"|"dinner"|"brunch"|"pre_workout"|"post_workout",
      "time": "~08:00",
      "items": ["upma", "chai"],
      "tags": ["home_cooked", "moderate_carb"],
      "portion": "normal"|"heavy"|"light"|null
    }
  ],
  "snacks": [
    { "time": "~16:00", "items": ["biscuits", "chai"], "tags": ["processed"] }
  ],
  "beverages": {
    "chai": { "count": 0, "times": [] },
    "coffee": { "count": 0, "times": [] },
    "water": { "glasses": null, "adequate_mentioned": false },
    "alcohol": { "type": null, "units": 0 },
    "other": []
  },
  "activity": [
    {
      "type": "walking"|"running"|"gym"|"yoga"|"pranayama"|"cycling"|"swimming"|"sports"|"household"|"other",
      "duration_min": 20,
      "time": "morning"|"afternoon"|"evening",
      "context": "park",
      "intensity": "light"|"moderate"|"vigorous"|null
    }
  ],
  "energy_mood": [
    {
      "time": "afternoon",
      "note": "felt sleepy after lunch",
      "tag": "post_meal_crash"|"tired"|"energetic"|"stressed"|"anxious"|"happy"|"irritable"|"low"
    }
  ],
  "stress_notes": [],
  "symptoms": [
    { "symptom": "acidity", "time": "after dinner", "severity": "mild"|"moderate"|"severe" }
  ],
  "medications_taken": [
    { "name": "Omega-3", "time": "morning", "taken": true }
  ],
  "medications_missed": [],
  "skipped": [],
  "fasting": false,
  "special_notes": [],
  "screen_time_before_bed": null,
  "day_tags": []
}

If the entry is very short or unclear, extract whatever you can and set rest to null/empty. Do NOT make up data.`;

// ============================
// Handler
// ============================

Deno.serve(async (req: Request) => {
  try {
    const { diary_entry_id, raw_text } = await req.json();

    if (!diary_entry_id || !raw_text) {
      return new Response(
        JSON.stringify({ error: "diary_entry_id and raw_text are required" }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Mark as processing
    await supabase
      .from("lifestyle_diary")
      .update({ extraction_status: "processing" })
      .eq("id", diary_entry_id);

    // Call AI for extraction
    const result = await callOpenRouter({
      model: MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `Diary entry:\n\n${raw_text}` },
      ],
      temperature: 0.1,
      max_tokens: 2048,
    });

    if (!result.success) {
      await supabase
        .from("lifestyle_diary")
        .update({
          extraction_status: "failed",
          extraction_error: result.error || "AI call failed",
        })
        .eq("id", diary_entry_id);

      return new Response(
        JSON.stringify({ success: false, error: result.error }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }

    // Parse JSON
    const extracted = extractJSON<Record<string, unknown>>(result.content);

    if (!extracted) {
      await supabase
        .from("lifestyle_diary")
        .update({
          extraction_status: "failed",
          extraction_error: "Failed to parse AI response as JSON",
        })
        .eq("id", diary_entry_id);

      return new Response(
        JSON.stringify({ success: false, error: "JSON parse failed" }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }

    // Update entry with extracted data
    await supabase
      .from("lifestyle_diary")
      .update({
        extracted_data: extracted,
        extraction_status: "completed",
        extraction_error: null,
      })
      .eq("id", diary_entry_id);

    // Get user_id and date for this entry
    const { data: entry } = await supabase
      .from("lifestyle_diary")
      .select("user_id, date")
      .eq("id", diary_entry_id)
      .single();

    if (entry) {
      // Update daily summary by merging all entries for this day
      await updateDailySummary(supabase, entry.user_id, entry.date);
    }

    return new Response(
      JSON.stringify({ success: true, extracted_data: extracted }),
      { headers: { "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("extract-diary-entry error:", err);
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
});

// ============================
// Daily Summary Aggregation
// ============================

async function updateDailySummary(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  date: string,
): Promise<void> {
  // Fetch ALL completed entries for this date
  const { data: entries } = await supabase
    .from("lifestyle_diary")
    .select("extracted_data")
    .eq("user_id", userId)
    .eq("date", date)
    .eq("extraction_status", "completed");

  if (!entries?.length) return;

  // Merge all extracted_data into one daily view
  let wakeTime: string | null = null;
  let sleepTime: string | null = null;
  const meals: unknown[] = [];
  const snacks: unknown[] = [];
  let chaiCount = 0;
  let coffeeCount = 0;
  let waterGlasses = 0;
  const activities: unknown[] = [];
  const energyMood: unknown[] = [];
  const stressNotes: string[] = [];
  const symptoms: unknown[] = [];
  const medications: unknown[] = [];
  const skippedSet = new Set<string>();
  const dayTagSet = new Set<string>();

  for (const entry of entries) {
    const d = entry.extracted_data;
    if (!d) continue;

    if (d.wake_time && !wakeTime) wakeTime = d.wake_time;
    if (d.sleep_time) sleepTime = d.sleep_time; // last mention wins
    if (d.meals) meals.push(...d.meals);
    if (d.snacks) snacks.push(...d.snacks);
    if (d.beverages?.chai?.count) chaiCount += d.beverages.chai.count;
    if (d.beverages?.coffee?.count) coffeeCount += d.beverages.coffee.count;
    if (d.beverages?.water?.glasses) waterGlasses += d.beverages.water.glasses;
    if (d.activity) activities.push(...d.activity);
    if (d.energy_mood) energyMood.push(...d.energy_mood);
    if (d.stress_notes) stressNotes.push(...d.stress_notes);
    if (d.symptoms) symptoms.push(...d.symptoms);
    if (d.medications_taken) medications.push(...d.medications_taken);
    if (d.skipped) d.skipped.forEach((s: string) => skippedSet.add(s));
    if (d.day_tags) d.day_tags.forEach((t: string) => dayTagSet.add(t));
  }

  // Generate one-line summary
  const summaryParts: string[] = [];
  if (wakeTime) summaryParts.push(`Woke ${wakeTime}`);
  if (meals.length) summaryParts.push(`${meals.length} meals`);
  if (activities.length) {
    const totalMin = activities.reduce(
      (s: number, a: any) => s + (a.duration_min || 0),
      0,
    );
    if (totalMin > 0) summaryParts.push(`${totalMin}min activity`);
  }
  if (energyMood.some((e: any) => e.tag === "post_meal_crash"))
    summaryParts.push("post-meal crash");
  if (stressNotes.length) summaryParts.push("stress noted");
  if (sleepTime) summaryParts.push(`slept ${sleepTime}`);

  const homeMeals = (meals as any[]).filter((m) =>
    m.tags?.includes("home_cooked")
  ).length;
  const outsideMeals = (meals as any[]).filter(
    (m) =>
      m.tags?.includes("outside_food") || m.tags?.includes("restaurant"),
  ).length;

  const skippedMeals = [...skippedSet].filter((s) =>
    ["breakfast", "lunch", "dinner"].includes(s)
  );

  const totalActivityMin = (activities as any[]).reduce(
    (s, a) => s + (a.duration_min || 0),
    0,
  );

  const stressLevel =
    stressNotes.length > 2
      ? "high"
      : stressNotes.length > 0
        ? "moderate"
        : "low";

  const estimatedSleep = calculateSleepHours(wakeTime, sleepTime);

  await supabase.from("lifestyle_daily_summary").upsert(
    {
      user_id: userId,
      date: date,
      wake_time: wakeTime,
      sleep_time: sleepTime,
      estimated_sleep_hours: estimatedSleep,
      meals: [...meals, ...snacks],
      total_meals: meals.length,
      skipped_meals: skippedMeals,
      beverages: { chai: chaiCount, coffee: coffeeCount, water_glasses: waterGlasses },
      activities: activities,
      total_activity_minutes: totalActivityMin,
      energy_mood_notes: energyMood,
      stress_level: stressLevel,
      symptoms: symptoms,
      medications_noted: medications,
      day_tags: [...dayTagSet],
      day_summary: summaryParts.join(", ") || null,
      home_cooked_meals: homeMeals,
      outside_meals: outsideMeals,
      computed_at: new Date().toISOString(),
    },
    { onConflict: "user_id,date" },
  );
}

function calculateSleepHours(
  wakeTime: string | null,
  sleepTime: string | null,
): number | null {
  if (!wakeTime || !sleepTime) return null;

  const [wH, wM] = wakeTime.split(":").map(Number);
  const [sH, sM] = sleepTime.split(":").map(Number);

  const wakeMinutes = wH * 60 + wM;
  let sleepMinutes = sH * 60 + sM;

  // Sleep time is previous night
  if (sleepMinutes >= wakeMinutes) {
    // Slept after midnight or same day — assume previous day sleep
    return Math.round(((24 * 60 - sleepMinutes + wakeMinutes) / 60) * 10) / 10;
  } else {
    // Slept before midnight, woke after
    return Math.round(((wakeMinutes - sleepMinutes) / 60) * 10) / 10;
  }
}
