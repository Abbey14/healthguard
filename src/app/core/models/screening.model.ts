// ============================
// Screening Plan DB Models
// ============================

export interface ScreeningPlan {
  id?: string;
  user_id: string;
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
}

export interface ScreeningPlanTest {
  id?: string;
  plan_id: string;
  user_id: string;
  test_key: string;
  test_name: string;
  test_category: 'blood_test' | 'urine_test' | 'imaging' | 'other';
  tier: 'essential' | 'recommended' | 'optional';
  trigger_reasons?: string[];
  description?: string;
  frequency_suggestion?: string;
  is_selected: boolean;
  completion_status: 'pending' | 'scheduled' | 'completed' | 'skipped';
  completed_at?: string | null;
  sort_order?: number;
  created_at?: string;
}

// ============================
// Rule Engine Types (client-side only)
// ============================

export interface RecommendedTest {
  testKey: string;
  triggerReasons: string[];
}

export interface TieredRecommendation {
  essential: RecommendedTest[];
  recommended: RecommendedTest[];
  optional: RecommendedTest[];
  profileHash: string;
}

// ============================
// AI Edge Function Types
// ============================

export interface AISummaryRequest {
  profileSummary: ProfileSummaryForAI;
  tests: {
    essential: { name: string; key: string }[];
    recommended: { name: string; key: string; reasons: string[] }[];
    optional: { name: string; key: string }[];
  };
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
