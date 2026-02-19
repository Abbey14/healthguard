// supabase/functions/run-full-diagnosis/index.ts
// Deno Edge Function — D2 Specialist Agent Orchestrator
// Runs specialist agents with multi-model voting consensus
// Deploy: supabase functions deploy run-full-diagnosis --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

import { corsHeaders, handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { runVotingRound, extractJSON } from "../_shared/voting-engine.ts";
import { buildSpecialistConsensus, buildCMOConsensus } from "../_shared/consensus-builder.ts";
import { SPECIALIST_DEFINITIONS, buildSpecialistSystemPrompt } from "../_shared/specialist-prompts.ts";
import {
  buildSpecialistUserPrompt,
  buildCMOUserPrompt,
  buildPharmacologistUserPrompt,
  type PatientContext,
} from "../_shared/prompt-builder.ts";
import { buildBodyCompSection, buildWearableSection, buildLifestyleSection, buildAdherenceSection, buildBiomarkerTrendSection, buildMedicationAdherenceSection, buildCGMSection, buildCycleSection, buildAllergyFamilySurgicalSection } from "../_shared/build-patient-context.ts";
import type {
  SpecialistOutput,
  CMOOutput,
  SpecialistDefinition,
  D2Progress,
  D2SpecialistProgress,
} from "../_shared/specialist-types.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

interface DiagnosisRequest {
  medical_record_id: string;
  user_id: string;
  profile_id?: string;
}

// ============================================
// Main Handler
// ============================================

// Extend globalThis for EdgeRuntime.waitUntil
declare const EdgeRuntime: { waitUntil: (promise: Promise<unknown>) => void };

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    const body: DiagnosisRequest = await req.json();
    const { medical_record_id, user_id, profile_id } = body;

    if (!medical_record_id || !user_id) {
      return errorResponse("Missing medical_record_id or user_id", 400);
    }

    console.log(`[run-full-diagnosis] Starting for record=${medical_record_id}, user=${user_id}`);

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

    // ── Quick validation: load report to check status ──
    const reportRes = await supabaseAdmin
      .from("diagnostic_reports")
      .select("*, medical_records(original_file_name, report_date, lab_name, report_type)")
      .eq("medical_record_id", medical_record_id)
      .eq("user_id", user_id)
      .eq("profile_id", effectiveProfileId)
      .single();

    if (reportRes.error || !reportRes.data) {
      console.error("[run-full-diagnosis] Report not found:", reportRes.error);
      return errorResponse("Diagnostic report not found. Run D1 triage first.", 404);
    }

    const report = reportRes.data;

    // Guard: prevent duplicate concurrent runs
    if (report.d2_status === "processing") {
      const startedAt = report.d2_started_at ? new Date(report.d2_started_at).getTime() : 0;
      const elapsedMs = Date.now() - startedAt;
      if (elapsedMs < 3 * 60 * 1000) {
        console.log(`[run-full-diagnosis] Already processing (started ${Math.round(elapsedMs / 1000)}s ago). Skipping.`);
        return jsonResponse({ success: true, message: "Analysis already in progress", d2_status: "processing" });
      }
      console.log(`[run-full-diagnosis] Previous run appears stuck (${Math.round(elapsedMs / 1000)}s). Re-running.`);
    }

    // ── Mark as processing immediately ──
    await supabaseAdmin
      .from("diagnostic_reports")
      .update({
        d2_status: "processing",
        d2_started_at: new Date().toISOString(),
        d2_error_message: null,
      })
      .eq("id", report.id)
      .eq("profile_id", effectiveProfileId);

    // ── Return HTTP 200 immediately — frontend will poll for progress ──
    // Use EdgeRuntime.waitUntil to continue processing in the background
    EdgeRuntime.waitUntil(
      runDiagnosisInBackground(supabaseAdmin, report, medical_record_id, user_id, effectiveProfileId)
    );

    return jsonResponse({ success: true, d2_status: "processing", message: "Analysis started" });

  } catch (err) {
    console.error("[run-full-diagnosis] Fatal error:", err);
    return errorResponse(`Internal error: ${err instanceof Error ? err.message : String(err)}`);
  }
});

// ============================================
// Background Processing (runs after HTTP response is sent)
// ============================================

async function runDiagnosisInBackground(
  supabaseAdmin: any,
  report: any,
  medical_record_id: string,
  user_id: string,
  profileId: string,
): Promise<void> {
  try {
    // ── Step 1: Load all patient data in parallel (including body comp + wearable + new builders) ──
    const [profileRes, medsRes, eventsRes, resultsRes, bodyCompCtx, wearableCtx, lifestyleCtx, adherenceCtx, biomarkerTrendCtx, medAdherenceCtx, cgmCtx, cycleCtx, allergyFamilySurgicalCtx] = await Promise.all([
      supabaseAdmin.from("user_profiles").select("*").eq("id", user_id).eq("profile_id", profileId).single(),
      supabaseAdmin
        .from("medications_tracker")
        .select("*, medicines(salt_composition, drug_class)")
        .eq("user_id", user_id)
        .eq("profile_id", profileId)
        .eq("is_active", true),
      supabaseAdmin
        .from("health_events")
        .select("*")
        .eq("user_id", user_id)
        .eq("profile_id", profileId)
        .order("event_date", { ascending: false })
        .limit(50),
      supabaseAdmin
        .from("medical_record_results")
        .select("*")
        .eq("medical_record_id", medical_record_id)
        .eq("profile_id", profileId),
      buildBodyCompSection(supabaseAdmin, user_id, profileId).catch(() => ""),
      buildWearableSection(supabaseAdmin, user_id, profileId).catch(() => ""),
      buildLifestyleSection(supabaseAdmin, user_id, profileId).catch(() => ""),
      buildAdherenceSection(supabaseAdmin, user_id, profileId).catch(() => ""),
      buildBiomarkerTrendSection(supabaseAdmin, user_id, profileId).catch(() => ""),
      buildMedicationAdherenceSection(supabaseAdmin, user_id, profileId).catch(() => ""),
      buildCGMSection(supabaseAdmin, user_id, profileId).catch(() => ""),
      buildCycleSection(supabaseAdmin, user_id, profileId).catch(() => ""),
      buildAllergyFamilySurgicalSection(supabaseAdmin, user_id, profileId).catch(() => ""),
    ]);

    const profile = profileRes.data ?? {};
    const medications = (medsRes.data ?? []).map((m: any) => ({
      medicine_name: m.medicine_name,
      dosage: m.dosage,
      frequency: m.frequency,
      salt_composition: m.medicines?.salt_composition,
      drug_class: m.medicines?.drug_class,
    }));
    const healthConditions = (eventsRes.data ?? []).map((e: any) => ({
      event_type: e.event_type,
      description: e.description,
      severity: e.severity,
      notes: e.notes,
    }));
    const testResults = (resultsRes.data ?? []).map((r: any) => ({
      test_name: r.test_name_standardized ?? r.test_name_extracted,
      observed_value: r.value_text ?? String(r.value ?? ""),
      unit: r.unit,
      reference_range_text: r.reference_range_low != null && r.reference_range_high != null
        ? `${r.reference_range_low} - ${r.reference_range_high}`
        : null,
      status: r.status_flag,
      test_category: r.test_category,
    }));
    const d1Findings = report.findings ?? [];

    // Combine additional context sections
    const extraContext = [biomarkerTrendCtx, medAdherenceCtx, cgmCtx, cycleCtx, allergyFamilySurgicalCtx].filter(Boolean).join("\n\n");

    const patientContext: PatientContext = {
      profile,
      medications,
      healthConditions,
      testResults,
      d1Findings,
      reportDate: report.medical_records?.report_date,
      labName: report.medical_records?.lab_name,
      bodyCompContext: bodyCompCtx || undefined,
      wearableContext: wearableCtx || undefined,
      lifestyleContext: lifestyleCtx || undefined,
      adherenceContext: adherenceCtx || undefined,
      biomarkerTrendContext: extraContext || undefined,
    };

    console.log(`[run-full-diagnosis] Data loaded: ${testResults.length} tests, ${medications.length} meds, ${d1Findings.length} D1 findings`);

    // ── Step 2: Select relevant specialists ──
    const activeSpecialists = selectSpecialists(d1Findings, testResults, medications);

    console.log(`[run-full-diagnosis] Selected specialists: ${activeSpecialists.map((s) => s.type).join(", ")}`);

    // Initialize progress tracking
    const d2Progress: D2Progress = {
      total_specialists: activeSpecialists.length + 2,
      completed_specialists: 0,
      current_phase: "specialists",
      specialists: [
        ...activeSpecialists.map((s) => ({
          specialist_type: s.type,
          specialist_name: s.name,
          status: "pending" as const,
        })),
        { specialist_type: "pharmacologist" as const, specialist_name: "Dr. Kapoor", status: "pending" as const },
        { specialist_type: "cmo" as const, specialist_name: "Dr. Agarwal", status: "pending" as const },
      ],
      started_at: new Date().toISOString(),
    };

    await updateProgress(supabaseAdmin, report.id, d2Progress);

    // ── Step 3: Run specialists in BATCHES OF 2 (controlled concurrency) ──
    // Each specialist runs 3 models through the ConcurrencyQueue (max 3 concurrent API calls).
    // We batch specialists in pairs to balance speed vs rate limits.
    // After each batch, we checkpoint results to the database.
    const specialistResults: SpecialistOutput[] = [];
    const allModelIds: string[] = [];
    let totalCost = 0;

    // Split specialists into batches of 2
    const batches: SpecialistDefinition[][] = [];
    for (let i = 0; i < activeSpecialists.length; i += 2) {
      batches.push(activeSpecialists.slice(i, i + 2));
    }

    console.log(`[run-full-diagnosis] Running ${activeSpecialists.length} specialists in ${batches.length} batches of 2...`);

    for (let batchIdx = 0; batchIdx < batches.length; batchIdx++) {
      const batch = batches[batchIdx];
      console.log(`[run-full-diagnosis] Batch ${batchIdx + 1}/${batches.length}: ${batch.map(s => s.type).join(", ")}`);

      // Mark batch as running
      for (const spec of batch) {
        const idx = d2Progress.specialists.findIndex(s => s.specialist_type === spec.type);
        if (idx !== -1) {
          d2Progress.specialists[idx].status = "running";
          d2Progress.specialists[idx].started_at = new Date().toISOString();
        }
      }
      await updateProgress(supabaseAdmin, report.id, d2Progress);

      // Run the 2 specialists in this batch concurrently
      // (their 3-model calls are rate-limited by the ConcurrencyQueue)
      const batchPromises = batch.map(async (spec) => {
        const idx = d2Progress.specialists.findIndex(s => s.specialist_type === spec.type);
        try {
          const result = await runSpecialistWithVoting(spec, patientContext, supabaseAdmin, report.id, profileId);
          if (idx !== -1) {
            d2Progress.specialists[idx].status = "completed";
            d2Progress.specialists[idx].completed_at = new Date().toISOString();
            d2Progress.completed_specialists++;
          }
          totalCost += result.cost;
          allModelIds.push(...result.modelsUsed);
          specialistResults.push(result.consensus);
          console.log(`[run-full-diagnosis] ${spec.type} ✅ (${d2Progress.completed_specialists}/${d2Progress.total_specialists})`);
        } catch (err) {
          console.error(`[run-full-diagnosis] Specialist ${spec.type} failed:`, err);
          if (idx !== -1) {
            d2Progress.specialists[idx].status = "failed";
            d2Progress.specialists[idx].error = String(err);
          }
        }
      });

      await Promise.all(batchPromises);

      // CHECKPOINT: Save partial results after each batch
      await updateProgress(supabaseAdmin, report.id, d2Progress);
      await supabaseAdmin
        .from("diagnostic_reports")
        .update({
          d2_specialist_findings: specialistResults,
          d2_total_cost: Math.round(totalCost * 10000) / 10000,
          d2_models_used: [...new Set(allModelIds)],
        })
        .eq("id", report.id)
        .eq("profile_id", profileId);

      // Small delay between batches to let rate limits reset
      if (batchIdx < batches.length - 1) {
        await new Promise((r) => setTimeout(r, 1000));
      }
    }

    console.log(`[run-full-diagnosis] ${specialistResults.length}/${activeSpecialists.length} specialists completed`);

    if (specialistResults.length === 0) {
      await supabaseAdmin
        .from("diagnostic_reports")
        .update({ d2_status: "failed", d2_error_message: "All specialists failed", d2_completed_at: new Date().toISOString() })
        .eq("id", report.id)
        .eq("profile_id", profileId);
      return;
    }

    // ── Step 4: Run Pharmacologist ──
    let pharmacologistOutput: SpecialistOutput | null = null;
    const pharmacologistDef = SPECIALIST_DEFINITIONS.find((s) => s.type === "pharmacologist")!;

    if (medications.length > 0) {
      d2Progress.current_phase = "pharmacologist";
      const pharmIdx = d2Progress.specialists.findIndex((s) => s.specialist_type === "pharmacologist");
      if (pharmIdx !== -1) {
        d2Progress.specialists[pharmIdx].status = "running";
        d2Progress.specialists[pharmIdx].started_at = new Date().toISOString();
      }
      await updateProgress(supabaseAdmin, report.id, d2Progress);

      try {
        const pharmResult = await runPharmacologistWithVoting(pharmacologistDef, patientContext, specialistResults, supabaseAdmin, report.id, profileId);
        pharmacologistOutput = pharmResult.consensus;
        totalCost += pharmResult.cost;
        allModelIds.push(...pharmResult.modelsUsed);
        if (pharmIdx !== -1) {
          d2Progress.specialists[pharmIdx].status = "completed";
          d2Progress.specialists[pharmIdx].completed_at = new Date().toISOString();
          d2Progress.completed_specialists++;
        }
      } catch (err) {
        console.error("[run-full-diagnosis] Pharmacologist failed:", err);
        const pharmIdx2 = d2Progress.specialists.findIndex((s) => s.specialist_type === "pharmacologist");
        if (pharmIdx2 !== -1) {
          d2Progress.specialists[pharmIdx2].status = "failed";
          d2Progress.specialists[pharmIdx2].error = String(err);
        }
      }
    } else {
      const pharmIdx = d2Progress.specialists.findIndex((s) => s.specialist_type === "pharmacologist");
      if (pharmIdx !== -1) {
        d2Progress.specialists[pharmIdx].status = "completed";
        d2Progress.completed_specialists++;
      }
    }

    await updateProgress(supabaseAdmin, report.id, d2Progress);

    // ── Step 5: Run CMO ──
    d2Progress.current_phase = "cmo";
    const cmoIdx = d2Progress.specialists.findIndex((s) => s.specialist_type === "cmo");
    if (cmoIdx !== -1) {
      d2Progress.specialists[cmoIdx].status = "running";
      d2Progress.specialists[cmoIdx].started_at = new Date().toISOString();
    }
    await updateProgress(supabaseAdmin, report.id, d2Progress);

    let cmoOutput: CMOOutput | null = null;
    const cmoDef = SPECIALIST_DEFINITIONS.find((s) => s.type === "cmo")!;

    try {
      const cmoResult = await runCMOWithVoting(cmoDef, patientContext, specialistResults, pharmacologistOutput, supabaseAdmin, report.id, profileId);
      cmoOutput = cmoResult.consensus;
      totalCost += cmoResult.cost;
      allModelIds.push(...cmoResult.modelsUsed);
      if (cmoIdx !== -1) {
        d2Progress.specialists[cmoIdx].status = "completed";
        d2Progress.specialists[cmoIdx].completed_at = new Date().toISOString();
        d2Progress.completed_specialists++;
      }
    } catch (err) {
      const cmoError = String(err);
      console.error("[run-full-diagnosis] CMO failed:", cmoError);
      if (cmoIdx !== -1) {
        d2Progress.specialists[cmoIdx].status = "failed";
        d2Progress.specialists[cmoIdx].error = cmoError;
      }
    }

    // ── Step 6: Save results ──
    const uniqueModels = [...new Set(allModelIds)];
    const anyFailed = d2Progress.specialists.some((s) => s.status === "failed");
    const d2Status = cmoOutput ? (anyFailed ? "partial" : "completed") : "failed";

    let d2ErrorMessage: string | null = null;
    if (d2Status === "failed") {
      const cmoProgress = d2Progress.specialists.find((s) => s.specialist_type === "cmo");
      d2ErrorMessage = cmoProgress?.error
        ? `CMO synthesis failed: ${cmoProgress.error.substring(0, 500)}`
        : "CMO synthesis failed";
    }

    const updateData: Record<string, unknown> = {
      d2_status: d2Status,
      d2_specialist_findings: specialistResults,
      d2_cmo_summary: cmoOutput,
      d2_pharmacologist_review: pharmacologistOutput,
      d2_completed_at: new Date().toISOString(),
      d2_total_cost: Math.round(totalCost * 10000) / 10000,
      d2_models_used: uniqueModels,
      d2_error_message: d2ErrorMessage,
    };

    if (cmoOutput) {
      updateData.urgency_level = cmoOutput.urgency_level;
      updateData.summary = cmoOutput.overall_assessment;
      updateData.recommended_actions = cmoOutput.action_plan.map((a) => a.action);
    }

    d2Progress.current_phase = "done";
    updateData.d2_progress = d2Progress;

    await supabaseAdmin
      .from("diagnostic_reports")
      .update(updateData)
      .eq("id", report.id)
      .eq("profile_id", profileId);

    console.log(`[run-full-diagnosis] Complete. Status=${d2Status}, Cost=$${totalCost.toFixed(4)}, Models=${uniqueModels.join(",")}`);

  } catch (err) {
    console.error("[run-full-diagnosis] Background processing fatal error:", err);
    // Try to update status to failed so the UI doesn't hang
    try {
      await supabaseAdmin
        .from("diagnostic_reports")
        .update({
          d2_status: "failed",
          d2_error_message: `Fatal error: ${err instanceof Error ? err.message : String(err)}`,
          d2_completed_at: new Date().toISOString(),
        })
        .eq("id", report.id)
        .eq("profile_id", profileId);
    } catch {
      console.error("[run-full-diagnosis] Could not update failure status");
    }
  }
}

// ============================================
// Specialist Selection Logic
// ============================================

function selectSpecialists(
  d1Findings: any[],
  testResults: any[],
  medications: any[],
): SpecialistDefinition[] {
  const selected = new Set<string>();

  // Map D1 finding categories to specialist types
  const categoryToSpecialist: Record<string, string[]> = {
    disease_match: [], // determined by the disease category
    causal_chain: [],
    drug_lab: ["pharmacologist"],
    duplicate_salt: ["pharmacologist"],
    pattern_correlation: [],
    staging: [],
  };

  // Map disease categories to specialists
  const diseaseCatMap: Record<string, string> = {
    endocrine: "endocrinologist",
    metabolic: "metabolic_specialist",
    hepatic: "hepatologist",
    renal: "nephrologist",
    cardiac: "cardiologist",
    hematologic: "hematologist",
    autoimmune: "immunologist",
    infectious: "immunologist",
    nutritional: "nutritionist",
    reproductive: "endocrinologist",
    respiratory: "immunologist",
    neurological: "endocrinologist", // many neurological issues start with metabolic/endocrine
  };

  // Analyze D1 findings
  for (const finding of d1Findings) {
    // Check metadata for disease category
    const diseaseCat = finding.metadata?.disease_category ?? finding.metadata?.category;
    if (diseaseCat && diseaseCatMap[diseaseCat]) {
      selected.add(diseaseCatMap[diseaseCat]);
    }

    // Check finding category
    const mappedSpecialists = categoryToSpecialist[finding.category] ?? [];
    for (const s of mappedSpecialists) {
      selected.add(s);
    }

    // Keyword-based matching from finding title/details
    const text = `${finding.title} ${finding.details}`.toLowerCase();
    if (text.includes("thyroid") || text.includes("tsh") || text.includes("diabetes") || text.includes("hba1c") || text.includes("insulin") || text.includes("pcos")) {
      selected.add("endocrinologist");
    }
    if (text.includes("cholesterol") || text.includes("lipid") || text.includes("ldl") || text.includes("hdl") || text.includes("triglyceride") || text.includes("cardiac")) {
      selected.add("cardiologist");
    }
    if (text.includes("kidney") || text.includes("renal") || text.includes("creatinine") || text.includes("egfr")) {
      selected.add("nephrologist");
    }
    if (text.includes("liver") || text.includes("hepat") || text.includes("sgot") || text.includes("sgpt") || text.includes("bilirubin") || text.includes("fatty liver")) {
      selected.add("hepatologist");
    }
    if (text.includes("anemia") || text.includes("hemoglobin") || text.includes("iron") || text.includes("ferritin") || text.includes("b12") || text.includes("platelet")) {
      selected.add("hematologist");
    }
    if (text.includes("vitamin") || text.includes("deficiency") || text.includes("nutritional") || text.includes("calcium") || text.includes("magnesium")) {
      selected.add("nutritionist");
    }
    if (text.includes("autoimmune") || text.includes("ana") || text.includes("inflammation") || text.includes("crp") || text.includes("esr")) {
      selected.add("immunologist");
    }
  }

  // Also check abnormal test results against specialist relevantTests
  const abnormalTests = testResults
    .filter((t: any) => t.status && t.status !== "normal" && t.status !== "Normal")
    .map((t: any) => t.test_name?.toLowerCase() ?? "");

  for (const def of SPECIALIST_DEFINITIONS) {
    if (def.type === "cmo" || def.type === "pharmacologist" || def.type === "metabolic_specialist") {
      continue; // These are handled separately
    }
    const relevantLC = def.relevantTests.map((t) => t.toLowerCase());
    const hasMatch = abnormalTests.some((t: string) =>
      relevantLC.some((r) => t.includes(r) || r.includes(t)),
    );
    if (hasMatch) {
      selected.add(def.type);
    }
  }

  // Pharmacologist: always if patient has medications
  if (medications.length > 0) {
    selected.add("pharmacologist");
  }

  // Remove pharmacologist and cmo from the parallel batch (handled separately)
  selected.delete("pharmacologist");
  selected.delete("cmo");

  // Metabolic specialist: if 3+ other specialists selected
  if (selected.size >= 3) {
    selected.add("metabolic_specialist");
  }

  // Convert to definitions
  const defs = [...selected]
    .map((type) => SPECIALIST_DEFINITIONS.find((d) => d.type === type))
    .filter(Boolean) as SpecialistDefinition[];

  // Ensure at least 1 specialist
  if (defs.length === 0) {
    // Default: nutritionist + endocrinologist (covers most routine checkup findings)
    const endoDef = SPECIALIST_DEFINITIONS.find((d) => d.type === "endocrinologist");
    const nutritionDef = SPECIALIST_DEFINITIONS.find((d) => d.type === "nutritionist");
    if (endoDef) defs.push(endoDef);
    if (nutritionDef) defs.push(nutritionDef);
  }

  return defs;
}

// ============================================
// Run Specialist with Voting
// ============================================

async function runSpecialistWithVoting(
  specialist: SpecialistDefinition,
  ctx: PatientContext,
  supabaseAdmin: any,
  reportId: string,
  profileId: string,
): Promise<{ consensus: SpecialistOutput; cost: number; modelsUsed: string[] }> {
  const systemPrompt = buildSpecialistSystemPrompt(specialist);
  const userPrompt = buildSpecialistUserPrompt(specialist, ctx);

  console.log(`[run-full-diagnosis] Running ${specialist.type} with voting...`);

  // Use all 3 models with ConcurrencyQueue (max 3 concurrent API calls)
  const votingResult = await runVotingRound<SpecialistOutput>(
    systemPrompt,
    userPrompt,
    (raw) => extractJSON<SpecialistOutput>(raw),
    (responses, modelIds) => buildSpecialistConsensus(responses, modelIds),
    { temperature: 0.3, max_tokens: 4096, timeout_ms: 45_000 },
  );

  // Save audit log (fire-and-forget to save time)
  for (const resp of votingResult.individual_responses) {
    supabaseAdmin.from("voting_audit_log").insert({
      diagnostic_report_id: reportId,
      profile_id: profileId,
      specialist_type: specialist.type,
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

  if (!votingResult.consensus) {
    throw new Error(`No consensus reached for ${specialist.type}`);
  }

  // Defensive: ensure consolidated_findings is always an array
  if (!votingResult.consensus.consolidated_findings) {
    votingResult.consensus.consolidated_findings = [];
  }
  if (!votingResult.consensus.cross_specialty_notes) {
    votingResult.consensus.cross_specialty_notes = [];
  }

  console.log(
    `[run-full-diagnosis] ${specialist.type}: ${votingResult.agreement_level} agreement, ${votingResult.successful_count}/${votingResult.total_count} models, ${votingResult.consensus.consolidated_findings.length} findings`,
  );

  return {
    consensus: votingResult.consensus,
    cost: votingResult.total_cost,
    modelsUsed: votingResult.individual_responses
      .filter((r) => r.success)
      .map((r) => r.model_id),
  };
}

// ============================================
// Run Pharmacologist with Voting
// ============================================

async function runPharmacologistWithVoting(
  pharmacologistDef: SpecialistDefinition,
  ctx: PatientContext,
  specialistOutputs: SpecialistOutput[],
  supabaseAdmin: any,
  reportId: string,
  profileId: string,
): Promise<{ consensus: SpecialistOutput; cost: number; modelsUsed: string[] }> {
  const systemPrompt = buildSpecialistSystemPrompt(pharmacologistDef);
  const userPrompt = buildPharmacologistUserPrompt(ctx, specialistOutputs);

  console.log("[run-full-diagnosis] Running pharmacologist with all 3 models...");

  // Use all 3 models — ConcurrencyQueue handles rate limiting
  const votingResult = await runVotingRound<SpecialistOutput>(
    systemPrompt,
    userPrompt,
    (raw) => extractJSON<SpecialistOutput>(raw),
    (responses, modelIds) => buildSpecialistConsensus(responses, modelIds),
    { temperature: 0.3, max_tokens: 4096, timeout_ms: 45_000 },
  );

  // Save audit log (fire-and-forget)
  for (const resp of votingResult.individual_responses) {
    supabaseAdmin.from("voting_audit_log").insert({
      diagnostic_report_id: reportId,
      profile_id: profileId,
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

  if (!votingResult.consensus) {
    throw new Error("No consensus reached for pharmacologist");
  }

  return {
    consensus: votingResult.consensus,
    cost: votingResult.total_cost,
    modelsUsed: votingResult.individual_responses
      .filter((r) => r.success)
      .map((r) => r.model_id),
  };
}

// ============================================
// Run CMO with Voting
// ============================================

async function runCMOWithVoting(
  cmoDef: SpecialistDefinition,
  ctx: PatientContext,
  specialistOutputs: SpecialistOutput[],
  pharmacologistOutput: SpecialistOutput | null,
  supabaseAdmin: any,
  reportId: string,
  profileId: string,
): Promise<{ consensus: CMOOutput; cost: number; modelsUsed: string[] }> {
  const systemPrompt = buildSpecialistSystemPrompt(cmoDef);
  const userPrompt = buildCMOUserPrompt(ctx, specialistOutputs, pharmacologistOutput);

  console.log("[run-full-diagnosis] Running CMO with voting...");
  console.log(`[run-full-diagnosis] CMO system prompt length: ${systemPrompt.length} chars`);
  console.log(`[run-full-diagnosis] CMO user prompt length: ${userPrompt.length} chars`);

  const votingResult = await runVotingRound<CMOOutput>(
    systemPrompt,
    userPrompt,
    (raw) => extractJSON<CMOOutput>(raw),
    (responses, modelIds) => buildCMOConsensus(responses, modelIds),
    {
      temperature: 0.3,
      max_tokens: 5000,
      timeout_ms: 55_000,
      models: ["anthropic/claude-opus-4.6"],   // Single model CMO — larger prompt needs most capable model
    },
  );

  // Save audit log (fire-and-forget)
  for (const resp of votingResult.individual_responses) {
    console.log(`[run-full-diagnosis] CMO model=${resp.model_id} success=${resp.success} latency=${resp.latency_ms}ms tokens=${resp.usage?.completion_tokens ?? 'N/A'} error=${resp.error ?? 'none'}`);
    supabaseAdmin.from("voting_audit_log").insert({
      diagnostic_report_id: reportId,
      profile_id: profileId,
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

  if (!votingResult.consensus) {
    const failDetails = votingResult.individual_responses
      .map((r) => `${r.model_id}: ${r.error ?? 'unknown'} (raw length: ${r.raw_content?.length ?? 0})`)
      .join("; ");
    console.error(`[run-full-diagnosis] CMO consensus failed. Details: ${failDetails}`);
    throw new Error(`No consensus reached for CMO: ${failDetails}`);
  }

  return {
    consensus: votingResult.consensus,
    cost: votingResult.total_cost,
    modelsUsed: votingResult.individual_responses
      .filter((r) => r.success)
      .map((r) => r.model_id),
  };
}

// ============================================
// Progress Update Helper
// ============================================

async function updateProgress(
  supabaseAdmin: any,
  reportId: string,
  progress: D2Progress,
): Promise<void> {
  try {
    await supabaseAdmin
      .from("diagnostic_reports")
      .update({ d2_progress: progress })
      .eq("id", reportId);
  } catch (err) {
    console.error("[run-full-diagnosis] Progress update failed:", err);
  }
}
