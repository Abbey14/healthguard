-- ============================================================
-- 030: Biomarker Unit Tracking
-- Adds columns to biomarker_history for preserving original units
-- when values are converted to standard units.
-- ============================================================

-- Add unit tracking columns
ALTER TABLE biomarker_history
  ADD COLUMN IF NOT EXISTS original_value NUMERIC,
  ADD COLUMN IF NOT EXISTS original_unit TEXT,
  ADD COLUMN IF NOT EXISTS was_converted BOOLEAN DEFAULT FALSE;

-- Add index for finding converted entries (useful for debugging/auditing)
CREATE INDEX IF NOT EXISTS idx_biomarker_was_converted
  ON biomarker_history (was_converted)
  WHERE was_converted = TRUE;

-- Add profile_id to lifestyle_daily_summary unique constraint if not exists
-- (needed for diary → profile extraction dedup)
DO $$
BEGIN
  -- Check if we need to add unique indexes for dedup of medical history from diary
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE indexname = 'idx_surgical_history_dedup'
  ) THEN
    CREATE UNIQUE INDEX idx_surgical_history_dedup
      ON surgical_history (profile_id, LOWER(surgery_name))
      WHERE profile_id IS NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE indexname = 'idx_medical_conditions_dedup'
  ) THEN
    CREATE UNIQUE INDEX idx_medical_conditions_dedup
      ON medical_conditions (profile_id, LOWER(condition_name))
      WHERE profile_id IS NOT NULL;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
    WHERE indexname = 'idx_allergies_dedup'
  ) THEN
    CREATE UNIQUE INDEX idx_allergies_dedup
      ON allergies (profile_id, LOWER(allergen))
      WHERE profile_id IS NOT NULL;
  END IF;
END $$;
