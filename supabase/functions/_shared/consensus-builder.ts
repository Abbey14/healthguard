// ============================
// Default Consensus Builder for Specialist Outputs
// ============================

import type {
  SpecialistOutput,
  ConsolidatedFinding,
  CMOOutput,
  CausalNetwork,
  CausalNetworkNode,
  CausalNetworkEdge,
  PotentialCause,
  CausalStrength,
} from "./specialist-types.ts";
import {
  majorityVote,
  averageNumeric,
  unionArrays,
  pickPrimaryText,
} from "./voting-engine.ts";

/**
 * Build consensus from multiple specialist responses (same specialist type, different models).
 * Uses majority vote for categorical fields, average for numeric, union for arrays,
 * and Claude Opus text for narratives.
 */
export function buildSpecialistConsensus(
  responses: SpecialistOutput[],
  modelIds: string[],
): SpecialistOutput {
  if (responses.length === 0) {
    throw new Error("No responses to build consensus from");
  }
  if (responses.length === 1) {
    return responses[0]; // Single response = no consensus needed
  }

  const base = responses[0]; // Use first response as structural template

  // Majority vote on relevance
  const relevant = majorityVote(responses.map((r) => r.relevant));

  if (!relevant) {
    return {
      specialist_type: base.specialist_type,
      specialist_name: base.specialist_name,
      relevant: false,
      confidence: averageNumeric(responses.map((r) => r.confidence)),
      consolidated_findings: [],
      cross_specialty_notes: [],
      triage_feedback: {
        issues_found: unionArrays(responses.map((r) => r.triage_feedback?.issues_found ?? [])),
        missing_data: unionArrays(responses.map((r) => r.triage_feedback?.missing_data ?? [])),
      },
    };
  }

  // Merge findings across responses (filter out undefined/null arrays)
  const mergedFindings = mergeFindings(
    responses.map((r) => r.consolidated_findings ?? []),
    modelIds,
  );

  return {
    specialist_type: base.specialist_type,
    specialist_name: base.specialist_name,
    relevant: true,
    confidence: averageNumeric(responses.map((r) => r.confidence)),
    consolidated_findings: mergedFindings,
    cross_specialty_notes: unionArrays(
      responses.map((r) => r.cross_specialty_notes ?? []),
    ),
    triage_feedback: {
      issues_found: unionArrays(responses.map((r) => r.triage_feedback?.issues_found ?? [])),
      missing_data: unionArrays(responses.map((r) => r.triage_feedback?.missing_data ?? [])),
    },
  };
}

/**
 * Merge findings from multiple model responses.
 * Matches findings by title similarity, then merges matched findings.
 */
function mergeFindings(
  findingsPerModel: ConsolidatedFinding[][],
  modelIds: string[],
): ConsolidatedFinding[] {
  // Group findings by normalized title
  const findingGroups = new Map<string, { finding: ConsolidatedFinding; modelIdx: number }[]>();

  for (let modelIdx = 0; modelIdx < findingsPerModel.length; modelIdx++) {
    const modelFindings = findingsPerModel[modelIdx];
    if (!Array.isArray(modelFindings)) continue; // Skip if not iterable
    for (const finding of modelFindings) {
      const normalizedTitle = normalizeFindingTitle(finding.title);

      // Find existing group with similar title
      let matched = false;
      for (const [key, group] of findingGroups.entries()) {
        if (titlesSimilar(normalizedTitle, key)) {
          group.push({ finding, modelIdx });
          matched = true;
          break;
        }
      }
      if (!matched) {
        findingGroups.set(normalizedTitle, [{ finding, modelIdx }]);
      }
    }
  }

  // Merge each group
  const merged: ConsolidatedFinding[] = [];
  for (const group of findingGroups.values()) {
    if (group.length >= 2) {
      // Finding confirmed by 2+ models — merge it
      merged.push(mergeFindingGroup(group, modelIds));
    } else if (findingsPerModel.length <= 2) {
      // If only 2 models responded, include single-model findings too
      merged.push(group[0].finding);
    }
    // If 3 models responded and only 1 found this, it's less certain
    // but still include it with a note
    else {
      const f = { ...group[0].finding };
      f.severity_reasoning = `[Single model finding] ${f.severity_reasoning}`;
      merged.push(f);
    }
  }

  // Sort by severity (significant > moderate > mild)
  const severityOrder = { significant: 0, moderate: 1, mild: 2 };
  merged.sort(
    (a, b) =>
      (severityOrder[a.severity] ?? 3) - (severityOrder[b.severity] ?? 3),
  );

  return merged;
}

/**
 * Merge a group of the same finding from multiple models.
 */
function mergeFindingGroup(
  group: { finding: ConsolidatedFinding; modelIdx: number }[],
  modelIds: string[],
): ConsolidatedFinding {
  const findings = group.map((g) => g.finding);
  const groupModelIds = group.map((g) => modelIds[g.modelIdx]);

  return {
    title: pickPrimaryText(
      findings.map((f) => f.title),
      groupModelIds,
    ),
    is_root_cause: majorityVote(findings.map((f) => f.is_root_cause)),
    is_drug_induced: majorityVote(findings.map((f) => f.is_drug_induced)),
    drug_responsible: findings.find((f) => f.drug_responsible)?.drug_responsible,
    severity: majorityVote(findings.map((f) => f.severity)),
    severity_reasoning: pickPrimaryText(
      findings.map((f) => f.severity_reasoning),
      groupModelIds,
    ),
    reversibility: majorityVote(findings.map((f) => f.reversibility)),
    urgency: majorityVote(findings.map((f) => f.urgency)),
    evidence: {
      abnormal_tests: unionArrays(findings.map((f) => f.evidence?.abnormal_tests ?? [])),
      supporting_normal_tests: unionArrays(
        findings.map((f) => f.evidence?.supporting_normal_tests ?? []),
      ),
    },
    clinical_reasoning: pickPrimaryText(
      findings.map((f) => f.clinical_reasoning),
      groupModelIds,
    ),
    differential_diagnoses: unionArrays(
      findings.map((f) => f.differential_diagnoses ?? []),
    ),
    recommendations: {
      confirmatory_tests: unionArrays(
        findings.map((f) => f.recommendations?.confirmatory_tests ?? []),
      ),
      lifestyle_changes: unionArrays(
        findings.map((f) => f.recommendations?.lifestyle_changes ?? []),
      ),
      medication_considerations: unionArrays(
        findings.map((f) => f.recommendations?.medication_considerations ?? []),
      ),
      monitoring_plan: unionArrays(
        findings.map((f) => f.recommendations?.monitoring_plan ?? []),
      ),
    },
    patient_explanation: {
      simple_summary: pickPrimaryText(
        findings.map((f) => f.patient_explanation?.simple_summary ?? ""),
        groupModelIds,
      ),
      what_this_means: pickPrimaryText(
        findings.map((f) => f.patient_explanation?.what_this_means ?? ""),
        groupModelIds,
      ),
      what_you_can_do: pickPrimaryText(
        findings.map((f) => f.patient_explanation?.what_you_can_do ?? ""),
        groupModelIds,
      ),
      encouraging_note: pickPrimaryText(
        findings.map((f) => f.patient_explanation?.encouraging_note ?? ""),
        groupModelIds,
      ),
    },
  };
}

// --- Title similarity helpers ---

function normalizeFindingTitle(title: string): string {
  return title
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function titlesSimilar(a: string, b: string): boolean {
  // Check if titles share >50% of words
  const wordsA = new Set(a.split(" ").filter((w) => w.length > 2));
  const wordsB = new Set(b.split(" ").filter((w) => w.length > 2));
  if (wordsA.size === 0 || wordsB.size === 0) return a === b;

  let overlap = 0;
  for (const word of wordsA) {
    if (wordsB.has(word)) overlap++;
  }
  const similarity = overlap / Math.min(wordsA.size, wordsB.size);
  return similarity >= 0.5;
}

// --- Deduplication Helpers ---

/**
 * Deduplicate objects by a specific field, using normalized lowercase comparison.
 * Keeps the first occurrence of each unique value.
 */
function deduplicateByField<T extends Record<string, unknown>>(
  items: T[],
  field: string,
): T[] {
  const seen = new Map<string, T>();
  for (const item of items) {
    const value = String(item[field] ?? "").toLowerCase().trim();
    if (value && !seen.has(value)) {
      seen.set(value, item);
    } else if (value) {
      // Check for similar values (>60% word overlap)
      let isDuplicate = false;
      for (const key of seen.keys()) {
        if (textsSimilar(value, key)) {
          isDuplicate = true;
          break;
        }
      }
      if (!isDuplicate) {
        seen.set(value, item);
      }
    }
  }
  return [...seen.values()];
}

/**
 * Deduplicate string arrays by similarity.
 */
function deduplicateStrings(items: string[]): string[] {
  const unique: string[] = [];
  for (const item of items) {
    const normalized = item.toLowerCase().trim();
    const isDuplicate = unique.some((u) =>
      textsSimilar(u.toLowerCase().trim(), normalized),
    );
    if (!isDuplicate) {
      unique.push(item);
    }
  }
  return unique;
}

/**
 * Check if two text strings are similar (>60% word overlap).
 */
function textsSimilar(a: string, b: string): boolean {
  const wordsA = new Set(a.split(/\s+/).filter((w) => w.length > 2));
  const wordsB = new Set(b.split(/\s+/).filter((w) => w.length > 2));
  if (wordsA.size === 0 || wordsB.size === 0) return a === b;

  let overlap = 0;
  for (const word of wordsA) {
    if (wordsB.has(word)) overlap++;
  }
  const similarity = overlap / Math.min(wordsA.size, wordsB.size);
  return similarity >= 0.6;
}

// --- CMO Consensus Builder ---

/**
 * Build consensus from multiple CMO responses.
 */
export function buildCMOConsensus(
  responses: CMOOutput[],
  modelIds: string[],
): CMOOutput {
  if (responses.length === 0) {
    throw new Error("No CMO responses to build consensus from");
  }
  if (responses.length === 1) {
    return responses[0];
  }

  return {
    overall_assessment: pickPrimaryText(
      responses.map((r) => r.overall_assessment),
      modelIds,
    ),
    health_score: Math.round(
      responses.reduce((sum, r) => sum + (r.health_score ?? 70), 0) / responses.length,
    ),
    health_score_label: majorityVote(
      responses.map((r) => r.health_score_label),
    ),
    urgency_level: majorityVote(responses.map((r) => r.urgency_level)),
    primary_concerns: deduplicateByField(
      unionArrays(responses.map((r) => r.primary_concerns ?? [])),
      "condition",
    ),
    unified_causal_chain: deduplicateByField(
      unionArrays(responses.map((r) => r.unified_causal_chain ?? [])),
      "from",
    ),
    causal_network: mergeCausalNetworks(responses, modelIds),
    action_plan: mergeActionPlans(responses.map((r) => r.action_plan ?? [])),
    medication_alerts: deduplicateByField(
      unionArrays(responses.map((r) => r.medication_alerts ?? [])),
      "medication",
    ),
    positive_findings: deduplicateStrings(
      unionArrays(responses.map((r) => r.positive_findings ?? [])),
    ),
    specialist_consensus: responses[0].specialist_consensus, // Use first response's consensus data
  };
}

/**
 * Merge action plans: union and re-prioritize.
 */
function mergeActionPlans(
  plans: CMOOutput["action_plan"][],
): CMOOutput["action_plan"] {
  const allActions = unionArrays(plans);
  // Re-number priorities
  return allActions.map((action, idx) => ({
    ...action,
    priority: idx + 1,
  }));
}

// --- Causal Network Consensus ---

/**
 * Merge causal networks from multiple CMO model responses.
 * Merges nodes by finding_name, edges by from+to, averages probabilities.
 */
function mergeCausalNetworks(
  responses: CMOOutput[],
  modelIds: string[],
): CausalNetwork | undefined {
  const networks = responses
    .map((r) => r.causal_network)
    .filter((n): n is CausalNetwork => !!n && !!n.nodes && n.nodes.length > 0);

  if (networks.length === 0) return undefined;
  if (networks.length === 1) return networks[0];

  // Merge nodes by finding_name
  const nodeMap = new Map<string, CausalNetworkNode[]>();
  for (const net of networks) {
    for (const node of net.nodes) {
      const key = node.finding_name.toLowerCase().trim();
      const existing = nodeMap.get(key) ?? [];
      existing.push(node);
      nodeMap.set(key, existing);
    }
  }

  const mergedNodes: CausalNetworkNode[] = [];
  for (const nodeGroup of nodeMap.values()) {
    mergedNodes.push(mergeNetworkNodes(nodeGroup));
  }

  // Merge edges by from+to key
  const edgeMap = new Map<string, CausalNetworkEdge[]>();
  for (const net of networks) {
    for (const edge of net.edges ?? []) {
      const key = `${edge.from.toLowerCase().trim()}→${edge.to.toLowerCase().trim()}`;
      const existing = edgeMap.get(key) ?? [];
      existing.push(edge);
      edgeMap.set(key, existing);
    }
  }

  const mergedEdges: CausalNetworkEdge[] = [];
  for (const edgeGroup of edgeMap.values()) {
    mergedEdges.push(mergeNetworkEdges(edgeGroup));
  }

  // root_causes: union with majority-backed priority
  const rootCauseCounts = new Map<string, { count: number; original: string }>();
  for (const net of networks) {
    for (const rc of net.root_causes ?? []) {
      const key = rc.toLowerCase().trim();
      const existing = rootCauseCounts.get(key);
      if (existing) {
        existing.count++;
      } else {
        rootCauseCounts.set(key, { count: 1, original: rc });
      }
    }
  }
  const threshold = Math.ceil(networks.length / 2);
  const rootCauses = [...rootCauseCounts.values()]
    .filter((v) => v.count >= threshold)
    .map((v) => v.original);

  // independent_findings: union
  const independentSet = new Set<string>();
  for (const net of networks) {
    for (const f of net.independent_findings ?? []) {
      independentSet.add(f);
    }
  }

  // ruled_out_summary: union with dedup
  const allRuledOut = unionArrays(networks.map((n) => n.ruled_out_summary ?? []));
  const uniqueRuledOut = deduplicateByField(allRuledOut, "suspected_cause");

  // overall_narrative: pick from Claude Opus
  const overall_narrative = pickPrimaryText(
    networks.map((n) => n.overall_narrative ?? ""),
    modelIds.slice(0, networks.length),
  );

  return {
    nodes: mergedNodes,
    edges: mergedEdges,
    root_causes: rootCauses,
    independent_findings: [...independentSet],
    ruled_out_summary: uniqueRuledOut,
    overall_narrative,
  };
}

/**
 * Merge multiple versions of the same node from different models.
 */
function mergeNetworkNodes(nodes: CausalNetworkNode[]): CausalNetworkNode {
  if (nodes.length === 1) return nodes[0];

  // Merge potential causes by cause_name
  const causeMap = new Map<string, PotentialCause[]>();
  for (const node of nodes) {
    for (const cause of node.potential_causes ?? []) {
      const key = cause.cause_name.toLowerCase().trim();
      const existing = causeMap.get(key) ?? [];
      existing.push(cause);
      causeMap.set(key, existing);
    }
  }

  const mergedCauses: PotentialCause[] = [];
  for (const causeGroup of causeMap.values()) {
    mergedCauses.push(mergePotentialCauses(causeGroup));
  }

  // Sort causes by probability descending
  mergedCauses.sort((a, b) => b.probability - a.probability);

  return {
    finding_name: nodes[0].finding_name,
    is_root_cause: majorityVote(nodes.map((n) => n.is_root_cause)),
    layer: majorityVote(nodes.map((n) => n.layer)),
    severity: majorityVote(nodes.map((n) => n.severity)),
    potential_causes: mergedCauses,
  };
}

/**
 * Merge multiple versions of the same potential cause from different models.
 */
function mergePotentialCauses(causes: PotentialCause[]): PotentialCause {
  if (causes.length === 1) return causes[0];

  const avgProb =
    causes.reduce((sum, c) => sum + c.probability, 0) / causes.length;

  // Average probability, majority vote on categorical fields
  const strengthOrder: Record<CausalStrength, number> = {
    strong: 3,
    moderate: 2,
    weak: 1,
    unlikely: 0,
  };
  const avgStrengthNum =
    causes.reduce((sum, c) => sum + (strengthOrder[c.strength] ?? 1), 0) /
    causes.length;
  const strength: CausalStrength =
    avgStrengthNum >= 2.5
      ? "strong"
      : avgStrengthNum >= 1.5
        ? "moderate"
        : avgStrengthNum >= 0.5
          ? "weak"
          : "unlikely";

  return {
    cause_name: causes[0].cause_name,
    category: majorityVote(causes.map((c) => c.category)),
    strength,
    probability: Math.round(avgProb * 100) / 100,
    explanation: causes[0].explanation, // Use first model's explanation (usually Claude Opus)
    evidence_for: [...new Set(causes.flatMap((c) => c.evidence_for ?? []))],
    evidence_against: [...new Set(causes.flatMap((c) => c.evidence_against ?? []))],
    is_modifiable: majorityVote(causes.map((c) => c.is_modifiable)),
    action_if_cause: causes[0].action_if_cause,
    ruled_out_reason: causes.find((c) => c.ruled_out_reason)?.ruled_out_reason,
  };
}

/**
 * Merge multiple versions of the same edge from different models.
 */
function mergeNetworkEdges(edges: CausalNetworkEdge[]): CausalNetworkEdge {
  if (edges.length === 1) return edges[0];

  const avgProb =
    edges.reduce((sum, e) => sum + e.probability, 0) / edges.length;

  const strengthOrder: Record<CausalStrength, number> = {
    strong: 3,
    moderate: 2,
    weak: 1,
    unlikely: 0,
  };
  const avgStrengthNum =
    edges.reduce((sum, e) => sum + (strengthOrder[e.strength] ?? 1), 0) /
    edges.length;
  const strength: CausalStrength =
    avgStrengthNum >= 2.5
      ? "strong"
      : avgStrengthNum >= 1.5
        ? "moderate"
        : avgStrengthNum >= 0.5
          ? "weak"
          : "unlikely";

  return {
    from: edges[0].from,
    to: edges[0].to,
    mechanism: edges[0].mechanism,
    strength,
    probability: Math.round(avgProb * 100) / 100,
  };
}
