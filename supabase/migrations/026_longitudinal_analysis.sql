-- ============================================================
-- 026_longitudinal_analysis.sql
-- Multi-Report Longitudinal Analysis
--   - biomarker_history: flattened biomarker data for fast queries
--   - treatment_targets: extracted targets from treatment plans
--   - longitudinal_analysis: cached AI-generated trend analysis
-- ============================================================

-- ============================================================
-- 1. BIOMARKER HISTORY — Flattened per-biomarker rows
-- Populated from medical_record_results when reports are processed
-- ============================================================

CREATE TABLE IF NOT EXISTS biomarker_history (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users NOT NULL,

  -- Source report reference
  report_id UUID NOT NULL REFERENCES medical_records(id) ON DELETE CASCADE,
  report_date DATE NOT NULL,
  report_name TEXT,
  lab_name TEXT,

  -- Individual biomarker
  biomarker_name TEXT NOT NULL,
  biomarker_code TEXT,
  category TEXT,

  -- Values
  value NUMERIC NOT NULL,
  unit TEXT,

  -- Reference ranges (from the report)
  ref_min NUMERIC,
  ref_max NUMERIC,

  -- Status
  status TEXT CHECK (status IN (
    'low', 'normal', 'borderline_low', 'borderline_high',
    'high', 'critical_low', 'critical_high',
    'good', 'excellent', 'unknown'
  )),

  -- Metadata
  created_at TIMESTAMPTZ DEFAULT NOW(),

  UNIQUE(user_id, report_id, biomarker_name)
);

ALTER TABLE biomarker_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own biomarker history" ON biomarker_history
  FOR ALL USING (auth.uid() = user_id);

-- Indexes for longitudinal queries
CREATE INDEX IF NOT EXISTS idx_biomarker_user_name ON biomarker_history(user_id, biomarker_name, report_date);
CREATE INDEX IF NOT EXISTS idx_biomarker_user_date ON biomarker_history(user_id, report_date DESC);
CREATE INDEX IF NOT EXISTS idx_biomarker_user_category ON biomarker_history(user_id, category);
CREATE INDEX IF NOT EXISTS idx_biomarker_report ON biomarker_history(report_id);


-- ============================================================
-- 2. TREATMENT TARGETS — Extracted from finalized treatment plans
-- ============================================================

CREATE TABLE IF NOT EXISTS treatment_targets (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users NOT NULL,

  -- Source
  treatment_plan_id UUID NOT NULL REFERENCES treatment_plans(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW(),

  -- Target definition
  biomarker_name TEXT NOT NULL,
  biomarker_code TEXT,

  -- Current value at time of plan
  baseline_value NUMERIC NOT NULL,
  baseline_date DATE NOT NULL,
  baseline_unit TEXT,

  -- Target
  target_value NUMERIC,
  target_direction TEXT CHECK (target_direction IN ('lower', 'higher', 'maintain', 'normalize')),
  target_timeframe_months INTEGER DEFAULT 3,
  target_deadline DATE,

  -- Progress tracking (updated when new reports come in)
  latest_value NUMERIC,
  latest_date DATE,
  progress_pct NUMERIC,
  is_achieved BOOLEAN DEFAULT false,
  achieved_date DATE,

  -- Status
  status TEXT DEFAULT 'active' CHECK (status IN ('active', 'achieved', 'stalled', 'worsened', 'expired')),

  UNIQUE(user_id, treatment_plan_id, biomarker_name)
);

ALTER TABLE treatment_targets ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own targets" ON treatment_targets
  FOR ALL USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_targets_user ON treatment_targets(user_id, status);
CREATE INDEX IF NOT EXISTS idx_targets_plan ON treatment_targets(treatment_plan_id);
CREATE INDEX IF NOT EXISTS idx_targets_biomarker ON treatment_targets(user_id, biomarker_name);


-- ============================================================
-- 3. LONGITUDINAL ANALYSIS — AI-generated cached analysis
-- ============================================================

CREATE TABLE IF NOT EXISTS longitudinal_analysis (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users NOT NULL,

  -- Analysis scope
  report_ids UUID[] NOT NULL,
  report_count INTEGER NOT NULL,
  date_range_start DATE,
  date_range_end DATE,

  -- AI analysis (full JSONB)
  ai_analysis JSONB DEFAULT '{}',

  -- Model/cost tracking
  ai_model TEXT,
  ai_cost_usd NUMERIC,
  generation_time_seconds INTEGER,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  expires_at TIMESTAMPTZ DEFAULT (NOW() + INTERVAL '90 days')
);

ALTER TABLE longitudinal_analysis ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage own analyses" ON longitudinal_analysis
  FOR ALL USING (auth.uid() = user_id);

CREATE INDEX IF NOT EXISTS idx_longitudinal_user ON longitudinal_analysis(user_id, created_at DESC);
