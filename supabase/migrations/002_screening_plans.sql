-- ============================================
-- HealthGuard: Screening Plans Tables
-- ============================================

-- 1. Screening Plans (plan metadata + AI-generated text)
CREATE TABLE IF NOT EXISTS screening_plans (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'finalized', 'completed')),
  ai_summary TEXT,
  ai_tier_notes JSONB,
  ai_observations TEXT,
  ai_generated_at TIMESTAMPTZ,
  profile_snapshot_hash TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Individual tests in a screening plan
CREATE TABLE IF NOT EXISTS screening_plan_tests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  plan_id UUID NOT NULL REFERENCES screening_plans(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  test_key TEXT NOT NULL,
  test_name TEXT NOT NULL,
  test_category TEXT NOT NULL DEFAULT 'blood_test' CHECK (test_category IN ('blood_test', 'urine_test', 'imaging', 'other')),
  tier TEXT NOT NULL CHECK (tier IN ('essential', 'recommended', 'optional')),
  trigger_reasons TEXT[],
  description TEXT,
  frequency_suggestion TEXT,
  is_selected BOOLEAN NOT NULL DEFAULT TRUE,
  completion_status TEXT NOT NULL DEFAULT 'pending' CHECK (completion_status IN ('pending', 'scheduled', 'completed', 'skipped')),
  completed_at TIMESTAMPTZ,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_screening_plans_user_id ON screening_plans(user_id);
CREATE INDEX idx_screening_plan_tests_plan_id ON screening_plan_tests(plan_id);
CREATE INDEX idx_screening_plan_tests_user_id ON screening_plan_tests(user_id);

-- Enable RLS
ALTER TABLE screening_plans ENABLE ROW LEVEL SECURITY;
ALTER TABLE screening_plan_tests ENABLE ROW LEVEL SECURITY;

-- RLS Policies: screening_plans
CREATE POLICY "Users can view own screening plans"
  ON screening_plans FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own screening plans"
  ON screening_plans FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own screening plans"
  ON screening_plans FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own screening plans"
  ON screening_plans FOR DELETE USING (auth.uid() = user_id);

-- RLS Policies: screening_plan_tests
CREATE POLICY "Users can view own screening plan tests"
  ON screening_plan_tests FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own screening plan tests"
  ON screening_plan_tests FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "Users can update own screening plan tests"
  ON screening_plan_tests FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can delete own screening plan tests"
  ON screening_plan_tests FOR DELETE USING (auth.uid() = user_id);

-- Updated_at trigger for screening_plans
CREATE TRIGGER update_screening_plans_updated_at
  BEFORE UPDATE ON screening_plans
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
