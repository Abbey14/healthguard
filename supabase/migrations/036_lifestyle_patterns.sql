-- =============================================
-- 036: Lifestyle Summaries — Weekly/Monthly Insights
-- =============================================

CREATE TABLE IF NOT EXISTS lifestyle_summaries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,

  -- Period
  period_type TEXT NOT NULL CHECK (period_type IN ('weekly', 'monthly')),
  period_start DATE NOT NULL,
  period_end DATE NOT NULL,
  period_label TEXT NOT NULL,

  -- Computed stats (raw numbers, no AI needed)
  stats JSONB NOT NULL DEFAULT '{}',

  -- AI-generated insights
  ai_insights JSONB,

  -- Sparkline data (arrays of daily values for mini charts)
  sparklines JSONB DEFAULT '{}',

  -- Metadata
  ai_model TEXT,
  ai_cost_usd NUMERIC(10, 6),
  status TEXT DEFAULT 'computing' CHECK (status IN ('computing', 'generating_ai', 'completed', 'error')),
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_lifestyle_summaries_profile ON lifestyle_summaries(profile_id);
CREATE INDEX IF NOT EXISTS idx_lifestyle_summaries_period ON lifestyle_summaries(profile_id, period_type, period_start DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_lifestyle_summaries_unique ON lifestyle_summaries(profile_id, period_type, period_start);

-- RLS
ALTER TABLE lifestyle_summaries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own lifestyle summaries"
  ON lifestyle_summaries FOR ALL
  USING (auth.uid() = user_id);

-- Updated-at trigger
CREATE OR REPLACE TRIGGER set_lifestyle_summaries_updated_at
  BEFORE UPDATE ON lifestyle_summaries
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
