// ============================
// Run Pharmacologist — Edge Function
// ============================
// Runs pharmacologist analysis with single model (Claude Opus).
// Called AFTER all specialist batches complete.
// Reads specialist results from DB, checks medication interactions.
// Expected time: 15-25 seconds.

// SINGLE MODEL MODE — matches run-specialist-batch
const MULTI_MODEL_ENABLED = false;
const SINGLE_MODEL = "anthropic/claude-opus-4.6";

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

import { runVotingRound, extractJSON } from "../_shared/voting-engine.ts";
import { buildSpecialistConsensus } from "../_shared/consensus-builder.ts";
import { SPECIALIST_DEFINITIONS, buildSpecialistSystemPrompt } from "../_shared/specialist-prompts.ts";
import {
  buildPharmacologistUserPrompt,
  type PatientContext,
} from "../_shared/prompt-builder.ts";
import {
  buildBodyCompSection,
  buildMedicationAdherenceSection,
  buildBiomarkerTrendSection,
  buildCGMSection,
  buildAllergyFamilySurgicalSection,
} from "../_shared/build-patient-context.ts";
import type {
  SpecialistOutput,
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

interface PharmRequest {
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
    const body: PharmRequest = await req.json();
    const { report_id, user_id, medical_record_id, profile_id } = body;

    if (!report_id || !user_id || !medical_record_id) {
      return corsError("Missing required fields", 400);
    }

    console.log("[run-pharmacologist] Starting...");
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

    // Load patient data + specialist results from DB + context builders
    const [profileRes, medsRes, eventsRes, resultsRes, reportRes, bodyCompCtx, medAdherenceCtx, biomarkerTrendCtx, cgmCtx, allergyFamilySurgicalCtx] = await Promise.all([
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
      buildMedicationAdherenceSection(supabaseAdmin, user_id, effectiveProfileId).catch(() => ""),
      buildBiomarkerTrendSection(supabaseAdmin, user_id, effectiveProfileId).catch(() => ""),
      buildCGMSection(supabaseAdmin, user_id, effectiveProfileId).catch(() => ""),
      buildAllergyFamilySurgicalSection(supabaseAdmin, user_id, effectiveProfileId).catch(() => ""),
    ]);

    const report = reportRes.data;
    if (!report) {
      return corsError("Report not found", 404);
    }

    const medications = (medsRes.data ?? []).map((m: any) => ({
      medicine_name: m.medicine_name,
      dosage: m.dosage,
      frequency: m.frequency,
      salt_composition: m.medicines?.salt_composition,
      drug_class: m.medicines?.drug_class,
    }));

    // Skip if no medications
    if (medications.length === 0) {
      console.log("[run-pharmacologist] No medications, skipping");

      // Update progress
      const progress = report.d2_progress ?? {};
      const specialists = progress.specialists ?? [];
      const pharmIdx = specialists.findIndex((s: any) => s.specialist_type === "pharmacologist");
      if (pharmIdx !== -1) {
        specialists[pharmIdx].status = "completed";
        progress.completed_specialists = (progress.completed_specialists ?? 0) + 1;
      }

      await supabaseAdmin
        .from("diagnostic_reports")
        .update({ d2_progress: progress })
        .eq("id", report_id)
        .eq("profile_id", effectiveProfileId);

      return corsJson({ success: true, skipped: true, reason: "No medications" });
    }

    // Combine additional context for pharmacologist
    const additionalContext = [bodyCompCtx, medAdherenceCtx, biomarkerTrendCtx, cgmCtx, allergyFamilySurgicalCtx]
      .filter(Boolean).join("\n\n");

    const patientContext: PatientContext = {
      profile: profileRes.data ?? {},
      medications,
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
      biomarkerTrendContext: additionalContext || undefined,
    };

    const specialistOutputs: SpecialistOutput[] = report.d2_specialist_findings ?? [];

    // Run pharmacologist — single model for reliability
    const pharmacologistDef = SPECIALIST_DEFINITIONS.find((s) => s.type === "pharmacologist")!;
    const systemPrompt = buildSpecialistSystemPrompt(pharmacologistDef);
    const userPrompt = buildPharmacologistUserPrompt(patientContext, specialistOutputs);

    console.log(`[run-pharmacologist] Running with single model: ${SINGLE_MODEL}...`);

    const votingResult = await runVotingRound<SpecialistOutput>(
      systemPrompt,
      userPrompt,
      (raw) => extractJSON<SpecialistOutput>(raw),
      (responses, modelIds) => buildSpecialistConsensus(responses, modelIds),
      {
        temperature: 0.3,
        max_tokens: 4096,
        timeout_ms: 50_000,
        models: MULTI_MODEL_ENABLED ? undefined : [SINGLE_MODEL],
      },
    );

    // Save audit log
    for (const resp of votingResult.individual_responses) {
      supabaseAdmin.from("voting_audit_log").insert({
        diagnostic_report_id: report_id,
        profile_id: effectiveProfileId,
        specialist_type: "pharmacologist",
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

    // Save pharmacologist results
    const modelsUsed = votingResult.individual_responses
      .filter((r) => r.success)
      .map((r) => r.model_id);

    const existingModels: string[] = report.d2_models_used ?? [];
    const existingCost: number = report.d2_total_cost ?? 0;
    const progress = report.d2_progress ?? {};
    const specialists = progress.specialists ?? [];
    const pharmIdx = specialists.findIndex((s: any) => s.specialist_type === "pharmacologist");

    if (pharmIdx !== -1) {
      specialists[pharmIdx].status = votingResult.consensus ? "completed" : "failed";
      specialists[pharmIdx].completed_at = new Date().toISOString();
      if (votingResult.consensus) {
        progress.completed_specialists = (progress.completed_specialists ?? 0) + 1;
      }
    }
    progress.current_phase = "pharmacologist";

    await supabaseAdmin
      .from("diagnostic_reports")
      .update({
        d2_pharmacologist_review: votingResult.consensus ?? null,
        d2_total_cost: Math.round((existingCost + votingResult.total_cost) * 10000) / 10000,
        d2_models_used: [...new Set([...existingModels, ...modelsUsed])],
        d2_progress: progress,
      })
      .eq("id", report_id)
      .eq("profile_id", effectiveProfileId);

    console.log(`[run-pharmacologist] ${votingResult.consensus ? "done" : "failed"} (${votingResult.successful_count}/${votingResult.total_count} models)`);

    return corsJson({
      success: !!votingResult.consensus,
      models_used: modelsUsed,
      cost: votingResult.total_cost,
    });
  } catch (err) {
    console.error("[run-pharmacologist] Fatal error:", err);
    return corsError(`Internal error: ${err instanceof Error ? err.message : String(err)}`);
  }
});
