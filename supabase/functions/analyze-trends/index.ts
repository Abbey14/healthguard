// supabase/functions/analyze-trends/index.ts
// Deno Edge Function — AI-powered longitudinal biomarker trend analysis
// Deploy: npx supabase functions deploy analyze-trends --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { callOpenRouter, estimateCost, getModelJsonInstruction } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const MODEL = "anthropic/claude-sonnet-5";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SYSTEM_PROMPT = `You are a longitudinal health analyst reviewing a patient's biomarker trends across multiple blood reports over time. Your role is to:
1. IDENTIFY PATTERNS — Not just individual changes, but connections between biomarkers
2. ASSESS TREATMENT EFFECTIVENESS — Compare progress against treatment targets
3. DETECT EARLY SIGNALS — Catch concerning trends before they become clinical problems
4. CELEBRATE WINS — Acknowledge improvements to motivate the patient
5. GIVE ACTIONABLE NEXT STEPS — What to test next, what to discuss with doctor

Context: This is an Indian patient using a preventive health platform. Be specific about Indian health context (e.g., metabolic syndrome patterns common in Indians, Indian reference ranges where they differ from Western ones).

IMPORTANT RULES:
* Be data-driven. Reference specific numbers and dates.
* Don't just list changes — explain WHY they matter and HOW they connect.
* If a biomarker improved while another worsened, look for connections.
* If treatment targets exist, explicitly assess progress toward each one.
* Distinguish between statistically meaningful changes (>5%) and noise (<3%).
* For borderline values, note Indian-specific thresholds where relevant (e.g., BMI 23 not 25, HbA1c 5.7 not 6.0).

Return ONLY valid JSON with this structure:
{
  "overall_trajectory": "improving" | "stable" | "declining" | "mixed",
  "confidence": "high" | "medium" | "low",
  "executive_summary": "2-3 sentence summary of overall health trajectory. Be specific with numbers.",
  "key_wins": [
    {
      "title": "Short win title",
      "detail": "Specific explanation with numbers",
      "biomarkers": ["Triglycerides", "HDL"],
      "significance": "high" | "medium"
    }
  ],
  "key_concerns": [
    {
      "title": "Short concern title",
      "detail": "What's happening and why it matters",
      "biomarkers": ["HbA1c"],
      "urgency": "monitor" | "discuss_with_doctor" | "urgent",
      "suggested_action": "What to do about it"
    }
  ],
  "stable_areas": [
    {
      "title": "Area that's stable",
      "biomarkers": ["TSH", "T3"],
      "assessment": "Stable within normal range — good" | "Stable but still abnormal — needs attention"
    }
  ],
  "treatment_assessment": {
    "overall_effectiveness": "effective" | "partially_effective" | "too_early" | "ineffective" | "no_targets",
    "summary": "Overall treatment plan assessment",
    "by_target": [
      {
        "biomarker": "Triglycerides",
        "baseline": 192,
        "current": 155,
        "target": 150,
        "progress_pct": 88,
        "assessment": "Near target — continue current approach",
        "on_track": true
      }
    ],
    "recommendations": ["Continue current supplement regimen", "Consider adding..."]
  },
  "cross_correlations": [
    {
      "pattern": "Description of cross-biomarker pattern",
      "biomarkers": ["Vitamin D", "Calcium", "PTH"],
      "clinical_significance": "What this pattern means clinically"
    }
  ],
  "next_steps": [
    {
      "action": "Specific action to take",
      "priority": "high" | "medium" | "low",
      "timeframe": "In 2 weeks" | "Next test" | "Discuss with doctor soon"
    }
  ],
  "retest_recommendations": [
    {
      "test": "Lipid Panel",
      "when": "6 weeks from last test",
      "reason": "Track TG trend toward target"
    }
  ],
  "health_age_assessment": "Based on biomarker trends, your metabolic health is [improving/stable/declining]. Key factors: ..."
}

${getModelJsonInstruction(MODEL)}`;

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);
  const startTime = Date.now();

  try {
    const body = await req.json();
    const { user_id, timelines, targets, patient_context, profile_id } = body;

    if (!user_id) {
      return new Response(
        JSON.stringify({ success: false, error: "user_id required" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    // Resolve profile_id: use provided value or fall back to default profile
    let effectiveProfileId = profile_id;
    if (!effectiveProfileId && user_id) {
      const { data: defaultProfile } = await supabaseAdmin
        .from('health_profiles')
        .select('id')
        .eq('auth_user_id', user_id)
        .eq('is_default', true)
        .maybeSingle();
      effectiveProfileId = defaultProfile?.id || '';
    }

    if (!timelines || timelines.length === 0) {
      return new Response(
        JSON.stringify({ success: false, error: "No biomarker timelines provided" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    console.log(`[analyze-trends] Starting for user=${user_id}, ${timelines.length} timelines, ${(targets || []).length} targets`);

    // Build user message
    const timelineText = timelines.map((t: any) => {
      const points = (t.data_points || [])
        .map((p: any) => `${p.date}: ${p.value} ${t.unit || ""} (${p.status})`)
        .join(" → ");
      return `${t.biomarker_name} [${t.category}]:\n  ${points}\n  Trend: ${t.trend} (${t.change_percent != null ? t.change_percent + "% change" : "baseline only"})\n  Reference: ${t.ref_min || "?"}-${t.ref_max || "?"} ${t.unit || ""}`;
    }).join("\n\n");

    let userMessage = `BIOMARKER TRENDS ACROSS ${timelines.length} BIOMARKERS:\n\n${timelineText}`;

    if (targets && targets.length > 0) {
      const targetText = targets.map((t: any) =>
        `${t.biomarker_name}: Baseline ${t.baseline_value} → Target ${t.target_value ?? "normalize"} (${t.target_direction}) by ${t.target_deadline}. Current: ${t.latest_value || "no follow-up yet"}. Progress: ${t.progress_pct || 0}%`
      ).join("\n");
      userMessage += `\n\nTREATMENT TARGETS:\n${targetText}`;
    }

    if (patient_context) {
      userMessage += `\n\nPATIENT CONTEXT:\n${patient_context}`;
    }

    // Call AI
    const result = await callOpenRouter({
      model: MODEL,
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user", content: userMessage },
      ],
      temperature: 0.3,
      max_tokens: 4000,
      timeout_ms: 55000,
      user_id,
    });

    if (!result.success) {
      console.error("[analyze-trends] AI call failed:", result.error);
      return new Response(
        JSON.stringify({ success: false, error: result.error }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    // Parse JSON
    const analysis = extractJSON<any>(result.content);
    if (!analysis) {
      console.error("[analyze-trends] Failed to parse AI response");
      return new Response(
        JSON.stringify({ success: false, error: "Failed to parse AI analysis" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    const cost = estimateCost(MODEL, result.usage);
    const genTime = Math.round((Date.now() - startTime) / 1000);

    // Collect unique report IDs from timelines
    const reportIds = new Set<string>();
    for (const tl of timelines) {
      for (const dp of tl.data_points || []) {
        if (dp.report_id) reportIds.add(dp.report_id);
      }
    }

    // Compute date range
    let dateStart: string | null = null;
    let dateEnd: string | null = null;
    for (const tl of timelines) {
      const points = tl.data_points || [];
      if (points.length > 0) {
        const first = points[0].date;
        const last = points[points.length - 1].date;
        if (!dateStart || first < dateStart) dateStart = first;
        if (!dateEnd || last > dateEnd) dateEnd = last;
      }
    }

    // Save to cache
    const { error: saveError } = await supabaseAdmin
      .from("longitudinal_analysis")
      .insert({
        user_id,
        profile_id: effectiveProfileId,
        report_ids: Array.from(reportIds),
        report_count: reportIds.size,
        date_range_start: dateStart,
        date_range_end: dateEnd,
        ai_analysis: analysis,
        ai_model: result.model,
        ai_cost_usd: cost,
        generation_time_seconds: genTime,
      });

    if (saveError) {
      console.warn("[analyze-trends] Failed to cache analysis:", saveError.message);
    }

    console.log(`[analyze-trends] Completed in ${genTime}s, cost=$${cost}`);

    return new Response(
      JSON.stringify({
        success: true,
        analysis,
        cached: false,
        model: result.model,
        cost_usd: cost,
        generation_time_seconds: genTime,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[analyze-trends] ERROR:", msg);
    return new Response(
      JSON.stringify({ success: false, error: msg }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  }
});
