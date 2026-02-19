import { Injectable, Injector } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { todayIST } from '../../shared/utils/date.utils';

// ============================
// Types
// ============================

export interface DiaryEntry {
  id: string;
  user_id: string;
  date: string;
  raw_text: string;
  input_source: 'text' | 'voice' | 'quick_tap';
  voice_url: string | null;
  voice_duration_seconds: number | null;
  extracted_data: ExtractedData | null;
  extraction_status: 'pending' | 'processing' | 'completed' | 'failed' | 'skipped';
  extraction_error: string | null;
  entry_time: string;
  created_at: string;
  updated_at: string;
}

export interface ExtractedData {
  wake_time: string | null;
  sleep_time: string | null;
  sleep_quality: string | null;
  meals: ExtractedMeal[];
  snacks: ExtractedSnack[];
  beverages: {
    chai: { count: number; times: string[] };
    coffee: { count: number; times: string[] };
    water: { glasses: number | null; adequate_mentioned: boolean };
    alcohol: { type: string | null; units: number };
    other: string[];
  };
  activity: ExtractedActivity[];
  energy_mood: ExtractedMood[];
  stress_notes: string[];
  symptoms: ExtractedSymptom[];
  medications_taken: { name: string; time: string; taken: boolean }[];
  medications_missed: string[];
  skipped: string[];
  fasting: boolean;
  special_notes: string[];
  screen_time_before_bed: string | null;
  day_tags: string[];
}

export interface ExtractedMeal {
  type: string;
  time: string;
  items: string[];
  tags: string[];
  portion: string | null;
}

export interface ExtractedSnack {
  time: string;
  items: string[];
  tags: string[];
}

export interface ExtractedActivity {
  type: string;
  duration_min: number;
  time: string;
  context: string;
  intensity: string | null;
}

export interface ExtractedMood {
  time: string;
  note: string;
  tag: string;
}

export interface ExtractedSymptom {
  symptom: string;
  time: string;
  severity: string;
}

export interface DailySummary {
  id: string;
  user_id: string;
  date: string;
  wake_time: string | null;
  sleep_time: string | null;
  estimated_sleep_hours: number | null;
  meals: any[];
  total_meals: number;
  skipped_meals: string[];
  beverages: { chai: number; coffee: number; water_glasses: number };
  activities: any[];
  total_activity_minutes: number;
  energy_mood_notes: any[];
  stress_level: string | null;
  symptoms: any[];
  medications_noted: any[];
  day_tags: string[];
  day_summary: string | null;
  home_cooked_meals: number;
  outside_meals: number;
  computed_at: string;
}

// ============================
// Service
// ============================

@Injectable({ providedIn: 'root' })
export class DiaryService {

  constructor(
    private supabase: SupabaseService,
    private healthProfileService: HealthProfileService,
    private injector: Injector,
  ) {}

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  // ============================
  // Save & Extraction
  // ============================

  async saveEntry(
    text: string,
    source: 'text' | 'voice' | 'quick_tap' = 'text',
    voiceUrl?: string,
    voiceDuration?: number,
    date?: string,
  ): Promise<DiaryEntry> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    const userId = await this.getUserId();

    const { data: entry, error } = await this.supabase
      .from('lifestyle_diary')
      .insert({
        user_id: userId,
        profile_id: profileId,
        date: date || todayIST(),
        raw_text: text,
        input_source: source,
        voice_url: voiceUrl || null,
        voice_duration_seconds: voiceDuration || null,
        extraction_status: 'pending',
      })
      .select()
      .single();

    if (error) throw error;

    // Trigger extraction in background (fire and forget)
    this.triggerExtraction(entry.id, text).catch((err: any) =>
      console.error('[DiaryService] Background extraction failed:', err)
    );

    // Refresh gamification score (fire and forget, lazy import to avoid circular deps)
    import('./gamification.service').then(m => {
      this.injector.get(m.GamificationService).refresh();
    }).catch(() => {});

    return entry;
  }

  async triggerExtraction(entryId: string, rawText: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    await this.supabase.functions().invoke('extract-diary-entry', {
      body: { diary_entry_id: entryId, raw_text: rawText, profile_id: profileId },
    });
  }

  // ============================
  // Voice Transcription
  // ============================

  async transcribeAudio(audioBlob: Blob): Promise<{ transcript: string; audioUrl: string; duration: number }> {
    // 1. Convert blob to base64 and transcribe first (same endpoint as Chat)
    const base64 = await this.blobToBase64(audioBlob);

    const { data, error } = await this.supabase.functions().invoke('speech-to-text', {
      body: {
        audio: base64,
        mimeType: audioBlob.type || 'audio/webm',
      },
    });

    if (error) {
      console.error('[DiaryService] STT error:', error);
      throw new Error('Failed to transcribe audio');
    }

    const result = typeof data === 'string' ? JSON.parse(data) : data;
    const transcript = result?.transcript ?? '';

    // 2. Optionally upload audio to storage (non-blocking, don't fail if storage doesn't exist)
    let audioUrl = '';
    try {
      const userId = await this.getUserId();
      const fileName = `${userId}/${Date.now()}.webm`;
      await this.supabase
        .storage('diary-voice-notes')
        .upload(fileName, audioBlob, { contentType: 'audio/webm' });

      const { data: urlData } = this.supabase
        .storage('diary-voice-notes')
        .getPublicUrl(fileName);
      audioUrl = urlData?.publicUrl || '';
    } catch (uploadErr) {
      console.warn('[DiaryService] Audio upload skipped:', uploadErr);
    }

    return {
      transcript,
      audioUrl,
      duration: Math.round(audioBlob.size / 16000),
    };
  }

  private blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const result = reader.result as string;
        resolve(result.split(',')[1]); // remove data:audio/webm;base64, prefix
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  // ============================
  // Queries
  // ============================

  async getEntriesForDate(date: string): Promise<DiaryEntry[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    const { data } = await this.supabase
      .from('lifestyle_diary')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('date', date)
      .order('created_at', { ascending: true });
    return data || [];
  }

  async getTodayEntries(): Promise<DiaryEntry[]> {
    return this.getEntriesForDate(todayIST());
  }

  async getDailySummary(date: string): Promise<DailySummary | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    const { data } = await this.supabase
      .from('lifestyle_daily_summary')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('date', date)
      .maybeSingle();
    return data;
  }

  async getRecentSummaries(days: number = 30): Promise<DailySummary[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const { data } = await this.supabase
      .from('lifestyle_daily_summary')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .gte('date', startDate.toISOString().split('T')[0])
      .order('date', { ascending: false });
    return data || [];
  }

  /**
   * Fallback: get raw diary entries grouped by date for Recent History
   * when lifestyle_daily_summary is empty (e.g. extraction was broken).
   * Returns a lightweight summary built from raw entries.
   */
  async getRecentEntriesFallback(days: number = 30): Promise<DailySummary[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);

    const { data } = await this.supabase
      .from('lifestyle_diary')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .gte('date', startDate.toISOString().split('T')[0])
      .order('date', { ascending: false });

    if (!data?.length) return [];

    // Group entries by date
    const byDate: Record<string, DiaryEntry[]> = {};
    for (const entry of data) {
      if (!byDate[entry.date]) byDate[entry.date] = [];
      byDate[entry.date].push(entry);
    }

    // Build lightweight summaries from raw entries
    return Object.entries(byDate).map(([date, entries]) => {
      const completed = entries.filter(e => e.extraction_status === 'completed' && e.extracted_data);
      const entryCount = entries.length;
      const pendingCount = entries.filter(e => e.extraction_status === 'pending' || e.extraction_status === 'processing').length;
      const failedCount = entries.filter(e => e.extraction_status === 'failed').length;

      // Build summary text from raw texts
      let daySummary = entries.map(e => e.raw_text).join('; ');
      if (daySummary.length > 120) daySummary = daySummary.substring(0, 117) + '...';

      // If we have extracted data, build a richer summary
      let totalMeals = 0;
      let totalActivityMin = 0;
      let chaiCount = 0;
      const allSymptoms: any[] = [];
      let wakeTime: string | null = null;
      let sleepTime: string | null = null;

      for (const e of completed) {
        const d = e.extracted_data!;
        if (d.wake_time && !wakeTime) wakeTime = d.wake_time;
        if (d.sleep_time) sleepTime = d.sleep_time;
        totalMeals += (d.meals?.length || 0);
        totalActivityMin += (d.activity || []).reduce((s: number, a: any) => s + (a.duration_min || 0), 0);
        chaiCount += (d.beverages?.chai?.count || 0);
        if (d.symptoms?.length) allSymptoms.push(...d.symptoms);
      }

      // Status text
      if (pendingCount > 0) {
        daySummary = `\u23F3 ${pendingCount} pending extraction` + (completed.length > 0 ? ` | ${daySummary}` : '');
      }

      return {
        id: entries[0].id,
        user_id: entries[0].user_id,
        date,
        wake_time: wakeTime,
        sleep_time: sleepTime,
        estimated_sleep_hours: null,
        meals: [],
        total_meals: totalMeals,
        skipped_meals: [],
        beverages: { chai: chaiCount, coffee: 0, water_glasses: 0 },
        activities: [],
        total_activity_minutes: totalActivityMin,
        energy_mood_notes: [],
        stress_level: null,
        symptoms: allSymptoms,
        medications_noted: [],
        day_tags: pendingCount > 0 ? ['pending_extraction'] : [],
        day_summary: daySummary,
        home_cooked_meals: 0,
        outside_meals: 0,
        computed_at: new Date().toISOString(),
      } as DailySummary;
    }).sort((a, b) => b.date.localeCompare(a.date));
  }

  /**
   * Bulk reprocess all pending/failed entries (e.g. after CORS fix).
   * Returns the count of entries submitted for reprocessing.
   */
  async reprocessPendingEntries(): Promise<number> {
    const profileId = this.getProfileId();
    if (!profileId) return 0;

    const userId = await this.getUserId();

    const { data: pending } = await this.supabase
      .from('lifestyle_diary')
      .select('id, raw_text')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .in('extraction_status', ['pending', 'failed'])
      .order('created_at', { ascending: true });

    if (!pending?.length) return 0;

    let count = 0;
    for (const entry of pending) {
      try {
        await this.triggerExtraction(entry.id, entry.raw_text);
        count++;
        // Small delay between calls to avoid overwhelming the edge function
        await new Promise(resolve => setTimeout(resolve, 500));
      } catch (err) {
        console.error(`[DiaryService] Reprocess failed for entry ${entry.id}:`, err);
      }
    }
    return count;
  }

  async deleteEntry(id: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    await this.supabase
      .from('lifestyle_diary')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);
  }

  // ============================
  // Context Builder (for AI)
  // ============================

  async buildLifestyleContext(days: number = 30): Promise<string> {
    const summaries = await this.getRecentSummaries(days);
    if (!summaries.length) return '';

    const totalDays = summaries.length;

    const avgWake = this.averageTime(summaries.map(s => s.wake_time).filter(Boolean) as string[]);
    const avgSleep = this.averageTime(summaries.map(s => s.sleep_time).filter(Boolean) as string[]);
    const avgActivity = summaries.reduce((s, d) => s + (d.total_activity_minutes || 0), 0) / totalDays;
    const totalChaiPerDay = summaries.reduce((s, d) => s + (d.beverages?.chai || 0), 0) / totalDays;
    const totalCoffeePerDay = summaries.reduce((s, d) => s + (d.beverages?.coffee || 0), 0) / totalDays;
    const daysExercised = summaries.filter(s => (s.total_activity_minutes || 0) > 0).length;

    const totalMeals = summaries.reduce((s, d) => s + (d.total_meals || 0), 0);
    const homeCookedTotal = summaries.reduce((s, d) => s + (d.home_cooked_meals || 0), 0);
    const homeCookedPct = totalMeals > 0 ? (homeCookedTotal / totalMeals) * 100 : 0;

    const skippedBreakfast = summaries.filter(s => s.skipped_meals?.includes('breakfast')).length;
    const stressDays = summaries.filter(s => s.stress_level === 'high' || s.stress_level === 'moderate').length;

    // Collect common foods
    const foodFreq: Record<string, number> = {};
    summaries.forEach(s => {
      (s.meals || []).forEach((m: any) => {
        (m.items || []).forEach((item: string) => {
          foodFreq[item] = (foodFreq[item] || 0) + 1;
        });
      });
    });
    const topFoods = Object.entries(foodFreq).sort((a, b) => b[1] - a[1]).slice(0, 10);

    // Collect symptoms
    const symptomFreq: Record<string, number> = {};
    summaries.forEach(s => {
      (s.symptoms || []).forEach((sym: any) => {
        const name = sym.symptom || sym;
        symptomFreq[name] = (symptomFreq[name] || 0) + 1;
      });
    });

    let context = `LIFESTYLE DIARY (${totalDays} days of data):\n`;
    if (avgWake) context += `Average wake time: ${avgWake}\n`;
    if (avgSleep) context += `Average sleep time: ${avgSleep}\n`;
    context += `Exercise: ${daysExercised}/${totalDays} days, avg ${avgActivity.toFixed(0)} min/day\n`;
    context += `Meals: ${homeCookedPct.toFixed(0)}% home-cooked\n`;
    if (totalChaiPerDay > 0) context += `Chai consumption: ${totalChaiPerDay.toFixed(1)} cups/day\n`;
    if (totalCoffeePerDay > 0) context += `Coffee consumption: ${totalCoffeePerDay.toFixed(1)} cups/day\n`;
    if (skippedBreakfast > 0) context += `Skipped breakfast: ${skippedBreakfast}/${totalDays} days\n`;
    if (stressDays > 0) context += `Stress reported: ${stressDays}/${totalDays} days\n`;
    if (topFoods.length) context += `Most common foods: ${topFoods.map(([f, c]) => `${f}(${c}x)`).join(', ')}\n`;
    if (Object.keys(symptomFreq).length) context += `Recurring symptoms: ${Object.entries(symptomFreq).map(([s, c]) => `${s}(${c}x)`).join(', ')}\n`;

    return context;
  }

  private averageTime(times: string[]): string | null {
    if (!times.length) return null;
    const minutes = times.map(t => {
      const [h, m] = t.split(':').map(Number);
      return h * 60 + (m || 0);
    });
    const avg = minutes.reduce((s, m) => s + m, 0) / minutes.length;
    const h = Math.floor(avg / 60);
    const m = Math.round(avg % 60);
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  }
}
