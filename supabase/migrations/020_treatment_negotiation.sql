-- ============================================
-- Migration 020: Treatment Negotiation
-- Adds treatment_item_status table for per-item
-- review decisions, and extends treatment_plans
-- with review tracking columns.
-- ============================================

-- -------------------------------------------
-- 1. New table: treatment_item_status
-- -------------------------------------------
CREATE TABLE IF NOT EXISTS treatment_item_status (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  treatment_plan_id UUID NOT NULL REFERENCES treatment_plans(id) ON DELETE CASCADE,
  item_type TEXT NOT NULL CHECK (item_type IN ('lifestyle', 'supplement', 'medication')),
  item_key TEXT NOT NULL,
  finding_name TEXT NOT NULL,
  original_recommendation JSONB NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (
    status IN ('pending', 'accepted', 'declined', 'alternative_selected', 'escalated')
  ),
  selected_alternative JSONB DEFAULT NULL,
  decline_reason TEXT DEFAULT NULL,
  escalated_to_tier INTEGER DEFAULT NULL,
  escalation_item JSONB DEFAULT NULL,
  escalation_status TEXT DEFAULT NULL CHECK (
    escalation_status IS NULL OR escalation_status IN ('pending', 'accepted', 'declined')
  ),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Composite index for querying all items for a plan
CREATE INDEX IF NOT EXISTS idx_treatment_item_status_plan
  ON treatment_item_status(treatment_plan_id);

-- Index for user-scoped queries
CREATE INDEX IF NOT EXISTS idx_treatment_item_status_user
  ON treatment_item_status(user_id);

-- Unique constraint: one status row per item in a plan
CREATE UNIQUE INDEX IF NOT EXISTS idx_treatment_item_status_unique
  ON treatment_item_status(treatment_plan_id, item_key);

-- RLS
ALTER TABLE treatment_item_status ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own item statuses"
  ON treatment_item_status FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own item statuses"
  ON treatment_item_status FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own item statuses"
  ON treatment_item_status FOR UPDATE
  USING (auth.uid() = user_id);

-- -------------------------------------------
-- 2. Extend treatment_plans for review tracking
-- -------------------------------------------
ALTER TABLE treatment_plans
  ADD COLUMN IF NOT EXISTS review_status TEXT DEFAULT 'pending';

ALTER TABLE treatment_plans
  ADD COLUMN IF NOT EXISTS finalized_plan JSONB DEFAULT NULL;

ALTER TABLE treatment_plans
  ADD COLUMN IF NOT EXISTS reviewed_at TIMESTAMPTZ DEFAULT NULL;
