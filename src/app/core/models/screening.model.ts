// ============================
// Screening Plan DB Models
// ============================

export interface ScreeningPlan {
  id?: string;
  user_id: string;
  profile_id: string;
  status: 'draft' | 'finalized' | 'completed';
  ai_summary?: string | null;
  ai_tier_notes?: AiTierNotes | null;
  ai_observations?: string | null;
  ai_generated_at?: string | null;
  profile_snapshot_hash?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface AiTierNotes {
  essential: string;
  recommended: string;
  optional: string;
  covered?: string;
}

export interface ScreeningPlanTest {
  id?: string;
  plan_id: string;
  user_id: string;
  profile_id: string;
  test_key: string;
  test_name: string;
  test_category: 'blood_test' | 'urine_test' | 'imaging' | 'procedure' | 'other';
  tier: 'essential' | 'recommended' | 'optional' | 'covered';
  trigger_reasons?: string[];
  description?: string;
  frequency_suggestion?: string;
  is_selected: boolean;
  completion_status: 'pending' | 'scheduled' | 'completed' | 'skipped';
  completed_at?: string | null;
  sort_order?: number;
  // New data-driven fields
  urgency?: 'high' | 'medium' | 'low';
  last_tested_date?: string | null;
  last_tested_value?: string | null;
  last_tested_status?: string | null;
  is_overdue?: boolean;
  created_at?: string;
}

// ============================
// Rule Engine Types (client-side only)
// ============================

export interface RecommendedTest {
  testKey: string;
  triggerReasons: string[];
  // New data-driven fields
  urgency?: 'high' | 'medium' | 'low';
  lastTestedDate?: string | null;
  lastTestedValue?: string | null;
  lastTestedStatus?: string | null;
  isOverdue?: boolean;
  coveredByRecentResult?: boolean;
}

export interface TieredRecommendation {
  essential: RecommendedTest[];
  recommended: RecommendedTest[];
  optional: RecommendedTest[];
  covered: RecommendedTest[];
  profileHash: string;
}

// ============================
// Data-Driven Screening Types
// ============================

/** Bundled health data for the screening engine */
export interface ScreeningHealthData {
  fullProfile: import('../services/profile.service').FullProfile;
  recentBiomarkers: RecentBiomarkerResult[];
  activeMedications: ActiveMedicationInfo[];
  latestHealthScores: HealthScoreSummary | null;
  activeTreatmentTargets: TreatmentTargetInfo[];
  activeHealthEvents: HealthEventInfo[];
  previousScreeningTests: PreviousScreeningTest[];
}

/** Most recent result per biomarker from biomarker_history */
export interface RecentBiomarkerResult {
  biomarkerName: string;
  biomarkerCode: string | null;
  category: string | null;
  value: number;
  unit: string | null;
  refMin: number | null;
  refMax: number | null;
  status: 'normal' | 'good' | 'excellent' | 'low' | 'high' | 'borderline_low' | 'borderline_high' | 'critical_low' | 'critical_high' | 'unknown';
  reportDate: string;
  reportName: string | null;
  /** How many days ago was this tested */
  ageDays: number;
}

/** Active medication info from medications_tracker */
export interface ActiveMedicationInfo {
  medicationName: string;
  genericName: string | null;
  category: string;
  dosage: string | null;
  frequency: string | null;
  status: string;
  startDate: string | null;
  reasonPurpose: string | null;
  relatedCondition: string | null;
}

/** Latest health score summary (5-pillar system) */
export interface HealthScoreSummary {
  overallScore: number;
  overallConfidence: number;
  cardiovascularScore: number;
  cardiovascularConfidence: number;
  recoverySleepScore: number;
  recoverySleepConfidence: number;
  physicalFitnessScore: number;
  physicalFitnessConfidence: number;
  stressMentalScore: number;
  stressMentalConfidence: number;
  bodyMetabolicScore: number;
  bodyMetabolicConfidence: number;
  scoreDate: string;
}

/** Active treatment target info */
export interface TreatmentTargetInfo {
  biomarkerName: string;
  biomarkerCode: string | null;
  baselineValue: number;
  targetValue: number | null;
  latestValue: number | null;
  latestDate: string | null;
  progressPct: number | null;
  status: 'active' | 'stalled' | 'worsened' | 'achieved' | 'discontinued';
}

/** Active health event info */
export interface HealthEventInfo {
  eventType: string;
  category: string;
  title: string;
  description: string | null;
  eventDate: string | null;
  status: 'active' | 'resolved' | 'updated';
}

/** Previously completed screening test */
export interface PreviousScreeningTest {
  testKey: string;
  testName: string;
  completionStatus: 'pending' | 'scheduled' | 'completed' | 'skipped';
  completedAt: string | null;
  tier: string;
}

// ============================
// AI Edge Function Types
// ============================

export interface AISummaryRequest {
  profileSummary: ProfileSummaryForAI;
  tests: {
    essential: { name: string; key: string; urgency?: string; lastTested?: string }[];
    recommended: { name: string; key: string; reasons: string[]; urgency?: string; lastTested?: string }[];
    optional: { name: string; key: string }[];
    covered: { name: string; key: string; lastTested?: string; lastValue?: string }[];
  };
  biomarkerContext?: BiomarkerContextForAI;
}

export interface BiomarkerContextForAI {
  abnormalResults: { name: string; value: string; status: string; date: string }[];
  medicationMonitoring: { medication: string; requiredTests: string[] }[];
  weakPillars: { pillar: string; score: number }[];
  stalledTargets: { biomarker: string; status: string }[];
  coveredTestCount: number;
}

export interface ProfileSummaryForAI {
  age: number;
  sex: string;
  bmi: number | null;
  conditions: string[];
  familyConditions: string[];
  lifestyle: {
    diet: string;
    smoking: string;
    alcohol: string;
    exercise: string;
  };
  womensHealth?: {
    pcod: boolean;
    menopause: string;
  };
}

export interface AISummaryResponse {
  summary: string;
  tierNotes: AiTierNotes;
  observations: string;
}
