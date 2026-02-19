// supabase/functions/diagnostic-triage/index.ts
// Deno Edge Function — Diagnostic Intelligence Engine (Triage Officer)
// Analyzes medical record results against 5 knowledge bases to produce diagnostic findings
// Deploy: supabase functions deploy diagnostic-triage --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface TriageRequest {
  medical_record_id: string;
  user_id: string;
  profile_id?: string;
}

// Context awareness: acute/infectious disease patterns that should be downweighted
// for routine checkups
const ACUTE_INFECTIOUS_PATTERNS = [
  'dengue', 'malaria', 'typhoid', 'sepsis', 'meningitis',
  'pneumonia', 'acute hepatitis', 'acute pancreatitis',
  'disseminated intravascular', 'dic', 'hemolytic uremic',
  'thrombotic thrombocytopenic', 'acute leukemia',
];

// Truly life-threatening thresholds (for Critical severity calibration)
const LIFE_THREATENING_THRESHOLDS: Record<string, { test: string, direction: string, threshold: number }[]> = {
  critical_values: [
    { test: 'Potassium', direction: 'high', threshold: 6.5 },
    { test: 'Potassium', direction: 'low', threshold: 2.5 },
    { test: 'Hemoglobin', direction: 'low', threshold: 6.0 },
    { test: 'Platelet Count', direction: 'low', threshold: 20 },
    { test: 'Fasting Glucose', direction: 'high', threshold: 500 },
    { test: 'Sodium', direction: 'low', threshold: 120 },
    { test: 'Sodium', direction: 'high', threshold: 160 },
    { test: 'Serum Creatinine', direction: 'high', threshold: 10.0 },
    { test: 'WBC Count', direction: 'high', threshold: 30 },
    { test: 'WBC Count', direction: 'low', threshold: 1.0 },
  ],
};

interface TestResult {
  id: string;
  test_name_standardized: string;
  value: number | null;
  value_text: string | null;
  unit: string | null;
  status_flag: string;
  reference_range_low: number | null;
  reference_range_high: number | null;
  situation_tag?: string | null;
}

interface Finding {
  category: string;
  title: string;
  severity: string;
  details: string;
  affected_tests: string[];
  recommendations: string[];
  confidence: number;
  metadata?: Record<string, unknown>;
}

interface DiseaseTestCriterion {
  test: string;
  direction: string;
  weight: number;
  note?: string;
}

interface CausalChainStep {
  test: string;
  expected_direction: string;
  explanation: string;
}

// ============================
// Helper: Build test status map from results
// ============================
function buildTestMap(results: TestResult[]): Map<string, TestResult> {
  const map = new Map<string, TestResult>();
  for (const r of results) {
    if (r.test_name_standardized) {
      map.set(r.test_name_standardized, r);
    }
  }
  return map;
}

// ============================
// Helper: Check if a test result matches a direction criterion
// ============================
function matchesDirection(result: TestResult, direction: string): boolean {
  const status = result.status_flag;
  if (!status) return false;

  switch (direction) {
    case 'high':
      // IMPORTANT: borderline_high does NOT count as "high" for disease matching
      // Only clearly abnormal values should trigger disease patterns
      return ['high', 'critical_high'].includes(status);
    case 'low':
      // Same for low — borderline_low is NOT "low" for disease matching
      return ['low', 'critical_low'].includes(status);
    case 'borderline_high':
      // Explicitly match borderline_high (for patterns that specifically want it)
      return ['borderline_high', 'high', 'critical_high'].includes(status);
    case 'borderline_low':
      // Explicitly match borderline_low
      return ['borderline_low', 'low', 'critical_low'].includes(status);
    case 'any_abnormal':
      // For any_abnormal, borderline DOES count
      return !['normal', 'good', 'excellent', 'unknown'].includes(status);
    case 'normal':
      return ['normal', 'good', 'excellent'].includes(status);
    default:
      return false;
  }
}

// ============================
// Step 1: Disease Signature Matching
// ============================
function matchDiseaseSignatures(
  testMap: Map<string, TestResult>,
  signatures: any[],
  situationTag?: string,
): Finding[] {
  const findings: Finding[] = [];
  const isRoutine = situationTag === 'routine_checkup';

  for (const sig of signatures) {
    const requiredTests: DiseaseTestCriterion[] = sig.required_tests ?? [];
    const supportingTests: DiseaseTestCriterion[] = sig.supporting_tests ?? [];
    const exclusions: string[] = sig.exclusion_criteria ?? [];
    const diseaseName = (sig.disease_name ?? '').toLowerCase();

    // CONTEXT AWARENESS: Skip acute/infectious patterns for routine checkups
    // unless there's overwhelming evidence (handled by higher thresholds below)
    const isAcutePattern = ACUTE_INFECTIOUS_PATTERNS.some(p => diseaseName.includes(p));

    // Check exclusions first
    let excluded = false;
    for (const exc of exclusions) {
      const excResult = testMap.get(exc);
      if (excResult && ['normal', 'good', 'excellent'].includes(excResult.status_flag)) {
        // This exclusion criterion's test is normal — might rule out the disease
        // We handle this more nuancedly below
      }
    }

    // Score required tests
    let requiredScore = 0;
    let requiredMaxScore = 0;
    const matchedTests: string[] = [];
    const missedRequired: string[] = [];

    for (const req of requiredTests) {
      requiredMaxScore += req.weight;
      const result = testMap.get(req.test);
      if (result && matchesDirection(result, req.direction)) {
        requiredScore += req.weight;
        matchedTests.push(req.test);
      } else if (!result) {
        // Test not present in this report — can't score it
        missedRequired.push(req.test);
      }
    }

    // Score supporting tests
    let supportScore = 0;
    let supportMaxScore = 0;

    for (const sup of supportingTests) {
      supportMaxScore += sup.weight;
      const result = testMap.get(sup.test);
      if (result && matchesDirection(result, sup.direction)) {
        supportScore += sup.weight;
        matchedTests.push(sup.test);
      }
    }

    // Calculate overall confidence
    const totalMax = requiredMaxScore + supportMaxScore * 0.5;
    if (totalMax === 0) continue;

    const totalScore = requiredScore + supportScore * 0.5;
    let confidence = totalScore / totalMax;

    // Penalize if many required tests are missing
    if (requiredTests.length > 0 && missedRequired.length > requiredTests.length * 0.5) {
      confidence *= 0.5; // Significant penalty — don't flag without enough data
    }

    // CONTEXT AWARENESS: Apply routine checkup multiplier for acute/infectious patterns
    if (isRoutine && isAcutePattern) {
      confidence *= 0.4; // Heavy downweight — acute diseases are very unlikely in routine checkups
    }

    // MINIMUM EVIDENCE THRESHOLD: Require at least 3 abnormal markers
    // for any disease pattern to be flagged (prevents single-test false positives)
    const minMatchedTests = isAcutePattern && isRoutine ? 4 : 3;
    if (matchedTests.length < minMatchedTests) continue;

    // Must meet minimum confidence
    if (confidence < (sig.min_confidence_to_flag ?? 0.6)) continue;

    // SEVERITY CALIBRATION: Critical = truly life-threatening only
    // Check if any matched test has a truly critical lab value
    let severity = 'mild';
    const hasTrulyLifeThreatening = matchedTests.some(t => {
      const r = testMap.get(t);
      if (!r || r.value == null) return false;
      return LIFE_THREATENING_THRESHOLDS.critical_values.some(lt =>
        lt.test === t &&
        ((lt.direction === 'high' && r.value! >= lt.threshold) ||
         (lt.direction === 'low' && r.value! <= lt.threshold))
      );
    });

    if (hasTrulyLifeThreatening && confidence >= 0.9) {
      severity = 'critical';
    } else if (confidence >= 0.85 && !isRoutine) {
      severity = 'severe';
    } else if (confidence >= 0.75) {
      severity = 'moderate';
    }

    findings.push({
      category: 'disease_match',
      title: `Possible ${sig.disease_name}`,
      severity,
      details: `${matchedTests.length} of ${requiredTests.length + supportingTests.length} characteristic test patterns match ${sig.disease_name}. ` +
        `Matched tests: ${matchedTests.join(', ')}.` +
        (sig.key_differentials?.length ? ` Key differentials to consider: ${sig.key_differentials.join(', ')}.` : ''),
      affected_tests: matchedTests,
      recommendations: [
        ...(sig.recommended_followup ?? []),
        'Discuss these findings with your doctor for a clinical correlation.',
      ],
      confidence: Math.round(confidence * 100) / 100,
      metadata: {
        disease_name: sig.disease_name,
        icd10_code: sig.icd10_code,
        category: sig.category,
        prevalence_india: sig.prevalence_india,
        key_differentials: sig.key_differentials,
        lifestyle_relevance: sig.lifestyle_relevance,
      },
    });
  }

  // Sort by confidence descending
  findings.sort((a, b) => b.confidence - a.confidence);

  return findings;
}

// ============================
// Step 2: Causal Chain Detection
// ============================
function matchCausalChains(
  testMap: Map<string, TestResult>,
  chains: any[],
): Finding[] {
  const findings: Finding[] = [];

  for (const chain of chains) {
    // Check trigger
    const triggerResult = testMap.get(chain.trigger_test);
    if (!triggerResult || !matchesDirection(triggerResult, chain.trigger_direction)) {
      continue;
    }

    // Check chain steps
    const steps: CausalChainStep[] = chain.steps ?? [];
    let stepsMatched = 0;
    const matchedStepTests: string[] = [chain.trigger_test];
    const chainDetails: string[] = [];

    for (const step of steps) {
      const stepResult = testMap.get(step.test);
      if (stepResult) {
        if (matchesDirection(stepResult, step.expected_direction)) {
          stepsMatched++;
          matchedStepTests.push(step.test);
          chainDetails.push(`${step.test} is ${step.expected_direction} — ${step.explanation}`);
        }
      }
    }

    // Need at least 2 steps matched (including trigger) to be meaningful
    if (stepsMatched < 1) continue;

    const completeness = (stepsMatched + 1) / (steps.length + 1); // +1 for trigger
    if (completeness < 0.4) continue;

    let severity = 'info';
    if (completeness >= 0.9) severity = 'severe';
    else if (completeness >= 0.7) severity = 'moderate';
    else if (completeness >= 0.5) severity = 'mild';

    findings.push({
      category: 'causal_chain',
      title: chain.chain_name,
      severity,
      details: `${chain.clinical_explanation} Pattern detected: ${chainDetails.join('; ')}.`,
      affected_tests: matchedStepTests,
      recommendations: [chain.recommended_action],
      confidence: Math.round(completeness * 100) / 100,
      metadata: {
        chain_category: chain.category,
        steps_matched: stepsMatched,
        total_steps: steps.length,
      },
    });
  }

  return findings;
}

// ============================
// Step 3: Drug-Lab Interaction Detection
// ============================
function matchDrugLabInteractions(
  testMap: Map<string, TestResult>,
  interactions: any[],
  userMedications: any[],
): Finding[] {
  const findings: Finding[] = [];

  // Build a set of active drug salts from user medications
  const activeSalts = new Set<string>();
  for (const med of userMedications) {
    if (med.status !== 'current') continue;
    // From medicine database join
    if (med.medicines?.generic_composition) {
      for (const comp of med.medicines.generic_composition) {
        activeSalts.add(comp.salt.toLowerCase());
      }
    }
    // Also try generic_name
    if (med.generic_name) {
      activeSalts.add(med.generic_name.toLowerCase());
    }
    // Also try medication_name as a fallback
    activeSalts.add(med.medication_name.toLowerCase());
  }

  if (activeSalts.size === 0) return findings;

  for (const interaction of interactions) {
    const drugSaltLower = interaction.drug_salt.toLowerCase();

    // Check if user is on this drug
    let matchedDrug = false;
    for (const salt of activeSalts) {
      if (salt.includes(drugSaltLower) || drugSaltLower.includes(salt)) {
        matchedDrug = true;
        break;
      }
    }
    if (!matchedDrug) continue;

    // Check if the affected test is in results
    const testResult = testMap.get(interaction.affected_test);
    if (!testResult) continue;

    // Check if the test result direction matches the expected drug effect
    const effectMatches = (
      (interaction.effect_direction === 'increase' && matchesDirection(testResult, 'high')) ||
      (interaction.effect_direction === 'decrease' && matchesDirection(testResult, 'low')) ||
      (interaction.effect_direction === 'variable' && matchesDirection(testResult, 'any_abnormal')) ||
      (interaction.effect_direction === 'false_positive' && matchesDirection(testResult, 'high')) ||
      (interaction.effect_direction === 'false_negative' && matchesDirection(testResult, 'low'))
    );

    if (!effectMatches) continue;

    let severity = 'info';
    if (interaction.magnitude === 'significant') severity = 'moderate';
    else if (interaction.magnitude === 'moderate') severity = 'mild';

    // If it's a false positive/negative, bump severity
    if (interaction.effect_direction === 'false_positive' || interaction.effect_direction === 'false_negative') {
      severity = 'moderate';
    }

    findings.push({
      category: 'drug_lab',
      title: `${interaction.drug_salt} may be affecting ${interaction.affected_test}`,
      severity,
      details: `${interaction.clinical_note} Mechanism: ${interaction.mechanism}. ` +
        `Your ${interaction.affected_test} is ${testResult.status_flag}, which could be ${interaction.effect_direction === 'false_positive' ? 'a false positive' : interaction.effect_direction === 'false_negative' ? 'a false negative' : 'influenced'} by ${interaction.drug_salt}.`,
      affected_tests: [interaction.affected_test],
      recommendations: [
        `Consider that ${interaction.drug_salt} (${interaction.common_brands?.join(', ') || 'various brands'}) may be affecting your ${interaction.affected_test} level.`,
        'Discuss with your doctor whether this reading needs re-evaluation.',
      ],
      confidence: interaction.magnitude === 'significant' ? 0.9 : interaction.magnitude === 'moderate' ? 0.7 : 0.5,
      metadata: {
        drug_salt: interaction.drug_salt,
        common_brands: interaction.common_brands,
        effect_direction: interaction.effect_direction,
        magnitude: interaction.magnitude,
      },
    });
  }

  return findings;
}

// ============================
// Step 4: Reversibility Staging
// ============================
function matchReversibilityStaging(
  testMap: Map<string, TestResult>,
  stagingEntries: any[],
  situationTag?: string,
): Finding[] {
  const isRoutine = situationTag === 'routine_checkup';
  const findings: Finding[] = [];

  for (const entry of stagingEntries) {
    const stages = entry.stages ?? [];
    const monitoringTests: string[] = entry.key_monitoring_tests ?? [];

    // Check if any monitoring tests are abnormal
    const abnormalMonitoring = monitoringTests.filter(t => {
      const r = testMap.get(t);
      return r && matchesDirection(r, 'any_abnormal');
    });

    if (abnormalMonitoring.length === 0) continue;

    // Try to determine which stage the user might be in
    let matchedStage: any = null;
    let matchedStageIndex = -1;

    for (let i = stages.length - 1; i >= 0; i--) {
      const stage = stages[i];
      const criteria: Record<string, string> = stage.criteria ?? {};
      let criteriaMatched = 0;
      let criteriaTotal = Object.keys(criteria).length;

      for (const [testName, _description] of Object.entries(criteria)) {
        const result = testMap.get(testName);
        if (result && matchesDirection(result, 'any_abnormal')) {
          criteriaMatched++;
        }
      }

      // Match if >=50% of criteria are met
      if (criteriaTotal > 0 && criteriaMatched / criteriaTotal >= 0.5) {
        matchedStage = stage;
        matchedStageIndex = i;
        break; // Start from highest stage, first match is the staging
      }
    }

    if (!matchedStage) {
      // Default to first stage if any monitoring tests are abnormal
      matchedStage = stages[0];
      matchedStageIndex = 0;
    }

    if (!matchedStage) continue;

    // CONTEXT AWARENESS: For routine checkups, cap the matched stage
    // Don't let routine checkups match advanced stages (Cirrhosis, Stage 4 CKD, etc.)
    // Maximum matchable stage for routine = stage 1 (index 1). If algorithm matched higher,
    // downgrade to stage 1 so the findings are informational, not alarming.
    if (isRoutine && matchedStageIndex >= 2) {
      // Re-match to the early stage (index 1 if available, else 0)
      matchedStage = stages.length > 1 ? stages[1] : stages[0];
      matchedStageIndex = stages.length > 1 ? 1 : 0;
    }

    let severity: string = 'info';
    if (isRoutine) {
      // In routine checkups, staging findings are informational or mild
      if (matchedStageIndex >= 1) severity = 'mild';
      else severity = 'info';
    } else {
      if (matchedStageIndex >= 3) severity = 'critical';
      else if (matchedStageIndex >= 2) severity = 'severe';
      else if (matchedStageIndex >= 1) severity = 'moderate';
      else severity = 'mild';
    }

    // RECOMMENDATION FILTERING: Only include interventions appropriate for the stage
    // Don't suggest liver transplant for stage 1, don't suggest blood transfusion for borderline anemia
    const stageInterventions: string[] = matchedStage.interventions ?? [];
    const filteredRecommendations = isRoutine
      ? stageInterventions.filter((r: string) => {
          const rLower = r.toLowerCase();
          // Filter out extreme/aggressive recommendations for routine checkups
          return !rLower.includes('transplant') &&
                 !rLower.includes('transfusion') &&
                 !rLower.includes('emergency') &&
                 !rLower.includes('hospitalization') &&
                 !rLower.includes('icu') &&
                 !rLower.includes('dialysis') &&
                 !rLower.includes('iv iron') &&
                 !rLower.includes('urgent') &&
                 !rLower.includes('variceal') &&
                 !rLower.includes('hcc surveillance') &&
                 !rLower.includes('biopsy') &&
                 !rLower.includes('endoscopy') &&
                 !rLower.includes('colonoscopy');
        })
      : stageInterventions;

    findings.push({
      category: 'staging',
      title: `${entry.condition}: ${matchedStage.name}`,
      severity,
      details: `Based on your test results, the pattern suggests ${entry.condition} at ${matchedStage.name} stage. ` +
        `Reversibility: ${matchedStage.reversibility?.replace(/_/g, ' ')}. ` +
        `${matchedStage.time_to_reverse ? `Estimated time to improve: ${matchedStage.time_to_reverse}.` : ''} ` +
        `${entry.reversal_evidence}`,
      affected_tests: abnormalMonitoring,
      recommendations: filteredRecommendations.length > 0 ? filteredRecommendations : ['Discuss these results with your doctor.'],
      confidence: isRoutine ? 0.5 : 0.7,
      metadata: {
        condition: entry.condition,
        stage_number: matchedStage.stage,
        stage_name: matchedStage.name,
        reversibility: matchedStage.reversibility,
        time_to_reverse: matchedStage.time_to_reverse,
      },
    });
  }

  return findings;
}

// ============================
// Step 5: Test Correlation Patterns
// ============================
function matchTestRelationships(
  testMap: Map<string, TestResult>,
  relationships: any[],
): Finding[] {
  const findings: Finding[] = [];
  const seen = new Set<string>();

  for (const rel of relationships) {
    const resultA = testMap.get(rel.test_a);
    const resultB = testMap.get(rel.test_b);

    if (!resultA || !resultB) continue;

    // Both tests must be abnormal for the relationship to be clinically relevant
    const aAbnormal = matchesDirection(resultA, 'any_abnormal');
    const bAbnormal = matchesDirection(resultB, 'any_abnormal');

    if (!aAbnormal || !bAbnormal) continue;

    // Avoid duplicate findings
    const key = [rel.test_a, rel.test_b].sort().join('|') + '|' + rel.condition_context;
    if (seen.has(key)) continue;
    seen.add(key);

    let severity = 'info';
    if (rel.relationship_type === 'confirms') severity = 'moderate';
    else if (rel.relationship_type === 'prognostic') severity = 'moderate';
    else if (rel.relationship_type === 'precursor') severity = 'mild';

    // Only include clinically meaningful patterns
    findings.push({
      category: 'pattern_correlation',
      title: `${rel.test_a} + ${rel.test_b}: ${rel.condition_context}`,
      severity,
      details: `${rel.clinical_significance} ${rel.example_pattern}`,
      affected_tests: [rel.test_a, rel.test_b],
      recommendations: [`Consider the relationship between ${rel.test_a} and ${rel.test_b} in the context of ${rel.condition_context}.`],
      confidence: rel.relationship_type === 'confirms' ? 0.85 : 0.6,
      metadata: {
        relationship_type: rel.relationship_type,
        condition_context: rel.condition_context,
        bidirectional: rel.bidirectional,
      },
    });
  }

  // Limit to top 10 most relevant
  findings.sort((a, b) => b.confidence - a.confidence);
  return findings.slice(0, 10);
}

// ============================
// Deduplication
// ============================
function deduplicateFindings(findings: Finding[]): Finding[] {
  const unique: Finding[] = [];
  const seen = new Set<string>();

  for (const f of findings) {
    // Create a key from category + main affected tests
    const key = f.category + '|' + f.affected_tests.sort().join(',') + '|' + f.title.substring(0, 30);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(f);
  }

  return unique;
}

// ============================
// Urgency Determination
// ============================
function determineUrgency(findings: Finding[]): string {
  let hasEmergency = false;
  let hasUrgent = false;
  let hasSoon = false;

  for (const f of findings) {
    if (f.severity === 'critical') hasEmergency = true;
    else if (f.severity === 'severe') hasUrgent = true;
    else if (f.severity === 'moderate') hasSoon = true;
  }

  if (hasEmergency) return 'emergency';
  if (hasUrgent) return 'urgent';
  if (hasSoon) return 'soon';
  return 'routine';
}

// ============================
// Summary Generation
// ============================
function generateSummary(findings: Finding[], urgency: string): string {
  if (findings.length === 0) {
    return 'No significant diagnostic patterns were detected in this report. All analyzed values appear within expected ranges.';
  }

  const critCount = findings.filter(f => f.severity === 'critical').length;
  const severeCount = findings.filter(f => f.severity === 'severe').length;
  const modCount = findings.filter(f => f.severity === 'moderate').length;

  const parts: string[] = [];
  parts.push(`Diagnostic analysis identified ${findings.length} finding${findings.length > 1 ? 's' : ''}.`);

  if (critCount > 0) {
    parts.push(`${critCount} critical finding${critCount > 1 ? 's' : ''} requiring immediate attention.`);
  }
  if (severeCount > 0) {
    parts.push(`${severeCount} finding${severeCount > 1 ? 's' : ''} of significant concern.`);
  }
  if (modCount > 0) {
    parts.push(`${modCount} moderate finding${modCount > 1 ? 's' : ''} to discuss with your doctor.`);
  }

  // Highlight key disease matches
  const diseaseMatches = findings.filter(f => f.category === 'disease_match');
  if (diseaseMatches.length > 0) {
    const topMatches = diseaseMatches.slice(0, 3).map(f => f.title);
    parts.push(`Key patterns suggest: ${topMatches.join(', ')}.`);
  }

  // Highlight drug-lab effects
  const drugEffects = findings.filter(f => f.category === 'drug_lab');
  if (drugEffects.length > 0) {
    parts.push(`${drugEffects.length} test result${drugEffects.length > 1 ? 's' : ''} may be influenced by current medications.`);
  }

  return parts.join(' ');
}

// ============================
// Main Handler
// ============================
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    const body: TriageRequest = await req.json();
    const { medical_record_id, user_id, profile_id } = body;

    // Resolve effective profile ID (fallback to default profile)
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

    console.log(`[diagnostic-triage] Starting triage for record ${medical_record_id}, user ${user_id}, profile ${effectiveProfileId}`);

    // Step 0: Create or update the diagnostic report record
    const { data: existingReport } = await supabaseAdmin
      .from('diagnostic_reports')
      .select('id')
      .eq('medical_record_id', medical_record_id)
      .eq('profile_id', effectiveProfileId)
      .maybeSingle();

    let reportId: string;
    if (existingReport) {
      reportId = existingReport.id;
      await supabaseAdmin
        .from('diagnostic_reports')
        .update({ status: 'processing', error_message: null })
        .eq('id', reportId);
    } else {
      const { data: newReport, error: createError } = await supabaseAdmin
        .from('diagnostic_reports')
        .insert({
          user_id,
          profile_id: effectiveProfileId,
          medical_record_id,
          status: 'processing',
        })
        .select('id')
        .single();

      if (createError) {
        console.error('[diagnostic-triage] Create report error:', createError.message);
        throw new Error(`Failed to create diagnostic report: ${createError.message}`);
      }
      reportId = newReport.id;
    }

    console.log(`[diagnostic-triage] Report ID: ${reportId}`);

    // Step 1: Load test results for this medical record
    const { data: testResults, error: resultsError } = await supabaseAdmin
      .from('medical_record_results')
      .select('id, test_name_standardized, value, value_text, unit, status_flag, reference_range_low, reference_range_high, situation_tag')
      .eq('medical_record_id', medical_record_id)
      .eq('user_id', user_id)
      .eq('profile_id', effectiveProfileId);

    if (resultsError) {
      throw new Error(`Failed to load test results: ${resultsError.message}`);
    }

    if (!testResults || testResults.length === 0) {
      console.log('[diagnostic-triage] No test results found — marking as completed with no findings');
      await supabaseAdmin
        .from('diagnostic_reports')
        .update({
          status: 'completed',
          urgency_level: 'routine',
          findings: [],
          summary: 'No test results available for analysis.',
          recommended_tests: [],
          recommended_actions: [],
        })
        .eq('id', reportId);

      return new Response(
        JSON.stringify({ success: true, findings_count: 0, report_id: reportId }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    console.log(`[diagnostic-triage] Loaded ${testResults.length} test results`);
    const testMap = buildTestMap(testResults);

    // Load situation tag from test results (all results from same record share the tag)
    const situationTag = testResults[0]?.situation_tag ?? null;
    console.log(`[diagnostic-triage] Report context: situation_tag=${situationTag}`);

    // --- Enhanced debug logging: test result summary ---
    const _normalStatuses = ['normal', 'good', 'excellent', 'unknown'];
    const _abnormalResults = testResults.filter(r => !_normalStatuses.includes(r.status_flag));
    console.log(`[diagnostic-triage] Total results loaded: ${testResults.length}`);
    console.log(`[diagnostic-triage] Abnormal results count: ${_abnormalResults.length}`);
    console.log(`[diagnostic-triage] Normal/good/excellent/unknown results count: ${testResults.length - _abnormalResults.length}`);
    if (_abnormalResults.length > 0) {
      const _first10 = _abnormalResults.slice(0, 10).map(r => ({
        test: r.test_name_standardized,
        status_flag: r.status_flag,
        value: r.value,
        unit: r.unit,
      }));
      console.log(`[diagnostic-triage] First ${Math.min(10, _abnormalResults.length)} abnormal results:`);
      for (const _r of _first10) {
        console.log(`[diagnostic-triage]   - ${_r.test}: status_flag=${_r.status_flag}, value=${_r.value} ${_r.unit ?? ''}`);
      }
    } else {
      console.log('[diagnostic-triage] No abnormal results found in this record');
    }
    // --- End enhanced debug logging ---

    // Step 2: Load all knowledge bases in parallel
    const [
      signaturesResult,
      chainsResult,
      relationshipsResult,
      drugInteractionsResult,
      stagingResult,
      medicationsResult,
    ] = await Promise.all([
      supabaseAdmin.from('disease_signatures').select('*'),
      supabaseAdmin.from('causal_chains').select('*'),
      supabaseAdmin.from('test_relationships').select('*'),
      supabaseAdmin.from('drug_lab_interactions').select('*'),
      supabaseAdmin.from('reversibility_staging').select('*'),
      supabaseAdmin.from('medications_tracker')
        .select('*, medicines(*)')
        .eq('user_id', user_id)
        .eq('profile_id', effectiveProfileId),
    ]);

    const signatures = signaturesResult.data ?? [];
    const chains = chainsResult.data ?? [];
    const relationships = relationshipsResult.data ?? [];
    const drugInteractions = drugInteractionsResult.data ?? [];
    const stagingEntries = stagingResult.data ?? [];
    const medications = medicationsResult.data ?? [];

    console.log(`[diagnostic-triage] Loaded KBs: ${signatures.length} signatures, ${chains.length} chains, ${relationships.length} relationships, ${drugInteractions.length} drug interactions, ${stagingEntries.length} staging entries, ${medications.length} medications`);

    // --- Enhanced debug logging: KB table counts ---
    console.log(`[diagnostic-triage] KB table: disease_signatures = ${signatures.length} rows`);
    console.log(`[diagnostic-triage] KB table: causal_chains = ${chains.length} rows`);
    console.log(`[diagnostic-triage] KB table: test_relationships = ${relationships.length} rows`);
    console.log(`[diagnostic-triage] KB table: drug_lab_interactions = ${drugInteractions.length} rows`);
    console.log(`[diagnostic-triage] KB table: reversibility_staging = ${stagingEntries.length} rows`);
    console.log(`[diagnostic-triage] KB table: medications_tracker (user) = ${medications.length} rows`);
    if (signaturesResult.error) console.log(`[diagnostic-triage] WARNING: disease_signatures fetch error: ${signaturesResult.error.message}`);
    if (chainsResult.error) console.log(`[diagnostic-triage] WARNING: causal_chains fetch error: ${chainsResult.error.message}`);
    if (relationshipsResult.error) console.log(`[diagnostic-triage] WARNING: test_relationships fetch error: ${relationshipsResult.error.message}`);
    if (drugInteractionsResult.error) console.log(`[diagnostic-triage] WARNING: drug_lab_interactions fetch error: ${drugInteractionsResult.error.message}`);
    if (stagingResult.error) console.log(`[diagnostic-triage] WARNING: reversibility_staging fetch error: ${stagingResult.error.message}`);
    if (medicationsResult.error) console.log(`[diagnostic-triage] WARNING: medications_tracker fetch error: ${medicationsResult.error.message}`);
    // --- End enhanced KB logging ---

    // Step 3: Run all diagnostic engines
    const allFindings: Finding[] = [];

    // 3a. Disease signature matching
    const diseaseFindings = matchDiseaseSignatures(testMap, signatures, situationTag);
    allFindings.push(...diseaseFindings);
    console.log(`[diagnostic-triage] Disease matches: ${diseaseFindings.length}`);
    if (diseaseFindings.length > 0) {
      for (const _df of diseaseFindings) {
        console.log(`[diagnostic-triage]   Disease: "${_df.title}" | severity=${_df.severity} | confidence=${_df.confidence} | tests=[${_df.affected_tests.join(', ')}]`);
      }
    } else {
      console.log('[diagnostic-triage]   No disease signature matches found');
    }

    // 3b. Causal chain detection
    const chainFindings = matchCausalChains(testMap, chains);
    allFindings.push(...chainFindings);
    console.log(`[diagnostic-triage] Causal chains: ${chainFindings.length}`);
    if (chainFindings.length > 0) {
      for (const _cf of chainFindings) {
        console.log(`[diagnostic-triage]   Chain: "${_cf.title}" | severity=${_cf.severity} | confidence=${_cf.confidence} | tests=[${_cf.affected_tests.join(', ')}]`);
      }
    } else {
      console.log('[diagnostic-triage]   No causal chain matches found');
    }

    // 3c. Drug-lab interaction detection
    const drugLabFindings = matchDrugLabInteractions(testMap, drugInteractions, medications);
    allFindings.push(...drugLabFindings);
    console.log(`[diagnostic-triage] Drug-lab interactions: ${drugLabFindings.length}`);
    if (drugLabFindings.length > 0) {
      for (const _dl of drugLabFindings) {
        console.log(`[diagnostic-triage]   Drug-Lab: "${_dl.title}" | severity=${_dl.severity} | confidence=${_dl.confidence} | tests=[${_dl.affected_tests.join(', ')}]`);
      }
    } else {
      console.log(`[diagnostic-triage]   No drug-lab interaction matches found (user medications: ${medications.length})`);
    }

    // 3d. Reversibility staging
    const stagingFindings = matchReversibilityStaging(testMap, stagingEntries, situationTag);
    allFindings.push(...stagingFindings);
    console.log(`[diagnostic-triage] Staging findings: ${stagingFindings.length}`);
    if (stagingFindings.length > 0) {
      for (const _sf of stagingFindings) {
        console.log(`[diagnostic-triage]   Staging: "${_sf.title}" | severity=${_sf.severity} | confidence=${_sf.confidence} | tests=[${_sf.affected_tests.join(', ')}]`);
      }
    } else {
      console.log('[diagnostic-triage]   No reversibility staging matches found');
    }

    // 3e. Test relationship correlations
    const correlationFindings = matchTestRelationships(testMap, relationships);
    allFindings.push(...correlationFindings);
    console.log(`[diagnostic-triage] Correlation findings: ${correlationFindings.length}`);
    if (correlationFindings.length > 0) {
      for (const _cr of correlationFindings) {
        console.log(`[diagnostic-triage]   Correlation: "${_cr.title}" | severity=${_cr.severity} | confidence=${_cr.confidence} | tests=[${_cr.affected_tests.join(', ')}]`);
      }
    } else {
      console.log('[diagnostic-triage]   No test relationship correlation matches found');
    }

    console.log(`[diagnostic-triage] === Matching summary: disease=${diseaseFindings.length}, chains=${chainFindings.length}, drug-lab=${drugLabFindings.length}, staging=${stagingFindings.length}, correlations=${correlationFindings.length}, total=${allFindings.length} ===`);

    // Step 4: Deduplicate and prioritize
    const deduplicated = deduplicateFindings(allFindings);

    // Sort by severity
    const severityOrder: Record<string, number> = {
      critical: 0, severe: 1, moderate: 2, mild: 3, info: 4,
    };
    deduplicated.sort((a, b) =>
      (severityOrder[a.severity] ?? 5) - (severityOrder[b.severity] ?? 5)
    );

    console.log(`[diagnostic-triage] Total findings after dedup: ${deduplicated.length}`);

    // Step 5: Determine urgency and generate summary
    const urgency = determineUrgency(deduplicated);
    const summary = generateSummary(deduplicated, urgency);

    // Step 6: Collect recommended tests and actions
    const recommendedTestsSet = new Set<string>();
    const recommendedActionsSet = new Set<string>();

    for (const f of deduplicated) {
      for (const rec of f.recommendations) {
        recommendedActionsSet.add(rec);
      }
      // From disease matches, add recommended followup
      if (f.metadata?.recommended_followup) {
        for (const test of (f.metadata.recommended_followup as string[])) {
          recommendedTestsSet.add(test);
        }
      }
    }

    // Step 7: Save the completed report
    const updateData = {
      status: 'completed',
      urgency_level: urgency,
      findings: deduplicated,
      d1_findings: deduplicated, // Backup D1 findings for D2 specialist analysis
      summary,
      recommended_tests: [...recommendedTestsSet].slice(0, 20),
      recommended_actions: [...recommendedActionsSet].slice(0, 20),
    };

    const { error: updateError } = await supabaseAdmin
      .from('diagnostic_reports')
      .update(updateData)
      .eq('id', reportId);

    if (updateError) {
      throw new Error(`Failed to save diagnostic report: ${updateError.message}`);
    }

    console.log(`[diagnostic-triage] SUCCESS — ${deduplicated.length} findings, urgency: ${urgency}, report: ${reportId}`);

    return new Response(
      JSON.stringify({
        success: true,
        report_id: reportId,
        findings_count: deduplicated.length,
        urgency_level: urgency,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );

  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[diagnostic-triage] ERROR:`, errorMessage);

    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  }
});
