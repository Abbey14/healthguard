// ============================
// Medical Records — DB + Client Models
// ============================

// --- DB model: medical_records ---

export interface MedicalRecord {
  id?: string;
  user_id: string;
  original_file_name: string;
  storage_path: string;
  report_date?: string | null;
  lab_name?: string | null;
  situation_tag?: SituationTag | null;
  situation_detail?: string | null;
  user_notes?: string | null;
  processing_status: ProcessingStatus;
  report_type?: string | null;
  raw_extraction?: any | null;
  error_message?: string | null;
  created_at?: string;
  updated_at?: string;
}

// --- DB model: medical_record_results ---

export interface MedicalRecordResult {
  id?: string;
  medical_record_id: string;
  user_id: string;
  test_name_original: string;
  test_name_standardized?: string | null;
  value?: number | null;
  value_text?: string | null;
  unit?: string | null;
  reference_range_low?: number | null;
  reference_range_high?: number | null;
  reference_range_text?: string | null;
  status_flag?: StatusFlag | null;
  situation_tag?: string | null;
  situation_detail?: string | null;
  is_situation_related?: boolean | null;
  report_date?: string | null;
  user_verified: boolean;
  test_catalog_id?: string | null;
  ai_validated?: boolean;
  ai_validation_notes?: string | null;
  created_at?: string;
}

// --- DB model: test_catalog ---

export interface TestCatalogEntry {
  id: string;
  standardized_name: string;
  aliases: string[];
  category: string;
  related_tests: string[];
  interpretation_context: {
    high?: string[];
    low?: string[];
  };
  unit?: string | null;
  reference_range: {
    default?: { low: number; high: number };
    male?: { low: number; high: number };
    female?: { low: number; high: number };
  };
  zero_is_ideal?: boolean;
  optimal_range?: {
    good?: { low: number; high: number };
    excellent?: { low: number; high: number };
    good_male?: { low: number; high: number };
    good_female?: { low: number; high: number };
    excellent_male?: { low: number; high: number };
    excellent_female?: { low: number; high: number };
  };
  qualitative_mappings?: Record<string, StatusFlag>;
  conditional_targets: ConditionalTarget[];
  conditions_affected_by: string[];
  created_at?: string;
}

// --- Personalized Conditional Targets ---

export type TriggerType = 'condition' | 'family_history' | 'lifestyle' | 'womens_health';

export interface ConditionalTarget {
  condition_trigger: string;
  trigger_type: TriggerType;
  trigger_match_field: string;
  trigger_match_value: string;
  target_low: number;
  target_high: number;
  reasoning: string;
  evidence_summary: string;
  severity: 'info' | 'important' | 'critical';
}

export interface MatchedConditionalTarget {
  target: ConditionalTarget;
  matchedFrom: string; // e.g., "Your condition: Diabetes" or "Family history: Heart Disease"
}

// --- Enums ---

export type SituationTag =
  | 'routine_checkup'
  | 'specific_illness'
  | 'pre_surgery'
  | 'post_surgery'
  | 'pregnancy_related'
  | 'follow_up'
  | 'emergency_hospitalization'
  | 'other';

export type ProcessingStatus = 'pending' | 'processing' | 'completed' | 'failed';

export type StatusFlag =
  | 'excellent'
  | 'good'
  | 'normal'
  | 'low'
  | 'high'
  | 'critical_low'
  | 'critical_high'
  | 'borderline_low'
  | 'borderline_high'
  | 'unknown';

// --- Edge Function types ---

export interface ProcessRecordRequest {
  record_id: string;
  storage_path: string;
  original_file_name: string;
  situation_tag?: string;
  situation_detail?: string;
  user_id: string;
  profile_id: string;
}

export interface ProcessRecordResponse {
  success: boolean;
  results_count?: number;
  record_id: string;
  report_type?: string;
  error?: string;
  unmatched_tests?: string[];
}

// --- Client-side types ---

export interface RecordUploadContext {
  file: File;
  previewUrl?: string;
  situation_tag?: SituationTag;
  situation_detail?: string;
  user_notes?: string;
}

// --- Grouped results for category display ---

export interface ResultGroup {
  category: string;
  label: string;
  results: MedicalRecordResult[];
}

// --- Constants for UI ---

export interface SituationTagOption {
  value: SituationTag;
  label: string;
  color: string;
}

export const SITUATION_TAG_OPTIONS: SituationTagOption[] = [
  { value: 'routine_checkup', label: 'Routine Checkup', color: 'bg-blue-100 text-blue-700' },
  { value: 'specific_illness', label: 'Specific Illness', color: 'bg-orange-100 text-orange-700' },
  { value: 'pre_surgery', label: 'Pre-Surgery', color: 'bg-purple-100 text-purple-700' },
  { value: 'post_surgery', label: 'Post-Surgery', color: 'bg-purple-100 text-purple-700' },
  { value: 'pregnancy_related', label: 'Pregnancy Related', color: 'bg-pink-100 text-pink-700' },
  { value: 'follow_up', label: 'Follow-up', color: 'bg-teal-100 text-teal-700' },
  { value: 'emergency_hospitalization', label: 'Emergency / Hospitalization', color: 'bg-red-100 text-red-700' },
  { value: 'other', label: 'Other', color: 'bg-gray-100 text-gray-600' },
];

export function getSituationTagOption(tag: string): SituationTagOption | undefined {
  return SITUATION_TAG_OPTIONS.find(o => o.value === tag);
}

// --- Category display order & labels ---

export const CATEGORY_ORDER: string[] = [
  'Complete Blood Count',
  'Liver Function',
  'Kidney Function',
  'Lipid Profile',
  'Blood Sugar',
  'Thyroid',
  'Vitamins',
  'Cardiac Markers',
  'Hormones',
  'Inflammatory Markers',
  'Infectious Disease',
  'Urine Analysis',
  'Other',
];

export const CATEGORY_LABELS: Record<string, string> = {
  'Complete Blood Count': 'Complete Blood Count (CBC)',
  'Liver Function': 'Liver Function Tests (LFT)',
  'Kidney Function': 'Kidney Function Tests (KFT)',
  'Lipid Profile': 'Lipid Profile',
  'Blood Sugar': 'Blood Sugar / Diabetes Panel',
  'Thyroid': 'Thyroid Profile',
  'Vitamins': 'Vitamins & Iron Studies',
  'Cardiac Markers': 'Cardiac Markers',
  'Hormones': 'Hormone Panel',
  'Inflammatory Markers': 'Inflammatory Markers',
  'Infectious Disease': 'Infectious Disease Panel',
  'Urine Analysis': 'Urine Analysis',
  'Other': 'Other Tests',
};
