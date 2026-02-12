-- ============================================
-- Migration 017: D2 Specialist Agents
-- Adds voting audit log, diagnostic feedback,
-- and D2 columns to diagnostic_reports
-- ============================================

-- -------------------------------------------
-- 1. Voting Audit Log
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS voting_audit_log (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  diagnostic_report_id UUID NOT NULL REFERENCES diagnostic_reports(id) ON DELETE CASCADE,
  specialist_type TEXT NOT NULL,
  model_id TEXT NOT NULL,
  raw_response TEXT,
  parsed_response JSONB,
  success BOOLEAN NOT NULL DEFAULT false,
  error_message TEXT,
  latency_ms INT,
  prompt_tokens INT,
  completion_tokens INT,
  cost_estimate NUMERIC(10, 6) DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for querying by report + specialist
CREATE INDEX IF NOT EXISTS idx_voting_audit_report_specialist
  ON voting_audit_log(diagnostic_report_id, specialist_type);

-- RLS: service-role only (no user policies)
ALTER TABLE voting_audit_log ENABLE ROW LEVEL SECURITY;

-- -------------------------------------------
-- 2. Diagnostic Feedback
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS diagnostic_feedback (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  diagnostic_report_id UUID NOT NULL REFERENCES diagnostic_reports(id) ON DELETE CASCADE,
  rating INT CHECK (rating >= 1 AND rating <= 5),
  helpful BOOLEAN,
  feedback_text TEXT,
  feedback_category TEXT CHECK (
    feedback_category IN (
      'accurate', 'inaccurate', 'helpful',
      'confusing', 'missing_info', 'other'
    )
  ),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_diagnostic_feedback_report
  ON diagnostic_feedback(diagnostic_report_id);

CREATE INDEX IF NOT EXISTS idx_diagnostic_feedback_user
  ON diagnostic_feedback(user_id);

-- RLS: users can view and insert their own feedback
ALTER TABLE diagnostic_feedback ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own feedback"
  ON diagnostic_feedback FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own feedback"
  ON diagnostic_feedback FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- -------------------------------------------
-- 3. Extend diagnostic_reports for D2
-- -------------------------------------------

-- D2 processing status
ALTER TABLE diagnostic_reports
  ADD COLUMN IF NOT EXISTS d2_status TEXT DEFAULT NULL
  CHECK (d2_status IN ('pending', 'processing', 'completed', 'failed', 'partial'));

-- D2 specialist findings (array of specialist outputs)
ALTER TABLE diagnostic_reports
  ADD COLUMN IF NOT EXISTS d2_specialist_findings JSONB DEFAULT NULL;

-- CMO final synthesis
ALTER TABLE diagnostic_reports
  ADD COLUMN IF NOT EXISTS d2_cmo_summary JSONB DEFAULT NULL;

-- Pharmacologist drug-check output
ALTER TABLE diagnostic_reports
  ADD COLUMN IF NOT EXISTS d2_pharmacologist_review JSONB DEFAULT NULL;

-- Backup of original D1 findings
ALTER TABLE diagnostic_reports
  ADD COLUMN IF NOT EXISTS d1_findings JSONB DEFAULT NULL;

-- D2 timing
ALTER TABLE diagnostic_reports
  ADD COLUMN IF NOT EXISTS d2_started_at TIMESTAMPTZ DEFAULT NULL;

ALTER TABLE diagnostic_reports
  ADD COLUMN IF NOT EXISTS d2_completed_at TIMESTAMPTZ DEFAULT NULL;

-- D2 cost tracking
ALTER TABLE diagnostic_reports
  ADD COLUMN IF NOT EXISTS d2_total_cost NUMERIC(10, 4) DEFAULT NULL;

-- Models used in this analysis
ALTER TABLE diagnostic_reports
  ADD COLUMN IF NOT EXISTS d2_models_used TEXT[] DEFAULT NULL;

-- D2 error message
ALTER TABLE diagnostic_reports
  ADD COLUMN IF NOT EXISTS d2_error_message TEXT DEFAULT NULL;

-- Live progress tracking for UI polling
ALTER TABLE diagnostic_reports
  ADD COLUMN IF NOT EXISTS d2_progress JSONB DEFAULT NULL;
