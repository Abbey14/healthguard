-- ============================================
-- PHASE 5A: DIARY REDESIGN — Multi-Category Logging
-- ============================================

-- ============================================
-- DIARY CUSTOM MEALS / DRINKS (must be created first — referenced by FKs)
-- ============================================
CREATE TABLE IF NOT EXISTS diary_custom_meals (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,

  name TEXT NOT NULL,
  meal_type TEXT NOT NULL CHECK (meal_type IN ('meal', 'drink', 'snack')),
  category TEXT DEFAULT 'anytime' CHECK (category IN ('breakfast', 'lunch', 'dinner', 'snack', 'anytime')),
  icon TEXT,

  ingredients JSONB NOT NULL DEFAULT '[]',

  total_calories REAL,
  total_protein_g REAL,
  total_carbs_g REAL,
  total_fat_g REAL,
  total_fiber_g REAL,

  confidence REAL DEFAULT 50,

  times_used INTEGER DEFAULT 0,
  last_used_at TIMESTAMPTZ,

  ai_conversation JSONB,

  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE(profile_id, name)
);

-- ============================================
-- DIARY FOOD ENTRIES
-- ============================================
CREATE TABLE IF NOT EXISTS diary_food_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  entry_date DATE NOT NULL,

  meal_slot TEXT NOT NULL CHECK (meal_slot IN ('breakfast', 'lunch', 'dinner', 'snack')),

  food_name TEXT NOT NULL,
  quantity TEXT,

  calories REAL,
  protein_g REAL,
  carbs_g REAL,
  fat_g REAL,
  fiber_g REAL,

  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'quick_log', 'custom_meal', 'photo')),
  custom_meal_id UUID REFERENCES diary_custom_meals(id) ON DELETE SET NULL,
  confidence REAL,

  logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes TEXT,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- DIARY DRINK ENTRIES
-- ============================================
CREATE TABLE IF NOT EXISTS diary_drink_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  entry_date DATE NOT NULL,

  drink_type TEXT NOT NULL,
  drink_name TEXT,
  quantity_ml REAL,
  quantity_unit TEXT DEFAULT 'glass',
  quantity_count REAL DEFAULT 1,

  calories REAL,
  sugar_g REAL,

  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'quick_log', 'custom_drink')),
  custom_meal_id UUID REFERENCES diary_custom_meals(id) ON DELETE SET NULL,

  logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- DIARY SUPPLEMENT ENTRIES
-- ============================================
CREATE TABLE IF NOT EXISTS diary_supplement_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  entry_date DATE NOT NULL,

  supplement_name TEXT NOT NULL,
  brand TEXT,
  dosage TEXT,
  time_of_day TEXT DEFAULT 'morning' CHECK (time_of_day IN ('morning', 'afternoon', 'evening', 'night')),

  taken BOOLEAN NOT NULL DEFAULT true,

  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'quick_log')),

  logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE(profile_id, entry_date, supplement_name, time_of_day)
);

-- ============================================
-- DIARY EXERCISE ENTRIES
-- ============================================
CREATE TABLE IF NOT EXISTS diary_exercise_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  entry_date DATE NOT NULL,

  exercise_type TEXT NOT NULL,
  exercise_name TEXT,
  duration_minutes INTEGER,
  intensity TEXT DEFAULT 'moderate' CHECK (intensity IN ('light', 'moderate', 'intense')),

  calories_burned REAL,
  distance_km REAL,
  steps INTEGER,

  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'quick_log', 'samsung_health')),
  samsung_exercise_id UUID,

  logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  notes TEXT,

  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- DIARY HEALTH LOG
-- ============================================
CREATE TABLE IF NOT EXISTS diary_health_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,
  entry_date DATE NOT NULL,

  symptom TEXT NOT NULL,
  severity TEXT DEFAULT 'mild' CHECK (severity IN ('mild', 'moderate', 'severe')),
  body_area TEXT,

  started_at TEXT,
  duration TEXT,

  possible_trigger TEXT,
  notes TEXT,

  source TEXT NOT NULL DEFAULT 'manual' CHECK (source IN ('manual', 'quick_log')),

  logged_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- RLS POLICIES
-- ============================================
ALTER TABLE diary_custom_meals ENABLE ROW LEVEL SECURITY;
ALTER TABLE diary_food_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE diary_drink_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE diary_supplement_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE diary_exercise_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE diary_health_log ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own custom meals" ON diary_custom_meals
  FOR ALL USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));

CREATE POLICY "Users manage own food entries" ON diary_food_entries
  FOR ALL USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));

CREATE POLICY "Users manage own drink entries" ON diary_drink_entries
  FOR ALL USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));

CREATE POLICY "Users manage own supplement entries" ON diary_supplement_entries
  FOR ALL USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));

CREATE POLICY "Users manage own exercise entries" ON diary_exercise_entries
  FOR ALL USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));

CREATE POLICY "Users manage own health log" ON diary_health_log
  FOR ALL USING (profile_id IN (SELECT id FROM health_profiles WHERE auth_user_id = auth.uid()));

-- ============================================
-- INDEXES
-- ============================================
CREATE INDEX idx_food_entries_profile_date ON diary_food_entries(profile_id, entry_date DESC);
CREATE INDEX idx_drink_entries_profile_date ON diary_drink_entries(profile_id, entry_date DESC);
CREATE INDEX idx_supplement_entries_profile_date ON diary_supplement_entries(profile_id, entry_date DESC);
CREATE INDEX idx_exercise_entries_profile_date ON diary_exercise_entries(profile_id, entry_date DESC);
CREATE INDEX idx_health_log_profile_date ON diary_health_log(profile_id, entry_date DESC);
CREATE INDEX idx_custom_meals_profile ON diary_custom_meals(profile_id, is_active);
