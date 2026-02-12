-- ============================================
-- Fix: Drop and recreate status check constraint
-- to include 'pending' and all pipeline statuses
-- ============================================

-- Drop the existing constraint
ALTER TABLE treatment_plans DROP CONSTRAINT IF EXISTS treatment_plans_status_check;

-- Recreate with all valid statuses
ALTER TABLE treatment_plans ADD CONSTRAINT treatment_plans_status_check
  CHECK (status IN ('pending', 'tier_assessment', 'specialist', 'pharmacologist', 'synthesis', 'completed', 'failed'));

-- Also ensure review_status has a proper check
ALTER TABLE treatment_plans DROP CONSTRAINT IF EXISTS treatment_plans_review_status_check;
ALTER TABLE treatment_plans ADD CONSTRAINT treatment_plans_review_status_check
  CHECK (review_status IS NULL OR review_status IN ('pending', 'in_progress', 'completed'));
