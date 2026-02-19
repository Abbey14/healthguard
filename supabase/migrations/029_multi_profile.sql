-- ============================================================
-- Migration 029: Multi-Profile (Family) Support
-- ============================================================
-- Adds a profile layer so one authenticated user can manage
-- health data for multiple people (self, parents, children, etc.)
--
-- Every health data table gets a profile_id column.
-- Existing data migrates to a default "Self" profile.
-- User-level tables (settings, API keys) are NOT affected.
--
-- RUN MANUALLY: supabase db execute < supabase/migrations/029_multi_profile.sql
-- ============================================================


-- ============================================================
-- SECTION 1: Create health_profiles table
-- ============================================================
-- Using "health_profiles" to avoid conflicts with the existing
-- "user_profiles" table (which stores personal health info).

CREATE TABLE IF NOT EXISTS health_profiles (
  id             UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  auth_user_id   UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,

  -- Profile info
  name           TEXT NOT NULL,
  relationship   TEXT NOT NULL DEFAULT 'self'
                   CHECK (relationship IN ('self','spouse','parent','child','sibling','grandparent','friend','other')),

  -- Basic details (used in AI context for this person)
  date_of_birth  DATE,
  age            INTEGER,
  gender         TEXT CHECK (gender IS NULL OR gender IN ('male','female','other','prefer_not_to_say')),
  blood_type     TEXT,
  height_cm      NUMERIC,
  weight_kg      NUMERIC,

  -- Display
  avatar_emoji   TEXT DEFAULT '👤',
  color          TEXT DEFAULT '#3b82f6',

  -- Status
  is_active      BOOLEAN DEFAULT true,
  is_default     BOOLEAN DEFAULT false,
  sort_order     INTEGER DEFAULT 0,

  -- Timestamps
  created_at     TIMESTAMPTZ DEFAULT now(),
  updated_at     TIMESTAMPTZ DEFAULT now()
);

ALTER TABLE health_profiles ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users manage own health profiles"
  ON health_profiles FOR ALL
  USING (auth.uid() = auth_user_id)
  WITH CHECK (auth.uid() = auth_user_id);

CREATE INDEX IF NOT EXISTS idx_health_profiles_user
  ON health_profiles(auth_user_id);

-- Only one default profile per user
CREATE UNIQUE INDEX IF NOT EXISTS idx_health_profiles_default
  ON health_profiles(auth_user_id) WHERE is_default = true;

-- Updated_at trigger
CREATE OR REPLACE FUNCTION update_health_profiles_updated_at()
RETURNS TRIGGER AS $$
BEGIN NEW.updated_at = now(); RETURN NEW; END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trigger_health_profiles_updated_at
  BEFORE UPDATE ON health_profiles
  FOR EACH ROW EXECUTE FUNCTION update_health_profiles_updated_at();


-- ============================================================
-- SECTION 2: Add profile_id to ALL health data tables
-- ============================================================
-- Tables that get profile_id (health data = per-person):
--   user_profiles, medical_conditions, surgical_history,
--   family_members, family_conditions, lifestyle, womens_health,
--   allergies, screening_plans, screening_plan_tests,
--   medical_records, medical_record_results,
--   conversations, messages,
--   health_events, profile_auto_updates,
--   medications_tracker,
--   diagnostic_reports, diagnostic_feedback,
--   treatment_plans, treatment_item_status,
--   lifestyle_diary, lifestyle_daily_summary,
--   checklist_items, checklist_daily, checklist_adherence,
--   body_composition,
--   research_queries,
--   biomarker_history, treatment_targets, longitudinal_analysis,
--   health_image_captures
--
-- Tables that do NOT get profile_id (user-level / reference):
--   user_settings, user_api_keys, test_catalog, medicines,
--   medication_interactions, medication_tips,
--   body_comp_references, supplement_interactions,
--   voting_audit_log

-- Profile tables (from migration 001)
ALTER TABLE user_profiles          ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE medical_conditions     ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE surgical_history       ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE family_members         ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE family_conditions      ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE lifestyle              ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE womens_health          ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE allergies              ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);

-- Screening (migration 002)
ALTER TABLE screening_plans        ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE screening_plan_tests   ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);

-- Medical records (migration 004+)
ALTER TABLE medical_records        ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE medical_record_results ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);

-- Conversations & messages (migration 003)
ALTER TABLE conversations          ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE messages               ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);

-- Health events (migration 010)
ALTER TABLE health_events          ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE profile_auto_updates   ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);

-- Medications (migration 011)
ALTER TABLE medications_tracker    ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);

-- Diagnostics & treatment (migrations 016, 017, 020)
ALTER TABLE diagnostic_reports     ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE diagnostic_feedback    ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE treatment_plans        ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE treatment_item_status  ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);

-- Lifestyle diary (migration 023)
ALTER TABLE lifestyle_diary        ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE lifestyle_daily_summary ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);

-- Checklist (migration 024)
ALTER TABLE checklist_items        ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE checklist_daily        ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE checklist_adherence    ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);

-- Body composition (migration 021)
ALTER TABLE body_composition       ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);

-- Research (migration 022)
ALTER TABLE research_queries       ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);

-- Longitudinal (migration 026)
ALTER TABLE biomarker_history      ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE treatment_targets      ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);
ALTER TABLE longitudinal_analysis  ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);

-- Health camera (migration 027)
ALTER TABLE health_image_captures  ADD COLUMN IF NOT EXISTS profile_id UUID REFERENCES health_profiles(id);


-- ============================================================
-- SECTION 3: Create indexes for profile_id
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_user_profiles_profile          ON user_profiles(profile_id);
CREATE INDEX IF NOT EXISTS idx_medical_conditions_profile     ON medical_conditions(profile_id);
CREATE INDEX IF NOT EXISTS idx_surgical_history_profile       ON surgical_history(profile_id);
CREATE INDEX IF NOT EXISTS idx_family_members_profile         ON family_members(profile_id);
CREATE INDEX IF NOT EXISTS idx_family_conditions_profile      ON family_conditions(profile_id);
CREATE INDEX IF NOT EXISTS idx_lifestyle_profile              ON lifestyle(profile_id);
CREATE INDEX IF NOT EXISTS idx_womens_health_profile          ON womens_health(profile_id);
CREATE INDEX IF NOT EXISTS idx_allergies_profile              ON allergies(profile_id);
CREATE INDEX IF NOT EXISTS idx_screening_plans_profile        ON screening_plans(profile_id);
CREATE INDEX IF NOT EXISTS idx_screening_plan_tests_profile   ON screening_plan_tests(profile_id);
CREATE INDEX IF NOT EXISTS idx_medical_records_profile        ON medical_records(profile_id);
CREATE INDEX IF NOT EXISTS idx_medical_record_results_profile ON medical_record_results(profile_id);
CREATE INDEX IF NOT EXISTS idx_conversations_profile          ON conversations(profile_id);
CREATE INDEX IF NOT EXISTS idx_messages_profile               ON messages(profile_id);
CREATE INDEX IF NOT EXISTS idx_health_events_profile          ON health_events(profile_id);
CREATE INDEX IF NOT EXISTS idx_profile_auto_updates_profile   ON profile_auto_updates(profile_id);
CREATE INDEX IF NOT EXISTS idx_medications_tracker_profile    ON medications_tracker(profile_id);
CREATE INDEX IF NOT EXISTS idx_diagnostic_reports_profile     ON diagnostic_reports(profile_id);
CREATE INDEX IF NOT EXISTS idx_diagnostic_feedback_profile    ON diagnostic_feedback(profile_id);
CREATE INDEX IF NOT EXISTS idx_treatment_plans_profile        ON treatment_plans(profile_id);
CREATE INDEX IF NOT EXISTS idx_treatment_item_status_profile  ON treatment_item_status(profile_id);
CREATE INDEX IF NOT EXISTS idx_lifestyle_diary_profile        ON lifestyle_diary(profile_id);
CREATE INDEX IF NOT EXISTS idx_lifestyle_daily_summary_profile ON lifestyle_daily_summary(profile_id);
CREATE INDEX IF NOT EXISTS idx_checklist_items_profile        ON checklist_items(profile_id);
CREATE INDEX IF NOT EXISTS idx_checklist_daily_profile        ON checklist_daily(profile_id);
CREATE INDEX IF NOT EXISTS idx_checklist_adherence_profile    ON checklist_adherence(profile_id);
CREATE INDEX IF NOT EXISTS idx_body_composition_profile       ON body_composition(profile_id);
CREATE INDEX IF NOT EXISTS idx_research_queries_profile       ON research_queries(profile_id);
CREATE INDEX IF NOT EXISTS idx_biomarker_history_profile      ON biomarker_history(profile_id);
CREATE INDEX IF NOT EXISTS idx_treatment_targets_profile      ON treatment_targets(profile_id);
CREATE INDEX IF NOT EXISTS idx_longitudinal_analysis_profile  ON longitudinal_analysis(profile_id);
CREATE INDEX IF NOT EXISTS idx_health_image_captures_profile  ON health_image_captures(profile_id);


-- ============================================================
-- SECTION 4: Update unique constraints to include profile_id
-- ============================================================
-- Some tables have UNIQUE constraints using user_id that need
-- to become profile-aware for multi-profile support.

-- 4A) checklist_adherence: UNIQUE(user_id, date) → UNIQUE(profile_id, date)
ALTER TABLE checklist_adherence
  DROP CONSTRAINT IF EXISTS checklist_adherence_user_id_date_key;
ALTER TABLE checklist_adherence
  ADD CONSTRAINT checklist_adherence_profile_date_key UNIQUE(profile_id, date);

-- 4B) lifestyle_daily_summary: UNIQUE(user_id, date) → UNIQUE(profile_id, date)
ALTER TABLE lifestyle_daily_summary
  DROP CONSTRAINT IF EXISTS lifestyle_daily_summary_user_id_date_key;
ALTER TABLE lifestyle_daily_summary
  ADD CONSTRAINT lifestyle_daily_summary_profile_date_key UNIQUE(profile_id, date);

-- 4C) biomarker_history: UNIQUE(user_id, report_id, biomarker_name) → UNIQUE(profile_id, report_id, biomarker_name)
ALTER TABLE biomarker_history
  DROP CONSTRAINT IF EXISTS biomarker_history_user_id_report_id_biomarker_name_key;
ALTER TABLE biomarker_history
  ADD CONSTRAINT biomarker_history_profile_report_biomarker_key UNIQUE(profile_id, report_id, biomarker_name);

-- 4D) treatment_targets: UNIQUE(user_id, treatment_plan_id, biomarker_name) → UNIQUE(profile_id, treatment_plan_id, biomarker_name)
ALTER TABLE treatment_targets
  DROP CONSTRAINT IF EXISTS treatment_targets_user_id_treatment_plan_id_biomarker_name_key;
ALTER TABLE treatment_targets
  ADD CONSTRAINT treatment_targets_profile_plan_biomarker_key UNIQUE(profile_id, treatment_plan_id, biomarker_name);

-- 4E) user_profiles: UNIQUE(user_id) → UNIQUE(profile_id)
-- This makes each health_profile map to one user_profiles row
ALTER TABLE user_profiles
  DROP CONSTRAINT IF EXISTS user_profiles_user_id_key;
ALTER TABLE user_profiles
  ADD CONSTRAINT user_profiles_profile_id_key UNIQUE(profile_id);

-- 4F) lifestyle: UNIQUE(user_id) → UNIQUE(profile_id)
ALTER TABLE lifestyle
  DROP CONSTRAINT IF EXISTS lifestyle_user_id_key;
ALTER TABLE lifestyle
  ADD CONSTRAINT lifestyle_profile_id_key UNIQUE(profile_id);

-- 4G) womens_health: UNIQUE(user_id) → UNIQUE(profile_id)
ALTER TABLE womens_health
  DROP CONSTRAINT IF EXISTS womens_health_user_id_key;
ALTER TABLE womens_health
  ADD CONSTRAINT womens_health_profile_id_key UNIQUE(profile_id);

-- NOTE: These tables keep user-level uniqueness (NOT changed):
--   user_settings: UNIQUE(user_id) — settings are per-login
--   user_api_keys: UNIQUE(user_id, key_name) — API keys are per-login


-- ============================================================
-- SECTION 5: Data migration — create default profiles
-- ============================================================
-- Create a default "Self" profile for every user who has ANY data.

-- 5A) Create from users who have medical_records (most likely to have data)
INSERT INTO health_profiles (auth_user_id, name, relationship, is_default, avatar_emoji, color, sort_order)
SELECT DISTINCT user_id, 'Self', 'self', true, '👤', '#3b82f6', 0
FROM medical_records
WHERE user_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- 5B) Also create from user_profiles (might have profile but no records yet)
INSERT INTO health_profiles (auth_user_id, name, relationship, is_default, avatar_emoji, color, sort_order)
SELECT DISTINCT user_id, 'Self', 'self', true, '👤', '#3b82f6', 0
FROM user_profiles
WHERE user_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- 5C) Also create from conversations (might have chatted but no records)
INSERT INTO health_profiles (auth_user_id, name, relationship, is_default, avatar_emoji, color, sort_order)
SELECT DISTINCT user_id, 'Self', 'self', true, '👤', '#3b82f6', 0
FROM conversations
WHERE user_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- 5D) Also from checklist_items
INSERT INTO health_profiles (auth_user_id, name, relationship, is_default, avatar_emoji, color, sort_order)
SELECT DISTINCT user_id, 'Self', 'self', true, '👤', '#3b82f6', 0
FROM checklist_items
WHERE user_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- 5E) Also from lifestyle_diary
INSERT INTO health_profiles (auth_user_id, name, relationship, is_default, avatar_emoji, color, sort_order)
SELECT DISTINCT user_id, 'Self', 'self', true, '👤', '#3b82f6', 0
FROM lifestyle_diary
WHERE user_id IS NOT NULL
ON CONFLICT DO NOTHING;

-- 5F) Catch-all from auth.users (for users who signed up but have no data yet)
INSERT INTO health_profiles (auth_user_id, name, relationship, is_default, avatar_emoji, color, sort_order)
SELECT id, 'Self', 'self', true, '👤', '#3b82f6', 0
FROM auth.users
ON CONFLICT DO NOTHING;


-- ============================================================
-- SECTION 6: Data migration — backfill profile_id on all data
-- ============================================================
-- Set profile_id to the user's default (self) profile for ALL existing rows.

UPDATE user_profiles          SET profile_id = hp.id FROM health_profiles hp WHERE user_profiles.user_id = hp.auth_user_id          AND hp.is_default = true AND user_profiles.profile_id IS NULL;
UPDATE medical_conditions     SET profile_id = hp.id FROM health_profiles hp WHERE medical_conditions.user_id = hp.auth_user_id     AND hp.is_default = true AND medical_conditions.profile_id IS NULL;
UPDATE surgical_history       SET profile_id = hp.id FROM health_profiles hp WHERE surgical_history.user_id = hp.auth_user_id       AND hp.is_default = true AND surgical_history.profile_id IS NULL;
UPDATE family_members         SET profile_id = hp.id FROM health_profiles hp WHERE family_members.user_id = hp.auth_user_id         AND hp.is_default = true AND family_members.profile_id IS NULL;
UPDATE family_conditions      SET profile_id = hp.id FROM health_profiles hp WHERE family_conditions.user_id = hp.auth_user_id      AND hp.is_default = true AND family_conditions.profile_id IS NULL;
UPDATE lifestyle              SET profile_id = hp.id FROM health_profiles hp WHERE lifestyle.user_id = hp.auth_user_id              AND hp.is_default = true AND lifestyle.profile_id IS NULL;
UPDATE womens_health          SET profile_id = hp.id FROM health_profiles hp WHERE womens_health.user_id = hp.auth_user_id          AND hp.is_default = true AND womens_health.profile_id IS NULL;
UPDATE allergies              SET profile_id = hp.id FROM health_profiles hp WHERE allergies.user_id = hp.auth_user_id              AND hp.is_default = true AND allergies.profile_id IS NULL;
UPDATE screening_plans        SET profile_id = hp.id FROM health_profiles hp WHERE screening_plans.user_id = hp.auth_user_id        AND hp.is_default = true AND screening_plans.profile_id IS NULL;
UPDATE screening_plan_tests   SET profile_id = hp.id FROM health_profiles hp WHERE screening_plan_tests.user_id = hp.auth_user_id   AND hp.is_default = true AND screening_plan_tests.profile_id IS NULL;
UPDATE medical_records        SET profile_id = hp.id FROM health_profiles hp WHERE medical_records.user_id = hp.auth_user_id        AND hp.is_default = true AND medical_records.profile_id IS NULL;
UPDATE medical_record_results SET profile_id = hp.id FROM health_profiles hp WHERE medical_record_results.user_id = hp.auth_user_id AND hp.is_default = true AND medical_record_results.profile_id IS NULL;
UPDATE conversations          SET profile_id = hp.id FROM health_profiles hp WHERE conversations.user_id = hp.auth_user_id          AND hp.is_default = true AND conversations.profile_id IS NULL;
UPDATE messages               SET profile_id = hp.id FROM health_profiles hp WHERE messages.user_id = hp.auth_user_id               AND hp.is_default = true AND messages.profile_id IS NULL;
UPDATE health_events          SET profile_id = hp.id FROM health_profiles hp WHERE health_events.user_id = hp.auth_user_id          AND hp.is_default = true AND health_events.profile_id IS NULL;
UPDATE profile_auto_updates   SET profile_id = hp.id FROM health_profiles hp WHERE profile_auto_updates.user_id = hp.auth_user_id   AND hp.is_default = true AND profile_auto_updates.profile_id IS NULL;
UPDATE medications_tracker    SET profile_id = hp.id FROM health_profiles hp WHERE medications_tracker.user_id = hp.auth_user_id    AND hp.is_default = true AND medications_tracker.profile_id IS NULL;
UPDATE diagnostic_reports     SET profile_id = hp.id FROM health_profiles hp WHERE diagnostic_reports.user_id = hp.auth_user_id     AND hp.is_default = true AND diagnostic_reports.profile_id IS NULL;
UPDATE diagnostic_feedback    SET profile_id = hp.id FROM health_profiles hp WHERE diagnostic_feedback.user_id = hp.auth_user_id    AND hp.is_default = true AND diagnostic_feedback.profile_id IS NULL;
UPDATE treatment_plans        SET profile_id = hp.id FROM health_profiles hp WHERE treatment_plans.user_id = hp.auth_user_id        AND hp.is_default = true AND treatment_plans.profile_id IS NULL;
UPDATE treatment_item_status  SET profile_id = hp.id FROM health_profiles hp WHERE treatment_item_status.user_id = hp.auth_user_id  AND hp.is_default = true AND treatment_item_status.profile_id IS NULL;
UPDATE lifestyle_diary        SET profile_id = hp.id FROM health_profiles hp WHERE lifestyle_diary.user_id = hp.auth_user_id        AND hp.is_default = true AND lifestyle_diary.profile_id IS NULL;
UPDATE lifestyle_daily_summary SET profile_id = hp.id FROM health_profiles hp WHERE lifestyle_daily_summary.user_id = hp.auth_user_id AND hp.is_default = true AND lifestyle_daily_summary.profile_id IS NULL;
UPDATE checklist_items        SET profile_id = hp.id FROM health_profiles hp WHERE checklist_items.user_id = hp.auth_user_id        AND hp.is_default = true AND checklist_items.profile_id IS NULL;
UPDATE checklist_daily        SET profile_id = hp.id FROM health_profiles hp WHERE checklist_daily.user_id = hp.auth_user_id        AND hp.is_default = true AND checklist_daily.profile_id IS NULL;
UPDATE checklist_adherence    SET profile_id = hp.id FROM health_profiles hp WHERE checklist_adherence.user_id = hp.auth_user_id    AND hp.is_default = true AND checklist_adherence.profile_id IS NULL;
UPDATE body_composition       SET profile_id = hp.id FROM health_profiles hp WHERE body_composition.user_id = hp.auth_user_id       AND hp.is_default = true AND body_composition.profile_id IS NULL;
UPDATE research_queries       SET profile_id = hp.id FROM health_profiles hp WHERE research_queries.user_id = hp.auth_user_id       AND hp.is_default = true AND research_queries.profile_id IS NULL;
UPDATE biomarker_history      SET profile_id = hp.id FROM health_profiles hp WHERE biomarker_history.user_id = hp.auth_user_id      AND hp.is_default = true AND biomarker_history.profile_id IS NULL;
UPDATE treatment_targets      SET profile_id = hp.id FROM health_profiles hp WHERE treatment_targets.user_id = hp.auth_user_id      AND hp.is_default = true AND treatment_targets.profile_id IS NULL;
UPDATE longitudinal_analysis  SET profile_id = hp.id FROM health_profiles hp WHERE longitudinal_analysis.user_id = hp.auth_user_id  AND hp.is_default = true AND longitudinal_analysis.profile_id IS NULL;
UPDATE health_image_captures  SET profile_id = hp.id FROM health_profiles hp WHERE health_image_captures.user_id = hp.auth_user_id  AND hp.is_default = true AND health_image_captures.profile_id IS NULL;


-- ============================================================
-- SECTION 7: Auto-create default profile for new users
-- ============================================================
-- Trigger on auth.users to create a "Self" profile on signup.
-- NOTE: This may not work on all Supabase plans (auth schema restrictions).
-- Fallback: The app creates the default profile on first login if missing.

CREATE OR REPLACE FUNCTION create_default_health_profile()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.health_profiles (auth_user_id, name, relationship, is_default, avatar_emoji, color, sort_order)
  VALUES (NEW.id, 'Self', 'self', true, '👤', '#3b82f6', 0)
  ON CONFLICT DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Try to create trigger on auth.users — may fail on some Supabase plans
DO $$
BEGIN
  CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION create_default_health_profile();
EXCEPTION WHEN others THEN
  RAISE NOTICE 'Could not create trigger on auth.users — default profile will be created by the app on first login';
END;
$$;


-- ============================================================
-- SECTION 8: Summary
-- ============================================================
-- Tables modified (32): profile_id column added + indexes
-- Unique constraints updated (7): checklist_adherence, lifestyle_daily_summary,
--   biomarker_history, treatment_targets, user_profiles, lifestyle, womens_health
-- Tables NOT modified (user-level): user_settings, user_api_keys
-- Tables NOT modified (reference): test_catalog, medicines, medication_interactions,
--   medication_tips, body_comp_references, supplement_interactions, voting_audit_log
-- Default "Self" profiles created for all existing users
-- All existing data rows backfilled with profile_id
-- New user trigger created (with fallback)
