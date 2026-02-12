-- ============================================================
-- 010_health_events.sql
-- Phase B: Conversation Data Extraction Pipeline
-- Health events table + profile auto-updates tracking
-- Run AFTER 009_qualitative_mappings_ai_validation.sql
-- ============================================================

-- =====================================================================
-- PART 1: health_events table
-- Stores structured health data extracted from doctor conversations
-- =====================================================================

CREATE TABLE IF NOT EXISTS health_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Classification
  event_type TEXT NOT NULL CHECK (event_type IN (
    'symptom', 'vital_sign', 'health_event', 'lifestyle_change',
    'observation', 'family_update', 'goal', 'concern'
  )),
  category TEXT NOT NULL DEFAULT 'general',

  -- Content
  title TEXT NOT NULL,
  description TEXT,
  structured_data JSONB NOT NULL DEFAULT '{}',

  -- Timing
  event_date DATE DEFAULT CURRENT_DATE,

  -- Source tracking
  source_conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,
  source_message_id UUID REFERENCES messages(id) ON DELETE SET NULL,

  -- AI confidence
  confidence REAL NOT NULL DEFAULT 1.0 CHECK (confidence >= 0 AND confidence <= 1),

  -- Status management
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'resolved', 'updated')),
  user_verified BOOLEAN NOT NULL DEFAULT FALSE,

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for efficient querying
CREATE INDEX IF NOT EXISTS idx_health_events_user_id ON health_events(user_id);
CREATE INDEX IF NOT EXISTS idx_health_events_user_status ON health_events(user_id, status);
CREATE INDEX IF NOT EXISTS idx_health_events_user_type ON health_events(user_id, event_type);
CREATE INDEX IF NOT EXISTS idx_health_events_created ON health_events(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_health_events_event_date ON health_events(event_date DESC);

-- Updated_at trigger
CREATE TRIGGER update_health_events_updated_at
  BEFORE UPDATE ON health_events
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- RLS
ALTER TABLE health_events ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own health events"
  ON health_events FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own health events"
  ON health_events FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own health events"
  ON health_events FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own health events"
  ON health_events FOR DELETE
  USING (auth.uid() = user_id);


-- =====================================================================
-- PART 2: profile_auto_updates table
-- Tracks items auto-added to profile tables from conversations
-- =====================================================================

CREATE TABLE IF NOT EXISTS profile_auto_updates (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- What was added
  target_table TEXT NOT NULL,
  target_record_id UUID,
  summary TEXT NOT NULL,

  -- Source
  source_conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,

  -- Review status
  user_reviewed BOOLEAN NOT NULL DEFAULT FALSE,

  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_profile_auto_updates_user ON profile_auto_updates(user_id);
CREATE INDEX IF NOT EXISTS idx_profile_auto_updates_unreviewed ON profile_auto_updates(user_id, user_reviewed) WHERE NOT user_reviewed;

-- RLS
ALTER TABLE profile_auto_updates ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own profile updates"
  ON profile_auto_updates FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own profile updates"
  ON profile_auto_updates FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own profile updates"
  ON profile_auto_updates FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own profile updates"
  ON profile_auto_updates FOR DELETE
  USING (auth.uid() = user_id);
