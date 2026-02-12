-- ============================================
-- HealthGuard: Health Profile Tables
-- Run this in Supabase SQL Editor
-- ============================================

-- 1. User Profiles (basic info + wizard state)
CREATE TABLE IF NOT EXISTS user_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT,
  date_of_birth DATE,
  sex TEXT CHECK (sex IN ('male', 'female', 'other')),
  blood_type TEXT CHECK (blood_type IN ('A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-', 'unknown')),
  height_cm NUMERIC(5,1),
  weight_kg NUMERIC(5,1),
  waist_cm NUMERIC(5,1),
  bmi NUMERIC(4,1),
  wizard_current_step INTEGER DEFAULT 1,
  wizard_completed BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

-- 2. Medical History
CREATE TABLE IF NOT EXISTS medical_conditions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  condition_name TEXT NOT NULL,
  is_custom BOOLEAN DEFAULT FALSE,
  diagnosed_year INTEGER,
  notes TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Surgical History
CREATE TABLE IF NOT EXISTS surgical_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  surgery_name TEXT NOT NULL,
  surgery_year INTEGER,
  hospital TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Family History
CREATE TABLE IF NOT EXISTS family_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  relation TEXT NOT NULL,
  is_alive BOOLEAN DEFAULT TRUE,
  age_of_death INTEGER,
  cause_of_death TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS family_conditions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  family_member_id UUID NOT NULL REFERENCES family_members(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  condition_name TEXT NOT NULL,
  age_of_onset INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 5. Lifestyle Assessment
CREATE TABLE IF NOT EXISTS lifestyle (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  diet_type TEXT,
  meals_per_day INTEGER,
  water_intake_liters NUMERIC(3,1),
  smoking_status TEXT CHECK (smoking_status IN ('never', 'former', 'current', 'occasional')),
  cigarettes_per_day INTEGER,
  alcohol_status TEXT CHECK (alcohol_status IN ('never', 'occasional', 'moderate', 'heavy')),
  drinks_per_week INTEGER,
  tobacco_chewing TEXT CHECK (tobacco_chewing IN ('never', 'former', 'current', 'occasional')),
  exercise_frequency TEXT CHECK (exercise_frequency IN ('none', '1-2_weekly', '3-4_weekly', '5+_weekly', 'daily')),
  exercise_type TEXT,
  exercise_duration_minutes INTEGER,
  sleep_hours NUMERIC(3,1),
  sleep_quality TEXT CHECK (sleep_quality IN ('poor', 'fair', 'good', 'excellent')),
  stress_level TEXT CHECK (stress_level IN ('low', 'moderate', 'high', 'very_high')),
  occupation TEXT,
  screen_time_hours NUMERIC(3,1),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

-- 6. Women's Health
CREATE TABLE IF NOT EXISTS womens_health (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  menarche_age INTEGER,
  cycle_regular BOOLEAN,
  cycle_length_days INTEGER,
  last_period_date DATE,
  pregnancies INTEGER DEFAULT 0,
  live_births INTEGER DEFAULT 0,
  miscarriages INTEGER DEFAULT 0,
  abortions INTEGER DEFAULT 0,
  menopause_status TEXT CHECK (menopause_status IN ('pre', 'peri', 'post', 'not_applicable')),
  menopause_age INTEGER,
  contraception_method TEXT,
  hrt BOOLEAN DEFAULT FALSE,
  last_pap_smear DATE,
  last_mammogram DATE,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id)
);

-- 7. Current Medications
CREATE TABLE IF NOT EXISTS medications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  medication_name TEXT NOT NULL,
  dosage TEXT,
  frequency TEXT,
  purpose TEXT,
  start_date DATE,
  prescribing_doctor TEXT,
  is_active BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 8. Allergies
CREATE TABLE IF NOT EXISTS allergies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  allergen TEXT NOT NULL,
  allergy_type TEXT CHECK (allergy_type IN ('drug', 'food', 'environmental', 'other')),
  severity TEXT CHECK (severity IN ('mild', 'moderate', 'severe', 'life_threatening')),
  reaction TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- Enable Row Level Security on all tables
-- ============================================

ALTER TABLE user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE medical_conditions ENABLE ROW LEVEL SECURITY;
ALTER TABLE surgical_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE family_conditions ENABLE ROW LEVEL SECURITY;
ALTER TABLE lifestyle ENABLE ROW LEVEL SECURITY;
ALTER TABLE womens_health ENABLE ROW LEVEL SECURITY;
ALTER TABLE medications ENABLE ROW LEVEL SECURITY;
ALTER TABLE allergies ENABLE ROW LEVEL SECURITY;

-- ============================================
-- RLS Policies: Users can only access their own data
-- ============================================

-- user_profiles
CREATE POLICY "Users can view own profile" ON user_profiles FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own profile" ON user_profiles FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own profile" ON user_profiles FOR UPDATE USING (auth.uid() = user_id);

-- medical_conditions
CREATE POLICY "Users can view own conditions" ON medical_conditions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own conditions" ON medical_conditions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own conditions" ON medical_conditions FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own conditions" ON medical_conditions FOR DELETE USING (auth.uid() = user_id);

-- surgical_history
CREATE POLICY "Users can view own surgeries" ON surgical_history FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own surgeries" ON surgical_history FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own surgeries" ON surgical_history FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own surgeries" ON surgical_history FOR DELETE USING (auth.uid() = user_id);

-- family_members
CREATE POLICY "Users can view own family" ON family_members FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own family" ON family_members FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own family" ON family_members FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own family" ON family_members FOR DELETE USING (auth.uid() = user_id);

-- family_conditions
CREATE POLICY "Users can view own family conditions" ON family_conditions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own family conditions" ON family_conditions FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own family conditions" ON family_conditions FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own family conditions" ON family_conditions FOR DELETE USING (auth.uid() = user_id);

-- lifestyle
CREATE POLICY "Users can view own lifestyle" ON lifestyle FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own lifestyle" ON lifestyle FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own lifestyle" ON lifestyle FOR UPDATE USING (auth.uid() = user_id);

-- womens_health
CREATE POLICY "Users can view own womens health" ON womens_health FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own womens health" ON womens_health FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own womens health" ON womens_health FOR UPDATE USING (auth.uid() = user_id);

-- medications
CREATE POLICY "Users can view own medications" ON medications FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own medications" ON medications FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own medications" ON medications FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own medications" ON medications FOR DELETE USING (auth.uid() = user_id);

-- allergies
CREATE POLICY "Users can view own allergies" ON allergies FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own allergies" ON allergies FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own allergies" ON allergies FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own allergies" ON allergies FOR DELETE USING (auth.uid() = user_id);

-- ============================================
-- Updated_at trigger function
-- ============================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_user_profiles_updated_at BEFORE UPDATE ON user_profiles FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_lifestyle_updated_at BEFORE UPDATE ON lifestyle FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
CREATE TRIGGER update_womens_health_updated_at BEFORE UPDATE ON womens_health FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
