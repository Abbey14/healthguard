// ============================
// Run CMO Synthesis — Edge Function
// ============================
// Runs Chief Medical Officer synthesis — the final step.
// Reads ALL specialist + pharmacologist results from DB,
// synthesizes into unified assessment with causal network.
// Uses single model (Claude Opus) for quality.
// Expected time: 30-45 seconds.

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

import { runVotingRound, extractJSON } from "../_shared/voting-engine.ts";
import { buildCMOConsensus } from "../_shared/consensus-builder.ts";
import { SPECIALIST_DEFINITIONS, buildSpecialistSystemPrompt } from "../_shared/specialist-prompts.ts";
import {
  buildCMOUserPrompt,
  type PatientContext,
} from "../_shared/prompt-builder.ts";
import { buildBodyCompSection, buildWearableSection, buildLifestyleSection, buildAdherenceSection, buildBiomarkerTrendSection, buildMedicationAdherenceSection, buildCGMSection, buildCycleSection, buildAllergyFamilySurgicalSection, buildNutritionSection } from "../_shared/build-patient-context.ts";
import type {
  SpecialistOutput,
  CMOOutput,
} from "../_shared/specialist-types.ts";

// CORS headers — INLINED, not imported
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-region",
};

function corsJson(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function corsError(message: string, status = 500): Response {
  return corsJson({ error: message }, status);
}

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

interface CMORequest {
  report_id: string;
  user_id: string;
  medical_record_id: string;
  profile_id?: string;
}

Deno.serve(async (req: Request) => {
  // CORS preflight — MUST be first
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }

  try {
    const body: CMORequest = await req.json();
    const { report_id, user_id, medical_record_id, profile_id } = body;

    if (!report_id || !user_id || !medical_record_id) {
      return corsError("Missing required fields", 400);
    }

    console.log("[run-cmo-synthesis] Starting CMO synthesis...");
    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // Resolve effective profile_id (fallback to default profile)
    let effectiveProfileId = profile_id || '';
    if (!effectiveProfileId && user_id) {
      const { data: defaultProfile } = await supabaseAdmin
        .from('health_profiles')
        .select('id')
        .eq('auth_user_id', user_id)
        .eq('is_default', true)
        .maybeSingle();
      effectiveProfileId = defaultProfile?.id || '';
    }

    // Load everything from DB (including body comp + wearable context)
    const [profileRes, medsRes, eventsRes, resultsRes, reportRes, bodyCompCtx, wearableCtx, lifestyleCtx, adherenceCtx, biomarkerTrendCtx, medAdherenceCtx, cgmCtx, cycleCtx, allergyFamilySurgicalCtx, nutritionCtx] = await Promise.all([
      supabaseAdmin.from("user_profiles").select("*").eq("id", user_id).eq("profile_id", effectiveProfileId).single(),
      supabaseAdmin
        .from("medications_tracker")
        .select("*, medicines(salt_composition, drug_class)")
        .eq("user_id", user_id)
        .eq("profile_id", effectiveProfileId)
        .eq("is_active", true),
      supabaseAdmin
        .from("health_events")
        .select("*")
        .eq("user_id", user_id)
        .eq("profile_id", effectiveProfileId)
        .order("event_date", { ascending: false })
        .limit(50),
      supabaseAdmin
        .from("medical_record_results")
        .select("*")
        .eq("medical_record_id", medical_record_id)
        .eq("profile_id", effectiveProfileId),
      supabaseAdmin
        .from("diagnostic_reports")
        .select("*, medical_records(report_date, lab_name)")
        .eq("id", report_id)
        .eq("profile_id", effectiveProfileId)
        .single(),
      buildBodyCompSection(supabaseAdmin, user_id, effectiveProfileId).catch(() => ""),
      buildWearableSection(supabaseAdmin, user_id, effectiveProfileId).catch(() => ""),
      buildLifestyleSection(supabaseAdmin, user_id, effectiveProfileId).catch(() => ""),
      buildAdherenceSection(supabaseAdmin, user_id, effectiveProfileId).catch(() => ""),
      buildBiomarkerTrendSection(supabaseAdmin, user_id, effectiveProfileId).catch(() => ""),
      buildMedicationAdherenceSection(supabaseAdmin, user_id, effectiveProfileId).catch(() => ""),
      buildCGMSection(supabaseAdmin, user_id, effectiveProfileId).catch(() => ""),
      buildCycleSection(supabaseAdmin, user_id, effectiveProfileId).catch(() => ""),
      buildAllergyFamilySurgicalSection(supabaseAdmin, user_id, effectiveProfileId).catch(() => ""),
      buildNutritionSection(supabaseAdmin, user_id, effectiveProfileId).catch(() => ""),
    ]);

    const report = reportRes.data;
    if (!report) {
      return corsError("Report not found", 404);
    }

    const patientContext: PatientContext = {
      profile: profileRes.data ?? {},
      medications: (medsRes.data ?? []).map((m: any) => ({
        medicine_name: m.medicine_name,
        dosage: m.dosage,
        frequency: m.frequency,
        salt_composition: m.medicines?.salt_composition,
        drug_class: m.medicines?.drug_class,
      })),
      healthConditions: (eventsRes.data ?? []).map((e: any) => ({
        event_type: e.event_type,
        description: e.description,
        severity: e.severity,
        notes: e.notes,
      })),
      testResults: (resultsRes.data ?? []).map((r: any) => ({
        test_name: r.test_name_standardized ?? r.test_name_extracted,
        observed_value: r.value_text ?? String(r.value ?? ""),
        unit: r.unit,
        reference_range_text:
          r.reference_range_low != null && r.reference_range_high != null
            ? `${r.reference_range_low} - ${r.reference_range_high}`
            : null,
        status: r.status_flag,
        test_category: r.test_category,
      })),
      d1Findings: report.findings ?? [],
      reportDate: report.medical_records?.report_date,
      labName: report.medical_records?.lab_name,
      bodyCompContext: bodyCompCtx || undefined,
      wearableContext: wearableCtx || undefined,
      lifestyleContext: lifestyleCtx || undefined,
      adherenceContext: adherenceCtx || undefined,
      biomarkerTrendContext: [biomarkerTrendCtx, medAdherenceCtx, cgmCtx, cycleCtx, allergyFamilySurgicalCtx, nutritionCtx].filter(Boolean).join("\n\n") || undefined,
    };

    const specialistOutputs: SpecialistOutput[] = report.d2_specialist_findings ?? [];
    const pharmacologistOutput: SpecialistOutput | null = report.d2_pharmacologist_review ?? null;

    if (specialistOutputs.length === 0) {
      return corsError("No specialist results found. Run specialist batches first.", 400);
    }

    console.log(`[run-cmo-synthesis] Found ${specialistOutputs.length} specialist outputs, pharmacologist: ${!!pharmacologistOutput}`);

    // Run CMO with single model (Claude Opus) for best quality
    const cmoDef = SPECIALIST_DEFINITIONS.find((s) => s.type === "cmo")!;
    const systemPrompt = buildSpecialistSystemPrompt(cmoDef);
    const userPrompt = buildCMOUserPrompt(patientContext, specialistOutputs, pharmacologistOutput);

    console.log(`[run-cmo-synthesis] System prompt: ${systemPrompt.length} chars, User prompt: ${userPrompt.length} chars`);

    const votingResult = await runVotingRound<CMOOutput>(
      systemPrompt,
      userPrompt,
      (raw) => extractJSON<CMOOutput>(raw),
      (responses, modelIds) => buildCMOConsensus(responses, modelIds),
      {
        temperature: 0.3,
        max_tokens: 8192,
        timeout_ms: 90_000,
        models: ["openai/gpt-5.6-sol"],
        user_id: user_id,
      },
    );

    // Save audit log
    for (const resp of votingResult.individual_responses) {
      console.log(`[run-cmo-synthesis] CMO model=${resp.model_id} success=${resp.success} latency=${resp.latency_ms}ms error=${resp.error ?? "none"}`);
      supabaseAdmin.from("voting_audit_log").insert({
        diagnostic_report_id: report_id,
        specialist_type: "cmo",
        model_id: resp.model_id,
        raw_response: resp.raw_content.substring(0, 50000),
        parsed_response: resp.parsed,
        success: resp.success,
        error_message: resp.error,
        error_type: resp.error_type,
        latency_ms: resp.latency_ms,
        prompt_tokens: resp.usage?.prompt_tokens,
        completion_tokens: resp.usage?.completion_tokens,
        cost_estimate: resp.cost_estimate,
        was_retried: resp.was_retried,
        concurrency_at_time: resp.concurrency_at_time,
      }).then(() => {}).catch((e: unknown) => console.warn(`[audit] insert failed: ${e}`));
    }

    const cmoOutput = votingResult.consensus;

    // Validate CMO output completeness — detect token truncation
    if (cmoOutput) {
      const missing: string[] = [];
      if (!cmoOutput.primary_concerns || !Array.isArray(cmoOutput.primary_concerns)) missing.push("primary_concerns");
      if (!cmoOutput.action_plan || !Array.isArray(cmoOutput.action_plan)) missing.push("action_plan");
      if (!cmoOutput.medication_alerts) missing.push("medication_alerts");
      if (!cmoOutput.positive_findings) missing.push("positive_findings");
      if (!cmoOutput.specialist_consensus) missing.push("specialist_consensus");
      if (missing.length > 0) {
        console.warn(`[run-cmo-synthesis] WARNING: CMO output is INCOMPLETE — missing fields: ${missing.join(", ")}. Likely token truncation.`);
        // Patch missing fields with safe defaults
        if (!cmoOutput.primary_concerns) cmoOutput.primary_concerns = [];
        if (!cmoOutput.action_plan) cmoOutput.action_plan = [];
        if (!cmoOutput.medication_alerts) cmoOutput.medication_alerts = [];
        if (!cmoOutput.positive_findings) cmoOutput.positive_findings = [];
        if (!cmoOutput.specialist_consensus) {
          cmoOutput.specialist_consensus = { total_specialists: 0, agreeing_specialists: 0, key_disagreements: [] };
        }
        if (!cmoOutput.unified_causal_chain) cmoOutput.unified_causal_chain = [];
      } else {
        console.log(`[run-cmo-synthesis] CMO output is COMPLETE — all fields present`);
      }
      console.log(`[run-cmo-synthesis] CMO output: health_score=${cmoOutput.health_score}, concerns=${cmoOutput.primary_concerns?.length}, actions=${cmoOutput.action_plan?.length}, alerts=${cmoOutput.medication_alerts?.length}, positives=${cmoOutput.positive_findings?.length}`);
    }

    const modelsUsed = votingResult.individual_responses
      .filter((r) => r.success)
      .map((r) => r.model_id);

    const existingModels: string[] = report.d2_models_used ?? [];
    const existingCost: number = report.d2_total_cost ?? 0;
    const progress = report.d2_progress ?? {};
    const specialists = progress.specialists ?? [];

    // Update CMO progress
    const cmoIdx = specialists.findIndex((s: any) => s.specialist_type === "cmo");
    if (cmoIdx !== -1) {
      specialists[cmoIdx].status = cmoOutput ? "completed" : "failed";
      specialists[cmoIdx].completed_at = new Date().toISOString();
      if (cmoOutput) {
        progress.completed_specialists = (progress.completed_specialists ?? 0) + 1;
      }
    }
    progress.current_phase = "done";

    // Determine final status
    const anyFailed = specialists.some((s: any) => s.status === "failed");
    const d2Status = cmoOutput
      ? anyFailed ? "partial" : "completed"
      : "failed";

    // Build detailed error message if CMO failed
    let errorMessage: string | null = null;
    if (!cmoOutput) {
      const failedModels = votingResult.individual_responses
        .filter((r) => !r.success)
        .map((r) => `${r.model_id}: ${r.error ?? r.error_type}`)
        .join("; ");
      errorMessage = `CMO synthesis failed — ${votingResult.successful_count}/${votingResult.total_count} models succeeded. ${failedModels ? `Errors: ${failedModels}` : "No parseable response."}`;
      console.error(`[run-cmo-synthesis] ${errorMessage}`);
    }

    // Build final update
    const updateData: Record<string, unknown> = {
      d2_status: d2Status,
      d2_cmo_summary: cmoOutput,
      d2_completed_at: new Date().toISOString(),
      d2_total_cost: Math.round((existingCost + votingResult.total_cost) * 10000) / 10000,
      d2_models_used: [...new Set([...existingModels, ...modelsUsed])],
      d2_progress: progress,
      d2_error_message: d2Status === "failed" ? (errorMessage ?? "CMO synthesis failed") : null,
    };

    // Overwrite user-facing fields
    if (cmoOutput) {
      updateData.urgency_level = cmoOutput.urgency_level;
      updateData.summary = cmoOutput.overall_assessment;
      updateData.recommended_actions = cmoOutput.action_plan?.map((a: any) => a.action) ?? [];
    }

    await supabaseAdmin
      .from("diagnostic_reports")
      .update(updateData)
      .eq("id", report_id)
      .eq("profile_id", effectiveProfileId);

    console.log(`[run-cmo-synthesis] ${cmoOutput ? "Completed" : "Failed"} — status: ${d2Status}`);

    return corsJson({
      success: !!cmoOutput,
      d2_status: d2Status,
      models_used: modelsUsed,
      cost: votingResult.total_cost,
      error: errorMessage ?? undefined,
    });
  } catch (err) {
    console.error("[run-cmo-synthesis] Fatal error:", err);
    return corsError(`Internal error: ${err instanceof Error ? err.message : String(err)}`);
  }
});
