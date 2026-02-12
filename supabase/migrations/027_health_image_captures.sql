-- ============================
-- 027: Health Image Captures
-- Universal health camera — stores every classified image + extracted data
-- ============================

-- Table: health_image_captures
CREATE TABLE IF NOT EXISTS health_image_captures (
  id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Image info
  image_url       TEXT NOT NULL,
  storage_path    TEXT,
  thumbnail_url   TEXT,

  -- Classification
  image_type      TEXT NOT NULL CHECK (image_type IN (
    'wearable_screenshot',
    'medical_report',
    'body_composition',
    'food_photo',
    'medicine_photo',
    'prescription',
    'exercise_screenshot',
    'skin_condition',
    'unknown'
  )),
  classification_confidence  NUMERIC(5,2),    -- 0-100
  context_hint    TEXT,                        -- hint provided by user/page e.g. 'wearable', 'body_composition'

  -- Extracted data (AI output)
  extracted_data  JSONB DEFAULT '{}',          -- full structured extraction
  ai_model        TEXT,
  ai_cost_usd     NUMERIC(8,6),
  processing_time_ms INTEGER,

  -- Routing
  routed_to       TEXT CHECK (routed_to IN (
    'wearable_data',
    'medical_records',
    'body_composition',
    'diary_entries',
    'medications_tracker',
    'none'
  )),
  routed_record_id TEXT,                       -- ID of the created record in target table
  routing_status  TEXT DEFAULT 'pending' CHECK (routing_status IN ('pending', 'saved', 'discarded', 'error')),

  -- User review
  user_edited     BOOLEAN DEFAULT false,       -- did user edit before saving?
  user_confirmed  BOOLEAN DEFAULT false,       -- did user confirm the classification?

  -- Timestamps
  created_at      TIMESTAMPTZ DEFAULT now(),
  updated_at      TIMESTAMPTZ DEFAULT now()
);

-- Indexes
CREATE INDEX idx_health_image_captures_user ON health_image_captures(user_id);
CREATE INDEX idx_health_image_captures_user_type ON health_image_captures(user_id, image_type);
CREATE INDEX idx_health_image_captures_created ON health_image_captures(user_id, created_at DESC);

-- RLS
ALTER TABLE health_image_captures ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own captures"
  ON health_image_captures FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own captures"
  ON health_image_captures FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own captures"
  ON health_image_captures FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own captures"
  ON health_image_captures FOR DELETE
  USING (auth.uid() = user_id);

-- Auto-update trigger
CREATE TRIGGER set_health_image_captures_updated_at
  BEFORE UPDATE ON health_image_captures
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();
