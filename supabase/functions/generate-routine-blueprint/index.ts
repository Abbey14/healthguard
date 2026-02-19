// ============================
// Generate Routine Blueprint — Edge Function
// Analyzes 30 days of diary data to suggest a daily routine
// ============================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { callOpenRouter, estimateCost, getModelJsonInstruction } from "../_shared/openrouter.ts";
import { TEXT_MODEL } from "../_shared/model-config.ts";
import { getApiKey } from "../_shared/get-api-key.ts";
import { extractJSON } from "../_shared/json-parser.ts";

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  try {
    const { profile_id, user_id } = await req.json();
    if (!profile_id || !user_id) {
      return errorResponse("profile_id and user_id are required", 400);
    }

    // Get API key
    const apiKey = await getApiKey("openrouter", user_id);
    if (!apiKey) {
      return errorResponse("No OpenRouter API key configured", 500);
    }

    // Create admin Supabase client
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Calculate date range (last 30 days)
    const endDate = new Date().toISOString().split("T")[0];
    const startDate = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0];

    // Helper for safe fetching
    async function safeFetch<T>(promise: Promise<{ data: T; error: any }>): Promise<T> {
      try {
        const { data, error } = await promise;
        if (error) console.warn("Fetch warning:", error.message);
        return data ?? ([] as unknown as T);
      } catch (e) {
        console.warn("Fetch error:", e);
        return [] as unknown as T;
      }
    }

    // Parallel data fetching
    const [
      foodEntries,
      drinkEntries,
      supplementEntries,
      exerciseEntries,
      healthLog,
      medications,
      samsungSleep,
      samsungActivity,
      customMeals,
      profile,
    ] = await Promise.all([
      // Food entries (30 days)
      safeFetch(
        supabaseAdmin
          .from("diary_food_entries")
          .select("meal_slot, food_name, calories, protein_g, logged_at, created_at")
          .eq("profile_id", profile_id)
          .gte("entry_date", startDate)
          .lte("entry_date", endDate)
          .order("created_at", { ascending: false })
          .limit(200),
      ),
      // Drink entries (30 days)
      safeFetch(
        supabaseAdmin
          .from("diary_drink_entries")
          .select("drink_type, quantity_count, entry_date")
          .eq("profile_id", profile_id)
          .gte("entry_date", startDate)
          .lte("entry_date", endDate)
          .limit(200),
      ),
      // Supplement entries (30 days)
      safeFetch(
        supabaseAdmin
          .from("diary_supplement_entries")
          .select("supplement_name, taken, time_of_day, entry_date")
          .eq("profile_id", profile_id)
          .gte("entry_date", startDate)
          .lte("entry_date", endDate)
          .limit(200),
      ),
      // Exercise entries (30 days)
      safeFetch(
        supabaseAdmin
          .from("diary_exercise_entries")
          .select("exercise_type, duration_minutes, intensity, entry_date, created_at")
          .eq("profile_id", profile_id)
          .gte("entry_date", startDate)
          .lte("entry_date", endDate)
          .limit(100),
      ),
      // Health log (30 days)
      safeFetch(
        supabaseAdmin
          .from("diary_health_log")
          .select("symptom, severity, time_of_day, entry_date")
          .eq("profile_id", profile_id)
          .gte("entry_date", startDate)
          .lte("entry_date", endDate)
          .limit(100),
      ),
      // Active medications
      safeFetch(
        supabaseAdmin
          .from("medications_tracker")
          .select("name, dosage, frequency, timing_instructions")
          .eq("profile_id", profile_id)
          .eq("is_active", true)
          .limit(20),
      ),
      // Samsung sleep data
      safeFetch(
        supabaseAdmin
          .from("samsung_sleep")
          .select("start_time, end_time, duration_minutes")
          .eq("profile_id", profile_id)
          .gte("start_time", `${startDate}T00:00:00`)
          .order("start_time", { ascending: false })
          .limit(30),
      ),
      // Samsung daily activity
      safeFetch(
        supabaseAdmin
          .from("samsung_daily_activity")
          .select("step_count, day_date, active_minutes")
          .eq("profile_id", profile_id)
          .gte("day_date", startDate)
          .limit(30),
      ),
      // Custom meals
      safeFetch(
        supabaseAdmin
          .from("diary_custom_meals")
          .select("id, name, total_calories, total_protein_g, meal_type")
          .eq("profile_id", profile_id)
          .eq("is_active", true)
          .limit(20),
      ),
      // Health profile
      safeFetch(
        supabaseAdmin
          .from("health_profiles")
          .select("name, date_of_birth, gender, blood_group, conditions, allergies, cycle_tracking_enabled")
          .eq("id", profile_id)
          .maybeSingle(),
      ),
    ]);

    // Format context for AI
    const context = formatRoutineContext({
      foodEntries: foodEntries as any[],
      drinkEntries: drinkEntries as any[],
      supplementEntries: supplementEntries as any[],
      exerciseEntries: exerciseEntries as any[],
      healthLog: healthLog as any[],
      medications: medications as any[],
      samsungSleep: samsungSleep as any[],
      samsungActivity: samsungActivity as any[],
      customMeals: customMeals as any[],
      profile: profile as any,
    });

    const systemPrompt = `You are a health routine optimizer. Analyze the user's diary and health data from the past 30 days to create their typical daily routine blueprint.

${getModelJsonInstruction(TEXT_MODEL)}

YOUR TASK:
1. Identify the user's typical daily pattern — what they usually do and when
2. Structure it as time slots from wake to sleep
3. Link meals to their custom meals where possible (use custom_meal_id)
4. Note their typical supplement timing
5. Include their exercise pattern
6. Set realistic daily targets based on their actual behavior (not aspirational)
7. Consider Indian dietary context

RESPOND IN THIS EXACT JSON FORMAT:
{
  "suggested_name": "My Daily Routine",
  "routine_type": "daily",
  "time_slots": [
    {
      "time": "07:00",
      "label": "Wake Up & Water",
      "category": "wake",
      "details": { "notes": "With warm water" },
      "is_optional": false,
      "based_on": "You typically wake between 6:45-7:15 based on sleep data"
    },
    {
      "time": "07:15",
      "label": "Morning Supplements",
      "category": "supplement",
      "details": { "supplements": ["Omega 3", "Vitamin D3"] },
      "is_optional": false,
      "based_on": "Your most common morning supplements"
    },
    {
      "time": "08:00",
      "label": "Breakfast",
      "category": "meal",
      "details": { "food_items": ["Protein shake"], "custom_meal_id": "uuid-if-available", "drink": "water" },
      "is_optional": false,
      "based_on": "Your typical breakfast pattern"
    }
  ],
  "targets": {
    "water_glasses": 8,
    "sleep_hours": 7.5,
    "exercise_minutes": 30,
    "calories": 1800,
    "protein_g": 80
  },
  "observations": [
    "observation about the user's detected patterns"
  ]
}

IMPORTANT:
- Use category values: "wake", "meal", "supplement", "exercise", "work", "rest", "sleep", "water", "custom"
- Time format must be "HH:MM" (24-hour)
- Create 8-15 time slots covering the full day
- Base targets on ACTUAL logged averages, not generic recommendations
- Link to custom_meal_id where a matching custom meal exists`;

    // Call AI
    const result = await callOpenRouter({
      model: TEXT_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: context },
      ],
      temperature: 0.3,
      max_tokens: 4096,
      api_key: apiKey,
    });

    if (!result.success) {
      return errorResponse(`AI call failed: ${result.error}`, 500);
    }

    // Parse response
    const parsed = extractJSON<any>(result.content);
    if (!parsed) {
      return errorResponse("Failed to parse AI response", 500);
    }

    // Add IDs to time slots
    if (parsed.time_slots) {
      parsed.time_slots = parsed.time_slots.map((slot: any) => ({
        ...slot,
        id: "slot_" + crypto.randomUUID().slice(0, 8),
      }));
    }

    const costUsd = estimateCost(result.model, result.usage);

    return jsonResponse({
      success: true,
      blueprint: parsed,
      model: result.model,
      tokens: result.usage?.total_tokens ?? 0,
      cost_usd: costUsd,
    });
  } catch (err: unknown) {
    console.error("generate-routine-blueprint error:", err);
    return errorResponse(
      err instanceof Error ? err.message : "Internal server error",
      500,
    );
  }
});

// ============================
// Context Formatter
// ============================

function formatRoutineContext(data: {
  foodEntries: any[];
  drinkEntries: any[];
  supplementEntries: any[];
  exerciseEntries: any[];
  healthLog: any[];
  medications: any[];
  samsungSleep: any[];
  samsungActivity: any[];
  customMeals: any[];
  profile: any;
}): string {
  const sections: string[] = [];

  // Profile
  if (data.profile) {
    const p = data.profile;
    const age = p.date_of_birth
      ? Math.floor((Date.now() - new Date(p.date_of_birth).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
      : null;
    sections.push(`## USER PROFILE
- Name: ${p.name || "Unknown"}
- Age: ${age ?? "Unknown"}
- Gender: ${p.gender || "Unknown"}
- Conditions: ${p.conditions?.join(", ") || "None listed"}
- Allergies: ${p.allergies?.join(", ") || "None listed"}`);
  }

  // Food patterns
  if (data.foodEntries?.length > 0) {
    const mealSlots: Record<string, { count: number; foods: string[] }> = {};
    for (const f of data.foodEntries) {
      const slot = f.meal_slot || "other";
      if (!mealSlots[slot]) mealSlots[slot] = { count: 0, foods: [] };
      mealSlots[slot].count++;
      if (f.food_name && !mealSlots[slot].foods.includes(f.food_name)) {
        mealSlots[slot].foods.push(f.food_name);
      }
    }
    const avgCalories = Math.round(
      data.foodEntries.reduce((s, f) => s + (f.calories || 0), 0) /
      Math.max(1, new Set(data.foodEntries.map((f: any) => f.created_at?.split("T")[0])).size)
    );
    const avgProtein = Math.round(
      data.foodEntries.reduce((s, f) => s + (f.protein_g || 0), 0) /
      Math.max(1, new Set(data.foodEntries.map((f: any) => f.created_at?.split("T")[0])).size)
    );

    let foodSection = `## FOOD PATTERNS (${data.foodEntries.length} entries, 30 days)\n`;
    foodSection += `- Average daily calories: ~${avgCalories}\n`;
    foodSection += `- Average daily protein: ~${avgProtein}g\n`;
    for (const [slot, info] of Object.entries(mealSlots)) {
      foodSection += `- ${slot}: ${info.count} entries — common: ${info.foods.slice(0, 5).join(", ")}\n`;
    }
    sections.push(foodSection);
  }

  // Drinks
  if (data.drinkEntries?.length > 0) {
    const waterCount = data.drinkEntries
      .filter(d => d.drink_type === "water")
      .reduce((s, d) => s + (d.quantity_count || 0), 0);
    const days = new Set(data.drinkEntries.map((d: any) => d.entry_date)).size;
    sections.push(`## DRINK PATTERNS
- Total water logged: ${waterCount} glasses over ${days} days
- Average: ~${Math.round(waterCount / Math.max(1, days))} glasses/day`);
  }

  // Supplements
  if (data.supplementEntries?.length > 0) {
    const suppCounts: Record<string, { total: number; taken: number; times: string[] }> = {};
    for (const s of data.supplementEntries) {
      const name = s.supplement_name || "Unknown";
      if (!suppCounts[name]) suppCounts[name] = { total: 0, taken: 0, times: [] };
      suppCounts[name].total++;
      if (s.taken) suppCounts[name].taken++;
      if (s.time_of_day && !suppCounts[name].times.includes(s.time_of_day)) {
        suppCounts[name].times.push(s.time_of_day);
      }
    }
    let suppSection = `## SUPPLEMENT PATTERNS (${data.supplementEntries.length} entries)\n`;
    for (const [name, info] of Object.entries(suppCounts)) {
      suppSection += `- ${name}: logged ${info.total}x, taken ${info.taken}x, usual time: ${info.times.join("/") || "varies"}\n`;
    }
    sections.push(suppSection);
  }

  // Exercise
  if (data.exerciseEntries?.length > 0) {
    const typeCounts: Record<string, number> = {};
    let totalMin = 0;
    for (const e of data.exerciseEntries) {
      const type = e.exercise_type || "Unknown";
      typeCounts[type] = (typeCounts[type] || 0) + 1;
      totalMin += e.duration_minutes || 0;
    }
    const days = new Set(data.exerciseEntries.map((e: any) => e.entry_date)).size;
    let exSection = `## EXERCISE PATTERNS (${data.exerciseEntries.length} sessions, ${days} active days)\n`;
    exSection += `- Average: ${Math.round(totalMin / Math.max(1, days))} min/active day\n`;
    for (const [type, count] of Object.entries(typeCounts)) {
      exSection += `- ${type}: ${count} sessions\n`;
    }
    sections.push(exSection);
  }

  // Samsung Sleep
  if (data.samsungSleep?.length > 0) {
    const avgDuration = Math.round(
      data.samsungSleep.reduce((s: number, sl: any) => s + (sl.duration_minutes || 0), 0) /
      data.samsungSleep.length
    );
    const wakeTimesArr = data.samsungSleep
      .filter((s: any) => s.end_time)
      .map((s: any) => new Date(s.end_time).getHours() + new Date(s.end_time).getMinutes() / 60);
    const sleepTimesArr = data.samsungSleep
      .filter((s: any) => s.start_time)
      .map((s: any) => new Date(s.start_time).getHours() + new Date(s.start_time).getMinutes() / 60);

    const avgWake = wakeTimesArr.length > 0 ? wakeTimesArr.reduce((a: number, b: number) => a + b, 0) / wakeTimesArr.length : 0;
    const avgSleep = sleepTimesArr.length > 0 ? sleepTimesArr.reduce((a: number, b: number) => a + b, 0) / sleepTimesArr.length : 0;

    sections.push(`## SLEEP PATTERNS (Samsung Health, ${data.samsungSleep.length} nights)
- Average sleep duration: ${Math.round(avgDuration / 6) / 10} hours
- Average wake time: ~${Math.floor(avgWake)}:${String(Math.round((avgWake % 1) * 60)).padStart(2, "0")}
- Average bed time: ~${Math.floor(avgSleep)}:${String(Math.round((avgSleep % 1) * 60)).padStart(2, "0")}`);
  }

  // Samsung Activity
  if (data.samsungActivity?.length > 0) {
    const avgSteps = Math.round(
      data.samsungActivity.reduce((s: number, a: any) => s + (a.step_count || 0), 0) /
      data.samsungActivity.length
    );
    sections.push(`## DAILY ACTIVITY (Samsung Health, ${data.samsungActivity.length} days)
- Average steps: ${avgSteps}/day`);
  }

  // Medications
  if (data.medications?.length > 0) {
    let medSection = `## ACTIVE MEDICATIONS\n`;
    for (const m of data.medications) {
      medSection += `- ${m.name} ${m.dosage || ""} — ${m.frequency || ""} ${m.timing_instructions ? `(${m.timing_instructions})` : ""}\n`;
    }
    sections.push(medSection);
  }

  // Custom meals
  if (data.customMeals?.length > 0) {
    let mealSection = `## SAVED CUSTOM MEALS (link to these in the blueprint)\n`;
    for (const m of data.customMeals) {
      mealSection += `- ID: ${m.id} | "${m.name}" — ${m.total_calories || "?"}cal, ${m.total_protein_g || "?"}g protein (${m.meal_type || "any"})\n`;
    }
    sections.push(mealSection);
  }

  // Symptoms
  if (data.healthLog?.length > 0) {
    const symptomCounts: Record<string, number> = {};
    for (const h of data.healthLog) {
      if (h.symptom) symptomCounts[h.symptom] = (symptomCounts[h.symptom] || 0) + 1;
    }
    let symSection = `## SYMPTOM PATTERNS\n`;
    for (const [symptom, count] of Object.entries(symptomCounts).sort((a, b) => b[1] - a[1]).slice(0, 10)) {
      symSection += `- ${symptom}: ${count} occurrences\n`;
    }
    sections.push(symSection);
  }

  return sections.join("\n\n");
}
