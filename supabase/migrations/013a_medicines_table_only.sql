-- 013a: Create medicines table structure (without seed data)
-- Run this first, then run 013b for seed data

CREATE TABLE IF NOT EXISTS medicines (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_name TEXT NOT NULL,
  manufacturer TEXT,
  generic_composition JSONB NOT NULL DEFAULT '[]'::jsonb,
  drug_class TEXT,
  drug_category TEXT DEFAULT 'other',
  medication_type TEXT DEFAULT 'medication',
  dosage_forms TEXT[] DEFAULT '{}',
  available_strengths TEXT[] DEFAULT '{}',
  route TEXT DEFAULT 'oral',
  common_usage TEXT,
  mechanism TEXT,
  common_side_effects TEXT[] DEFAULT '{}',
  serious_side_effects TEXT[] DEFAULT '{}',
  contraindications TEXT[] DEFAULT '{}',
  food_interactions TEXT,
  drug_interactions JSONB DEFAULT '[]'::jsonb,
  lab_effects JSONB DEFAULT '{}'::jsonb,
  is_otc BOOLEAN DEFAULT false,
  is_supplement BOOLEAN DEFAULT false,
  prescription_required BOOLEAN DEFAULT true,
  typical_dosage_adult TEXT,
  max_daily_dose TEXT,
  pregnancy_category TEXT,
  storage_instructions TEXT,
  aliases TEXT[] DEFAULT '{}',
  contributed_by_user BOOLEAN DEFAULT false,
  verified BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_medicines_brand_name ON medicines (LOWER(brand_name));
CREATE INDEX IF NOT EXISTS idx_medicines_category ON medicines (drug_category);
CREATE INDEX IF NOT EXISTS idx_medicines_composition ON medicines USING GIN (generic_composition);
CREATE INDEX IF NOT EXISTS idx_medicines_aliases ON medicines USING GIN (aliases);
CREATE INDEX IF NOT EXISTS idx_medicines_type ON medicines (medication_type);
CREATE INDEX IF NOT EXISTS idx_medicines_brand_tsvector ON medicines USING GIN (to_tsvector('english', brand_name));

-- Search function
CREATE OR REPLACE FUNCTION search_medicines(search_term TEXT, result_limit INT DEFAULT 20)
RETURNS SETOF medicines
LANGUAGE plpgsql
AS $$
BEGIN
  RETURN QUERY
  SELECT DISTINCT m.*
  FROM medicines m
  WHERE
    m.brand_name ILIKE '%' || search_term || '%'
    OR EXISTS (
      SELECT 1 FROM jsonb_array_elements(m.generic_composition) AS comp
      WHERE comp->>'salt' ILIKE '%' || search_term || '%'
    )
    OR EXISTS (
      SELECT 1 FROM unnest(m.aliases) AS alias
      WHERE alias ILIKE '%' || search_term || '%'
    )
  ORDER BY
    CASE WHEN LOWER(m.brand_name) = LOWER(search_term) THEN 0
         WHEN LOWER(m.brand_name) LIKE LOWER(search_term) || '%' THEN 1
         ELSE 2
    END,
    m.brand_name
  LIMIT result_limit;
END;
$$;

-- RLS
ALTER TABLE medicines ENABLE ROW LEVEL SECURITY;

CREATE POLICY "medicines_select_all" ON medicines
  FOR SELECT USING (true);

CREATE POLICY "medicines_insert_service" ON medicines
  FOR INSERT WITH CHECK (true);

CREATE POLICY "medicines_update_service" ON medicines
  FOR UPDATE USING (true);
