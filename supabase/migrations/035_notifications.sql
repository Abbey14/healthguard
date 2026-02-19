-- ============================
-- 035: In-App Notification Center
-- ============================
-- Notifications table for grouped in-app notifications
-- with batch actions, browser notification support, and preferences.

CREATE TABLE IF NOT EXISTS notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id),
  profile_id UUID NOT NULL REFERENCES health_profiles(id),

  -- Notification content
  type TEXT NOT NULL,
  -- Types: 'medication_reminder', 'medication_missed', 'diary_reminder',
  --        'checklist_reminder', 'report_processed', 'review_needed',
  --        'adherence_warning', 'abnormal_value', 'treatment_stale'

  title TEXT NOT NULL,
  message TEXT,
  icon TEXT,

  -- Grouping
  group_key TEXT,
  group_date DATE,

  -- Action data
  action_type TEXT,
  action_data JSONB,

  -- Status
  read BOOLEAN DEFAULT false,
  dismissed BOOLEAN DEFAULT false,
  acted_on BOOLEAN DEFAULT false,

  -- Metadata
  priority TEXT DEFAULT 'normal' CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  expires_at TIMESTAMPTZ,

  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX idx_notifications_user ON notifications(user_id);
CREATE INDEX idx_notifications_profile ON notifications(profile_id, created_at DESC);
CREATE INDEX idx_notifications_unread ON notifications(profile_id, read, dismissed) WHERE read = false AND dismissed = false;
CREATE INDEX idx_notifications_group ON notifications(profile_id, group_key);
CREATE INDEX idx_notifications_type_date ON notifications(profile_id, type, group_date);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage own notifications"
  ON notifications FOR ALL
  USING (auth.uid() = user_id);

CREATE TRIGGER set_notifications_updated_at
  BEFORE UPDATE ON notifications
  FOR EACH ROW
  EXECUTE FUNCTION update_updated_at_column();

-- Add notification preferences to user_settings
ALTER TABLE user_settings ADD COLUMN IF NOT EXISTS notification_preferences JSONB DEFAULT '{
  "medication_reminder": true,
  "diary_reminder": true,
  "checklist_reminder": true,
  "report_processed": true,
  "adherence_warning": true,
  "abnormal_values": true,
  "review_suggestions": true,
  "browser_notifications": false
}'::jsonb;
