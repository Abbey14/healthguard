/**
 * AiHealthInsightsService — Phase 3C: AI Health Insights
 *
 * Generates personalized weekly health analysis combining all 5 pillar scores
 * with raw health data via the generate-health-insights edge function.
 * Manages insight state, history, and cooldown logic.
 */
import { Injectable, inject, signal, computed } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { NotificationService } from './notification.service';
import { HealthScoreService } from './health-score.service';

// ============================
// Interfaces
// ============================

export interface HealthInsightPillar {
  pillar: 'cardiovascular' | 'recovery_sleep' | 'physical_fitness' | 'stress_mental' | 'body_metabolic';
  status: 'excellent' | 'good' | 'needs_attention' | 'concerning';
  insight: string;
  recommendation: string;
  related_pillars: string[];
}

export interface CrossCorrelation {
  finding: string;
  pillars_involved: string[];
  action: string;
}

export interface RiskAlert {
  severity: 'low' | 'medium' | 'high';
  title: string;
  detail: string;
  action: string;
}

export interface WeeklyGoal {
  goal: string;
  pillar: string;
  rationale: string;
}

export interface HealthAIInsights {
  summary: string;
  overall_trend: 'improving' | 'stable' | 'declining';
  pillar_insights: HealthInsightPillar[];
  cross_correlations: CrossCorrelation[];
  risk_alerts: RiskAlert[];
  positive_highlights: string[];
  weekly_goals: WeeklyGoal[];
  data_gaps: string[];
}

export interface HealthInsightRecord {
  id: string;
  profile_id: string;
  generated_at: string;
  insight_type: string;
  insights: HealthAIInsights;
  health_score_id: string | null;
  model_used: string | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  cost_usd: number | null;
  created_at: string;
}

// ============================
// Service
// ============================

@Injectable({ providedIn: 'root' })
export class AiHealthInsightsService {
  private supabase = inject(SupabaseService);
  private profileService = inject(HealthProfileService);
  private toast = inject(NotificationService);
  private healthScoreService = inject(HealthScoreService);

  // State
  currentInsights = signal<HealthInsightRecord | null>(null);
  pastInsights = signal<HealthInsightRecord[]>([]);
  generating = signal(false);
  loading = signal(false);
  lastError = signal<string | null>(null);

  // Computed
  hasInsights = computed(() => !!this.currentInsights());
  insights = computed(() => this.currentInsights()?.insights || null);
  canGenerate = computed(() => !this.generating());

  // ============================
  // Load latest insight
  // ============================

  async loadLatest(): Promise<void> {
    this.loading.set(true);
    try {
      const profileId = this.profileService.activeProfileId();
      if (!profileId) return;

      const { data, error } = await this.supabase
        .from('health_insights')
        .select('*')
        .eq('profile_id', profileId)
        .eq('insight_type', 'weekly')
        .order('generated_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error) throw error;
      this.currentInsights.set(data as HealthInsightRecord | null);
    } catch (err: any) {
      console.error('[AiHealthInsights] loadLatest error:', err);
    } finally {
      this.loading.set(false);
    }
  }

  // ============================
  // Load history
  // ============================

  async loadHistory(limit = 12): Promise<void> {
    try {
      const profileId = this.profileService.activeProfileId();
      if (!profileId) return;

      const { data, error } = await this.supabase
        .from('health_insights')
        .select('*')
        .eq('profile_id', profileId)
        .eq('insight_type', 'weekly')
        .order('generated_at', { ascending: false })
        .limit(limit);

      if (error) throw error;
      this.pastInsights.set((data || []) as HealthInsightRecord[]);
    } catch (err: any) {
      console.error('[AiHealthInsights] loadHistory error:', err);
    }
  }

  // ============================
  // Generate new insights
  // ============================

  async generate(): Promise<HealthInsightRecord | null> {
    if (this.generating()) return null;

    this.generating.set(true);
    this.lastError.set(null);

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

      // Try to ensure health score is loaded (but don't block if absent —
      // the edge function fetches scores server-side independently)
      if (!this.healthScoreService.currentScore()) {
        await this.healthScoreService.getLatestScore(profileId);
      }

      const { data, error } = await this.supabase.functions().invoke('generate-health-insights', {
        body: { profile_id: profileId, user_id: userId },
      });

      if (error) throw error;

      if (data?.success && data?.insights) {
        // Reload from DB to get the full record
        await this.loadLatest();
        await this.loadHistory();

        this.toast.success('Health insights generated!');
        return this.currentInsights();
      }

      throw new Error(data?.error || 'No insights returned');
    } catch (err: any) {
      console.error('[AiHealthInsights] generate error:', err);
      const msg = err?.message || 'Unknown error';
      this.lastError.set(msg);
      this.toast.error(`Failed to generate insights: ${msg}`);
      return null;
    } finally {
      this.generating.set(false);
    }
  }

  // ============================
  // Select past insight
  // ============================

  selectInsight(record: HealthInsightRecord): void {
    this.currentInsights.set(record);
  }

  // ============================
  // Cooldown management (once per day)
  // ============================

  private isCooldownActive(): boolean {
    try {
      const lastGen = localStorage.getItem('hg_ai_insights_cooldown');
      if (!lastGen) return false;
      const lastDate = new Date(lastGen);
      const now = new Date();
      // 20 hour cooldown — allows generating once a day with some flexibility
      return (now.getTime() - lastDate.getTime()) < 20 * 60 * 60 * 1000;
    } catch {
      return false;
    }
  }

  private setCooldown(): void {
    try {
      localStorage.setItem('hg_ai_insights_cooldown', new Date().toISOString());
    } catch {
      // non-fatal
    }
  }

  // ============================
  // Helpers
  // ============================

  getInsightsAge(): string | null {
    const rec = this.currentInsights();
    if (!rec) return null;
    const diff = Date.now() - new Date(rec.generated_at).getTime();
    const hours = Math.floor(diff / (1000 * 60 * 60));
    if (hours < 1) return 'just now';
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days === 1) return 'yesterday';
    return `${days}d ago`;
  }

  isStale(): boolean {
    const rec = this.currentInsights();
    if (!rec) return true;
    const diff = Date.now() - new Date(rec.generated_at).getTime();
    return diff > 7 * 24 * 60 * 60 * 1000; // stale after 7 days
  }

  getPillarStatusColor(status: string): string {
    switch (status) {
      case 'excellent': return 'text-green-600 bg-green-50 border-green-200';
      case 'good': return 'text-blue-600 bg-blue-50 border-blue-200';
      case 'needs_attention': return 'text-amber-600 bg-amber-50 border-amber-200';
      case 'concerning': return 'text-red-600 bg-red-50 border-red-200';
      default: return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  }

  getSeverityColor(severity: string): string {
    switch (severity) {
      case 'high': return 'text-red-700 bg-red-50 border-red-300';
      case 'medium': return 'text-amber-700 bg-amber-50 border-amber-300';
      case 'low': return 'text-blue-700 bg-blue-50 border-blue-300';
      default: return 'text-gray-600 bg-gray-50 border-gray-200';
    }
  }

  getSeverityIcon(severity: string): string {
    switch (severity) {
      case 'high': return '\u{1F534}'; // red circle
      case 'medium': return '\u{1F7E1}'; // yellow circle
      case 'low': return '\u{1F535}'; // blue circle
      default: return '\u{26AA}'; // white circle
    }
  }

  getTrendIcon(trend: string): string {
    switch (trend) {
      case 'improving': return '\u{2197}\u{FE0F}'; // trending up
      case 'declining': return '\u{2198}\u{FE0F}'; // trending down
      case 'stable': return '\u{27A1}\u{FE0F}';    // right arrow
      default: return '\u{2796}';                    // minus
    }
  }

  getTrendLabel(trend: string): string {
    switch (trend) {
      case 'improving': return 'Improving';
      case 'declining': return 'Declining';
      case 'stable': return 'Stable';
      default: return 'Unknown';
    }
  }

  getTrendColor(trend: string): string {
    switch (trend) {
      case 'improving': return 'text-green-600';
      case 'declining': return 'text-red-600';
      case 'stable': return 'text-blue-600';
      default: return 'text-gray-500';
    }
  }

  getPillarIcon(pillar: string): string {
    switch (pillar) {
      case 'cardiovascular': return '\u{1FAC0}';     // heart
      case 'recovery_sleep': return '\u{1F634}';      // sleeping
      case 'physical_fitness': return '\u{1F3C3}';    // running
      case 'stress_mental': return '\u{1F9E0}';       // brain
      case 'body_metabolic': return '\u{1F9EC}';      // dna
      default: return '\u{2764}\u{FE0F}';
    }
  }

  getPillarLabel(pillar: string): string {
    switch (pillar) {
      case 'cardiovascular': return 'Cardiovascular';
      case 'recovery_sleep': return 'Recovery & Sleep';
      case 'physical_fitness': return 'Physical Fitness';
      case 'stress_mental': return 'Stress & Mental';
      case 'body_metabolic': return 'Body & Metabolic';
      default: return pillar;
    }
  }
}
