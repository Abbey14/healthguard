// ============================
// Analyze Routine — Edge Function
// Cross-references ALL health data for intelligent micro-optimizations
// ============================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { callOpenRouter, estimateCost, getModelJsonInstruction, logAIUsage } from "../_shared/openrouter.ts";
import { TEXT_MODEL } from "../_shared/model-config.ts";
import { getApiKey } from "../_shared/get-api-key.ts";
import { extractJSON } from "../_shared/json-parser.ts";

Deno.serve(async (req: Request) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  try {
    const { profile_id, user_id, review_type = "weekly" } = await req.json();
    if (!profile_id || !user_id) {
      return errorResponse("profile_id and user_id are required", 400);
    }

    const apiKey = await getApiKey("openrouter", user_id);
    if (!apiKey) {
      return errorResponse("No OpenRouter API key configured", 500);
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Calculate review period
    const periodDays = review_type === "monthly" ? 30 : 7;
    const endDate = new Date().toISOString().split("T")[0];
    const startDate = new Date(Date.now() - periodDays * 24 * 60 * 60 * 1000).toISOString().split("T")[0];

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

    // Parallel data fetching — ALL available data sources
    const [
      blueprint,
      checkins,
      healthScores,
      foodEntries,
      drinkEntries,
      supplementEntries,
      exerciseEntries,
      healthLog,
      medications,
      medAdherence,
      biomarkers,
      samsungSleep,
      samsungStress,
      samsungActivity,
      bodyComp,
      profile,
      customMeals,
      cgmDailySummaries,
    ] = await Promise.all([
      // Active blueprint
      safeFetch(
        supabaseAdmin
          .from("routine_blueprint")
          .select("*")
          .eq("profile_id", profile_id)
          .eq("is_active", true)
          .order("created_at", { ascending: false })
          .limit(1)
          .maybeSingle(),
      ),
      // Check-ins for period
      safeFetch(
        supabaseAdmin
          .from("routine_checkin")
          .select("*")
          .eq("profile_id", profile_id)
          .gte("checkin_date", startDate)
          .lte("checkin_date", endDate)
          .order("checkin_date", { ascending: true }),
      ),
      // Health scores
      safeFetch(
        supabaseAdmin
          .from("health_scores")
          .select("overall_score, pillar_scores, created_at")
          .eq("profile_id", profile_id)
          .order("created_at", { ascending: false })
          .limit(5),
      ),
      // Food entries
      safeFetch(
        supabaseAdmin
          .from("diary_food_entries")
          .select("meal_slot, food_name, calories, protein_g, carbs_g, fat_g, sodium_mg, sugar_g, fiber_g, entry_date, logged_at")
          .eq("profile_id", profile_id)
          .gte("entry_date", startDate)
          .lte("entry_date", endDate)
          .limit(300),
      ),
      // Drink entries
      safeFetch(
        supabaseAdmin
          .from("diary_drink_entries")
          .select("drink_type, quantity_count, entry_date")
          .eq("profile_id", profile_id)
          .gte("entry_date", startDate)
          .lte("entry_date", endDate)
          .limit(200),
      ),
      // Supplement entries
      safeFetch(
        supabaseAdmin
          .from("diary_supplement_entries")
          .select("supplement_name, taken, time_of_day, entry_date")
          .eq("profile_id", profile_id)
          .gte("entry_date", startDate)
          .lte("entry_date", endDate)
          .limit(200),
      ),
      // Exercise entries
      safeFetch(
        supabaseAdmin
          .from("diary_exercise_entries")
          .select("exercise_type, duration_minutes, intensity, entry_date, created_at")
          .eq("profile_id", profile_id)
          .gte("entry_date", startDate)
          .lte("entry_date", endDate)
          .limit(100),
      ),
      // Health log (symptoms)
      safeFetch(
        supabaseAdmin
          .from("diary_health_log")
          .select("symptom, severity, time_of_day, triggers, entry_date")
          .eq("profile_id", profile_id)
          .gte("entry_date", startDate)
          .lte("entry_date", endDate)
          .limit(100),
      ),
      // Active medications
      safeFetch(
        supabaseAdmin
          .from("medications_tracker")
          .select("name, dosage, frequency, timing_instructions, salt_composition")
          .eq("profile_id", profile_id)
          .eq("is_active", true)
          .limit(20),
      ),
      // Medication adherence
      safeFetch(
        supabaseAdmin
          .from("medication_adherence")
          .select("medication_id, status, adherence_date, time_slot")
          .eq("profile_id", profile_id)
          .gte("adherence_date", startDate)
          .lte("adherence_date", endDate)
          .limit(200),
      ),
      // Latest biomarkers
      safeFetch(
        supabaseAdmin
          .from("medical_record_results")
          .select("test_name, value, unit, standard_range, status, category")
          .eq("profile_id", profile_id)
          .order("created_at", { ascending: false })
          .limit(50),
      ),
      // Samsung sleep
      safeFetch(
        supabaseAdmin
          .from("samsung_sleep")
          .select("start_time, end_time, duration_minutes, efficiency")
          .eq("profile_id", profile_id)
          .gte("start_time", `${startDate}T00:00:00`)
          .order("start_time", { ascending: true })
          .limit(30),
      ),
      // Samsung stress
      safeFetch(
        supabaseAdmin
          .from("samsung_stress")
          .select("stress_score, measured_at")
          .eq("profile_id", profile_id)
          .gte("measured_at", `${startDate}T00:00:00`)
          .order("measured_at", { ascending: false })
          .limit(50),
      ),
      // Samsung daily activity
      safeFetch(
        supabaseAdmin
          .from("samsung_daily_activity")
          .select("step_count, active_minutes, calories_burned, day_date")
          .eq("profile_id", profile_id)
          .gte("day_date", startDate)
          .limit(30),
      ),
      // Body composition
      safeFetch(
        supabaseAdmin
          .from("body_composition")
          .select("weight_kg, bmi, body_fat_percent, muscle_mass_kg, measured_at")
          .eq("profile_id", profile_id)
          .order("measured_at", { ascending: false })
          .limit(3),
      ),
      // Health profile
      safeFetch(
        supabaseAdmin
          .from("health_profiles")
          .select("name, date_of_birth, gender, blood_group, conditions, allergies, cycle_tracking_enabled")
          .eq("id", profile_id)
          .maybeSingle(),
      ),
      // Custom meals
      safeFetch(
        supabaseAdmin
          .from("diary_custom_meals")
          .select("id, name, total_calories, total_protein_g")
          .eq("profile_id", profile_id)
          .eq("is_active", true)
          .limit(20),
      ),
      // CGM daily summaries
      safeFetch(
        supabaseAdmin
          .from("cgm_daily_summary")
          .select("summary_date, avg_glucose, min_glucose, max_glucose, time_in_range, time_low, time_high, time_very_high, time_very_low, fasting_glucose, gmi, cv, breakfast_peak, lunch_peak, dinner_peak, overnight_avg, dawn_phenomenon")
          .eq("profile_id", profile_id)
          .gte("summary_date", startDate)
          .lte("summary_date", endDate)
          .order("summary_date", { ascending: false })
          .limit(30),
      ),
    ]);

    // Fetch cycle data if enabled (menstrual cycles + daily symptom logs)
    let cycleData: any[] = [];
    let cycleDailyLog: any[] = [];
    if ((profile as any)?.cycle_tracking_enabled) {
      const [cd, cdl] = await Promise.all([
        safeFetch(
          supabaseAdmin
            .from("menstrual_cycles")
            .select("period_start, period_end, cycle_length, period_length")
            .eq("profile_id", profile_id)
            .order("period_start", { ascending: false })
            .limit(3),
        ),
        safeFetch(
          supabaseAdmin
            .from("cycle_daily_log")
            .select("log_date, flow_intensity, symptoms, mood, energy_level")
            .eq("profile_id", profile_id)
            .gte("log_date", startDate)
            .lte("log_date", endDate)
            .order("log_date", { ascending: false }),
        ),
      ]);
      cycleData = (cd || []) as any[];
      cycleDailyLog = (cdl || []) as any[];
    }

    // Format comprehensive context
    const context = formatReviewContext({
      blueprint: blueprint as any,
      checkins: (checkins || []) as any[],
      healthScores: (healthScores || []) as any[],
      foodEntries: (foodEntries || []) as any[],
      drinkEntries: (drinkEntries || []) as any[],
      supplementEntries: (supplementEntries || []) as any[],
      exerciseEntries: (exerciseEntries || []) as any[],
      healthLog: (healthLog || []) as any[],
      medications: (medications || []) as any[],
      medAdherence: (medAdherence || []) as any[],
      biomarkers: (biomarkers || []) as any[],
      samsungSleep: (samsungSleep || []) as any[],
      samsungStress: (samsungStress || []) as any[],
      samsungActivity: (samsungActivity || []) as any[],
      bodyComp: (bodyComp || []) as any[],
      profile: profile as any,
      cgmDailySummaries: (cgmDailySummaries || []) as any[],
      cycleData,
      cycleDailyLog,
      periodDays,
      startDate,
      endDate,
    });

    const systemPrompt = `You are an expert health routine optimizer and preventive health advisor. You have access to a user's complete health data. Your job is to analyze their daily routine and health metrics to provide SPECIFIC, ACTIONABLE micro-optimizations.

${getModelJsonInstruction(TEXT_MODEL)}

PRINCIPLES:
1. Suggest changes that require MINIMAL effort but have MAXIMUM health impact
2. Every suggestion must be backed by specific data from the user's own records
3. Don't suggest generic health advice — everything must reference their actual numbers
4. Prioritize: medication/supplement timing > nutrition gaps > exercise optimization > sleep hygiene
5. Be aware of medical conditions — if user has BP issues, sodium reduction is higher priority
6. Consider Indian dietary context — suggest Indian food alternatives, not Western ones
7. Look for CORRELATIONS between diary entries and health outcomes
8. Flag potential medication-supplement interactions
9. If user takes thyroid medication, ALWAYS check if timing is correct (empty stomach, 30-60 min before food)
10. For diabetes/pre-diabetes, analyze meal timing and carb distribution

ANALYSIS AREAS:
1. SUPPLEMENT TIMING — check absorption conflicts, fat-soluble vitamins with fat, etc.
2. MEAL TIMING & NUTRITION — gaps, protein distribution, late dinner, sugar/sodium
3. EXERCISE — best time based on stress/energy, variety, rest days
4. SLEEP HYGIENE — actual vs target, consistency, late dinner/caffeine correlation
5. MEDICATION SAFETY — timing conflicts, adherence patterns, interactions
6. SYMPTOM PATTERNS — correlate with routine deviations
7. HEALTH PILLAR IMPACT — map suggestions to health pillars

RESPOND IN THIS EXACT JSON FORMAT:
{
  "summary": "Brief 2-3 sentence overview of the review period",
  "adherence_score": 78,
  "adherence_trend": "improving",
  "optimizations": [
    {
      "id": "opt_1",
      "category": "supplement_timing",
      "priority": "high",
      "effort": "minimal",
      "current": "What the user is currently doing",
      "suggestion": "What they should do instead",
      "reasoning": "Specific data-backed reasoning with actual numbers from their records",
      "expected_impact": "What improvement to expect",
      "health_pillars_affected": ["cardiovascular"],
      "data_sources": ["supplement_log", "biomarkers"]
    }
  ],
  "routine_patterns": {
    "best_adherence_day": "Monday",
    "worst_adherence_day": "Saturday",
    "most_skipped_slot": "Evening supplements",
    "most_consistent_slot": "Morning protein shake",
    "common_deviations": ["Late dinner on weekdays"]
  },
  "health_correlations": [
    {
      "observation": "Specific correlation with data points",
      "data_points": 5,
      "confidence": "moderate",
      "suggestion": "What to do about it"
    }
  ],
  "nutrition_analysis": {
    "avg_daily_calories": 1850,
    "avg_daily_protein": 68,
    "protein_target_met": false,
    "deficiency_risks": [
      {
        "nutrient": "Vitamin D",
        "status": "likely_deficient",
        "evidence": "Specific evidence from their data",
        "suggestion": "Specific actionable suggestion"
      }
    ],
    "excess_risks": []
  },
  "sleep_analysis": {
    "avg_sleep_hours": 6.3,
    "target": 7.5,
    "gap": 1.2,
    "observation": "Specific observation about their sleep",
    "suggestion": "Specific suggestion"
  },
  "medication_supplement_review": {
    "adherence_rate": 92,
    "timing_issues": [],
    "interactions_to_watch": []
  },
  "weekly_goals": [
    { "goal": "Specific goal", "pillar": "cardiovascular", "effort": "minimal" }
  ]
}

IMPORTANT:
- Use the user's ACTUAL data, not assumptions
- Reference specific numbers: "Your fasting glucose is 105mg/dL" not "your blood sugar"
- Keep optimizations to 5-8 max, ranked by priority
- Each suggestion must specify effort level honestly
- If data is insufficient for a conclusion, say so — don't speculate
- Health correlations need at least 3 data points to be mentioned
- Provide empty arrays/objects for sections with insufficient data`;

    // Call AI
    const result = await callOpenRouter({
      model: TEXT_MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: context },
      ],
      temperature: 0.3,
      max_tokens: 6144,
      timeout_ms: 60000,
      api_key: apiKey,
    });

    // Log AI usage (fire-and-forget)
    logAIUsage(supabaseAdmin, { user_id, profile_id, function_name: "analyze-routine", result }).catch(() => {});

    if (!result.success) {
      return errorResponse(`AI call failed: ${result.error}`, 500);
    }

    const analysis = extractJSON<any>(result.content);
    if (!analysis) {
      return errorResponse("Failed to parse AI response", 500);
    }

    // Store review in database
    const today = new Date().toISOString().split("T")[0];
    const { data: review, error: insertError } = await supabaseAdmin
      .from("routine_reviews")
      .upsert(
        {
          profile_id,
          review_date: today,
          period_start: startDate,
          period_end: endDate,
          review_type,
          analysis,
          model_used: result.model,
          tokens_used: result.usage?.total_tokens ?? 0,
        },
        { onConflict: "profile_id,review_date,review_type" },
      )
      .select()
      .single();

    if (insertError) {
      console.error("Failed to store review:", insertError);
    }

    const costUsd = estimateCost(result.model, result.usage);

    return jsonResponse({
      success: true,
      review: review || { analysis },
      model: result.model,
      tokens: result.usage?.total_tokens ?? 0,
      cost_usd: costUsd,
    });
  } catch (err: unknown) {
    console.error("analyze-routine error:", err);
    return errorResponse(
      err instanceof Error ? err.message : "Internal server error",
      500,
    );
  }
});

// ============================
// Comprehensive Context Formatter
// ============================

function formatReviewContext(data: {
  blueprint: any;
  checkins: any[];
  healthScores: any[];
  foodEntries: any[];
  drinkEntries: any[];
  supplementEntries: any[];
  exerciseEntries: any[];
  healthLog: any[];
  medications: any[];
  medAdherence: any[];
  biomarkers: any[];
  samsungSleep: any[];
  samsungStress: any[];
  samsungActivity: any[];
  bodyComp: any[];
  profile: any;
  cgmDailySummaries: any[];
  cycleData?: any[];
  cycleDailyLog?: any[];
  periodDays: number;
  startDate: string;
  endDate: string;
}): string {
  const sections: string[] = [];
  sections.push(`REVIEW PERIOD: ${data.startDate} to ${data.endDate} (${data.periodDays} days)`);

  // Profile
  if (data.profile) {
    const p = data.profile;
    const age = p.date_of_birth
      ? Math.floor((Date.now() - new Date(p.date_of_birth).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
      : null;
    sections.push(`## USER PROFILE
- Age: ${age ?? "Unknown"}, Gender: ${p.gender || "Unknown"}
- Conditions: ${p.conditions?.join(", ") || "None"}
- Allergies: ${p.allergies?.join(", ") || "None"}`);
  }

  // Blueprint
  if (data.blueprint) {
    const bp = data.blueprint;
    let bpSection = `## ACTIVE ROUTINE BLUEPRINT: "${bp.name}"
- Targets: ${bp.water_target_glasses} glasses water, ${bp.sleep_target_hours}h sleep, ${bp.exercise_target_minutes}min exercise`;
    if (bp.calorie_target) bpSection += `, ${bp.calorie_target} cal`;
    if (bp.protein_target_g) bpSection += `, ${bp.protein_target_g}g protein`;
    bpSection += `\n- Scheduled slots:`;
    if (bp.time_slots) {
      for (const slot of bp.time_slots) {
        bpSection += `\n  ${slot.time} ${slot.label} (${slot.category})`;
        if (slot.details?.supplements) bpSection += ` — ${slot.details.supplements.join(", ")}`;
        if (slot.details?.exercise_type) bpSection += ` — ${slot.details.exercise_type} ${slot.details.exercise_duration || ""}min`;
      }
    }
    sections.push(bpSection);
  }

  // Checkin adherence
  if (data.checkins?.length > 0) {
    const avgAdherence = Math.round(
      data.checkins.reduce((s, c) => s + (c.overall_adherence || 0), 0) / data.checkins.length
    );
    const byDay: Record<string, number[]> = {};
    const skippedSlots: Record<string, number> = {};
    for (const c of data.checkins) {
      const dayName = new Date(c.checkin_date + "T12:00:00").toLocaleDateString("en", { weekday: "long" });
      if (!byDay[dayName]) byDay[dayName] = [];
      byDay[dayName].push(c.overall_adherence || 0);

      if (c.slot_status) {
        for (const [slotId, status] of Object.entries(c.slot_status)) {
          if ((status as any).status === "skipped") {
            skippedSlots[slotId] = (skippedSlots[slotId] || 0) + 1;
          }
        }
      }
    }
    let checkinSection = `## ROUTINE ADHERENCE (${data.checkins.length} check-ins)
- Average adherence: ${avgAdherence}%`;
    for (const [day, scores] of Object.entries(byDay)) {
      const avg = Math.round(scores.reduce((a, b) => a + b, 0) / scores.length);
      checkinSection += `\n- ${day}: avg ${avg}%`;
    }
    if (Object.keys(skippedSlots).length > 0) {
      checkinSection += `\n- Most skipped slots: ${Object.entries(skippedSlots)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([id, count]) => `${id} (${count}x)`)
        .join(", ")}`;
    }

    // Deviations
    const allDeviations = data.checkins.flatMap(c => c.deviations || []);
    if (allDeviations.length > 0) {
      checkinSection += `\n- Common deviations: ${allDeviations.slice(0, 5).map((d: any) => d.description).join("; ")}`;
    }

    // Energy/mood patterns
    const moods = data.checkins.filter(c => c.overall_mood).map(c => c.overall_mood);
    if (moods.length > 0) {
      const moodCounts: Record<string, number> = {};
      for (const m of moods) moodCounts[m] = (moodCounts[m] || 0) + 1;
      checkinSection += `\n- Mood distribution: ${Object.entries(moodCounts).map(([m, c]) => `${m}(${c})`).join(", ")}`;
    }

    sections.push(checkinSection);
  }

  // Health scores
  if (data.healthScores?.length > 0) {
    const latest = data.healthScores[0];
    let scoreSection = `## HEALTH SCORES (latest)
- Overall: ${latest.overall_score}/100`;
    if (latest.pillar_scores) {
      for (const [pillar, score] of Object.entries(latest.pillar_scores)) {
        scoreSection += `\n- ${pillar}: ${(score as any).score ?? score}/100`;
      }
    }
    sections.push(scoreSection);
  }

  // Food entries — summarized by day
  if (data.foodEntries?.length > 0) {
    const byDate: Record<string, { cal: number; protein: number; sodium: number; sugar: number; meals: string[] }> = {};
    for (const f of data.foodEntries) {
      const d = f.entry_date;
      if (!byDate[d]) byDate[d] = { cal: 0, protein: 0, sodium: 0, sugar: 0, meals: [] };
      byDate[d].cal += f.calories || 0;
      byDate[d].protein += f.protein_g || 0;
      byDate[d].sodium += f.sodium_mg || 0;
      byDate[d].sugar += f.sugar_g || 0;
      if (f.food_name) byDate[d].meals.push(`${f.meal_slot}: ${f.food_name}`);
    }
    const days = Object.keys(byDate).length;
    const avgCal = Math.round(Object.values(byDate).reduce((s, d) => s + d.cal, 0) / Math.max(1, days));
    const avgProtein = Math.round(Object.values(byDate).reduce((s, d) => s + d.protein, 0) / Math.max(1, days));
    const avgSodium = Math.round(Object.values(byDate).reduce((s, d) => s + d.sodium, 0) / Math.max(1, days));

    sections.push(`## NUTRITION SUMMARY (${days} days logged)
- Avg daily calories: ${avgCal}
- Avg daily protein: ${avgProtein}g
- Avg daily sodium: ${avgSodium}mg
- Total entries: ${data.foodEntries.length}`);
  }

  // Supplements — compliance
  if (data.supplementEntries?.length > 0) {
    const suppStats: Record<string, { taken: number; total: number; times: string[] }> = {};
    for (const s of data.supplementEntries) {
      const name = s.supplement_name || "?";
      if (!suppStats[name]) suppStats[name] = { taken: 0, total: 0, times: [] };
      suppStats[name].total++;
      if (s.taken) suppStats[name].taken++;
      if (s.time_of_day && !suppStats[name].times.includes(s.time_of_day)) {
        suppStats[name].times.push(s.time_of_day);
      }
    }
    let suppSection = `## SUPPLEMENT LOG\n`;
    for (const [name, stat] of Object.entries(suppStats)) {
      const rate = Math.round((stat.taken / Math.max(1, stat.total)) * 100);
      suppSection += `- ${name}: ${rate}% taken (${stat.taken}/${stat.total}), timing: ${stat.times.join("/") || "varies"}\n`;
    }
    sections.push(suppSection);
  }

  // Medications
  if (data.medications?.length > 0) {
    let medSection = `## MEDICATIONS\n`;
    for (const m of data.medications) {
      medSection += `- ${m.name} ${m.dosage || ""} — ${m.timing_instructions || m.frequency || ""}`;
      if (m.salt_composition) medSection += ` [${m.salt_composition}]`;
      medSection += `\n`;
    }
    // Adherence
    if (data.medAdherence?.length > 0) {
      const taken = data.medAdherence.filter(m => m.status === "taken").length;
      const total = data.medAdherence.length;
      medSection += `- Adherence: ${Math.round((taken / total) * 100)}% (${taken}/${total} doses)\n`;
    }
    sections.push(medSection);
  }

  // Biomarkers
  if (data.biomarkers?.length > 0) {
    let bioSection = `## RECENT BIOMARKERS\n`;
    for (const b of data.biomarkers.slice(0, 20)) {
      bioSection += `- ${b.test_name}: ${b.value} ${b.unit || ""} (range: ${b.standard_range || "?"}, status: ${b.status || "normal"})\n`;
    }
    sections.push(bioSection);
  }

  // Samsung Sleep
  if (data.samsungSleep?.length > 0) {
    const avgMin = Math.round(
      data.samsungSleep.reduce((s: number, sl: any) => s + (sl.duration_minutes || 0), 0) / data.samsungSleep.length
    );
    const avgEff = data.samsungSleep.filter(s => s.efficiency).length > 0
      ? Math.round(data.samsungSleep.reduce((s: number, sl: any) => s + (sl.efficiency || 0), 0) / data.samsungSleep.filter(s => s.efficiency).length)
      : null;
    sections.push(`## SLEEP DATA (Samsung, ${data.samsungSleep.length} nights)
- Average: ${(avgMin / 60).toFixed(1)} hours/night
- Efficiency: ${avgEff ? avgEff + "%" : "No data"}`);
  }

  // Samsung Stress
  if (data.samsungStress?.length > 0) {
    const avgStress = Math.round(
      data.samsungStress.reduce((s: number, st: any) => s + (st.stress_score || 0), 0) / data.samsungStress.length
    );
    sections.push(`## STRESS DATA (Samsung, ${data.samsungStress.length} readings)
- Average stress score: ${avgStress}`);
  }

  // Activity
  if (data.samsungActivity?.length > 0) {
    const avgSteps = Math.round(
      data.samsungActivity.reduce((s: number, a: any) => s + (a.step_count || 0), 0) / data.samsungActivity.length
    );
    sections.push(`## DAILY ACTIVITY (Samsung, ${data.samsungActivity.length} days)
- Average steps: ${avgSteps}/day`);
  }

  // Exercise entries
  if (data.exerciseEntries?.length > 0) {
    const activeDays = new Set(data.exerciseEntries.map(e => e.entry_date)).size;
    const totalMin = data.exerciseEntries.reduce((s, e) => s + (e.duration_minutes || 0), 0);
    sections.push(`## EXERCISE LOG (${data.exerciseEntries.length} sessions, ${activeDays} active days)
- Total: ${totalMin} min
- Average: ${Math.round(totalMin / Math.max(1, activeDays))} min/active day`);
  }

  // Symptoms
  if (data.healthLog?.length > 0) {
    const symMap: Record<string, { count: number; dates: string[] }> = {};
    for (const h of data.healthLog) {
      if (!h.symptom) continue;
      if (!symMap[h.symptom]) symMap[h.symptom] = { count: 0, dates: [] };
      symMap[h.symptom].count++;
      if (h.entry_date) symMap[h.symptom].dates.push(h.entry_date);
    }
    let symSection = `## SYMPTOMS (${data.healthLog.length} entries)\n`;
    for (const [symptom, info] of Object.entries(symMap).sort((a, b) => b[1].count - a[1].count)) {
      symSection += `- ${symptom}: ${info.count}x (on ${info.dates.slice(0, 3).join(", ")})\n`;
    }
    sections.push(symSection);
  }

  // Body composition
  if (data.bodyComp?.length > 0) {
    const latest = data.bodyComp[0];
    let bodySection = `## BODY COMPOSITION (latest)`;
    if (latest.weight_kg) bodySection += `\n- Weight: ${latest.weight_kg} kg`;
    if (latest.bmi) bodySection += `\n- BMI: ${latest.bmi}`;
    if (latest.body_fat_percent) bodySection += `\n- Body fat: ${latest.body_fat_percent}%`;
    if (latest.muscle_mass_kg) bodySection += `\n- Muscle mass: ${latest.muscle_mass_kg} kg`;
    sections.push(bodySection);
  }

  // Water tracking
  if (data.drinkEntries?.length > 0) {
    const waterTotal = data.drinkEntries
      .filter(d => d.drink_type === "water")
      .reduce((s, d) => s + (d.quantity_count || 0), 0);
    const days = new Set(data.drinkEntries.map(d => d.entry_date)).size;
    sections.push(`## WATER INTAKE
- Average: ${Math.round(waterTotal / Math.max(1, days))} glasses/day (${days} days tracked)`);
  }

  // Menstrual Cycle Data
  if (data.cycleData?.length) {
    const latest = data.cycleData[0];
    let cycleSection = `## MENSTRUAL CYCLE DATA\nRecent cycles: ${data.cycleData.map((c: any) => `Started ${c.period_start}, ${c.cycle_length || '?'}-day cycle, ${c.period_length || '?'}-day period`).join('; ')}`;

    // Compute approximate current phase
    if (latest?.period_start) {
      const startDate = new Date(latest.period_start);
      const today = new Date();
      const dayOfCycle = Math.floor((today.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24)) + 1;
      const periodLen = latest.period_length || 5;
      const cycleLen = latest.cycle_length || 28;
      const ovDay = Math.round(cycleLen - 14);
      let phase = 'unknown';
      if (dayOfCycle <= periodLen) phase = 'menstrual';
      else if (dayOfCycle <= ovDay - 1) phase = 'follicular';
      else if (dayOfCycle <= ovDay + 2) phase = 'ovulatory';
      else if (dayOfCycle <= cycleLen) phase = 'luteal';
      else phase = 'late';

      cycleSection += `\nCurrent phase: ${phase}, Cycle Day ${dayOfCycle}`;
    }

    // Cycle daily symptoms (cross-reference with diary health log)
    if (data.cycleDailyLog?.length) {
      cycleSection += `\nCycle daily log (symptoms from Women's Health tracker):`;
      for (const l of data.cycleDailyLog.slice(0, 14)) {
        const parts = [l.log_date];
        if (l.flow_intensity) parts.push(`flow=${l.flow_intensity}`);
        if (l.mood) parts.push(`mood=${l.mood}`);
        if (l.energy_level) parts.push(`energy=${l.energy_level}`);
        if (l.symptoms?.length) parts.push(`symptoms=${l.symptoms.join(',')}`);
        cycleSection += `\n  ${parts.join(' | ')}`;
      }
      cycleSection += `\nNote: Cross-reference these cycle symptoms with diary health log entries above for a complete picture.`;
    }

    cycleSection += `\n\nWhen analyzing adherence patterns:`;
    cycleSection += `\n- Low adherence during menstrual days (first ${latest?.period_length || 5} days of cycle) is EXPECTED, not a failure`;
    cycleSection += `\n- Suggest a lighter "period day" routine variant instead of flagging as poor adherence`;
    cycleSection += `\n- Exercise intensity naturally drops during menstruation — this is healthy, not lazy`;
    cycleSection += `\n- If user consistently skips routine during luteal/menstrual phase, suggest phase-adapted routines`;
    sections.push(cycleSection);
  }

  // CGM / Glucose Data
  if (data.cgmDailySummaries?.length > 0) {
    const cgm = data.cgmDailySummaries;
    const avgGlucose = Math.round(cgm.reduce((s: number, d: any) => s + (d.avg_glucose || 0), 0) / cgm.length);
    const avgTIR = Math.round(cgm.reduce((s: number, d: any) => s + (d.time_in_range || 0), 0) / cgm.length);
    const avgCV = cgm.filter((d: any) => d.cv).length > 0
      ? Math.round(cgm.reduce((s: number, d: any) => s + (d.cv || 0), 0) / cgm.filter((d: any) => d.cv).length * 10) / 10
      : null;
    const fastingVals = cgm.map((d: any) => d.fasting_glucose).filter(Boolean);
    const avgFasting = fastingVals.length > 0 ? Math.round(fastingVals.reduce((a: number, b: number) => a + b, 0) / fastingVals.length) : null;
    const dawnCount = cgm.filter((d: any) => d.dawn_phenomenon).length;

    let cgmSection = `## CGM / GLUCOSE DATA (${cgm.length} days)
- Average glucose: ${avgGlucose} mg/dL
- Average Time in Range: ${avgTIR}%`;
    if (avgCV != null) cgmSection += `\n- Average CV (variability): ${avgCV}%`;
    if (avgFasting) cgmSection += `\n- Average fasting glucose: ${avgFasting} mg/dL`;
    if (dawnCount > 0) cgmSection += `\n- Dawn phenomenon detected: ${dawnCount} days`;

    // Per-day breakdown (last 5 days)
    for (const day of cgm.slice(0, 5)) {
      cgmSection += `\n- ${day.summary_date}: avg ${day.avg_glucose}, TIR ${day.time_in_range}%, range ${day.min_glucose}-${day.max_glucose}`;
      if (day.breakfast_peak) cgmSection += `, breakfast peak ${day.breakfast_peak}`;
      if (day.lunch_peak) cgmSection += `, lunch peak ${day.lunch_peak}`;
      if (day.dinner_peak) cgmSection += `, dinner peak ${day.dinner_peak}`;
    }
    sections.push(cgmSection);
  }

  return sections.join("\n\n");
}
