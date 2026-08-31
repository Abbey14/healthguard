// ============================
// Diagnostic Intelligence Engine — Models
// ============================

// --- Knowledge Base: Test Relationships ---

export type RelationshipType =
  | 'confirms' | 'rules_out' | 'differential'
  | 'prognostic' | 'monitoring' | 'precursor';

export interface TestRelationship {
  id: string;
  test_a: string;
  test_b: string;
  relationship_type: RelationshipType;
  condition_context: string;
  clinical_significance: string;
  example_pattern: string;
  bidirectional: boolean;
  created_at?: string;
}

// --- Knowledge Base: Disease Signatures ---

export type DiseaseCategory =
  | 'endocrine' | 'hepatic' | 'renal' | 'cardiac'
  | 'hematologic' | 'metabolic' | 'autoimmune'
  | 'infectious' | 'nutritional' | 'oncologic'
  | 'reproductive' | 'respiratory' | 'neurological';

export interface DiseaseTestCriterion {
  test: string;
  direction: 'high' | 'low' | 'any_abnormal';
  weight: number; // 0.0 – 1.0
  note?: string;
}

export interface DiseaseSignature {
  id: string;
  disease_name: string;
  icd10_code: string | null;
  category: DiseaseCategory;
  required_tests: DiseaseTestCriterion[];
  supporting_tests: DiseaseTestCriterion[];
  exclusion_criteria: string[];
  prevalence_india: 'very_common' | 'common' | 'uncommon' | 'rare';
  min_confidence_to_flag: number;
  key_differentials: string[];
  recommended_followup: string[];
  lifestyle_relevance: string[];
  created_at?: string;
}

// --- Knowledge Base: Causal Chains ---

export type ChainCategory = 'metabolic' | 'cascade' | 'compensation' | 'progression';

export interface CausalChainStep {
  test: string;
  expected_direction: 'high' | 'low' | 'normal';
  explanation: string;
}

export interface CausalChain {
  id: string;
  chain_name: string;
  category: ChainCategory;
  trigger_test: string;
  trigger_direction: 'high' | 'low';
  steps: CausalChainStep[];
  clinical_explanation: string;
  recommended_action: string;
  created_at?: string;
}

// --- Knowledge Base: Drug-Lab Interactions ---

export type EffectDirection = 'increase' | 'decrease' | 'variable' | 'false_positive' | 'false_negative';

export interface DrugLabInteraction {
  id: string;
  drug_salt: string;
  affected_test: string;
  effect_direction: EffectDirection;
  magnitude: 'minimal' | 'moderate' | 'significant';
  mechanism: string;
  clinical_note: string;
  common_brands: string[];
  created_at?: string;
}

// --- Knowledge Base: Reversibility & Staging ---

export type Severity = 'mild' | 'moderate' | 'severe' | 'critical';
export type Reversibility = 'fully_reversible' | 'partially_reversible' | 'irreversible' | 'unknown';

export interface ReversibilityStage {
  stage: number;
  name: string;
  criteria: Record<string, string>;
  reversibility: Reversibility;
  time_to_reverse: string;
  interventions: string[];
}

export interface ReversibilityEntry {
  id: string;
  condition: string;
  stages: ReversibilityStage[];
  key_monitoring_tests: string[];
  reversal_evidence: string;
  created_at?: string;
}

// --- Diagnostic Report (Triage Output) ---

export type DiagnosticStatus = 'processing' | 'completed' | 'failed';
export type UrgencyLevel = 'routine' | 'soon' | 'urgent' | 'emergency';
export type FindingSeverity = 'info' | 'mild' | 'moderate' | 'severe' | 'critical';
export type FindingCategory = 'disease_match' | 'causal_chain' | 'drug_lab' | 'duplicate_salt' | 'pattern_correlation' | 'staging';

export interface DiagnosticFinding {
  category: FindingCategory;
  title: string;
  severity: FindingSeverity;
  details: string;
  affected_tests: string[];
  recommendations: string[];
  confidence: number; // 0.0 – 1.0
  metadata?: Record<string, any>;
}

export interface DiagnosticReport {
  id: string;
  user_id: string;
  medical_record_id: string;
  status: DiagnosticStatus;
  urgency_level: UrgencyLevel;
  findings: DiagnosticFinding[];
  summary: string;
  recommended_tests: string[];
  recommended_actions: string[];
  error_message?: string | null;
  created_at?: string;
  updated_at?: string;
  // Joined data from medical_records FK
  medical_records?: {
    original_file_name: string;
    report_date: string | null;
    lab_name: string | null;
    report_type: string | null;
  };
}

// --- Display Helpers ---

export const URGENCY_COLORS: Record<UrgencyLevel, string> = {
  routine: 'bg-green-50 text-green-700 border-green-200',
  soon: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  urgent: 'bg-orange-50 text-orange-700 border-orange-200',
  emergency: 'bg-red-50 text-red-700 border-red-200',
};

export const URGENCY_LABELS: Record<UrgencyLevel, string> = {
  routine: 'Routine',
  soon: 'Follow Up Soon',
  urgent: 'Urgent',
  emergency: 'Emergency',
};

export const FINDING_SEVERITY_COLORS: Record<FindingSeverity, string> = {
  info: 'bg-blue-50 text-blue-700 border-blue-200',
  mild: 'bg-green-50 text-green-700 border-green-200',
  moderate: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  severe: 'bg-orange-50 text-orange-700 border-orange-200',
  critical: 'bg-red-50 text-red-700 border-red-200',
};

export const FINDING_SEVERITY_LABELS: Record<FindingSeverity, string> = {
  info: 'Informational',
  mild: 'Mild',
  moderate: 'Moderate',
  severe: 'Severe',
  critical: 'Critical',
};

export const FINDING_CATEGORY_LABELS: Record<FindingCategory, string> = {
  disease_match: 'Condition Match',
  causal_chain: 'Causal Pattern',
  drug_lab: 'Drug-Lab Effect',
  duplicate_salt: 'Duplicate Ingredient',
  pattern_correlation: 'Pattern Correlation',
  staging: 'Severity Staging',
};

export const FINDING_CATEGORY_ICONS: Record<FindingCategory, string> = {
  disease_match: '🔬',
  causal_chain: '🔗',
  drug_lab: '💊',
  duplicate_salt: '⚠️',
  pattern_correlation: '📊',
  staging: '📈',
};

export const DISEASE_CATEGORY_LABELS: Record<DiseaseCategory, string> = {
  endocrine: 'Endocrine',
  hepatic: 'Liver & Hepatic',
  renal: 'Kidney & Renal',
  cardiac: 'Cardiovascular',
  hematologic: 'Blood & Hematologic',
  metabolic: 'Metabolic',
  autoimmune: 'Autoimmune',
  infectious: 'Infectious',
  nutritional: 'Nutritional',
  oncologic: 'Oncologic',
  reproductive: 'Reproductive',
  respiratory: 'Respiratory',
  neurological: 'Neurological',
};

// ============================
// D2 — Specialist Agent Types
// ============================

export type SpecialistType =
  | 'endocrinologist' | 'cardiologist' | 'nephrologist' | 'hepatologist'
  | 'hematologist' | 'nutritionist' | 'immunologist' | 'pharmacologist'
  | 'metabolic_specialist' | 'cmo';

export type D2Status = 'pending' | 'processing' | 'completed' | 'failed' | 'partial';

export type D2FindingSeverity = 'mild' | 'moderate' | 'significant';

export type D2Reversibility = 'fully_reversible' | 'mostly_reversible' | 'partially_reversible';

export type D2Urgency = 'routine_monitoring' | 'discuss_at_next_visit' | 'schedule_soon';

// --- Specialist Finding ---

export interface D2AbnormalTest {
  test_name: string;
  value: string;
  reference_range: string;
  direction: 'high' | 'low';
}

export interface D2SupportingNormalTest {
  test_name: string;
  value: string;
  why_relevant: string;
}

export interface D2ConsolidatedFinding {
  title: string;
  is_root_cause: boolean;
  is_drug_induced: boolean;
  drug_responsible?: string;
  severity: D2FindingSeverity;
  severity_reasoning: string;
  reversibility: D2Reversibility;
  urgency: D2Urgency;
  evidence: {
    abnormal_tests: D2AbnormalTest[];
    supporting_normal_tests: D2SupportingNormalTest[];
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

export interface SpecialistFinding {
  specialist_type: SpecialistType;
  specialist_name: string;
  relevant: boolean;
  confidence: number;
  consolidated_findings: D2ConsolidatedFinding[];
  cross_specialty_notes: { to_specialist: string; note: string }[];
  triage_feedback: { issues_found: string[]; missing_data: string[] };
}

// --- CMO Summary ---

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
  | 'connected_finding'
  | 'lifestyle_factor'
  | 'genetic_predisposition'
  | 'medication_effect'
  | 'environmental'
  | 'ruled_out';

export type CausalStrength = 'strong' | 'moderate' | 'weak' | 'unlikely';

export interface PotentialCause {
  cause_name: string;
  category: CauseCategory;
  strength: CausalStrength;
  probability: number;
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
  layer: 'upstream' | 'root' | 'downstream';
  severity: D2FindingSeverity;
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
  type: 'test' | 'lifestyle' | 'medication' | 'referral' | 'monitoring';
  timeframe: string;
  reason: string;
}

export interface MedicationAlert {
  medication: string;
  alert: string;
  severity: 'info' | 'warning' | 'critical';
}

export interface CMOSummary {
  overall_assessment: string;
  health_score?: number;
  health_score_label: string;
  urgency_level: UrgencyLevel;
  primary_concerns: PrimaryConcern[];
  unified_causal_chain: CausalChainLink[];
  causal_network?: CausalNetwork;
  action_plan?: ActionPlanItem[]; // Deprecated — moved to Treatment module
  medication_alerts: MedicationAlert[];
  positive_findings: string[];
  specialist_consensus: {
    total_specialists: number;
    agreeing_specialists: number;
    key_disagreements: string[];
  };
}

// --- D2 Progress Tracking ---

export interface D2SpecialistProgress {
  specialist_type: SpecialistType;
  specialist_name: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  started_at?: string;
  completed_at?: string;
  error?: string;
}

export interface D2Progress {
  total_specialists: number;
  completed_specialists: number;
  current_phase: 'loading' | 'specialists' | 'pharmacologist' | 'cmo' | 'saving' | 'done';
  specialists: D2SpecialistProgress[];
  started_at: string;
}

// --- Extended Diagnostic Report with D2 Fields ---

export interface DiagnosticReportD2 extends DiagnosticReport {
  d2_status: D2Status | null;
  d2_specialist_findings: SpecialistFinding[] | null;
  d2_cmo_summary: CMOSummary | null;
  d2_pharmacologist_review: SpecialistFinding | null;
  d1_findings: DiagnosticFinding[] | null;
  d2_started_at: string | null;
  d2_completed_at: string | null;
  d2_total_cost: number | null;
  d2_models_used: string[] | null;
  d2_error_message: string | null;
  d2_progress: D2Progress | null;
}

// --- Diagnostic Feedback ---

export interface DiagnosticFeedback {
  id?: string;
  user_id?: string;
  diagnostic_report_id: string;
  rating?: number;
  helpful?: boolean;
  feedback_text?: string;
  feedback_category?: 'accurate' | 'inaccurate' | 'helpful' | 'confusing' | 'missing_info' | 'other';
}

// --- Voting Audit Log (for AI Consensus Panel) ---

export interface VotingAuditEntry {
  id: string;
  diagnostic_report_id: string;
  specialist_type: SpecialistType;
  model_id: string;
  raw_response: string | null;
  parsed_response: Record<string, unknown> | null;
  success: boolean;
  error_message: string | null;
  latency_ms: number | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  cost_estimate: number | null;
  created_at: string;
}

export type ConsensusLevel = 'full' | 'majority' | 'split' | 'single';

export interface SpecialistConsensusCard {
  specialist_type: SpecialistType;
  specialist_name: string;
  models: {
    model_id: string;
    model_label: string;
    success: boolean;
    latency_ms: number | null;
    cost_estimate: number | null;
    findings_count: number;
    key_finding: string | null;
    severity: string | null;
    confidence: number | null;
  }[];
  consensus_level: ConsensusLevel;
  total_findings: number;
}

export const MODEL_LABELS: Record<string, string> = {
  'anthropic/claude-opus-5': 'Claude Opus 5',
  'anthropic/claude-sonnet-5': 'Claude Sonnet 5',
  'openai/gpt-5.6-sol': 'GPT-5.6 Sol',
  // --- legacy (kept so historical reports still render a name) ---
  'anthropic/claude-opus-4.6': 'Claude Opus 4.6',
  'anthropic/claude-sonnet-4.6': 'Claude Sonnet 4.6',
  'anthropic/claude-sonnet-4.5': 'Claude Sonnet 4.5',
  'anthropic/claude-haiku-4.5': 'Claude Haiku 4.5',
  'anthropic/claude-opus-4.5': 'Claude Opus 4.5',
  'anthropic/claude-opus-4': 'Claude Opus',
  'anthropic/claude-sonnet-4': 'Claude Sonnet 4',
  'openai/gpt-5.2': 'GPT-5.2',
  'openai/o3': 'OpenAI o3',
  'openai/o4-mini': 'OpenAI o4-mini',
  'google/gemini-3.1-pro-preview': 'Gemini 3.1 Pro',
  'google/gemini-3.7-flash': 'Gemini 3.7 Flash',
  'google/gemini-3-flash-preview': 'Gemini 3 Flash',
  'google/gemini-2.5-flash': 'Gemini 2.5 Flash',
  'z-ai/glm-5': 'GLM-5',
  'z-ai/glm-4.5v': 'GLM-4.5V',
};

export const MODEL_SHORT_LABELS: Record<string, string> = {
  'anthropic/claude-opus-5': 'C',
  'anthropic/claude-sonnet-5': 'C',
  'openai/gpt-5.6-sol': 'G',
  // --- legacy ---
  'anthropic/claude-opus-4.6': 'C',
  'anthropic/claude-sonnet-4.6': 'C',
  'anthropic/claude-sonnet-4.5': 'C',
  'anthropic/claude-haiku-4.5': 'C',
  'anthropic/claude-opus-4.5': 'C',
  'anthropic/claude-opus-4': 'C',
  'anthropic/claude-sonnet-4': 'C',
  'openai/gpt-5.2': 'G',
  'openai/o3': 'G',
  'openai/o4-mini': 'G',
  'google/gemini-3.1-pro-preview': 'O',
  'google/gemini-3.7-flash': 'O',
  'google/gemini-3-flash-preview': 'O',
  'google/gemini-2.5-flash': 'O',
  'z-ai/glm-5': 'Z',
  'z-ai/glm-4.5v': 'Z',
};

export const CONSENSUS_COLORS: Record<ConsensusLevel, string> = {
  full: 'bg-green-100 text-green-800 border-green-300',
  majority: 'bg-yellow-100 text-yellow-800 border-yellow-300',
  split: 'bg-red-100 text-red-800 border-red-300',
  single: 'bg-gray-100 text-gray-700 border-gray-300',
};

export const CONSENSUS_LABELS: Record<ConsensusLevel, string> = {
  full: 'Full Consensus',
  majority: 'Majority Consensus',
  split: 'Split Opinion',
  single: 'Single Model',
};

// --- D2 Display Constants ---

export const SPECIALIST_DISPLAY_NAMES: Record<SpecialistType, string> = {
  endocrinologist: 'Endocrinologist',
  cardiologist: 'Cardiologist',
  nephrologist: 'Nephrologist',
  hepatologist: 'Hepatologist',
  hematologist: 'Hematologist',
  nutritionist: 'Nutritional Medicine',
  immunologist: 'Immunologist',
  pharmacologist: 'Clinical Pharmacologist',
  metabolic_specialist: 'Metabolic Specialist',
  cmo: 'Chief Medical Officer',
};

export const SPECIALIST_DOCTOR_NAMES: Record<SpecialistType, string> = {
  endocrinologist: 'Dr. Mehta',
  cardiologist: 'Dr. Sharma',
  nephrologist: 'Dr. Reddy',
  hepatologist: 'Dr. Patel',
  hematologist: 'Dr. Iyer',
  nutritionist: 'Dr. Krishnan',
  immunologist: 'Dr. Venkat',
  pharmacologist: 'Dr. Kapoor',
  metabolic_specialist: 'Dr. Gupta',
  cmo: 'Dr. Agarwal',
};

export const SPECIALIST_COLORS: Record<SpecialistType, string> = {
  endocrinologist: 'bg-purple-50 text-purple-700 border-purple-200',
  cardiologist: 'bg-red-50 text-red-700 border-red-200',
  nephrologist: 'bg-blue-50 text-blue-700 border-blue-200',
  hepatologist: 'bg-amber-50 text-amber-700 border-amber-200',
  hematologist: 'bg-rose-50 text-rose-700 border-rose-200',
  nutritionist: 'bg-green-50 text-green-700 border-green-200',
  immunologist: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  pharmacologist: 'bg-teal-50 text-teal-700 border-teal-200',
  metabolic_specialist: 'bg-orange-50 text-orange-700 border-orange-200',
  cmo: 'bg-sky-50 text-sky-700 border-sky-200',
};

export const SPECIALIST_ICONS: Record<SpecialistType, string> = {
  endocrinologist: '🧬',
  cardiologist: '❤️',
  nephrologist: '🫘',
  hepatologist: '🫁',
  hematologist: '🩸',
  nutritionist: '🥗',
  immunologist: '🛡️',
  pharmacologist: '💊',
  metabolic_specialist: '⚡',
  cmo: '👨‍⚕️',
};

export const ACTION_TYPE_ICONS: Record<string, string> = {
  test: '🔬',
  lifestyle: '🏃',
  medication: '💊',
  referral: '🏥',
  monitoring: '📊',
};

export const D2_SEVERITY_COLORS: Record<D2FindingSeverity, string> = {
  mild: 'bg-green-50 text-green-700 border-green-200',
  moderate: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  significant: 'bg-orange-50 text-orange-700 border-orange-200',
};

export const D2_SEVERITY_LABELS: Record<D2FindingSeverity, string> = {
  mild: 'Mild',
  moderate: 'Moderate',
  significant: 'Significant',
};

export const D2_REVERSIBILITY_LABELS: Record<D2Reversibility, string> = {
  fully_reversible: 'Fully Reversible',
  mostly_reversible: 'Mostly Reversible',
  partially_reversible: 'Partially Reversible',
};

export const D2_URGENCY_LABELS: Record<D2Urgency, string> = {
  routine_monitoring: 'Routine Monitoring',
  discuss_at_next_visit: 'Discuss at Next Visit',
  schedule_soon: 'Schedule Soon',
};

export const HEALTH_SCORE_COLORS: Record<string, string> = {
  'Excellent Health': 'bg-green-100 text-green-800',
  'Generally Healthy': 'bg-green-50 text-green-700',
  'Generally Healthy with Areas to Monitor': 'bg-yellow-50 text-yellow-700',
  'Areas Need Attention': 'bg-orange-50 text-orange-700',
  'Needs Medical Attention': 'bg-red-50 text-red-700',
};

// --- Causal Network Display Constants ---

export const CAUSE_CATEGORY_LABELS: Record<CauseCategory, string> = {
  connected_finding: 'Related Finding',
  lifestyle_factor: 'Lifestyle',
  genetic_predisposition: 'Genetic',
  medication_effect: 'Medication',
  environmental: 'Environmental',
  ruled_out: 'Ruled Out',
};

export const CAUSE_CATEGORY_COLORS: Record<CauseCategory, string> = {
  connected_finding: 'bg-blue-50 text-blue-700 border-blue-200',
  lifestyle_factor: 'bg-green-50 text-green-700 border-green-200',
  genetic_predisposition: 'bg-purple-50 text-purple-700 border-purple-200',
  medication_effect: 'bg-amber-50 text-amber-700 border-amber-200',
  environmental: 'bg-gray-50 text-gray-700 border-gray-200',
  ruled_out: 'bg-red-50 text-red-600 border-red-200',
};

export const CAUSE_CATEGORY_ICONS: Record<CauseCategory, string> = {
  connected_finding: '🔗',
  lifestyle_factor: '🏃',
  genetic_predisposition: '🧬',
  medication_effect: '💊',
  environmental: '🌍',
  ruled_out: '❌',
};

export const STRENGTH_OPACITY: Record<CausalStrength, number> = {
  strong: 1.0,
  moderate: 0.75,
  weak: 0.45,
  unlikely: 0.2,
};

export const LAYER_LABELS: Record<string, string> = {
  upstream: 'Contributing Factors',
  root: 'Root Causes',
  downstream: 'Downstream Effects',
};

export const LAYER_COLORS: Record<string, string> = {
  upstream: 'border-green-300 bg-green-50',
  root: 'border-purple-300 bg-purple-50',
  downstream: 'border-orange-300 bg-orange-50',
};
