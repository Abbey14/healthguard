-- ============================================================
-- 025_checklist_patch_fixes.sql
-- Patch fixes for Daily Action Checklist:
--   Fix 2: Add medication + custom categories
--   Fix 3: Add anytime time slot tracking
--   Fix 5: Add suggested_time + completion note
-- ============================================================

-- Fix 2A: Update category constraint to include medication + custom
ALTER TABLE checklist_items DROP CONSTRAINT IF EXISTS checklist_items_category_check;
ALTER TABLE checklist_items ADD CONSTRAINT checklist_items_category_check
  CHECK (category IN ('supplement', 'medication', 'lifestyle', 'diet', 'exercise', 'sleep', 'custom'));

-- Fix 2B: Add medication columns to checklist_adherence
ALTER TABLE checklist_adherence
  ADD COLUMN IF NOT EXISTS medication_total INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS medication_completed INTEGER DEFAULT 0;

-- Fix 3A: Add anytime columns to checklist_adherence
ALTER TABLE checklist_adherence
  ADD COLUMN IF NOT EXISTS anytime_total INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS anytime_completed INTEGER DEFAULT 0;

-- Fix 5A: Add suggested_time to checklist_items (if not already present)
ALTER TABLE checklist_items
  ADD COLUMN IF NOT EXISTS suggested_time TEXT;

-- Fix 5B: Add note to checklist_daily (if not already present)
ALTER TABLE checklist_daily
  ADD COLUMN IF NOT EXISTS note TEXT;
