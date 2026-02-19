import { Injectable, signal, computed } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { NotificationService } from './notification.service';

// ============================
// Interfaces
// ============================

export interface LifestyleSummary {
  id: string;
  user_id: string;
  profile_id: string;
  period_type: 'weekly' | 'monthly';
  period_start: string;
  period_end: string;
  period_label: string;
  stats: LifestyleStats;
  ai_insights: AIInsights | null;
  sparklines: SparklineData;
  ai_model: string | null;
  ai_cost_usd: number | null;
  status: 'computing' | 'generating_ai' | 'completed' | 'error';
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

export interface LifestyleStats {
  activity: {
    avg_steps: number; max_steps: number; min_steps: number; total_steps: number;
    active_days: number; days_with_data: number; avg_calories_burned: number;
    max_steps_day: string; min_steps_day: string;
  } | null;
  sleep: {
    avg_hours: number; max_hours: number; min_hours: number;
    best_day: string; worst_day: string; days_with_data: number; avg_sleep_score: number | null;
  } | null;
  heart_rate: { avg_resting: number; max: number; min: number; days_with_data: number } | null;
  blood_pressure: { avg_systolic: number; avg_diastolic: number; readings_count: number } | null;
  spo2: { avg: number; min: number } | null;
  weight: { start: number; end: number; change: number; min: number; max: number; measurements: number; trend: string } | null;
  medication: {
    adherence_rate: number; total_due: number; total_taken: number; total_missed: number;
    total_skipped: number; most_missed_med: string | null; best_adherence_med: string | null;
    per_medication: Array<{ name: string; rate: number; taken: number; total: number }>;
  } | null;
  checklist: { avg_completion_rate: number; total_items: number; total_completed: number; days_with_data: number } | null;
  diary: {
    total_entries: number; avg_entries_per_day: number;
    common_moods: Array<{ mood: string; count: number }>;
    common_symptoms: Array<{ symptom: string; count: number }>;
    late_dinners_count: number; water_mention_days: number; days_with_entries: number;
  } | null;
  period_comparison: {
    steps_change_pct: number | null; sleep_change_pct: number | null;
    adherence_change_pct: number | null; weight_change: number | null;
    checklist_change_pct: number | null;
  } | null;
}

export interface AIInsights {
  summary: string;
  highlights: Array<{ type: 'positive' | 'warning' | 'neutral'; emoji: string; text: string }>;
  correlations: Array<{ strength: string; metrics: string[]; description: string; evidence: string }>;
  recommendations: Array<{ priority: string; emoji: string; text: string; reasoning: string }>;
  patterns: Array<{ category: string; description: string; days_affected: string }>;
  health_score?: {
    score: number;
    label: string;
    breakdown: { activity: number; sleep: number; medication: number; consistency: number };
    explanation: string;
  } | null;
}

export interface SparklineData {
  steps: (number | null)[];
  sleep: (number | null)[];
  weight: (number | null)[];
  adherence: (number | null)[];
  heart_rate: (number | null)[];
  checklist: (number | null)[];
}

export interface PeriodOption {
  start: string;
  end: string;
  label: string;
}

// ============================
// Service
// ============================

@Injectable({ providedIn: 'root' })
export class LifestyleInsightsService {
  // State
  currentSummary = signal<LifestyleSummary | null>(null);
  pastSummaries = signal<LifestyleSummary[]>([]);
  generating = signal(false);
  loading = signal(false);

  constructor(
    private supabase: SupabaseService,
    private profileService: HealthProfileService,
    private toast: NotificationService,
  ) {}

  // ============================
  // Load latest summary
  // ============================

  async loadLatest(periodType: 'weekly' | 'monthly'): Promise<void> {
    this.loading.set(true);
    try {
      const profileId = this.profileService.activeProfileId();
      if (!profileId) return;

      const { data, error } = await this.supabase
        .from('lifestyle_summaries')
        .select('*')
        .eq('profile_id', profileId)
        .eq('period_type', periodType)
        .eq('status', 'completed')
        .order('period_start', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      this.currentSummary.set(data as LifestyleSummary | null);
    } catch (err: any) {
      console.error('[LifestyleInsights] loadLatest error:', err);
    } finally {
      this.loading.set(false);
    }
  }

  // ============================
  // Load past summaries for history
  // ============================

  async loadHistory(periodType: 'weekly' | 'monthly', limit = 12): Promise<void> {
    try {
      const profileId = this.profileService.activeProfileId();
      if (!profileId) return;

      const { data, error } = await this.supabase
        .from('lifestyle_summaries')
        .select('*')
        .eq('profile_id', profileId)
        .eq('period_type', periodType)
        .eq('status', 'completed')
        .order('period_start', { ascending: false })
        .limit(limit);

      if (error) throw error;
      this.pastSummaries.set((data || []) as LifestyleSummary[]);
    } catch (err: any) {
      console.error('[LifestyleInsights] loadHistory error:', err);
    }
  }

  // ============================
  // Load a specific summary
  // ============================

  async loadSpecific(periodType: 'weekly' | 'monthly', periodStart: string): Promise<void> {
    this.loading.set(true);
    try {
      const profileId = this.profileService.activeProfileId();
      if (!profileId) return;

      const { data, error } = await this.supabase
        .from('lifestyle_summaries')
        .select('*')
        .eq('profile_id', profileId)
        .eq('period_type', periodType)
        .eq('period_start', periodStart)
        .maybeSingle();

      if (error) throw error;
      if (data) {
        this.currentSummary.set(data as LifestyleSummary);
      }
    } catch (err: any) {
      console.error('[LifestyleInsights] loadSpecific error:', err);
    } finally {
      this.loading.set(false);
    }
  }

  // ============================
  // Generate a new summary
  // ============================

  async generate(periodType: 'weekly' | 'monthly', periodStart: string, periodEnd: string): Promise<LifestyleSummary | null> {
    this.generating.set(true);
    try {
      const profileId = this.profileService.activeProfileId();
      if (!profileId) {
        this.toast.error('No active profile selected');
        return null;
      }

      const { data: sessionData } = await this.supabase.getSession();
      const userId = sessionData.session?.user?.id;
      if (!userId) {
        this.toast.error('Not authenticated');
        return null;
      }

      const { data, error } = await this.supabase.functions().invoke('generate-lifestyle-insights', {
        body: { profile_id: profileId, user_id: userId, period_type: periodType, period_start: periodStart, period_end: periodEnd },
      });

      if (error) throw error;
      if (data?.summary) {
        this.currentSummary.set(data.summary as LifestyleSummary);
        this.toast.success('Lifestyle insights generated!');

        // Refresh history
        this.loadHistory(periodType);

        return data.summary as LifestyleSummary;
      }
      return null;
    } catch (err: any) {
      console.error('[LifestyleInsights] generate error:', err);
      this.toast.error(`Failed to generate insights: ${err.message || 'Unknown error'}`);
      return null;
    } finally {
      this.generating.set(false);
    }
  }

  // ============================
  // Period helpers
  // ============================

  getAvailableWeeks(count = 12): PeriodOption[] {
    const weeks: PeriodOption[] = [];
    const now = new Date();
    // Find this Monday
    const monday = new Date(now);
    monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));

    for (let i = 0; i < count; i++) {
      const start = new Date(monday);
      start.setDate(start.getDate() - (i * 7));
      const end = new Date(start);
      end.setDate(end.getDate() + 6);

      const startStr = start.toISOString().split('T')[0];
      const endStr = end.toISOString().split('T')[0];

      weeks.push({
        start: startStr,
        end: endStr,
        label: i === 0 ? `This Week (${fmtShort(start)} – ${fmtShort(end)})`
          : i === 1 ? `Last Week (${fmtShort(start)} – ${fmtShort(end)})`
          : `${fmtShort(start)} – ${fmtShort(end)}`,
      });
    }
    return weeks;
  }

  getAvailableMonths(count = 6): PeriodOption[] {
    const months: PeriodOption[] = [];
    const now = new Date();

    for (let i = 0; i < count; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0);

      months.push({
        start: d.toISOString().split('T')[0],
        end: lastDay.toISOString().split('T')[0],
        label: i === 0 ? `This Month (${fmtMonth(d)})` : fmtMonth(d),
      });
    }
    return months;
  }
}

function fmtShort(d: Date): string {
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

function fmtMonth(d: Date): string {
  return d.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
}
