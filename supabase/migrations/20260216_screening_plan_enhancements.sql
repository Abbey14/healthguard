-- ============================================================
-- Screening Plan Enhancements: add data-driven columns
-- Adds urgency, last tested info, and new categories/tiers
-- ============================================================

-- Add new columns to screening_plan_tests
ALTER TABLE screening_plan_tests ADD COLUMN IF NOT EXISTS urgency TEXT DEFAULT 'low';
ALTER TABLE screening_plan_tests ADD COLUMN IF NOT EXISTS last_tested_date DATE;
ALTER TABLE screening_plan_tests ADD COLUMN IF NOT EXISTS last_tested_value TEXT;
ALTER TABLE screening_plan_tests ADD COLUMN IF NOT EXISTS last_tested_status TEXT;
ALTER TABLE screening_plan_tests ADD COLUMN IF NOT EXISTS is_overdue BOOLEAN DEFAULT FALSE;

-- Note: The existing CHECK constraints on test_category and tier
-- may need to be dropped and recreated to include 'procedure' and 'covered'.
-- Using a safe approach that works even if constraints don't exist.

-- Drop old constraints if they exist (safe — ignores if not found)
DO $$
BEGIN
  ALTER TABLE screening_plan_tests DROP CONSTRAINT IF EXISTS screening_plan_tests_test_category_check;
  ALTER TABLE screening_plan_tests DROP CONSTRAINT IF EXISTS screening_plan_tests_tier_check;
  ALTER TABLE screening_plan_tests DROP CONSTRAINT IF EXISTS screening_plan_tests_urgency_check;
EXCEPTION WHEN OTHERS THEN
  -- Ignore errors
END $$;

-- Add updated CHECK constraints
ALTER TABLE screening_plan_tests ADD CONSTRAINT screening_plan_tests_test_category_check
  CHECK (test_category IN ('blood_test', 'urine_test', 'imaging', 'procedure', 'other'));

ALTER TABLE screening_plan_tests ADD CONSTRAINT screening_plan_tests_tier_check
  CHECK (tier IN ('essential', 'recommended', 'optional', 'covered'));

ALTER TABLE screening_plan_tests ADD CONSTRAINT screening_plan_tests_urgency_check
  CHECK (urgency IN ('high', 'medium', 'low'));
