-- =============================================================================
-- Migration 040: Samsung Health Data Import Tables
-- =============================================================================
-- Creates 18 tables for importing and storing Samsung Health exported data.
-- All tables follow the profile-based ownership pattern with RLS.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- 1. samsung_import_log
-- Tracks each Samsung Health data import session (zip file processing).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_import_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  source_filename TEXT,
  date_range_start DATE,
  date_range_end DATE,
  files_processed INTEGER DEFAULT 0,
  rows_imported INTEGER DEFAULT 0,
  rows_skipped INTEGER DEFAULT 0,
  rows_updated INTEGER DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'processing'
    CHECK (status IN ('processing', 'completed', 'failed')),
  errors JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_samsung_import_log_profile_created
  ON samsung_import_log (profile_id, created_at DESC);

ALTER TABLE samsung_import_log ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung import log data"
    ON samsung_import_log FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 2. samsung_daily_activity
-- Aggregated daily step counts, calories, distances, and active times.
-- This is the only table that gets upserted/merged from multiple sources.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_daily_activity (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  day_date DATE NOT NULL,
  step_count INTEGER,
  step_calorie NUMERIC(10,2),
  step_distance NUMERIC(12,4),
  step_speed NUMERIC(8,4),
  walk_step_count INTEGER,
  run_step_count INTEGER,
  active_time INTEGER,        -- seconds
  stand_time INTEGER,         -- seconds
  exercise_time INTEGER,      -- seconds
  total_calorie NUMERIC(10,2),
  active_calorie NUMERIC(10,2),
  exercise_calorie NUMERIC(10,2),
  raw_day_timestamp BIGINT,
  source_pkg TEXT,
  source_device TEXT,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, day_date)
);

CREATE INDEX IF NOT EXISTS idx_samsung_daily_activity_profile_day
  ON samsung_daily_activity (profile_id, day_date DESC);

ALTER TABLE samsung_daily_activity ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung daily activity data"
    ON samsung_daily_activity FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- updated_at trigger for samsung_daily_activity (upsert support)
CREATE OR REPLACE FUNCTION update_samsung_daily_activity_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_samsung_daily_activity_updated_at ON samsung_daily_activity;
CREATE TRIGGER trigger_samsung_daily_activity_updated_at
  BEFORE UPDATE ON samsung_daily_activity
  FOR EACH ROW EXECUTE FUNCTION update_samsung_daily_activity_updated_at();


-- ---------------------------------------------------------------------------
-- 3. samsung_sleep
-- Sleep session records with scores, durations, and recovery metrics.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_sleep (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  duration_minutes INTEGER,
  efficiency NUMERIC(5,2),
  original_efficiency NUMERIC(5,2),
  sleep_score INTEGER,
  total_sleep_time INTEGER,
  awake_time INTEGER,
  light_sleep_time INTEGER,
  deep_sleep_time INTEGER,
  rem_sleep_time INTEGER,
  mental_recovery NUMERIC(5,2),
  physical_recovery NUMERIC(5,2),
  samsung_data_uuid TEXT,
  source_timestamp BIGINT NOT NULL,
  source_device TEXT,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, source_timestamp)
);

CREATE INDEX IF NOT EXISTS idx_samsung_sleep_profile_start
  ON samsung_sleep (profile_id, start_time DESC);

ALTER TABLE samsung_sleep ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung sleep data"
    ON samsung_sleep FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 4. samsung_sleep_stages
-- Individual sleep stage entries within a sleep session.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_sleep_stages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  stage TEXT,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  duration_seconds INTEGER,
  source_timestamp BIGINT NOT NULL,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, source_timestamp)
);

CREATE INDEX IF NOT EXISTS idx_samsung_sleep_stages_profile_start
  ON samsung_sleep_stages (profile_id, start_time DESC);

ALTER TABLE samsung_sleep_stages ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung sleep stages data"
    ON samsung_sleep_stages FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 5. samsung_exercises
-- Individual exercise/workout sessions with HR, distance, and GPS data.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_exercises (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  duration_minutes INTEGER,
  exercise_type INTEGER,
  exercise_type_name TEXT,
  calorie NUMERIC(10,2),
  total_calorie NUMERIC(10,2),
  distance NUMERIC(12,4),
  max_speed NUMERIC(8,4),
  mean_speed NUMERIC(8,4),
  min_heart_rate INTEGER,
  max_heart_rate INTEGER,
  mean_heart_rate INTEGER,
  start_latitude NUMERIC(12,8),
  start_longitude NUMERIC(12,8),
  completion_status INTEGER,
  samsung_data_uuid TEXT,
  source_timestamp BIGINT NOT NULL,
  source_device TEXT,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, source_timestamp)
);

CREATE INDEX IF NOT EXISTS idx_samsung_exercises_profile_start
  ON samsung_exercises (profile_id, start_time DESC);

ALTER TABLE samsung_exercises ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung exercises data"
    ON samsung_exercises FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 6. samsung_body_metrics
-- Weight, height, BMI, body fat, and muscle mass measurements.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_body_metrics (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ,
  source_type TEXT,           -- 'weight', 'height', 'body_fat'
  weight_kg NUMERIC(5,1),
  height_cm NUMERIC(5,1),
  bmi NUMERIC(4,1),
  body_fat_percent NUMERIC(4,1),
  body_fat_mass NUMERIC(5,2),
  muscle_mass NUMERIC(5,2),
  skeletal_muscle_mass NUMERIC(5,2),
  source_timestamp BIGINT NOT NULL,
  source_device TEXT,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, source_timestamp, source_type)
);

CREATE INDEX IF NOT EXISTS idx_samsung_body_metrics_profile_recorded
  ON samsung_body_metrics (profile_id, recorded_at DESC);

ALTER TABLE samsung_body_metrics ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung body metrics data"
    ON samsung_body_metrics FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 7. samsung_blood_pressure
-- Blood pressure readings with systolic, diastolic, and pulse.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_blood_pressure (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ,
  systolic INTEGER,
  diastolic INTEGER,
  pulse INTEGER,
  source_timestamp BIGINT NOT NULL,
  source_device TEXT,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, source_timestamp)
);

CREATE INDEX IF NOT EXISTS idx_samsung_blood_pressure_profile_recorded
  ON samsung_blood_pressure (profile_id, recorded_at DESC);

ALTER TABLE samsung_blood_pressure ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung blood pressure data"
    ON samsung_blood_pressure FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 8. samsung_stress
-- Stress level readings from Samsung Health.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_stress (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ,
  score INTEGER,
  min_score INTEGER,
  max_score INTEGER,
  reading_type TEXT DEFAULT 'point',
  source_timestamp BIGINT NOT NULL,
  source_device TEXT,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, source_timestamp)
);

CREATE INDEX IF NOT EXISTS idx_samsung_stress_profile_recorded
  ON samsung_stress (profile_id, recorded_at DESC);

ALTER TABLE samsung_stress ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung stress data"
    ON samsung_stress FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 9. samsung_spo2
-- Blood oxygen saturation (SpO2) readings.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_spo2 (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ,
  spo2_percent NUMERIC(5,2),
  source_timestamp BIGINT NOT NULL,
  source_device TEXT,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, source_timestamp)
);

CREATE INDEX IF NOT EXISTS idx_samsung_spo2_profile_recorded
  ON samsung_spo2 (profile_id, recorded_at DESC);

ALTER TABLE samsung_spo2 ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung spo2 data"
    ON samsung_spo2 FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 10. samsung_hrv
-- Heart Rate Variability measurements (RMSSD, SDNN).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_hrv (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ,
  hrv_value NUMERIC(8,2),
  rmssd NUMERIC(8,2),
  sdnn NUMERIC(8,2),
  raw_binning_data TEXT,
  source_timestamp BIGINT NOT NULL,
  source_device TEXT,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, source_timestamp)
);

CREATE INDEX IF NOT EXISTS idx_samsung_hrv_profile_recorded
  ON samsung_hrv (profile_id, recorded_at DESC);

ALTER TABLE samsung_hrv ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung hrv data"
    ON samsung_hrv FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 11. samsung_respiratory_rate
-- Respiratory rate measurements (average, min, max).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_respiratory_rate (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ,
  rate_avg NUMERIC(5,2),
  rate_min NUMERIC(5,2),
  rate_max NUMERIC(5,2),
  source_timestamp BIGINT NOT NULL,
  source_device TEXT,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, source_timestamp)
);

CREATE INDEX IF NOT EXISTS idx_samsung_respiratory_rate_profile_recorded
  ON samsung_respiratory_rate (profile_id, recorded_at DESC);

ALTER TABLE samsung_respiratory_rate ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung respiratory rate data"
    ON samsung_respiratory_rate FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 12. samsung_skin_temperature
-- Skin temperature readings with baseline and deviation.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_skin_temperature (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ,
  temperature NUMERIC(5,2),
  baseline NUMERIC(5,2),
  deviation NUMERIC(5,2),
  source_timestamp BIGINT NOT NULL,
  source_device TEXT,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, source_timestamp)
);

CREATE INDEX IF NOT EXISTS idx_samsung_skin_temperature_profile_recorded
  ON samsung_skin_temperature (profile_id, recorded_at DESC);

ALTER TABLE samsung_skin_temperature ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung skin temperature data"
    ON samsung_skin_temperature FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 13. samsung_ecg
-- Electrocardiogram readings with heart rate stats and sample frequency.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_ecg (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ,
  mean_heart_rate INTEGER,
  min_heart_rate INTEGER,
  max_heart_rate INTEGER,
  sample_frequency INTEGER,
  source_timestamp BIGINT NOT NULL,
  source_device TEXT,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, source_timestamp)
);

CREATE INDEX IF NOT EXISTS idx_samsung_ecg_profile_recorded
  ON samsung_ecg (profile_id, recorded_at DESC);

ALTER TABLE samsung_ecg ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung ecg data"
    ON samsung_ecg FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 14. samsung_age_index
-- Vascular age / fitness age index measurements.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_age_index (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ,
  score NUMERIC(6,2),
  percent NUMERIC(5,2),
  measurement_result TEXT,
  level_boundary TEXT,
  source_timestamp BIGINT NOT NULL,
  source_device TEXT,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, source_timestamp)
);

CREATE INDEX IF NOT EXISTS idx_samsung_age_index_profile_recorded
  ON samsung_age_index (profile_id, recorded_at DESC);

ALTER TABLE samsung_age_index ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung age index data"
    ON samsung_age_index FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 15. samsung_vitality_score
-- Daily composite vitality scores (activity, sleep, HR sub-scores).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_vitality_score (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  day_date DATE NOT NULL,
  vitality_score INTEGER,
  activity_score INTEGER,
  sleep_score INTEGER,
  hr_score INTEGER,
  source_timestamp BIGINT,
  source_device TEXT,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, day_date)
);

CREATE INDEX IF NOT EXISTS idx_samsung_vitality_score_profile_day
  ON samsung_vitality_score (profile_id, day_date DESC);

ALTER TABLE samsung_vitality_score ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung vitality score data"
    ON samsung_vitality_score FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 16. samsung_nutrition
-- Food, water, and caffeine intake entries.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_nutrition (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ,
  entry_type TEXT CHECK (entry_type IN ('food', 'water', 'caffeine')),
  food_name TEXT,
  meal_type TEXT,
  calorie NUMERIC(10,2),
  amount NUMERIC(10,2),
  unit TEXT,
  protein_g NUMERIC(8,2),
  carbs_g NUMERIC(8,2),
  fat_g NUMERIC(8,2),
  fiber_g NUMERIC(8,2),
  sodium_mg NUMERIC(8,2),
  water_ml NUMERIC(10,2),
  source_timestamp BIGINT NOT NULL,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, source_timestamp, entry_type)
);

CREATE INDEX IF NOT EXISTS idx_samsung_nutrition_profile_recorded
  ON samsung_nutrition (profile_id, recorded_at DESC);

ALTER TABLE samsung_nutrition ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung nutrition data"
    ON samsung_nutrition FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 17. samsung_antioxidant
-- Antioxidant level readings from Samsung Health sensors.
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_antioxidant (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ,
  antioxidant_level NUMERIC(8,2),
  source_timestamp BIGINT NOT NULL,
  source_device TEXT,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, source_timestamp)
);

CREATE INDEX IF NOT EXISTS idx_samsung_antioxidant_profile_recorded
  ON samsung_antioxidant (profile_id, recorded_at DESC);

ALTER TABLE samsung_antioxidant ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung antioxidant data"
    ON samsung_antioxidant FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;


-- ---------------------------------------------------------------------------
-- 18. samsung_health_alerts
-- Health alerts triggered by Samsung Health (e.g., high HR, irregular rhythm).
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS samsung_health_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  recorded_at TIMESTAMPTZ,
  alert_type TEXT,
  threshold NUMERIC(8,2),
  value NUMERIC(8,2),
  source_timestamp BIGINT NOT NULL,
  source_device TEXT,
  import_id UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (profile_id, source_timestamp, alert_type)
);

CREATE INDEX IF NOT EXISTS idx_samsung_health_alerts_profile_recorded
  ON samsung_health_alerts (profile_id, recorded_at DESC);

ALTER TABLE samsung_health_alerts ENABLE ROW LEVEL SECURITY;

DO $$ BEGIN
  CREATE POLICY "Users manage own samsung health alerts data"
    ON samsung_health_alerts FOR ALL
    USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
