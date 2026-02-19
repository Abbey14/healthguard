-- ============================
-- 031: Medication Adherence Tracking
-- Adds per-medication adherence logging + side effect/incident reporting
-- ============================

-- ============================
-- Table 1: medication_adherence
-- Tracks daily taken/missed/skipped status per medication
-- ============================

CREATE TABLE IF NOT EXISTS medication_adherence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL,
  medication_id UUID NOT NULL REFERENCES medications_tracker(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  slot TEXT NOT NULL DEFAULT 'default',                    -- 'morning', 'afternoon', 'evening', 'night', 'default'
  status TEXT NOT NULL CHECK (status IN ('taken', 'missed', 'skipped')),
  taken_at TIMESTAMPTZ,                                   -- when the user actually took it
  skip_reason TEXT,                                       -- why skipped: 'forgot', 'side_effects', 'not_needed', 'ran_out', 'doctor_advised', 'other'
  notes TEXT,
  source TEXT NOT NULL DEFAULT 'manual'                   -- 'manual', 'checklist', 'diary', 'auto'
    CHECK (source IN ('manual', 'checklist', 'diary', 'auto')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- One entry per medication per date per slot
  UNIQUE(medication_id, date, slot)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_med_adherence_user ON medication_adherence(user_id);
CREATE INDEX idx_med_adherence_profile ON medication_adherence(user_id, profile_id);
CREATE INDEX idx_med_adherence_med_date ON medication_adherence(medication_id, date DESC);
CREATE INDEX idx_med_adherence_user_date ON medication_adherence(user_id, profile_id, date DESC);

-- RLS
ALTER TABLE medication_adherence ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own adherence"
  ON medication_adherence FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own adherence"
  ON medication_adherence FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own adherence"
  ON medication_adherence FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own adherence"
  ON medication_adherence FOR DELETE
  USING (auth.uid() = user_id);

-- Updated_at trigger
CREATE OR REPLACE TRIGGER set_med_adherence_updated_at
  BEFORE UPDATE ON medication_adherence
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();


-- ============================
-- Table 2: medication_incidents
-- Side effects, adverse reactions, and other medication incidents
-- ============================

CREATE TABLE IF NOT EXISTS medication_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  profile_id UUID NOT NULL,
  medication_id UUID NOT NULL REFERENCES medications_tracker(id) ON DELETE CASCADE,
  incident_type TEXT NOT NULL CHECK (incident_type IN (
    'side_effect', 'adverse_reaction', 'allergy', 'ineffective', 'interaction', 'other'
  )),
  severity TEXT NOT NULL DEFAULT 'mild' CHECK (severity IN ('mild', 'moderate', 'severe', 'emergency')),
  description TEXT NOT NULL,
  symptoms TEXT[] DEFAULT '{}',                           -- array of symptom keywords
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  duration_hours NUMERIC(5,1),                            -- how long it lasted
  action_taken TEXT,                                      -- 'continued', 'reduced_dose', 'stopped', 'consulted_doctor', 'went_to_er'
  resolved BOOLEAN NOT NULL DEFAULT false,
  resolved_at TIMESTAMPTZ,
  doctor_informed BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX idx_med_incidents_user ON medication_incidents(user_id);
CREATE INDEX idx_med_incidents_profile ON medication_incidents(user_id, profile_id);
CREATE INDEX idx_med_incidents_med ON medication_incidents(medication_id);
CREATE INDEX idx_med_incidents_unresolved ON medication_incidents(user_id, profile_id, resolved)
  WHERE resolved = false;

-- RLS
ALTER TABLE medication_incidents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own incidents"
  ON medication_incidents FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own incidents"
  ON medication_incidents FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own incidents"
  ON medication_incidents FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own incidents"
  ON medication_incidents FOR DELETE
  USING (auth.uid() = user_id);

-- Updated_at trigger
CREATE OR REPLACE TRIGGER set_med_incidents_updated_at
  BEFORE UPDATE ON medication_incidents
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at();
