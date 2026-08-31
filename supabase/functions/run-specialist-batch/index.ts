// ============================
// Run Specialist Batch — Edge Function
// ============================
// Runs 1 specialist per call with single model (Claude Opus).
// Called by frontend in sequence: 8 sequential calls, one per specialist.
// Each call completes in 15-25 seconds.

// SINGLE MODEL MODE — use GPT-5.2 via OpenAI Direct API for reliability
const MULTI_MODEL_ENABLED = false;
const SINGLE_MODEL = "openai/gpt-5.6-sol";

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

import { runVotingRound, extractJSON } from "../_shared/voting-engine.ts";
import { buildSpecialistConsensus } from "../_shared/consensus-builder.ts";
import { SPECIALIST_DEFINITIONS, buildSpecialistSystemPrompt } from "../_shared/specialist-prompts.ts";
import {
  buildSpecialistUserPrompt,
  type PatientContext,
} from "../_shared/prompt-builder.ts";
import { buildBodyCompSection, buildWearableSection, buildLifestyleSection, buildAdherenceSection, buildBiomarkerTrendSection, buildMedicationAdherenceSection, buildCGMSection, buildCycleSection, buildAllergyFamilySurgicalSection, buildNutritionSection } from "../_shared/build-patient-context.ts";
import type {
  SpecialistOutput,
  SpecialistDefinition,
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

interface BatchRequest {
  report_id: string;
  specialists: string[]; // e.g. ["endocrinologist", "cardiologist"]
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
    const body: BatchRequest = await req.json();
    const { report_id, specialists, user_id, medical_record_id, profile_id } = body;

    if (!report_id || !specialists?.length || !user_id || !medical_record_id) {
      return corsError("Missing required fields", 400);
    }

    console.log(`[run-specialist-batch] Starting batch: ${specialists.join(", ")}`);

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

    // Load patient data
    const patientContext = await loadPatientContext(supabaseAdmin, user_id, medical_record_id, effectiveProfileId);

    // Find specialist definitions
    const specDefs = specialists
      .map((type) => SPECIALIST_DEFINITIONS.find((d) => d.type === type))
      .filter(Boolean) as SpecialistDefinition[];

    if (specDefs.length === 0) {
      return corsError("No valid specialist types provided", 400);
    }

    // Run specialists sequentially — single model mode for reliability
    const results: Array<{
      specialist_type: string;
      success: boolean;
      output: SpecialistOutput | null;
      cost: number;
      models_used: string[];
      error?: string;
    }> = [];

    for (const spec of specDefs) {
      console.log(`[run-specialist-batch] Running ${spec.type} (single model: ${SINGLE_MODEL})...`);

      try {
        const systemPrompt = buildSpecialistSystemPrompt(spec);
        const userPrompt = buildSpecialistUserPrompt(spec, patientContext);

        const votingResult = await runVotingRound<SpecialistOutput>(
          systemPrompt,
          userPrompt,
          (raw) => extractJSON<SpecialistOutput>(raw),
          (responses, modelIds) => buildSpecialistConsensus(responses, modelIds),
          {
            temperature: 0.3,
            max_tokens: 8192,
            timeout_ms: 90_000,
            models: MULTI_MODEL_ENABLED ? undefined : [SINGLE_MODEL],
            user_id: user_id,
          },
        );

        // Save audit log (fire-and-forget)
        for (const resp of votingResult.individual_responses) {
          supabaseAdmin.from("voting_audit_log").insert({
            diagnostic_report_id: report_id,
            specialist_type: spec.type,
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

        if (votingResult.consensus) {
          // Defensive: ensure required arrays exist (LLM may omit them)
          const consensus = votingResult.consensus;
          if (!consensus.consolidated_findings) {
            consensus.consolidated_findings = [];
          }
          if (!consensus.cross_specialty_notes) {
            consensus.cross_specialty_notes = [];
          }
          if (!consensus.triage_feedback) {
            consensus.triage_feedback = { issues_found: [], missing_data: [] };
          }

          const modelsUsed = votingResult.individual_responses
            .filter((r) => r.success)
            .map((r) => r.model_id);

          results.push({
            specialist_type: spec.type,
            success: true,
            output: consensus,
            cost: votingResult.total_cost,
            models_used: modelsUsed,
          });

          console.log(`[run-specialist-batch] ${spec.type} done (${votingResult.successful_count}/${votingResult.total_count} models)`);
        } else {
          results.push({
            specialist_type: spec.type,
            success: false,
            output: null,
            cost: votingResult.total_cost,
            models_used: [],
            error: "No consensus reached",
          });
          console.warn(`[run-specialist-batch] ${spec.type} no consensus`);
        }
      } catch (err) {
        console.error(`[run-specialist-batch] ${spec.type} failed:`, err);
        results.push({
          specialist_type: spec.type,
          success: false,
          output: null,
          cost: 0,
          models_used: [],
          error: err instanceof Error ? err.message : String(err),
        });
      }

      // Small delay between specialists
      if (specDefs.indexOf(spec) < specDefs.length - 1) {
        await new Promise((r) => setTimeout(r, 800));
      }
    }

    // Save successful results to diagnostic_reports
    const successfulOutputs = results.filter((r) => r.success && r.output);
    const totalCost = results.reduce((sum, r) => sum + r.cost, 0);
    const allModels = results.flatMap((r) => r.models_used);

    if (successfulOutputs.length > 0) {
      // First, read current progress so we can update specialist statuses
      const { data: existing } = await supabaseAdmin
        .from("diagnostic_reports")
        .select("d2_progress")
        .eq("id", report_id)
        .eq("profile_id", effectiveProfileId)
        .single();

      const existingProgress = existing?.d2_progress ?? {};

      // Update progress specialist statuses
      const updatedProgress = {
        ...existingProgress,
        completed_specialists: (existingProgress.completed_specialists ?? 0) + successfulOutputs.length,
        specialists: (existingProgress.specialists ?? []).map((s: any) => {
          const result = results.find((r) => r.specialist_type === s.specialist_type);
          if (result) {
            return {
              ...s,
              status: result.success ? "completed" : "failed",
              completed_at: result.success ? new Date().toISOString() : undefined,
              error: result.error,
            };
          }
          return s;
        }),
      };

      // Use atomic RPC to append findings (prevents race condition with concurrent batches)
      const newFindings = JSON.stringify(successfulOutputs.map((r) => r.output!));
      const { data: rpcResult, error: rpcError } = await supabaseAdmin.rpc("append_specialist_findings", {
        p_report_id: report_id,
        p_profile_id: effectiveProfileId,
        p_new_findings: newFindings,
        p_cost_delta: totalCost,
        p_new_models: allModels,
        p_progress_update: updatedProgress,
      });

      if (rpcError) {
        console.error("[run-specialist-batch] Atomic append failed, falling back to direct update:", rpcError.message);
        // Fallback: direct update (may lose data in race conditions but at least doesn't crash)
        const { data: fallback } = await supabaseAdmin
          .from("diagnostic_reports")
          .select("d2_specialist_findings, d2_total_cost, d2_models_used")
          .eq("id", report_id)
          .eq("profile_id", effectiveProfileId)
          .single();

        await supabaseAdmin
          .from("diagnostic_reports")
          .update({
            d2_specialist_findings: [...(fallback?.d2_specialist_findings ?? []), ...successfulOutputs.map((r) => r.output!)],
            d2_total_cost: Math.round(((fallback?.d2_total_cost ?? 0) + totalCost) * 10000) / 10000,
            d2_models_used: [...new Set([...(fallback?.d2_models_used ?? []), ...allModels])],
            d2_progress: updatedProgress,
          })
          .eq("id", report_id)
          .eq("profile_id", effectiveProfileId);
      } else {
        console.log(`[run-specialist-batch] Atomic append OK: ${JSON.stringify(rpcResult)}`);
      }
    }

    return corsJson({
      success: true,
      batch: specialists,
      results: results.map((r) => ({
        specialist_type: r.specialist_type,
        success: r.success,
        models_used: r.models_used,
        cost: r.cost,
        error: r.error,
      })),
    });
  } catch (err) {
    console.error("[run-specialist-batch] Fatal error:", err);
    return corsError(`Internal error: ${err instanceof Error ? err.message : String(err)}`);
  }
});

// ============================================
// Load Patient Context (shared helper)
// ============================================

async function loadPatientContext(
  supabaseAdmin: any,
  userId: string,
  medicalRecordId: string,
  profileId: string,
): Promise<PatientContext> {
  const [profileRes, medsRes, eventsRes, resultsRes, reportRes, bodyCompCtx, wearableCtx, lifestyleCtx, adherenceCtx, biomarkerTrendCtx, medAdherenceCtx, cgmCtx, cycleCtx, allergyFamilySurgicalCtx, nutritionCtx] = await Promise.all([
    supabaseAdmin.from("user_profiles").select("*").eq("id", userId).eq("profile_id", profileId).single(),
    supabaseAdmin
      .from("medications_tracker")
      .select("*, medicines(salt_composition, drug_class)")
      .eq("user_id", userId)
      .eq("profile_id", profileId)
      .eq("is_active", true),
    supabaseAdmin
      .from("health_events")
      .select("*")
      .eq("user_id", userId)
      .eq("profile_id", profileId)
      .order("event_date", { ascending: false })
      .limit(50),
    supabaseAdmin
      .from("medical_record_results")
      .select("*")
      .eq("medical_record_id", medicalRecordId)
      .eq("profile_id", profileId),
    supabaseAdmin
      .from("diagnostic_reports")
      .select("findings, medical_records(report_date, lab_name)")
      .eq("medical_record_id", medicalRecordId)
      .eq("profile_id", profileId)
      .single(),
    buildBodyCompSection(supabaseAdmin, userId, profileId).catch(() => ""),
    buildWearableSection(supabaseAdmin, userId, profileId).catch(() => ""),
    buildLifestyleSection(supabaseAdmin, userId, profileId).catch(() => ""),
    buildAdherenceSection(supabaseAdmin, userId, profileId).catch(() => ""),
    buildBiomarkerTrendSection(supabaseAdmin, userId, profileId).catch(() => ""),
    buildMedicationAdherenceSection(supabaseAdmin, userId, profileId).catch(() => ""),
    buildCGMSection(supabaseAdmin, userId, profileId).catch(() => ""),
    buildCycleSection(supabaseAdmin, userId, profileId).catch(() => ""),
    buildAllergyFamilySurgicalSection(supabaseAdmin, userId, profileId).catch(() => ""),
    buildNutritionSection(supabaseAdmin, userId, profileId).catch(() => ""),
  ]);

  // Combine new context sections into a single string for the PatientContext
  const extraContext = [medAdherenceCtx, cgmCtx, cycleCtx, allergyFamilySurgicalCtx, nutritionCtx].filter(Boolean).join("\n\n");

  return {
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
    d1Findings: reportRes.data?.findings ?? [],
    reportDate: reportRes.data?.medical_records?.report_date,
    labName: reportRes.data?.medical_records?.lab_name,
    bodyCompContext: bodyCompCtx || undefined,
    wearableContext: wearableCtx || undefined,
    lifestyleContext: lifestyleCtx || undefined,
    adherenceContext: adherenceCtx || undefined,
    biomarkerTrendContext: [biomarkerTrendCtx, extraContext].filter(Boolean).join("\n\n") || undefined,
  };
}
