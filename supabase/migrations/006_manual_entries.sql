-- Migration 006: Allow manual test result entries (no linked report)
-- Run this in Supabase SQL Editor

-- Allow null medical_record_id for manual entries
ALTER TABLE medical_record_results
  ALTER COLUMN medical_record_id DROP NOT NULL;

-- Drop the existing foreign key and re-add with ON DELETE SET NULL for orphaned results
-- (The cascade already handles when records are deleted, but manual entries have NULL)
