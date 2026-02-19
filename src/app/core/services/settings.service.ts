// ============================
// Settings Service
// Manages user preferences, API keys, and data management
// ============================

import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';

// ============================
// Interfaces
// ============================

export interface UserSettings {
  id?: string;
  user_id?: string;
  voice_language: string;
  tts_voice_id?: string;
  tts_speed: number;
  stt_language: string;
  dashboard_widgets: DashboardWidgetPrefs;
  diary_default_input: string;
  diary_reminder_time?: string;
  notifications_enabled: boolean;
  checklist_reminder_times: string[];
  units_weight: string;
  units_height: string;
  // Onboarding tracking
  onboarding_completed?: boolean;
  onboarding_step?: number;
  onboarding_skipped?: boolean;
  onboarding_completed_at?: string;
}

export interface DashboardWidgetPrefs {
  show_wearable: boolean;
  show_body_comp: boolean;
  show_diary: boolean;
  show_checklist: boolean;
  show_health_trends: boolean;
  show_quick_snap: boolean;
  show_recent_activity: boolean;
}

export interface ApiKeyInfo {
  key_name: string;
  is_set: boolean;
  is_active: boolean;
  last_tested_at?: string;
  last_test_result: string;
  last_test_error?: string;
  created_at?: string;
  updated_at?: string;
}

export interface DataSummary {
  medical_records: number;
  biomarkers: number;
  diary_entries: number;
  checklist_items: number;
  wearable_entries: number;
  body_comp_scans: number;
  photos_captured: number;
}

// ============================
// Service
// ============================

@Injectable({ providedIn: 'root' })
export class SettingsService {

  constructor(
    private supabase: SupabaseService,
    private healthProfileService: HealthProfileService,
  ) {}

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }

  // ============================
  // USER SETTINGS (preferences)
  // ============================

  async getSettings(): Promise<UserSettings> {
    const userId = await this.getUserId();
    if (!userId) return this.defaultSettings();

    const { data, error } = await this.supabase
      .from('user_settings')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle();

    if (error && error.code !== 'PGRST116') {
      console.error('[SettingsService] getSettings error:', error);
    }

    if (!data) return this.defaultSettings();

    return {
      ...data,
      dashboard_widgets: data.dashboard_widgets || this.defaultSettings().dashboard_widgets,
      checklist_reminder_times: data.checklist_reminder_times || ['08:00', '13:00', '20:00'],
    };
  }

  async saveSettings(settings: Partial<UserSettings>): Promise<void> {
    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    // Remove readonly fields
    const { id: _id, user_id: _uid, ...clean } = settings as any;

    const { error } = await this.supabase
      .from('user_settings')
      .upsert({
        user_id: userId,
        ...clean,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });

    if (error) {
      console.error('[SettingsService] saveSettings error:', error);
      throw error;
    }
  }

  // ============================
  // API KEYS
  // ============================

  async getApiKeys(): Promise<ApiKeyInfo[]> {
    const userId = await this.getUserId();
    if (!userId) return this.defaultApiKeys();

    const { data } = await this.supabase
      .from('user_api_keys')
      .select('key_name, is_active, last_tested_at, last_test_result, last_test_error, created_at, updated_at')
      .eq('user_id', userId)
      .order('key_name');

    const keyNames = ['openrouter', 'deepgram', 'elevenlabs'];
    return keyNames.map(name => {
      const existing = data?.find((k: any) => k.key_name === name);
      return {
        key_name: name,
        is_set: !!existing,
        is_active: existing?.is_active ?? false,
        last_tested_at: existing?.last_tested_at,
        last_test_result: existing?.last_test_result || 'untested',
        last_test_error: existing?.last_test_error,
        created_at: existing?.created_at,
        updated_at: existing?.updated_at,
      };
    });
  }

  async setApiKey(keyName: string, keyValue: string): Promise<void> {
    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const { error } = await this.supabase
      .from('user_api_keys')
      .upsert({
        user_id: userId,
        key_name: keyName,
        key_value: keyValue,
        is_active: true,
        last_test_result: 'untested',
      }, { onConflict: 'user_id,key_name' });

    if (error) throw error;
  }

  async removeApiKey(keyName: string): Promise<void> {
    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const { error } = await this.supabase
      .from('user_api_keys')
      .delete()
      .eq('user_id', userId)
      .eq('key_name', keyName);

    if (error) throw error;
  }

  async testApiKey(
    keyName: string,
    keyValue?: string,
  ): Promise<{ success: boolean; message: string; details?: any }> {
    const body: any = { key_name: keyName };
    if (keyValue) body.key_value = keyValue;

    const { data, error } = await this.supabase.functions().invoke('test-api-key', { body });

    if (error) throw error;

    // Parse response if string
    const result = typeof data === 'string' ? JSON.parse(data) : data;

    // Update test result in DB (fire-and-forget)
    const userId = await this.getUserId();
    if (userId) {
      Promise.resolve(
        this.supabase
          .from('user_api_keys')
          .update({
            last_tested_at: new Date().toISOString(),
            last_test_result: result.success ? 'success' : 'failed',
            last_test_error: result.success ? null : (result.error || result.message),
          })
          .eq('user_id', userId)
          .eq('key_name', keyName)
      ).catch(() => {});
    }

    return result;
  }

  // ============================
  // DATA MANAGEMENT
  // ============================

  async clearCachedAnalyses(): Promise<number> {
    const profileId = this.getProfileId();
    if (!profileId) return 0;

    const userId = await this.getUserId();
    if (!userId) return 0;
    const { data, error } = await this.supabase
      .from('longitudinal_analysis')
      .delete()
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .select('id');

    if (error) {
      console.error('[SettingsService] clearCachedAnalyses error:', error);
      throw error;
    }
    return data?.length || 0;
  }

  async getDataSummary(): Promise<DataSummary> {
    const profileId = this.getProfileId();
    if (!profileId) return { medical_records: 0, biomarkers: 0, diary_entries: 0, checklist_items: 0, wearable_entries: 0, body_comp_scans: 0, photos_captured: 0 };

    const userId = await this.getUserId();
    if (!userId) return { medical_records: 0, biomarkers: 0, diary_entries: 0, checklist_items: 0, wearable_entries: 0, body_comp_scans: 0, photos_captured: 0 };
    const [records, biomarkers, diary, checklist, wearable, bodyComp, photos] = await Promise.all([
      this.supabase.from('medical_records').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('profile_id', profileId),
      this.supabase.from('biomarker_history').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('profile_id', profileId),
      this.supabase.from('lifestyle_diary').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('profile_id', profileId),
      this.supabase.from('checklist_items').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('profile_id', profileId).eq('is_active', true),
      this.supabase.from('wearable_data').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('profile_id', profileId),
      this.supabase.from('body_composition').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('profile_id', profileId),
      this.supabase.from('health_image_captures').select('id', { count: 'exact', head: true }).eq('user_id', userId).eq('profile_id', profileId),
    ]);

    return {
      medical_records: (records as any).count || 0,
      biomarkers: (biomarkers as any).count || 0,
      diary_entries: (diary as any).count || 0,
      checklist_items: (checklist as any).count || 0,
      wearable_entries: (wearable as any).count || 0,
      body_comp_scans: (bodyComp as any).count || 0,
      photos_captured: (photos as any).count || 0,
    };
  }

  // ============================
  // DEFAULTS
  // ============================

  private defaultSettings(): UserSettings {
    return {
      voice_language: 'en',
      tts_speed: 1.0,
      stt_language: 'en',
      dashboard_widgets: {
        show_wearable: true,
        show_body_comp: true,
        show_diary: true,
        show_checklist: true,
        show_health_trends: true,
        show_quick_snap: true,
        show_recent_activity: true,
      },
      diary_default_input: 'text',
      diary_reminder_time: '20:00',
      notifications_enabled: true,
      checklist_reminder_times: ['08:00', '13:00', '20:00'],
      units_weight: 'kg',
      units_height: 'cm',
    };
  }

  private defaultApiKeys(): ApiKeyInfo[] {
    return ['openrouter', 'deepgram', 'elevenlabs'].map(name => ({
      key_name: name,
      is_set: false,
      is_active: false,
      last_test_result: 'untested',
    }));
  }
}
