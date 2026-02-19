// ============================
// In-App Notification Service
// ============================
// Generates, groups, and manages in-app notifications.
// Handles batch actions (mark all meds taken), browser notifications,
// and notification preferences. Named InAppNotificationService to
// avoid conflict with the existing toast NotificationService.

import { Injectable, signal, computed } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { NotificationService } from './notification.service'; // toast service

// ============================
// Types & Interfaces
// ============================

export type NotificationType =
  'medication_reminder' | 'medication_missed' | 'diary_reminder' |
  'checklist_reminder' | 'report_processed' | 'review_needed' |
  'adherence_warning' | 'abnormal_value' | 'treatment_stale';

export interface AppNotification {
  id: string;
  user_id: string;
  profile_id: string;
  type: NotificationType;
  title: string;
  message: string;
  icon: string;
  group_key: string;
  group_date: string;
  action_type: string;
  action_data: any;
  read: boolean;
  dismissed: boolean;
  acted_on: boolean;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  expires_at: string | null;
  created_at: string;
}

export interface GroupedNotification {
  type: NotificationType;
  group_key: string;
  group_date: string;
  title: string;
  icon: string;
  priority: 'low' | 'normal' | 'high' | 'urgent';
  items: AppNotification[];
  unreadCount: number;
  action_type: string;
  action_data: any;
  latestCreatedAt: string;
  dayLabel: string;
  itemSummary: string;
}

export interface NotificationPreferences {
  medication_reminder: boolean;
  diary_reminder: boolean;
  checklist_reminder: boolean;
  report_processed: boolean;
  adherence_warning: boolean;
  abnormal_values: boolean;
  review_suggestions: boolean;
  browser_notifications: boolean;
}

export const NOTIFICATION_TYPE_CONFIG: Record<NotificationType, {
  icon: string;
  color: string;
  bgColor: string;
  borderColor: string;
  label: string;
}> = {
  medication_reminder: { icon: '\uD83D\uDC8A', color: '#1d4ed8', bgColor: '#eff6ff', borderColor: '#bfdbfe', label: 'Medication Reminder' },
  medication_missed:   { icon: '\uD83D\uDC8A', color: '#dc2626', bgColor: '#fef2f2', borderColor: '#fecaca', label: 'Medications Missed' },
  diary_reminder:      { icon: '\uD83D\uDCDD', color: '#7c3aed', bgColor: '#f5f3ff', borderColor: '#ddd6fe', label: 'Diary Reminder' },
  checklist_reminder:  { icon: '\u2611\uFE0F', color: '#059669', bgColor: '#ecfdf5', borderColor: '#a7f3d0', label: 'Checklist Reminder' },
  report_processed:    { icon: '\uD83D\uDCCA', color: '#0284c7', bgColor: '#f0f9ff', borderColor: '#bae6fd', label: 'Report Ready' },
  review_needed:       { icon: '\uD83E\uDDEA', color: '#d97706', bgColor: '#fffbeb', borderColor: '#fde68a', label: 'Review Needed' },
  adherence_warning:   { icon: '\u26A0\uFE0F', color: '#ea580c', bgColor: '#fff7ed', borderColor: '#fed7aa', label: 'Adherence Alert' },
  abnormal_value:      { icon: '\uD83D\uDD34', color: '#dc2626', bgColor: '#fef2f2', borderColor: '#fecaca', label: 'Abnormal Value' },
  treatment_stale:     { icon: '\uD83D\uDD04', color: '#6366f1', bgColor: '#eef2ff', borderColor: '#c7d2fe', label: 'Treatment Update' },
};

function getDefaultPreferences(): NotificationPreferences {
  return {
    medication_reminder: true,
    diary_reminder: true,
    checklist_reminder: true,
    report_processed: true,
    adherence_warning: true,
    abnormal_values: true,
    review_suggestions: true,
    browser_notifications: false,
  };
}

@Injectable({ providedIn: 'root' })
export class InAppNotificationService {
  // ============================
  // State
  // ============================
  notifications = signal<GroupedNotification[]>([]);
  unreadCount = signal(0);
  loading = signal(false);
  panelOpen = signal(false);
  browserPermission = signal<NotificationPermission>('default');

  private generationInterval: any;
  private browserCheckInterval: any;
  private initialized = false;

  constructor(
    private supabase: SupabaseService,
    private profileService: HealthProfileService,
    private toast: NotificationService,
  ) {}

  // ============================
  // INITIALIZATION
  // ============================

  async initialize(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    // Load existing notifications
    await this.loadNotifications();

    // Generate new notifications
    await this.generateNotifications();

    // Check browser notification permission
    if (typeof window !== 'undefined' && 'Notification' in window) {
      this.browserPermission.set(Notification.permission);
    }

    // Periodic generation (every 30 min)
    this.generationInterval = setInterval(() => {
      this.generateNotifications();
    }, 30 * 60 * 1000);

    // Browser notification check (every 5 min)
    this.browserCheckInterval = setInterval(() => {
      this.checkAndSendBrowserNotifications();
    }, 5 * 60 * 1000);
  }

  destroy(): void {
    if (this.generationInterval) clearInterval(this.generationInterval);
    if (this.browserCheckInterval) clearInterval(this.browserCheckInterval);
    this.initialized = false;
  }

  // ============================
  // LOAD & GROUP
  // ============================

  async loadNotifications(): Promise<void> {
    const profileId = this.profileService.activeProfileId();
    if (!profileId) return;

    this.loading.set(true);
    try {
      const fourteenDaysAgo = new Date();
      fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

      const { data, error } = await this.supabase
        .from('notifications')
        .select('*')
        .eq('profile_id', profileId)
        .eq('dismissed', false)
        .gte('created_at', fourteenDaysAgo.toISOString())
        .order('created_at', { ascending: false })
        .limit(200);

      if (error) throw error;

      const grouped = this.groupNotifications(data || []);
      this.notifications.set(grouped);

      const unread = (data || []).filter((n: any) => !n.read && !n.dismissed).length;
      this.unreadCount.set(unread);
    } catch (err) {
      console.error('[InAppNotification] loadNotifications error:', err);
    } finally {
      this.loading.set(false);
    }
  }

  private groupNotifications(raw: any[]): GroupedNotification[] {
    const groups = new Map<string, AppNotification[]>();

    for (const notif of raw) {
      const key = notif.group_key || `${notif.type}:${notif.group_date || notif.created_at?.split('T')[0]}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(notif);
    }

    const result: GroupedNotification[] = [];

    for (const [key, items] of groups) {
      const first = items[0];
      const config = NOTIFICATION_TYPE_CONFIG[first.type as NotificationType];
      const date = first.group_date || first.created_at?.split('T')[0] || '';

      // Build combined action data
      let combinedActionData: any = {};
      if (first.type === 'medication_reminder' || first.type === 'medication_missed') {
        const medIds = new Set<string>();
        const medNames: string[] = [];
        for (const item of items) {
          if (item.action_data?.medication_ids) {
            item.action_data.medication_ids.forEach((id: string) => medIds.add(id));
          }
          if (item.action_data?.medication_names) {
            item.action_data.medication_names.forEach((n: string) => {
              if (!medNames.includes(n)) medNames.push(n);
            });
          }
        }
        combinedActionData = {
          medication_ids: [...medIds],
          medication_names: medNames,
          date,
          route: '/medications',
        };
      } else {
        combinedActionData = first.action_data || {};
      }

      // Build summary
      let itemSummary = '';
      if (first.type === 'medication_reminder') {
        const count = combinedActionData.medication_ids?.length || items.length;
        itemSummary = `${count} medication${count > 1 ? 's' : ''} to take`;
      } else if (first.type === 'medication_missed') {
        const count = combinedActionData.medication_ids?.length || items.length;
        itemSummary = `${count} medication${count > 1 ? 's' : ''} not logged`;
      } else if (first.type === 'checklist_reminder') {
        itemSummary = `${items.length} checklist item${items.length > 1 ? 's' : ''} remaining`;
      } else {
        itemSummary = first.message || '';
      }

      result.push({
        type: first.type as NotificationType,
        group_key: key,
        group_date: date,
        title: first.title,
        icon: config?.icon || '\uD83D\uDD14',
        priority: this.getHighestPriority(items),
        items,
        unreadCount: items.filter(i => !i.read).length,
        action_type: first.action_type,
        action_data: combinedActionData,
        latestCreatedAt: items[0].created_at,
        dayLabel: this.getDayLabel(date),
        itemSummary,
      });
    }

    // Sort: today first, then by priority, then by date desc
    result.sort((a, b) => {
      const today = new Date().toISOString().split('T')[0];
      const aToday = a.group_date === today ? 1 : 0;
      const bToday = b.group_date === today ? 1 : 0;
      if (aToday !== bToday) return bToday - aToday;

      const priorityOrder: Record<string, number> = { urgent: 4, high: 3, normal: 2, low: 1 };
      const aPri = priorityOrder[a.priority] || 0;
      const bPri = priorityOrder[b.priority] || 0;
      if (aPri !== bPri) return bPri - aPri;

      return new Date(b.latestCreatedAt).getTime() - new Date(a.latestCreatedAt).getTime();
    });

    return result;
  }

  getDayLabel(dateStr: string): string {
    if (!dateStr) return '';
    const today = new Date();
    const todayStr = today.toISOString().split('T')[0];

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toISOString().split('T')[0];

    if (dateStr === todayStr) return 'Today';
    if (dateStr === yesterdayStr) return 'Yesterday';

    const date = new Date(dateStr + 'T00:00:00');
    const diffDays = Math.floor((today.getTime() - date.getTime()) / (1000 * 60 * 60 * 24));
    if (diffDays < 7) return date.toLocaleDateString('en-IN', { weekday: 'long' });

    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }

  private getHighestPriority(items: any[]): 'low' | 'normal' | 'high' | 'urgent' {
    const order: Array<'urgent' | 'high' | 'normal' | 'low'> = ['urgent', 'high', 'normal', 'low'];
    for (const p of order) {
      if (items.some(i => i.priority === p)) return p;
    }
    return 'normal';
  }

  // ============================
  // GENERATE NOTIFICATIONS
  // ============================

  async generateNotifications(): Promise<void> {
    const profileId = this.profileService.activeProfileId();
    const userId = await this.getUserId();
    if (!profileId || !userId) return;

    // Load preferences
    const { data: settings } = await this.supabase
      .from('user_settings')
      .select('notification_preferences')
      .eq('user_id', userId)
      .maybeSingle();

    const prefs: NotificationPreferences = settings?.notification_preferences || getDefaultPreferences();
    const today = new Date().toISOString().split('T')[0];

    // Check existing notifications for today (avoid duplicates)
    const { data: existing } = await this.supabase
      .from('notifications')
      .select('group_key')
      .eq('profile_id', profileId)
      .eq('group_date', today);

    const existingKeys = new Set((existing || []).map((n: any) => n.group_key));
    const newNotifications: any[] = [];

    // 1. MEDICATION REMINDERS
    if (prefs.medication_reminder) {
      await this.generateMedicationReminders(profileId, userId, today, existingKeys, newNotifications);
    }

    // 2. DIARY REMINDER
    if (prefs.diary_reminder) {
      await this.generateDiaryReminder(profileId, userId, today, existingKeys, newNotifications);
    }

    // 3. CHECKLIST REMINDER
    if (prefs.checklist_reminder) {
      await this.generateChecklistReminder(profileId, userId, today, existingKeys, newNotifications);
    }

    // 4. MISSED MEDICATION DAYS (catch-up for last 3 days)
    if (prefs.medication_reminder) {
      await this.generateMissedDayNotifications(profileId, userId, existingKeys, newNotifications);
    }

    // Insert new notifications
    if (newNotifications.length > 0) {
      const { error } = await this.supabase
        .from('notifications')
        .insert(newNotifications.map(n => ({
          user_id: userId,
          profile_id: profileId,
          ...n,
        })));

      if (error) {
        console.error('[InAppNotification] insert error:', error);
      } else {
        await this.loadNotifications();
      }
    }
  }

  private async generateMedicationReminders(
    profileId: string, userId: string, today: string,
    existingKeys: Set<string>, newNotifications: any[]
  ): Promise<void> {
    const key = `medication_reminder:${today}`;
    if (existingKeys.has(key)) return;

    // Get current medications
    const { data: medications } = await this.supabase
      .from('medications_tracker')
      .select('id, medication_name, dosage, frequency')
      .eq('profile_id', profileId)
      .eq('user_id', userId)
      .eq('status', 'current');

    if (!medications?.length) return;

    // Filter to those due today (exclude as_needed)
    const dueMeds = medications.filter((med: any) => {
      const freq = (med.frequency || '').toLowerCase();
      if (freq.includes('as needed')) return false;
      return true;
    });

    if (dueMeds.length === 0) return;

    // Check today's adherence
    const { data: adherence } = await this.supabase
      .from('medication_adherence')
      .select('medication_id')
      .eq('profile_id', profileId)
      .eq('date', today);

    const loggedMedIds = new Set((adherence || []).map((a: any) => a.medication_id));
    const unloggedMeds = dueMeds.filter((m: any) => !loggedMedIds.has(m.id));

    if (unloggedMeds.length === 0) return;

    const medNames = unloggedMeds.map((m: any) => m.medication_name).filter(Boolean);

    newNotifications.push({
      type: 'medication_reminder',
      title: 'Medications Due Today',
      message: unloggedMeds.length === 1
        ? `Time to take ${medNames[0]}`
        : `${unloggedMeds.length} medications to take: ${medNames.slice(0, 3).join(', ')}${medNames.length > 3 ? '...' : ''}`,
      icon: '\uD83D\uDC8A',
      group_key: key,
      group_date: today,
      action_type: 'batch_log_meds',
      action_data: {
        medication_ids: unloggedMeds.map((m: any) => m.id),
        medication_names: medNames,
        date: today,
        route: '/medications',
      },
      priority: 'normal',
    });
  }

  private async generateMissedDayNotifications(
    profileId: string, userId: string,
    existingKeys: Set<string>, newNotifications: any[]
  ): Promise<void> {
    const today = new Date();

    for (let i = 1; i <= 3; i++) {
      const pastDate = new Date(today);
      pastDate.setDate(pastDate.getDate() - i);
      const dateStr = pastDate.toISOString().split('T')[0];

      const missedKey = `medication_missed:${dateStr}`;
      if (existingKeys.has(missedKey)) continue;

      const { data: medications } = await this.supabase
        .from('medications_tracker')
        .select('id, medication_name, frequency')
        .eq('profile_id', profileId)
        .eq('user_id', userId)
        .eq('status', 'current');

      if (!medications?.length) continue;

      const dueMeds = medications.filter((med: any) => {
        const freq = (med.frequency || '').toLowerCase();
        if (freq.includes('as needed')) return false;
        return true;
      });

      if (dueMeds.length === 0) continue;

      const { data: adherence } = await this.supabase
        .from('medication_adherence')
        .select('medication_id')
        .eq('profile_id', profileId)
        .eq('date', dateStr);

      const loggedMedIds = new Set((adherence || []).map((a: any) => a.medication_id));
      const unloggedMeds = dueMeds.filter((m: any) => !loggedMedIds.has(m.id));

      if (unloggedMeds.length === 0) continue;

      const medNames = unloggedMeds.map((m: any) => m.medication_name).filter(Boolean);

      newNotifications.push({
        type: 'medication_missed',
        title: 'Medications Not Logged',
        message: `${unloggedMeds.length} medication${unloggedMeds.length > 1 ? 's' : ''} not logged for ${this.getDayLabel(dateStr)}`,
        icon: '\uD83D\uDC8A',
        group_key: missedKey,
        group_date: dateStr,
        action_type: 'batch_log_meds',
        action_data: {
          medication_ids: unloggedMeds.map((m: any) => m.id),
          medication_names: medNames,
          date: dateStr,
          route: '/medications',
        },
        priority: i <= 1 ? 'high' : 'normal',
      });
    }
  }

  private async generateDiaryReminder(
    profileId: string, userId: string, today: string,
    existingKeys: Set<string>, newNotifications: any[]
  ): Promise<void> {
    const key = `diary_reminder:${today}`;
    if (existingKeys.has(key)) return;

    // Only remind after 8 PM
    if (new Date().getHours() < 20) return;

    const { count } = await this.supabase
      .from('lifestyle_diary')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', profileId)
      .eq('user_id', userId)
      .gte('created_at', today + 'T00:00:00')
      .lte('created_at', today + 'T23:59:59');

    if (count && count > 0) return;

    newNotifications.push({
      type: 'diary_reminder',
      title: 'Daily Diary',
      message: 'How was your day? Log your meals, activities, and how you feel.',
      icon: '\uD83D\uDCDD',
      group_key: key,
      group_date: today,
      action_type: 'navigate',
      action_data: { route: '/diary' },
      priority: 'low',
    });
  }

  private async generateChecklistReminder(
    profileId: string, userId: string, today: string,
    existingKeys: Set<string>, newNotifications: any[]
  ): Promise<void> {
    const key = `checklist_reminder:${today}`;
    if (existingKeys.has(key)) return;

    // Only remind after 7 PM
    if (new Date().getHours() < 19) return;

    // Check for incomplete checklist items
    const { data: items } = await this.supabase
      .from('checklist_items')
      .select('id, title')
      .eq('profile_id', profileId)
      .eq('user_id', userId)
      .eq('is_active', true);

    if (!items?.length) return;

    // Check today's completion
    const { data: dailyRecords } = await this.supabase
      .from('checklist_daily')
      .select('item_id')
      .eq('profile_id', profileId)
      .eq('date', today)
      .eq('completed', true);

    const completedIds = new Set((dailyRecords || []).map((r: any) => r.item_id));
    const incompleteItems = items.filter((item: any) => !completedIds.has(item.id));

    if (incompleteItems.length === 0) return;

    newNotifications.push({
      type: 'checklist_reminder',
      title: 'Checklist Incomplete',
      message: `${incompleteItems.length} item${incompleteItems.length > 1 ? 's' : ''} remaining on today's checklist`,
      icon: '\u2611\uFE0F',
      group_key: key,
      group_date: today,
      action_type: 'navigate',
      action_data: { route: '/checklist' },
      priority: 'low',
    });
  }

  // ============================
  // ACTIONS
  // ============================

  async markGroupRead(groupKey: string): Promise<void> {
    const profileId = this.profileService.activeProfileId();
    if (!profileId) return;

    await this.supabase
      .from('notifications')
      .update({ read: true })
      .eq('profile_id', profileId)
      .eq('group_key', groupKey);

    await this.loadNotifications();
  }

  async dismissGroup(groupKey: string): Promise<void> {
    const profileId = this.profileService.activeProfileId();
    if (!profileId) return;

    await this.supabase
      .from('notifications')
      .update({ dismissed: true, read: true })
      .eq('profile_id', profileId)
      .eq('group_key', groupKey);

    await this.loadNotifications();
  }

  async markAllRead(): Promise<void> {
    const profileId = this.profileService.activeProfileId();
    if (!profileId) return;

    await this.supabase
      .from('notifications')
      .update({ read: true })
      .eq('profile_id', profileId)
      .eq('read', false);

    await this.loadNotifications();
  }

  async dismissAll(): Promise<void> {
    const profileId = this.profileService.activeProfileId();
    if (!profileId) return;

    await this.supabase
      .from('notifications')
      .update({ dismissed: true, read: true })
      .eq('profile_id', profileId)
      .eq('dismissed', false);

    await this.loadNotifications();
  }

  // ============================
  // BATCH ACTIONS
  // ============================

  async batchLogMedicationsTaken(medicationIds: string[], date: string): Promise<void> {
    const profileId = this.profileService.activeProfileId();
    const userId = await this.getUserId();
    if (!profileId || !userId) return;

    try {
      const entries = medicationIds.map(medId => ({
        user_id: userId,
        profile_id: profileId,
        medication_id: medId,
        date,
        slot: 'default',
        status: 'taken',
        source: 'notification',
        taken_at: new Date().toISOString(),
      }));

      const { error } = await this.supabase
        .from('medication_adherence')
        .upsert(entries, { onConflict: 'medication_id,date,slot' });

      if (error) throw error;

      // Mark notification groups as acted on
      const groupKey = `medication_reminder:${date}`;
      const missedKey = `medication_missed:${date}`;

      await this.supabase
        .from('notifications')
        .update({ acted_on: true, read: true })
        .eq('profile_id', profileId)
        .eq('group_key', groupKey);

      await this.supabase
        .from('notifications')
        .update({ acted_on: true, read: true })
        .eq('profile_id', profileId)
        .eq('group_key', missedKey);

      this.toast.success(`All ${medicationIds.length} medications marked as taken for ${this.getDayLabel(date)}`);
      await this.loadNotifications();
    } catch (err: any) {
      console.error('[InAppNotification] batchLogTaken error:', err);
      this.toast.error('Failed to log medications');
    }
  }

  async batchLogMedicationsSkipped(medicationIds: string[], date: string): Promise<void> {
    const profileId = this.profileService.activeProfileId();
    const userId = await this.getUserId();
    if (!profileId || !userId) return;

    try {
      const entries = medicationIds.map(medId => ({
        user_id: userId,
        profile_id: profileId,
        medication_id: medId,
        date,
        slot: 'default',
        status: 'skipped',
        source: 'notification',
      }));

      const { error } = await this.supabase
        .from('medication_adherence')
        .upsert(entries, { onConflict: 'medication_id,date,slot' });

      if (error) throw error;

      const groupKey = `medication_reminder:${date}`;
      const missedKey = `medication_missed:${date}`;

      await this.supabase
        .from('notifications')
        .update({ acted_on: true, read: true })
        .eq('profile_id', profileId)
        .eq('group_key', groupKey);

      await this.supabase
        .from('notifications')
        .update({ acted_on: true, read: true })
        .eq('profile_id', profileId)
        .eq('group_key', missedKey);

      this.toast.success(`All medications marked as skipped for ${this.getDayLabel(date)}`);
      await this.loadNotifications();
    } catch (err: any) {
      this.toast.error('Failed to log medications');
    }
  }

  // ============================
  // BROWSER NOTIFICATIONS
  // ============================

  async requestBrowserPermission(): Promise<boolean> {
    if (typeof window === 'undefined' || !('Notification' in window)) return false;

    const permission = await Notification.requestPermission();
    this.browserPermission.set(permission);

    if (permission === 'granted') {
      // Show test notification
      new Notification('HealthGuard', {
        body: 'Browser notifications enabled! You\'ll get medication reminders.',
        icon: '/favicon.ico',
      });
      return true;
    }
    return false;
  }

  private checkAndSendBrowserNotifications(): void {
    if (typeof window === 'undefined' || this.browserPermission() !== 'granted') return;

    const unread = this.notifications().filter(n => n.unreadCount > 0 && n.priority !== 'low');

    for (const group of unread) {
      const sentKey = `browser_sent:${group.group_key}`;
      if (sessionStorage.getItem(sentKey)) continue;

      new Notification(group.title, {
        body: group.itemSummary,
        icon: '/favicon.ico',
        tag: group.group_key,
      });

      sessionStorage.setItem(sentKey, 'true');
    }
  }

  // ============================
  // EVENT-BASED NOTIFICATIONS
  // ============================

  async createEventNotification(params: {
    type: NotificationType;
    title: string;
    message: string;
    actionType?: string;
    actionData?: any;
    priority?: string;
  }): Promise<void> {
    const profileId = this.profileService.activeProfileId();
    const userId = await this.getUserId();
    if (!profileId || !userId) return;

    const today = new Date().toISOString().split('T')[0];
    const config = NOTIFICATION_TYPE_CONFIG[params.type];

    await this.supabase
      .from('notifications')
      .insert({
        user_id: userId,
        profile_id: profileId,
        type: params.type,
        title: params.title,
        message: params.message,
        icon: config?.icon || '\uD83D\uDD14',
        group_key: `${params.type}:${today}:${Date.now()}`,
        group_date: today,
        action_type: params.actionType || 'navigate',
        action_data: params.actionData || {},
        priority: params.priority || 'normal',
      });

    await this.loadNotifications();

    // Browser notification
    if (typeof window !== 'undefined' && this.browserPermission() === 'granted') {
      new Notification(params.title, {
        body: params.message,
        icon: '/favicon.ico',
      });
    }
  }

  // ============================
  // HELPERS
  // ============================

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }
}
