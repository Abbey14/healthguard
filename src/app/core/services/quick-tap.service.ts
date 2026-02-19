import { Injectable, Injector, signal, computed, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { DiaryService, ExtractedData } from './diary.service';
import { NotificationService } from './notification.service';
import { todayIST } from '../../shared/utils/date.utils';

// ============================
// Types
// ============================

export interface QuickTapPattern {
  id: string;
  user_id: string;
  profile_id: string;
  label: string;
  emoji: string;
  category: QuickTapCategory;
  time_of_day: TimeOfDay;
  diary_text: string;
  extracted_data: ExtractedData | null;
  source: 'manual' | 'ai_learned' | 'entry_saved';
  frequency: number;
  last_used_at: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export type QuickTapCategory = 'meal' | 'snack' | 'beverage' | 'activity' | 'sleep' | 'symptom' | 'medication' | 'mood' | 'custom';
export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night' | 'anytime';

export const CATEGORY_ICONS: Record<QuickTapCategory, string> = {
  meal: '\u{1F37D}\u{FE0F}',
  snack: '\u{1F36A}',
  beverage: '\u{2615}',
  activity: '\u{1F3C3}',
  sleep: '\u{1F634}',
  symptom: '\u{1F912}',
  medication: '\u{1F48A}',
  mood: '\u{1F60A}',
  custom: '\u{2B50}',
};

export const TIME_OF_DAY_CONFIG: Record<TimeOfDay, { label: string; icon: string; hourStart: number; hourEnd: number }> = {
  morning:   { label: 'Morning',   icon: '\u{2600}\u{FE0F}', hourStart: 6, hourEnd: 11 },
  afternoon: { label: 'Afternoon', icon: '\u{1F324}\u{FE0F}', hourStart: 11, hourEnd: 16 },
  evening:   { label: 'Evening',   icon: '\u{1F305}', hourStart: 16, hourEnd: 21 },
  night:     { label: 'Night',     icon: '\u{1F319}', hourStart: 21, hourEnd: 6 },
  anytime:   { label: 'Anytime',   icon: '\u{1F504}', hourStart: 0, hourEnd: 24 },
};

// ============================
// Service
// ============================

@Injectable({ providedIn: 'root' })
export class QuickTapService {

  private injector = inject(Injector);

  // State
  patterns = signal<QuickTapPattern[]>([]);
  loading = signal(false);
  learning = signal(false);

  // Computed: grouped by time of day
  patternsByTime = computed(() => {
    const all = this.patterns().filter(p => p.is_active);
    const groups: { time: TimeOfDay; config: typeof TIME_OF_DAY_CONFIG[TimeOfDay]; patterns: QuickTapPattern[] }[] = [];

    for (const [time, config] of Object.entries(TIME_OF_DAY_CONFIG)) {
      if (time === 'anytime') continue;
      const items = all.filter(p => p.time_of_day === time);
      if (items.length > 0) {
        groups.push({ time: time as TimeOfDay, config, patterns: items });
      }
    }

    // Add "anytime" group
    const anytimeItems = all.filter(p => p.time_of_day === 'anytime');
    if (anytimeItems.length > 0) {
      groups.push({ time: 'anytime', config: TIME_OF_DAY_CONFIG.anytime, patterns: anytimeItems });
    }

    return groups;
  });

  // Computed: relevant patterns for current time of day
  currentTimePatterns = computed(() => {
    const hour = new Date().getHours();
    let currentTime: TimeOfDay;
    if (hour >= 6 && hour < 11) currentTime = 'morning';
    else if (hour >= 11 && hour < 16) currentTime = 'afternoon';
    else if (hour >= 16 && hour < 21) currentTime = 'evening';
    else currentTime = 'night';

    const all = this.patterns().filter(p => p.is_active);
    return all.filter(p => p.time_of_day === currentTime || p.time_of_day === 'anytime');
  });

  constructor(
    private supabase: SupabaseService,
    private healthProfileService: HealthProfileService,
    private diaryService: DiaryService,
    private notifications: NotificationService,
  ) {}

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  // ============================
  // Load Patterns
  // ============================

  async loadPatterns(): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    this.loading.set(true);
    try {
      const userId = await this.getUserId();
      const { data } = await this.supabase
        .from('quick_tap_patterns')
        .select('*')
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .eq('is_active', true)
        .order('sort_order', { ascending: true });

      this.patterns.set(data || []);
    } catch (err) {
      console.error('[QuickTap] Load error:', err);
    } finally {
      this.loading.set(false);
    }
  }

  // ============================
  // Tap (One-Tap Log)
  // ============================

  async tap(pattern: QuickTapPattern): Promise<boolean> {
    const profileId = this.getProfileId();
    if (!profileId) return false;

    try {
      const userId = await this.getUserId();

      // 1. Insert diary entry directly with pre-computed extracted_data
      const insertData: Record<string, unknown> = {
        user_id: userId,
        profile_id: profileId,
        date: todayIST(),
        raw_text: pattern.diary_text,
        input_source: 'quick_tap',
        extraction_status: pattern.extracted_data ? 'completed' : 'pending',
        extracted_data: pattern.extracted_data || null,
      };

      const { data: entry, error } = await this.supabase
        .from('lifestyle_diary')
        .insert(insertData)
        .select()
        .single();

      if (error) throw error;

      // 2. If no pre-computed data, trigger extraction
      if (!pattern.extracted_data && entry) {
        this.diaryService['triggerExtraction'](entry.id, pattern.diary_text).catch(() => {});
      }

      // 3. Update pattern usage
      await this.supabase
        .from('quick_tap_patterns')
        .update({
          last_used_at: new Date().toISOString(),
          frequency: (pattern.frequency || 0) + 1,
        })
        .eq('id', pattern.id);

      // 4. Refresh gamification (fire and forget)
      import('./gamification.service').then(m => {
        const gamificationService = this.injector.get(m.GamificationService);
        gamificationService.refresh();
      }).catch(() => {});

      this.notifications.success(`${pattern.emoji} ${pattern.label} logged!`);
      return true;
    } catch (err) {
      console.error('[QuickTap] Tap error:', err);
      this.notifications.error('Failed to log entry');
      return false;
    }
  }

  // ============================
  // Learn Patterns (AI)
  // ============================

  async learnPatterns(): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    this.learning.set(true);
    try {
      const userId = await this.getUserId();

      const { error } = await this.supabase.functions().invoke('learn-diary-patterns', {
        body: { user_id: userId, profile_id: profileId },
      });

      if (error) throw error;

      // Reload patterns after learning
      await this.loadPatterns();
      this.notifications.success('Quick-tap patterns updated from your diary history!');
    } catch (err) {
      console.error('[QuickTap] Learn error:', err);
      this.notifications.error('Failed to learn patterns');
    } finally {
      this.learning.set(false);
    }
  }

  // ============================
  // Save Entry as Quick Tap
  // ============================

  async saveAsQuickTap(
    label: string,
    emoji: string,
    category: QuickTapCategory,
    timeOfDay: TimeOfDay,
    diaryText: string,
    extractedData: ExtractedData | null,
  ): Promise<boolean> {
    const profileId = this.getProfileId();
    if (!profileId) return false;

    try {
      const userId = await this.getUserId();

      const { error } = await this.supabase
        .from('quick_tap_patterns')
        .insert({
          user_id: userId,
          profile_id: profileId,
          label,
          emoji,
          category,
          time_of_day: timeOfDay,
          diary_text: diaryText,
          extracted_data: extractedData,
          source: 'entry_saved',
          frequency: 1,
          is_active: true,
          sort_order: this.patterns().length,
        });

      if (error) throw error;

      await this.loadPatterns();
      this.notifications.success('Saved as quick-tap button!');
      return true;
    } catch (err) {
      console.error('[QuickTap] Save error:', err);
      this.notifications.error('Failed to save quick-tap');
      return false;
    }
  }

  // ============================
  // Add Manual Pattern
  // ============================

  async addManualPattern(
    label: string,
    emoji: string,
    category: QuickTapCategory,
    timeOfDay: TimeOfDay,
    diaryText: string,
  ): Promise<boolean> {
    const profileId = this.getProfileId();
    if (!profileId) return false;

    try {
      const userId = await this.getUserId();

      const { error } = await this.supabase
        .from('quick_tap_patterns')
        .insert({
          user_id: userId,
          profile_id: profileId,
          label,
          emoji,
          category,
          time_of_day: timeOfDay,
          diary_text: diaryText,
          extracted_data: null, // Will trigger AI extraction on tap
          source: 'manual',
          frequency: 0,
          is_active: true,
          sort_order: this.patterns().length,
        });

      if (error) throw error;

      await this.loadPatterns();
      this.notifications.success('Quick-tap button added!');
      return true;
    } catch (err) {
      console.error('[QuickTap] Add error:', err);
      this.notifications.error('Failed to add quick-tap');
      return false;
    }
  }

  // ============================
  // Delete / Toggle Pattern
  // ============================

  async deletePattern(id: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    try {
      const userId = await this.getUserId();
      await this.supabase
        .from('quick_tap_patterns')
        .delete()
        .eq('id', id)
        .eq('user_id', userId)
        .eq('profile_id', profileId);

      this.patterns.update(ps => ps.filter(p => p.id !== id));
    } catch (err) {
      console.error('[QuickTap] Delete error:', err);
    }
  }

  async togglePattern(id: string, active: boolean): Promise<void> {
    try {
      await this.supabase
        .from('quick_tap_patterns')
        .update({ is_active: active })
        .eq('id', id);

      this.patterns.update(ps =>
        ps.map(p => p.id === id ? { ...p, is_active: active } : p)
      );
    } catch (err) {
      console.error('[QuickTap] Toggle error:', err);
    }
  }

  // ============================
  // Same as Yesterday
  // ============================

  async logSameAsYesterday(): Promise<boolean> {
    const profileId = this.getProfileId();
    if (!profileId) return false;

    try {
      const userId = await this.getUserId();

      // Get yesterday's date
      const yesterday = new Date();
      yesterday.setDate(yesterday.getDate() - 1);
      const yesterdayStr = yesterday.toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });

      // Fetch yesterday's entries
      const { data: entries } = await this.supabase
        .from('lifestyle_diary')
        .select('raw_text, extracted_data, extraction_status')
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .eq('date', yesterdayStr)
        .order('created_at', { ascending: true });

      if (!entries?.length) {
        this.notifications.warning('No entries found for yesterday');
        return false;
      }

      // Combine all yesterday's entries into one
      const combinedText = entries.map(e => e.raw_text).join('. ');

      // Merge extracted_data from completed entries
      let mergedExtracted: ExtractedData | null = null;
      const completedEntries = entries.filter(e => e.extraction_status === 'completed' && e.extracted_data);
      if (completedEntries.length > 0) {
        mergedExtracted = this.mergeExtractedData(completedEntries.map(e => e.extracted_data as ExtractedData));
      }

      // Insert as today's entry
      const { error } = await this.supabase
        .from('lifestyle_diary')
        .insert({
          user_id: userId,
          profile_id: profileId,
          date: todayIST(),
          raw_text: `[Same as yesterday] ${combinedText}`,
          input_source: 'quick_tap',
          extraction_status: mergedExtracted ? 'completed' : 'pending',
          extracted_data: mergedExtracted,
        });

      if (error) throw error;

      this.notifications.success('Logged same as yesterday!');
      return true;
    } catch (err) {
      console.error('[QuickTap] Same as yesterday error:', err);
      this.notifications.error('Failed to log');
      return false;
    }
  }

  private mergeExtractedData(dataList: ExtractedData[]): ExtractedData {
    const merged: ExtractedData = {
      wake_time: null,
      sleep_time: null,
      sleep_quality: null,
      meals: [],
      snacks: [],
      beverages: {
        chai: { count: 0, times: [] },
        coffee: { count: 0, times: [] },
        water: { glasses: null, adequate_mentioned: false },
        alcohol: { type: null, units: 0 },
        other: [],
      },
      activity: [],
      energy_mood: [],
      stress_notes: [],
      symptoms: [],
      medications_taken: [],
      medications_missed: [],
      skipped: [],
      fasting: false,
      special_notes: [],
      screen_time_before_bed: null,
      day_tags: [],
    };

    for (const d of dataList) {
      if (d.wake_time && !merged.wake_time) merged.wake_time = d.wake_time;
      if (d.sleep_time) merged.sleep_time = d.sleep_time;
      if (d.meals) merged.meals.push(...d.meals);
      if (d.snacks) merged.snacks.push(...d.snacks);
      if (d.beverages?.chai?.count) {
        merged.beverages.chai.count += d.beverages.chai.count;
        merged.beverages.chai.times.push(...(d.beverages.chai.times || []));
      }
      if (d.beverages?.coffee?.count) {
        merged.beverages.coffee.count += d.beverages.coffee.count;
        merged.beverages.coffee.times.push(...(d.beverages.coffee.times || []));
      }
      if (d.activity) merged.activity.push(...d.activity);
      if (d.energy_mood) merged.energy_mood.push(...d.energy_mood);
      if (d.stress_notes) merged.stress_notes.push(...d.stress_notes);
      if (d.symptoms) merged.symptoms.push(...d.symptoms);
      if (d.medications_taken) merged.medications_taken.push(...d.medications_taken);
      if (d.medications_missed) merged.medications_missed.push(...d.medications_missed);
      if (d.skipped) merged.skipped.push(...d.skipped);
      if (d.day_tags) merged.day_tags.push(...d.day_tags);
    }

    // Deduplicate day_tags
    merged.day_tags = [...new Set(merged.day_tags)];

    return merged;
  }
}
