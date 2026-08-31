// ============================================================
// supabase/functions/hrt-ai-insights/index.ts
// Deno Edge Function — HRT AI Correlation Analysis
// Deploy: supabase functions deploy hrt-ai-insights
// ============================================================

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const OPENAI_API_KEY = Deno.env.get("OPENAI_API_KEY");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type",
};

// ── Types ─────────────────────────────────────────────────────

interface DoseLog {
  medication_id: string;
  logged_at: string;
  dose_taken: number;
  dose_unit: string;
  status: "taken" | "skipped" | "delayed";
}

interface SymptomLog {
  logged_date: string;
  overall_wellbeing?: number;
  mood_score?: number;
  sleep_quality?: number;
  libido_score?: number;
  energy_level?: number;
  symptoms?: Record<string, number>;
}

interface LabResult {
  biomarker: string;
  value: number;
  unit: string;
  flag?: string;
}

interface RequestBody {
  dose_logs: DoseLog[];
  symptom_logs: SymptomLog[];
  lab_results: LabResult[];
}

interface HrtAiInsight {
  type: "correlation" | "warning" | "recommendation" | "trend";
  severity: "info" | "moderate" | "important";
  title: string;
  description: string;
  supporting_data?: {
    x_variable?: string;
    y_variable?: string;
    correlation?: number;
  };
  action_suggestion?: string;
}

// ── Helpers ───────────────────────────────────────────────────

function average(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((s, v) => s + v, 0) / nums.length;
}

function safeParse(val: unknown): number | null {
  const n = Number(val);
  return isNaN(n) ? null : n;
}

// Build a compact, token-efficient summary from raw arrays
function buildDataSummary(body: RequestBody): string {
  const { dose_logs, symptom_logs, lab_results } = body;

  // Dose summary
  const takenLogs = dose_logs.filter((l) => l.status === "taken");
  const skippedLogs = dose_logs.filter((l) => l.status === "skipped");
  const allDates = dose_logs.map((l) => l.logged_at).sort();
  const doseDateRange =
    allDates.length >= 2
      ? `${allDates[0].split("T")[0]} to ${allDates[allDates.length - 1].split("T")[0]}`
      : allDates[0]?.split("T")[0] ?? "unknown";

  // Dose intervals (days between consecutive injections)
  const takenDates = takenLogs.map((l) => new Date(l.logged_at).getTime()).sort();
  const intervals: number[] = [];
  for (let i = 1; i < takenDates.length; i++) {
    intervals.push((takenDates[i] - takenDates[i - 1]) / 86_400_000);
  }
  const avgInterval =
    intervals.length > 0 ? average(intervals).toFixed(1) : "N/A";
  const minInterval =
    intervals.length > 0 ? Math.min(...intervals).toFixed(1) : "N/A";
  const maxInterval =
    intervals.length > 0 ? Math.max(...intervals).toFixed(1) : "N/A";

  // Symptom averages
  const wellbeingVals = symptom_logs
    .map((l) => safeParse(l.overall_wellbeing))
    .filter((v): v is number => v !== null);
  const moodVals = symptom_logs
    .map((l) => safeParse(l.mood_score))
    .filter((v): v is number => v !== null);
  const sleepVals = symptom_logs
    .map((l) => safeParse(l.sleep_quality))
    .filter((v): v is number => v !== null);
  const energyVals = symptom_logs
    .map((l) => safeParse(l.energy_level))
    .filter((v): v is number => v !== null);
  const libidoVals = symptom_logs
    .map((l) => safeParse(l.libido_score))
    .filter((v): v is number => v !== null);

  // Top 5 most-logged symptom keys
  const symptomFreq: Record<string, number> = {};
  for (const log of symptom_logs) {
    for (const [key, val] of Object.entries(log.symptoms ?? {})) {
      if (val > 0) symptomFreq[key] = (symptomFreq[key] ?? 0) + 1;
    }
  }
  const topSymptoms = Object.entries(symptomFreq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([k, count]) => `${k}(${count}d)`)
    .join(", ");

  // Lab results: flag abnormals
  const flaggedLabs = lab_results
    .filter((r) => r.flag && r.flag !== "normal")
    .map((r) => `${r.biomarker}=${r.value}${r.unit}[${r.flag}]`)
    .join("; ");

  const normalLabs = lab_results
    .filter((r) => !r.flag || r.flag === "normal")
    .slice(0, 8)
    .map((r) => `${r.biomarker}=${r.value}${r.unit}`)
    .join("; ");

  // Day-of-week distribution of injections
  const dowCounts: number[] = new Array(7).fill(0);
  for (const log of takenLogs) {
    const dow = new Date(log.logged_at).getDay();
    dowCounts[dow]++;
  }
  const dowLabels = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const dowStr = dowCounts
    .map((c, i) => (c > 0 ? `${dowLabels[i]}:${c}` : null))
    .filter(Boolean)
    .join(", ");

  // Build timeline snapshot: pair symptom scores near injection dates
  // (simplified: weekly window average wellbeing 3 days post-injection)
  const postInjectionWellbeing: number[] = [];
  for (const doseTs of takenDates) {
    const window3d = wellbeingVals.filter((_, idx) => {
      const logDate = new Date(symptom_logs[idx]?.logged_date ?? "").getTime();
      return logDate >= doseTs && logDate <= doseTs + 3 * 86_400_000;
    });
    if (window3d.length > 0) postInjectionWellbeing.push(average(window3d));
  }
  const avgPostInjectionWellbeing =
    postInjectionWellbeing.length > 0
      ? average(postInjectionWellbeing).toFixed(1)
      : "insufficient data";

  return `
=== DOSE LOGS ===
Total logs: ${dose_logs.length} | Taken: ${takenLogs.length} | Skipped: ${skippedLogs.length}
Date range: ${doseDateRange}
Injection interval (days) — avg: ${avgInterval}, min: ${minInterval}, max: ${maxInterval}
Day-of-week distribution: ${dowStr || "insufficient data"}

=== SYMPTOM LOGS ===
Total logs: ${symptom_logs.length}
Avg overall wellbeing: ${wellbeingVals.length > 0 ? average(wellbeingVals).toFixed(2) : "N/A"} (n=${wellbeingVals.length})
Avg mood: ${moodVals.length > 0 ? average(moodVals).toFixed(2) : "N/A"} (n=${moodVals.length})
Avg sleep quality: ${sleepVals.length > 0 ? average(sleepVals).toFixed(2) : "N/A"} (n=${sleepVals.length})
Avg energy: ${energyVals.length > 0 ? average(energyVals).toFixed(2) : "N/A"} (n=${energyVals.length})
Avg libido: ${libidoVals.length > 0 ? average(libidoVals).toFixed(2) : "N/A"} (n=${libidoVals.length})
Most reported symptoms: ${topSymptoms || "none"}
Avg wellbeing within 3d post-injection: ${avgPostInjectionWellbeing}

=== LAB RESULTS ===
Total results: ${lab_results.length}
Flagged (abnormal): ${flaggedLabs || "none"}
Normal/recent labs: ${normalLabs || "none"}
`.trim();
}

const SYSTEM_PROMPT = `You are a hormone therapy clinical analyst AI.
Analyze the provided time-series data and identify statistically meaningful patterns. Focus on:
1. Correlations between dose timing and symptom scores (positive and negative)
2. Symptom patterns relative to injection/patch-change cycles
3. Lab value trends and their correlation to reported wellbeing scores
4. Days of week / time-of-day patterns in symptom burden
Return a JSON array of insights (max 6), each with:
{
  "type": "correlation|warning|recommendation|trend",
  "severity": "info|moderate|important",
  "title": "Short title",
  "description": "2-3 sentence explanation with specific data references",
  "supporting_data": { "x_variable": "...", "y_variable": "...", "correlation": 0.72 },
  "action_suggestion": "Optional actionable step"
}
Return ONLY valid JSON array, no markdown.`;

// ── Validation ────────────────────────────────────────────────

function validateInsight(raw: unknown): HrtAiInsight | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const validTypes = ["correlation", "warning", "recommendation", "trend"];
  const validSeverities = ["info", "moderate", "important"];
  if (!validTypes.includes(r.type as string)) return null;
  if (!validSeverities.includes(r.severity as string)) return null;
  if (typeof r.title !== "string" || r.title.length === 0) return null;
  if (typeof r.description !== "string" || r.description.length === 0) return null;

  const insight: HrtAiInsight = {
    type: r.type as HrtAiInsight["type"],
    severity: r.severity as HrtAiInsight["severity"],
    title: String(r.title).slice(0, 120),
    description: String(r.description).slice(0, 500),
  };

  if (r.supporting_data && typeof r.supporting_data === "object") {
    const sd = r.supporting_data as Record<string, unknown>;
    insight.supporting_data = {
      x_variable: typeof sd.x_variable === "string" ? sd.x_variable : undefined,
      y_variable: typeof sd.y_variable === "string" ? sd.y_variable : undefined,
      correlation: typeof sd.correlation === "number" ? sd.correlation : undefined,
    };
  }

  if (typeof r.action_suggestion === "string" && r.action_suggestion.length > 0) {
    insight.action_suggestion = r.action_suggestion.slice(0, 300);
  }

  return insight;
}

// ── Handler ───────────────────────────────────────────────────

Deno.serve(async (req: Request): Promise<Response> => {
  // CORS preflight
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  if (req.method !== "POST") {
    return new Response(
      JSON.stringify({ error: "Method not allowed" }),
      {
        status: 405,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }

  // ── Parse request body ──────────────────────────────────────
  let body: RequestBody;
  try {
    const raw = await req.json();
    body = raw as RequestBody;
  } catch {
    return new Response(
      JSON.stringify({ insights: [], error: "Invalid JSON body" }),
      {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }

  // ── Validate inputs ─────────────────────────────────────────
  if (
    !Array.isArray(body.dose_logs) ||
    !Array.isArray(body.symptom_logs) ||
    !Array.isArray(body.lab_results)
  ) {
    return new Response(
      JSON.stringify({
        insights: [],
        generated_at: new Date().toISOString(),
        error: "Missing required arrays: dose_logs, symptom_logs, lab_results",
      }),
      {
        status: 200, // return 200 with empty insights — never crash the client
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }

  // Check if there is enough data to analyse
  if (
    body.dose_logs.length === 0 &&
    body.symptom_logs.length === 0 &&
    body.lab_results.length === 0
  ) {
    return new Response(
      JSON.stringify({
        insights: [],
        generated_at: new Date().toISOString(),
        message: "Insufficient data for analysis. Log at least a few doses and symptoms to get AI insights.",
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }

  // ── Build structured summary ────────────────────────────────
  const dataSummary = buildDataSummary(body);

  // ── Call OpenAI ─────────────────────────────────────────────
  if (!OPENAI_API_KEY) {
    console.error("[hrt-ai-insights] OPENAI_API_KEY not configured");
    return new Response(
      JSON.stringify({
        insights: [],
        generated_at: new Date().toISOString(),
        error: "AI service not configured",
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }

  let insights: HrtAiInsight[] = [];
  try {
    const openaiRes = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        // Direct OpenAI API (this function bypasses _shared/openrouter.ts).
        // GPT-5+ models reject `temperature` and require `max_completion_tokens`
        // instead of `max_tokens` — both differ from the gpt-4o-mini call this replaced.
        model: "gpt-5.6-sol",
        max_completion_tokens: 4000, // raised: GPT-5 reasoning tokens share this budget
        messages: [
          {
            role: "system",
            content: SYSTEM_PROMPT,
          },
          {
            role: "user",
            content: `Analyse this HRT patient data summary and return insights as a JSON array:\n\n${dataSummary}`,
          },
        ],
      }),
    });

    if (!openaiRes.ok) {
      const errText = await openaiRes.text().catch(() => "unknown error");
      console.error(`[hrt-ai-insights] OpenAI error ${openaiRes.status}: ${errText}`);
      // Return empty insights gracefully — never crash the caller
      return new Response(
        JSON.stringify({
          insights: [],
          generated_at: new Date().toISOString(),
          error: `AI service error: ${openaiRes.status}`,
        }),
        {
          status: 200,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        },
      );
    }

    const openaiData = await openaiRes.json();
    const rawContent: string =
      openaiData?.choices?.[0]?.message?.content ?? "[]";

    // ── Parse and validate JSON response ───────────────────────
    let parsed: unknown;
    try {
      // Strip any accidental markdown fences
      const cleaned = rawContent
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```\s*$/, "")
        .trim();
      parsed = JSON.parse(cleaned);
    } catch (parseErr) {
      console.error("[hrt-ai-insights] JSON parse error:", parseErr, "raw:", rawContent.slice(0, 300));
      parsed = [];
    }

    if (!Array.isArray(parsed)) {
      console.warn("[hrt-ai-insights] AI returned non-array — wrapping");
      parsed = typeof parsed === "object" && parsed !== null ? [parsed] : [];
    }

    // Validate each insight; drop malformed ones
    insights = (parsed as unknown[])
      .map(validateInsight)
      .filter((i): i is HrtAiInsight => i !== null)
      .slice(0, 6); // max 6 insights
  } catch (err: unknown) {
    const errMsg = err instanceof Error ? err.message : String(err);
    console.error("[hrt-ai-insights] Unexpected error:", errMsg);
    // Return empty insights — never throw to caller
    return new Response(
      JSON.stringify({
        insights: [],
        generated_at: new Date().toISOString(),
        error: "Analysis failed — please try again later",
      }),
      {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }

  return new Response(
    JSON.stringify({
      insights,
      generated_at: new Date().toISOString(),
    }),
    {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    },
  );
});
