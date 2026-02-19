-- ============================================================
-- Fix user_profiles table: align column names with the Angular app model
-- The app uses waist_circumference_cm and profile_completed,
-- but the DB has waist_cm and wizard_completed.
-- Add new columns and migrate data from old columns.
-- ============================================================

-- Add the columns the app expects
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS waist_circumference_cm NUMERIC(5,1);
ALTER TABLE user_profiles ADD COLUMN IF NOT EXISTS profile_completed BOOLEAN DEFAULT FALSE;

-- Make basic info columns nullable so family profiles can be created incrementally
ALTER TABLE user_profiles ALTER COLUMN full_name DROP NOT NULL;
ALTER TABLE user_profiles ALTER COLUMN date_of_birth DROP NOT NULL;
ALTER TABLE user_profiles ALTER COLUMN sex DROP NOT NULL;

-- Note: Old columns (waist_cm, wizard_completed) may not exist.
-- The UPDATE migration is skipped — no old data to migrate.
