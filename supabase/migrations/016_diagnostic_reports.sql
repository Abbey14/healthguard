-- ============================================================
-- 016_diagnostic_reports.sql
-- Diagnostic Reports — Stores triage output per medical record
-- Run AFTER 015_diagnostic_knowledge_bases.sql
-- ============================================================

CREATE TABLE IF NOT EXISTS diagnostic_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  medical_record_id UUID NOT NULL REFERENCES medical_records(id) ON DELETE CASCADE,

  -- Processing
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'completed', 'failed')),
  error_message TEXT,

  -- Triage output
  urgency_level TEXT DEFAULT 'routine' CHECK (urgency_level IN ('routine', 'soon', 'urgent', 'emergency')),
  findings JSONB NOT NULL DEFAULT '[]'::jsonb,
  summary TEXT,
  recommended_tests TEXT[] DEFAULT '{}',
  recommended_actions TEXT[] DEFAULT '{}',

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_diagnostic_reports_user_id ON diagnostic_reports(user_id);
CREATE INDEX IF NOT EXISTS idx_diagnostic_reports_record_id ON diagnostic_reports(medical_record_id);
CREATE INDEX IF NOT EXISTS idx_diagnostic_reports_user_urgency ON diagnostic_reports(user_id, urgency_level);
CREATE INDEX IF NOT EXISTS idx_diagnostic_reports_created ON diagnostic_reports(created_at DESC);

-- Updated_at trigger
CREATE TRIGGER update_diagnostic_reports_updated_at
  BEFORE UPDATE ON diagnostic_reports
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- RLS
ALTER TABLE diagnostic_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own diagnostic reports"
  ON diagnostic_reports FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own diagnostic reports"
  ON diagnostic_reports FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own diagnostic reports"
  ON diagnostic_reports FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own diagnostic reports"
  ON diagnostic_reports FOR DELETE
  USING (auth.uid() = user_id);

-- Unique constraint: one diagnostic report per medical record
CREATE UNIQUE INDEX IF NOT EXISTS idx_diagnostic_reports_unique_record
  ON diagnostic_reports(medical_record_id);
