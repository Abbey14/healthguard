// ============================
// Generate Screening Recommendations — Multi-Stage AI Pipeline (Synchronous)
// Runs all stages inline and returns results directly (no background processing).
// Stage 1: Read Clinical Snapshot (1 query from clinical_state_snapshot table)
// Stage 2: Clinical State Analysis (Gemini 3.1 Pro) — 90s timeout
// Stage 3: Recommendation Synthesis (Gemini 3.1 Pro) — 90s timeout
// Total expected: 30-70s, well within Supabase 150s limit.
// ============================

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { corsHeaders, handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { callOpenRouter, logAIUsage, getModelJsonInstruction } from "../_shared/openrouter.ts";
import { TEXT_MODEL } from "../_shared/model-config.ts";
import { extractJSON } from "../_shared/json-parser.ts";

// ============================
// Types
// ============================

interface PatientContext {
  profile: {
    age: number;
    gender: string;
    height_cm: number | null;
    weight_kg: number | null;
    bmi: number | null;
    conditions: string[];
    family_history: string[];
    diagnoses: string[];
    allergies: string[];
  };
  blood_tests: Array<{
    test_name: string;
    panel_name: string | null;
    history: Array<{
      date: string;
      value: number;
      unit: string;
      ref_range_min: number | null;
      ref_range_max: number | null;
      status: string;
    }>;
    latest_value: number;
    latest_date: string;
    trend: "improving" | "worsening" | "stable" | "insufficient_data";
    times_tested: number;
  }>;
  diagnostic_tests: Array<{
    test_type: string;
    test_date: string;
    key_findings: string[];
    impression: string | null;
    abnormalities: string[];
  }>;
  cgm_summary: {
    has_data: boolean;
    days_of_data: number;
    avg_glucose: number | null;
    time_in_range_pct: number | null;
    gmi: number | null;
    latest_date: string | null;
  } | null;
  bp_summary: {
    has_data: boolean;
    latest_systolic: number | null;
    latest_diastolic: number | null;
    latest_date: string | null;
    avg_systolic_30d: number | null;
    trend: string | null;
  } | null;
  medications: Array<{
    name: string;
    type: string;
    dosage: string | null;
    frequency: string | null;
  }>;
  body_composition: {
    latest_weight_kg: number | null;
    latest_bmi: number | null;
    latest_body_fat_pct: number | null;
    latest_date: string | null;
  } | null;
  never_tested_categories: string[];
  today: string;
}

// ============================
// Main Handler
// ============================

Deno.serve(async (req: Request) => {
  const corsResp = handleCors(req);
  if (corsResp) return corsResp;

  try {
    const { profile_id, force_regenerate } = await req.json();
    if (!profile_id) return errorResponse("profile_id is required", 400);

    // Auth
    const authHeader = req.headers.get("authorization");
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    );

    // Get user from auth header
    const supabaseUser = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader ?? "" } } },
    );
    const { data: { user } } = await supabaseUser.auth.getUser();
    if (!user) return errorResponse("Unauthorized", 401);
    const userId = user.id;

    console.log(`[ScreeningRec] Starting for profile=${profile_id}, user=${userId.substring(0, 8)}, force=${!!force_regenerate}`);

    // ============================
    // Step 0: Check cache
    // ============================
    if (!force_regenerate) {
      const { data: existing } = await supabaseAdmin
        .from("screening_recommendations")
        .select("*")
        .eq("profile_id", profile_id)
        .in("status", ["current", "generating", "clinical_analysis_complete"])
        .limit(1);

      if (existing && existing.length > 0) {
        const cached = existing[0];

        // If still generating, return the existing record ID so frontend can poll
        if (cached.status === "generating" || cached.status === "clinical_analysis_complete") {
          console.log(`[ScreeningRec] Already in progress (${cached.status}), returning existing id=${cached.id}`);
          return jsonResponse({
            status: cached.status,
            recommendation_id: cached.id,
          }, 202);
        }

        // Check if cached results are still valid (compare against snapshot hash)
        const { data: currentSnap } = await supabaseAdmin
          .from("clinical_state_snapshot")
          .select("data_hash")
          .eq("profile_id", profile_id)
          .single();
        const currentHash = currentSnap?.data_hash || "unknown";
        if (cached.data_snapshot_hash === currentHash) {
          console.log("[ScreeningRec] Cache hit — returning cached recommendations");
          return jsonResponse({
            cached: true,
            id: cached.id,
            clinical_analysis: cached.clinical_analysis,
            recommendations: cached.recommendations,
            models_used: cached.models_used,
            total_cost_usd: cached.total_cost_usd,
            user_selections: cached.user_selections,
            dismissed_tests: cached.dismissed_tests,
            generated_at: cached.generated_at,
          });
        }
        console.log("[ScreeningRec] Cache stale — data changed, regenerating");
        // Mark old one as stale
        await supabaseAdmin
          .from("screening_recommendations")
          .update({ status: "stale" })
          .eq("id", cached.id);
      }
    } else {
      // Force regenerate: mark any existing as stale
      await supabaseAdmin
        .from("screening_recommendations")
        .update({ status: "stale" })
        .eq("profile_id", profile_id)
        .in("status", ["current", "generating", "clinical_analysis_complete"]);
    }

    // ============================
    // Create DB record immediately with "generating" status
    // ============================
    const { data: newRec, error: insertError } = await supabaseAdmin
      .from("screening_recommendations")
      .insert({
        profile_id,
        status: "generating",
        clinical_analysis: null,
        recommendations: null,
        models_used: null,
        generated_at: new Date().toISOString(),
      })
      .select("id")
      .single();

    if (insertError || !newRec) {
      console.error("[ScreeningRec] Failed to create record:", insertError?.message);
      return errorResponse("Failed to start generation", 500);
    }

    const recommendationId = newRec.id;
    console.log(`[ScreeningRec] Created record id=${recommendationId}, starting inline processing`);

    // ============================
    // Inline Processing (no more EdgeRuntime.waitUntil — runs synchronously)
    // Models: Gemini 3.1 Pro for both stages (Anthropic hangs on large payloads from edge functions)
    // ============================
    const stage2Model = "google/gemini-3.1-pro-preview"; // was TEXT_MODEL (anthropic/claude-sonnet-4.6) — switched due to Anthropic API timeouts
    const stage3Model = "google/gemini-3.1-pro-preview";

    try {
      // ============================
      // Stage 1: Read Clinical Snapshot (1 query, ~18KB)
      // ============================
      console.log(`[ScreeningRec:${recommendationId.substring(0, 8)}] Stage 1: Reading clinical snapshot...`);
      let snapshotRow: { snapshot: any; data_hash: string; updated_at?: string } | null = null;

      const { data: snapData, error: snapError } = await supabaseAdmin
        .from("clinical_state_snapshot")
        .select("snapshot, data_hash, updated_at")
        .eq("profile_id", profile_id)
        .single();

      if (snapError || !snapData?.snapshot) {
        console.error(`[ScreeningRec:${recommendationId.substring(0, 8)}] No snapshot found, generating on-the-fly...`);
        // Fallback: call update-clinical-snapshot to generate it, then re-read
        const snapGenResp = await fetch(
          `${Deno.env.get("SUPABASE_URL")}/functions/v1/update-clinical-snapshot`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "Authorization": `Bearer ${Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")}`,
            },
            body: JSON.stringify({ profile_id }),
          }
        );
        if (!snapGenResp.ok) {
          await supabaseAdmin
            .from("screening_recommendations")
            .update({ status: "failed", error_message: "Failed to generate clinical snapshot" })
            .eq("id", recommendationId);
          return jsonResponse({ recommendation_id: recommendationId, status: "failed", error: "Failed to generate clinical snapshot" });
        }
        // Re-read
        const { data: freshSnap } = await supabaseAdmin
          .from("clinical_state_snapshot")
          .select("snapshot, data_hash")
          .eq("profile_id", profile_id)
          .single();
        if (!freshSnap?.snapshot) {
          await supabaseAdmin
            .from("screening_recommendations")
            .update({ status: "failed", error_message: "Snapshot generation failed" })
            .eq("id", recommendationId);
          return jsonResponse({ recommendation_id: recommendationId, status: "failed", error: "Snapshot generation failed" });
        }
        snapshotRow = freshSnap as any;
      } else {
        snapshotRow = snapData as any;
      }

      const snapshot = snapshotRow!.snapshot;
      const snapshotHash = snapshotRow!.data_hash || "unknown";
      console.log(`[ScreeningRec:${recommendationId.substring(0, 8)}] Stage 1 complete. Snapshot size: ${JSON.stringify(snapshot).length} chars, hash: ${snapshotHash}`);

      // Validate snapshot has basic profile data
      if (!snapshot.profile?.age && !snapshot.profile?.gender) {
        await supabaseAdmin
          .from("screening_recommendations")
          .update({ status: "failed", error_message: "Profile is incomplete — please fill in age and gender first" })
          .eq("id", recommendationId);
        return jsonResponse({ recommendation_id: recommendationId, status: "failed", error: "Profile is incomplete — please fill in age and gender first" });
      }

      // ============================
      // Stage 2: Clinical State Analysis (Sonnet 4.6) — 90s timeout
      // ============================
      console.log(`[ScreeningRec:${recommendationId.substring(0, 8)}] Stage 2: Clinical analysis with ${stage2Model}...`);
      const stage2SystemPrompt = buildStage2SystemPrompt(stage2Model);
      const stage2UserMessage = `Here is the patient's clinical snapshot (pre-computed from all their health data):

${JSON.stringify(snapshot, null, 2)}

Today's date: ${new Date().toISOString().split("T")[0]}`;

      const stage2Result = await callOpenRouter({
        model: stage2Model,
        messages: [
          { role: "system", content: stage2SystemPrompt },
          { role: "user", content: stage2UserMessage },
        ],
        temperature: 0.2,
        max_tokens: 8192,
        timeout_ms: 90_000,
        user_id: userId,
      });

      // Log Stage 2 usage
      await logAIUsage(supabaseAdmin, {
        user_id: userId,
        profile_id,
        function_name: "generate-screening-recommendations-stage2",
        result: stage2Result,
      });

      if (!stage2Result.success) {
        console.error(`[ScreeningRec:${recommendationId.substring(0, 8)}] Stage 2 failed:`, stage2Result.error);
        await supabaseAdmin
          .from("screening_recommendations")
          .update({ status: "failed", error_message: `Clinical analysis failed: ${stage2Result.error}` })
          .eq("id", recommendationId);
        return jsonResponse({ recommendation_id: recommendationId, status: "failed", error: `Clinical analysis failed: ${stage2Result.error}` });
      }

      const clinicalAnalysis = extractJSON<Record<string, unknown>>(stage2Result.content);
      if (!clinicalAnalysis) {
        console.error(`[ScreeningRec:${recommendationId.substring(0, 8)}] Stage 2 JSON parse failed`);
        await supabaseAdmin
          .from("screening_recommendations")
          .update({ status: "failed", error_message: "Failed to parse clinical analysis response" })
          .eq("id", recommendationId);
        return jsonResponse({ recommendation_id: recommendationId, status: "failed", error: "Failed to parse clinical analysis response" });
      }

      console.log(`[ScreeningRec:${recommendationId.substring(0, 8)}] Stage 2 complete. Active conditions: ${(clinicalAnalysis as any).active_conditions?.length ?? 0}`);

      // Update status to clinical_analysis_complete (for any DB watchers)
      await supabaseAdmin
        .from("screening_recommendations")
        .update({
          status: "clinical_analysis_complete",
          clinical_analysis: clinicalAnalysis,
        })
        .eq("id", recommendationId);

      // ============================
      // Stage 3: Recommendation Synthesis (Gemini 3.1 Pro) — 90s timeout
      // ============================
      console.log(`[ScreeningRec:${recommendationId.substring(0, 8)}] Stage 3: Recommendation synthesis with ${stage3Model}...`);

      const stage3SystemPrompt = buildStage3SystemPrompt(stage3Model);
      const stage3UserMessage = buildStage3UserMessageFromSnapshot(clinicalAnalysis, snapshot);

      const stage3Result = await callOpenRouter({
        model: stage3Model,
        messages: [
          { role: "system", content: stage3SystemPrompt },
          { role: "user", content: stage3UserMessage },
        ],
        max_tokens: 8192,
        timeout_ms: 90_000,
        user_id: userId,
      });

      // Log Stage 3 usage
      await logAIUsage(supabaseAdmin, {
        user_id: userId,
        profile_id,
        function_name: "generate-screening-recommendations-stage3",
        result: stage3Result,
      });

      if (!stage3Result.success) {
        console.error(`[ScreeningRec:${recommendationId.substring(0, 8)}] Stage 3 failed:`, stage3Result.error);
        await supabaseAdmin
          .from("screening_recommendations")
          .update({ status: "failed", error_message: `Recommendation synthesis failed: ${stage3Result.error}` })
          .eq("id", recommendationId);
        return jsonResponse({ recommendation_id: recommendationId, status: "failed", error: `Recommendation synthesis failed: ${stage3Result.error}` });
      }

      const recommendations = extractJSON<Record<string, unknown>>(stage3Result.content);
      if (!recommendations) {
        console.error(`[ScreeningRec:${recommendationId.substring(0, 8)}] Stage 3 JSON parse failed`);
        await supabaseAdmin
          .from("screening_recommendations")
          .update({ status: "failed", error_message: "Failed to parse recommendations response" })
          .eq("id", recommendationId);
        return jsonResponse({ recommendation_id: recommendationId, status: "failed", error: "Failed to parse recommendations response" });
      }

      console.log(`[ScreeningRec:${recommendationId.substring(0, 8)}] Stage 3 complete.`);

      // Compute final cost
      const totalCost = (stage2Result.usage
        ? estimateCostLocal(stage2Model, stage2Result.usage)
        : 0) + (stage3Result.usage
        ? estimateCostLocal(stage3Model, stage3Result.usage)
        : 0);

      const dataHash = snapshotHash;

      // Final update — set status to "current" with all results
      const { error: updateError } = await supabaseAdmin
        .from("screening_recommendations")
        .update({
          recommendations,
          models_used: { stage2: stage2Model, stage3: stage3Model },
          data_snapshot_hash: dataHash,
          total_cost_usd: totalCost,
          status: "current",
          error_message: null,
          generated_at: new Date().toISOString(),
        })
        .eq("id", recommendationId);

      if (updateError) {
        console.error(`[ScreeningRec:${recommendationId.substring(0, 8)}] Final save error:`, updateError.message);
      }

      console.log(`[ScreeningRec:${recommendationId.substring(0, 8)}] Done! Cost: $${totalCost.toFixed(4)}`);

      // Return results directly — no polling needed
      return jsonResponse({
        recommendation_id: recommendationId,
        status: "current",
        clinical_analysis: clinicalAnalysis,
        recommendations,
        models_used: { stage2: stage2Model, stage3: stage3Model },
        total_cost_usd: totalCost,
      });

    } catch (err: unknown) {
      console.error(`[ScreeningRec:${recommendationId.substring(0, 8)}] Processing error:`, err);
      const errorMessage = err instanceof Error ? err.message : "Internal processing error";
      try {
        await supabaseAdmin
          .from("screening_recommendations")
          .update({
            status: "failed",
            error_message: errorMessage,
          })
          .eq("id", recommendationId);
      } catch (saveErr) {
        console.error(`[ScreeningRec:${recommendationId.substring(0, 8)}] Failed to save error status:`, saveErr);
      }
      return jsonResponse({ recommendation_id: recommendationId, status: "failed", error: errorMessage });
    }

  } catch (err: unknown) {
    console.error("[ScreeningRec] Unhandled error:", err);
    return errorResponse(
      err instanceof Error ? err.message : "Internal server error",
      500,
    );
  }
});

// ============================
// DEPRECATED: Stage 1 Data Assembly — Now using clinical_state_snapshot
// Kept as fallback reference code. Will be removed once snapshot approach is confirmed stable.
// ============================

async function assemblePatientContext(
  supabase: ReturnType<typeof createClient>,
  profileId: string,
): Promise<PatientContext> {
  const today = new Date().toISOString().split("T")[0];

  // Run all queries in parallel
  const [
    profileRes,
    conditionsRes,
    familyRes,
    bloodTestsRes,
    diagnosticRes,
    cgmRes,
    bpRes,
    medsTrackerRes,
    currentMedsRes,
    bodyCompRes,
  ] = await Promise.all([
    // Profile
    supabase
      .from("health_profiles")
      .select("date_of_birth, age, gender, height_cm, weight_kg")
      .eq("id", profileId)
      .single(),
    // Conditions
    supabase
      .from("medical_conditions")
      .select("condition_name")
      .eq("profile_id", profileId)
      .eq("status", "active"),
    // Family history (from family_history table — has conditions JSONB)
    supabase
      .from("family_history")
      .select("relation, relation_name, is_alive, cause_of_death, age_of_death, conditions")
      .eq("profile_id", profileId),
    // Blood tests with full history (via medical_record_results + medical_records for category filter)
    supabase
      .from("medical_record_results")
      .select("test_name_original, test_name_standardized, value, unit, reference_range_low, reference_range_high, status_flag, report_date, medical_records!inner(report_category)")
      .eq("profile_id", profileId)
      .eq("medical_records.report_category", "blood_test")
      .not("value", "is", null)
      .order("test_name_original")
      .order("report_date", { ascending: false }),
    // Diagnostic tests (impression is inside results JSONB, not a column)
    supabase
      .from("diagnostic_tests")
      .select("test_type, test_date, results, notes")
      .eq("profile_id", profileId)
      .order("test_date", { ascending: false }),
    // CGM summary (last 30 days)
    supabase
      .from("cgm_daily_summary")
      .select("avg_glucose, time_in_range, gmi, summary_date")
      .eq("profile_id", profileId)
      .order("summary_date", { ascending: false })
      .limit(30),
    // BP readings (last 30)
    supabase
      .from("blood_pressure_readings")
      .select("systolic, diastolic, measured_at")
      .eq("profile_id", profileId)
      .order("measured_at", { ascending: false })
      .limit(30),
    // Medications (from medications_tracker)
    supabase
      .from("medications_tracker")
      .select("medication_name, medication_type, dosage, frequency")
      .eq("profile_id", profileId)
      .eq("status", "active"),
    // Medications (from current_medications)
    supabase
      .from("current_medications")
      .select("medicine_name, dosage, frequency, purpose")
      .eq("profile_id", profileId),
    // Body composition
    supabase
      .from("body_composition")
      .select("weight_kg, bmi, body_fat_percent, measured_at")
      .eq("profile_id", profileId)
      .order("measured_at", { ascending: false })
      .limit(1),
  ]);

  // Log any query errors (queries silently return null on wrong columns!)
  if (profileRes.error) console.error("[ScreeningRec] Profile query failed:", profileRes.error.message);
  if (conditionsRes.error) console.error("[ScreeningRec] Conditions query failed:", conditionsRes.error.message);
  if (familyRes.error) console.error("[ScreeningRec] Family history query failed:", familyRes.error.message);
  if (bloodTestsRes.error) console.error("[ScreeningRec] Blood tests query failed:", bloodTestsRes.error.message);
  if (diagnosticRes.error) console.error("[ScreeningRec] Diagnostic tests query failed:", diagnosticRes.error.message);
  if (cgmRes.error) console.error("[ScreeningRec] CGM summary query failed:", cgmRes.error.message);
  if (bpRes.error) console.error("[ScreeningRec] BP readings query failed:", bpRes.error.message);
  if (medsTrackerRes.error) console.error("[ScreeningRec] Medications tracker query failed:", medsTrackerRes.error.message);
  if (currentMedsRes.error) console.error("[ScreeningRec] Current medications query failed:", currentMedsRes.error.message);
  if (bodyCompRes.error) console.error("[ScreeningRec] Body composition query failed:", bodyCompRes.error.message);

  // Build profile
  const p = profileRes.data;
  const age = p?.age || (p?.date_of_birth ? calculateAge(p.date_of_birth) : 0);
  const gender = p?.gender ?? "unknown";
  const bmi = (p?.weight_kg && p?.height_cm)
    ? Math.round((p.weight_kg / Math.pow(p.height_cm / 100, 2)) * 10) / 10
    : null;
  const conditions = (conditionsRes.data ?? []).map((c: any) => c.condition_name);
  const familyHistory = (familyRes.data ?? []).map((f: any) => {
    const parts: string[] = [];
    const name = f.relation_name || f.relation;
    // Extract conditions (most important for screening)
    const conditionsList = f.conditions ?? [];
    if (conditionsList.length > 0) {
      const condList = conditionsList.map((c: any) => {
        let s = c.condition_name;
        if (c.age_of_onset) s += ` (onset age ${c.age_of_onset})`;
        return s;
      }).join(", ");
      parts.push(`${name}: ${condList}`);
    }
    // Add death info if deceased
    if (!f.is_alive && f.cause_of_death) {
      parts.push(`${name}: died of ${f.cause_of_death}${f.age_of_death ? ` (age ${f.age_of_death})` : ""}`);
    } else if (!f.is_alive && f.age_of_death) {
      parts.push(`${name}: deceased (age ${f.age_of_death})`);
    }
    return parts;
  }).flat().filter(Boolean);

  // Build blood tests grouped by test_name with history
  const bloodTestMap = new Map<string, {
    test_name: string;
    history: Array<{ date: string; value: number; unit: string; ref_range_min: number | null; ref_range_max: number | null; status: string }>;
  }>();

  for (const row of (bloodTestsRes.data ?? [])) {
    const testName = (row as any).test_name_standardized || (row as any).test_name_original;
    if (!bloodTestMap.has(testName)) {
      bloodTestMap.set(testName, { test_name: testName, history: [] });
    }
    bloodTestMap.get(testName)!.history.push({
      date: (row as any).report_date,           // directly on this table
      value: (row as any).value,                 // was value_numeric
      unit: (row as any).unit ?? "",
      ref_range_min: (row as any).reference_range_low,   // was reference_range_lower
      ref_range_max: (row as any).reference_range_high,  // was reference_range_upper
      status: (row as any).status_flag ?? "normal",      // was status
    });
  }

  const bloodTests = Array.from(bloodTestMap.values()).map(bt => {
    // Sort history by date descending
    bt.history.sort((a, b) => b.date.localeCompare(a.date));
    const latest = bt.history[0];
    return {
      test_name: bt.test_name,
      panel_name: null as string | null,
      history: bt.history,
      latest_value: latest.value,
      latest_date: latest.date,
      trend: computeTrend(bt.history) as "improving" | "worsening" | "stable" | "insufficient_data",
      times_tested: bt.history.length,
    };
  });

  // Build diagnostic tests
  const diagnosticTests = (diagnosticRes.data ?? []).map((d: any) => {
    const results = d.results ?? {};
    const keyFindings: string[] = [];
    const abnormalities: string[] = [];

    // Extract findings from organ_findings if present
    if (results.organ_findings) {
      for (const organ of Object.values(results.organ_findings) as any[]) {
        if (organ?.findings) {
          for (const f of organ.findings) {
            if (typeof f === "string") keyFindings.push(f);
          }
        }
        if (organ?.abnormalities) {
          for (const a of organ.abnormalities) {
            if (typeof a === "string") abnormalities.push(a);
          }
        }
      }
    }

    return {
      test_type: d.test_type,
      test_date: d.test_date,
      key_findings: keyFindings.slice(0, 10),
      impression: results.impression ?? null,
      abnormalities: abnormalities.slice(0, 10),
    };
  });

  // CGM summary
  const cgmData = cgmRes.data ?? [];
  const cgmSummary = cgmData.length > 0
    ? {
        has_data: true,
        days_of_data: cgmData.length,
        avg_glucose: cgmData.reduce((sum: number, d: any) => sum + (d.avg_glucose ?? 0), 0) / cgmData.length || null,
        time_in_range_pct: cgmData.reduce((sum: number, d: any) => sum + (d.time_in_range ?? 0), 0) / cgmData.length || null,
        gmi: cgmData[0]?.gmi ?? null,
        latest_date: cgmData[0]?.summary_date ?? null,
      }
    : null;

  // BP summary
  const bpData = bpRes.data ?? [];
  const bpSummary = bpData.length > 0
    ? {
        has_data: true,
        latest_systolic: bpData[0]?.systolic ?? null,
        latest_diastolic: bpData[0]?.diastolic ?? null,
        latest_date: bpData[0]?.measured_at ?? null,
        avg_systolic_30d: bpData.length > 0
          ? Math.round(bpData.reduce((sum: number, r: any) => sum + (r.systolic ?? 0), 0) / bpData.length)
          : null,
        trend: null as string | null,
      }
    : null;

  // Medications — merge both tables + deduplicate
  const allMeds = [
    ...(medsTrackerRes.data ?? []).map((m: any) => ({
      name: m.medication_name,
      type: m.medication_type ?? "medication",
      dosage: m.dosage ?? null,
      frequency: m.frequency ?? null,
    })),
    ...(currentMedsRes.data ?? []).map((m: any) => ({
      name: m.medicine_name,
      type: "medication",
      dosage: m.dosage ?? null,
      frequency: m.frequency ?? null,
    })),
  ];
  const medications = Array.from(
    new Map(allMeds.map(m => [m.name.toLowerCase(), m])).values()
  );

  // Body composition
  const bcData = bodyCompRes.data?.[0];
  const bodyComposition = bcData
    ? {
        latest_weight_kg: bcData.weight_kg ?? null,
        latest_bmi: bcData.bmi ?? null,
        latest_body_fat_pct: bcData.body_fat_percent ?? null,
        latest_date: bcData.measured_at ?? null,
      }
    : null;

  // Never tested categories
  const testedCategories = new Set<string>();
  for (const bt of bloodTests) {
    const name = bt.test_name.toLowerCase();
    if (name.includes("tsh") || name.includes("t3") || name.includes("t4") || name.includes("thyroid")) testedCategories.add("thyroid");
    if (name.includes("creatinine") || name.includes("bun") || name.includes("urea") || name.includes("egfr")) testedCategories.add("kidney");
    if (name.includes("sgot") || name.includes("sgpt") || name.includes("ast") || name.includes("alt") || name.includes("bilirubin")) testedCategories.add("liver");
    if (name.includes("cholesterol") || name.includes("ldl") || name.includes("hdl") || name.includes("triglyceride")) testedCategories.add("lipid");
    if (name.includes("hba1c") || name.includes("glucose") || name.includes("insulin")) testedCategories.add("diabetes");
    if (name.includes("vitamin d")) testedCategories.add("vitamin_d");
    if (name.includes("vitamin b12") || name.includes("b12")) testedCategories.add("vitamin_b12");
    if (name.includes("ferritin") || name.includes("iron") || name.includes("tibc")) testedCategories.add("iron");
    if (name.includes("testosterone") || name.includes("dhea") || name.includes("cortisol")) testedCategories.add("hormones");
    if (name.includes("psa") || name.includes("ca 125") || name.includes("ca 19") || name.includes("cea") || name.includes("afp")) testedCategories.add("cancer_markers");
    if (name.includes("hemoglobin") || name.includes("wbc") || name.includes("platelet") || name.includes("rbc")) testedCategories.add("cbc");
    if (name.includes("esr") || name.includes("crp") || name.includes("hs-crp")) testedCategories.add("inflammation");
    if (name.includes("homocysteine") || name.includes("lp(a)") || name.includes("apob")) testedCategories.add("cardiac_risk");
    if (name.includes("folate") || name.includes("folic")) testedCategories.add("folate");
  }

  for (const dt of diagnosticTests) {
    if (dt.test_type.includes("echo") || dt.test_type.includes("cardiac")) testedCategories.add("cardiac_imaging");
    if (dt.test_type.includes("fibroscan")) testedCategories.add("fibroscan");
    if (dt.test_type.includes("ct") || dt.test_type.includes("mri")) testedCategories.add("cross_sectional_imaging");
    if (dt.test_type.includes("endoscopy")) testedCategories.add("endoscopy");
    if (dt.test_type.includes("dexa") || dt.test_type.includes("bone")) testedCategories.add("bone_density");
    if (dt.test_type.includes("pft") || dt.test_type.includes("pulmonary")) testedCategories.add("pulmonary");
  }

  const allCategories = [
    "thyroid", "kidney", "liver", "lipid", "diabetes", "vitamin_d", "vitamin_b12",
    "iron", "hormones", "cancer_markers", "cbc", "inflammation", "cardiac_risk",
    "folate", "cardiac_imaging", "fibroscan", "bone_density", "pulmonary",
  ];
  const neverTested = allCategories.filter(c => !testedCategories.has(c));

  // Data quality log — verify data was actually assembled
  console.log(`[ScreeningRec] Data assembled: ${bloodTests.length} blood tests, ${diagnosticTests.length} diagnostic tests, ${medications.length} medications, ${familyHistory.length} family history entries, CGM=${cgmSummary?.has_data ?? false} (${cgmData.length} days), BP=${bpSummary?.has_data ?? false} (${bpData.length} readings), bodyComp=${!!bodyComposition}, profile age=${age}, gender=${gender}, bmi=${bmi}`);

  return {
    profile: {
      age,
      gender,
      height_cm: p?.height_cm ?? null,
      weight_kg: p?.weight_kg ?? null,
      bmi: bmi ?? (bodyComposition?.latest_bmi ?? null),
      conditions,
      family_history: familyHistory,
      diagnoses: [],
      allergies: [],
    },
    blood_tests: bloodTests,
    diagnostic_tests: diagnosticTests,
    cgm_summary: cgmSummary,
    bp_summary: bpSummary,
    medications,
    body_composition: bodyComposition,
    never_tested_categories: neverTested,
    today,
  };
}

// ============================
// Stage 2: System Prompt
// ============================

function buildStage2SystemPrompt(model: string): string {
  return `You are a clinical pathologist and preventive medicine specialist analyzing a patient's complete health data to prepare a clinical summary for screening recommendations.

You are given a pre-computed clinical snapshot that contains:
- Profile: age, gender, BMI, conditions, family history, medications
- Organ Systems: all blood test markers with latest values, trends, status flags
- Diagnostic Tests: imaging, procedures with findings
- CGM Summary: glucose monitoring data
- BP Summary: blood pressure data
- Body Composition: weight, BMI, body fat trends
- Key Abnormals: pre-computed list of abnormal markers
- Never Tested: gaps in testing coverage

Your job is to:
1. Identify the patient's ACTIVE HEALTH CONDITIONS with severity assessment
2. Cross-link findings across different data sources (e.g., CT showing fatty liver + elevated LFT + high BMI = metabolic syndrome picture)
3. Identify which parameters are actively being MONITORED vs UNMONITORED
4. Flag any COMPENSATING DATA that reduces urgency of certain tests (e.g., continuous CGM data compensates for HbA1c frequency)
5. Note TEMPORAL PATTERNS — when was each system last evaluated, and what's the clinically appropriate re-evaluation interval given the patient's specific situation
6. Identify MISSING BASELINE DATA — what has never been tested that should have been given the patient's age, gender, conditions

IMPORTANT:
- Do NOT recommend any tests yet. Only analyze the current state.
- Be specific about severity: "borderline" vs "moderately elevated" vs "critically abnormal"
- Note when trends are MORE important than absolute values
- Consider medication effects on test results
- Consider the patient's specific conditions, not generic guidelines
- Be CONCISE — keep evidence arrays to 2-3 key points, not exhaustive lists

${getModelJsonInstruction(model)}

Return a JSON object with these keys:
{
  "active_conditions": [{ "condition": string, "severity": string, "evidence": string[], "monitoring_status": string, "compensating_data": string[], "last_evaluated": string }],
  "cross_linked_findings": [{ "finding": string, "tests_involved": string[], "missing_tests": string[], "clinical_significance": string }],
  "unmonitored_systems": [{ "system": string, "reason": string, "baseline_importance": string }],
  "temporal_assessment": [{ "test_group": string, "last_tested": string, "days_since": number, "values_status": string, "clinically_appropriate_retest": string, "reason": string }],
  "medication_interactions": string[]
}`;
}

// ============================
// Stage 3: System Prompt
// ============================

function buildStage3SystemPrompt(model: string): string {
  return `You are a preventive medicine physician generating personalized screening test recommendations for a patient. You have been given:
1. A clinical state analysis (from another physician who reviewed all the data)
2. The patient's raw test results and history

Your job is to recommend specific tests, grouped into PANELS where appropriate, with clear urgency levels and clinical reasoning.

URGENCY LEVELS:
- "urgent": Tests needed ASAP (within 1-2 weeks). Only for genuine clinical urgency — critically abnormal values without follow-up, rapidly changing conditions, or safety-critical gaps.
- "recommended": Tests that should be done at the next convenient opportunity (within 1-3 months). For borderline values needing monitoring, moderately abnormal results that need tracking, or important gaps in regular screening.
- "nice_to_have": Baseline screening tests that would be good to have but aren't clinically pressing. For systems never evaluated, routine age-appropriate screening, or wellness optimization.

TEST PACKAGING RULES:
- ALWAYS package individual markers into their standard panels when 2+ markers from the same panel are recommended.
- When recommending a panel, list which specific markers within it are the PRIMARY reason and which are "while you're at it" additions
- If only 1 marker from a panel is needed, recommend just that marker, not the full panel
- Include estimated cost range in INR for Indian labs (approximate)

Common panels reference:
- CBC: Hemoglobin, RBC, WBC/TLC, Platelets, Hematocrit, MCV, MCH, MCHC, RDW (cost: 200-400 INR)
- LFT: SGOT/AST, SGPT/ALT, ALP, Bilirubin, Protein, Albumin, GGT (cost: 400-700 INR)
- KFT: Creatinine, BUN/Urea, Uric Acid, eGFR, electrolytes (cost: 400-700 INR)
- Lipid Panel: Total Cholesterol, LDL, HDL, Triglycerides, VLDL (cost: 300-600 INR)
- Thyroid Panel: TSH, T3, T4, Free T3, Free T4 (cost: 500-900 INR)
- Diabetes Panel: Fasting Glucose, HbA1c, Fasting Insulin, HOMA-IR, C-Peptide (cost: 800-1500 INR)
- Iron Studies: Serum Iron, Ferritin, TIBC, Transferrin Saturation (cost: 600-1000 INR)
- Vitamin Panel: Vitamin D, Vitamin B12, Folate (cost: 1200-2000 INR)

CRITICAL RULES:
- NEVER recommend retesting something done in the last 2 weeks unless there is genuine clinical urgency
- Explain your temporal reasoning — WHY this interval for this patient specifically
- Reference the patient's actual data in your reasoning, not generic guidelines
- Consider what data the patient ALREADY has that reduces the need for certain tests (e.g., CGM data, continuous BP monitoring)
- For "nice_to_have" tests, include upload_alternative: true if the patient may already have old reports
- Group specialty tests separately from blood tests

${getModelJsonInstruction(model)}

Return a JSON object with this exact structure:
{
  "blood_tests": {
    "urgent": [{ "panel_name": string, "individual_tests": string[], "primary_markers": string[], "reason": string, "last_tested": string|null, "last_key_values": object|null, "recommended_by": string|null, "estimated_cost_inr": string, "retest_after_this": string }],
    "recommended": [...same structure...],
    "nice_to_have": [...same structure with optional "upload_alternative": boolean, "upload_message": string...]
  },
  "specialty_tests": {
    "urgent": [{ "test_name": string, "reason": string, "last_tested": string|null, "recommended_by": string|null, "estimated_cost_inr": string, "upload_alternative": boolean, "upload_message": string }],
    "recommended": [...],
    "nice_to_have": [...]
  },
  "summary": {
    "overall_assessment": string,
    "next_action": string,
    "next_blood_work_date": string|null,
    "total_estimated_cost_inr": { "urgent": string, "recommended": string, "nice_to_have": string }
  }
}`;
}

// ============================
// Stage 3: User Message Builder (Snapshot-based)
// ============================

function buildStage3UserMessageFromSnapshot(
  clinicalAnalysis: Record<string, unknown>,
  snapshot: Record<string, unknown>,
): string {
  const today = new Date().toISOString().split("T")[0];

  return `Clinical State Analysis:
${JSON.stringify(clinicalAnalysis, null, 2)}

Patient Clinical Snapshot:
${JSON.stringify(snapshot, null, 2)}

Today's date: ${today}`;
}

// DEPRECATED: Old Stage 3 user message builder that used PatientContext format
// Kept for reference — now using buildStage3UserMessageFromSnapshot instead
/*
function buildStage3UserMessage(
  clinicalAnalysis: Record<string, unknown>,
  patientContext: PatientContext,
): string { ... }
*/

// ============================
// Utility Functions
// ============================

function calculateAge(dob: string): number {
  const birth = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

function computeTrend(
  history: Array<{ value: number; date: string }>,
): string {
  if (history.length < 2) return "insufficient_data";
  if (history.length === 2) {
    const diff = history[0].value - history[1].value;
    if (Math.abs(diff) < 0.01 * Math.abs(history[1].value)) return "stable";
    // history[0] is latest (most recent)
    return diff < 0 ? "improving" : "worsening";
  }
  // For 3+ values, use simple linear regression direction
  const n = Math.min(history.length, 5);
  const recent = history.slice(0, n).reverse(); // oldest to newest
  let sumX = 0, sumY = 0, sumXY = 0, sumXX = 0;
  for (let i = 0; i < recent.length; i++) {
    sumX += i;
    sumY += recent[i].value;
    sumXY += i * recent[i].value;
    sumXX += i * i;
  }
  const slope = (n * sumXY - sumX * sumY) / (n * sumXX - sumX * sumX);
  const avgValue = sumY / n;
  const relativeSlope = slope / (Math.abs(avgValue) || 1);

  if (Math.abs(relativeSlope) < 0.02) return "stable";
  // Positive slope = value increasing over time
  // For most tests, increasing from abnormal = worsening, but we can't know direction here
  // So we just report the direction — the AI will interpret it in context
  return relativeSlope > 0 ? "worsening" : "improving";
}

// DEPRECATED: Now using snapshot's data_hash directly. Kept for reference.
async function computeDataHash(
  supabase: ReturnType<typeof createClient>,
  profileId: string,
): Promise<string> {
  // Gather counts and latest dates from key tables
  const [mrr, dt, cgm, bp, meds, conditions] = await Promise.all([
    supabase.from("medical_record_results")
      .select("id", { count: "exact", head: true })
      .eq("profile_id", profileId),
    supabase.from("diagnostic_tests")
      .select("test_date", { count: "exact", head: true })
      .eq("profile_id", profileId),
    supabase.from("cgm_daily_summary")
      .select("summary_date", { count: "exact", head: true })
      .eq("profile_id", profileId),
    supabase.from("blood_pressure_readings")
      .select("measured_at", { count: "exact", head: true })
      .eq("profile_id", profileId),
    supabase.from("medications_tracker")
      .select("medication_name", { count: "exact", head: true })
      .eq("profile_id", profileId)
      .eq("status", "active"),
    supabase.from("medical_conditions")
      .select("condition_name", { count: "exact", head: true })
      .eq("profile_id", profileId)
      .eq("status", "active"),
  ]);

  // Build a simple hash string from counts
  const parts = [
    `mrr:${mrr.count ?? 0}`,
    `dt:${dt.count ?? 0}`,
    `cgm:${cgm.count ?? 0}`,
    `bp:${bp.count ?? 0}`,
    `meds:${meds.count ?? 0}`,
    `cond:${conditions.count ?? 0}`,
  ];

  // Simple string hash — good enough for staleness detection
  const hashStr = parts.join("|");
  let hash = 0;
  for (let i = 0; i < hashStr.length; i++) {
    const char = hashStr.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash |= 0;
  }
  return `v1:${hash.toString(36)}`;
}

function estimateCostLocal(
  modelId: string,
  usage: { prompt_tokens?: number; completion_tokens?: number },
): number {
  const costs: Record<string, { input: number; output: number }> = {
    "anthropic/claude-opus-5": { input: 5.0, output: 25.0 },
    "anthropic/claude-sonnet-5": { input: 2.0, output: 10.0 },
    "openai/gpt-5.6-sol": { input: 4.0, output: 20.0 },
    // --- legacy (historical cost lookups) ---
    "anthropic/claude-opus-4.6": { input: 5.0, output: 25.0 },
    "anthropic/claude-sonnet-4.6": { input: 3.0, output: 15.0 },
    "openai/gpt-5.2-pro": { input: 21.0, output: 168.0 },
    "openai/gpt-5.2": { input: 1.75, output: 14.0 },
    "google/gemini-3.1-pro-preview": { input: 2.0, output: 12.0 },
  };
  const c = costs[modelId] ?? { input: 1.0, output: 5.0 };
  const inputCost = ((usage.prompt_tokens || 0) / 1_000_000) * c.input;
  const outputCost = ((usage.completion_tokens || 0) / 1_000_000) * c.output;
  return Math.round((inputCost + outputCost) * 1_000_000) / 1_000_000;
}
