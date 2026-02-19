-- ============================
-- 034: Onboarding Tracking
-- ============================
-- Adds onboarding-related columns to user_settings table.
-- Tracks whether a user has completed onboarding, which step they're on,
-- and whether they skipped any steps.

-- Add onboarding columns to existing user_settings table
ALTER TABLE user_settings
  ADD COLUMN IF NOT EXISTS onboarding_completed BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS onboarding_step INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS onboarding_skipped BOOLEAN DEFAULT false,
  ADD COLUMN IF NOT EXISTS onboarding_completed_at TIMESTAMPTZ;
