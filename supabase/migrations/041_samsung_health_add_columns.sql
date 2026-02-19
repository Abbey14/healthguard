-- =============================================================================
-- Migration 041: Add Missing Columns to Samsung Health Tables
-- =============================================================================
-- Discovered during import testing: some columns referenced in Samsung Health
-- CSV exports don't exist in the original table definitions.
-- =============================================================================

-- samsung_sleep: add quality and wake_score
ALTER TABLE samsung_sleep ADD COLUMN IF NOT EXISTS quality INTEGER;
ALTER TABLE samsung_sleep ADD COLUMN IF NOT EXISTS wake_score REAL;

-- samsung_blood_pressure: add mean_arterial_pressure
ALTER TABLE samsung_blood_pressure ADD COLUMN IF NOT EXISTS mean_arterial_pressure REAL;

-- samsung_ecg: add classification
ALTER TABLE samsung_ecg ADD COLUMN IF NOT EXISTS classification TEXT;

-- samsung_daily_activity: add floors_climbed
ALTER TABLE samsung_daily_activity ADD COLUMN IF NOT EXISTS floors_climbed INTEGER;

-- samsung_vitality_score: add activity_level and raw_data JSONB
ALTER TABLE samsung_vitality_score ADD COLUMN IF NOT EXISTS activity_level TEXT;
ALTER TABLE samsung_vitality_score ADD COLUMN IF NOT EXISTS raw_data JSONB;

-- samsung_nutrition: add vitamins JSONB
ALTER TABLE samsung_nutrition ADD COLUMN IF NOT EXISTS vitamins JSONB;
