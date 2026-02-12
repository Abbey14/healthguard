-- =====================================================================
-- Migration 014: Link medications_tracker to medicines reference database
-- Adds medicine_id FK column so user medications can reference the
-- shared medicine database for salt-level data, interactions, lab effects
-- =====================================================================

-- Add medicine reference link to medications_tracker
ALTER TABLE medications_tracker
  ADD COLUMN IF NOT EXISTS medicine_id UUID REFERENCES medicines(id) ON DELETE SET NULL;

-- Index for the FK (speeds up joins and lookups)
CREATE INDEX IF NOT EXISTS idx_medications_tracker_medicine_id ON medications_tracker(medicine_id);

-- Comment for documentation
COMMENT ON COLUMN medications_tracker.medicine_id IS 'Optional reference to the medicines database for enriched data (salt composition, interactions, lab effects). NULL for manually entered medications not yet linked to the database.';
