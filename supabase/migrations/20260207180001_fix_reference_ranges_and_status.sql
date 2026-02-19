-- ============================================================
-- 016_fix_reference_ranges_and_status.sql
-- CRITICAL FIX: Correct reference ranges in test_catalog
-- and reprocess ALL test results with proper status tagging
-- ============================================================

-- =====================================================================
-- PART 1: Fix WRONG reference ranges in test_catalog
-- Using standard Indian adult clinical laboratory reference ranges
-- =====================================================================

-- 1. WBC Count: UNIT MISMATCH
-- Catalog has cells/uL with range 4000-11000, but Indian labs report in thou/mm3 (e.g., 6.1)
-- 6.1 thou/mm3 = 6100 cells/uL = PERFECTLY NORMAL
-- Fix: Change unit and range to match Indian lab reporting format
UPDATE test_catalog
SET unit = 'thou/mm3',
    reference_range = '{"default": {"low": 4.0, "high": 11.0}}'
WHERE standardized_name = 'WBC Count';

-- 2. Eosinophils: Range too narrow
-- Catalog: 1-4%, Standard Indian range: 1-6%
UPDATE test_catalog
SET reference_range = '{"default": {"low": 1, "high": 6}}'
WHERE standardized_name = 'Eosinophils';

-- 3. Monocytes: Range too narrow
-- Catalog: 2-8%, Standard Indian range: 2-10%
UPDATE test_catalog
SET reference_range = '{"default": {"low": 2, "high": 10}}'
WHERE standardized_name = 'Monocytes';

-- 4. TIBC: Range too narrow
-- Catalog: 250-370, Standard Indian range: 250-450 ug/dL
UPDATE test_catalog
SET reference_range = '{"default": {"low": 250, "high": 450}}'
WHERE standardized_name = 'TIBC';

-- 5. Hematocrit: Male range too narrow
-- Catalog male: 38.3-48.6%, Standard: male 40-54%, female 36-48%
UPDATE test_catalog
SET reference_range = '{"male": {"low": 40.0, "high": 54.0}, "female": {"low": 36.0, "high": 48.0}}'
WHERE standardized_name = 'Hematocrit';

-- 6. RBC Count: Male range too narrow
-- Catalog male: 4.5-5.5 M/uL, Standard: male 4.5-6.1, female 4.0-5.4
UPDATE test_catalog
SET reference_range = '{"male": {"low": 4.5, "high": 6.1}, "female": {"low": 4.0, "high": 5.4}}'
WHERE standardized_name = 'RBC Count';

-- 7. Indirect Bilirubin: Range too narrow
-- Catalog: 0.1-0.9, Standard: 0.0-1.1 mg/dL
-- Gilbert's syndrome (common, benign) can cause values up to 2-3
UPDATE test_catalog
SET reference_range = '{"default": {"low": 0.0, "high": 1.1}}'
WHERE standardized_name = 'Indirect Bilirubin';

-- 8. Direct Bilirubin: Range too narrow
-- Catalog: 0.0-0.3, Standard: 0.0-0.4 mg/dL
UPDATE test_catalog
SET reference_range = '{"default": {"low": 0.0, "high": 0.4}}'
WHERE standardized_name = 'Direct Bilirubin';

-- 9. Total Bilirubin: Slightly expand
-- Catalog: 0.1-1.2, Standard: 0.1-1.2 (keeping this, but note Gilbert's can go higher)
-- Already OK, no change needed

-- 10. Vitamin D: Fix unit mismatch handling
-- Catalog uses ng/mL (30-100), but some Indian labs report in nmol/L (75-250)
-- The value 107.78 nmol/L ÷ 2.496 = 43.2 ng/mL = NORMAL
-- We'll handle this in the reprocessing logic below
-- The catalog range is correct at 30-100 ng/mL

-- 11. Uric Acid: Male range slightly narrow
-- Catalog male: 3.4-7.0, Standard: 3.5-7.2
UPDATE test_catalog
SET reference_range = '{"male": {"low": 3.5, "high": 7.2}, "female": {"low": 2.4, "high": 6.0}}'
WHERE standardized_name = 'Uric Acid';

-- 12. Neutrophils: Range seems narrow (40-70), standard is 40-80%
-- But 40-70 is more clinically accepted as "ideal", 70-80 is acceptable
-- Expand slightly to 40-75% to avoid false positives
UPDATE test_catalog
SET reference_range = '{"default": {"low": 40, "high": 75}}'
WHERE standardized_name = 'Neutrophils';

-- 13. RDW: Catalog 11.5-14.5%, which is correct standard range. Keep it.

-- 14. Ferritin: Ensure proper male/female ranges
-- Standard: Male 20-250, Female 10-120 ng/mL
UPDATE test_catalog
SET reference_range = '{"male": {"low": 20, "high": 250}, "female": {"low": 10, "high": 120}}'
WHERE standardized_name = 'Ferritin';

-- 15. Transferrin Saturation: Standard 20-50%, already correct in catalog

-- 16. VLDL: Standard <30, catalog has 2-30. Keep it.

-- 17. hs-CRP / hsCRP: Catalog 0-3.0, but optimal is <1.0
-- AHA risk categories: <1 = low risk, 1-3 = moderate, >3 = high
-- Keep 0-3 as reference range, that's correct

-- 18. Basophils: Catalog 0-1%, standard is 0-1%. Correct.

-- 19. A/G Ratio: Catalog 1.1-2.5, standard 0.8-2.0 (more common)
-- Many normal Indians have A/G ratio around 0.9-1.0
UPDATE test_catalog
SET reference_range = '{"default": {"low": 0.8, "high": 2.0}}'
WHERE standardized_name = 'A/G Ratio';


-- =====================================================================
-- PART 2: COMPREHENSIVE REPROCESSING OF ALL TEST RESULTS
-- Fixes status_flag for every result using corrected catalog ranges
-- Handles: unit mismatches (nmol/L vs ng/mL for Vitamin D),
--          zero-value urine tests without catalog, borderline/critical margins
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
  cat_unit TEXT;
  cat_name TEXT;
  opt_good_low NUMERIC;
  opt_good_high NUMERIC;
  opt_exc_low NUMERIC;
  opt_exc_high NUMERIC;
  converted_value NUMERIC;
  recomputed_count INTEGER := 0;
BEGIN
  FOR r IN
    SELECT
      mrr.id AS result_id,
      mrr.value,
      mrr.value_text,
      mrr.unit AS result_unit,
      mrr.reference_range_low AS pdf_range_low,
      mrr.reference_range_high AS pdf_range_high,
      mrr.test_catalog_id,
      mrr.user_id,
      mrr.test_name_standardized,
      tc.reference_range AS catalog_range,
      tc.zero_is_ideal AS cat_zero_is_ideal,
      tc.optimal_range AS cat_optimal_range,
      tc.unit AS catalog_unit,
      tc.standardized_name AS catalog_name
    FROM medical_record_results mrr
    LEFT JOIN test_catalog tc ON mrr.test_catalog_id = tc.id
  LOOP
    cat_zero_ideal := COALESCE(r.cat_zero_is_ideal, FALSE);
    cat_optimal := r.cat_optimal_range;
    cat_unit := r.catalog_unit;
    cat_name := COALESCE(r.catalog_name, r.test_name_standardized);

    -- ============================================
    -- SPECIAL CASE: Urine tests with value=0 and no catalog
    -- These are almost always zero-is-ideal tests
    -- ============================================
    IF r.test_catalog_id IS NULL
       AND r.test_name_standardized LIKE 'Urine%'
       AND r.value IS NOT NULL
       AND r.value = 0 THEN
      new_status := 'good';
      UPDATE medical_record_results SET status_flag = new_status WHERE id = r.result_id;
      recomputed_count := recomputed_count + 1;
      CONTINUE;
    END IF;

    -- SPECIAL CASE: Urine tests with text "Negative"/"Normal" and no catalog
    IF r.test_catalog_id IS NULL
       AND r.test_name_standardized LIKE 'Urine%'
       AND r.value IS NULL
       AND r.value_text IS NOT NULL
       AND LOWER(TRIM(r.value_text)) IN (
         'negative', 'non-reactive', 'non reactive', 'not detected',
         'absent', 'nil', 'none', 'normal', '0',
         'not seen', 'none seen', 'not present', 'trace',
         'pale yellow', 'light yellow', 'straw', 'yellow', 'clear', 'transparent'
       ) THEN
      new_status := 'good';
      UPDATE medical_record_results SET status_flag = new_status WHERE id = r.result_id;
      recomputed_count := recomputed_count + 1;
      CONTINUE;
    END IF;

    -- ============================================
    -- Handle zero_is_ideal tests (with catalog)
    -- ============================================
    IF cat_zero_ideal THEN
      IF r.value IS NULL THEN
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
      ELSIF r.value = 0 OR r.value < 0 THEN
        new_status := 'good';
      ELSIF r.value <= 1.0 THEN
        new_status := 'good'; -- negligible
      ELSE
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

    -- ============================================
    -- Handle text-only results (non zero_is_ideal)
    -- ============================================
    IF r.value IS NULL THEN
      new_status := 'unknown';
      UPDATE medical_record_results SET status_flag = new_status WHERE id = r.result_id;
      recomputed_count := recomputed_count + 1;
      CONTINUE;
    END IF;

    -- ============================================
    -- Get user sex for sex-specific ranges
    -- ============================================
    SELECT sex INTO user_sex FROM user_profiles WHERE user_id = r.user_id LIMIT 1;

    -- ============================================
    -- UNIT CONVERSION: Handle Vitamin D nmol/L → ng/mL
    -- ============================================
    converted_value := r.value;
    IF cat_name = 'Vitamin D (25-OH)' AND r.result_unit = 'nmol/L' AND cat_unit = 'ng/mL' THEN
      converted_value := r.value / 2.496; -- Convert nmol/L to ng/mL
    END IF;

    -- ============================================
    -- Determine reference range
    -- Priority: catalog sex-specific → catalog default → PDF range
    -- ============================================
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

      -- Fallback to any available sex range
      IF range_low IS NULL THEN
        IF cat_range->'male' IS NOT NULL AND cat_range->'male' != 'null' THEN
          range_low := (cat_range->'male'->>'low')::NUMERIC;
          range_high := (cat_range->'male'->>'high')::NUMERIC;
        ELSIF cat_range->'female' IS NOT NULL AND cat_range->'female' != 'null' THEN
          range_low := (cat_range->'female'->>'low')::NUMERIC;
          range_high := (cat_range->'female'->>'high')::NUMERIC;
        END IF;
      END IF;
    END IF;

    -- Fallback to PDF-extracted range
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

    -- ============================================
    -- Compute status with borderline, critical, good, excellent
    -- ============================================
    range_width := range_high - range_low;
    IF range_width <= 0 THEN range_width := 1; END IF;
    borderline_margin := range_width * 0.10;
    critical_margin := range_width * 0.30;

    IF converted_value < (range_low - critical_margin) THEN
      new_status := 'critical_low';
    ELSIF converted_value > (range_high + critical_margin) THEN
      new_status := 'critical_high';
    ELSIF converted_value < range_low THEN
      new_status := 'low';
    ELSIF converted_value > range_high THEN
      new_status := 'high';
    ELSIF converted_value < (range_low + borderline_margin) THEN
      new_status := 'borderline_low';
    ELSIF converted_value > (range_high - borderline_margin) THEN
      new_status := 'borderline_high';
    ELSE
      -- Within normal range — check for good/excellent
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
        IF opt_exc_low IS NOT NULL AND converted_value >= opt_exc_low AND converted_value <= opt_exc_high THEN
          new_status := 'excellent';
        ELSIF opt_good_low IS NOT NULL AND converted_value >= opt_good_low AND converted_value <= opt_good_high THEN
          new_status := 'good';
        END IF;
      END IF;
    END IF;

    UPDATE medical_record_results SET status_flag = new_status WHERE id = r.result_id;
    recomputed_count := recomputed_count + 1;
  END LOOP;

  RAISE NOTICE '[016 migration] Reprocessed % results with corrected reference ranges', recomputed_count;
END $$;


-- =====================================================================
-- PART 3: Also delete existing diagnostic reports to force re-triage
-- =====================================================================
DELETE FROM diagnostic_reports;
