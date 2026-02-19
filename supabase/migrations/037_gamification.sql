-- ============================================
-- GAMIFICATION: Achievements, Streaks, Scores
-- ============================================

-- 1. User Achievements (badges earned)
CREATE TABLE IF NOT EXISTS user_achievements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  profile_id UUID NOT NULL REFERENCES health_profiles(id),

  badge_id TEXT NOT NULL,           -- unique badge identifier e.g. 'pill_perfect_7'
  badge_name TEXT NOT NULL,         -- display name e.g. 'Pill Perfect'
  badge_description TEXT NOT NULL,  -- e.g. '7-day medication streak'
  badge_icon TEXT NOT NULL,         -- emoji
  badge_category TEXT NOT NULL,     -- 'medication', 'diary', 'activity', 'general', 'milestone'
  badge_tier TEXT DEFAULT 'bronze' CHECK (badge_tier IN ('bronze', 'silver', 'gold', 'platinum')),

  earned_at TIMESTAMPTZ DEFAULT NOW(),
  notified BOOLEAN DEFAULT false,   -- whether user has been shown the celebration

  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_achievements_profile ON user_achievements(profile_id);
CREATE UNIQUE INDEX idx_achievements_unique ON user_achievements(profile_id, badge_id);

ALTER TABLE user_achievements ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own achievements"
  ON user_achievements FOR ALL
  USING (auth.uid() = user_id);

-- 2. Daily Health Scores
CREATE TABLE IF NOT EXISTS daily_health_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  profile_id UUID NOT NULL REFERENCES health_profiles(id),

  date DATE NOT NULL,
  total_score INTEGER NOT NULL,     -- 0-100

  -- Breakdown (individual scores)
  medication_score INTEGER DEFAULT 0,    -- max 25
  diary_score INTEGER DEFAULT 0,         -- max 15
  checklist_score INTEGER DEFAULT 0,     -- max 15
  activity_score INTEGER DEFAULT 0,      -- max 20
  sleep_score INTEGER DEFAULT 0,         -- max 20
  weight_score INTEGER DEFAULT 0,        -- max 5

  -- Raw data used for computation (for transparency)
  details JSONB,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_health_scores_profile ON daily_health_scores(profile_id, date DESC);
CREATE UNIQUE INDEX idx_health_scores_unique ON daily_health_scores(profile_id, date);

ALTER TABLE daily_health_scores ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own health scores"
  ON daily_health_scores FOR ALL
  USING (auth.uid() = user_id);

CREATE OR REPLACE TRIGGER set_daily_health_scores_updated_at
  BEFORE UPDATE ON daily_health_scores
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- 3. Streak tracking (cached, recomputed periodically)
CREATE TABLE IF NOT EXISTS user_streaks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  profile_id UUID NOT NULL REFERENCES health_profiles(id),

  streak_type TEXT NOT NULL,  -- 'medication', 'diary', 'checklist', 'activity', 'overall'
  current_streak INTEGER DEFAULT 0,
  longest_streak INTEGER DEFAULT 0,
  last_active_date DATE,      -- last date the streak was maintained
  streak_start_date DATE,     -- when current streak began

  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX idx_streaks_unique ON user_streaks(profile_id, streak_type);

ALTER TABLE user_streaks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can manage own streaks"
  ON user_streaks FOR ALL
  USING (auth.uid() = user_id);
