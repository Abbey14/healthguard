-- ============================================================
-- Fix womens_health table: add missing columns used by the app
-- The original table (001_health_profile.sql) had different column names
-- than what the Angular model/service uses. Add the new columns.
-- ============================================================

-- Add new columns that the app expects
ALTER TABLE womens_health ADD COLUMN IF NOT EXISTS menstrual_regular BOOLEAN;
ALTER TABLE womens_health ADD COLUMN IF NOT EXISTS pregnancies_count INTEGER DEFAULT 0;
ALTER TABLE womens_health ADD COLUMN IF NOT EXISTS pcod_diagnosed BOOLEAN;
ALTER TABLE womens_health ADD COLUMN IF NOT EXISTS contraceptive_use TEXT;
ALTER TABLE womens_health ADD COLUMN IF NOT EXISTS notes TEXT;

-- Note: Old columns (cycle_regular, pregnancies, contraception_method) may not exist
-- if the table was recreated. The UPDATE migration is skipped — no old data to migrate.
