// ============================
// Cycle Tracking Module — Types, Interfaces, Constants
// ============================

// --- Cycle phases ---
export type CyclePhase = 'menstrual' | 'follicular' | 'ovulation' | 'luteal';
export type FlowIntensity = 'spotting' | 'light' | 'medium' | 'heavy';
export type MoodLevel = 'great' | 'good' | 'okay' | 'low' | 'terrible';
export type CycleRegularity = 'regular' | 'slightly_irregular' | 'very_irregular' | 'absent';
export type SymptomFrequency = 'none' | 'rare' | 'weekly' | 'daily' | 'multiple_daily';
export type PerimenopauseStage = 'premenopause' | 'early_perimenopause' | 'late_perimenopause' | 'postmenopause';

// --- Menstrual Cycle Record ---
export interface MenstrualCycle {
  id?: string;
  user_id: string;
  profile_id: string;
  cycle_number?: number;
  period_start: string;   // ISO date string
  period_end?: string | null;
  cycle_length?: number | null;
  period_length?: number | null;
  flow_pattern?: FlowDay[] | null;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface FlowDay {
  day: number;
  intensity: FlowIntensity;
}

// --- Daily Log Entry ---
export interface CycleDailyLog {
  id?: string;
  user_id: string;
  profile_id: string;
  date: string;           // ISO date string
  cycle_id?: string | null;
  cycle_day?: number | null;
  cycle_phase?: CyclePhase | null;

  // Period
  is_period_day: boolean;
  flow_intensity?: FlowIntensity | null;

  // Symptoms
  symptoms: string[];
  symptom_severity?: number | null;   // 1-5

  // Mood & Energy
  mood?: MoodLevel | null;
  energy_level?: number | null;       // 1-5

  // Perimenopause symptoms
  hot_flashes: number;
  night_sweats: boolean;
  brain_fog: boolean;
  joint_pain: boolean;
  vaginal_dryness: boolean;

  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

// --- Cycle Prediction ---
export interface CyclePrediction {
  id?: string;
  profile_id: string;
  predicted_period_start: string;
  predicted_period_end?: string | null;
  confidence: number;       // 0-1
  based_on_cycles: number;
  computed_at?: string;
}

// --- Perimenopause Assessment ---
export interface PerimenopauseTracking {
  id?: string;
  user_id: string;
  profile_id: string;
  assessment_date: string;

  cycle_regularity?: CycleRegularity | null;
  months_since_last_period?: number | null;

  hot_flash_frequency?: SymptomFrequency | null;
  night_sweat_frequency?: SymptomFrequency | null;
  mood_change_frequency?: SymptomFrequency | null;
  sleep_disruption_frequency?: SymptomFrequency | null;

  fsh_level?: number | null;
  lh_level?: number | null;
  estradiol_level?: number | null;
  progesterone_level?: number | null;
  amh_level?: number | null;

  estimated_stage?: PerimenopauseStage | null;

  notes?: string | null;
  created_at?: string;
  updated_at?: string;
}

// --- Computed types for UI ---

export interface CycleStats {
  avgCycleLength: number;
  avgPeriodLength: number;
  regularityScore: number;  // 0-100
  cyclesTracked: number;
  longestCycle: number;
  shortestCycle: number;
  stdDeviation: number;
}

export interface CalendarDay {
  date: string;             // YYYY-MM-DD
  dayOfMonth: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isPeriodDay: boolean;
  isPredictedPeriod: boolean;
  cyclePhase?: CyclePhase | null;
  cycleDay?: number | null;
  flow?: FlowIntensity | null;
  hasLog: boolean;
  symptoms: string[];
  mood?: MoodLevel | null;
}

export interface CyclePhaseInfo {
  phase: CyclePhase;
  dayInPhase: number;
  totalPhaseDays: number;
  cycleDay: number;
  totalCycleDays: number;
  daysUntilNextPeriod: number;
}

// ============================
// Display Constants
// ============================

export const CYCLE_PHASE_LABELS: Record<CyclePhase, string> = {
  menstrual: 'Menstrual',
  follicular: 'Follicular',
  ovulation: 'Ovulation',
  luteal: 'Luteal',
};

export const CYCLE_PHASE_COLORS: Record<CyclePhase, { bg: string; text: string; border: string; dot: string }> = {
  menstrual:  { bg: 'bg-rose-50',   text: 'text-rose-700',   border: 'border-rose-200',  dot: '#e11d48' },
  follicular: { bg: 'bg-sky-50',    text: 'text-sky-700',    border: 'border-sky-200',   dot: '#0284c7' },
  ovulation:  { bg: 'bg-amber-50',  text: 'text-amber-700',  border: 'border-amber-200', dot: '#d97706' },
  luteal:     { bg: 'bg-violet-50', text: 'text-violet-700', border: 'border-violet-200',dot: '#7c3aed' },
};

export const CYCLE_PHASE_EMOJIS: Record<CyclePhase, string> = {
  menstrual: '🔴',
  follicular: '🌱',
  ovulation: '🌟',
  luteal: '🌙',
};

export const FLOW_LABELS: Record<FlowIntensity, string> = {
  spotting: 'Spotting',
  light: 'Light',
  medium: 'Medium',
  heavy: 'Heavy',
};

export const FLOW_DISPLAY: { value: FlowIntensity; label: string; circles: number }[] = [
  { value: 'spotting', label: 'Spotting', circles: 1 },
  { value: 'light', label: 'Light', circles: 2 },
  { value: 'medium', label: 'Medium', circles: 3 },
  { value: 'heavy', label: 'Heavy', circles: 4 },
];

export const MOOD_OPTIONS: { value: MoodLevel; emoji: string; label: string }[] = [
  { value: 'great', emoji: '😊', label: 'Great' },
  { value: 'good', emoji: '🙂', label: 'Good' },
  { value: 'okay', emoji: '😐', label: 'Okay' },
  { value: 'low', emoji: '😟', label: 'Low' },
  { value: 'terrible', emoji: '😢', label: 'Terrible' },
];

export const SYMPTOM_OPTIONS: { value: string; label: string; emoji: string }[] = [
  { value: 'cramps', label: 'Cramps', emoji: '😣' },
  { value: 'headache', label: 'Headache', emoji: '🤕' },
  { value: 'bloating', label: 'Bloating', emoji: '🫃' },
  { value: 'breast_tenderness', label: 'Breast tenderness', emoji: '💢' },
  { value: 'fatigue', label: 'Fatigue', emoji: '😴' },
  { value: 'acne', label: 'Acne', emoji: '😖' },
  { value: 'backache', label: 'Backache', emoji: '🔙' },
  { value: 'nausea', label: 'Nausea', emoji: '🤢' },
  { value: 'insomnia', label: 'Insomnia', emoji: '🌙' },
  { value: 'diarrhea', label: 'Diarrhea', emoji: '💩' },
  { value: 'constipation', label: 'Constipation', emoji: '🚫' },
  { value: 'mood_swings', label: 'Mood swings', emoji: '🎭' },
  { value: 'food_cravings', label: 'Food cravings', emoji: '🍫' },
  { value: 'anxiety', label: 'Anxiety', emoji: '😰' },
  { value: 'irritability', label: 'Irritability', emoji: '😤' },
];

export const PERIMENOPAUSE_STAGE_LABELS: Record<PerimenopauseStage, string> = {
  premenopause: 'Premenopause',
  early_perimenopause: 'Early Perimenopause',
  late_perimenopause: 'Late Perimenopause',
  postmenopause: 'Postmenopause',
};

export const SYMPTOM_FREQUENCY_LABELS: Record<SymptomFrequency, string> = {
  none: 'None',
  rare: 'Rarely (1-2×/month)',
  weekly: 'Weekly',
  daily: 'Daily',
  multiple_daily: 'Multiple times daily',
};

export const REGULARITY_OPTIONS: { value: CycleRegularity; label: string; description: string }[] = [
  { value: 'regular', label: 'Regular', description: 'Cycles vary by ≤ 7 days' },
  { value: 'slightly_irregular', label: 'Slightly irregular', description: 'Cycles vary by 8-20 days' },
  { value: 'very_irregular', label: 'Very irregular', description: 'Unpredictable cycle lengths' },
  { value: 'absent', label: 'Absent', description: 'No periods for 3+ months' },
];
