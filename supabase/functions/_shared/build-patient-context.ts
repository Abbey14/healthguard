// ============================
// Build Patient Context — Shared Utility
// Fetches body composition + wearable data for any user
// and builds formatted text for AI prompts.
// ============================

/**
 * Fetch body composition data for a user and build a formatted text section.
 * Returns empty string if no data exists.
 */
export async function buildBodyCompSection(
  supabaseAdmin: any,
  userId: string,
): Promise<string> {
  // Fetch latest body composition entry
  const { data: latest } = await supabaseAdmin
    .from("body_composition")
    .select("*")
    .eq("user_id", userId)
    .order("measured_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (!latest) return "";

  const lines: string[] = [];
  lines.push("## BODY COMPOSITION DATA");
  lines.push(`- Source: ${latest.source ?? "unknown"}`);
  if (latest.device_model) lines.push(`- Device: ${latest.device_model}`);
  lines.push(`- Measured: ${latest.measured_at ?? "unknown"}`);

  // Core metrics
  if (latest.weight_kg != null) lines.push(`- Weight: ${latest.weight_kg} kg`);
  if (latest.height_cm != null) lines.push(`- Height: ${latest.height_cm} cm`);
  if (latest.bmi != null) {
    let bmiCat = "";
    if (latest.bmi < 18.5) bmiCat = "Underweight";
    else if (latest.bmi < 23) bmiCat = "Normal (Asian)";
    else if (latest.bmi < 25) bmiCat = "Overweight (Asian)";
    else bmiCat = "Obese (Asian)";
    lines.push(`- BMI: ${latest.bmi} (${bmiCat})`);
  }
  if (latest.body_fat_percent != null) lines.push(`- Body Fat: ${latest.body_fat_percent}%`);
  if (latest.visceral_fat_level != null) {
    let vfStatus = "Normal";
    if (latest.visceral_fat_level >= 15) vfStatus = "Very High";
    else if (latest.visceral_fat_level >= 10) vfStatus = "High";
    lines.push(`- Visceral Fat Level: ${latest.visceral_fat_level} (${vfStatus})`);
  }
  if (latest.muscle_mass_kg != null) lines.push(`- Muscle Mass: ${latest.muscle_mass_kg} kg`);
  if (latest.fat_free_body_weight != null) lines.push(`- Fat-Free Weight: ${latest.fat_free_body_weight} kg`);
  if (latest.basal_metabolic_rate != null) lines.push(`- BMR: ${latest.basal_metabolic_rate} kcal`);
  if (latest.smi != null) lines.push(`- SMI (Skeletal Muscle Index): ${latest.smi} kg/m\u00B2`);
  if (latest.waist_hip_ratio != null) lines.push(`- Waist-Hip Ratio: ${latest.waist_hip_ratio}`);
  if (latest.body_type != null) lines.push(`- Body Type: ${latest.body_type}`);
  if (latest.body_age != null) lines.push(`- Body Age: ${latest.body_age} years`);
  if (latest.score != null) lines.push(`- Body Score: ${latest.score}/100`);

  // Fitdays-specific
  if (latest.body_water_percent != null) lines.push(`- Body Water: ${latest.body_water_percent}%`);
  if (latest.bone_mass_kg != null) lines.push(`- Bone Mass: ${latest.bone_mass_kg} kg`);
  if (latest.metabolic_age != null) lines.push(`- Metabolic Age: ${latest.metabolic_age} years`);
  if (latest.protein_percent != null) lines.push(`- Protein: ${latest.protein_percent}%`);
  if (latest.subcutaneous_fat_percent != null) lines.push(`- Subcutaneous Fat: ${latest.subcutaneous_fat_percent}%`);

  // Segmental analysis (summarized)
  if (latest.segmental_lean) {
    const seg = latest.segmental_lean;
    const parts: string[] = [];
    for (const [key, val] of Object.entries(seg)) {
      const entry = val as any;
      if (entry?.mass != null) {
        const label = key.replace(/_/g, " ");
        let info = `${label}: ${entry.mass} kg`;
        if (entry.pct_of_standard != null) info += ` (${entry.pct_of_standard}% of standard)`;
        if (entry.rating) info += ` [${entry.rating}]`;
        parts.push(info);
      }
    }
    if (parts.length > 0) {
      lines.push(`- Segmental Lean: ${parts.join(", ")}`);
    }
  }

  if (latest.segmental_fat) {
    const seg = latest.segmental_fat;
    const parts: string[] = [];
    for (const [key, val] of Object.entries(seg)) {
      const entry = val as any;
      if (entry?.mass != null) {
        const label = key.replace(/_/g, " ");
        let info = `${label}: ${entry.mass} kg`;
        if (entry.pct_of_standard != null) info += ` (${entry.pct_of_standard}% of standard)`;
        if (entry.rating) info += ` [${entry.rating}]`;
        parts.push(info);
      }
    }
    if (parts.length > 0) {
      lines.push(`- Segmental Fat: ${parts.join(", ")}`);
    }
  }

  // Weight control targets
  if (latest.weight_control) {
    const wc = latest.weight_control;
    const wcParts: string[] = [];
    if (wc.target_weight != null) wcParts.push(`target: ${wc.target_weight} kg`);
    if (wc.weight_change != null) wcParts.push(`weight change: ${wc.weight_change > 0 ? "+" : ""}${wc.weight_change} kg`);
    if (wc.fat_change != null) wcParts.push(`fat change: ${wc.fat_change > 0 ? "+" : ""}${wc.fat_change} kg`);
    if (wc.muscle_change != null) wcParts.push(`muscle change: ${wc.muscle_change > 0 ? "+" : ""}${wc.muscle_change} kg`);
    if (wcParts.length > 0) {
      lines.push(`- Weight Control Targets: ${wcParts.join(", ")}`);
    }
  }

  // Body balance
  if (latest.body_balance) {
    const bb = latest.body_balance;
    const bbParts: string[] = [];
    if (bb.upper) bbParts.push(`upper: ${bb.upper}`);
    if (bb.lower) bbParts.push(`lower: ${bb.lower}`);
    if (bb.upper_lower) bbParts.push(`upper-lower: ${bb.upper_lower}`);
    if (bbParts.length > 0) {
      lines.push(`- Body Balance: ${bbParts.join(", ")}`);
    }
  }

  return lines.join("\n");
}

/**
 * Fetch wearable data (recent 30 days) for a user and build a formatted text section.
 * Returns empty string if no data exists.
 */
export async function buildWearableSection(
  supabaseAdmin: any,
  userId: string,
): Promise<string> {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
  const cutoff = thirtyDaysAgo.toISOString().split("T")[0];

  const { data: entries } = await supabaseAdmin
    .from("wearable_data")
    .select("*")
    .eq("user_id", userId)
    .gte("date", cutoff)
    .order("date", { ascending: false })
    .limit(30);

  if (!entries || entries.length === 0) return "";

  const lines: string[] = [];
  lines.push("## WEARABLE & DAILY HEALTH DATA (Last 30 days)");
  lines.push(`- Data points: ${entries.length} days recorded`);

  // Calculate averages
  const avg = (arr: number[]) => arr.length > 0 ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length * 10) / 10 : null;

  // Sleep
  const sleepDurations = entries.map((e: any) => e.sleep_duration_minutes).filter((v: any) => v != null) as number[];
  const deepSleep = entries.map((e: any) => e.deep_sleep_minutes).filter((v: any) => v != null) as number[];
  const remSleep = entries.map((e: any) => e.rem_sleep_minutes).filter((v: any) => v != null) as number[];
  const sleepScores = entries.map((e: any) => e.sleep_score).filter((v: any) => v != null) as number[];
  const apneaEvents = entries.map((e: any) => e.sleep_apnea_events).filter((v: any) => v != null) as number[];

  if (sleepDurations.length > 0) {
    const avgMin = avg(sleepDurations)!;
    const avgHrs = (avgMin / 60).toFixed(1);
    lines.push(`- Average Sleep: ${avgHrs} hours/night (${sleepDurations.length} nights)`);
    if (deepSleep.length > 0) lines.push(`- Average Deep Sleep: ${avg(deepSleep)} min/night`);
    if (remSleep.length > 0) lines.push(`- Average REM Sleep: ${avg(remSleep)} min/night`);
    if (sleepScores.length > 0) lines.push(`- Average Sleep Score: ${avg(sleepScores)}/100`);
    if (apneaEvents.length > 0) {
      const avgApnea = avg(apneaEvents)!;
      lines.push(`- Average Apnea Events: ${avgApnea}/night${avgApnea > 5 ? " (ELEVATED)" : ""}`);
    }
  }

  // Heart
  const rhr = entries.map((e: any) => e.resting_heart_rate).filter((v: any) => v != null) as number[];
  const hrv = entries.map((e: any) => e.heart_rate_variability).filter((v: any) => v != null) as number[];

  if (rhr.length > 0) {
    lines.push(`- Average Resting Heart Rate: ${avg(rhr)} bpm`);
  }
  if (hrv.length > 0) {
    lines.push(`- Average HRV: ${avg(hrv)} ms`);
  }

  // SpO2
  const spo2 = entries.map((e: any) => e.spo2_avg).filter((v: any) => v != null) as number[];
  const spo2Min = entries.map((e: any) => e.spo2_min).filter((v: any) => v != null) as number[];

  if (spo2.length > 0) {
    lines.push(`- Average SpO2: ${avg(spo2)}%`);
  }
  if (spo2Min.length > 0) {
    const minVal = Math.min(...spo2Min);
    lines.push(`- Lowest SpO2 recorded: ${minVal}%${minVal < 92 ? " (CONCERNING)" : ""}`);
  }

  // Activity
  const steps = entries.map((e: any) => e.steps).filter((v: any) => v != null) as number[];
  const activeMin = entries.map((e: any) => e.active_minutes).filter((v: any) => v != null) as number[];
  const calories = entries.map((e: any) => e.calories_burned).filter((v: any) => v != null) as number[];

  if (steps.length > 0) {
    const avgSteps = Math.round(avg(steps)!);
    let activityLevel = "Sedentary";
    if (avgSteps >= 10000) activityLevel = "Very Active";
    else if (avgSteps >= 7500) activityLevel = "Active";
    else if (avgSteps >= 5000) activityLevel = "Moderate";
    else if (avgSteps >= 3000) activityLevel = "Light";
    lines.push(`- Average Daily Steps: ${avgSteps} (${activityLevel})`);
  }
  if (activeMin.length > 0) {
    lines.push(`- Average Active Minutes: ${avg(activeMin)} min/day`);
  }
  if (calories.length > 0) {
    lines.push(`- Average Calories Burned: ${Math.round(avg(calories)!)} kcal/day`);
  }

  // Stress
  const stress = entries.map((e: any) => e.stress_score).filter((v: any) => v != null) as number[];
  if (stress.length > 0) {
    const avgStress = avg(stress)!;
    let stressLevel = "Low";
    if (avgStress >= 70) stressLevel = "High";
    else if (avgStress >= 40) stressLevel = "Moderate";
    lines.push(`- Average Stress Score: ${avgStress}/100 (${stressLevel})`);
  }

  // Vitals
  const systolic = entries.map((e: any) => e.systolic_bp).filter((v: any) => v != null) as number[];
  const diastolic = entries.map((e: any) => e.diastolic_bp).filter((v: any) => v != null) as number[];
  const respRate = entries.map((e: any) => e.respiratory_rate).filter((v: any) => v != null) as number[];

  if (systolic.length > 0 && diastolic.length > 0) {
    lines.push(`- Average Blood Pressure: ${Math.round(avg(systolic)!)}/${Math.round(avg(diastolic)!)} mmHg`);
  }
  if (respRate.length > 0) {
    lines.push(`- Average Respiratory Rate: ${avg(respRate)} breaths/min`);
  }

  // Hydration
  const water = entries.map((e: any) => e.water_intake_ml).filter((v: any) => v != null) as number[];
  if (water.length > 0) {
    const avgWater = Math.round(avg(water)!);
    lines.push(`- Average Water Intake: ${avgWater} ml/day (${(avgWater / 1000).toFixed(1)} L)`);
  }

  // Today's snapshot (most recent entry)
  const today = entries[0];
  if (today) {
    lines.push("");
    lines.push(`### Most Recent Entry (${today.date})`);
    if (today.sleep_duration_minutes != null) lines.push(`- Sleep: ${(today.sleep_duration_minutes / 60).toFixed(1)} hours`);
    if (today.resting_heart_rate != null) lines.push(`- RHR: ${today.resting_heart_rate} bpm`);
    if (today.spo2_avg != null) lines.push(`- SpO2: ${today.spo2_avg}%`);
    if (today.steps != null) lines.push(`- Steps: ${today.steps}`);
    if (today.stress_score != null) lines.push(`- Stress: ${today.stress_score}/100`);
    if (today.mood != null) lines.push(`- Mood: ${today.mood}`);
    if (today.water_intake_ml != null) lines.push(`- Water: ${today.water_intake_ml} ml`);
  }

  return lines.join("\n");
}

/**
 * Fetch lifestyle diary summaries (last 30 days) for a user and build
 * a formatted text section with patterns for AI prompts.
 * Returns empty string if no data exists.
 */
export async function buildLifestyleSection(
  supabaseAdmin: any,
  userId: string,
): Promise<string> {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const { data: summaries } = await supabaseAdmin
    .from("lifestyle_daily_summary")
    .select("*")
    .eq("user_id", userId)
    .gte("date", thirtyDaysAgo.toISOString().split("T")[0])
    .order("date", { ascending: false });

  if (!summaries?.length) return "";

  const totalDays = summaries.length;

  // Average wake/sleep times
  const wakeTimes = summaries.map((s: any) => s.wake_time).filter(Boolean);
  const sleepTimes = summaries.map((s: any) => s.sleep_time).filter(Boolean);
  const avgWake = wakeTimes.length ? averageTime(wakeTimes) : null;
  const avgSleep = sleepTimes.length ? averageTime(sleepTimes) : null;

  // Activity
  const daysExercised = summaries.filter((s: any) => (s.total_activity_minutes || 0) > 0).length;
  const avgActivityMin = summaries.reduce((acc: number, d: any) => acc + (d.total_activity_minutes || 0), 0) / totalDays;

  // Meals
  const totalMeals = summaries.reduce((acc: number, d: any) => acc + (d.total_meals || 0), 0);
  const homeCookedMeals = summaries.reduce((acc: number, d: any) => acc + (d.home_cooked_meals || 0), 0);
  const outsideMeals = summaries.reduce((acc: number, d: any) => acc + (d.outside_meals || 0), 0);
  const homeCookedPct = totalMeals > 0 ? (homeCookedMeals / totalMeals * 100) : 0;
  const skippedBreakfastDays = summaries.filter((s: any) => s.skipped_meals?.includes("breakfast")).length;

  // Beverages
  const totalChai = summaries.reduce((acc: number, d: any) => acc + (d.beverages?.chai || 0), 0);
  const totalCoffee = summaries.reduce((acc: number, d: any) => acc + (d.beverages?.coffee || 0), 0);
  const avgChaiPerDay = totalChai / totalDays;
  const avgCoffeePerDay = totalCoffee / totalDays;

  // Late dinners (dinner after 9 PM)
  let lateDinnerDays = 0;
  summaries.forEach((s: any) => {
    (s.meals || []).forEach((m: any) => {
      if (m.type === "dinner" && m.time && m.time >= "21:00") lateDinnerDays++;
    });
  });

  // Post-meal crashes
  const postMealCrashes = summaries.reduce((acc: number, d: any) =>
    acc + ((d.energy_mood_notes || []).filter((e: any) => e.tag === "post_meal_crash").length), 0);

  // Stress
  const stressDays = summaries.filter((s: any) => s.stress_level === "high" || s.stress_level === "moderate").length;

  // Symptoms
  const symptomFreq: Record<string, number> = {};
  summaries.forEach((s: any) => {
    (s.symptoms || []).forEach((sym: any) => {
      const name = typeof sym === "string" ? sym : sym.symptom;
      if (name) symptomFreq[name] = (symptomFreq[name] || 0) + 1;
    });
  });

  // Common foods
  const foodFreq: Record<string, number> = {};
  summaries.forEach((s: any) => {
    (s.meals || []).forEach((m: any) => {
      (m.items || []).forEach((item: string) => {
        foodFreq[item] = (foodFreq[item] || 0) + 1;
      });
    });
  });
  const topFoods = Object.entries(foodFreq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 15)
    .map(([food, count]) => `${food}(${count}x)`);

  // Build text
  const lines: string[] = [`## LIFESTYLE DIARY PATTERNS (${totalDays} days of data)`];

  if (avgWake) lines.push(`- Average wake time: ${avgWake}`);
  if (avgSleep) lines.push(`- Average sleep time: ${avgSleep}`);
  if (avgWake && avgSleep) {
    const sleepHrs = estimateSleepHours(avgSleep, avgWake);
    if (sleepHrs) lines.push(`- Estimated average sleep: ${sleepHrs.toFixed(1)} hours`);
  }

  lines.push(`- Exercise: ${daysExercised}/${totalDays} days (${(daysExercised / totalDays * 100).toFixed(0)}%), avg ${avgActivityMin.toFixed(0)} min/day`);
  lines.push(`- Meals: ${homeCookedPct.toFixed(0)}% home-cooked, ${outsideMeals} outside meals in ${totalDays} days`);

  if (skippedBreakfastDays > 0) lines.push(`- Skipped breakfast: ${skippedBreakfastDays}/${totalDays} days (${(skippedBreakfastDays / totalDays * 100).toFixed(0)}%)`);
  if (lateDinnerDays > 0) lines.push(`- Late dinners (after 9 PM): ${lateDinnerDays}/${totalDays} days — late eating elevates fasting glucose and impairs overnight fat metabolism`);

  if (avgChaiPerDay >= 1) lines.push(`- Chai: ${avgChaiPerDay.toFixed(1)} cups/day — tannins block iron absorption if consumed with meals`);
  if (avgCoffeePerDay >= 1) lines.push(`- Coffee: ${avgCoffeePerDay.toFixed(1)} cups/day`);

  if (postMealCrashes > 0) lines.push(`- Post-meal energy crashes: ${postMealCrashes} times in ${totalDays} days — suggests glycemic spikes from high-carb meals`);
  if (stressDays > 0) lines.push(`- Stress reported: ${stressDays}/${totalDays} days (${(stressDays / totalDays * 100).toFixed(0)}%) — chronic stress elevates cortisol, worsens insulin resistance`);

  if (Object.keys(symptomFreq).length > 0) {
    const symptomList = Object.entries(symptomFreq)
      .sort((a, b) => b[1] - a[1])
      .map(([s, c]) => `${s}(${c}x)`)
      .join(", ");
    lines.push(`- Recurring symptoms: ${symptomList}`);
  }

  if (topFoods.length > 0) lines.push(`- Most consumed foods: ${topFoods.join(", ")}`);

  return lines.join("\n");
}

function averageTime(times: string[]): string {
  const minutes = times.map((t: string) => {
    const [h, m] = t.split(":").map(Number);
    // Handle times past midnight (e.g., 00:30 sleep time should be treated as 24:30)
    return h < 6 ? (h + 24) * 60 + m : h * 60 + m;
  });
  let avg = minutes.reduce((s, m) => s + m, 0) / minutes.length;
  if (avg >= 24 * 60) avg -= 24 * 60;
  const h = Math.floor(avg / 60);
  const m = Math.round(avg % 60);
  return `${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`;
}

function estimateSleepHours(sleepTime: string, wakeTime: string): number | null {
  if (!sleepTime || !wakeTime) return null;
  const [sh, sm] = sleepTime.split(":").map(Number);
  const [wh, wm] = wakeTime.split(":").map(Number);
  const sleepMin = sh * 60 + sm;
  const wakeMin = wh * 60 + wm;
  if (wakeMin > sleepMin) {
    // Sleep time is PM, wake is AM next day
    return (24 * 60 - sleepMin + wakeMin) / 60;
  }
  return (wakeMin - sleepMin) / 60;
}

/**
 * Fetch checklist adherence data (last 30 days) for a user and build
 * a formatted text section for AI prompts.
 * Returns empty string if no data exists.
 */
export async function buildAdherenceSection(
  supabaseAdmin: any,
  userId: string,
): Promise<string> {
  const thirtyDaysAgo = new Date();
  thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

  const { data: history } = await supabaseAdmin
    .from("checklist_adherence")
    .select("*")
    .eq("user_id", userId)
    .gte("date", thirtyDaysAgo.toISOString().split("T")[0])
    .order("date", { ascending: true });

  if (!history?.length) return "";

  const totalDays = history.length;
  const avgAdherence = Math.round(
    history.reduce((s: number, h: any) => s + (h.adherence_pct || 0), 0) / totalDays,
  );

  // Category averages helper
  const catAvg = (totalKey: string, compKey: string): number => {
    const total = history.reduce((s: number, h: any) => s + (h[totalKey] || 0), 0);
    const completed = history.reduce((s: number, h: any) => s + (h[compKey] || 0), 0);
    return total > 0 ? Math.round((completed / total) * 100) : -1;
  };

  const suppPct = catAvg("supplement_total", "supplement_completed");
  const medPct = catAvg("medication_total", "medication_completed");
  const lifePct = catAvg("lifestyle_total", "lifestyle_completed");
  const exercisePct = catAvg("exercise_total", "exercise_completed");
  const dietPct = catAvg("diet_total", "diet_completed");
  const sleepPct = catAvg("sleep_total", "sleep_completed");

  // Time slot averages
  const morningPct = catAvg("morning_total", "morning_completed");
  const middayPct = catAvg("midday_total", "midday_completed");
  const eveningPct = catAvg("evening_total", "evening_completed");
  const nightPct = catAvg("night_total", "night_completed");
  const anytimePct = catAvg("anytime_total", "anytime_completed");

  // Streak from most recent entry
  const latestStreak = history[history.length - 1]?.streak_days ?? 0;

  // Label helper
  const label = (pct: number): string => {
    if (pct >= 75) return "\u2705 GOOD";
    if (pct >= 50) return "\u26A1 MODERATE";
    return "\u26A0\uFE0F LOW";
  };

  const lines: string[] = [`## TREATMENT ADHERENCE (${totalDays} days tracked)`];
  lines.push(`- Overall: ${avgAdherence}%`);

  if (suppPct >= 0) lines.push(`- Supplements: ${suppPct}% ${label(suppPct)}`);
  if (medPct >= 0) lines.push(`- Medication: ${medPct}% ${label(medPct)}`);
  if (exercisePct >= 0) lines.push(`- Exercise: ${exercisePct}% ${label(exercisePct)}`);
  if (dietPct >= 0) lines.push(`- Diet: ${dietPct}% ${label(dietPct)}`);
  if (sleepPct >= 0) lines.push(`- Sleep: ${sleepPct}% ${label(sleepPct)}`);
  if (lifePct >= 0) lines.push(`- Lifestyle: ${lifePct}% ${label(lifePct)}`);

  // Find weakest category
  const catScores = [
    { name: "supplements", pct: suppPct },
    { name: "medication", pct: medPct },
    { name: "exercise", pct: exercisePct },
    { name: "diet", pct: dietPct },
    { name: "sleep", pct: sleepPct },
    { name: "lifestyle", pct: lifePct },
  ].filter(c => c.pct >= 0);

  if (catScores.length > 0) {
    const weakest = catScores.sort((a, b) => a.pct - b.pct)[0];
    if (weakest.pct < 70) {
      lines.push(`- Weakest category: ${weakest.name} (${weakest.pct}%)`);
    }
  }

  // Find weakest time slot
  const slotScores = [
    { name: "morning", pct: morningPct },
    { name: "midday", pct: middayPct },
    { name: "evening", pct: eveningPct },
    { name: "night", pct: nightPct },
    { name: "anytime", pct: anytimePct },
  ].filter(s => s.pct >= 0);

  if (slotScores.length > 0) {
    const weakestSlot = slotScores.sort((a, b) => a.pct - b.pct)[0];
    if (weakestSlot.pct < 70) {
      lines.push(`- Weakest time slot: ${weakestSlot.name} (${weakestSlot.pct}%) \u2014 user most likely to skip ${weakestSlot.name} items`);
    }
  }

  lines.push(`- Current streak (\u226580% days): ${latestStreak} days`);

  // Trend: compare last 7 vs prior 7
  if (totalDays >= 14) {
    const recent7 = history.slice(-7);
    const prev7 = history.slice(-14, -7);
    const recentAvg = Math.round(recent7.reduce((s: number, h: any) => s + (h.adherence_pct || 0), 0) / 7);
    const prevAvg = Math.round(prev7.reduce((s: number, h: any) => s + (h.adherence_pct || 0), 0) / 7);
    const diff = recentAvg - prevAvg;
    if (Math.abs(diff) >= 5) {
      lines.push(`- Trend: ${diff > 0 ? "\u2191" : "\u2193"} ${Math.abs(diff)}% (last 7d vs prior 7d)`);
    }
  }

  return lines.join("\n");
}

/**
 * Fetch biomarker trend data (longitudinal) for a user and build a formatted text section.
 * Returns empty string if no biomarker history exists.
 */
export async function buildBiomarkerTrendSection(
  supabaseAdmin: any,
  userId: string,
): Promise<string> {
  // Fetch all biomarker_history rows for this user
  const { data: rows } = await supabaseAdmin
    .from("biomarker_history")
    .select("biomarker_name, biomarker_code, category, value, unit, status, report_date, ref_min, ref_max")
    .eq("user_id", userId)
    .order("report_date", { ascending: true });

  if (!rows || rows.length === 0) return "";

  // Group by biomarker_name
  const groups = new Map<string, any[]>();
  for (const row of rows) {
    const list = groups.get(row.biomarker_name) ?? [];
    list.push(row);
    groups.set(row.biomarker_name, list);
  }

  // Category order for grouping
  const catOrder = ["lipid", "diabetes", "thyroid", "liver", "kidney", "vitamin", "blood_count", "inflammation", "hormone"];
  const catLabels: Record<string, string> = {
    lipid: "Lipid Profile", diabetes: "Blood Sugar", thyroid: "Thyroid",
    liver: "Liver Function", kidney: "Kidney Function", vitamin: "Vitamins & Minerals",
    blood_count: "Blood Count", inflammation: "Inflammatory Markers", hormone: "Hormones",
  };

  // Higher-is-better biomarkers for trend assessment
  const higherBetter = new Set(["HDL Cholesterol", "eGFR", "Vitamin D", "Vitamin B12", "Folate", "Iron", "Ferritin", "Hemoglobin", "RBC Count", "Platelet Count", "Albumin", "Calcium", "Magnesium"]);
  const lowerBetter = new Set(["LDL Cholesterol", "Total Cholesterol", "Triglycerides", "VLDL", "Fasting Glucose", "HbA1c", "HOMA-IR", "SGOT (AST)", "SGPT (ALT)", "CRP", "hs-CRP", "Creatinine", "Uric Acid", "TSH", "ESR"]);

  // Group by category
  const byCategory = new Map<string, { name: string; latest: any; prev: any; count: number; trend: string }[]>();

  for (const [name, entries] of groups) {
    const latest = entries[entries.length - 1];
    const prev = entries.length >= 2 ? entries[entries.length - 2] : null;
    const cat = latest.category ?? "other";

    // Compute trend
    let trend = "—";
    if (prev) {
      const diff = latest.value - prev.value;
      const pctChange = prev.value !== 0 ? Math.abs(diff / prev.value) * 100 : Math.abs(diff);
      if (pctChange < 2) {
        trend = "stable";
      } else if (higherBetter.has(name)) {
        trend = diff > 0 ? "improving" : "worsening";
      } else if (lowerBetter.has(name)) {
        trend = diff > 0 ? "worsening" : "improving";
      } else {
        trend = diff > 0 ? "↑" : "↓";
      }
    }

    const list = byCategory.get(cat) ?? [];
    list.push({ name, latest, prev, count: entries.length, trend });
    byCategory.set(cat, list);
  }

  const lines: string[] = ["## BIOMARKER TRENDS (Multi-Report Longitudinal Data)"];

  // Count unique reports
  const reportIds = new Set(rows.map((r: any) => r.report_date));
  lines.push(`- Based on ${reportIds.size} reports, tracking ${groups.size} biomarkers`);

  for (const cat of catOrder) {
    const group = byCategory.get(cat);
    if (!group || group.length === 0) continue;

    lines.push(`\n  [${catLabels[cat] ?? cat}]`);
    for (const item of group) {
      let line = `  - ${item.name}: ${item.latest.value} ${item.latest.unit ?? ""}`;
      line += ` [${(item.latest.status || "normal").toUpperCase()}]`;

      if (item.prev) {
        const diff = item.latest.value - item.prev.value;
        const sign = diff >= 0 ? "+" : "";
        const pct = item.prev.value !== 0
          ? ` (${sign}${((diff / Math.abs(item.prev.value)) * 100).toFixed(1)}%)`
          : "";
        line += ` — ${item.trend}${pct}`;
      }

      if (item.count > 1) {
        line += ` — ${item.count} readings`;
      }

      lines.push(line);
    }
  }

  // Fetch active treatment targets
  const { data: targets } = await supabaseAdmin
    .from("treatment_targets")
    .select("biomarker_name, baseline_value, target_value, baseline_unit, latest_value, progress_pct, status")
    .eq("user_id", userId)
    .eq("status", "active");

  if (targets && targets.length > 0) {
    lines.push("\n  [Active Treatment Targets]");
    for (const t of targets) {
      let line = `  - ${t.biomarker_name}: baseline ${t.baseline_value} → target ${t.target_value ?? "normalize"} ${t.baseline_unit ?? ""}`;
      if (t.latest_value != null) line += `, current ${t.latest_value}`;
      if (t.progress_pct != null) line += ` (${t.progress_pct}% progress)`;
      lines.push(line);
    }
  }

  return lines.join("\n");
}

/**
 * Build a combined text context for body composition + wearable + lifestyle + adherence + biomarker trends.
 * Returns empty string if no data exists for any.
 */
export async function buildFullPatientBodyContext(
  supabaseAdmin: any,
  userId: string,
): Promise<string> {
  const [bodyCompSection, wearableSection, lifestyleSection, adherenceSection, biomarkerTrendSection] = await Promise.all([
    buildBodyCompSection(supabaseAdmin, userId),
    buildWearableSection(supabaseAdmin, userId),
    buildLifestyleSection(supabaseAdmin, userId),
    buildAdherenceSection(supabaseAdmin, userId),
    buildBiomarkerTrendSection(supabaseAdmin, userId),
  ]);

  const sections: string[] = [];
  if (bodyCompSection) sections.push(bodyCompSection);
  if (wearableSection) sections.push(wearableSection);
  if (lifestyleSection) sections.push(lifestyleSection);
  if (adherenceSection) sections.push(adherenceSection);
  if (biomarkerTrendSection) sections.push(biomarkerTrendSection);

  return sections.join("\n\n");
}
