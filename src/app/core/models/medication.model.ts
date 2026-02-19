// ============================
// Legacy Medication (profile wizard — kept for backward compat)
// ============================
export interface Medication {
  id?: string;
  user_id: string;
  medicine_name: string;
  dosage?: string;
  frequency?: string;
  started_date?: string;
  prescribed_by_doctor?: boolean;
  purpose?: string;
  created_at?: string;
}

// ============================
// Medications Tracker (comprehensive)
// ============================

export type MedicationType = 'medication' | 'supplement' | 'vitamin' | 'herbal' | 'otc';

export type MedicationCategory =
  | 'pain_relief' | 'antibiotic' | 'antidiabetic' | 'antihypertensive'
  | 'thyroid' | 'cholesterol' | 'vitamin' | 'mineral' | 'probiotic'
  | 'antacid' | 'antiallergic' | 'antidepressant' | 'anxiolytic'
  | 'cardiac' | 'respiratory' | 'gastrointestinal' | 'dermatological'
  | 'hormonal' | 'immunosuppressant' | 'anticoagulant'
  | 'liver_support' | 'joint_support' | 'heart_health' | 'immunity'
  | 'digestive' | 'protein' | 'herbal'
  | 'other';

export type MedicationStatus = 'current' | 'paused' | 'completed' | 'discontinued';

export type MedicationRoute = 'oral' | 'topical' | 'injection' | 'inhaler' | 'drops' | 'sublingual' | 'rectal' | 'other';

export type DiscontinuationReason =
  | 'side_effects' | 'condition_resolved' | 'switched_to_alternative'
  | 'doctor_advised' | 'cost' | 'pregnancy' | 'other';

export type MedicationSource = 'manual' | 'conversation_extracted' | 'prescription_upload' | 'profile_migrated' | 'photo_scan';

export interface MedicationRecord {
  id?: string;
  user_id: string;
  medication_name: string;
  generic_name?: string | null;
  medication_type: MedicationType;
  category: MedicationCategory;
  dosage?: string | null;
  frequency?: string | null;
  route: MedicationRoute;
  timing_instructions?: string | null;
  status: MedicationStatus;
  start_date?: string | null;
  end_date?: string | null;
  prescribed_by_doctor: boolean;
  prescribing_doctor_name?: string | null;
  reason_purpose?: string | null;
  related_condition?: string | null;
  discontinuation_reason?: DiscontinuationReason | null;
  side_effects: string[];
  effectiveness_rating?: number | null;
  notes?: string | null;
  source: MedicationSource;
  source_conversation_id?: string | null;
  // Medicine database reference
  medicine_id?: string | null;
  medicine?: import('./medicine.model').Medicine | null;
  created_at?: string;
  updated_at?: string;
}

export interface MedicationInteraction {
  id?: string;
  medication_a: string;
  medication_b: string;
  severity: 'mild' | 'moderate' | 'severe' | 'contraindicated';
  interaction_description: string;
  recommendation: string;
}

export interface InteractionCheckResult {
  medication1: string;
  medication2: string;
  interaction: MedicationInteraction;
}

// ============================
// Display helpers
// ============================

export const MEDICATION_TYPE_LABELS: Record<MedicationType, string> = {
  medication: 'Medication',
  supplement: 'Supplement',
  vitamin: 'Vitamin',
  herbal: 'Herbal',
  otc: 'Over The Counter',
};

export const MEDICATION_CATEGORY_LABELS: Record<MedicationCategory, string> = {
  pain_relief: 'Pain Relief',
  antibiotic: 'Antibiotic',
  antidiabetic: 'Antidiabetic',
  antihypertensive: 'Antihypertensive',
  thyroid: 'Thyroid',
  cholesterol: 'Cholesterol',
  vitamin: 'Vitamin',
  mineral: 'Mineral',
  probiotic: 'Probiotic',
  antacid: 'Antacid',
  antiallergic: 'Antiallergic',
  antidepressant: 'Antidepressant',
  anxiolytic: 'Anxiolytic',
  cardiac: 'Cardiac',
  respiratory: 'Respiratory',
  gastrointestinal: 'GI / Digestive',
  dermatological: 'Dermatological',
  hormonal: 'Hormonal',
  immunosuppressant: 'Immunosuppressant',
  anticoagulant: 'Anticoagulant',
  liver_support: 'Liver Support',
  joint_support: 'Joint Support',
  heart_health: 'Heart Health',
  immunity: 'Immunity',
  digestive: 'Digestive',
  protein: 'Protein',
  herbal: 'Herbal',
  other: 'Other',
};

export const MEDICATION_STATUS_LABELS: Record<MedicationStatus, string> = {
  current: 'Current',
  paused: 'Paused',
  completed: 'Completed',
  discontinued: 'Discontinued',
};

export const FREQUENCY_OPTIONS = [
  'Once daily',
  'Twice daily',
  'Thrice daily',
  'Four times daily',
  'Every 6 hours',
  'Every 8 hours',
  'Every 12 hours',
  'Weekly',
  'Twice weekly',
  'Monthly',
  'As needed',
  'Custom',
] as const;

export const TIMING_OPTIONS = [
  'Before meals',
  'After meals',
  'With food',
  'Empty stomach',
  'At bedtime',
  'Morning',
  'Evening',
  'No specific timing',
] as const;

export const ROUTE_OPTIONS: { value: MedicationRoute; label: string }[] = [
  { value: 'oral', label: 'Oral (Tablet/Capsule/Liquid)' },
  { value: 'topical', label: 'Topical (Cream/Ointment)' },
  { value: 'injection', label: 'Injection' },
  { value: 'inhaler', label: 'Inhaler' },
  { value: 'drops', label: 'Drops (Eye/Ear/Nose)' },
  { value: 'sublingual', label: 'Sublingual (Under Tongue)' },
  { value: 'rectal', label: 'Rectal' },
  { value: 'other', label: 'Other' },
];

export const DISCONTINUATION_REASONS: { value: DiscontinuationReason; label: string }[] = [
  { value: 'side_effects', label: 'Side Effects' },
  { value: 'condition_resolved', label: 'Condition Resolved' },
  { value: 'switched_to_alternative', label: 'Switched to Alternative' },
  { value: 'doctor_advised', label: 'Doctor Advised' },
  { value: 'cost', label: 'Cost / Availability' },
  { value: 'pregnancy', label: 'Pregnancy / Planning' },
  { value: 'other', label: 'Other' },
];

export const INTERACTION_SEVERITY_COLORS: Record<string, string> = {
  mild: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  moderate: 'bg-amber-50 text-amber-700 border-amber-200',
  severe: 'bg-red-50 text-red-700 border-red-200',
  contraindicated: 'bg-red-100 text-red-800 border-red-300',
};

export const INTERACTION_SEVERITY_LABELS: Record<string, string> = {
  mild: 'Mild',
  moderate: 'Moderate',
  severe: 'Severe',
  contraindicated: 'Contraindicated',
};
