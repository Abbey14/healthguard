-- Backfill profile_id on all existing user-data rows.
-- Sets profile_id to the user's default (is_default=true) health profile
-- for any row where profile_id IS NULL.
-- This is a one-time migration after adding multi-profile support.

DO $$
DECLARE
  tables_to_update text[] := ARRAY[
    'medical_records',
    'medical_record_results',
    'biomarker_history',
    'medications_tracker',
    'medical_conditions',
    'allergies',
    'family_history',
    'surgical_history',
    'lifestyle_profiles',
    'lifestyle_diary',
    'lifestyle_daily_summary',
    'body_composition',
    'wearable_data',
    'health_events',
    'health_image_captures',
    'checklist_items',
    'treatment_plans',
    'treatment_targets',
    'diagnostic_reports',
    'voting_audit_log',
    'longitudinal_analysis',
    'screening_plans',
    'screening_plan_tests',
    'research_queries',
    'user_profiles',
    'profile_auto_updates',
    'womens_health',
    'current_medications',
    'supplement_interactions',
    'medication_interactions',
    'medication_tips'
  ];
  tbl text;
  col_exists boolean;
  user_col_exists boolean;
  rows_updated int;
  total_updated int := 0;
BEGIN
  FOR i IN 1..array_length(tables_to_update, 1) LOOP
    tbl := tables_to_update[i];

    -- Check if table exists and has profile_id column
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = tbl AND column_name = 'profile_id'
    ) INTO col_exists;

    -- Check if table has user_id column
    SELECT EXISTS (
      SELECT 1 FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = tbl AND column_name = 'user_id'
    ) INTO user_col_exists;

    IF col_exists AND user_col_exists THEN
      EXECUTE format(
        'UPDATE public.%I t
         SET profile_id = hp.id
         FROM public.health_profiles hp
         WHERE hp.auth_user_id = t.user_id
           AND hp.is_default = true
           AND t.profile_id IS NULL',
        tbl
      );
      GET DIAGNOSTICS rows_updated = ROW_COUNT;
      total_updated := total_updated + rows_updated;
      RAISE NOTICE 'Table %: updated % rows', tbl, rows_updated;
    ELSE
      RAISE NOTICE 'Table %: skipped (col_exists=%, user_col_exists=%)', tbl, col_exists, user_col_exists;
    END IF;
  END LOOP;

  RAISE NOTICE 'Total rows updated: %', total_updated;
END $$;
