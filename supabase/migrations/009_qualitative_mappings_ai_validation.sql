-- ============================================================
-- 009_qualitative_mappings_ai_validation.sql
-- Fixes: zero_is_ideal gaps, qualitative text mappings, AI validation
-- Run AFTER 008_good_excellent_zero_ideal.sql
-- ============================================================

-- =====================================================================
-- PART 1: Add qualitative_mappings JSONB column to test_catalog
-- Maps text values to status flags for tests with qualitative results
-- Structure: {"negative": "good", "pale yellow": "good", "clear": "good", ...}
-- =====================================================================

ALTER TABLE test_catalog ADD COLUMN IF NOT EXISTS qualitative_mappings JSONB NOT NULL DEFAULT '{}';

-- =====================================================================
-- PART 2: Add ai_validated column to medical_record_results
-- Tracks whether the AI validation pass has reviewed this result
-- =====================================================================

ALTER TABLE medical_record_results ADD COLUMN IF NOT EXISTS ai_validated BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE medical_record_results ADD COLUMN IF NOT EXISTS ai_validation_notes TEXT;

-- =====================================================================
-- PART 3: Extend zero_is_ideal to cover ALL urine microscopy tests
-- These were missing from migration 008
-- =====================================================================

UPDATE test_catalog SET zero_is_ideal = TRUE
WHERE standardized_name IN (
  -- Additional urine microscopy tests not covered by 008
  'Epithelial Cells (Urine)',
  'Red Blood Cells (Urine)',
  'White Blood Cells (Urine)',
  'Pus Cells (Urine)',
  'Bacteria Cocci (Urine)',
  'Bacteria Rod (Urine)',
  'Bacteria Bacilli (Urine)',
  'Amorphous Material (Urine)',
  'Squamous Epithelial Cells (Urine)',
  'Transitional Epithelial Cells (Urine)',
  'Renal Epithelial Cells (Urine)',
  'Hyaline Casts (Urine)',
  'Granular Casts (Urine)',
  'WBC Casts (Urine)',
  'RBC Casts (Urine)',
  'Triple Phosphate Crystals (Urine)',
  'Calcium Oxalate Crystals (Urine)',
  'Uric Acid Crystals (Urine)',
  'Spermatozoa (Urine)',
  'Parasites (Urine)'
);

-- Also do a broader catch — anything in Urine Analysis with a range starting at 0
-- should be zero_is_ideal (heuristic: for microscopy, 0 is always ideal)
UPDATE test_catalog SET zero_is_ideal = TRUE
WHERE category = 'Urine Analysis'
  AND zero_is_ideal = FALSE
  AND reference_range IS NOT NULL
  AND reference_range != '{}'
  AND reference_range != 'null'
  AND (
    (reference_range->'default'->>'low')::NUMERIC = 0
    OR standardized_name ILIKE '%urine%'
    OR standardized_name ILIKE '%(urine)%'
  );

-- =====================================================================
-- PART 4: Qualitative mappings for urine tests with text-based results
-- =====================================================================

-- Urine Colour / Color
UPDATE test_catalog SET qualitative_mappings = '{
  "pale yellow": "good",
  "light yellow": "good",
  "straw": "good",
  "yellow": "normal",
  "dark yellow": "borderline_high",
  "amber": "high",
  "brown": "high",
  "dark brown": "critical_high",
  "red": "critical_high",
  "pink": "critical_high",
  "orange": "high",
  "green": "high",
  "blue": "high",
  "cloudy": "high",
  "colorless": "normal"
}'
WHERE standardized_name IN ('Urine Colour', 'Urine Color', 'Colour (Urine)', 'Color (Urine)');

-- Urine Clarity / Appearance / Transparency
UPDATE test_catalog SET qualitative_mappings = '{
  "clear": "good",
  "transparent": "good",
  "slightly hazy": "normal",
  "slightly turbid": "borderline_high",
  "hazy": "borderline_high",
  "turbid": "high",
  "cloudy": "high",
  "very turbid": "critical_high",
  "opaque": "critical_high"
}'
WHERE standardized_name IN ('Urine Clarity', 'Urine Appearance', 'Appearance (Urine)', 'Transparency (Urine)', 'Clarity (Urine)');

-- All zero_is_ideal tests: map negative/absent text → "good", positive text → "high"
-- This covers: Urine Blood, Urine Protein, Urine Glucose, Urine Ketones,
--              Urine Bilirubin, Urine Nitrite, Urine Leukocyte Esterase, HBsAg, etc.
UPDATE test_catalog SET qualitative_mappings = '{
  "negative": "good",
  "non-reactive": "good",
  "non reactive": "good",
  "not detected": "good",
  "absent": "good",
  "nil": "good",
  "none": "good",
  "normal": "good",
  "not seen": "good",
  "none seen": "good",
  "not present": "good",
  "trace": "normal",
  "positive": "high",
  "reactive": "high",
  "detected": "high",
  "present": "high",
  "moderate": "high",
  "many": "critical_high",
  "large": "critical_high",
  "strongly positive": "critical_high",
  "1+": "borderline_high",
  "2+": "high",
  "3+": "critical_high",
  "4+": "critical_high",
  "+": "borderline_high",
  "++": "high",
  "+++": "critical_high",
  "++++": "critical_high",
  "few": "borderline_high",
  "occasional": "borderline_high",
  "rare": "normal",
  "plenty": "critical_high",
  "loaded": "critical_high",
  "tntc": "critical_high",
  "numerous": "critical_high"
}'
WHERE zero_is_ideal = TRUE
  AND (qualitative_mappings = '{}' OR qualitative_mappings IS NULL);

-- Urine pH
UPDATE test_catalog SET qualitative_mappings = '{
  "acidic": "normal",
  "alkaline": "normal",
  "neutral": "normal"
}'
WHERE standardized_name IN ('Urine pH', 'pH (Urine)');

-- =====================================================================
-- PART 5: Reprocess ALL existing results with qualitative mappings
-- This fixes "Unknown" statuses on text-based results
-- =====================================================================

DO $$
DECLARE
  r RECORD;
  qual_map JSONB;
  mapped_status TEXT;
  val_lower TEXT;
  cat_zero_ideal BOOLEAN;
  recomputed_count INTEGER := 0;
BEGIN
  FOR r IN
    SELECT
      mrr.id AS result_id,
      mrr.value,
      mrr.value_text,
      mrr.status_flag,
      mrr.test_catalog_id,
      tc.zero_is_ideal AS cat_zero_is_ideal,
      tc.qualitative_mappings AS cat_qual_map,
      tc.reference_range AS catalog_range
    FROM medical_record_results mrr
    LEFT JOIN test_catalog tc ON mrr.test_catalog_id = tc.id
  LOOP
    cat_zero_ideal := COALESCE(r.cat_zero_is_ideal, FALSE);
    qual_map := r.cat_qual_map;

    -- ===== Fix 1: zero_is_ideal tests with value = 0 or small positive =====
    IF cat_zero_ideal AND r.value IS NOT NULL THEN
      IF r.value = 0 OR r.value < 0 THEN
        IF r.status_flag != 'good' THEN
          UPDATE medical_record_results SET status_flag = 'good' WHERE id = r.result_id;
          recomputed_count := recomputed_count + 1;
        END IF;
        CONTINUE;
      ELSIF r.value > 0 AND r.value <= 1.0 THEN
        -- Very low positive values on zero_is_ideal tests (e.g., 0.2, 0.3)
        -- These are essentially negligible — should be "good" or at most "normal"
        IF r.status_flag NOT IN ('good', 'normal') THEN
          UPDATE medical_record_results SET status_flag = 'good' WHERE id = r.result_id;
          recomputed_count := recomputed_count + 1;
        END IF;
        CONTINUE;
      END IF;
    END IF;

    -- ===== Fix 2: Text-based results with qualitative mappings =====
    IF r.value IS NULL AND r.value_text IS NOT NULL THEN
      val_lower := LOWER(TRIM(r.value_text));

      -- Check qualitative_mappings first
      IF qual_map IS NOT NULL AND qual_map != '{}' AND qual_map != 'null' THEN
        mapped_status := qual_map->>val_lower;
        IF mapped_status IS NOT NULL AND r.status_flag != mapped_status THEN
          UPDATE medical_record_results SET status_flag = mapped_status WHERE id = r.result_id;
          recomputed_count := recomputed_count + 1;
          CONTINUE;
        END IF;
      END IF;

      -- Fallback: zero_is_ideal tests with negative text → good
      IF cat_zero_ideal THEN
        IF val_lower IN (
          'negative', 'non-reactive', 'non reactive', 'not detected',
          'absent', 'nil', 'none', 'normal', '0',
          'not seen', 'none seen', 'not present', 'trace'
        ) THEN
          IF r.status_flag != 'good' THEN
            UPDATE medical_record_results SET status_flag = 'good' WHERE id = r.result_id;
            recomputed_count := recomputed_count + 1;
          END IF;
        ELSIF val_lower IN (
          'positive', 'reactive', 'detected', 'present'
        ) THEN
          IF r.status_flag NOT IN ('high', 'critical_high') THEN
            UPDATE medical_record_results SET status_flag = 'high' WHERE id = r.result_id;
            recomputed_count := recomputed_count + 1;
          END IF;
        END IF;
        CONTINUE;
      END IF;
    END IF;
  END LOOP;

  RAISE NOTICE '[009 migration] Reprocessed % results with qualitative/zero_is_ideal fixes', recomputed_count;
END $$;
