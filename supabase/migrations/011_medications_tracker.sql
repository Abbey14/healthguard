-- =====================================================================
-- Migration 011: Medications & Supplements Tracker
-- Creates comprehensive medication tracking with interaction checking
-- =====================================================================

-- =====================================================================
-- 1. New medications_tracker table (replaces old simple current_medications)
-- =====================================================================

CREATE TABLE IF NOT EXISTS medications_tracker (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Medication identity
  medication_name TEXT NOT NULL,
  generic_name TEXT,
  medication_type TEXT NOT NULL DEFAULT 'medication'
    CHECK (medication_type IN ('medication', 'supplement', 'vitamin', 'herbal', 'otc')),
  category TEXT NOT NULL DEFAULT 'other'
    CHECK (category IN (
      'pain_relief', 'antibiotic', 'antidiabetic', 'antihypertensive',
      'thyroid', 'cholesterol', 'vitamin', 'mineral', 'probiotic',
      'antacid', 'antiallergic', 'antidepressant', 'anxiolytic',
      'cardiac', 'respiratory', 'gastrointestinal', 'dermatological',
      'hormonal', 'immunosuppressant', 'anticoagulant', 'other'
    )),

  -- Dosage & schedule
  dosage TEXT,
  frequency TEXT,
  route TEXT DEFAULT 'oral'
    CHECK (route IN ('oral', 'topical', 'injection', 'inhaler', 'drops', 'sublingual', 'rectal', 'other')),
  timing_instructions TEXT,

  -- Status & dates
  status TEXT NOT NULL DEFAULT 'current'
    CHECK (status IN ('current', 'paused', 'completed', 'discontinued')),
  start_date DATE,
  end_date DATE,

  -- Prescription info
  prescribed_by_doctor BOOLEAN DEFAULT FALSE,
  prescribing_doctor_name TEXT,
  reason_purpose TEXT,
  related_condition TEXT,

  -- Discontinuation
  discontinuation_reason TEXT
    CHECK (discontinuation_reason IS NULL OR discontinuation_reason IN (
      'side_effects', 'condition_resolved', 'switched_to_alternative',
      'doctor_advised', 'cost', 'pregnancy', 'other'
    )),

  -- User feedback
  side_effects JSONB DEFAULT '[]',
  effectiveness_rating INTEGER CHECK (effectiveness_rating IS NULL OR (effectiveness_rating >= 1 AND effectiveness_rating <= 5)),
  notes TEXT,

  -- Source tracking
  source TEXT NOT NULL DEFAULT 'manual'
    CHECK (source IN ('manual', 'conversation_extracted', 'prescription_upload', 'profile_migrated')),
  source_conversation_id UUID REFERENCES conversations(id) ON DELETE SET NULL,

  -- Timestamps
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- RLS
ALTER TABLE medications_tracker ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own medications"
  ON medications_tracker FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own medications"
  ON medications_tracker FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own medications"
  ON medications_tracker FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own medications"
  ON medications_tracker FOR DELETE USING (auth.uid() = user_id);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_medications_tracker_user ON medications_tracker(user_id);
CREATE INDEX IF NOT EXISTS idx_medications_tracker_status ON medications_tracker(user_id, status);
CREATE INDEX IF NOT EXISTS idx_medications_tracker_name ON medications_tracker(user_id, medication_name);

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_medications_tracker_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER set_medications_tracker_updated_at
  BEFORE UPDATE ON medications_tracker
  FOR EACH ROW EXECUTE FUNCTION update_medications_tracker_updated_at();


-- =====================================================================
-- 2. Medication Interactions reference table (no RLS — shared data)
-- =====================================================================

CREATE TABLE IF NOT EXISTS medication_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  medication_a TEXT NOT NULL,
  medication_b TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('mild', 'moderate', 'severe', 'contraindicated')),
  interaction_description TEXT NOT NULL,
  recommendation TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Index for lookup
CREATE INDEX IF NOT EXISTS idx_med_interactions_a ON medication_interactions(LOWER(medication_a));
CREATE INDEX IF NOT EXISTS idx_med_interactions_b ON medication_interactions(LOWER(medication_b));


-- =====================================================================
-- 3. Seed medication interactions (30+ common Indian medication pairs)
-- =====================================================================

INSERT INTO medication_interactions (medication_a, medication_b, severity, interaction_description, recommendation) VALUES

-- Blood thinners + NSAIDs
('warfarin', 'ibuprofen', 'severe', 'Increased risk of bleeding. NSAIDs inhibit platelet function and can cause GI bleeding, compounding warfarin''s anticoagulant effect.', 'Avoid combination. Use paracetamol for pain relief instead. Consult your doctor immediately if already taking both.'),
('warfarin', 'diclofenac', 'severe', 'Increased risk of serious bleeding. Diclofenac inhibits platelet aggregation and can cause gastric ulcers.', 'Avoid combination. Use paracetamol as alternative. If NSAID needed, use with PPI cover and close INR monitoring.'),
('warfarin', 'aspirin', 'severe', 'Significantly increased bleeding risk. Both affect clotting through different mechanisms.', 'Only combine under specialist supervision with regular INR monitoring. Use gastroprotective agent.'),
('ecosprin', 'ibuprofen', 'moderate', 'Ibuprofen may reduce the antiplatelet effect of aspirin (Ecosprin), reducing its cardioprotective benefit.', 'Take Ecosprin at least 30 minutes before ibuprofen. Consider paracetamol as alternative pain reliever.'),
('ecosprin', 'diclofenac', 'moderate', 'Increased GI bleeding risk and potential reduction of aspirin''s cardioprotective effect.', 'Avoid prolonged use. If NSAID needed, use with PPI cover. Consult cardiologist.'),
('clopidogrel', 'aspirin', 'moderate', 'Dual antiplatelet therapy increases bleeding risk but is sometimes intentionally prescribed (DAPT).', 'Only use together if prescribed by cardiologist. Report any unusual bruising or bleeding immediately.'),

-- Thyroid medication interactions
('levothyroxine', 'calcium', 'moderate', 'Calcium supplements significantly reduce absorption of levothyroxine (Thyronorm/Eltroxin).', 'Take levothyroxine at least 4 hours before or after calcium supplements. Morning empty stomach is best for thyroid medication.'),
('levothyroxine', 'iron', 'moderate', 'Iron supplements reduce absorption of levothyroxine by forming insoluble complexes.', 'Separate by at least 4 hours. Take thyroid medication first thing in the morning, iron with lunch/dinner.'),
('thyronorm', 'calcium', 'moderate', 'Calcium supplements significantly reduce absorption of Thyronorm (levothyroxine).', 'Take Thyronorm at least 4 hours before calcium. Best taken empty stomach in morning with plain water.'),
('thyronorm', 'iron', 'moderate', 'Iron supplements reduce Thyronorm absorption significantly.', 'Separate by at least 4 hours. Take Thyronorm early morning, iron supplements later in the day.'),
('thyronorm', 'pantoprazole', 'mild', 'PPIs may slightly reduce levothyroxine absorption by altering gastric pH.', 'Take Thyronorm 30-60 minutes before pantoprazole. Monitor TSH levels if starting or stopping PPI.'),

-- Metformin interactions
('metformin', 'alcohol', 'severe', 'Increased risk of lactic acidosis, a rare but life-threatening condition. Alcohol also causes hypoglycemia.', 'Limit alcohol consumption significantly. Never binge drink. Seek emergency care if experiencing muscle pain, weakness, or rapid breathing.'),
('metformin', 'vitamin b12', 'mild', 'Long-term metformin use (>2 years) can deplete Vitamin B12 levels, causing numbness and fatigue.', 'Get B12 levels checked annually. Consider B12 supplementation (500-1000mcg daily). Watch for tingling in hands/feet.'),
('metformin', 'contrast dye', 'severe', 'Iodinated contrast media with metformin increases risk of contrast-induced nephropathy and lactic acidosis.', 'Stop metformin 48 hours before and after contrast procedures. Resume only after confirming kidney function is normal.'),

-- ACE inhibitors + Potassium
('enalapril', 'potassium', 'moderate', 'ACE inhibitors reduce potassium excretion. Extra potassium supplements can cause dangerous hyperkalemia.', 'Avoid potassium supplements unless prescribed. Monitor serum potassium levels regularly. Watch for muscle weakness or irregular heartbeat.'),
('ramipril', 'potassium', 'moderate', 'Ramipril retains potassium. Additional supplementation can lead to hyperkalemia with cardiac risks.', 'Avoid potassium supplements. Limit high-potassium foods (bananas, coconut water). Regular blood tests recommended.'),
('losartan', 'potassium', 'moderate', 'ARBs like losartan increase serum potassium. Concurrent potassium supplements risk hyperkalemia.', 'Avoid potassium supplements unless doctor-prescribed. Monitor potassium levels every 3-6 months.'),

-- Statins interactions
('atorvastatin', 'erythromycin', 'severe', 'Erythromycin inhibits CYP3A4, dramatically increasing statin levels and risk of rhabdomyolysis (muscle breakdown).', 'Avoid combination. If antibiotic needed, use azithromycin instead. Report muscle pain immediately.'),
('atorvastatin', 'grapefruit', 'moderate', 'Grapefruit juice inhibits CYP3A4 enzyme, increasing atorvastatin blood levels and side effect risk.', 'Avoid grapefruit and grapefruit juice while on atorvastatin. Or switch to rosuvastatin which is not affected.'),
('rosuvastatin', 'antacid', 'mild', 'Aluminum/magnesium antacids can reduce rosuvastatin absorption by up to 50%.', 'Take rosuvastatin at least 2 hours before or after antacids.'),

-- PPI interactions
('pantoprazole', 'clopidogrel', 'moderate', 'PPIs (especially omeprazole) can reduce the antiplatelet effect of clopidogrel by inhibiting CYP2C19.', 'Pantoprazole has less interaction than omeprazole. If PPI needed with clopidogrel, pantoprazole is preferred. Discuss with cardiologist.'),
('omeprazole', 'clopidogrel', 'severe', 'Omeprazole strongly inhibits CYP2C19, significantly reducing clopidogrel activation and antiplatelet effect.', 'Switch to pantoprazole or rabeprazole. Never combine omeprazole with clopidogrel. Consult cardiologist.'),
('pantoprazole', 'iron', 'mild', 'PPIs reduce stomach acid needed for iron absorption, potentially worsening iron deficiency.', 'Take iron supplements with vitamin C to enhance absorption. Consider IV iron if oral supplementation fails.'),
('pantoprazole', 'calcium', 'mild', 'Long-term PPI use reduces calcium absorption and increases osteoporosis/fracture risk.', 'Ensure adequate calcium and vitamin D intake. Consider calcium citrate (absorbed without acid) instead of calcium carbonate.'),

-- Diabetes combinations
('glimepiride', 'alcohol', 'moderate', 'Alcohol can cause unpredictable blood sugar swings — both hypoglycemia and hyperglycemia with sulfonylureas.', 'Limit alcohol. Never drink on empty stomach. Monitor blood sugar more frequently on days you drink.'),
('insulin', 'metformin', 'mild', 'Combination increases hypoglycemia risk, but is commonly prescribed together intentionally.', 'Monitor blood sugar closely. Carry glucose tablets. Educate on hypoglycemia signs: sweating, trembling, confusion.'),

-- Common OTC interactions
('paracetamol', 'alcohol', 'moderate', 'Regular alcohol use with paracetamol significantly increases risk of liver damage/hepatotoxicity.', 'Avoid paracetamol if consuming more than 3 drinks daily. Maximum 2g paracetamol/day with moderate alcohol use.'),
('ibuprofen', 'aspirin', 'moderate', 'Ibuprofen can interfere with aspirin''s cardioprotective antiplatelet effect if taken simultaneously.', 'Take aspirin at least 30 minutes before ibuprofen, or 8 hours after. Consider paracetamol as alternative.'),

-- Antibiotic interactions
('ciprofloxacin', 'calcium', 'moderate', 'Calcium, iron, and antacids chelate ciprofloxacin, reducing absorption by up to 90%.', 'Take ciprofloxacin 2 hours before or 6 hours after calcium/iron/antacids.'),
('ciprofloxacin', 'iron', 'moderate', 'Iron supplements form chelates with ciprofloxacin, dramatically reducing antibiotic effectiveness.', 'Separate by at least 2 hours before or 6 hours after. Complete the full antibiotic course.'),
('doxycycline', 'calcium', 'moderate', 'Calcium binds to doxycycline forming insoluble chelates, reducing antibiotic absorption.', 'Separate calcium and doxycycline by at least 2-3 hours. Take doxycycline with water, not milk.'),
('doxycycline', 'iron', 'moderate', 'Iron reduces doxycycline absorption through chelation.', 'Separate by at least 2-3 hours. Take doxycycline on its own with plain water.'),
('azithromycin', 'antacid', 'mild', 'Antacids can reduce azithromycin absorption if taken simultaneously.', 'Take azithromycin 1 hour before or 2 hours after antacids.'),

-- Supplement-supplement interactions
('calcium', 'iron', 'moderate', 'Calcium inhibits iron absorption when taken together, reducing both supplements'' effectiveness.', 'Separate calcium and iron supplements by at least 2 hours. Take iron in the morning, calcium in the evening.'),
('calcium', 'zinc', 'mild', 'High-dose calcium can reduce zinc absorption.', 'Separate by 2 hours if taking high-dose calcium (>500mg). Most multivitamins have acceptable ratios.'),
('vitamin d', 'cholestyramine', 'moderate', 'Cholestyramine (bile acid sequestrant) reduces absorption of fat-soluble vitamins including Vitamin D.', 'Take Vitamin D at least 4 hours before or after cholestyramine.'),
('vitamin e', 'warfarin', 'moderate', 'High-dose Vitamin E (>400 IU) may enhance warfarin''s anticoagulant effect, increasing bleeding risk.', 'Limit Vitamin E to <400 IU/day while on warfarin. Monitor INR more frequently if supplementing.');


-- =====================================================================
-- 4. Migrate existing data from current_medications to medications_tracker
-- =====================================================================
-- Note: current_medications table may or may not exist depending on
-- how migrations were applied. We handle both scenarios.

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'current_medications') THEN
    INSERT INTO medications_tracker (
      user_id, medication_name, dosage, frequency, reason_purpose,
      start_date, prescribed_by_doctor, source, status
    )
    SELECT
      user_id,
      medicine_name,
      dosage,
      frequency,
      purpose,
      started_date,
      COALESCE(prescribed_by_doctor, FALSE),
      'profile_migrated',
      'current'
    FROM current_medications
    ON CONFLICT DO NOTHING;

    RAISE NOTICE 'Migrated data from current_medications to medications_tracker';
  ELSE
    RAISE NOTICE 'current_medications table not found — checking medications table';
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'medications') THEN
      INSERT INTO medications_tracker (
        user_id, medication_name, dosage, frequency, reason_purpose,
        start_date, prescribed_by_doctor, source, status
      )
      SELECT
        user_id,
        medication_name,
        dosage,
        frequency,
        purpose,
        start_date,
        COALESCE(prescribed_by_doctor::BOOLEAN, FALSE),
        'profile_migrated',
        CASE WHEN is_active THEN 'current' ELSE 'discontinued' END
      FROM medications
      ON CONFLICT DO NOTHING;
      RAISE NOTICE 'Migrated data from medications to medications_tracker';
    END IF;
  END IF;
END $$;
