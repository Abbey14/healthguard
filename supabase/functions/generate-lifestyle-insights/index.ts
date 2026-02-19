// supabase/functions/generate-lifestyle-insights/index.ts
// Deno Edge Function — Lifestyle Patterns: compute stats + AI correlation analysis
// Deploy: npx supabase functions deploy generate-lifestyle-insights --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { callOpenRouter, getModelJsonInstruction, estimateCost, logAIUsage } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";
import { TEXT_MODEL } from "../_shared/model-config.ts";
import { getApiKey } from "../_shared/get-api-key.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

Deno.serve(async (req) => {
  const corsResp = handleCors(req);
  if (corsResp) return corsResp;

  try {
    const { profile_id, user_id, period_type, period_start, period_end } = await req.json();

    if (!profile_id || !user_id || !period_type || !period_start || !period_end) {
      return errorResponse("Missing required fields: profile_id, user_id, period_type, period_start, period_end", 400);
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Get API key
    const apiKey = await getApiKey("openrouter", user_id);
    if (!apiKey) {
      return errorResponse("No OpenRouter API key configured. Add one in Settings.", 400);
    }

    // Delete existing summary for this period (regenerate)
    await supabase
      .from("lifestyle_summaries")
      .delete()
      .eq("profile_id", profile_id)
      .eq("period_type", period_type)
      .eq("period_start", period_start);

    // Create placeholder record
    const periodLabel = period_type === "weekly"
      ? `${formatDate(period_start)} – ${formatDate(period_end)}`
      : formatMonth(period_start);

    const { data: summary, error: insertError } = await supabase
      .from("lifestyle_summaries")
      .insert({
        user_id,
        profile_id,
        period_type,
        period_start,
        period_end,
        period_label: periodLabel,
        stats: {},
        sparklines: {},
        status: "computing",
      })
      .select()
      .single();

    if (insertError) throw insertError;

    console.log(`[lifestyle-insights] Computing stats for ${period_type} ${period_start} to ${period_end}`);

    // ============================
    // PHASE 1: COMPUTE STATS
    // ============================

    const days = getDaysInRange(period_start, period_end);
    const numDays = days.length;

    // --- Wearable Data ---
    const { data: wearable } = await supabase
      .from("wearable_data")
      .select("*")
      .eq("profile_id", profile_id)
      .gte("date", period_start)
      .lte("date", period_end)
      .order("date", { ascending: true });

    const wearableByDate = new Map<string, any>();
    for (const w of wearable || []) {
      wearableByDate.set(w.date, w);
    }

    // Steps
    const stepsData = (wearable || []).filter((w: any) => w.steps != null);
    const stepsValues = stepsData.map((w: any) => w.steps);
    const stepsSparkline = days.map(d => wearableByDate.get(d)?.steps ?? null);

    const activityStats = stepsValues.length > 0 ? {
      avg_steps: Math.round(stepsValues.reduce((a: number, b: number) => a + b, 0) / stepsValues.length),
      max_steps: Math.max(...stepsValues),
      min_steps: Math.min(...stepsValues),
      max_steps_day: stepsData.find((w: any) => w.steps === Math.max(...stepsValues))?.date,
      min_steps_day: stepsData.find((w: any) => w.steps === Math.min(...stepsValues))?.date,
      total_steps: stepsValues.reduce((a: number, b: number) => a + b, 0),
      active_days: stepsValues.filter((s: number) => s >= 5000).length,
      days_with_data: stepsValues.length,
      avg_calories_burned: Math.round(
        (wearable || []).filter((w: any) => w.calories_burned != null)
          .reduce((a: number, w: any) => a + w.calories_burned, 0) /
          Math.max((wearable || []).filter((w: any) => w.calories_burned != null).length, 1)
      ),
    } : null;

    // Sleep
    const sleepData = (wearable || []).filter((w: any) => w.sleep_duration_minutes != null);
    const sleepHours = sleepData.map((w: any) => Math.round((w.sleep_duration_minutes / 60) * 10) / 10);
    const sleepSparkline = days.map(d => {
      const w = wearableByDate.get(d);
      return w?.sleep_duration_minutes != null ? Math.round((w.sleep_duration_minutes / 60) * 10) / 10 : null;
    });

    const sleepStats = sleepHours.length > 0 ? {
      avg_hours: Math.round(sleepHours.reduce((a: number, b: number) => a + b, 0) / sleepHours.length * 10) / 10,
      max_hours: Math.max(...sleepHours),
      min_hours: Math.min(...sleepHours),
      best_day: sleepData[sleepHours.indexOf(Math.max(...sleepHours))]?.date,
      worst_day: sleepData[sleepHours.indexOf(Math.min(...sleepHours))]?.date,
      days_with_data: sleepHours.length,
      avg_sleep_score: sleepData.filter((w: any) => w.sleep_score != null).length > 0
        ? Math.round(sleepData.filter((w: any) => w.sleep_score != null).reduce((a: number, w: any) => a + w.sleep_score, 0) / sleepData.filter((w: any) => w.sleep_score != null).length)
        : null,
    } : null;

    // Heart Rate
    const hrData = (wearable || []).filter((w: any) => w.resting_heart_rate != null || w.avg_heart_rate != null);
    const hrValues = hrData.map((w: any) => w.resting_heart_rate || w.avg_heart_rate);
    const hrSparkline = days.map(d => {
      const w = wearableByDate.get(d);
      return w?.resting_heart_rate || w?.avg_heart_rate || null;
    });

    const heartRateStats = hrValues.length > 0 ? {
      avg_resting: Math.round(hrValues.reduce((a: number, b: number) => a + b, 0) / hrValues.length),
      max: Math.max(...hrValues),
      min: Math.min(...hrValues),
      days_with_data: hrValues.length,
    } : null;

    // Blood Pressure
    const bpData = (wearable || []).filter((w: any) => w.systolic_bp != null);
    const bpStats = bpData.length > 0 ? {
      avg_systolic: Math.round(bpData.reduce((a: number, w: any) => a + w.systolic_bp, 0) / bpData.length),
      avg_diastolic: Math.round(bpData.reduce((a: number, w: any) => a + w.diastolic_bp, 0) / bpData.length),
      readings_count: bpData.length,
    } : null;

    // SpO2
    const spo2Data = (wearable || []).filter((w: any) => w.spo2_avg != null);
    const spo2Stats = spo2Data.length > 0 ? {
      avg: Math.round(spo2Data.reduce((a: number, w: any) => a + w.spo2_avg, 0) / spo2Data.length * 10) / 10,
      min: Math.min(...spo2Data.map((w: any) => w.spo2_min ?? w.spo2_avg)),
    } : null;

    // --- Body Composition (Weight) ---
    const { data: bodyComp } = await supabase
      .from("body_composition")
      .select("weight_kg, measured_at")
      .eq("profile_id", profile_id)
      .gte("measured_at", period_start + "T00:00:00")
      .lte("measured_at", period_end + "T23:59:59")
      .order("measured_at", { ascending: true });

    const weightByDate = new Map<string, number>();
    for (const bc of bodyComp || []) {
      const d = bc.measured_at?.split("T")[0];
      if (d && bc.weight_kg) weightByDate.set(d, bc.weight_kg);
    }

    const weightSparkline = days.map(d => weightByDate.get(d) ?? null);
    const weightEntries = [...weightByDate.entries()].sort((a, b) => a[0].localeCompare(b[0]));
    const weightValues = weightEntries.map(([, v]) => v);

    const weightStats = weightValues.length > 0 ? {
      start: weightValues[0],
      end: weightValues[weightValues.length - 1],
      change: Math.round((weightValues[weightValues.length - 1] - weightValues[0]) * 10) / 10,
      min: Math.min(...weightValues),
      max: Math.max(...weightValues),
      measurements: weightValues.length,
      trend: weightValues[weightValues.length - 1] > weightValues[0] ? "up"
        : weightValues[weightValues.length - 1] < weightValues[0] ? "down" : "stable",
    } : null;

    // --- Medication Adherence ---
    const { data: adherence } = await supabase
      .from("medication_adherence")
      .select("medication_id, date, status")
      .eq("profile_id", profile_id)
      .gte("date", period_start)
      .lte("date", period_end)
      .order("date", { ascending: true });

    const { data: currentMeds } = await supabase
      .from("medications_tracker")
      .select("id, medication_name, custom_name")
      .eq("profile_id", profile_id)
      .eq("status", "current");

    const medNameMap = new Map<string, string>();
    for (const m of currentMeds || []) {
      medNameMap.set(m.id, m.custom_name || m.medication_name || "Unknown");
    }

    // Per-day adherence
    const adherenceByDate = new Map<string, { taken: number; total: number }>();
    for (const a of adherence || []) {
      if (!adherenceByDate.has(a.date)) adherenceByDate.set(a.date, { taken: 0, total: 0 });
      const day = adherenceByDate.get(a.date)!;
      day.total++;
      if (a.status === "taken") day.taken++;
    }

    const adherenceSparkline = days.map(d => {
      const day = adherenceByDate.get(d);
      if (!day || day.total === 0) return null;
      return Math.round((day.taken / day.total) * 100);
    });

    // Per-medication adherence
    const medAdherenceMap = new Map<string, { name: string; taken: number; total: number }>();
    for (const a of adherence || []) {
      if (!medAdherenceMap.has(a.medication_id)) {
        medAdherenceMap.set(a.medication_id, { name: medNameMap.get(a.medication_id) || "Unknown", taken: 0, total: 0 });
      }
      const med = medAdherenceMap.get(a.medication_id)!;
      med.total++;
      if (a.status === "taken") med.taken++;
    }

    const totalAdherence = (adherence || []).length;
    const totalTaken = (adherence || []).filter((a: any) => a.status === "taken").length;
    const totalMissed = (adherence || []).filter((a: any) => a.status === "missed").length;
    const totalSkipped = (adherence || []).filter((a: any) => a.status === "skipped").length;

    let mostMissedMed: string | null = null;
    let bestAdherenceMed: string | null = null;
    let worstRate = 101;
    let bestRate = -1;
    for (const [, med] of medAdherenceMap) {
      const rate = med.total > 0 ? (med.taken / med.total) * 100 : 0;
      if (rate < worstRate) { worstRate = rate; mostMissedMed = med.name; }
      if (rate > bestRate) { bestRate = rate; bestAdherenceMed = med.name; }
    }

    const medicationStats = totalAdherence > 0 ? {
      adherence_rate: Math.round((totalTaken / totalAdherence) * 100),
      total_due: totalAdherence,
      total_taken: totalTaken,
      total_missed: totalMissed,
      total_skipped: totalSkipped,
      most_missed_med: mostMissedMed,
      best_adherence_med: bestAdherenceMed,
      per_medication: [...medAdherenceMap.entries()].map(([, m]) => ({
        name: m.name,
        rate: Math.round((m.taken / m.total) * 100),
        taken: m.taken,
        total: m.total,
      })),
    } : null;

    // --- Checklist ---
    const { data: checklistAdh } = await supabase
      .from("checklist_adherence")
      .select("date, total_items, completed_items, adherence_pct")
      .eq("user_id", user_id)
      .gte("date", period_start)
      .lte("date", period_end)
      .order("date", { ascending: true });

    const checklistByDate = new Map<string, any>();
    for (const c of checklistAdh || []) {
      checklistByDate.set(c.date, c);
    }

    const checklistSparkline = days.map(d => {
      const c = checklistByDate.get(d);
      return c?.adherence_pct != null ? Math.round(c.adherence_pct) : null;
    });

    const clTotal = (checklistAdh || []).reduce((a: number, c: any) => a + (c.total_items || 0), 0);
    const clCompleted = (checklistAdh || []).reduce((a: number, c: any) => a + (c.completed_items || 0), 0);

    const checklistStats = clTotal > 0 ? {
      avg_completion_rate: Math.round((clCompleted / clTotal) * 100),
      total_items: clTotal,
      total_completed: clCompleted,
      days_with_data: (checklistAdh || []).length,
    } : null;

    // --- Diary Entries ---
    const { data: diaryEntries } = await supabase
      .from("lifestyle_diary")
      .select("id, created_at, date, extracted_data, extraction_status")
      .eq("profile_id", profile_id)
      .gte("date", period_start)
      .lte("date", period_end)
      .eq("extraction_status", "completed")
      .order("created_at", { ascending: true });

    const moodCounts = new Map<string, number>();
    const symptomCounts = new Map<string, number>();
    let lateDinnerCount = 0;
    let waterMentionDays = 0;
    const diaryByDate = new Map<string, number>();

    for (const entry of diaryEntries || []) {
      const date = entry.date || entry.created_at?.split("T")[0];
      diaryByDate.set(date, (diaryByDate.get(date) || 0) + 1);

      const extracted = entry.extracted_data;
      if (!extracted) continue;

      // Mood
      if (extracted.energy_mood && Array.isArray(extracted.energy_mood)) {
        for (const m of extracted.energy_mood) {
          if (m.tag) {
            const tag = m.tag.toLowerCase();
            moodCounts.set(tag, (moodCounts.get(tag) || 0) + 1);
          }
        }
      }

      // Symptoms
      if (extracted.symptoms && Array.isArray(extracted.symptoms)) {
        for (const s of extracted.symptoms) {
          const name = typeof s === "string" ? s : s.symptom;
          if (name) symptomCounts.set(name, (symptomCounts.get(name) || 0) + 1);
        }
      }

      // Late dinners (after 9 PM)
      if (extracted.meals && Array.isArray(extracted.meals)) {
        for (const meal of extracted.meals) {
          if (meal.type === "dinner" && meal.time) {
            const hour = parseInt(meal.time.split(":")[0]);
            if (hour >= 21) lateDinnerCount++;
          }
        }
      }

      // Water mentions
      if (extracted.beverages?.water?.glasses || extracted.beverages?.water?.adequate_mentioned) {
        waterMentionDays++;
      }
    }

    const sortedMoods = [...moodCounts.entries()].sort((a, b) => b[1] - a[1]);
    const sortedSymptoms = [...symptomCounts.entries()].sort((a, b) => b[1] - a[1]);

    const diaryStats = (diaryEntries || []).length > 0 ? {
      total_entries: diaryEntries!.length,
      avg_entries_per_day: Math.round((diaryEntries!.length / numDays) * 10) / 10,
      common_moods: sortedMoods.slice(0, 5).map(([mood, count]) => ({ mood, count })),
      common_symptoms: sortedSymptoms.slice(0, 5).map(([symptom, count]) => ({ symptom, count })),
      late_dinners_count: lateDinnerCount,
      water_mention_days: waterMentionDays,
      days_with_entries: diaryByDate.size,
    } : null;

    // --- Previous Period Comparison ---
    const prevStart = period_type === "weekly"
      ? shiftDate(period_start, -7)
      : getPreviousMonthStart(period_start);

    const { data: prevSummary } = await supabase
      .from("lifestyle_summaries")
      .select("stats")
      .eq("profile_id", profile_id)
      .eq("period_type", period_type)
      .eq("period_start", prevStart)
      .maybeSingle();

    let periodComparison: any = null;
    if (prevSummary?.stats) {
      const prev = prevSummary.stats as any;
      periodComparison = {
        steps_change_pct: activityStats && prev.activity?.avg_steps
          ? Math.round(((activityStats.avg_steps - prev.activity.avg_steps) / prev.activity.avg_steps) * 100)
          : null,
        sleep_change_pct: sleepStats && prev.sleep?.avg_hours
          ? Math.round(((sleepStats.avg_hours - prev.sleep.avg_hours) / prev.sleep.avg_hours) * 100)
          : null,
        adherence_change_pct: medicationStats && prev.medication?.adherence_rate != null
          ? medicationStats.adherence_rate - prev.medication.adherence_rate
          : null,
        weight_change: weightStats && prev.weight?.end
          ? Math.round((weightStats.end - prev.weight.end) * 10) / 10
          : null,
        checklist_change_pct: checklistStats && prev.checklist?.avg_completion_rate != null
          ? checklistStats.avg_completion_rate - prev.checklist.avg_completion_rate
          : null,
      };
    }

    // Assemble stats
    const stats = {
      activity: activityStats,
      sleep: sleepStats,
      heart_rate: heartRateStats,
      blood_pressure: bpStats,
      spo2: spo2Stats,
      weight: weightStats,
      medication: medicationStats,
      checklist: checklistStats,
      diary: diaryStats,
      period_comparison: periodComparison,
    };

    const sparklines = {
      steps: stepsSparkline,
      sleep: sleepSparkline,
      weight: weightSparkline,
      adherence: adherenceSparkline,
      heart_rate: hrSparkline,
      checklist: checklistSparkline,
    };

    // Update record with computed stats
    await supabase
      .from("lifestyle_summaries")
      .update({ stats, sparklines, status: "generating_ai" })
      .eq("id", summary.id);

    console.log(`[lifestyle-insights] Stats computed. Generating AI insights...`);

    // ============================
    // PHASE 2: AI INSIGHTS
    // ============================

    const { data: profile } = await supabase
      .from("health_profiles")
      .select("name, date_of_birth, gender")
      .eq("id", profile_id)
      .maybeSingle();

    const age = profile?.date_of_birth
      ? Math.floor((Date.now() - new Date(profile.date_of_birth).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
      : null;

    const model = TEXT_MODEL;
    const jsonInstruction = getModelJsonInstruction(model);

    const systemPrompt = `You are a health analytics AI specializing in lifestyle pattern analysis for Indian users. Analyze aggregated health data to find meaningful correlations, patterns, and actionable insights.

IMPORTANT:
- Be specific with numbers — reference actual values from the data
- Look for CORRELATIONS between different metrics (e.g., sleep vs steps, medication adherence vs mood)
- Be India-specific where relevant (dietary patterns, lifestyle, common health concerns)
- Prioritize actionable insights over generic advice
- If data is sparse for a category, acknowledge it briefly and focus on what IS available
- Keep language simple and encouraging
- Highlight POSITIVE trends as much as warnings

${jsonInstruction}`;

    const userPrompt = `Analyze this ${period_type} health data for ${profile?.name || "the user"}${age ? ` (${age}y, ${profile?.gender || "unknown"})` : ""}.

PERIOD: ${periodLabel}

COMPUTED STATS:
${JSON.stringify(stats, null, 2)}

DAILY SPARKLINE DATA (one value per day, null = no data):
Steps: ${JSON.stringify(stepsSparkline)}
Sleep hours: ${JSON.stringify(sleepSparkline)}
Medication adherence %: ${JSON.stringify(adherenceSparkline)}
Checklist completion %: ${JSON.stringify(checklistSparkline)}
Weight (kg): ${JSON.stringify(weightSparkline)}
Heart rate: ${JSON.stringify(hrSparkline)}

${periodComparison ? `COMPARISON VS PREVIOUS ${period_type.toUpperCase()}:\n${JSON.stringify(periodComparison, null, 2)}` : "No previous period data available for comparison."}

Respond with this exact JSON structure:
{
  "summary": "2-3 sentence overview highlighting the most important trends",
  "highlights": [
    { "type": "positive" | "warning" | "neutral", "emoji": "emoji", "text": "Specific observation with numbers" }
  ],
  "correlations": [
    { "strength": "strong" | "moderate" | "weak", "metrics": ["metric1", "metric2"], "description": "...", "evidence": "..." }
  ],
  "recommendations": [
    { "priority": "high" | "medium" | "low", "emoji": "emoji", "text": "Actionable recommendation", "reasoning": "..." }
  ],
  "patterns": [
    { "category": "sleep" | "activity" | "diet" | "medication" | "mood" | "weight", "description": "...", "days_affected": "..." }
  ],
  "health_score": {
    "score": 0-100,
    "label": "Needs Attention" | "Fair" | "Good" | "Very Good" | "Excellent",
    "breakdown": { "activity": 0-100, "sleep": 0-100, "medication": 0-100, "consistency": 0-100 },
    "explanation": "Brief explanation"
  }
}

Include 3-6 highlights, 1-4 correlations (only if data supports), 2-4 recommendations, 1-3 patterns. If a category has no data, skip it.`;

    const aiResult = await callOpenRouter({
      model,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      max_tokens: 4000,
      temperature: 0.3,
      api_key: apiKey,
    });

    // Log AI usage (fire-and-forget)
    logAIUsage(supabase, { user_id, profile_id, function_name: "generate-lifestyle-insights", result: aiResult }).catch(() => {});

    let aiInsights: any;
    if (aiResult.success && aiResult.content) {
      aiInsights = extractJSON(aiResult.content);
      if (!aiInsights) {
        aiInsights = {
          summary: "AI analysis could not be parsed. Stats are available below.",
          highlights: [], correlations: [], recommendations: [], patterns: [], health_score: null,
        };
      }
    } else {
      console.error("[lifestyle-insights] AI call failed:", aiResult.error);
      aiInsights = {
        summary: `AI analysis unavailable: ${aiResult.error_type}. Stats are shown below.`,
        highlights: [], correlations: [], recommendations: [], patterns: [], health_score: null,
      };
    }

    const cost = estimateCost(model, aiResult.usage);

    // Update with AI insights
    const { data: finalSummary, error: updateError } = await supabase
      .from("lifestyle_summaries")
      .update({
        ai_insights: aiInsights,
        ai_model: model,
        ai_cost_usd: cost,
        status: "completed",
      })
      .eq("id", summary.id)
      .select()
      .single();

    if (updateError) throw updateError;

    console.log(`[lifestyle-insights] Complete. Cost: $${cost}`);

    return jsonResponse({ summary: finalSummary });
  } catch (error: any) {
    console.error("[lifestyle-insights] Error:", error);
    return errorResponse(error.message || "Internal error", 500);
  }
});

// ============================
// Helpers
// ============================

function getDaysInRange(start: string, end: string): string[] {
  const days: string[] = [];
  const current = new Date(start + "T00:00:00");
  const last = new Date(end + "T00:00:00");
  while (current <= last) {
    days.push(current.toISOString().split("T")[0]);
    current.setDate(current.getDate() + 1);
  }
  return days;
}

function formatDate(dateStr: string): string {
  return new Date(dateStr + "T00:00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function formatMonth(dateStr: string): string {
  return new Date(dateStr + "T00:00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" });
}

function shiftDate(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

function getPreviousMonthStart(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00");
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
}
