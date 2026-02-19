-- ============================
-- 033: Medication Reviews (AI Pharmacist Analysis)
-- ============================
-- Stores comprehensive AI-generated medication review results
-- including interactions, timing optimization, nutrient analysis,
-- diagnostic flags, and shareable doctor reports.

-- ============================
-- Table: medication_reviews
-- ============================
CREATE TABLE IF NOT EXISTS medication_reviews (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL,

  -- Review status
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed')),

  -- Hash of medication list to detect changes
  -- MD5 of sorted medication names + dosages + frequencies
  medication_hash TEXT,

  -- Number of medications analyzed
  medication_count INTEGER NOT NULL DEFAULT 0,

  -- The full AI review result (JSONB)
  -- Structure:
  -- {
  --   critical_alerts: [{ severity, title, description, medications, action_needed }],
  --   interactions: [{ drug1, drug2, severity, type, mechanism, recommendation, evidence }],
  --   timing_optimization: {
  --     current_issues: [string],
  --     optimal_schedule: {
  --       wake_up: [{ name, instruction, reason }],
  --       breakfast: [...],
  --       lunch: [...],
  --       evening: [...],
  --       bedtime: [...],
  --       as_needed: [...]
  --     },
  --     spacing_rules: [{ medications, gap_hours, reason }]
  --   },
  --   nutrient_analysis: {
  --     depletions: [{ nutrient, caused_by, symptoms, supplement_suggestion }],
  --     excesses: [{ nutrient, sources, total_daily, safe_limit, recommendation }],
  --     absorption_conflicts: [{ nutrient, blocker, solution }]
  --   },
  --   condition_contradictions: [{ medication, condition, risk, recommendation }],
  --   lifestyle_warnings: [{ medication, warning, category, recommendation }],
  --   duration_alerts: [{ medication, duration_months, concern, recommendation }],
  --   missing_companions: [{ current_medication, suggested_addition, reason }],
  --   good_practices: [string],
  --   per_medication_warnings: { "medication_name": { warning_count, top_warning, severity } },
  --   overall_risk_level: "low" | "moderate" | "high" | "critical",
  --   summary: string
  -- }
  review_data JSONB NOT NULL DEFAULT '{}'::JSONB,

  -- Per-medication warning badges (denormalized for quick UI access)
  -- { "Metformin 500mg": { warning_count: 3, top_warning: "Depletes B12", severity: "moderate" }, ... }
  medication_warnings JSONB NOT NULL DEFAULT '{}'::JSONB,

  -- Optimal daily schedule extracted for quick display
  -- { wake_up: [...], breakfast: [...], ... }
  optimal_schedule JSONB NOT NULL DEFAULT '{}'::JSONB,

  -- AI model used
  model_used TEXT,

  -- Token usage for cost tracking
  tokens_used JSONB,

  -- Error message if failed
  error_message TEXT,

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================
-- Indexes
-- ============================
CREATE INDEX IF NOT EXISTS idx_medication_reviews_user_id
  ON medication_reviews(user_id);
CREATE INDEX IF NOT EXISTS idx_medication_reviews_user_profile
  ON medication_reviews(user_id, profile_id);
CREATE INDEX IF NOT EXISTS idx_medication_reviews_latest
  ON medication_reviews(user_id, profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_medication_reviews_hash
  ON medication_reviews(user_id, profile_id, medication_hash);

-- ============================
-- Auto-update updated_at trigger
-- ============================
CREATE OR REPLACE FUNCTION update_medication_reviews_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS medication_reviews_updated_at ON medication_reviews;
CREATE TRIGGER medication_reviews_updated_at
  BEFORE UPDATE ON medication_reviews
  FOR EACH ROW EXECUTE FUNCTION update_medication_reviews_updated_at();

-- ============================
-- RLS Policies
-- ============================
ALTER TABLE medication_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own medication reviews"
  ON medication_reviews FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can create own medication reviews"
  ON medication_reviews FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own medication reviews"
  ON medication_reviews FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own medication reviews"
  ON medication_reviews FOR DELETE
  USING (auth.uid() = user_id);
