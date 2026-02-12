-- =====================================================================
-- Migration 021: Body Composition Module
-- Creates body_composition table + body_comp_references with Indian ranges
-- =====================================================================

-- =====================================================================
-- 1. Body Composition measurements table
-- =====================================================================

CREATE TABLE IF NOT EXISTS body_composition (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- When and how
  measured_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  source TEXT NOT NULL DEFAULT 'manual'
    CHECK (source IN ('manual', 'photo_scan', 'fitdays', 'inbody', 'tanita', 'omron')),
  device_model TEXT,

  -- Core metrics (all devices)
  weight_kg NUMERIC(5,1),
  height_cm NUMERIC(5,1),
  bmi NUMERIC(4,1),
  body_fat_percent NUMERIC(4,1),
  visceral_fat_level INTEGER,
  muscle_mass_kg NUMERIC(5,2),
  fat_free_body_weight NUMERIC(5,2),
  basal_metabolic_rate INTEGER,
  body_age INTEGER,
  score INTEGER,
  body_type TEXT,
  smi NUMERIC(4,2),
  waist_hip_ratio NUMERIC(4,3),

  -- Fitdays-specific fields (nullable for other devices)
  body_water_percent NUMERIC(4,1),
  bone_mass_kg NUMERIC(4,2),
  metabolic_age INTEGER,
  protein_percent NUMERIC(4,1),
  subcutaneous_fat_percent NUMERIC(4,1),

  -- Segmental analysis (rich structure with rating)
  -- Shape: { left_arm: { mass: number, pct_of_standard: number, rating: string }, ... }
  segmental_lean JSONB,
  segmental_fat JSONB,

  -- Composite data objects
  weight_control JSONB,       -- { target_weight, weight_change, fat_change, muscle_change }
  body_balance JSONB,         -- { upper, lower, upper_lower }
  impedance_data JSONB,       -- bioelectrical impedance raw values
  historical_readings JSONB,  -- trend data from printout [{ date, weight, body_fat, muscle_mass }]

  -- Meta
  notes TEXT,
  photo_url TEXT,
  raw_scan_data JSONB,

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE body_composition ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own body_composition"
  ON body_composition FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own body_composition"
  ON body_composition FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own body_composition"
  ON body_composition FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own body_composition"
  ON body_composition FOR DELETE USING (auth.uid() = user_id);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_body_composition_user ON body_composition(user_id);
CREATE INDEX IF NOT EXISTS idx_body_composition_user_date ON body_composition(user_id, measured_at DESC);

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_body_composition_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_body_composition_updated_at
  BEFORE UPDATE ON body_composition
  FOR EACH ROW EXECUTE FUNCTION update_body_composition_updated_at();


-- =====================================================================
-- 2. Body Composition Reference Ranges (shared data — no RLS)
-- =====================================================================

CREATE TABLE IF NOT EXISTS body_comp_references (
  id SERIAL PRIMARY KEY,
  metric TEXT NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('male', 'female')),
  age_min INTEGER NOT NULL,
  age_max INTEGER NOT NULL,
  low NUMERIC,
  normal_low NUMERIC NOT NULL,
  normal_high NUMERIC NOT NULL,
  high NUMERIC,
  unit TEXT NOT NULL,
  population TEXT NOT NULL DEFAULT 'indian',
  source_reference TEXT
);

CREATE INDEX IF NOT EXISTS idx_body_comp_ref_lookup
  ON body_comp_references(metric, gender, age_min, age_max);


-- =====================================================================
-- 3. Seed Indian-specific reference ranges
-- =====================================================================

INSERT INTO body_comp_references (metric, gender, age_min, age_max, low, normal_low, normal_high, high, unit, population, source_reference) VALUES

-- BMI (WHO Asia-Pacific cutoffs — lower thresholds for Asian populations)
('bmi', 'male', 18, 29, 16.0, 18.5, 22.9, 25.0, 'kg/m2', 'indian', 'WHO Asia-Pacific BMI Classification 2004'),
('bmi', 'male', 30, 39, 16.0, 18.5, 22.9, 25.0, 'kg/m2', 'indian', 'WHO Asia-Pacific BMI Classification 2004'),
('bmi', 'male', 40, 49, 16.0, 18.5, 22.9, 25.0, 'kg/m2', 'indian', 'WHO Asia-Pacific BMI Classification 2004'),
('bmi', 'male', 50, 59, 16.0, 18.5, 22.9, 25.0, 'kg/m2', 'indian', 'WHO Asia-Pacific BMI Classification 2004'),
('bmi', 'male', 60, 99, 16.0, 18.5, 22.9, 25.0, 'kg/m2', 'indian', 'WHO Asia-Pacific BMI Classification 2004'),
('bmi', 'female', 18, 29, 16.0, 18.5, 22.9, 25.0, 'kg/m2', 'indian', 'WHO Asia-Pacific BMI Classification 2004'),
('bmi', 'female', 30, 39, 16.0, 18.5, 22.9, 25.0, 'kg/m2', 'indian', 'WHO Asia-Pacific BMI Classification 2004'),
('bmi', 'female', 40, 49, 16.0, 18.5, 22.9, 25.0, 'kg/m2', 'indian', 'WHO Asia-Pacific BMI Classification 2004'),
('bmi', 'female', 50, 59, 16.0, 18.5, 22.9, 25.0, 'kg/m2', 'indian', 'WHO Asia-Pacific BMI Classification 2004'),
('bmi', 'female', 60, 99, 16.0, 18.5, 22.9, 25.0, 'kg/m2', 'indian', 'WHO Asia-Pacific BMI Classification 2004'),

-- Body Fat % (by gender and age brackets)
('body_fat_percent', 'male', 18, 29, 6.0, 10.0, 20.0, 25.0, '%', 'indian', 'Tanita Reference Ranges for Asian Populations'),
('body_fat_percent', 'male', 30, 39, 6.0, 11.0, 21.0, 26.0, '%', 'indian', 'Tanita Reference Ranges for Asian Populations'),
('body_fat_percent', 'male', 40, 49, 6.0, 12.0, 22.0, 27.0, '%', 'indian', 'Tanita Reference Ranges for Asian Populations'),
('body_fat_percent', 'male', 50, 59, 6.0, 13.0, 23.0, 28.0, '%', 'indian', 'Tanita Reference Ranges for Asian Populations'),
('body_fat_percent', 'male', 60, 99, 6.0, 13.0, 25.0, 30.0, '%', 'indian', 'Tanita Reference Ranges for Asian Populations'),
('body_fat_percent', 'female', 18, 29, 14.0, 20.0, 30.0, 35.0, '%', 'indian', 'Tanita Reference Ranges for Asian Populations'),
('body_fat_percent', 'female', 30, 39, 14.0, 21.0, 31.0, 36.0, '%', 'indian', 'Tanita Reference Ranges for Asian Populations'),
('body_fat_percent', 'female', 40, 49, 14.0, 22.0, 33.0, 38.0, '%', 'indian', 'Tanita Reference Ranges for Asian Populations'),
('body_fat_percent', 'female', 50, 59, 14.0, 23.0, 34.0, 39.0, '%', 'indian', 'Tanita Reference Ranges for Asian Populations'),
('body_fat_percent', 'female', 60, 99, 14.0, 24.0, 36.0, 40.0, '%', 'indian', 'Tanita Reference Ranges for Asian Populations'),

-- Visceral Fat Level (same for both genders, all ages)
('visceral_fat_level', 'male', 18, 99, NULL, 1, 9, 14, 'level', 'indian', 'Tanita/Omron Visceral Fat Scale'),
('visceral_fat_level', 'female', 18, 99, NULL, 1, 9, 14, 'level', 'indian', 'Tanita/Omron Visceral Fat Scale'),

-- SMI - Skeletal Muscle Index (Asian Working Group for Sarcopenia cutoffs)
('smi', 'male', 18, 39, 5.5, 7.0, 10.0, NULL, 'kg/m2', 'indian', 'Asian Working Group for Sarcopenia (AWGS) 2019'),
('smi', 'male', 40, 59, 5.5, 7.0, 10.0, NULL, 'kg/m2', 'indian', 'Asian Working Group for Sarcopenia (AWGS) 2019'),
('smi', 'male', 60, 99, 5.5, 7.0, 9.5, NULL, 'kg/m2', 'indian', 'Asian Working Group for Sarcopenia (AWGS) 2019'),
('smi', 'female', 18, 39, 4.0, 5.7, 8.0, NULL, 'kg/m2', 'indian', 'Asian Working Group for Sarcopenia (AWGS) 2019'),
('smi', 'female', 40, 59, 4.0, 5.7, 8.0, NULL, 'kg/m2', 'indian', 'Asian Working Group for Sarcopenia (AWGS) 2019'),
('smi', 'female', 60, 99, 4.0, 5.7, 7.5, NULL, 'kg/m2', 'indian', 'Asian Working Group for Sarcopenia (AWGS) 2019'),

-- Waist-Hip Ratio (WHO thresholds)
('waist_hip_ratio', 'male', 18, 99, NULL, 0.70, 0.90, 0.95, 'ratio', 'indian', 'WHO Waist-Hip Ratio Guidelines'),
('waist_hip_ratio', 'female', 18, 99, NULL, 0.70, 0.85, 0.90, 'ratio', 'indian', 'WHO Waist-Hip Ratio Guidelines'),

-- Body Water % (Fitdays/Tanita ranges)
('body_water_percent', 'male', 18, 99, 45.0, 50.0, 65.0, 70.0, '%', 'indian', 'Tanita Body Water Reference'),
('body_water_percent', 'female', 18, 99, 40.0, 45.0, 60.0, 65.0, '%', 'indian', 'Tanita Body Water Reference'),

-- Bone Mass (Fitdays/Tanita ranges — weight-dependent, using average)
('bone_mass_kg', 'male', 18, 99, 2.0, 2.5, 3.5, 4.0, 'kg', 'indian', 'Tanita Bone Mass Reference'),
('bone_mass_kg', 'female', 18, 99, 1.5, 1.8, 2.5, 3.0, 'kg', 'indian', 'Tanita Bone Mass Reference'),

-- Protein % (Fitdays)
('protein_percent', 'male', 18, 99, 14.0, 16.0, 20.0, 22.0, '%', 'indian', 'Fitdays/InBody Protein Reference'),
('protein_percent', 'female', 18, 99, 13.0, 15.0, 19.0, 21.0, '%', 'indian', 'Fitdays/InBody Protein Reference'),

-- Subcutaneous Fat % (Fitdays)
('subcutaneous_fat_percent', 'male', 18, 39, 5.0, 8.0, 20.0, 25.0, '%', 'indian', 'Fitdays Subcutaneous Fat Reference'),
('subcutaneous_fat_percent', 'male', 40, 59, 5.0, 8.0, 22.0, 28.0, '%', 'indian', 'Fitdays Subcutaneous Fat Reference'),
('subcutaneous_fat_percent', 'male', 60, 99, 5.0, 8.0, 24.0, 30.0, '%', 'indian', 'Fitdays Subcutaneous Fat Reference'),
('subcutaneous_fat_percent', 'female', 18, 39, 12.0, 18.0, 28.0, 33.0, '%', 'indian', 'Fitdays Subcutaneous Fat Reference'),
('subcutaneous_fat_percent', 'female', 40, 59, 12.0, 18.0, 30.0, 35.0, '%', 'indian', 'Fitdays Subcutaneous Fat Reference'),
('subcutaneous_fat_percent', 'female', 60, 99, 12.0, 18.0, 32.0, 38.0, '%', 'indian', 'Fitdays Subcutaneous Fat Reference'),

-- Muscle Mass (kg — approximate ranges by gender, adjusted for Indian population)
('muscle_mass_kg', 'male', 18, 39, 30.0, 36.0, 55.0, 60.0, 'kg', 'indian', 'ICMR Body Composition Guidelines'),
('muscle_mass_kg', 'male', 40, 59, 28.0, 34.0, 52.0, 58.0, 'kg', 'indian', 'ICMR Body Composition Guidelines'),
('muscle_mass_kg', 'male', 60, 99, 25.0, 30.0, 48.0, 54.0, 'kg', 'indian', 'ICMR Body Composition Guidelines'),
('muscle_mass_kg', 'female', 18, 39, 22.0, 26.0, 40.0, 45.0, 'kg', 'indian', 'ICMR Body Composition Guidelines'),
('muscle_mass_kg', 'female', 40, 59, 20.0, 24.0, 38.0, 43.0, 'kg', 'indian', 'ICMR Body Composition Guidelines'),
('muscle_mass_kg', 'female', 60, 99, 18.0, 22.0, 35.0, 40.0, 'kg', 'indian', 'ICMR Body Composition Guidelines'),

-- Basal Metabolic Rate (kcal — approximate ranges)
('basal_metabolic_rate', 'male', 18, 29, 1200, 1500, 1900, 2200, 'kcal', 'indian', 'ICMR BMR Reference'),
('basal_metabolic_rate', 'male', 30, 49, 1100, 1400, 1800, 2100, 'kcal', 'indian', 'ICMR BMR Reference'),
('basal_metabolic_rate', 'male', 50, 99, 1000, 1300, 1700, 2000, 'kcal', 'indian', 'ICMR BMR Reference'),
('basal_metabolic_rate', 'female', 18, 29, 1000, 1200, 1600, 1900, 'kcal', 'indian', 'ICMR BMR Reference'),
('basal_metabolic_rate', 'female', 30, 49, 900, 1100, 1500, 1800, 'kcal', 'indian', 'ICMR BMR Reference'),
('basal_metabolic_rate', 'female', 50, 99, 800, 1000, 1400, 1700, 'kcal', 'indian', 'ICMR BMR Reference');
