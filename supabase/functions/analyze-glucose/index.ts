// supabase/functions/analyze-glucose/index.ts
// AI Glucose Coach — analyzes CGM data + meals + medications for personalized coaching
// Deploy: npx supabase functions deploy analyze-glucose --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { callOpenRouter, estimateCost } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";
import { TEXT_MODEL, estimateModelCost } from "../_shared/model-config.ts";
import { getApiKey } from "../_shared/get-api-key.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

function getModelJsonInstruction(model: string): string {
  if (model.includes("gemini")) return "\n\nRespond with ONLY valid JSON. No markdown fences, no extra text.";
  return "\n\nRespond with valid JSON inside ```json fences.";
}

function safeFetch(promise: any) {
  return promise.then(({ data, error }: any) => {
    if (error) { console.warn("[analyze-glucose] fetch warn:", error.message); return []; }
    return Array.isArray(data) ? data : data ? [data] : [];
  }).catch(() => []);
}

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    const { profile_id, period_start, period_end, analysis_type = "weekly" } = await req.json();

    if (!profile_id || !period_start || !period_end) {
      return errorResponse("Missing required fields: profile_id, period_start, period_end", 400);
    }

    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.replace("Bearer ", "");
    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
    const { data: { user } } = await supabaseAdmin.auth.getUser(token);
    const userId = user?.id;

    const apiKey = await getApiKey("openrouter", userId);
    if (!apiKey) return errorResponse("No API key configured", 400);

    console.log(`[analyze-glucose] Analyzing ${analysis_type} for profile ${profile_id}: ${period_start} to ${period_end}`);

    // ============================
    // Fetch ALL data sources in parallel
    // ============================
    const [
      dailySummaries,
      mealCorrelations,
      foodScores,
      foodEntries,
      medications,
      medAdherence,
      conditions,
      biomarkers,
      profile,
      exerciseEntries,
      samsungStress,
      sleepData,
      routineCheckins,
      prevInsight,
    ] = await Promise.all([
      safeFetch(
        supabaseAdmin.from("cgm_daily_summary").select("*")
          .eq("profile_id", profile_id)
          .gte("summary_date", period_start).lte("summary_date", period_end)
          .order("summary_date")
      ),
      safeFetch(
        supabaseAdmin.from("cgm_meal_correlations").select("*")
          .eq("profile_id", profile_id)
          .gte("meal_date", period_start).lte("meal_date", period_end)
          .order("meal_date")
      ),
      safeFetch(
        supabaseAdmin.from("cgm_food_scores").select("*")
          .eq("profile_id", profile_id)
          .order("times_eaten", { ascending: false }).limit(30)
      ),
      safeFetch(
        supabaseAdmin.from("diary_food_entries")
          .select("meal_slot, food_name, calories, carbs_g, sugar_g, fiber_g, protein_g, fat_g, entry_date, logged_at")
          .eq("profile_id", profile_id)
          .gte("entry_date", period_start).lte("entry_date", period_end)
          .limit(300)
      ),
      safeFetch(
        supabaseAdmin.from("medications_tracker")
          .select("medicine_name, salt_composition, dosage, frequency, timing, purpose, is_active")
          .eq("profile_id", profile_id).eq("is_active", true)
      ),
      safeFetch(
        supabaseAdmin.from("medication_adherence")
          .select("medication_id, status, scheduled_date")
          .eq("profile_id", profile_id)
          .gte("scheduled_date", period_start).lte("scheduled_date", period_end)
      ),
      safeFetch(
        supabaseAdmin.from("medical_conditions").select("condition_name, status, severity")
          .eq("profile_id", profile_id)
      ),
      safeFetch(
        supabaseAdmin.from("biomarker_history")
          .select("test_name, value, unit, recorded_at")
          .eq("profile_id", profile_id)
          .in("test_name", ["HbA1c", "HBA1C", "Fasting Glucose", "FBS", "FASTING BLOOD SUGAR", "Insulin", "HOMA-IR"])
          .order("recorded_at", { ascending: false }).limit(10)
      ),
      safeFetch(
        supabaseAdmin.from("health_profiles").select("name, date_of_birth, gender, cycle_tracking_enabled")
          .eq("id", profile_id).limit(1)
      ),
      safeFetch(
        supabaseAdmin.from("diary_exercise_entries")
          .select("exercise_type, duration_minutes, intensity, entry_date, logged_at")
          .eq("profile_id", profile_id)
          .gte("entry_date", period_start).lte("entry_date", period_end)
          .limit(100)
      ),
      safeFetch(
        supabaseAdmin.from("samsung_stress")
          .select("score, recorded_at")
          .eq("profile_id", profile_id)
          .gte("recorded_at", period_start).lte("recorded_at", period_end + "T23:59:59")
          .order("recorded_at").limit(100)
      ),
      safeFetch(
        supabaseAdmin.from("samsung_sleep")
          .select("sleep_duration_minutes, sleep_score, start_time, end_time")
          .eq("profile_id", profile_id)
          .gte("start_time", period_start).lte("start_time", period_end + "T23:59:59")
          .order("start_time").limit(30)
      ),
      safeFetch(
        supabaseAdmin.from("routine_checkin")
          .select("overall_adherence, checkin_date, morning_energy, afternoon_energy, evening_energy")
          .eq("profile_id", profile_id)
          .gte("checkin_date", period_start).lte("checkin_date", period_end)
      ),
      safeFetch(
        supabaseAdmin.from("cgm_insights").select("analysis, insight_date")
          .eq("profile_id", profile_id)
          .order("insight_date", { ascending: false }).limit(1)
      ),
    ]);

    if (dailySummaries.length === 0) {
      return errorResponse("No CGM data found for this period", 400);
    }

    // Fetch cycle data if enabled
    let cycleData: any[] = [];
    const profileObj = Array.isArray(profile) && profile.length > 0 ? profile[0] : profile;
    if (profileObj?.cycle_tracking_enabled) {
      cycleData = await safeFetch(
        supabaseAdmin.from("menstrual_cycles")
          .select("period_start, period_end, cycle_length, period_length")
          .eq("profile_id", profile_id)
          .order("period_start", { ascending: false })
          .limit(3)
      );
    }

    // ============================
    // Build context
    // ============================
    const context = formatGlucoseContext({
      dailySummaries, mealCorrelations, foodScores, foodEntries,
      medications, medAdherence, conditions, biomarkers, profile,
      exerciseEntries, samsungStress, sleepData, routineCheckins, prevInsight,
      cycleData,
      periodStart: period_start, periodEnd: period_end,
    });

    // ============================
    // Call AI
    // ============================

    const systemPrompt = buildSystemPrompt(conditions);

    const result = await callOpenRouter({
      model: TEXT_MODEL,
      messages: [
        { role: "system", content: systemPrompt + getModelJsonInstruction(TEXT_MODEL) },
        { role: "user", content: context },
      ],
      temperature: 0.3,
      max_tokens: 6144,
      timeout_ms: 60000,
      api_key: apiKey,
    });

    if (!result.success) {
      console.error(`[analyze-glucose] AI error: ${result.error}`);
      return errorResponse(`AI analysis failed: ${result.error}`, 500);
    }

    const analysis = extractJSON<any>(result.content);
    if (!analysis) {
      return errorResponse("Failed to parse AI response", 500);
    }

    const costUsd = estimateModelCost(TEXT_MODEL, result.usage);
    console.log(`[analyze-glucose] Analysis complete. Cost: $${costUsd}`);

    // Store insight
    const today = new Date().toISOString().split("T")[0];
    await supabaseAdmin.from("cgm_insights").upsert({
      profile_id,
      insight_date: today,
      period_start,
      period_end,
      analysis_type,
      analysis,
      model_used: TEXT_MODEL,
      tokens_used: result.usage?.total_tokens || 0,
    }, { onConflict: "profile_id,insight_date,analysis_type" });

    // Log usage
    await supabaseAdmin.from("ai_usage_log").insert({
      user_id: userId,
      profile_id,
      function_name: "analyze-glucose",
      model_used: TEXT_MODEL,
      tokens_used: result.usage?.total_tokens || 0,
      cost_usd: costUsd,
    }).catch(() => {});

    return jsonResponse({
      insight_date: today,
      period_start,
      period_end,
      analysis_type,
      analysis,
      model_used: TEXT_MODEL,
      tokens_used: result.usage?.total_tokens || 0,
    });

  } catch (err: any) {
    console.error("[analyze-glucose] Error:", err.message);
    return errorResponse(err.message, 500);
  }
});

// ============================
// System Prompt Builder
// ============================

function buildSystemPrompt(conditions: any[]): string {
  const hasDiabetes = conditions.some((c: any) => /type\s*(1|2)\s*diabet/i.test(c.condition_name) || c.condition_name?.toLowerCase().includes("diabetes"));
  const hasPreDiabetes = conditions.some((c: any) => /pre.?diabet/i.test(c.condition_name));

  let context = "wellness-tracking";
  if (hasDiabetes) context = "diabetes management";
  else if (hasPreDiabetes) context = "pre-diabetes monitoring";

  return `You are an expert glucose coach and diabetes management advisor (context: ${context}). Analyze the user's CGM data alongside their meal, medication, exercise, sleep, and health data to provide SPECIFIC, ACTIONABLE insights.

ANALYSIS AREAS:

1. OVERALL GLUCOSE CONTROL
   - Is time in range improving/declining?
   - Any dangerous lows or concerning highs?
   - GMI vs actual HbA1c comparison (if available)
   - CV assessment (stable vs variable — CV <36% = stable)

2. MEAL-SPECIFIC ANALYSIS
   - Which meals cause the biggest spikes?
   - Which meals have excellent glucose response?
   - Carb content vs glucose rise correlation
   - Fiber/protein effect on glucose buffering

3. FOOD SWAP SUGGESTIONS
   For each high-impact food, suggest specific Indian food alternatives.
   Base suggestions on the user's OWN food score data where possible.

4. TIMING OPTIMIZATION
   - Best meal times based on glucose patterns
   - Exercise timing impact (walking after meals → lower spikes?)
   - Medication timing vs glucose patterns
   - Late dinner impact on overnight glucose

5. PATTERN DETECTION
   - Dawn phenomenon (3am-6am rise)?
   - Post-meal crash (reactive hypoglycemia)?
   - Weekend vs weekday differences?
   - Stress-glucose and sleep-glucose correlations
   - If menstrual cycle data is provided: correlate glucose patterns with cycle phases (higher readings during luteal phase are hormonal, not dietary)

6. PREDICTIVE ALERTS
   - Projected HbA1c if trend continues
   - Foods consistently causing >180 spikes
   - Hypoglycemia risk

7. WEEK-OVER-WEEK PROGRESS
   - Improvements to celebrate
   - Areas getting worse

RESPOND IN JSON:
{
  "summary": "2-3 sentence encouraging overview",
  "glucose_grade": "A" | "B" | "C" | "D" | "F",
  "key_metrics": { "avg_glucose": number, "gmi": number, "time_in_range": number, "cv": number, "trend": "improving"|"stable"|"declining" },
  "meal_analysis": [{ "meal": string, "avg_spike": number, "score": number, "impact": string, "occurrences": number, "insight": string }],
  "food_swaps": [{ "current_food": string, "current_avg_spike": number, "suggested_food": string, "expected_spike": number, "reasoning": string, "effort": "easy"|"moderate"|"hard", "confidence": "high"|"medium"|"low" }],
  "timing_insights": [{ "observation": string, "likely_cause": string, "suggestion": string }],
  "patterns": [{ "pattern": string, "evidence": string, "suggestion": string }],
  "predictive_alerts": [{ "alert": string, "severity": "low"|"moderate"|"high", "action": string }],
  "weekly_goals": [{ "goal": string, "impact": "high"|"moderate"|"low" }],
  "progress": { "improved": [string], "needs_attention": [string], "celebrating": string }
}

IMPORTANT:
${hasDiabetes ? "- Patient has diabetes: be clinical, reference medication timing, flag dangerous values" : ""}
${hasPreDiabetes ? "- Patient is pre-diabetic: focus on prevention, food swaps, exercise timing" : ""}
${!hasDiabetes && !hasPreDiabetes ? "- Wellness tracking: be encouraging, focus on optimization not fear" : ""}
- Use Indian food names and alternatives (millet, ragi, bajra, jowar, not quinoa)
- Every food swap must suggest an Indian alternative
- Reference specific data: dates, values, meal names from their actual logs
- Keep food swaps practical — suggest gradual changes`;
}

// ============================
// Context Formatter
// ============================

function formatGlucoseContext(data: any): string {
  const sections: string[] = [];
  const { dailySummaries, mealCorrelations, foodScores, foodEntries,
    medications, medAdherence, conditions, biomarkers, profile,
    exerciseEntries, samsungStress, sleepData, routineCheckins, prevInsight,
    periodStart, periodEnd } = data;

  // Profile
  if (profile.length > 0) {
    const p = profile[0];
    const age = p.date_of_birth ? Math.floor((Date.now() - new Date(p.date_of_birth).getTime()) / 31557600000) : null;
    sections.push(`USER: ${p.name}, ${age ? age + "y" : "age unknown"}, ${p.gender || "unknown"}`);
  }

  // Conditions
  if (conditions.length > 0) {
    sections.push(`CONDITIONS: ${conditions.map((c: any) => `${c.condition_name} (${c.status || "active"})`).join(", ")}`);
  }

  // Biomarkers
  if (biomarkers.length > 0) {
    sections.push(`RECENT LAB RESULTS:\n${biomarkers.map((b: any) => `  ${b.test_name}: ${b.value} ${b.unit} (${b.recorded_at?.split("T")[0]})`).join("\n")}`);
  }

  // Medications (glucose-relevant)
  if (medications.length > 0) {
    const glucoseMeds = medications.filter((m: any) => {
      const name = (m.medicine_name + " " + (m.salt_composition || "") + " " + (m.purpose || "")).toLowerCase();
      return /metformin|insulin|glimepiride|glipizide|sitagliptin|voglibose|pioglitazone|gliclazide|dapagliflozin|empagliflozin|semaglutide|liraglutide|diabetes|glucose|sugar/i.test(name);
    });
    if (glucoseMeds.length > 0) {
      sections.push(`GLUCOSE-RELATED MEDICATIONS:\n${glucoseMeds.map((m: any) => `  ${m.medicine_name} ${m.dosage || ""} — ${m.timing || ""} (${m.purpose || ""})`).join("\n")}`);
    }
  }

  // CGM Summary Stats
  if (dailySummaries.length > 0) {
    const avgGlucose = avg(dailySummaries.map((d: any) => d.avg_glucose));
    const avgTIR = avg(dailySummaries.map((d: any) => d.time_in_range));
    const avgCV = avg(dailySummaries.filter((d: any) => d.cv).map((d: any) => d.cv));
    const avgGMI = avg(dailySummaries.filter((d: any) => d.gmi).map((d: any) => d.gmi));
    const totalReadings = dailySummaries.reduce((s: number, d: any) => s + d.readings_count, 0);
    const dawnDays = dailySummaries.filter((d: any) => d.dawn_phenomenon).length;

    sections.push(`CGM SUMMARY (${periodStart} to ${periodEnd}, ${dailySummaries.length} days, ${totalReadings} readings):
  Avg Glucose: ${r1(avgGlucose)} mg/dL
  GMI (est. HbA1c): ${r2(avgGMI)}%
  Time in Range (70-180): ${r1(avgTIR)}%
  CV (variability): ${r1(avgCV)}%
  Dawn phenomenon detected on ${dawnDays} of ${dailySummaries.length} days`);

    // Daily breakdown
    sections.push(`DAILY BREAKDOWN:\n${dailySummaries.map((d: any) =>
      `  ${d.summary_date}: avg=${d.avg_glucose} min=${d.min_glucose} max=${d.max_glucose} TIR=${d.time_in_range}% fasting=${d.fasting_glucose || "N/A"} CV=${d.cv || "N/A"}%`
    ).join("\n")}`);
  }

  // Meal correlations
  if (mealCorrelations.length > 0) {
    sections.push(`MEAL-GLUCOSE CORRELATIONS (${mealCorrelations.length} meals tracked):\n${
      mealCorrelations.slice(0, 30).map((m: any) =>
        `  ${m.meal_date} ${m.meal_slot}: "${m.meal_description}" — pre=${m.pre_meal_glucose} peak=${m.peak_glucose} rise=+${m.glucose_rise} recovery=${m.recovery_time_minutes || "N/A"}min score=${m.glucose_response_score}/100`
      ).join("\n")
    }`);
  }

  // Food scores (accumulated)
  if (foodScores.length > 0) {
    sections.push(`PERSONAL FOOD SCORES (accumulated):\n${
      foodScores.map((f: any) =>
        `  "${f.food_name}" — avg rise: +${f.avg_glucose_rise} mg/dL, score: ${f.avg_response_score}/100, eaten ${f.times_eaten}x, impact: ${f.glucose_impact}`
      ).join("\n")
    }`);
  }

  // Exercise
  if (exerciseEntries.length > 0) {
    sections.push(`EXERCISE LOG:\n${exerciseEntries.slice(0, 20).map((e: any) =>
      `  ${e.entry_date} ${e.logged_at ? new Date(e.logged_at).toTimeString().slice(0, 5) : ""}: ${e.exercise_type} ${e.duration_minutes}min (${e.intensity || "moderate"})`
    ).join("\n")}`);
  }

  // Sleep
  if (sleepData.length > 0) {
    const avgSleep = avg(sleepData.map((s: any) => s.sleep_duration_minutes));
    sections.push(`SLEEP (avg ${r1(avgSleep / 60)}h/night):\n${sleepData.slice(0, 10).map((s: any) =>
      `  ${s.start_time?.split("T")[0]}: ${r1(s.sleep_duration_minutes / 60)}h, score: ${s.sleep_score || "N/A"}`
    ).join("\n")}`);
  }

  // Stress
  if (samsungStress.length > 0) {
    const avgStress = avg(samsungStress.map((s: any) => s.score));
    sections.push(`STRESS (avg score: ${r1(avgStress)})`);
  }

  // Menstrual Cycle Data (affects glucose metabolism)
  const cycleArr = data.cycleData || [];
  if (cycleArr.length > 0) {
    const latest = cycleArr[0];
    let cycleSection = `MENSTRUAL CYCLE CONTEXT:\nRecent cycles: ${cycleArr.map((c: any) => `Started ${c.period_start}, ${c.cycle_length || '?'}-day cycle`).join('; ')}`;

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

    cycleSection += `\n\nIMPORTANT — Cycle affects glucose:`;
    cycleSection += `\n- Luteal phase (days ~17-28): Insulin sensitivity DECREASES. Glucose readings 10-20% higher than follicular phase is NORMAL.`;
    cycleSection += `\n- Menstrual phase: Variable glucose is common.`;
    cycleSection += `\n- Follicular phase (days 6-13): Best insulin sensitivity — glucose readings should be lowest.`;
    cycleSection += `\n- Do NOT recommend dietary changes based solely on luteal-phase glucose spikes. Instead, note the pattern and explain it's hormonal.`;
    cycleSection += `\n- If comparing week-over-week glucose, always compare same cycle phases (luteal vs luteal, not luteal vs follicular).`;
    cycleSection += `\n- Suggest the user test food responses during follicular phase for most accurate personal food scores.`;
    sections.push(cycleSection);
  }

  // Previous insight (for week-over-week comparison)
  if (prevInsight.length > 0 && prevInsight[0].analysis) {
    const prev = prevInsight[0].analysis;
    sections.push(`PREVIOUS ANALYSIS (${prevInsight[0].insight_date}):
  Grade: ${prev.glucose_grade || "N/A"}
  TIR: ${prev.key_metrics?.time_in_range || "N/A"}%
  Avg: ${prev.key_metrics?.avg_glucose || "N/A"} mg/dL
  Goals set: ${(prev.weekly_goals || []).map((g: any) => g.goal).join("; ")}`);
  }

  return sections.join("\n\n");
}

function avg(arr: number[]): number { return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0; }
function r1(n: number): number { return Math.round(n * 10) / 10; }
function r2(n: number): number { return Math.round(n * 100) / 100; }
