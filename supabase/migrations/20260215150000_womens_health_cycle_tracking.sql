-- ============================================================
-- Migration: Women's Health — Cycle Tracking Module
-- ============================================================
-- Adds menstrual cycle tracking, daily symptom logging,
-- cycle predictions, and perimenopause tracking.
--
-- Tables created:
--   1. menstrual_cycles        — Period-to-period cycle records
--   2. cycle_daily_log         — Daily symptoms, flow, mood entries
--   3. cycle_predictions       — Computed next-period predictions
--   4. perimenopause_tracking  — Monthly perimenopause assessments
--
-- Also adds cycle_tracking_enabled column to health_profiles.
-- ============================================================


-- ============================================================
-- SECTION 0: Add cycle_tracking_enabled to health_profiles
-- ============================================================

ALTER TABLE health_profiles
  ADD COLUMN IF NOT EXISTS cycle_tracking_enabled BOOLEAN DEFAULT false;

COMMENT ON COLUMN health_profiles.cycle_tracking_enabled IS
  'Controls visibility of the Women''s Health / Cycle Tracking module for this profile';


-- ============================================================
-- SECTION 1: menstrual_cycles
-- ============================================================

CREATE TABLE IF NOT EXISTS menstrual_cycles (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id      UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,

  cycle_number    INTEGER,             -- auto-incremented per profile
  period_start    DATE NOT NULL,       -- first day of period
  period_end      DATE,                -- last day of period (null if ongoing)
  cycle_length    INTEGER,             -- days from this period_start to next period_start (null for latest)
  period_length   INTEGER,             -- days from period_start to period_end (computed)

  flow_pattern    JSONB,               -- daily flow: [{"day": 1, "intensity": "heavy"}, ...]

  notes           TEXT,
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now()
);

-- Each profile can have only one cycle starting on a given date
ALTER TABLE menstrual_cycles
  ADD CONSTRAINT menstrual_cycles_profile_start_unique UNIQUE (profile_id, period_start);

CREATE INDEX IF NOT EXISTS idx_menstrual_cycles_profile_start
  ON menstrual_cycles (profile_id, period_start DESC);

CREATE INDEX IF NOT EXISTS idx_menstrual_cycles_user
  ON menstrual_cycles (user_id);

-- RLS
ALTER TABLE menstrual_cycles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own menstrual cycles"
  ON menstrual_cycles FOR ALL
  USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()))
  WITH CHECK (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));

-- Updated_at trigger
CREATE TRIGGER trigger_menstrual_cycles_updated_at
  BEFORE UPDATE ON menstrual_cycles
  FOR EACH ROW EXECUTE FUNCTION update_health_profiles_updated_at();


-- ============================================================
-- SECTION 2: cycle_daily_log
-- ============================================================

CREATE TABLE IF NOT EXISTS cycle_daily_log (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id      UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  date            DATE NOT NULL,

  cycle_id        UUID REFERENCES menstrual_cycles(id) ON DELETE SET NULL,
  cycle_day       INTEGER,             -- day 1 = period_start, auto-calculated
  cycle_phase     TEXT,                -- 'menstrual', 'follicular', 'ovulation', 'luteal'

  -- Period tracking
  is_period_day   BOOLEAN DEFAULT false,
  flow_intensity  TEXT CHECK (flow_intensity IS NULL OR flow_intensity IN ('spotting', 'light', 'medium', 'heavy')),

  -- Symptoms (stored as JSONB array of strings)
  symptoms        JSONB DEFAULT '[]'::jsonb,
  symptom_severity INTEGER CHECK (symptom_severity IS NULL OR (symptom_severity >= 1 AND symptom_severity <= 5)),

  -- Mood & Energy
  mood            TEXT CHECK (mood IS NULL OR mood IN ('great', 'good', 'okay', 'low', 'terrible')),
  energy_level    INTEGER CHECK (energy_level IS NULL OR (energy_level >= 1 AND energy_level <= 5)),

  -- Perimenopause-specific symptoms
  hot_flashes     INTEGER DEFAULT 0,
  night_sweats    BOOLEAN DEFAULT false,
  brain_fog       BOOLEAN DEFAULT false,
  joint_pain      BOOLEAN DEFAULT false,
  vaginal_dryness BOOLEAN DEFAULT false,

  notes           TEXT,
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now()
);

-- One entry per profile per day
ALTER TABLE cycle_daily_log
  ADD CONSTRAINT cycle_daily_log_profile_date_unique UNIQUE (profile_id, date);

CREATE INDEX IF NOT EXISTS idx_cycle_daily_log_profile_date
  ON cycle_daily_log (profile_id, date DESC);

CREATE INDEX IF NOT EXISTS idx_cycle_daily_log_cycle
  ON cycle_daily_log (cycle_id);

CREATE INDEX IF NOT EXISTS idx_cycle_daily_log_user
  ON cycle_daily_log (user_id);

-- RLS
ALTER TABLE cycle_daily_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own cycle daily log"
  ON cycle_daily_log FOR ALL
  USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()))
  WITH CHECK (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));

-- Updated_at trigger
CREATE TRIGGER trigger_cycle_daily_log_updated_at
  BEFORE UPDATE ON cycle_daily_log
  FOR EACH ROW EXECUTE FUNCTION update_health_profiles_updated_at();


-- ============================================================
-- SECTION 3: cycle_predictions
-- ============================================================

CREATE TABLE IF NOT EXISTS cycle_predictions (
  id                      UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  profile_id              UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,

  predicted_period_start  DATE NOT NULL,
  predicted_period_end    DATE,
  confidence              DECIMAL CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  based_on_cycles         INTEGER,        -- how many past cycles used
  computed_at             TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE cycle_predictions
  ADD CONSTRAINT cycle_predictions_profile_start_unique UNIQUE (profile_id, predicted_period_start);

CREATE INDEX IF NOT EXISTS idx_cycle_predictions_profile
  ON cycle_predictions (profile_id, predicted_period_start DESC);

-- RLS
ALTER TABLE cycle_predictions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own cycle predictions"
  ON cycle_predictions FOR ALL
  USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()))
  WITH CHECK (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));


-- ============================================================
-- SECTION 4: perimenopause_tracking
-- ============================================================

CREATE TABLE IF NOT EXISTS perimenopause_tracking (
  id              UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id      UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  assessment_date DATE NOT NULL,

  -- Cycle changes
  cycle_regularity         TEXT CHECK (cycle_regularity IS NULL OR cycle_regularity IN ('regular', 'slightly_irregular', 'very_irregular', 'absent')),
  months_since_last_period INTEGER,

  -- Symptom frequencies (over past month)
  hot_flash_frequency      TEXT CHECK (hot_flash_frequency IS NULL OR hot_flash_frequency IN ('none', 'rare', 'weekly', 'daily', 'multiple_daily')),
  night_sweat_frequency    TEXT CHECK (night_sweat_frequency IS NULL OR night_sweat_frequency IN ('none', 'rare', 'weekly', 'daily', 'multiple_daily')),
  mood_change_frequency    TEXT CHECK (mood_change_frequency IS NULL OR mood_change_frequency IN ('none', 'rare', 'weekly', 'daily', 'multiple_daily')),
  sleep_disruption_frequency TEXT CHECK (sleep_disruption_frequency IS NULL OR sleep_disruption_frequency IN ('none', 'rare', 'weekly', 'daily', 'multiple_daily')),

  -- Hormone levels (from biomarker_history if available)
  fsh_level        DECIMAL,    -- mIU/mL
  lh_level         DECIMAL,    -- mIU/mL
  estradiol_level  DECIMAL,    -- pg/mL
  progesterone_level DECIMAL,  -- ng/mL
  amh_level        DECIMAL,    -- ng/mL

  -- Stage assessment
  estimated_stage  TEXT CHECK (estimated_stage IS NULL OR estimated_stage IN ('premenopause', 'early_perimenopause', 'late_perimenopause', 'postmenopause')),

  notes            TEXT,
  created_at       TIMESTAMPTZ DEFAULT now(),
  updated_at       TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE perimenopause_tracking
  ADD CONSTRAINT perimenopause_tracking_profile_date_unique UNIQUE (profile_id, assessment_date);

CREATE INDEX IF NOT EXISTS idx_perimenopause_tracking_profile
  ON perimenopause_tracking (profile_id, assessment_date DESC);

CREATE INDEX IF NOT EXISTS idx_perimenopause_tracking_user
  ON perimenopause_tracking (user_id);

-- RLS
ALTER TABLE perimenopause_tracking ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own perimenopause tracking"
  ON perimenopause_tracking FOR ALL
  USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()))
  WITH CHECK (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));

-- Updated_at trigger
CREATE TRIGGER trigger_perimenopause_tracking_updated_at
  BEFORE UPDATE ON perimenopause_tracking
  FOR EACH ROW EXECUTE FUNCTION update_health_profiles_updated_at();


-- ============================================================
-- DONE
-- ============================================================
-- Run via Supabase SQL Editor or CLI:
--   supabase db execute < supabase/migrations/20260215150000_womens_health_cycle_tracking.sql
