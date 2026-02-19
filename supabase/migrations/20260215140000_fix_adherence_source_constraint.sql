-- ============================
-- Fix medication_adherence source CHECK constraint
-- Add 'notification' as a valid source value
-- ============================

ALTER TABLE medication_adherence
  DROP CONSTRAINT IF EXISTS medication_adherence_source_check;

ALTER TABLE medication_adherence
  ADD CONSTRAINT medication_adherence_source_check
  CHECK (source IN ('manual', 'checklist', 'diary', 'auto', 'notification'));
