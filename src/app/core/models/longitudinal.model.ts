// ============================
// Longitudinal Analysis — Models
// ============================

// --- Biomarker History (DB row) ---

export type BiomarkerStatus =
  | 'low'
  | 'normal'
  | 'borderline_low'
  | 'borderline_high'
  | 'high'
  | 'critical_low'
  | 'critical_high'
  | 'good'
  | 'excellent'
  | 'unknown';

export interface BiomarkerHistoryRow {
  id: string;
  user_id: string;
  report_id: string;
  report_date: string;
  report_name: string | null;
  lab_name: string | null;
  biomarker_name: string;
  biomarker_code: string | null;
  category: string | null;
  value: number;
  unit: string | null;
  ref_min: number | null;
  ref_max: number | null;
  status: BiomarkerStatus;
  created_at: string;
}

// --- Biomarker Data Point (for charting) ---

export interface BiomarkerDataPoint {
  date: string;         // report_date
  value: number;
  unit: string | null;
  status: BiomarkerStatus;
  ref_min: number | null;
  ref_max: number | null;
  report_id: string;
  report_name: string | null;
  lab_name: string | null;
}

// --- Biomarker Timeline (grouped per biomarker) ---

export type TrendDirection = 'improving' | 'worsening' | 'stable' | 'insufficient_data';

export interface BiomarkerTimeline {
  biomarker_name: string;
  biomarker_code: string | null;
  category: string;
  unit: string | null;
  data_points: BiomarkerDataPoint[];

  // Computed from data points
  latest_value: number;
  latest_date: string;
  latest_status: BiomarkerStatus;
  previous_value: number | null;
  previous_date: string | null;
  change_absolute: number | null;   // latest - previous
  change_percent: number | null;    // ((latest - previous) / previous) * 100
  trend: TrendDirection;

  // Reference range from latest report
  ref_min: number | null;
  ref_max: number | null;
}

// --- Treatment Targets (DB row) ---

export type TargetDirection = 'lower' | 'higher' | 'maintain' | 'normalize';
export type TargetStatus = 'active' | 'achieved' | 'stalled' | 'worsened' | 'expired';

export interface TreatmentTarget {
  id: string;
  user_id: string;
  treatment_plan_id: string;
  created_at: string;

  biomarker_name: string;
  biomarker_code: string | null;

  baseline_value: number;
  baseline_date: string;
  baseline_unit: string | null;

  target_value: number | null;
  target_direction: TargetDirection | null;
  target_timeframe_months: number;
  target_deadline: string | null;

  latest_value: number | null;
  latest_date: string | null;
  progress_pct: number | null;
  is_achieved: boolean;
  achieved_date: string | null;

  status: TargetStatus;
}

// --- Longitudinal Analysis (cached AI analysis, DB row) ---

export interface LongitudinalAnalysisRow {
  id: string;
  user_id: string;
  report_ids: string[];
  report_count: number;
  date_range_start: string | null;
  date_range_end: string | null;
  ai_analysis: LongitudinalAIAnalysis;
  ai_model: string | null;
  ai_cost_usd: number | null;
  generation_time_seconds: number | null;
  created_at: string;
  expires_at: string;
}

// --- AI Analysis Shape ---

export interface TrendInsight {
  biomarker_name: string;
  direction: TrendDirection;
  summary: string;
  significance: 'high' | 'medium' | 'low';
  recommendation: string;
}

export interface RiskAlert {
  title: string;
  description: string;
  severity: 'critical' | 'warning' | 'info';
  related_biomarkers: string[];
  action: string;
}

export interface ProgressNote {
  biomarker_name: string;
  from_value: number;
  to_value: number;
  unit: string;
  assessment: string;
}

export interface LongitudinalAIAnalysis {
  overall_summary: string;
  trends: TrendInsight[];
  risk_alerts: RiskAlert[];
  progress_notes: ProgressNote[];
  recommendations: string[];
  next_steps: string[];
}

// --- Longitudinal Summary (assembled on client) ---

export interface LongitudinalSummary {
  timelines: BiomarkerTimeline[];
  targets: TreatmentTarget[];
  cached_analysis: LongitudinalAIAnalysis | null;
  report_count: number;
  date_range_start: string | null;
  date_range_end: string | null;

  // Computed aggregates
  improving_count: number;
  worsening_count: number;
  stable_count: number;
  abnormal_count: number;      // current values outside normal range
  target_achieved_count: number;
  target_active_count: number;
}

// --- Constants ---

/**
 * Biomarkers where a HIGHER value is better (e.g., HDL, eGFR, Vitamin D).
 * Used to determine if an increase = "improving" or "worsening".
 */
export const HIGHER_IS_BETTER: string[] = [
  'HDL Cholesterol',
  'eGFR',
  'Vitamin D',
  'Vitamin B12',
  'Folate',
  'Iron',
  'Ferritin',
  'Hemoglobin',
  'RBC Count',
  'Platelet Count',
  'PCV (Hematocrit)',
  'Albumin',
  'Calcium',
  'Magnesium',
  'Transferrin Saturation',
  'Free T3',
  'Free T4',
  'Total Protein',
  'A/G Ratio',
];

/**
 * Biomarkers where a LOWER value is better (e.g., LDL, glucose, CRP).
 */
export const LOWER_IS_BETTER: string[] = [
  'LDL Cholesterol',
  'Total Cholesterol',
  'Non-HDL Cholesterol',
  'Triglycerides',
  'VLDL',
  'TC/HDL Ratio',
  'LDL/HDL Ratio',
  'Fasting Glucose',
  'HbA1c',
  'Fasting Insulin',
  'HOMA-IR',
  'PP Glucose',
  'Random Glucose',
  'Average Blood Glucose',
  'SGOT (AST)',
  'SGPT (ALT)',
  'Alkaline Phosphatase',
  'GGT',
  'Total Bilirubin',
  'Direct Bilirubin',
  'Creatinine',
  'Blood Urea',
  'BUN',
  'Uric Acid',
  'CRP',
  'hs-CRP',
  'ESR',
  'TSH',
  'Cortisol',
  'Prolactin',
  'PSA',
];

// --- Category labels for biomarker categories ---

export const BIOMARKER_CATEGORY_LABELS: Record<string, string> = {
  lipid: 'Lipid Profile',
  diabetes: 'Blood Sugar / Diabetes',
  thyroid: 'Thyroid Function',
  liver: 'Liver Function',
  kidney: 'Kidney Function',
  vitamin: 'Vitamins & Minerals',
  blood_count: 'Complete Blood Count',
  inflammation: 'Inflammatory Markers',
  hormone: 'Hormones',
};

export const BIOMARKER_CATEGORY_ICONS: Record<string, string> = {
  lipid: '🫀',
  diabetes: '🩸',
  thyroid: '🦋',
  liver: '🟤',
  kidney: '🫘',
  vitamin: '💊',
  blood_count: '🔬',
  inflammation: '🔥',
  hormone: '⚡',
};

export const BIOMARKER_CATEGORY_ORDER: string[] = [
  'lipid',
  'diabetes',
  'thyroid',
  'liver',
  'kidney',
  'vitamin',
  'blood_count',
  'inflammation',
  'hormone',
];

// --- Trend direction helpers ---

export const TREND_LABELS: Record<TrendDirection, string> = {
  improving: 'Improving',
  worsening: 'Worsening',
  stable: 'Stable',
  insufficient_data: 'Insufficient Data',
};

export const TREND_COLORS: Record<TrendDirection, string> = {
  improving: 'text-green-700 bg-green-50 border-green-200',
  worsening: 'text-red-700 bg-red-50 border-red-200',
  stable: 'text-blue-700 bg-blue-50 border-blue-200',
  insufficient_data: 'text-gray-500 bg-gray-50 border-gray-200',
};

export const TREND_ICONS: Record<TrendDirection, string> = {
  improving: '📈',
  worsening: '📉',
  stable: '➡️',
  insufficient_data: '❓',
};

// --- Target status helpers ---

export const TARGET_STATUS_LABELS: Record<TargetStatus, string> = {
  active: 'Active',
  achieved: 'Achieved',
  stalled: 'Stalled',
  worsened: 'Worsened',
  expired: 'Expired',
};

export const TARGET_STATUS_COLORS: Record<TargetStatus, string> = {
  active: 'text-blue-700 bg-blue-50 border-blue-200',
  achieved: 'text-green-700 bg-green-50 border-green-200',
  stalled: 'text-yellow-700 bg-yellow-50 border-yellow-200',
  worsened: 'text-red-700 bg-red-50 border-red-200',
  expired: 'text-gray-500 bg-gray-50 border-gray-200',
};
