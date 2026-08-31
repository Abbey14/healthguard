// Deploy: npx supabase functions deploy extract-diary-entry --no-verify-jwt --project-ref uzyxzlntgsgcwsxpxbru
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
12. DATE INFERENCE: If the user mentions a past date reference (e.g., "yesterday", "day before yesterday", "last Monday", "on Friday", "2 days ago", "kal" in Hindi), return the inferred date as "target_date" in YYYY-MM-DD format. Use the reference_date provided in the user message to calculate. If no past date is mentioned or the entry is about today, set target_date to null.
13. MEDICAL HISTORY DETECTION: If the user mentions any past surgeries, diagnosed conditions, or allergies — even casually — extract them into the "medical_history_mentions" field. Examples:
    - "my appendix was removed in 2015" → surgery: Appendectomy, year: 2015
    - "I'm diabetic" or "sugar patient" → condition: Type 2 Diabetes
    - "thyroid ki problem hai" → condition: Hypothyroidism
    - "allergic to penicillin" → allergy: Penicillin, type: drug
    - "had knee replacement last year" → surgery: Knee Replacement
    - "I have PCOD" → condition: PCOD/PCOS
    - "BP ki dawai le raha hoon" → condition: Hypertension
    Only extract if EXPLICITLY mentioned. Do not infer conditions from symptoms.

Respond with valid JSON only. No markdown wrapping.

Return this JSON structure:
{
  "target_date": "YYYY-MM-DD" or null,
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
  "day_tags": [],
  "medical_history_mentions": {
    "conditions": [
      { "condition_name": "Type 2 Diabetes", "year_diagnosed": null, "status": "active" }
    ],
    "surgeries": [
      { "surgery_name": "Appendectomy", "year": 2015 }
    ],
    "allergies": [
      { "allergen": "Penicillin", "allergy_type": "drug", "severity": null }
    ]
  }
}

If the entry is very short or unclear, extract whatever you can and set rest to null/empty. Do NOT make up data.`;

// ============================
// Handler
// ============================

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  const corsResp = handleCors(req);
  if (corsResp) return corsResp;

  try {
    const { diary_entry_id, raw_text, profile_id } = await req.json();

    if (!diary_entry_id || !raw_text) {
      return errorResponse("diary_entry_id and raw_text are required", 400);
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Mark as processing
    await supabase
      .from("lifestyle_diary")
      .update({ extraction_status: "processing" })
      .eq("id", diary_entry_id);

    // Get the entry's current date and user_id for reference
    const { data: currentEntry } = await supabase
      .from("lifestyle_diary")
      .select("date, user_id")
      .eq("id", diary_entry_id)
      .single();
    const entryDate = currentEntry?.date || new Date().toISOString().split("T")[0];
    const todayStr = new Date().toISOString().split("T")[0];

    // Call AI for extraction (pass reference_date for smart date inference)
    const result = await callOpenRouter({
      model: MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: `Reference date (today): ${todayStr}\nEntry was logged for date: ${entryDate}\n\nDiary entry:\n\n${raw_text}` },
      ],
      temperature: 0.1,
      max_tokens: 2048,
      user_id: currentEntry?.user_id,
    });

    if (!result.success) {
      await supabase
        .from("lifestyle_diary")
        .update({
          extraction_status: "failed",
          extraction_error: result.error || "AI call failed",
        })
        .eq("id", diary_entry_id);

      return jsonResponse({ success: false, error: result.error }, 500);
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

      return jsonResponse({ success: false, error: "JSON parse failed" }, 500);
    }

    // If AI detected a different target_date, update the entry's date
    const inferredDate = (extracted as any).target_date;
    const dateUpdate: Record<string, unknown> = {
      extracted_data: extracted,
      extraction_status: "completed",
      extraction_error: null,
    };
    if (inferredDate && typeof inferredDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(inferredDate)) {
      // Only adjust if inferred date is within past 30 days and not in the future
      const inferredMs = new Date(inferredDate + "T00:00:00Z").getTime();
      const todayMs = new Date(todayStr + "T00:00:00Z").getTime();
      const thirtyDaysAgo = todayMs - 30 * 86400000;
      if (inferredMs <= todayMs && inferredMs >= thirtyDaysAgo && inferredDate !== entryDate) {
        dateUpdate.date = inferredDate;
        console.log(`[extract-diary-entry] Smart date inference: moved entry from ${entryDate} to ${inferredDate}`);
      }
    }

    // Update entry with extracted data (and possibly adjusted date)
    await supabase
      .from("lifestyle_diary")
      .update(dateUpdate)
      .eq("id", diary_entry_id);

    // Get user_id and date for this entry (re-read in case date was updated)
    const { data: entry } = await supabase
      .from("lifestyle_diary")
      .select("user_id, date")
      .eq("id", diary_entry_id)
      .single();

    if (entry) {
      // Profile fallback: get default profile if not provided
      let effectiveProfileId = profile_id;
      if (!effectiveProfileId && entry.user_id) {
        const { data: defaultProfile } = await supabase
          .from('health_profiles')
          .select('id')
          .eq('auth_user_id', entry.user_id)
          .eq('is_default', true)
          .maybeSingle();
        effectiveProfileId = defaultProfile?.id || '';
      }
      // Update daily summary by merging all entries for this day
      await updateDailySummary(supabase, entry.user_id, entry.date, effectiveProfileId);

      // Route medical history mentions to profile tables (non-blocking)
      if (extracted.medical_history_mentions) {
        routeMedicalHistoryToProfile(
          supabase,
          entry.user_id,
          effectiveProfileId,
          extracted.medical_history_mentions as any,
        ).catch((err) =>
          console.error("[extract-diary-entry] medical history routing error:", err)
        );
      }

      // Auto-log medication adherence from diary mentions (non-blocking)
      const medsTaken = (extracted.medications_taken as any[]) || [];
      const medsMissed = (extracted.medications_missed as string[]) || [];
      if (medsTaken.length > 0 || medsMissed.length > 0) {
        autoLogMedicationAdherence(
          supabase,
          entry.user_id,
          effectiveProfileId,
          entry.date,
          medsTaken,
          medsMissed,
        ).catch((err) =>
          console.error("[extract-diary-entry] medication adherence auto-log error:", err)
        );
      }

      // Distribute extracted data to new diary category tables (non-blocking)
      distributeToCategoryTables(
        supabase,
        effectiveProfileId,
        entry.date,
        extracted as any,
        diary_entry_id,
        entry.user_id,
      ).catch((err) =>
        console.error("[extract-diary-entry] category distribution error:", err)
      );
    }

    return jsonResponse({ success: true, extracted_data: extracted });
  } catch (err) {
    console.error("extract-diary-entry error:", err);
    return errorResponse(String(err), 500);
  }
});

// ============================
// Daily Summary Aggregation
// ============================

async function updateDailySummary(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  date: string,
  profileId: string,
): Promise<void> {
  // Fetch ALL completed entries for this date
  const { data: entries } = await supabase
    .from("lifestyle_diary")
    .select("extracted_data")
    .eq("user_id", userId)
    .eq("date", date)
    .eq("profile_id", profileId)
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
      profile_id: profileId,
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

// ============================
// Medical History → Profile Routing
// ============================

interface MedicalHistoryMentions {
  conditions?: Array<{ condition_name: string; year_diagnosed?: number | null; status?: string }>;
  surgeries?: Array<{ surgery_name: string; year?: number | null }>;
  allergies?: Array<{ allergen: string; allergy_type?: string | null; severity?: string | null }>;
}

async function routeMedicalHistoryToProfile(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  profileId: string,
  mentions: MedicalHistoryMentions,
): Promise<void> {
  if (!profileId) return;

  let addedCount = 0;

  // Route conditions
  if (mentions.conditions?.length) {
    for (const c of mentions.conditions) {
      if (!c.condition_name?.trim()) continue;
      try {
        // Use upsert with dedup index — will skip if already exists
        const { error } = await supabase.from("medical_conditions").upsert(
          {
            user_id: userId,
            profile_id: profileId,
            condition_name: c.condition_name.trim(),
            year_diagnosed: c.year_diagnosed || null,
            status: c.status || "active",
            source: "diary_extraction",
          },
          { onConflict: "profile_id,condition_name", ignoreDuplicates: true },
        );
        if (!error) addedCount++;
      } catch {
        // Skip duplicates silently
      }
    }
  }

  // Route surgeries
  if (mentions.surgeries?.length) {
    for (const s of mentions.surgeries) {
      if (!s.surgery_name?.trim()) continue;
      try {
        const { error } = await supabase.from("surgical_history").upsert(
          {
            user_id: userId,
            profile_id: profileId,
            surgery_name: s.surgery_name.trim(),
            year: s.year || null,
            had_complications: false,
            source: "diary_extraction",
          },
          { onConflict: "profile_id,surgery_name", ignoreDuplicates: true },
        );
        if (!error) addedCount++;
      } catch {
        // Skip duplicates silently
      }
    }
  }

  // Route allergies
  if (mentions.allergies?.length) {
    for (const a of mentions.allergies) {
      if (!a.allergen?.trim()) continue;
      try {
        const { error } = await supabase.from("allergies").upsert(
          {
            user_id: userId,
            profile_id: profileId,
            allergen: a.allergen.trim(),
            allergy_type: a.allergy_type || null,
            severity: a.severity || null,
            source: "diary_extraction",
          },
          { onConflict: "profile_id,allergen", ignoreDuplicates: true },
        );
        if (!error) addedCount++;
      } catch {
        // Skip duplicates silently
      }
    }
  }

  if (addedCount > 0) {
    console.log(`[extract-diary-entry] Routed ${addedCount} medical history items to profile ${profileId}`);
  }
}

// ============================
// Medication Adherence Auto-Logging from Diary
// ============================

// Common aliases for fuzzy matching medications and supplements
const MEDICINE_ALIASES: Record<string, string[]> = {
  "omega 3": ["fish oil", "epa", "dha", "omega-3", "omega3", "omega 3"],
  "vitamin d": ["vitamin d3", "cholecalciferol", "vit d", "vitamin-d"],
  "vitamin c": ["ascorbic acid", "vit c", "vitamin-c"],
  "vitamin b12": ["methylcobalamin", "cyanocobalamin", "vit b12", "b12"],
  "magnesium": ["mag glycinate", "magnesium glycinate", "mag citrate"],
  "multivitamin": ["multivit", "multi vitamin", "daily vitamin"],
  "iron": ["ferrous", "iron supplement", "ferrous sulfate"],
  "calcium": ["calcium carbonate", "calcium citrate", "cal-d"],
  "zinc": ["zinc picolinate", "zinc gluconate"],
  "probiotics": ["probiotic", "lactobacillus", "gut health"],
  "ashwagandha": ["ashwa", "withania"],
  "melatonin": ["melatonin gummy", "sleep aid"],
  "biotin": ["biotin supplement", "hair vitamin"],
  "folic acid": ["folate", "folic"],
  "bp medicine": ["amlodipine", "telmisartan", "losartan", "blood pressure", "atenolol", "metoprolol", "ramipril"],
  "thyroid medicine": ["levothyroxine", "thyronorm", "eltroxin", "thyroxine"],
  "sugar medicine": ["metformin", "glimepiride", "diabetes", "glycomet", "januvia", "gliclazide"],
  "cholesterol medicine": ["atorvastatin", "rosuvastatin", "statin"],
  "acidity medicine": ["pantoprazole", "omeprazole", "ranitidine", "antacid", "pan-d"],
  "pain medicine": ["paracetamol", "ibuprofen", "diclofenac", "aspirin", "crocin", "dolo"],
  "antibiotic": ["amoxicillin", "azithromycin", "ciprofloxacin", "cefixime"],
  "allergy medicine": ["cetirizine", "levocetirizine", "fexofenadine", "montair"],
};

function fuzzyMatchMedication(input: string, target: string | null): boolean {
  if (!target) return false;
  const inputLower = input.toLowerCase().trim();
  const targetLower = target.toLowerCase().trim();

  // Direct containment
  if (targetLower.includes(inputLower) || inputLower.includes(targetLower)) return true;

  // Alias-based matching
  for (const [_key, values] of Object.entries(MEDICINE_ALIASES)) {
    const allTerms = [_key, ...values];
    const inputMatches = allTerms.some(t => inputLower.includes(t) || t.includes(inputLower));
    const targetMatches = allTerms.some(t => targetLower.includes(t) || t.includes(targetLower));
    if (inputMatches && targetMatches) return true;
  }

  return false;
}

async function autoLogMedicationAdherence(
  supabase: ReturnType<typeof createClient>,
  userId: string,
  profileId: string,
  date: string,
  medsTaken: Array<{ name: string; time?: string; taken?: boolean }>,
  medsMissed: string[],
): Promise<void> {
  if (!profileId) return;

  // Fetch user's current medications (include generic_name for better matching)
  const { data: currentMeds } = await supabase
    .from("medications_tracker")
    .select("id, medication_name, generic_name, medication_type")
    .eq("user_id", userId)
    .eq("status", "current");

  if (!currentMeds?.length) return;

  let loggedCount = 0;

  // Match taken medications
  for (const med of medsTaken) {
    if (!med.name?.trim()) continue;

    const matched = currentMeds.find((m) =>
      fuzzyMatchMedication(med.name, m.medication_name) ||
      fuzzyMatchMedication(med.name, m.generic_name)
    );

    if (matched) {
      const status = med.taken === false ? "missed" : "taken";
      const slot = inferTimeOfDay(med.time);
      try {
        await supabase.from("medication_adherence").upsert(
          {
            user_id: userId,
            profile_id: profileId,
            medication_id: matched.id,
            date,
            slot,
            status,
            taken_at: status === "taken" ? new Date().toISOString() : null,
            source: "diary",
          },
          { onConflict: "medication_id,date,slot" },
        );
        loggedCount++;
        console.log(`[extract-diary-entry] Matched "${med.name}" → medication "${matched.medication_name}" (${status})`);
      } catch {
        // Skip errors silently
      }
    }
  }

  // Match missed medications
  for (const missedName of medsMissed) {
    if (!missedName?.trim()) continue;

    const matched = currentMeds.find((m) =>
      fuzzyMatchMedication(missedName, m.medication_name) ||
      fuzzyMatchMedication(missedName, m.generic_name)
    );

    if (matched) {
      try {
        await supabase.from("medication_adherence").upsert(
          {
            user_id: userId,
            profile_id: profileId,
            medication_id: matched.id,
            date,
            slot: "default",
            status: "missed",
            taken_at: null,
            source: "diary",
          },
          { onConflict: "medication_id,date,slot" },
        );
        loggedCount++;
        console.log(`[extract-diary-entry] Matched missed "${missedName}" → medication "${matched.medication_name}"`);
      } catch {
        // Skip errors silently
      }
    }
  }

  if (loggedCount > 0) {
    console.log(
      `[extract-diary-entry] Auto-logged ${loggedCount} medication adherence entries from diary`,
    );
  }
}

// ============================
// Distribute to New Diary Category Tables
// ============================

async function distributeToCategoryTables(
  supabase: ReturnType<typeof createClient>,
  profileId: string,
  date: string,
  extracted: Record<string, any>,
  diaryEntryId: string,
  userId: string,
): Promise<void> {
  if (!profileId || !diaryEntryId) return;

  // ---- Dedup: delete any existing entries for THIS specific diary entry (handles retries) ----
  await Promise.all([
    supabase.from("diary_food_entries").delete().eq("source_diary_id", diaryEntryId),
    supabase.from("diary_drink_entries").delete().eq("source_diary_id", diaryEntryId),
    supabase.from("diary_supplement_entries").delete().eq("source_diary_id", diaryEntryId),
    supabase.from("diary_exercise_entries").delete().eq("source_diary_id", diaryEntryId),
    supabase.from("diary_health_log").delete().eq("source_diary_id", diaryEntryId),
  ]);

  const promises: Promise<any>[] = [];

  // Map meal_slot from old format type field
  function inferMealSlot(type: string): string {
    const t = type?.toLowerCase() || '';
    if (t.includes('breakfast') || t.includes('brunch')) return 'breakfast';
    if (t.includes('lunch')) return 'lunch';
    if (t.includes('dinner')) return 'dinner';
    return 'snack';
  }

  // Collect all food item names for cross-referencing (to avoid food items being classified as supplements)
  const allFoodItems = new Set<string>();
  for (const meal of (extracted.meals || [])) {
    for (const item of (meal.items || [])) {
      allFoodItems.add((item || "").toLowerCase());
    }
  }
  for (const snack of (extracted.snacks || [])) {
    for (const item of (snack.items || [])) {
      allFoodItems.add((item || "").toLowerCase());
    }
  }

  // Food from meals
  if (extracted.meals?.length) {
    for (const meal of extracted.meals) {
      const items = meal.items || [];
      const slot = inferMealSlot(meal.type);
      for (const item of items) {
        promises.push(
          supabase.from("diary_food_entries").insert({
            profile_id: profileId,
            entry_date: date,
            meal_slot: slot,
            food_name: item,
            source: "quick_log",
            source_diary_id: diaryEntryId,
          }).then(() => {})
        );
      }
    }
  }

  // Food from snacks
  if (extracted.snacks?.length) {
    for (const snack of extracted.snacks) {
      const items = snack.items || [];
      for (const item of items) {
        promises.push(
          supabase.from("diary_food_entries").insert({
            profile_id: profileId,
            entry_date: date,
            meal_slot: "snack",
            food_name: item,
            source: "quick_log",
            source_diary_id: diaryEntryId,
          }).then(() => {})
        );
      }
    }
  }

  // Drinks — chai
  if (extracted.beverages?.chai?.count > 0) {
    promises.push(
      supabase.from("diary_drink_entries").insert({
        profile_id: profileId,
        entry_date: date,
        drink_type: "tea",
        drink_name: "Chai",
        quantity_count: extracted.beverages.chai.count,
        quantity_unit: "cup",
        source: "quick_log",
        source_diary_id: diaryEntryId,
      }).then(() => {})
    );
  }

  // Drinks — coffee
  if (extracted.beverages?.coffee?.count > 0) {
    promises.push(
      supabase.from("diary_drink_entries").insert({
        profile_id: profileId,
        entry_date: date,
        drink_type: "coffee",
        drink_name: "Coffee",
        quantity_count: extracted.beverages.coffee.count,
        quantity_unit: "cup",
        source: "quick_log",
        source_diary_id: diaryEntryId,
      }).then(() => {})
    );
  }

  // Drinks — water
  if (extracted.beverages?.water?.glasses > 0) {
    promises.push(
      supabase.from("diary_drink_entries").insert({
        profile_id: profileId,
        entry_date: date,
        drink_type: "water",
        drink_name: "Water",
        quantity_count: extracted.beverages.water.glasses,
        quantity_unit: "glass",
        quantity_ml: extracted.beverages.water.glasses * 250,
        source: "quick_log",
        source_diary_id: diaryEntryId,
      }).then(() => {})
    );
  }

  // Drinks — other beverages (skip items already in food list)
  if (extracted.beverages?.other?.length) {
    for (const bev of extracted.beverages.other) {
      if (typeof bev === "string" && bev.trim()) {
        // Skip if this beverage is already listed as a food item (e.g., "protein shake")
        if (allFoodItems.has(bev.toLowerCase())) continue;
        promises.push(
          supabase.from("diary_drink_entries").insert({
            profile_id: profileId,
            entry_date: date,
            drink_type: "other",
            drink_name: bev,
            quantity_count: 1,
            source: "quick_log",
            source_diary_id: diaryEntryId,
          }).then(() => {})
        );
      }
    }
  }

  // Supplements (from medications_taken that are supplements, NOT food items)
  const supplementKeywords = ["omega", "vitamin", "fish oil", "probiotic", "ashwagandha", "magnesium", "zinc", "calcium", "iron", "creatine", "bcaa", "whey", "collagen", "biotin", "melatonin", "multivitamin", "coq10", "turmeric", "curcumin", "spirulina"];
  // Words that indicate a food item rather than a supplement (e.g., "protein shake" is food, not supplement)
  const foodContextWords = ["shake", "bar", "bowl", "smoothie", "drink", "juice", "milk", "latte", "coffee"];
  if (extracted.medications_taken?.length) {
    for (const med of extracted.medications_taken) {
      const nameLower = (med.name || "").toLowerCase();
      const isSupplement = supplementKeywords.some(k => nameLower.includes(k));
      const isFoodItem = foodContextWords.some(w => nameLower.includes(w)) || allFoodItems.has(nameLower);
      if (isSupplement && !isFoodItem) {
        promises.push(
          supabase.from("diary_supplement_entries").upsert({
            profile_id: profileId,
            entry_date: date,
            supplement_name: med.name,
            time_of_day: inferTimeOfDay(med.time),
            taken: med.taken !== false,
            source: "quick_log",
            source_diary_id: diaryEntryId,
          }, { onConflict: "profile_id,entry_date,supplement_name,time_of_day" }).then(() => {})
        );
      }
    }
  }

  // Exercise
  if (extracted.activity?.length) {
    for (const act of extracted.activity) {
      const intensityMap: Record<string, string> = { light: "light", moderate: "moderate", vigorous: "intense" };
      promises.push(
        supabase.from("diary_exercise_entries").insert({
          profile_id: profileId,
          entry_date: date,
          exercise_type: act.type || "other",
          exercise_name: act.context || null,
          duration_minutes: act.duration_min || null,
          intensity: intensityMap[act.intensity || ""] || "moderate",
          source: "quick_log",
          source_diary_id: diaryEntryId,
        }).then(() => {})
      );
    }
  }

  // Health symptoms
  if (extracted.symptoms?.length) {
    for (const sym of extracted.symptoms) {
      promises.push(
        supabase.from("diary_health_log").insert({
          profile_id: profileId,
          entry_date: date,
          symptom: sym.symptom,
          severity: sym.severity || "mild",
          started_at: sym.time || null,
          source: "quick_log",
          source_diary_id: diaryEntryId,
        }).then(() => {})
      );
    }
  }

  await Promise.allSettled(promises);
  if (promises.length > 0) {
    console.log(`[extract-diary-entry] Distributed ${promises.length} items to category tables for profile ${profileId}, date ${date}`);
  }

  // ---- Cross-reference: supplements → medication_adherence ----
  // If supplements were logged, also check if they match any current medications
  // and auto-log adherence (e.g., "omega 3" supplement matches "omega 3" in medications_tracker)
  if (userId && extracted.medications_taken?.length) {
    const supplementMeds = (extracted.medications_taken as any[]).filter((med: any) => {
      const nameLower = (med.name || "").toLowerCase();
      return supplementKeywords.some(k => nameLower.includes(k)) &&
        !foodContextWords.some(w => nameLower.includes(w)) &&
        !allFoodItems.has(nameLower);
    });

    if (supplementMeds.length > 0) {
      try {
        // Fetch current medications for cross-reference
        const { data: currentMeds } = await supabase
          .from("medications_tracker")
          .select("id, medication_name, generic_name, medication_type")
          .eq("user_id", userId)
          .eq("status", "current");

        if (currentMeds?.length) {
          for (const med of supplementMeds) {
            const matched = currentMeds.find((m) =>
              fuzzyMatchMedication(med.name, m.medication_name) ||
              fuzzyMatchMedication(med.name, m.generic_name)
            );
            if (matched) {
              const slot = inferTimeOfDay(med.time);
              const status = med.taken === false ? "missed" : "taken";
              await supabase.from("medication_adherence").upsert(
                {
                  user_id: userId,
                  profile_id: profileId,
                  medication_id: matched.id,
                  date,
                  slot,
                  status,
                  taken_at: status === "taken" ? new Date().toISOString() : null,
                  source: "diary",
                },
                { onConflict: "medication_id,date,slot" },
              );
              console.log(`[extract-diary-entry] Cross-ref: supplement "${med.name}" → medication "${matched.medication_name}" (${status})`);
            }
          }
        }
      } catch (err) {
        console.error("[extract-diary-entry] Cross-reference supplement→medication error:", err);
      }
    }
  }
}

function inferTimeOfDay(time: string | undefined): string {
  if (!time) return "morning";
  const t = time.toLowerCase();
  if (t.includes("morning") || t.includes("am") || t.match(/^0?[6-9]:|^1[01]:/)) return "morning";
  if (t.includes("afternoon") || t.match(/^1[2-5]:/)) return "afternoon";
  if (t.includes("evening") || t.match(/^1[6-9]:|^20:/)) return "evening";
  if (t.includes("night") || t.match(/^2[1-3]:|^0[0-5]:/)) return "night";
  return "morning";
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
