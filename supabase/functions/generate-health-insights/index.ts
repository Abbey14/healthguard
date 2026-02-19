// supabase/functions/generate-health-insights/index.ts
// Deno Edge Function — AI Health Insights: cross-pillar analysis + risk alerts + goals
// Deploy: npx supabase functions deploy generate-health-insights --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import {
  callOpenRouter,
  estimateCost,
  logAIUsage,
} from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";
import { TEXT_MODEL } from "../_shared/model-config.ts";
import { getApiKey } from "../_shared/get-api-key.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// ============================
// System Prompt
// ============================

const SYSTEM_PROMPT = `You are a health intelligence assistant analyzing comprehensive health data for personalized insights. You combine wearable data, lab results, medications, lifestyle diary, and AI-computed health scores to provide actionable health analysis.

IMPORTANT RULES:
- Never diagnose conditions. Use language like "your data suggests", "consider discussing with your doctor"
- Always recommend consulting a healthcare professional for concerning findings
- Be encouraging about positive trends
- Be specific — reference actual numbers and dates from the data
- Focus on actionable, practical recommendations
- Flag cross-pillar correlations (e.g., stress affecting sleep affecting cardiovascular)
- Consider medication interactions with observed symptoms
- Account for the user's age, gender, and existing conditions
- Keep language warm, supportive, and easy to understand (not clinical jargon)
- Indian health context: reference Indian diet, lifestyle patterns, common supplements
- If menstrual cycle data is provided, factor cycle phase into your analysis. During menstrual and luteal phases, reduced energy, sleep disruption, elevated stress, and weight fluctuation are NORMAL hormonal responses — do NOT flag these as health concerns. Only flag cycle-related metrics as concerning if they significantly exceed typical cycle patterns.

DATA QUALITY RULES (critical — read carefully):
- Metrics listed under "Missing:" are not available at all — recommend the user provide them, but do NOT treat missing data as abnormal
- If a wearable metric shows 0% or 0/100 score but data rows exist, this likely indicates a classification format mismatch (e.g., Samsung Health uses "SINUS_RHYTHM" instead of "normal"). Treat such metrics with LOW confidence — mention the data may need review, but do NOT flag them as critical health concerns
- If a metric value says "unclassified" or "indeterminate", it means the system could not parse the wearable's data format. This is a data quality issue, NOT a health concern. Suggest the user verify readings in their wearable app
- For risk_alerts, only assign "high" severity when MULTIPLE independent data sources (e.g., both lab results AND wearable data, or both symptoms AND measurements) confirm the concern. A single wearable metric scoring poorly should be "medium" at most, and "low" if it could be a data quality issue
- SpO2 readings between 94-96% from consumer wearables can have ±2% measurement error — note this context when interpreting borderline readings
- Wearable-sourced metrics (source: "wearable") have inherently lower clinical accuracy than lab results (source: "blood_report"). Weight your confidence accordingly

OUTPUT FORMAT (respond with valid JSON only, no markdown wrapping):
{
  "summary": "2-3 sentence overall health summary",
  "overall_trend": "improving" | "stable" | "declining",
  "pillar_insights": [
    {
      "pillar": "cardiovascular" | "recovery_sleep" | "physical_fitness" | "stress_mental" | "body_metabolic",
      "status": "excellent" | "good" | "needs_attention" | "concerning",
      "insight": "Specific insight about this pillar based on data",
      "recommendation": "Actionable recommendation",
      "related_pillars": ["other pillars this affects"]
    }
  ],
  "cross_correlations": [
    {
      "finding": "Description of cross-pillar pattern",
      "pillars_involved": ["pillar1", "pillar2"],
      "action": "What to do about it"
    }
  ],
  "risk_alerts": [
    {
      "severity": "low" | "medium" | "high",
      "title": "Brief alert title",
      "detail": "Explanation with specific data points",
      "action": "Recommended next step"
    }
  ],
  "positive_highlights": [
    "Specific positive observation from the data"
  ],
  "weekly_goals": [
    {
      "goal": "Specific, measurable goal for this week",
      "pillar": "Which pillar this targets",
      "rationale": "Why this matters based on their data"
    }
  ],
  "data_gaps": [
    "What additional data would improve insights (e.g., 'Upload recent thyroid panel')"
  ]
}`;

// ============================
// Handler
// ============================

Deno.serve(async (req) => {
  const corsResp = handleCors(req);
  if (corsResp) return corsResp;

  try {
    const { profile_id, user_id } = await req.json();

    if (!profile_id || !user_id) {
      return errorResponse(
        "Missing required fields: profile_id, user_id",
        400,
      );
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Get API key
    const apiKey = await getApiKey("openrouter", user_id);
    if (!apiKey) {
      return errorResponse(
        "No OpenRouter API key configured. Add one in Settings.",
        400,
      );
    }

    // ============================
    // 1. Gather all health data
    // ============================

    const today = new Date().toISOString().split("T")[0];
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const sinceStr = thirtyDaysAgo.toISOString();
    const sinceDateStr = sinceStr.split("T")[0];
    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
    const since14Str = fourteenDaysAgo.toISOString();
    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const since7Str = sevenDaysAgo.toISOString();
    const since7DateStr = since7Str.split("T")[0];

    const [
      latestScore,
      scoreHistory,
      profile,
      biomarkers,
      medications,
      adherence,
      diagnoses,
      dailySummaries,
      dailyActivity,
      sleepData,
      stressData,
      exerciseData,
    ] = await Promise.all([
      safeFetch(() =>
        supabase
          .from("health_scores")
          .select("*")
          .eq("profile_id", profile_id)
          .order("score_date", { ascending: false })
          .limit(1)
          .maybeSingle()
          .then((r) => r.data)
      ),
      safeFetch(() =>
        supabase
          .from("health_scores")
          .select(
            "score_date,overall_score,overall_confidence,cardiovascular_score,recovery_sleep_score,physical_fitness_score,stress_mental_score,body_metabolic_score",
          )
          .eq("profile_id", profile_id)
          .gte("score_date", sinceDateStr)
          .order("score_date", { ascending: true })
          .then((r) => r.data || [])
      ),
      safeFetch(() =>
        supabase
          .from("health_profiles")
          .select("name,age,gender,height_cm,weight_kg,blood_type,cycle_tracking_enabled")
          .eq("id", profile_id)
          .single()
          .then((r) => r.data)
      ),
      safeFetch(() =>
        supabase
          .from("biomarker_history")
          .select(
            "biomarker_name,value,unit,reference_range,status,report_date",
          )
          .eq("profile_id", profile_id)
          .order("report_date", { ascending: false })
          .limit(50)
          .then((r) => r.data || [])
      ),
      safeFetch(() =>
        supabase
          .from("medications_tracker")
          .select("medication_name,dosage,frequency,purpose,status")
          .eq("profile_id", profile_id)
          .eq("status", "current")
          .then((r) => r.data || [])
      ),
      safeFetch(() =>
        supabase
          .from("medication_adherence")
          .select("medication_id,date,status")
          .eq("profile_id", profile_id)
          .gte("date", since7DateStr)
          .then((r) => r.data || [])
      ),
      safeFetch(() =>
        supabase
          .from("medical_conditions")
          .select("condition_name,status,year_diagnosed")
          .eq("profile_id", profile_id)
          .is("is_active", true)
          .then((r) => r.data || [])
      ),
      safeFetch(() =>
        supabase
          .from("lifestyle_daily_summary")
          .select("date,wake_time,sleep_time,total_meals,total_activity_minutes,stress_level,day_summary,beverages,symptoms")
          .eq("profile_id", profile_id)
          .gte("date", since14Str.split("T")[0])
          .order("date", { ascending: false })
          .limit(14)
          .then((r) => r.data || [])
      ),
      safeFetch(() =>
        supabase
          .from("samsung_daily_activity")
          .select("day_date,step_count,calories_burned,active_time_ms")
          .eq("profile_id", profile_id)
          .gte("day_date", since7DateStr)
          .order("day_date", { ascending: false })
          .limit(7)
          .then((r) => r.data || [])
      ),
      safeFetch(() =>
        supabase
          .from("samsung_sleep")
          .select("start_time,total_sleep_min,efficiency,quality,deep_sleep_min,rem_sleep_min")
          .eq("profile_id", profile_id)
          .gte("start_time", since7Str)
          .order("start_time", { ascending: false })
          .limit(7)
          .then((r) => r.data || [])
      ),
      safeFetch(() =>
        supabase
          .from("samsung_stress")
          .select("recorded_at,score")
          .eq("profile_id", profile_id)
          .gte("recorded_at", since7Str)
          .order("recorded_at", { ascending: false })
          .limit(50)
          .then((r) => r.data || [])
      ),
      safeFetch(() =>
        supabase
          .from("samsung_exercises")
          .select("start_time,exercise_type,duration_ms,calories_burned,mean_heart_rate")
          .eq("profile_id", profile_id)
          .gte("start_time", since7Str)
          .order("start_time", { ascending: false })
          .limit(20)
          .then((r) => r.data || [])
      ),
    ]);

    if (!latestScore) {
      return errorResponse(
        "No health scores available. Import health data first.",
        400,
      );
    }

    // ============================
    // 1b. Fetch cycle data (if enabled)
    // ============================

    let cycleData: any[] = [];
    let cycleDailyLog: any[] = [];

    if (profile?.cycle_tracking_enabled) {
      const [cycleResult, logResult] = await Promise.all([
        safeFetch(() =>
          supabase
            .from("menstrual_cycles")
            .select("period_start,period_end,cycle_length,period_length")
            .eq("profile_id", profile_id)
            .order("period_start", { ascending: false })
            .limit(3)
            .then((r) => r.data || [])
        ),
        safeFetch(() =>
          supabase
            .from("cycle_daily_log")
            .select("log_date,flow_intensity,symptoms,mood,energy_level")
            .eq("profile_id", profile_id)
            .gte("log_date", since7DateStr)
            .order("log_date", { ascending: false })
            .then((r) => r.data || [])
        ),
      ]);
      cycleData = cycleResult as any[];
      cycleDailyLog = logResult as any[];
    }

    // ============================
    // 2. Format context for AI
    // ============================

    const context = formatHealthContext(
      latestScore,
      scoreHistory,
      profile,
      biomarkers,
      medications,
      adherence,
      diagnoses,
      dailySummaries,
      dailyActivity,
      sleepData,
      stressData,
      exerciseData,
      cycleData,
      cycleDailyLog,
    );

    // ============================
    // 3. Call AI
    // ============================

    const result = await callOpenRouter({
      model: TEXT_MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: context },
      ],
      temperature: 0.3,
      max_tokens: 4096,
      api_key: apiKey,
    });

    // Log AI usage (fire-and-forget)
    logAIUsage(supabase, { user_id, profile_id, function_name: "generate-health-insights", result }).catch(() => {});

    if (!result.success) {
      return errorResponse(`AI analysis failed: ${result.error}`, 500);
    }

    // Parse JSON response
    const insights = extractJSON<Record<string, unknown>>(result.content);
    if (!insights) {
      return errorResponse("Failed to parse AI insights response", 500);
    }

    // ============================
    // 4. Store insights
    // ============================

    // Update the health_scores ai_insights field
    await supabase
      .from("health_scores")
      .update({ ai_insights: insights })
      .eq("id", latestScore.id);

    // Also store in dedicated health_insights table for history
    const costUsd = estimateCost(TEXT_MODEL, result.usage);
    await supabase.from("health_insights").insert({
      profile_id: profile_id,
      insight_type: "weekly",
      insights: insights,
      health_score_id: latestScore.id,
      model_used: result.model || TEXT_MODEL,
      prompt_tokens: result.usage?.prompt_tokens || 0,
      completion_tokens: result.usage?.completion_tokens || 0,
      cost_usd: costUsd,
    });

    return jsonResponse({
      success: true,
      insights,
      model: result.model,
      tokens: result.usage,
      cost_usd: costUsd,
    });
  } catch (err) {
    console.error("[generate-health-insights] Error:", err);
    return errorResponse(String(err), 500);
  }
});

// ============================
// Helper: Format Context
// ============================

function formatHealthContext(
  latestScore: any,
  scoreHistory: any[],
  profile: any,
  biomarkers: any[],
  medications: any[],
  adherence: any[],
  diagnoses: any[],
  dailySummaries: any[],
  dailyActivity: any[],
  sleepData: any[],
  stressData: any[],
  exerciseData: any[],
  cycleData: any[] = [],
  cycleDailyLog: any[] = [],
): string {
  const today = new Date().toISOString().split("T")[0];
  const parts: string[] = [];

  parts.push(`Analyze this person's health data and provide weekly insights.`);
  parts.push(`\nTODAY: ${today}`);

  // Health Profile
  if (profile) {
    parts.push(`\nHEALTH PROFILE:`);
    parts.push(
      `Name: ${profile.name || "User"}, Age: ${profile.age || "unknown"}, Gender: ${profile.gender || "unknown"}`,
    );
    if (profile.height_cm) parts.push(`Height: ${profile.height_cm} cm`);
    if (profile.weight_kg) parts.push(`Weight: ${profile.weight_kg} kg`);
    if (profile.blood_type) parts.push(`Blood Type: ${profile.blood_type}`);
  }

  // Current Scores
  if (latestScore) {
    parts.push(`\nCURRENT HEALTH SCORES (computed from 61 clinical metrics):`);
    parts.push(
      `Overall: ${latestScore.overall_score}/100 (Confidence: ${latestScore.overall_confidence}%)`,
    );
    parts.push(
      `Cardiovascular: ${latestScore.cardiovascular_score} (Conf: ${latestScore.cardiovascular_confidence}%)`,
    );
    parts.push(
      `Recovery & Sleep: ${latestScore.recovery_sleep_score} (Conf: ${latestScore.recovery_sleep_confidence}%)`,
    );
    parts.push(
      `Physical Fitness: ${latestScore.physical_fitness_score} (Conf: ${latestScore.physical_fitness_confidence}%)`,
    );
    parts.push(
      `Stress & Mental: ${latestScore.stress_mental_score} (Conf: ${latestScore.stress_mental_confidence}%)`,
    );
    parts.push(
      `Body & Metabolic: ${latestScore.body_metabolic_score} (Conf: ${latestScore.body_metabolic_confidence}%)`,
    );
    parts.push(`Computed: ${latestScore.score_date}`);

    // Pillar details (metric breakdown)
    if (latestScore.pillar_details) {
      parts.push(`\nDETAILED PILLAR BREAKDOWN:`);
      for (const [key, detail] of Object.entries(latestScore.pillar_details)) {
        const d = detail as any;
        if (!d?.components?.length) continue;
        parts.push(`\n[${key}]:`);
        for (const c of d.components.slice(0, 8)) {
          parts.push(
            `  ${c.display_name}: ${c.value} ${c.unit} (score: ${c.score}/100, ${c.status}, source: ${c.source}, ${c.recency_days}d old)`,
          );
        }
        if (d.missing_data?.length) {
          parts.push(`  Missing: ${d.missing_data.join(", ")}`);
        }
      }
    }

    // Data sources
    if (latestScore.data_sources) {
      const ds = latestScore.data_sources;
      parts.push(`\nDATA SOURCES:`);
      parts.push(
        `Wearable: ${ds.wearable?.available ? `${ds.wearable.records} records` : "none"}`,
      );
      parts.push(
        `Blood Reports: ${ds.blood_reports?.available ? `${ds.blood_reports.reports} reports` : "none"}`,
      );
      parts.push(
        `Diary: ${ds.diary?.available ? `${ds.diary.entries} entries` : "none"}`,
      );
      parts.push(
        `Medications: ${ds.medications?.available ? `${ds.medications.active} active` : "none"}`,
      );
      parts.push(
        `Diagnosis: ${ds.diagnosis?.available ? `${ds.diagnosis.conditions} conditions` : "none"}`,
      );
    }
  }

  // Score trend
  if (scoreHistory.length > 1) {
    parts.push(`\nSCORE TREND (last ${scoreHistory.length} records):`);
    for (const s of scoreHistory.slice(-4)) {
      parts.push(
        `  ${s.score_date}: Overall ${s.overall_score}, Cardio ${s.cardiovascular_score}, Sleep ${s.recovery_sleep_score}, Fitness ${s.physical_fitness_score}, Stress ${s.stress_mental_score}, Body ${s.body_metabolic_score}`,
      );
    }
  }

  // Biomarkers
  if (biomarkers.length > 0) {
    parts.push(`\nRECENT LAB VALUES (${biomarkers.length} biomarkers):`);
    // Deduplicate — show latest per biomarker
    const seen = new Set<string>();
    for (const b of biomarkers) {
      if (seen.has(b.biomarker_name)) continue;
      seen.add(b.biomarker_name);
      parts.push(
        `  ${b.biomarker_name}: ${b.value} ${b.unit} (ref: ${b.reference_range || "N/A"}, status: ${b.status || "unknown"}, date: ${b.report_date})`,
      );
      if (seen.size >= 25) break;
    }
  }

  // Medications
  if (medications.length > 0) {
    parts.push(`\nACTIVE MEDICATIONS (${medications.length}):`);
    for (const m of medications) {
      parts.push(
        `  ${m.medication_name} ${m.dosage || ""} — ${m.frequency || ""} (purpose: ${m.purpose || "unspecified"})`,
      );
    }
    // Adherence summary
    if (adherence.length > 0) {
      const taken = adherence.filter((a: any) => a.status === "taken").length;
      const total = adherence.length;
      parts.push(`  7-day adherence: ${taken}/${total} (${Math.round((taken / total) * 100)}%)`);
    }
  }

  // Diagnoses
  if (diagnoses.length > 0) {
    parts.push(`\nACTIVE CONDITIONS (${diagnoses.length}):`);
    for (const d of diagnoses) {
      parts.push(
        `  ${d.condition_name} (diagnosed: ${d.year_diagnosed || "unknown"}, status: ${d.status || "active"})`,
      );
    }
  }

  // Diary trends
  if (dailySummaries.length > 0) {
    parts.push(`\nLIFESTYLE DIARY (last ${dailySummaries.length} days):`);
    for (const s of dailySummaries.slice(0, 10)) {
      const line = [s.date];
      if (s.day_summary) line.push(s.day_summary);
      if (s.stress_level && s.stress_level !== "low")
        line.push(`stress:${s.stress_level}`);
      if (s.total_activity_minutes)
        line.push(`activity:${s.total_activity_minutes}min`);
      if (s.beverages?.chai) line.push(`chai:${s.beverages.chai}`);
      if (s.symptoms?.length) {
        const symNames = s.symptoms.map((sy: any) => sy.symptom || sy).slice(0, 3);
        line.push(`symptoms:${symNames.join(",")}`);
      }
      parts.push(`  ${line.join(" | ")}`);
    }
  }

  // Wearable summary (7 days)
  if (dailyActivity.length > 0 || sleepData.length > 0) {
    parts.push(`\nWEARABLE SUMMARY (last 7 days):`);

    if (dailyActivity.length > 0) {
      const avgSteps = Math.round(
        dailyActivity.reduce((s: number, d: any) => s + (d.step_count || 0), 0) /
          dailyActivity.length,
      );
      const avgCals = Math.round(
        dailyActivity.reduce(
          (s: number, d: any) => s + (d.calories_burned || 0),
          0,
        ) / dailyActivity.length,
      );
      parts.push(`  Avg Steps: ${avgSteps}, Avg Calories: ${avgCals}`);
    }

    if (sleepData.length > 0) {
      const avgSleep = Math.round(
        sleepData.reduce(
          (s: number, d: any) => s + (d.total_sleep_min || 0),
          0,
        ) / sleepData.length,
      );
      const avgEfficiency = Math.round(
        sleepData.reduce((s: number, d: any) => s + (d.efficiency || 0), 0) /
          sleepData.length,
      );
      parts.push(
        `  Avg Sleep: ${Math.floor(avgSleep / 60)}h ${avgSleep % 60}m, Avg Efficiency: ${avgEfficiency}%`,
      );
    }

    if (stressData.length > 0) {
      const avgStress = Math.round(
        stressData.reduce((s: number, d: any) => s + (d.score || 0), 0) /
          stressData.length,
      );
      parts.push(`  Avg Stress Score: ${avgStress} (Samsung scale)`);
    }

    if (exerciseData.length > 0) {
      parts.push(`  Exercises this week: ${exerciseData.length}`);
      for (const e of exerciseData.slice(0, 5)) {
        const durMin = Math.round((e.duration_ms || 0) / 60000);
        parts.push(
          `    ${e.exercise_type}: ${durMin}min, ${e.calories_burned || 0} cal, HR ${e.mean_heart_rate || "N/A"}`,
        );
      }
    }
  }

  // Menstrual Cycle Data (if enabled)
  if (cycleData.length > 0) {
    parts.push(`\nMENSTRUAL CYCLE DATA:`);
    parts.push(`Recent cycles: ${cycleData.map((c: any) => `Started ${c.period_start}, length ${c.cycle_length || '?'} days, period ${c.period_length || '?'} days`).join('; ')}`);

    // Compute current phase from latest cycle
    const latest = cycleData[0];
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
      else phase = 'late (period may be delayed)';

      parts.push(`Current phase: ${phase}, Day ${dayOfCycle} of cycle`);
    }

    if (cycleDailyLog.length > 0) {
      parts.push(`Recent cycle symptoms: ${cycleDailyLog.slice(0, 7).map((l: any) => `${l.log_date}: flow=${l.flow_intensity || 'none'}, mood=${l.mood || '?'}, energy=${l.energy_level || '?'}, symptoms=${JSON.stringify(l.symptoms || [])}`).join('; ')}`);
    }

    parts.push(`\nIMPORTANT CYCLE CONTEXT:`);
    parts.push(`- During menstrual phase: reduced energy, sleep disruption, and elevated stress are NORMAL. Do NOT flag these as health concerns.`);
    parts.push(`- During luteal phase: PMS symptoms, mood changes, water retention, and sleep changes are NORMAL.`);
    parts.push(`- Only flag cycle-related metrics as concerning if they significantly exceed typical cycle patterns.`);
    parts.push(`- When discussing trends, note which changes correlate with cycle phase vs genuine health shifts.`);
  }

  parts.push(
    `\nProvide comprehensive weekly health insights in the specified JSON format.`,
  );

  return parts.join("\n");
}

// ============================
// Safe fetch wrapper
// ============================

async function safeFetch<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (err) {
    console.warn("[generate-health-insights] Data fetch warning:", err);
    return [] as any;
  }
}
