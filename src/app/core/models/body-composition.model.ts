// ============================
// Body Composition Module — Types, Interfaces, Constants
// ============================

// --- Source types ---
export type BodyCompSource = 'manual' | 'photo_scan' | 'fitdays' | 'inbody' | 'tanita' | 'omron';
export type MetricStatus = 'low' | 'normal' | 'high' | 'very_high';
export type BodyType = 'Thin' | 'Standard' | 'Slightly fat' | 'Obese' | 'Fit' | 'Athletes';

// --- Segmental data (rich structure with rating) ---
export interface SegmentalEntry {
  mass: number | null;
  pct_of_standard: number | null;
  rating: string | null; // 'Normal' | 'High' | 'Low' | 'Very High' | etc.
}

export interface SegmentalData {
  left_arm: SegmentalEntry;
  right_arm: SegmentalEntry;
  left_leg: SegmentalEntry;
  right_leg: SegmentalEntry;
  trunk: SegmentalEntry;
}

// --- Composite data objects ---
export interface WeightControl {
  target_weight: number;
  weight_change: number;   // negative = lose, positive = gain
  fat_change: number;      // negative = lose fat
  muscle_change: number;   // positive = gain muscle
}

export interface BodyBalance {
  upper: string;           // 'Balanced' | 'Imbalanced'
  lower: string;
  upper_lower: string;
}

export interface HistoricalReading {
  date: string;
  weight: number;
  body_fat?: number;
  muscle_mass?: number;
}

// --- Main body composition record ---
export interface BodyComposition {
  id?: string;
  user_id: string;
  measured_at: string;
  source: BodyCompSource;
  device_model?: string | null;

  // Core metrics
  weight_kg?: number | null;
  height_cm?: number | null;
  bmi?: number | null;
  body_fat_percent?: number | null;
  visceral_fat_level?: number | null;
  muscle_mass_kg?: number | null;
  fat_free_body_weight?: number | null;
  basal_metabolic_rate?: number | null;
  body_age?: number | null;
  score?: number | null;
  body_type?: string | null;
  smi?: number | null;
  waist_hip_ratio?: number | null;

  // Fitdays-specific
  body_water_percent?: number | null;
  bone_mass_kg?: number | null;
  metabolic_age?: number | null;
  protein_percent?: number | null;
  subcutaneous_fat_percent?: number | null;

  // Segmental analysis
  segmental_lean?: SegmentalData | null;
  segmental_fat?: SegmentalData | null;

  // Composite data
  weight_control?: WeightControl | null;
  body_balance?: BodyBalance | null;
  impedance_data?: any | null;
  historical_readings?: HistoricalReading[] | null;

  // Meta
  notes?: string | null;
  photo_url?: string | null;
  raw_scan_data?: any;
  created_at?: string;
  updated_at?: string;
}

// --- Reference ranges ---
export interface BodyCompReference {
  id: number;
  metric: string;
  gender: string;
  age_min: number;
  age_max: number;
  low: number | null;
  normal_low: number;
  normal_high: number;
  high: number | null;
  unit: string;
  population: string;
  source_reference: string | null;
}

// --- Metric with status (for dashboard display) ---
export interface MetricWithStatus {
  value: number | null;
  unit: string;
  status: MetricStatus;
  reference?: { low: number | null; normal_low: number; normal_high: number; high: number | null };
  label: string;
  key: string;
}

// --- Diagnostic flags for health summary ---
export interface DiagnosticFlags {
  is_skinny_fat: boolean;       // Normal BMI but high body fat
  is_sarcopenic: boolean;       // Low SMI or muscle mass for age/gender
  has_central_obesity: boolean;  // High visceral fat or waist-hip ratio
  metabolic_age_gap: number;    // metabolic_age - actual_age (positive = aging faster)
  is_losing_muscle: boolean;    // Muscle mass declining across recent entries
}

// --- Health summary for diagnosis pipeline integration ---
export interface BodyCompSummary {
  latest_entry: BodyComposition | null;
  metrics: MetricWithStatus[];
  risk_factors: string[];
  improvements: string[];
  measured_at: string | null;
  flags: DiagnosticFlags;
}

// ============================
// Display Constants
// ============================

export const SOURCE_LABELS: Record<BodyCompSource, string> = {
  manual: 'Manual Entry',
  photo_scan: 'Photo Scan',
  fitdays: 'Fitdays',
  inbody: 'InBody',
  tanita: 'Tanita',
  omron: 'Omron',
};

export const METRIC_STATUS_COLORS: Record<MetricStatus, string> = {
  low: 'bg-blue-50 text-blue-700 border-blue-200',
  normal: 'bg-green-50 text-green-700 border-green-200',
  high: 'bg-amber-50 text-amber-700 border-amber-200',
  very_high: 'bg-red-50 text-red-700 border-red-200',
};

export const METRIC_STATUS_LABELS: Record<MetricStatus, string> = {
  low: 'Low',
  normal: 'Normal',
  high: 'High',
  very_high: 'Very High',
};

export const BODY_COMP_METRICS: {
  key: string;
  label: string;
  unit: string;
  description: string;
  fitdaysOnly?: boolean;
}[] = [
  { key: 'weight_kg', label: 'Weight', unit: 'kg', description: 'Total body weight' },
  { key: 'bmi', label: 'BMI', unit: 'kg/m\u00B2', description: 'Body Mass Index (Asian cutoffs: normal < 23)' },
  { key: 'body_fat_percent', label: 'Body Fat', unit: '%', description: 'Percentage of body weight that is fat' },
  { key: 'visceral_fat_level', label: 'Visceral Fat', unit: 'level', description: 'Fat around internal organs (1-59 scale)' },
  { key: 'muscle_mass_kg', label: 'Muscle Mass', unit: 'kg', description: 'Total skeletal muscle mass' },
  { key: 'fat_free_body_weight', label: 'Fat-Free Weight', unit: 'kg', description: 'Weight minus body fat' },
  { key: 'smi', label: 'SMI', unit: 'kg/m\u00B2', description: 'Skeletal Muscle Index — muscle mass relative to height' },
  { key: 'basal_metabolic_rate', label: 'BMR', unit: 'kcal', description: 'Basal metabolic rate — calories burned at rest' },
  { key: 'waist_hip_ratio', label: 'Waist-Hip Ratio', unit: 'ratio', description: 'Waist circumference divided by hip circumference' },
  { key: 'body_water_percent', label: 'Body Water', unit: '%', description: 'Total body water percentage', fitdaysOnly: true },
  { key: 'bone_mass_kg', label: 'Bone Mass', unit: 'kg', description: 'Estimated bone mineral content', fitdaysOnly: true },
  { key: 'metabolic_age', label: 'Metabolic Age', unit: 'years', description: 'Metabolic age based on BMR', fitdaysOnly: true },
  { key: 'protein_percent', label: 'Protein', unit: '%', description: 'Body protein percentage', fitdaysOnly: true },
  { key: 'subcutaneous_fat_percent', label: 'Subcutaneous Fat', unit: '%', description: 'Fat under the skin', fitdaysOnly: true },
];

export const BODY_TYPE_SPECTRUM: { type: string; color: string; position: number }[] = [
  { type: 'Thin', color: '#3B82F6', position: 0 },
  { type: 'Standard', color: '#22C55E', position: 20 },
  { type: 'Fit', color: '#10B981', position: 40 },
  { type: 'Athletes', color: '#059669', position: 60 },
  { type: 'Slightly fat', color: '#F59E0B', position: 70 },
  { type: 'Obese', color: '#EF4444', position: 100 },
];

export const SEGMENT_LABELS: Record<string, string> = {
  left_arm: 'Left Arm',
  right_arm: 'Right Arm',
  left_leg: 'Left Leg',
  right_leg: 'Right Leg',
  trunk: 'Trunk',
};

export const SOURCE_OPTIONS: { value: BodyCompSource; label: string }[] = [
  { value: 'manual', label: 'Manual Entry' },
  { value: 'fitdays', label: 'Fitdays' },
  { value: 'inbody', label: 'InBody' },
  { value: 'tanita', label: 'Tanita' },
  { value: 'omron', label: 'Omron' },
];

export const BODY_TYPE_OPTIONS: string[] = [
  'Thin', 'Standard', 'Fit', 'Athletes', 'Slightly fat', 'Obese',
];

export const BALANCE_OPTIONS: string[] = [
  'Balanced', 'Imbalanced',
];

export const RATING_OPTIONS: string[] = [
  'Low', 'Normal', 'High', 'Very High',
];
