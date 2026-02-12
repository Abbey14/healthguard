-- ============================
-- 028: User Settings & API Keys
-- ============================

-- User-level settings and preferences
-- Profile data lives in user_profiles (migration 001) — not duplicated here
CREATE TABLE IF NOT EXISTS user_settings (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users NOT NULL UNIQUE,

  -- Voice preferences
  voice_language TEXT DEFAULT 'en' CHECK (voice_language IN ('en', 'hi', 'hinglish')),
  tts_voice_id TEXT,
  tts_speed NUMERIC DEFAULT 1.0,
  stt_language TEXT DEFAULT 'en',

  -- Dashboard preferences
  dashboard_widgets JSONB DEFAULT '{
    "show_wearable": true,
    "show_body_comp": true,
    "show_diary": true,
    "show_checklist": true,
    "show_health_trends": true,
    "show_quick_snap": true,
    "show_recent_activity": true
  }'::jsonb,

  -- Diary preferences
  diary_default_input TEXT DEFAULT 'text' CHECK (diary_default_input IN ('text', 'voice', 'photo')),
  diary_reminder_time TEXT,

  -- Notification preferences (future)
  notifications_enabled BOOLEAN DEFAULT true,
  checklist_reminder_times JSONB DEFAULT '["08:00", "13:00", "20:00"]'::jsonb,

  -- Unit preferences
  units_weight TEXT DEFAULT 'kg' CHECK (units_weight IN ('kg', 'lbs')),
  units_height TEXT DEFAULT 'cm' CHECK (units_height IN ('cm', 'ft_in')),

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE user_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own settings" ON user_settings
  FOR ALL USING (auth.uid() = user_id);

CREATE TRIGGER update_user_settings_timestamp
  BEFORE UPDATE ON user_settings
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

CREATE INDEX idx_user_settings_user ON user_settings(user_id);


-- API keys stored per user
-- Allows per-user keys with fallback to system env vars
CREATE TABLE IF NOT EXISTS user_api_keys (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users NOT NULL,

  key_name TEXT NOT NULL CHECK (key_name IN ('openrouter', 'deepgram', 'elevenlabs')),
  key_value TEXT NOT NULL,

  is_active BOOLEAN DEFAULT true,
  last_tested_at TIMESTAMPTZ,
  last_test_result TEXT CHECK (last_test_result IN ('success', 'failed', 'untested')),
  last_test_error TEXT,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE(user_id, key_name)
);

ALTER TABLE user_api_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own API keys" ON user_api_keys
  FOR ALL USING (auth.uid() = user_id);

CREATE INDEX idx_api_keys_user ON user_api_keys(user_id);

CREATE TRIGGER update_user_api_keys_timestamp
  BEFORE UPDATE ON user_api_keys
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
