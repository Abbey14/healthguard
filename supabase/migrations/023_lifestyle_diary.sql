-- ============================================
-- Migration 023: Lifestyle Diary
-- Tables for daily lifestyle logging with
-- AI extraction of structured health data
-- ============================================

-- -------------------------------------------
-- 1. Table: lifestyle_diary
-- Raw diary entries (text/voice), append-only
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS lifestyle_diary (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,

  -- Raw input (what user actually typed/said)
  raw_text TEXT NOT NULL,
  input_source TEXT DEFAULT 'text' CHECK (input_source IN ('text', 'voice', 'quick_tap')),
  voice_url TEXT,
  voice_duration_seconds INTEGER,

  -- AI-extracted structured data (populated async after save)
  extracted_data JSONB DEFAULT NULL,

  extraction_status TEXT DEFAULT 'pending' CHECK (
    extraction_status IN ('pending', 'processing', 'completed', 'failed', 'skipped')
  ),
  extraction_error TEXT,

  -- Metadata
  entry_time TIME DEFAULT CURRENT_TIME,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE lifestyle_diary ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own diary"
  ON lifestyle_diary FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX idx_diary_user_date ON lifestyle_diary(user_id, date DESC);
CREATE INDEX idx_diary_extraction ON lifestyle_diary(extraction_status) WHERE extraction_status = 'pending';
CREATE INDEX idx_diary_search ON lifestyle_diary USING GIN(to_tsvector('english', raw_text));

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_lifestyle_diary_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_lifestyle_diary_updated_at
  BEFORE UPDATE ON lifestyle_diary
  FOR EACH ROW EXECUTE FUNCTION update_lifestyle_diary_updated_at();


-- -------------------------------------------
-- 2. Table: lifestyle_daily_summary
-- Aggregated from all diary entries per day
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS lifestyle_daily_summary (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  date DATE NOT NULL,

  -- Sleep
  wake_time TIME,
  sleep_time TIME,
  estimated_sleep_hours NUMERIC,

  -- Meals
  meals JSONB DEFAULT '[]',
  total_meals INTEGER DEFAULT 0,
  skipped_meals TEXT[] DEFAULT '{}',

  -- Beverages
  beverages JSONB DEFAULT '{}',

  -- Activity
  activities JSONB DEFAULT '[]',
  total_activity_minutes INTEGER DEFAULT 0,

  -- Mood / Stress
  energy_mood_notes JSONB DEFAULT '[]',
  stress_level TEXT CHECK (stress_level IS NULL OR stress_level IN ('low', 'moderate', 'high')),

  -- Health signals
  symptoms JSONB DEFAULT '[]',
  medications_noted JSONB DEFAULT '[]',

  -- Tags for pattern analysis
  day_tags TEXT[] DEFAULT '{}',

  -- AI-generated one-line summary
  day_summary TEXT,

  -- Meal source tracking
  home_cooked_meals INTEGER DEFAULT 0,
  outside_meals INTEGER DEFAULT 0,

  computed_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE(user_id, date)
);

ALTER TABLE lifestyle_daily_summary ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own summaries"
  ON lifestyle_daily_summary FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX idx_summary_user_date ON lifestyle_daily_summary(user_id, date DESC);
