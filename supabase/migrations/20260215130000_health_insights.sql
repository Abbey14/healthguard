-- ============================================
-- HEALTH INSIGHTS HISTORY
-- Stores AI-generated health insights separately
-- from health_scores so insights persist across recomputes.
-- Phase 3C: AI Health Insights
-- ============================================

CREATE TABLE IF NOT EXISTS health_insights (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  insight_type TEXT NOT NULL DEFAULT 'weekly',  -- 'weekly', 'daily', 'alert'
  insights JSONB NOT NULL,
  health_score_id UUID REFERENCES health_scores(id) ON DELETE SET NULL,
  model_used TEXT,
  prompt_tokens INTEGER,
  completion_tokens INTEGER,
  cost_usd NUMERIC(10,6),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_health_insights_profile ON health_insights(profile_id, generated_at DESC);
CREATE INDEX IF NOT EXISTS idx_health_insights_type ON health_insights(profile_id, insight_type, generated_at DESC);

-- Enable RLS
ALTER TABLE health_insights ENABLE ROW LEVEL SECURITY;

-- RLS policy — match health_scores pattern (profile-owned data)
CREATE POLICY "Users manage own health insights"
  ON health_insights FOR ALL
  USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
