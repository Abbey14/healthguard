-- ============================================
-- 004_medical_records.sql
-- Medical Records Repository — Storage + Tables
-- ============================================

-- ============================================
-- 1. STORAGE BUCKET
-- ============================================

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'medical-records',
  'medical-records',
  false,
  10485760,  -- 10MB
  ARRAY['application/pdf', 'image/jpeg', 'image/jpg', 'image/png']
)
ON CONFLICT (id) DO NOTHING;

-- Storage RLS policies: users can only access files in their own {user_id}/ folder

CREATE POLICY "Users can view own medical record files"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'medical-records'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can upload own medical record files"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'medical-records'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can update own medical record files"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'medical-records'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

CREATE POLICY "Users can delete own medical record files"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'medical-records'
    AND auth.uid()::text = (storage.foldername(name))[1]
  );

-- ============================================
-- 2. MEDICAL RECORDS TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS medical_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  original_file_name TEXT NOT NULL,
  storage_path TEXT NOT NULL,
  report_date DATE,
  lab_name TEXT,
  situation_tag TEXT CHECK (situation_tag IN (
    'routine_checkup', 'specific_illness', 'pre_surgery', 'post_surgery',
    'pregnancy_related', 'follow_up', 'emergency_hospitalization', 'other'
  )),
  situation_detail TEXT,
  user_notes TEXT,
  processing_status TEXT NOT NULL DEFAULT 'pending' CHECK (processing_status IN (
    'pending', 'processing', 'completed', 'failed'
  )),
  report_type TEXT,
  raw_extraction JSONB,
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- 3. MEDICAL RECORD RESULTS TABLE
-- ============================================

CREATE TABLE IF NOT EXISTS medical_record_results (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  medical_record_id UUID NOT NULL REFERENCES medical_records(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  test_name_original TEXT NOT NULL,
  test_name_standardized TEXT,
  value NUMERIC,
  value_text TEXT,
  unit TEXT,
  reference_range_low NUMERIC,
  reference_range_high NUMERIC,
  reference_range_text TEXT,
  status_flag TEXT CHECK (status_flag IN (
    'normal', 'low', 'high', 'critical_low', 'critical_high'
  )),
  situation_tag TEXT,
  situation_detail TEXT,
  is_situation_related BOOLEAN,
  report_date DATE,
  user_verified BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- ============================================
-- 4. INDEXES
-- ============================================

CREATE INDEX idx_medical_records_user_id ON medical_records(user_id);
CREATE INDEX idx_medical_records_user_created ON medical_records(user_id, created_at DESC);
CREATE INDEX idx_medical_records_user_report_date ON medical_records(user_id, report_date DESC);
CREATE INDEX idx_medical_record_results_record_id ON medical_record_results(medical_record_id);
CREATE INDEX idx_medical_record_results_user_id ON medical_record_results(user_id);
CREATE INDEX idx_medical_record_results_test_name ON medical_record_results(test_name_standardized);

-- ============================================
-- 5. ROW LEVEL SECURITY — medical_records
-- ============================================

ALTER TABLE medical_records ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own medical records"
  ON medical_records FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own medical records"
  ON medical_records FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own medical records"
  ON medical_records FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own medical records"
  ON medical_records FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================
-- 6. ROW LEVEL SECURITY — medical_record_results
-- ============================================

ALTER TABLE medical_record_results ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own medical record results"
  ON medical_record_results FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own medical record results"
  ON medical_record_results FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own medical record results"
  ON medical_record_results FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own medical record results"
  ON medical_record_results FOR DELETE
  USING (auth.uid() = user_id);

-- ============================================
-- 7. UPDATED_AT TRIGGER
-- ============================================

CREATE TRIGGER update_medical_records_updated_at
  BEFORE UPDATE ON medical_records
  FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();
