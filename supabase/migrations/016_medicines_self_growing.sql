-- 016: Self-Growing Medicine Knowledge Base
-- Adds scan_count, source, key_claims columns to medicines table
-- Run this in Supabase SQL Editor

-- Add scan tracking
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS scan_count INTEGER DEFAULT 0;

-- Add source tracking (seed = pre-loaded, ai_identified = auto-saved from AI scan, user_contributed = manual contribution)
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS source TEXT DEFAULT 'seed';

-- Add key claims array (e.g., "Vegan", "Sugar-free", "GMP Certified")
ALTER TABLE medicines ADD COLUMN IF NOT EXISTS key_claims TEXT[] DEFAULT '{}';

-- Index on scan_count for popularity-based sorting
CREATE INDEX IF NOT EXISTS idx_medicines_scan_count ON medicines (scan_count DESC);

-- Index on source for filtering
CREATE INDEX IF NOT EXISTS idx_medicines_source ON medicines (source);

-- Update existing seed data to have source = 'seed'
UPDATE medicines SET source = 'seed' WHERE source IS NULL;
