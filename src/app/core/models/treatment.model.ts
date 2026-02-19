// ============================
// Treatment Module — Models
// ============================

// --- Treatment Plan Status ---

export type TreatmentPlanStatus = 'pending' | 'tier_assessment' | 'specialist' | 'pharmacologist' | 'synthesis' | 'completed' | 'failed' | 'superseded';

// --- Treatment Tier ---

export type TreatmentTier = 1 | 2 | 3 | 4;

export const TIER_LABELS: Record<number, string> = {
  1: 'Lifestyle',
  2: 'Supplementation',
  3: 'Medication',
  4: 'Urgent Medical',
};

export const TIER_COLORS: Record<number, string> = {
  1: 'bg-green-50 text-green-700 border-green-200',
  2: 'bg-blue-50 text-blue-700 border-blue-200',
  3: 'bg-orange-50 text-orange-700 border-orange-200',
  4: 'bg-red-50 text-red-700 border-red-200',
};

export const TIER_ICONS: Record<number, string> = {
  1: '🏃',
  2: '💊',
  3: '🏥',
  4: '🚨',
};

export const TIER_DESCRIPTIONS: Record<number, string> = {
  1: 'Manageable with lifestyle changes alone',
  2: 'Supplements + lifestyle recommended',
  3: 'Medication may be needed — consult your doctor',
  4: 'Needs urgent medical attention',
};

// --- Tier Assessment ---

export interface TierAssessment {
  finding: string;
  test_name: string;
  current_value: string | number;
  unit: string;
  normal_range: string;
  tier: TreatmentTier;
  rationale: string;
  confidence: number;
  escalation_threshold: string;
  deescalation_threshold: string;
}

// --- Specialist Recommendation ---

export interface LifestyleAction {
  action: string;
  why: string;
  impact: 'high' | 'medium' | 'low';
  frequency: string;
  indian_alternatives?: string;
  alternatives?: LifestyleAction[];
}

export interface SupplementRecommendation {
  name: string;
  generic: string;
  dosage: string;
  timing: string;
  duration: string;
  expected_improvement?: string;
  evidence?: string;
  indian_brands?: string[];
  approx_monthly_cost?: string;
  monthly_cost?: string;
}

export interface MedicationRecommendation {
  name: string;
  generic: string;
  dosage: string;
  timing: string;
  note?: string;
}

export interface RetestInfo {
  tests: string[];
  after_months: number;
  what_to_check: string;
}

export interface EscalationInfo {
  if_no_improvement: string;
  if_worsened: string;
}

export interface EscalationIfAllDeclined {
  suggestion: string;
  supplement: SupplementRecommendation;
}

export interface SpecialistRecommendation {
  finding: string;
  tier: TreatmentTier;
  lifestyle: LifestyleAction[];
  supplements: SupplementRecommendation[];
  medications: MedicationRecommendation[];
  retest: RetestInfo;
  escalation: EscalationInfo;
  escalation_if_all_declined?: EscalationIfAllDeclined;
  _error?: string;
}

// --- Pharmacologist Review ---

export interface DrugInteraction {
  item1: string;
  item2: string;
  type: 'drug-drug' | 'drug-supplement' | 'supplement-supplement';
  severity: 'high' | 'moderate' | 'low' | 'none';
  effect: string;
  recommendation: string;
}

export interface TimingSlot {
  item: string;
  dosage: string;
  note: string;
}

export interface TimingSchedule {
  morning_empty: TimingSlot[];
  morning_with_food: TimingSlot[];
  after_lunch: TimingSlot[];
  evening: TimingSlot[];
  weekly: TimingSlot[];
}

export interface DuplicateDetail {
  ingredient: string;
  sources: string[];
  total_daily: string;
  upper_limit: string;
  action: string;
}

export interface PharmacologistModification {
  original: string;
  modified: string;
  reason: string;
}

export interface PharmacologistReview {
  status: 'approved' | 'approved_with_modifications' | 'rejected';
  interactions: DrugInteraction[];
  timing_schedule: TimingSchedule;
  duplicate_check: {
    duplicates_found: boolean;
    details: DuplicateDetail[];
  };
  modifications: PharmacologistModification[];
  overall_safety: 'safe' | 'caution' | 'concern';
  note?: string;
  _error?: string;
}

// --- Final Plan ---

export interface FinalFindingTreated {
  priority: number;
  finding: string;
  tier: TreatmentTier;
  tier_label: string;
  current_value: string;
  target_value: string;
  lifestyle: LifestyleAction[];
  supplements: SupplementRecommendation[];
  medications: MedicationRecommendation[];
  retest: RetestInfo;
  safety_notes: string[];
  expected_timeline: string;
}

export interface DailyScheduleSlot {
  items: { name: string; dosage: string; note: string }[];
  time: string;
}

export interface WeeklyScheduleSlot {
  items: { name: string; dosage: string; day: string; note: string }[];
  time: string;
}

export interface UnifiedDailySchedule {
  morning_empty: DailyScheduleSlot;
  morning_with_food: DailyScheduleSlot;
  after_lunch: DailyScheduleSlot;
  evening: DailyScheduleSlot;
  weekly: WeeklyScheduleSlot;
}

export interface RetestScheduleItem {
  test: string;
  when: string;
  why: string;
}

export interface DoctorVisit {
  specialist: string;
  reason: string;
  urgency: string;
  what_to_discuss: string;
}

export interface HealthScoreProjection {
  current: number;
  projected_3_months: number;
  projected_6_months: number;
  confidence: string;
}

export interface FinalPlan {
  overall_summary: string;
  health_score_projection: HealthScoreProjection;
  findings_treated: FinalFindingTreated[];
  unified_daily_schedule: UnifiedDailySchedule;
  retest_schedule: RetestScheduleItem[];
  doctor_visits_needed: DoctorVisit[];
  total_monthly_supplement_cost: string;
  key_message: string;
}

// --- Treatment Plan (Full DB Record) ---

export interface TreatmentPlan {
  id: string;
  user_id: string;
  report_id: string;
  status: TreatmentPlanStatus;
  tier_assessments: TierAssessment[];
  tier_distribution: Record<string, number>;
  specialist_recommendations: SpecialistRecommendation[];
  pharmacologist_review: PharmacologistReview | null;
  final_plan: FinalPlan | null;
  total_findings_treated: number;
  total_cost: number;
  generation_time_seconds: number;
  progress: any[];
  review_status: ReviewStatus;
  finalized_plan: FinalPlan | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
}

// --- Pipeline Step Config ---

export interface PipelineStep {
  key: string;
  label: string;
  description: string;
  icon: string;
  status: 'pending' | 'running' | 'completed' | 'failed';
  error?: string;
}

export const PIPELINE_STEPS: PipelineStep[] = [
  { key: 'tier_assessment', label: 'Tier Assessment', description: 'Classifying severity of each finding', icon: '📊', status: 'pending' },
  { key: 'specialist', label: 'Specialist Recommendations', description: 'Generating treatment for each finding', icon: '👨‍⚕️', status: 'pending' },
  { key: 'pharmacologist', label: 'Pharmacologist Review', description: 'Checking safety & interactions', icon: '🔬', status: 'pending' },
  { key: 'synthesis', label: 'Final Synthesis', description: 'Creating your unified treatment plan', icon: '📋', status: 'pending' },
];

// --- Safety Badge Colors ---

export const SAFETY_COLORS: Record<string, string> = {
  safe: 'bg-green-50 text-green-700 border-green-200',
  caution: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  concern: 'bg-red-50 text-red-700 border-red-200',
};

export const SAFETY_LABELS: Record<string, string> = {
  safe: 'Safe',
  caution: 'Use Caution',
  concern: 'Safety Concern',
};

export const INTERACTION_SEVERITY_COLORS: Record<string, string> = {
  high: 'bg-red-50 text-red-700 border-red-200',
  moderate: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  low: 'bg-green-50 text-green-700 border-green-200',
  none: 'bg-gray-50 text-gray-500 border-gray-200',
};

export const IMPACT_COLORS: Record<string, string> = {
  high: 'text-green-700',
  medium: 'text-yellow-700',
  low: 'text-gray-500',
};

// ============================
// Treatment Negotiation / Review
// ============================

export type ReviewItemStatus = 'pending' | 'accepted' | 'declined' | 'alternative_selected' | 'escalated';
export type ReviewStatus = 'pending' | 'in_progress' | 'completed';
export type ReviewItemType = 'lifestyle' | 'supplement' | 'medication';

export type DeclineReason = 'not_practical' | 'too_expensive' | 'medical_limitation' | 'already_tried' | 'dietary_cultural' | 'other';

export const DECLINE_REASON_LABELS: Record<DeclineReason, string> = {
  not_practical: 'Not practical for my schedule',
  too_expensive: 'Too expensive',
  medical_limitation: 'Medical/physical limitation',
  already_tried: 'Already tried, didn\'t work',
  dietary_cultural: 'Dietary/cultural restriction',
  other: 'Other reason',
};

export const DECLINE_REASONS: { value: DeclineReason; label: string }[] = [
  { value: 'not_practical', label: 'Not practical for my schedule' },
  { value: 'too_expensive', label: 'Too expensive' },
  { value: 'medical_limitation', label: 'Medical/physical limitation' },
  { value: 'already_tried', label: 'Already tried, didn\'t work' },
  { value: 'dietary_cultural', label: 'Dietary/cultural restriction' },
  { value: 'other', label: 'Other reason' },
];

export interface TreatmentItemStatus {
  id: string;
  treatment_plan_id: string;
  item_type: ReviewItemType;
  item_key: string;
  finding_name: string;
  original_recommendation: any;
  status: ReviewItemStatus;
  selected_alternative: any | null;
  decline_reason: string | null;
  escalated_to_tier: number | null;
  escalation_item: any | null;
  escalation_status: 'pending' | 'accepted' | 'declined' | null;
  user_id: string;
  created_at: string;
  updated_at: string;
}

export interface ReviewProgress {
  total: number;
  accepted: number;
  declined: number;
  alternativeSelected: number;
  escalated: number;
  pending: number;
}

export const ITEM_TYPE_COLORS: Record<ReviewItemType, string> = {
  lifestyle: 'bg-green-100 text-green-700',
  supplement: 'bg-blue-100 text-blue-700',
  medication: 'bg-orange-100 text-orange-700',
};

export const ITEM_TYPE_ICONS: Record<ReviewItemType, string> = {
  lifestyle: '🏃',
  supplement: '💊',
  medication: '🏥',
};

export const ITEM_TYPE_LABELS: Record<ReviewItemType, string> = {
  lifestyle: 'Lifestyle',
  supplement: 'Supplement',
  medication: 'Medication',
};

export const REVIEW_STATUS_COLORS: Record<ReviewItemStatus, string> = {
  pending: 'bg-gray-100 text-gray-500',
  accepted: 'bg-green-100 text-green-700',
  declined: 'bg-red-100 text-red-700',
  alternative_selected: 'bg-purple-100 text-purple-700',
  escalated: 'bg-amber-100 text-amber-700',
};
