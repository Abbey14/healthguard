// ============================
// Specialist Agent Type Definitions
// ============================

// --- Specialist Types ---

export type SpecialistType =
  | "endocrinologist"
  | "cardiologist"
  | "nephrologist"
  | "hepatologist"
  | "hematologist"
  | "nutritionist"
  | "immunologist"
  | "pharmacologist"
  | "metabolic_specialist"
  | "cmo";

export type FindingSeverity = "mild" | "moderate" | "significant";

export type FindingReversibility =
  | "fully_reversible"
  | "mostly_reversible"
  | "partially_reversible";

export type FindingUrgency =
  | "routine_monitoring"
  | "discuss_at_next_visit"
  | "schedule_soon";

// --- Specialist Output Schema ---

export interface AbnormalTest {
  test_name: string;
  value: string;
  reference_range: string;
  direction: "high" | "low";
}

export interface SupportingNormalTest {
  test_name: string;
  value: string;
  why_relevant: string;
}

export interface ConsolidatedFinding {
  title: string;
  is_root_cause: boolean;
  is_drug_induced: boolean;
  drug_responsible?: string;
  severity: FindingSeverity;
  severity_reasoning: string;
  reversibility: FindingReversibility;
  urgency: FindingUrgency;
  evidence: {
    abnormal_tests: AbnormalTest[];
    supporting_normal_tests: SupportingNormalTest[];
  };
  clinical_reasoning: string;
  differential_diagnoses: string[];
  recommendations: {
    confirmatory_tests: string[];
    lifestyle_changes: string[];
    medication_considerations: string[];
    monitoring_plan: string[];
  };
  patient_explanation: {
    simple_summary: string;
    what_this_means: string;
    what_you_can_do: string;
    encouraging_note: string;
  };
}

export interface CrossSpecialtyNote {
  to_specialist: string;
  note: string;
}

export interface TriageFeedback {
  issues_found: string[];
  missing_data: string[];
}

export interface SpecialistOutput {
  specialist_type: SpecialistType;
  specialist_name: string;
  relevant: boolean;
  confidence: number;
  consolidated_findings: ConsolidatedFinding[];
  cross_specialty_notes: CrossSpecialtyNote[];
  triage_feedback: TriageFeedback;
}

// --- CMO Output Schema ---

export type UrgencyLevel = "routine" | "soon" | "urgent" | "emergency";

export interface PrimaryConcern {
  condition: string;
  specialists_agreed: string[];
  confidence: number;
  root_cause_explanation: string;
  consequence_if_untreated: string;
}

export interface CausalChainLink {
  from: string;
  to: string;
  explanation: string;
}

// --- Causal Network Types (Multi-Cause Graph) ---

export type CauseCategory =
  | "connected_finding"
  | "lifestyle_factor"
  | "genetic_predisposition"
  | "medication_effect"
  | "environmental"
  | "ruled_out";

export type CausalStrength = "strong" | "moderate" | "weak" | "unlikely";

export interface PotentialCause {
  cause_name: string;
  category: CauseCategory;
  strength: CausalStrength;
  probability: number; // 0-1
  explanation: string;
  evidence_for: string[];
  evidence_against: string[];
  is_modifiable: boolean;
  action_if_cause: string;
  ruled_out_reason?: string;
}

export interface CausalNetworkNode {
  finding_name: string;
  is_root_cause: boolean;
  layer: "upstream" | "root" | "downstream";
  severity: FindingSeverity;
  potential_causes: PotentialCause[];
}

export interface CausalNetworkEdge {
  from: string;
  to: string;
  mechanism: string;
  strength: CausalStrength;
  probability: number;
}

export interface RuledOutItem {
  finding: string;
  suspected_cause: string;
  why_ruled_out: string;
  what_was_checked: string;
}

export interface CausalNetwork {
  nodes: CausalNetworkNode[];
  edges: CausalNetworkEdge[];
  root_causes: string[];
  independent_findings: string[];
  ruled_out_summary: RuledOutItem[];
  overall_narrative: string;
}

export interface ActionPlanItem {
  priority: number;
  action: string;
  type: "test" | "lifestyle" | "medication" | "referral" | "monitoring";
  timeframe: string;
  reason: string;
}

export interface MedicationAlert {
  medication: string;
  alert: string;
  severity: "info" | "warning" | "critical";
}

export interface SpecialistConsensus {
  total_specialists: number;
  agreeing_specialists: number;
  key_disagreements: string[];
}

export interface CMOOutput {
  overall_assessment: string;
  health_score: number; // 0-100 numeric health score
  health_score_label: string;
  urgency_level: UrgencyLevel;
  primary_concerns: PrimaryConcern[];
  unified_causal_chain: CausalChainLink[];
  causal_network?: CausalNetwork;
  action_plan?: ActionPlanItem[]; // Deprecated — moved to Treatment module
  medication_alerts: MedicationAlert[];
  positive_findings: string[];
  specialist_consensus: SpecialistConsensus;
}

// --- Specialist Definition (for selection/routing) ---

export interface SpecialistDefinition {
  type: SpecialistType;
  name: string;
  role: string;
  domainFocus: string;
  relevantTests: string[];
  relevantCategories: string[];
  alwaysRun: boolean;
}

// --- D2 Progress Tracking ---

export interface D2SpecialistProgress {
  specialist_type: SpecialistType;
  specialist_name: string;
  status: "pending" | "running" | "completed" | "failed";
  started_at?: string;
  completed_at?: string;
  error?: string;
}

export interface D2Progress {
  total_specialists: number;
  completed_specialists: number;
  current_phase: "loading" | "specialists" | "pharmacologist" | "cmo" | "saving" | "done";
  specialists: D2SpecialistProgress[];
  started_at: string;
}
