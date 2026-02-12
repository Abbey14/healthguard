-- ============================================================
-- 008_good_excellent_zero_ideal.sql
-- Bug fixes + Good/Excellent status tags
-- Run AFTER 007_enhanced_catalog.sql
-- ============================================================

-- =====================================================================
-- PART 1: Schema Changes
-- =====================================================================

-- 1a. Expand status_flag CHECK constraint to include 'good' and 'excellent'
ALTER TABLE medical_record_results
  DROP CONSTRAINT IF EXISTS medical_record_results_status_flag_check;
ALTER TABLE medical_record_results
  ADD CONSTRAINT medical_record_results_status_flag_check
  CHECK (status_flag IN (
    'normal', 'low', 'high', 'critical_low', 'critical_high',
    'borderline_low', 'borderline_high', 'unknown',
    'good', 'excellent'
  ));

-- 1b. Add zero_is_ideal and optimal_range columns to test_catalog
ALTER TABLE test_catalog ADD COLUMN IF NOT EXISTS zero_is_ideal BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE test_catalog ADD COLUMN IF NOT EXISTS optimal_range JSONB NOT NULL DEFAULT '{}';


-- =====================================================================
-- PART 2: Bug Fix — Platelet Count Unit Mismatch
-- Indian labs report Platelet Count in thou/uL (150-400).
-- The catalog had lakh/uL (1.5-4.0), causing values like 145 to appear
-- as "Critical High" instead of "Borderline Low".
-- =====================================================================

UPDATE test_catalog
SET unit = 'thou/uL',
    reference_range = '{"default": {"low": 150, "high": 400}}'
WHERE standardized_name = 'Platelet Count';


-- =====================================================================
-- PART 3: Set zero_is_ideal = TRUE for absence-is-good tests
-- For these tests, 0 or "Negative" is the ideal result.
-- =====================================================================

-- Urine Analysis — qualitative absence tests
UPDATE test_catalog SET zero_is_ideal = TRUE
WHERE standardized_name IN (
  'Casts (Urine)',
  'Crystals (Urine)',
  'Bacteria (Urine)',
  'Urine Blood',
  'Urine Protein',
  'Urine Glucose',
  'Urine Ketones',
  'Urine Bilirubin',
  'Urine Nitrite',
  'Urine Leukocyte Esterase',
  'Yeast Cells (Urine)',
  'Mucus (Urine)'
);

-- Infectious Disease serology — Negative = good
UPDATE test_catalog SET zero_is_ideal = TRUE
WHERE standardized_name IN (
  'HBsAg',
  'Anti-HCV',
  'HIV',
  'VDRL'
);


-- =====================================================================
-- PART 4: Seed optimal_range for tests with known optimal zones
-- Structure: {"good": {"low": X, "high": Y}, "excellent": {"low": X, "high": Y}}
-- For sex-specific: use "good_male", "good_female", "excellent_male", "excellent_female"
-- =====================================================================

-- HDL Cholesterol: Normal >40M/>50F. Good >60. Excellent >80.
UPDATE test_catalog SET optimal_range = '{"good": {"low": 60, "high": 200}, "excellent": {"low": 80, "high": 200}}'
WHERE standardized_name = 'HDL Cholesterol';

-- LDL Cholesterol: Normal <130. Good <100. Excellent <70.
UPDATE test_catalog SET optimal_range = '{"good": {"low": 0, "high": 100}, "excellent": {"low": 0, "high": 70}}'
WHERE standardized_name = 'LDL Cholesterol';

-- Triglycerides: Normal <150. Good <100. Excellent <80.
UPDATE test_catalog SET optimal_range = '{"good": {"low": 0, "high": 100}, "excellent": {"low": 0, "high": 80}}'
WHERE standardized_name = 'Triglycerides';

-- Vitamin D (25-OH): Normal 30-100. Good 40-60. Excellent 50-70.
UPDATE test_catalog SET optimal_range = '{"good": {"low": 40, "high": 60}, "excellent": {"low": 50, "high": 70}}'
WHERE standardized_name = 'Vitamin D (25-OH)';

-- Vitamin B12: Normal 200-900. Good >400. Excellent >600.
UPDATE test_catalog SET optimal_range = '{"good": {"low": 400, "high": 900}, "excellent": {"low": 600, "high": 900}}'
WHERE standardized_name = 'Vitamin B12';

-- HbA1c: Normal 4.0-5.6. Good <5.3. Excellent <5.0.
UPDATE test_catalog SET optimal_range = '{"good": {"low": 4.0, "high": 5.3}, "excellent": {"low": 4.0, "high": 5.0}}'
WHERE standardized_name = 'HbA1c';

-- Fasting Glucose: Normal 70-100. Good 75-90. Excellent 78-88.
UPDATE test_catalog SET optimal_range = '{"good": {"low": 75, "high": 90}, "excellent": {"low": 78, "high": 88}}'
WHERE standardized_name = 'Fasting Glucose';

-- eGFR: Normal 90-120. Good >100. Excellent >110.
UPDATE test_catalog SET optimal_range = '{"good": {"low": 100, "high": 120}, "excellent": {"low": 110, "high": 120}}'
WHERE standardized_name = 'eGFR';

-- Hemoglobin: Sex-specific optimal ranges
UPDATE test_catalog SET optimal_range = '{
  "good_male": {"low": 14.5, "high": 16.5},
  "good_female": {"low": 13.0, "high": 15.0},
  "excellent_male": {"low": 15.0, "high": 16.0},
  "excellent_female": {"low": 13.5, "high": 14.5}
}'
WHERE standardized_name = 'Hemoglobin';

-- TSH: Normal 0.4-4.0. Good 1.0-2.5. Excellent 1.2-2.0.
UPDATE test_catalog SET optimal_range = '{"good": {"low": 1.0, "high": 2.5}, "excellent": {"low": 1.2, "high": 2.0}}'
WHERE standardized_name = 'TSH';


-- =====================================================================
-- PART 5: Reprocess ALL existing results with new logic
-- Handles: zero_is_ideal, good/excellent, and fixed Platelet Count range
-- =====================================================================

DO $$
DECLARE
  r RECORD;
  range_low NUMERIC;
  range_high NUMERIC;
  range_width NUMERIC;
  borderline_margin NUMERIC;
  critical_margin NUMERIC;
  new_status TEXT;
  user_sex TEXT;
  cat_range JSONB;
  cat_optimal JSONB;
  cat_zero_ideal BOOLEAN;
  opt_good_low NUMERIC;
  opt_good_high NUMERIC;
  opt_exc_low NUMERIC;
  opt_exc_high NUMERIC;
  recomputed_count INTEGER := 0;
BEGIN
  FOR r IN
    SELECT
      mrr.id AS result_id,
      mrr.value,
      mrr.value_text,
      mrr.reference_range_low AS pdf_range_low,
      mrr.reference_range_high AS pdf_range_high,
      mrr.test_catalog_id,
      mrr.user_id,
      tc.reference_range AS catalog_range,
      tc.zero_is_ideal AS cat_zero_is_ideal,
      tc.optimal_range AS cat_optimal_range
    FROM medical_record_results mrr
    LEFT JOIN test_catalog tc ON mrr.test_catalog_id = tc.id
  LOOP
    cat_zero_ideal := COALESCE(r.cat_zero_is_ideal, FALSE);
    cat_optimal := r.cat_optimal_range;

    -- ===== Handle zero_is_ideal tests first =====
    IF cat_zero_ideal THEN
      IF r.value IS NULL THEN
        -- Text-based results: check for negative/absent keywords
        IF r.value_text IS NOT NULL AND (
          LOWER(TRIM(r.value_text)) IN (
            'negative', 'non-reactive', 'non reactive', 'not detected',
            'absent', 'nil', 'none', 'normal', '0',
            'not seen', 'none seen', 'not present', 'trace'
          )
        ) THEN
          new_status := 'good';
        ELSE
          new_status := 'unknown';
        END IF;
      ELSIF r.value = 0 THEN
        new_status := 'good';
      ELSIF r.value < 0 THEN
        new_status := 'good';
      ELSE
        -- Positive value on a zero_is_ideal test = concerning
        -- Use range to determine severity if available
        range_low := NULL; range_high := NULL;
        cat_range := r.catalog_range;
        IF cat_range IS NOT NULL AND cat_range != '{}' AND cat_range != 'null' THEN
          IF cat_range->'default' IS NOT NULL AND cat_range->'default' != 'null' THEN
            range_low := (cat_range->'default'->>'low')::NUMERIC;
            range_high := (cat_range->'default'->>'high')::NUMERIC;
          END IF;
        END IF;

        IF range_high IS NOT NULL AND r.value > range_high THEN
          range_width := GREATEST(range_high - COALESCE(range_low, 0), 1);
          critical_margin := range_width * 0.30;
          IF r.value > range_high + critical_margin THEN
            new_status := 'critical_high';
          ELSE
            new_status := 'high';
          END IF;
        ELSE
          new_status := 'high';
        END IF;
      END IF;

      UPDATE medical_record_results SET status_flag = new_status WHERE id = r.result_id;
      recomputed_count := recomputed_count + 1;
      CONTINUE;
    END IF;

    -- ===== Standard processing for non-zero_is_ideal tests =====
    IF r.value IS NULL THEN
      -- Text-only values get 'unknown'
      IF r.value_text IS NOT NULL THEN
        new_status := 'unknown';
      ELSE
        new_status := 'unknown';
      END IF;
      UPDATE medical_record_results SET status_flag = new_status WHERE id = r.result_id;
      recomputed_count := recomputed_count + 1;
      CONTINUE;
    END IF;

    -- Get user sex
    SELECT sex INTO user_sex FROM user_profiles WHERE user_id = r.user_id LIMIT 1;

    -- Determine reference range (priority: catalog sex → catalog default → PDF)
    range_low := NULL;
    range_high := NULL;
    cat_range := r.catalog_range;

    IF cat_range IS NOT NULL AND cat_range != '{}' AND cat_range != 'null' THEN
      -- Try sex-specific first
      IF user_sex = 'male' AND cat_range->'male' IS NOT NULL AND cat_range->'male' != 'null' THEN
        range_low := (cat_range->'male'->>'low')::NUMERIC;
        range_high := (cat_range->'male'->>'high')::NUMERIC;
      ELSIF user_sex = 'female' AND cat_range->'female' IS NOT NULL AND cat_range->'female' != 'null' THEN
        range_low := (cat_range->'female'->>'low')::NUMERIC;
        range_high := (cat_range->'female'->>'high')::NUMERIC;
      END IF;

      -- Fallback to default
      IF range_low IS NULL AND cat_range->'default' IS NOT NULL AND cat_range->'default' != 'null' THEN
        range_low := (cat_range->'default'->>'low')::NUMERIC;
        range_high := (cat_range->'default'->>'high')::NUMERIC;
      END IF;
    END IF;

    -- Fallback to PDF range
    IF range_low IS NULL AND r.pdf_range_low IS NOT NULL THEN
      range_low := r.pdf_range_low;
      range_high := r.pdf_range_high;
    END IF;

    -- No range at all → unknown
    IF range_low IS NULL OR range_high IS NULL THEN
      new_status := 'unknown';
      UPDATE medical_record_results SET status_flag = new_status WHERE id = r.result_id;
      recomputed_count := recomputed_count + 1;
      CONTINUE;
    END IF;

    -- Compute thresholds
    range_width := range_high - range_low;
    IF range_width <= 0 THEN range_width := 1; END IF;
    borderline_margin := range_width * 0.10;
    critical_margin := range_width * 0.30;

    -- Determine status
    IF r.value < (range_low - critical_margin) THEN
      new_status := 'critical_low';
    ELSIF r.value > (range_high + critical_margin) THEN
      new_status := 'critical_high';
    ELSIF r.value < range_low THEN
      new_status := 'low';
    ELSIF r.value > range_high THEN
      new_status := 'high';
    ELSIF r.value < (range_low + borderline_margin) THEN
      new_status := 'borderline_low';
    ELSIF r.value > (range_high - borderline_margin) THEN
      new_status := 'borderline_high';
    ELSE
      -- Value is within normal range — check for good/excellent
      new_status := 'normal';

      IF cat_optimal IS NOT NULL AND cat_optimal != '{}' AND cat_optimal != 'null' THEN
        opt_exc_low := NULL; opt_exc_high := NULL;
        opt_good_low := NULL; opt_good_high := NULL;

        -- Resolve excellent range (sex-specific first)
        IF user_sex = 'male' AND cat_optimal->'excellent_male' IS NOT NULL AND cat_optimal->'excellent_male' != 'null' THEN
          opt_exc_low := (cat_optimal->'excellent_male'->>'low')::NUMERIC;
          opt_exc_high := (cat_optimal->'excellent_male'->>'high')::NUMERIC;
        ELSIF user_sex = 'female' AND cat_optimal->'excellent_female' IS NOT NULL AND cat_optimal->'excellent_female' != 'null' THEN
          opt_exc_low := (cat_optimal->'excellent_female'->>'low')::NUMERIC;
          opt_exc_high := (cat_optimal->'excellent_female'->>'high')::NUMERIC;
        ELSIF cat_optimal->'excellent' IS NOT NULL AND cat_optimal->'excellent' != 'null' THEN
          opt_exc_low := (cat_optimal->'excellent'->>'low')::NUMERIC;
          opt_exc_high := (cat_optimal->'excellent'->>'high')::NUMERIC;
        END IF;

        -- Resolve good range (sex-specific first)
        IF user_sex = 'male' AND cat_optimal->'good_male' IS NOT NULL AND cat_optimal->'good_male' != 'null' THEN
          opt_good_low := (cat_optimal->'good_male'->>'low')::NUMERIC;
          opt_good_high := (cat_optimal->'good_male'->>'high')::NUMERIC;
        ELSIF user_sex = 'female' AND cat_optimal->'good_female' IS NOT NULL AND cat_optimal->'good_female' != 'null' THEN
          opt_good_low := (cat_optimal->'good_female'->>'low')::NUMERIC;
          opt_good_high := (cat_optimal->'good_female'->>'high')::NUMERIC;
        ELSIF cat_optimal->'good' IS NOT NULL AND cat_optimal->'good' != 'null' THEN
          opt_good_low := (cat_optimal->'good'->>'low')::NUMERIC;
          opt_good_high := (cat_optimal->'good'->>'high')::NUMERIC;
        END IF;

        -- Check excellent first (it's a subset of good)
        IF opt_exc_low IS NOT NULL AND r.value >= opt_exc_low AND r.value <= opt_exc_high THEN
          new_status := 'excellent';
        ELSIF opt_good_low IS NOT NULL AND r.value >= opt_good_low AND r.value <= opt_good_high THEN
          new_status := 'good';
        END IF;
      END IF;
    END IF;

    UPDATE medical_record_results SET status_flag = new_status WHERE id = r.result_id;
    recomputed_count := recomputed_count + 1;
  END LOOP;

  RAISE NOTICE '[008 migration] Reprocessed % results', recomputed_count;
END $$;
