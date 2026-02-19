-- ============================================
-- 039: AI CONFIGURATION HUB
-- API Keys (multi-provider), Model Registry, Function Mapping, Usage Log
-- ============================================

-- 1. Extend user_api_keys to support multiple providers + status caching
-- Current structure: (user_id, key_name, key_value, is_active, last_tested_at, last_test_result, last_test_error)
-- We add google_ai and anthropic as new key_name options, plus balance tracking for openrouter

-- Add openrouter balance column if not exists (for caching balance info)
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_name = 'user_api_keys' AND column_name = 'balance') THEN
    ALTER TABLE user_api_keys ADD COLUMN balance NUMERIC(10,2);
  END IF;
END$$;

-- 2. User's selected models (enabled for use in the app)
CREATE TABLE IF NOT EXISTS user_selected_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),

  model_id TEXT NOT NULL,            -- "anthropic/claude-opus-4.6", "google/gemini-2.5-flash"
  model_name TEXT NOT NULL,          -- "Claude Opus 4.6"
  provider TEXT NOT NULL,            -- "anthropic", "google", "openai", "meta", "deepseek"
  provider_route TEXT NOT NULL,      -- "openrouter" or "google_ai" or "anthropic_direct"

  -- Pricing (per 1M tokens)
  cost_input_per_m NUMERIC(10,4),    -- e.g. 15.0000 ($15/M input tokens)
  cost_output_per_m NUMERIC(10,4),   -- e.g. 75.0000 ($75/M output tokens)

  -- Capabilities
  context_window INTEGER,            -- e.g. 200000
  supports_vision BOOLEAN DEFAULT false,
  supports_tools BOOLEAN DEFAULT false,

  -- Classification
  model_tier TEXT DEFAULT 'standard' CHECK (model_tier IN ('reasoning', 'standard', 'fast', 'vision')),

  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_selected_models_unique ON user_selected_models(user_id, model_id);
CREATE INDEX IF NOT EXISTS idx_selected_models_user ON user_selected_models(user_id, is_active);

ALTER TABLE user_selected_models ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "Users can manage own selected models"
    ON user_selected_models FOR ALL
    USING (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3. Function-to-model mapping (user assigns which model each AI function uses)
CREATE TABLE IF NOT EXISTS user_model_preferences (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),

  function_name TEXT NOT NULL,       -- 'report_analysis', 'diagnosis', 'health_chat', etc.
  model_id TEXT NOT NULL,            -- the model to use for this function
  provider_route TEXT NOT NULL,      -- 'openrouter' or 'google_ai' or 'anthropic_direct'

  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_model_prefs_unique ON user_model_preferences(user_id, function_name);

ALTER TABLE user_model_preferences ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "Users can manage own model preferences"
    ON user_model_preferences FOR ALL
    USING (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 4. Centralized AI usage log
CREATE TABLE IF NOT EXISTS ai_usage_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  profile_id UUID REFERENCES health_profiles(id),

  function_name TEXT NOT NULL,       -- 'diagnosis', 'health_chat', etc.
  model_id TEXT NOT NULL,            -- actual model used
  provider_route TEXT,               -- 'openrouter', 'google_ai', 'anthropic_direct'

  input_tokens INTEGER DEFAULT 0,
  output_tokens INTEGER DEFAULT 0,
  total_tokens INTEGER DEFAULT 0,
  cost_usd NUMERIC(10,6) DEFAULT 0,

  -- Request metadata
  latency_ms INTEGER,                -- response time
  status TEXT DEFAULT 'success' CHECK (status IN ('success', 'error', 'timeout')),
  error_message TEXT,

  created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_user ON ai_usage_log(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_function ON ai_usage_log(user_id, function_name, created_at DESC);
-- Note: date-range queries covered by idx_ai_usage_user(user_id, created_at DESC)

ALTER TABLE ai_usage_log ENABLE ROW LEVEL SECURITY;
DO $$ BEGIN
  CREATE POLICY "Users can view own AI usage"
    ON ai_usage_log FOR ALL
    USING (auth.uid() = user_id);
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 5. Updated_at trigger for user_model_preferences
CREATE OR REPLACE FUNCTION update_model_pref_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_model_pref_updated_at ON user_model_preferences;
CREATE TRIGGER trg_model_pref_updated_at
  BEFORE UPDATE ON user_model_preferences
  FOR EACH ROW EXECUTE FUNCTION update_model_pref_updated_at();
