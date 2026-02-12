-- 017: Medicine Database Page + AI Enrichment + Drug Interaction Checker
-- Run this AFTER 016_medicines_self_growing.sql
-- Run in Supabase SQL Editor

-- ============================================================
-- PART 1: Self-Growing DB columns (from 016, repeated as IF NOT EXISTS)
-- ============================================================
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS scan_count INTEGER DEFAULT 0;
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'seed';
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS key_claims TEXT[] DEFAULT '{}';

-- ============================================================
-- PART 2: AI Enrichment columns
-- ============================================================
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS ai_enrichment JSONB;
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS ai_enriched_at TIMESTAMPTZ;
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS enrichment_sources TEXT[];

-- ============================================================
-- PART 3: Indexes for the Medicine Database page
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_medicines_scan_count ON medicines (scan_count DESC);
CREATE INDEX IF NOT EXISTS idx_medicines_source ON medicines (source);
CREATE INDEX IF NOT EXISTS idx_medicines_verified ON medicines (verified);
CREATE INDEX IF NOT EXISTS idx_medicines_medication_type ON medicines (medication_type);
CREATE INDEX IF NOT EXISTS idx_medicines_drug_category ON medicines (drug_category);
CREATE INDEX IF NOT EXISTS idx_medicines_created_at ON medicines (created_at DESC);

-- ============================================================
-- PART 4: Full-text search support (pg_trgm for fuzzy search)
-- ============================================================
-- Enable pg_trgm extension for fuzzy text search
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- GIN index for trigram search on brand_name
CREATE INDEX IF NOT EXISTS idx_medicines_brand_name_trgm
  ON medicines USING gin (brand_name gin_trgm_ops);

-- GIN index for trigram search on manufacturer
CREATE INDEX IF NOT EXISTS idx_medicines_manufacturer_trgm
  ON medicines USING gin (manufacturer gin_trgm_ops);

-- ============================================================
-- PART 5: Update existing seed data
-- ============================================================
UPDATE medicines SET source = 'seed' WHERE source IS NULL;
UPDATE medicines SET scan_count = 0 WHERE scan_count IS NULL;
UPDATE medicines SET key_claims = '{}' WHERE key_claims IS NULL;

-- ============================================================
-- PART 6: RLS Policies for medicines table
-- (Allow all authenticated users to read, only service_role to write)
-- ============================================================
-- Check if RLS is already enabled
DO $$
BEGIN
  -- Enable RLS if not already
  ALTER TABLE medicines ENABLE ROW LEVEL SECURITY;
EXCEPTION
  WHEN OTHERS THEN NULL;
END $$;

-- Read policy: all authenticated users can read all medicines
DROP POLICY IF EXISTS "Authenticated users can read medicines" ON medicines;
CREATE POLICY "Authenticated users can read medicines" ON medicines
  FOR SELECT TO authenticated
  USING (true);

-- Service role can do everything (for edge functions)
DROP POLICY IF EXISTS "Service role full access to medicines" ON medicines;
CREATE POLICY "Service role full access to medicines" ON medicines
  FOR ALL TO service_role
  USING (true)
  WITH CHECK (true);
