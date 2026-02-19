-- ============================================
-- HEALTH SCORE HISTORY
-- Stores computed scores over time for trend tracking
-- Phase 3A: Health Scoring Engine
-- ============================================

CREATE TABLE IF NOT EXISTS health_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,

  -- When this score was computed
  computed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Score date — what date this score represents
  score_date DATE NOT NULL,

  -- Overall health score (weighted average of pillars)
  overall_score REAL NOT NULL CHECK (overall_score >= 0 AND overall_score <= 100),
  overall_confidence REAL NOT NULL CHECK (overall_confidence >= 0 AND overall_confidence <= 100),

  -- 5 Pillar scores (0-100 each)
  cardiovascular_score REAL CHECK (cardiovascular_score >= 0 AND cardiovascular_score <= 100),
  cardiovascular_confidence REAL CHECK (cardiovascular_confidence >= 0 AND cardiovascular_confidence <= 100),

  recovery_sleep_score REAL CHECK (recovery_sleep_score >= 0 AND recovery_sleep_score <= 100),
  recovery_sleep_confidence REAL CHECK (recovery_sleep_confidence >= 0 AND recovery_sleep_confidence <= 100),

  physical_fitness_score REAL CHECK (physical_fitness_score >= 0 AND physical_fitness_score <= 100),
  physical_fitness_confidence REAL CHECK (physical_fitness_confidence >= 0 AND physical_fitness_confidence <= 100),

  stress_mental_score REAL CHECK (stress_mental_score >= 0 AND stress_mental_score <= 100),
  stress_mental_confidence REAL CHECK (stress_mental_confidence >= 0 AND stress_mental_confidence <= 100),

  body_metabolic_score REAL CHECK (body_metabolic_score >= 0 AND body_metabolic_score <= 100),
  body_metabolic_confidence REAL CHECK (body_metabolic_confidence >= 0 AND body_metabolic_confidence <= 100),

  -- Data sources that contributed to this score
  data_sources JSONB NOT NULL DEFAULT '{}',

  -- Detailed per-pillar breakdown showing individual metric contributions
  pillar_details JSONB NOT NULL DEFAULT '{}',

  -- AI-generated insights for this score snapshot (filled in Phase 3C)
  ai_insights JSONB,

  -- Score computation metadata
  computation_version TEXT DEFAULT '1.0',
  computation_time_ms INTEGER,

  created_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE(profile_id, score_date)
);

-- Indexes for fast queries
CREATE INDEX IF NOT EXISTS idx_health_scores_profile_date ON health_scores(profile_id, score_date DESC);
CREATE INDEX IF NOT EXISTS idx_health_scores_computed ON health_scores(profile_id, computed_at DESC);

-- Enable RLS
ALTER TABLE health_scores ENABLE ROW LEVEL SECURITY;

-- RLS policy — match samsung_ tables pattern (profile-owned data)
CREATE POLICY "Users manage own health scores"
  ON health_scores FOR ALL
  USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
