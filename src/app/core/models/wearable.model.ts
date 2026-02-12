// ============================
// Wearable & Daily Health Data — Types, Interfaces, Constants
// Supports: Manual entry + future API hooks (Apple Health, Google Health Connect, Fitbit, etc.)
// ============================

export type WearableSource = 'manual' | 'apple_health' | 'google_health' | 'fitbit' | 'samsung' | 'garmin' | 'noise' | 'boat' | 'other';

export interface WearableData {
  id?: string;
  user_id?: string;
  date: string; // YYYY-MM-DD
  source: WearableSource;
  device_name?: string;

  // Sleep
  sleep_duration_minutes?: number;
  sleep_score?: number;
  deep_sleep_minutes?: number;
  light_sleep_minutes?: number;
  rem_sleep_minutes?: number;
  awake_minutes?: number;
  sleep_latency_minutes?: number;
  sleep_start?: string;
  sleep_end?: string;
  snoring_minutes?: number;
  sleep_apnea_events?: number;
  sleep_breathing_rate?: number;

  // Heart
  resting_heart_rate?: number;
  avg_heart_rate?: number;
  max_heart_rate?: number;
  min_heart_rate?: number;
  heart_rate_variability?: number;
  hrv_during_sleep?: number;

  // SpO2
  spo2_avg?: number;
  spo2_min?: number;

  // Activity
  steps?: number;
  distance_km?: number;
  active_minutes?: number;
  calories_burned?: number;
  active_calories?: number;
  exercise_minutes?: number;
  exercises?: Array<{ type: string; duration_min: number; calories?: number; avg_hr?: number }>;

  // Stress & Mental
  stress_score?: number;
  stress_level?: string;
  energy_level?: number;
  mood?: string;

  // Vitals
  respiratory_rate?: number;
  skin_temperature_deviation?: number;
  systolic_bp?: number;
  diastolic_bp?: number;

  // Hydration
  water_intake_ml?: number;
  caffeine_mg?: number;

  notes?: string;
  raw_data?: any;
  created_at?: string;
  updated_at?: string;
}

// ============================
// Form Category System
// ============================

export interface WearableCategory {
  key: string;
  label: string;
  icon: string;
  fields: WearableField[];
}

export interface WearableField {
  key: string;
  label: string;
  unit: string;
  type: 'number' | 'time' | 'select' | 'range';
  min?: number;
  max?: number;
  step?: number;
  options?: { value: string; label: string }[];
  placeholder?: string;
}

export const WEARABLE_CATEGORIES: WearableCategory[] = [
  {
    key: 'sleep', label: 'Sleep', icon: '🌙',
    fields: [
      { key: 'sleep_duration_minutes', label: 'Total Sleep', unit: 'min', type: 'number', placeholder: 'e.g. 450 (7h 30m)' },
      { key: 'sleep_score', label: 'Sleep Score', unit: '/100', type: 'number', min: 0, max: 100 },
      { key: 'deep_sleep_minutes', label: 'Deep Sleep', unit: 'min', type: 'number' },
      { key: 'light_sleep_minutes', label: 'Light Sleep', unit: 'min', type: 'number' },
      { key: 'rem_sleep_minutes', label: 'REM Sleep', unit: 'min', type: 'number' },
      { key: 'awake_minutes', label: 'Awake Time', unit: 'min', type: 'number' },
      { key: 'sleep_start', label: 'Bedtime', unit: '', type: 'time' },
      { key: 'sleep_end', label: 'Wake Time', unit: '', type: 'time' },
      { key: 'snoring_minutes', label: 'Snoring', unit: 'min', type: 'number' },
      { key: 'sleep_apnea_events', label: 'Apnea Events', unit: 'events', type: 'number' },
    ],
  },
  {
    key: 'heart', label: 'Heart', icon: '❤️',
    fields: [
      { key: 'resting_heart_rate', label: 'Resting Heart Rate', unit: 'bpm', type: 'number', min: 30, max: 200 },
      { key: 'avg_heart_rate', label: 'Average Heart Rate', unit: 'bpm', type: 'number' },
      { key: 'max_heart_rate', label: 'Max Heart Rate', unit: 'bpm', type: 'number' },
      { key: 'heart_rate_variability', label: 'HRV', unit: 'ms', type: 'number', step: 0.1 },
      { key: 'hrv_during_sleep', label: 'HRV During Sleep', unit: 'ms', type: 'number', step: 0.1 },
    ],
  },
  {
    key: 'oxygen', label: 'Blood Oxygen', icon: '🫁',
    fields: [
      { key: 'spo2_avg', label: 'Average SpO2', unit: '%', type: 'number', min: 70, max: 100, step: 0.1 },
      { key: 'spo2_min', label: 'Minimum SpO2', unit: '%', type: 'number', min: 70, max: 100, step: 0.1 },
    ],
  },
  {
    key: 'activity', label: 'Activity', icon: '🏃',
    fields: [
      { key: 'steps', label: 'Steps', unit: 'steps', type: 'number' },
      { key: 'distance_km', label: 'Distance', unit: 'km', type: 'number', step: 0.1 },
      { key: 'active_minutes', label: 'Active Minutes', unit: 'min', type: 'number' },
      { key: 'calories_burned', label: 'Calories Burned', unit: 'kcal', type: 'number' },
      { key: 'exercise_minutes', label: 'Exercise Time', unit: 'min', type: 'number' },
    ],
  },
  {
    key: 'stress', label: 'Stress & Mood', icon: '🧠',
    fields: [
      { key: 'stress_score', label: 'Stress Score', unit: '/100', type: 'number', min: 0, max: 100 },
      { key: 'energy_level', label: 'Energy Level', unit: '/10', type: 'range', min: 1, max: 10 },
      { key: 'mood', label: 'Mood', unit: '', type: 'select', options: [
        { value: 'great', label: '😄 Great' },
        { value: 'good', label: '🙂 Good' },
        { value: 'okay', label: '😐 Okay' },
        { value: 'low', label: '😔 Low' },
        { value: 'bad', label: '😢 Bad' },
      ]},
    ],
  },
  {
    key: 'vitals', label: 'Vitals', icon: '🩺',
    fields: [
      { key: 'respiratory_rate', label: 'Respiratory Rate', unit: 'breaths/min', type: 'number', step: 0.1 },
      { key: 'systolic_bp', label: 'Systolic BP', unit: 'mmHg', type: 'number' },
      { key: 'diastolic_bp', label: 'Diastolic BP', unit: 'mmHg', type: 'number' },
      { key: 'skin_temperature_deviation', label: 'Temp Deviation', unit: '°C', type: 'number', step: 0.1 },
    ],
  },
  {
    key: 'hydration', label: 'Hydration', icon: '💧',
    fields: [
      { key: 'water_intake_ml', label: 'Water Intake', unit: 'ml', type: 'number', step: 100, placeholder: 'e.g. 2500' },
      { key: 'caffeine_mg', label: 'Caffeine', unit: 'mg', type: 'number' },
    ],
  },
];

// ============================
// Reference Ranges
// ============================

export interface WearableReference {
  id: number;
  metric: string;
  gender: string;
  age_min: number;
  age_max: number;
  optimal_min: number;
  optimal_max: number;
  normal_min: number;
  normal_max: number;
  concern_min: number;
  concern_max: number;
  unit: string;
  context: string | null;
  source_reference: string | null;
}

export type WearableMetricStatus = 'optimal' | 'normal' | 'concern' | 'warning';

export const WEARABLE_STATUS_COLORS: Record<WearableMetricStatus, string> = {
  optimal: 'bg-green-50 text-green-700 border-green-200',
  normal: 'bg-blue-50 text-blue-700 border-blue-200',
  concern: 'bg-amber-50 text-amber-700 border-amber-200',
  warning: 'bg-red-50 text-red-700 border-red-200',
};

export const WEARABLE_STATUS_LABELS: Record<WearableMetricStatus, string> = {
  optimal: 'Optimal',
  normal: 'Normal',
  concern: 'Concern',
  warning: 'Warning',
};

export const WEARABLE_STATUS_DOTS: Record<WearableMetricStatus, string> = {
  optimal: 'bg-green-500',
  normal: 'bg-blue-500',
  concern: 'bg-amber-500',
  warning: 'bg-red-500',
};

// Key metrics shown on dashboard snapshot cards
export const SNAPSHOT_METRICS: { key: string; label: string; icon: string; unit: string; format?: (v: number) => string }[] = [
  { key: 'sleep_duration_minutes', label: 'Sleep', icon: '😴', unit: 'h', format: (v: number) => (v / 60).toFixed(1) },
  { key: 'resting_heart_rate', label: 'RHR', icon: '❤️', unit: 'bpm' },
  { key: 'spo2_avg', label: 'SpO2', icon: '🫁', unit: '%' },
  { key: 'steps', label: 'Steps', icon: '🏃', unit: '' },
  { key: 'stress_score', label: 'Stress', icon: '🧠', unit: '/100' },
  { key: 'water_intake_ml', label: 'Water', icon: '💧', unit: 'L', format: (v: number) => (v / 1000).toFixed(1) },
];

// Mood display
export const MOOD_LABELS: Record<string, string> = {
  great: '😄 Great',
  good: '🙂 Good',
  okay: '😐 Okay',
  low: '😔 Low',
  bad: '😢 Bad',
};

// Source display
export const SOURCE_LABELS: Record<WearableSource, string> = {
  manual: 'Manual',
  apple_health: 'Apple Health',
  google_health: 'Google Health',
  fitbit: 'Fitbit',
  samsung: 'Samsung Health',
  garmin: 'Garmin',
  noise: 'Noise',
  boat: 'boAt',
  other: 'Other',
};

// ============================
// Health Summary (for diagnosis integration)
// ============================

export interface WearableHealthSummary {
  sleep_quality: 'good' | 'fair' | 'poor';
  avg_sleep_hours: number;
  deep_sleep_adequate: boolean;
  has_apnea_risk: boolean;

  cardio_fitness: 'excellent' | 'good' | 'fair' | 'poor';
  resting_hr_trend: 'improving' | 'stable' | 'worsening';
  hrv_status: 'good' | 'low' | 'very_low';

  spo2_concern: boolean;
  nocturnal_desaturation: boolean;

  activity_level: 'sedentary' | 'light' | 'moderate' | 'active' | 'very_active';
  avg_daily_steps: number;
  meets_who_guidelines: boolean;

  stress_level: 'low' | 'moderate' | 'high' | 'chronic';

  hydration_adequate: boolean;

  summary: string;
  key_concerns: string[];
  positive_patterns: string[];
}
