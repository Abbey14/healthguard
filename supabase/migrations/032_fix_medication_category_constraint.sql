-- ============================
-- 032: Fix medication category CHECK constraint
-- Expands the allowed values to include newer supplement categories
-- ============================

-- Drop the old constraint and recreate with expanded values
ALTER TABLE medications_tracker DROP CONSTRAINT IF EXISTS medications_tracker_category_check;

ALTER TABLE medications_tracker ADD CONSTRAINT medications_tracker_category_check
  CHECK (category IN (
    'pain_relief', 'antibiotic', 'antidiabetic', 'antihypertensive',
    'thyroid', 'cholesterol', 'vitamin', 'mineral', 'probiotic',
    'antacid', 'antiallergic', 'antidepressant', 'anxiolytic',
    'cardiac', 'respiratory', 'gastrointestinal', 'dermatological',
    'hormonal', 'immunosuppressant', 'anticoagulant',
    'liver_support', 'joint_support', 'heart_health', 'immunity',
    'digestive', 'protein', 'herbal',
    'other'
  ));
