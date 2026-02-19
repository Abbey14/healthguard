// ============================
// Medication Adherence — Data Models
// ============================

// --- Status & Type Aliases ---

export type AdherenceStatus = 'taken' | 'missed' | 'skipped';
export type AdherenceSlot = 'morning' | 'afternoon' | 'evening' | 'night' | 'default';
export type AdherenceSource = 'manual' | 'checklist' | 'diary' | 'auto' | 'notification';
export type SkipReason = 'forgot' | 'side_effects' | 'not_needed' | 'ran_out' | 'doctor_advised' | 'other';
export type IncidentType = 'side_effect' | 'adverse_reaction' | 'allergy' | 'ineffective' | 'interaction' | 'other';
export type IncidentSeverity = 'mild' | 'moderate' | 'severe' | 'emergency';
export type IncidentAction = 'continued' | 'reduced_dose' | 'stopped' | 'consulted_doctor' | 'went_to_er';

export type MedicationFrequency =
  | 'once_daily' | 'twice_daily' | 'thrice_daily' | 'four_times_daily'
  | 'every_6_hours' | 'every_8_hours' | 'every_12_hours'
  | 'weekly' | 'twice_weekly' | 'alternate_days'
  | 'monthly' | 'as_needed' | 'custom';

// --- Interfaces ---

export interface MedicationAdherence {
  id: string;
  user_id: string;
  profile_id: string;
  medication_id: string;
  date: string;         // YYYY-MM-DD
  slot: AdherenceSlot;
  status: AdherenceStatus;
  taken_at: string | null;
  skip_reason: SkipReason | null;
  notes: string | null;
  source: AdherenceSource;
  created_at: string;
  updated_at: string;
}

export interface MedicationIncident {
  id: string;
  user_id: string;
  profile_id: string;
  medication_id: string;
  incident_type: IncidentType;
  severity: IncidentSeverity;
  description: string;
  symptoms: string[];
  occurred_at: string;
  duration_hours: number | null;
  action_taken: IncidentAction | null;
  resolved: boolean;
  resolved_at: string | null;
  doctor_informed: boolean;
  notes: string | null;
  created_at: string;
  updated_at: string;
  // Joined data
  medication?: { medication_name: string; generic_name?: string | null };
}

// --- Adherence Stats ---

export interface MedicationAdherenceStats {
  medication_id: string;
  medication_name: string;
  generic_name?: string | null;
  total_days: number;
  taken_count: number;
  missed_count: number;
  skipped_count: number;
  adherence_pct: number;       // (taken / (taken + missed)) * 100
  current_streak: number;      // consecutive "taken" days
  longest_streak: number;
  most_common_skip_reason: SkipReason | null;
  active_incidents: number;
}

export interface DailyAdherenceSummary {
  date: string;
  total_medications: number;
  taken: number;
  missed: number;
  skipped: number;
  adherence_pct: number;
}

export interface AdherenceInsight {
  type: 'warning' | 'celebration' | 'tip' | 'pattern';
  icon: string;
  title: string;
  message: string;
  medication_name?: string;
}

// --- Frequency Logic ---

export interface DailySlot {
  slot: AdherenceSlot;
  label: string;
  time: string;       // e.g., "8:00 AM"
}

// --- UI Config ---

export const ADHERENCE_STATUS_CONFIG: Record<AdherenceStatus, { label: string; color: string; icon: string; bgColor: string }> = {
  taken: { label: 'Taken', color: 'text-green-700', icon: '✓', bgColor: 'bg-green-100' },
  missed: { label: 'Missed', color: 'text-red-700', icon: '✗', bgColor: 'bg-red-100' },
  skipped: { label: 'Skipped', color: 'text-amber-700', icon: '—', bgColor: 'bg-amber-100' },
};

export const SKIP_REASON_LABELS: Record<SkipReason, string> = {
  forgot: 'Forgot to take',
  side_effects: 'Side effects',
  not_needed: 'Not needed today',
  ran_out: 'Ran out of stock',
  doctor_advised: 'Doctor advised to skip',
  other: 'Other reason',
};

export const INCIDENT_TYPE_LABELS: Record<IncidentType, string> = {
  side_effect: 'Side Effect',
  adverse_reaction: 'Adverse Reaction',
  allergy: 'Allergic Reaction',
  ineffective: 'Not Effective',
  interaction: 'Drug Interaction',
  other: 'Other',
};

export const INCIDENT_SEVERITY_LABELS: Record<IncidentSeverity, string> = {
  mild: 'Mild',
  moderate: 'Moderate',
  severe: 'Severe',
  emergency: 'Emergency',
};

export const INCIDENT_SEVERITY_COLORS: Record<IncidentSeverity, string> = {
  mild: 'bg-yellow-50 text-yellow-700 border-yellow-200',
  moderate: 'bg-amber-50 text-amber-700 border-amber-200',
  severe: 'bg-red-50 text-red-700 border-red-200',
  emergency: 'bg-red-100 text-red-800 border-red-300',
};

export const INCIDENT_ACTION_LABELS: Record<IncidentAction, string> = {
  continued: 'Continued medication',
  reduced_dose: 'Reduced dose',
  stopped: 'Stopped medication',
  consulted_doctor: 'Consulted doctor',
  went_to_er: 'Went to ER',
};

export const COMMON_SIDE_EFFECTS = [
  'Nausea', 'Headache', 'Dizziness', 'Fatigue', 'Diarrhea',
  'Constipation', 'Stomach pain', 'Rash', 'Itching', 'Drowsiness',
  'Insomnia', 'Dry mouth', 'Loss of appetite', 'Muscle pain',
  'Joint pain', 'Anxiety', 'Heart palpitations', 'Swelling',
  'Weight gain', 'Hair loss', 'Blurred vision', 'Tingling',
];

export const SLOT_LABELS: Record<AdherenceSlot, string> = {
  morning: 'Morning',
  afternoon: 'Afternoon',
  evening: 'Evening',
  night: 'Night',
  default: 'Default',
};

export const SLOT_TIMES: Record<AdherenceSlot, string> = {
  morning: '8:00 AM',
  afternoon: '1:00 PM',
  evening: '6:00 PM',
  night: '10:00 PM',
  default: '',
};
