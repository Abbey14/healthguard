-- ============================================
-- Migration 038: Quick-Tap Diary Patterns
-- Learned pattern buttons for one-tap logging
-- ============================================

-- -------------------------------------------
-- Table: quick_tap_patterns
-- Stores learned and manual quick-tap buttons
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS quick_tap_patterns (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE NOT NULL,
  profile_id UUID NOT NULL REFERENCES health_profiles(id) ON DELETE CASCADE,

  -- Display
  label TEXT NOT NULL,               -- "Poha + Chai breakfast"
  emoji TEXT DEFAULT '🍽',           -- Display emoji
  category TEXT NOT NULL DEFAULT 'meal' CHECK (
    category IN ('meal', 'snack', 'beverage', 'activity', 'sleep', 'symptom', 'medication', 'mood', 'custom')
  ),
  time_of_day TEXT DEFAULT 'anytime' CHECK (
    time_of_day IN ('morning', 'afternoon', 'evening', 'night', 'anytime')
  ),

  -- Pre-computed diary text (what gets saved to lifestyle_diary.raw_text)
  diary_text TEXT NOT NULL,          -- "Had poha and chai for breakfast"

  -- Pre-computed extracted data (skip AI extraction when tapped)
  extracted_data JSONB DEFAULT NULL,

  -- Learning metadata
  source TEXT DEFAULT 'manual' CHECK (source IN ('manual', 'ai_learned', 'entry_saved')),
  frequency INTEGER DEFAULT 1,       -- How often this pattern was detected
  last_used_at TIMESTAMPTZ,
  is_active BOOLEAN DEFAULT true,
  sort_order INTEGER DEFAULT 0,

  -- Timestamps
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE quick_tap_patterns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own quick-tap patterns"
  ON quick_tap_patterns FOR ALL
  USING (auth.uid() = user_id);

CREATE INDEX idx_quick_tap_user ON quick_tap_patterns(user_id, profile_id);
CREATE INDEX idx_quick_tap_active ON quick_tap_patterns(user_id, profile_id, is_active) WHERE is_active = true;
CREATE INDEX idx_quick_tap_time ON quick_tap_patterns(user_id, profile_id, time_of_day) WHERE is_active = true;

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_quick_tap_patterns_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_quick_tap_patterns_updated_at
  BEFORE UPDATE ON quick_tap_patterns
  FOR EACH ROW EXECUTE FUNCTION update_quick_tap_patterns_updated_at();
