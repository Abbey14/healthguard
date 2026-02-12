-- ============================================
-- Migration 024: Daily Action Checklist
-- Checklist items generated from treatment plans,
-- daily check-offs, and adherence tracking
-- ============================================

-- -------------------------------------------
-- 1. Table: checklist_items
-- Template items (from treatment plan or custom)
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS checklist_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  treatment_plan_id UUID REFERENCES treatment_plans(id) ON DELETE SET NULL,

  title TEXT NOT NULL,
  description TEXT,
  category TEXT NOT NULL CHECK (category IN ('supplement', 'medication', 'lifestyle', 'diet', 'exercise', 'sleep', 'custom')),
  time_slot TEXT NOT NULL CHECK (time_slot IN ('morning', 'midday', 'evening', 'night', 'anytime')),
  suggested_time TIME,

  source TEXT DEFAULT 'treatment_plan' CHECK (source IN ('treatment_plan', 'custom')),
  source_finding TEXT,
  source_item_type TEXT,

  icon TEXT,
  sort_order INTEGER DEFAULT 0,
  is_active BOOLEAN DEFAULT true,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE checklist_items ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own checklist items"
  ON checklist_items FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX idx_checklist_items_user ON checklist_items(user_id, is_active);

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_checklist_items_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_checklist_items_updated_at
  BEFORE UPDATE ON checklist_items
  FOR EACH ROW EXECUTE FUNCTION update_checklist_items_updated_at();


-- -------------------------------------------
-- 2. Table: checklist_daily
-- Daily check-offs for each item
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS checklist_daily (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  item_id UUID REFERENCES checklist_items(id) ON DELETE CASCADE NOT NULL,
  date DATE NOT NULL DEFAULT CURRENT_DATE,

  is_completed BOOLEAN DEFAULT false,
  completed_at TIMESTAMPTZ,
  note TEXT,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(item_id, date)
);

ALTER TABLE checklist_daily ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own daily checks"
  ON checklist_daily FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX idx_checklist_daily_user_date ON checklist_daily(user_id, date DESC);
CREATE INDEX idx_checklist_daily_item ON checklist_daily(item_id, date DESC);


-- -------------------------------------------
-- 3. Table: checklist_adherence
-- Aggregated adherence summary per day
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS checklist_adherence (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  date DATE NOT NULL,

  total_items INTEGER DEFAULT 0,
  completed_items INTEGER DEFAULT 0,
  adherence_pct NUMERIC DEFAULT 0,

  -- Category breakdowns
  supplement_total INTEGER DEFAULT 0,
  supplement_completed INTEGER DEFAULT 0,
  lifestyle_total INTEGER DEFAULT 0,
  lifestyle_completed INTEGER DEFAULT 0,
  exercise_total INTEGER DEFAULT 0,
  exercise_completed INTEGER DEFAULT 0,
  diet_total INTEGER DEFAULT 0,
  diet_completed INTEGER DEFAULT 0,
  sleep_total INTEGER DEFAULT 0,
  sleep_completed INTEGER DEFAULT 0,

  -- Time slot breakdowns
  morning_total INTEGER DEFAULT 0,
  morning_completed INTEGER DEFAULT 0,
  midday_total INTEGER DEFAULT 0,
  midday_completed INTEGER DEFAULT 0,
  evening_total INTEGER DEFAULT 0,
  evening_completed INTEGER DEFAULT 0,
  night_total INTEGER DEFAULT 0,
  night_completed INTEGER DEFAULT 0,

  streak_days INTEGER DEFAULT 0,
  computed_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE(user_id, date)
);

ALTER TABLE checklist_adherence ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own adherence"
  ON checklist_adherence FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX idx_adherence_user_date ON checklist_adherence(user_id, date DESC);
