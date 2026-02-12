// ============================
// Daily Action Checklist — Data Models
// ============================

// --- Type Aliases ---

export type ChecklistCategory = 'supplement' | 'medication' | 'lifestyle' | 'diet' | 'exercise' | 'sleep' | 'custom';
export type TimeSlot = 'morning' | 'midday' | 'evening' | 'night' | 'anytime';

// --- Interfaces ---

export interface ChecklistItem {
  id: string;
  user_id: string;
  treatment_plan_id: string | null;
  title: string;
  description: string | null;
  category: ChecklistCategory;
  time_slot: TimeSlot;
  suggested_time: string | null;
  source: 'treatment_plan' | 'custom';
  source_finding: string | null;
  source_item_type: string | null;
  icon: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ChecklistDaily {
  id: string;
  user_id: string;
  item_id: string;
  date: string;
  is_completed: boolean;
  completed_at: string | null;
  note: string | null;
  created_at: string;
}

export interface ChecklistAdherence {
  id: string;
  user_id: string;
  date: string;
  total_items: number;
  completed_items: number;
  adherence_pct: number;

  // Category breakdowns
  supplement_total: number;
  supplement_completed: number;
  medication_total: number;
  medication_completed: number;
  lifestyle_total: number;
  lifestyle_completed: number;
  exercise_total: number;
  exercise_completed: number;
  diet_total: number;
  diet_completed: number;
  sleep_total: number;
  sleep_completed: number;

  // Time slot breakdowns
  morning_total: number;
  morning_completed: number;
  midday_total: number;
  midday_completed: number;
  evening_total: number;
  evening_completed: number;
  night_total: number;
  night_completed: number;
  anytime_total: number;
  anytime_completed: number;

  streak_days: number;
  computed_at: string;
}

// --- UI Config ---

export interface TimeSlotConfig {
  key: TimeSlot;
  label: string;
  icon: string;
  timeRange: string;
}

export const TIME_SLOTS: TimeSlotConfig[] = [
  { key: 'morning', label: 'Morning', icon: '☀️', timeRange: '6-10 AM' },
  { key: 'midday', label: 'Midday', icon: '🌤️', timeRange: '10 AM-3 PM' },
  { key: 'evening', label: 'Evening', icon: '🌅', timeRange: '3-8 PM' },
  { key: 'night', label: 'Night', icon: '🌙', timeRange: '8 PM+' },
  { key: 'anytime', label: 'Anytime', icon: '📊', timeRange: 'Daily targets' },
];

export const CATEGORY_ICONS: Record<ChecklistCategory, string> = {
  supplement: '💊',
  medication: '💊',
  lifestyle: '🌿',
  diet: '🥗',
  exercise: '🏃',
  sleep: '😴',
  custom: '⭐',
};

export const CATEGORY_LABELS: Record<ChecklistCategory, string> = {
  supplement: 'Supplement',
  medication: 'Medication',
  lifestyle: 'Lifestyle',
  diet: 'Diet',
  exercise: 'Exercise',
  sleep: 'Sleep',
  custom: 'Custom',
};
