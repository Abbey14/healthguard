import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { ProfileService } from './profile.service';
import { HealthProfileService } from './health-profile.service';
import { todayIST } from '../../shared/utils/date.utils';
import {
  WearableData,
  WearableReference,
  WearableMetricStatus,
  WearableHealthSummary,
  SNAPSHOT_METRICS,
} from '../models/wearable.model';

@Injectable({ providedIn: 'root' })
export class WearableService {
  constructor(
    private supabase: SupabaseService,
    private profileService: ProfileService,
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
  // CRUD Operations
  // ============================

  async getEntries(days = 30): Promise<WearableData[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);

    const { data, error } = await this.supabase
      .from('wearable_data')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .gte('date', cutoff.toISOString().split('T')[0])
      .order('date', { ascending: false });

    if (error) {
      console.error('[WearableService] getEntries error:', error.message);
      throw error;
    }
    return data ?? [];
  }

  async getLatestEntry(): Promise<WearableData | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    const { data, error } = await this.supabase
      .from('wearable_data')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('date', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('[WearableService] getLatestEntry error:', error.message);
      throw error;
    }
    return data;
  }

  async getTodayEntry(): Promise<WearableData | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    const today = todayIST();

    const { data, error } = await this.supabase
      .from('wearable_data')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('date', today)
      .eq('source', 'manual')
      .maybeSingle();

    if (error) {
      console.error('[WearableService] getTodayEntry error:', error.message);
      return null;
    }
    return data;
  }

  async addEntry(entry: Partial<WearableData>): Promise<WearableData> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const insertData: Record<string, unknown> = {
      user_id: userId,
      profile_id: profileId,
      date: entry.date || todayIST(),
      source: entry.source || 'manual',
      device_name: entry.device_name || null,

      // Sleep
      sleep_duration_minutes: entry.sleep_duration_minutes ?? null,
      sleep_score: entry.sleep_score ?? null,
      deep_sleep_minutes: entry.deep_sleep_minutes ?? null,
      light_sleep_minutes: entry.light_sleep_minutes ?? null,
      rem_sleep_minutes: entry.rem_sleep_minutes ?? null,
      awake_minutes: entry.awake_minutes ?? null,
      sleep_latency_minutes: entry.sleep_latency_minutes ?? null,
      sleep_start: entry.sleep_start || null,
      sleep_end: entry.sleep_end || null,
      snoring_minutes: entry.snoring_minutes ?? null,
      sleep_apnea_events: entry.sleep_apnea_events ?? null,
      sleep_breathing_rate: entry.sleep_breathing_rate ?? null,

      // Heart
      resting_heart_rate: entry.resting_heart_rate ?? null,
      avg_heart_rate: entry.avg_heart_rate ?? null,
      max_heart_rate: entry.max_heart_rate ?? null,
      min_heart_rate: entry.min_heart_rate ?? null,
      heart_rate_variability: entry.heart_rate_variability ?? null,
      hrv_during_sleep: entry.hrv_during_sleep ?? null,

      // SpO2
      spo2_avg: entry.spo2_avg ?? null,
      spo2_min: entry.spo2_min ?? null,

      // Activity
      steps: entry.steps ?? null,
      distance_km: entry.distance_km ?? null,
      active_minutes: entry.active_minutes ?? null,
      calories_burned: entry.calories_burned ?? null,
      active_calories: entry.active_calories ?? null,
      exercise_minutes: entry.exercise_minutes ?? null,
      exercises: entry.exercises || [],

      // Stress
      stress_score: entry.stress_score ?? null,
      stress_level: entry.stress_level || null,
      energy_level: entry.energy_level ?? null,
      mood: entry.mood || null,

      // Vitals
      respiratory_rate: entry.respiratory_rate ?? null,
      skin_temperature_deviation: entry.skin_temperature_deviation ?? null,
      systolic_bp: entry.systolic_bp ?? null,
      diastolic_bp: entry.diastolic_bp ?? null,

      // Hydration
      water_intake_ml: entry.water_intake_ml ?? null,
      caffeine_mg: entry.caffeine_mg ?? null,

      notes: entry.notes || null,
      raw_data: entry.raw_data || {},
    };

    const { data, error } = await this.supabase
      .from('wearable_data')
      .insert(insertData)
      .select()
      .single();

    if (error) {
      console.error('[WearableService] addEntry error:', error.message);
      throw error;
    }
    return data;
  }

  async updateEntry(id: string, updates: Partial<WearableData>): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const allowedFields = [
      'date', 'source', 'device_name',
      'sleep_duration_minutes', 'sleep_score', 'deep_sleep_minutes', 'light_sleep_minutes',
      'rem_sleep_minutes', 'awake_minutes', 'sleep_latency_minutes', 'sleep_start', 'sleep_end',
      'snoring_minutes', 'sleep_apnea_events', 'sleep_breathing_rate',
      'resting_heart_rate', 'avg_heart_rate', 'max_heart_rate', 'min_heart_rate',
      'heart_rate_variability', 'hrv_during_sleep',
      'spo2_avg', 'spo2_min',
      'steps', 'distance_km', 'active_minutes', 'calories_burned', 'active_calories',
      'exercise_minutes', 'exercises',
      'stress_score', 'stress_level', 'energy_level', 'mood',
      'respiratory_rate', 'skin_temperature_deviation', 'systolic_bp', 'diastolic_bp',
      'water_intake_ml', 'caffeine_mg',
      'notes', 'raw_data',
    ];

    const safeUpdates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        safeUpdates[key] = value;
      }
    }

    const { error } = await this.supabase
      .from('wearable_data')
      .update(safeUpdates)
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[WearableService] updateEntry error:', error.message);
      throw error;
    }
  }

  async deleteEntry(id: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('wearable_data')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[WearableService] deleteEntry error:', error.message);
      throw error;
    }
  }

  // ============================
  // References
  // ============================

  async getReferences(gender: string, age: number): Promise<WearableReference[]> {
    // Try gender-specific first, then fall back to 'any'
    const { data, error } = await this.supabase
      .from('wearable_references')
      .select('*')
      .or(`gender.eq.${gender},gender.eq.any`)
      .lte('age_min', age)
      .gte('age_max', age);

    if (error) {
      console.error('[WearableService] getReferences error:', error.message);
      return [];
    }

    // Prefer gender-specific over 'any' — deduplicate by metric
    const byMetric = new Map<string, WearableReference>();
    for (const ref of (data ?? [])) {
      const existing = byMetric.get(ref.metric);
      if (!existing || (ref.gender !== 'any' && existing.gender === 'any')) {
        byMetric.set(ref.metric, ref);
      }
    }
    return Array.from(byMetric.values());
  }

  getMetricStatus(metric: string, value: number, references: WearableReference[]): WearableMetricStatus {
    const ref = references.find(r => r.metric === metric);
    if (!ref) return 'normal';

    if (value >= ref.optimal_min && value <= ref.optimal_max) return 'optimal';
    if (value >= ref.normal_min && value <= ref.normal_max) return 'normal';
    if (value < ref.concern_min || value > ref.concern_max) return 'warning';
    return 'concern';
  }

  // ============================
  // Weekly Averages (for trends)
  // ============================

  async getWeeklyAverages(weeks = 4): Promise<{ week: string; averages: Record<string, number> }[]> {
    const entries = await this.getEntries(weeks * 7);
    if (!entries.length) return [];

    // Group by ISO week
    const weekMap = new Map<string, WearableData[]>();
    for (const entry of entries) {
      const d = new Date(entry.date);
      const weekStart = new Date(d);
      weekStart.setDate(d.getDate() - d.getDay());
      const weekKey = weekStart.toISOString().split('T')[0];
      if (!weekMap.has(weekKey)) weekMap.set(weekKey, []);
      weekMap.get(weekKey)!.push(entry);
    }

    const metricKeys = SNAPSHOT_METRICS.map(m => m.key);
    const result: { week: string; averages: Record<string, number> }[] = [];

    for (const [week, weekEntries] of weekMap) {
      const averages: Record<string, number> = {};
      for (const key of metricKeys) {
        const values = weekEntries
          .map(e => (e as any)[key] as number)
          .filter(v => v != null && !isNaN(v));
        if (values.length > 0) {
          averages[key] = values.reduce((s, v) => s + v, 0) / values.length;
        }
      }
      result.push({ week, averages });
    }

    return result.sort((a, b) => a.week.localeCompare(b.week));
  }

  // ============================
  // Health Summary (for diagnosis pipeline)
  // ============================

  async getHealthSummary(days = 30): Promise<WearableHealthSummary | null> {
    const entries = await this.getEntries(days);
    if (!entries?.length) return null;

    // --- Sleep analysis ---
    const sleepEntries = entries.filter(e => e.sleep_duration_minutes != null);
    const avgSleepMin = sleepEntries.length
      ? sleepEntries.reduce((sum, e) => sum + (e.sleep_duration_minutes ?? 0), 0) / sleepEntries.length
      : 0;
    const deepSleepEntries = sleepEntries.filter(e => e.deep_sleep_minutes != null);
    const avgDeepSleep = deepSleepEntries.length
      ? deepSleepEntries.reduce((sum, e) => sum + (e.deep_sleep_minutes ?? 0), 0) / deepSleepEntries.length
      : 0;
    const apneaEntries = sleepEntries.filter(e => (e.sleep_apnea_events ?? 0) > 0);

    // --- Heart analysis ---
    const heartEntries = entries.filter(e => e.resting_heart_rate != null);
    const avgRHR = heartEntries.length
      ? heartEntries.reduce((sum, e) => sum + (e.resting_heart_rate ?? 0), 0) / heartEntries.length
      : 0;
    const hrvEntries = entries.filter(e => e.heart_rate_variability != null);
    const avgHRV = hrvEntries.length
      ? hrvEntries.reduce((sum, e) => sum + (e.heart_rate_variability ?? 0), 0) / hrvEntries.length
      : 0;

    // RHR trend (first half vs second half)
    let rhrTrend: 'improving' | 'stable' | 'worsening' = 'stable';
    if (heartEntries.length >= 6) {
      const mid = Math.floor(heartEntries.length / 2);
      const olderHalf = heartEntries.slice(mid); // older entries (reversed order)
      const newerHalf = heartEntries.slice(0, mid);
      const olderAvg = olderHalf.reduce((s, e) => s + (e.resting_heart_rate ?? 0), 0) / olderHalf.length;
      const newerAvg = newerHalf.reduce((s, e) => s + (e.resting_heart_rate ?? 0), 0) / newerHalf.length;
      if (newerAvg < olderAvg - 2) rhrTrend = 'improving';
      else if (newerAvg > olderAvg + 2) rhrTrend = 'worsening';
    }

    // --- SpO2 analysis ---
    const spo2Entries = entries.filter(e => e.spo2_min != null);
    const hasNocturnalDesaturation = spo2Entries.some(e => (e.spo2_min ?? 100) < 90);
    const spo2AvgEntries = entries.filter(e => e.spo2_avg != null);
    const avgSpo2 = spo2AvgEntries.length
      ? spo2AvgEntries.reduce((s, e) => s + (e.spo2_avg ?? 0), 0) / spo2AvgEntries.length
      : 0;

    // --- Activity analysis ---
    const activityEntries = entries.filter(e => e.steps != null);
    const avgSteps = activityEntries.length
      ? activityEntries.reduce((sum, e) => sum + (e.steps ?? 0), 0) / activityEntries.length
      : 0;
    const activeMinEntries = entries.filter(e => e.active_minutes != null);
    const avgActiveMin = activeMinEntries.length
      ? activeMinEntries.reduce((sum, e) => sum + (e.active_minutes ?? 0), 0) / activeMinEntries.length
      : 0;

    // --- Stress analysis ---
    const stressEntries = entries.filter(e => e.stress_score != null);
    const avgStress = stressEntries.length
      ? stressEntries.reduce((sum, e) => sum + (e.stress_score ?? 0), 0) / stressEntries.length
      : 0;

    // --- Hydration analysis ---
    const waterEntries = entries.filter(e => e.water_intake_ml != null);
    const avgWater = waterEntries.length
      ? waterEntries.reduce((sum, e) => sum + (e.water_intake_ml ?? 0), 0) / waterEntries.length
      : 0;

    // --- Build key_concerns and positive_patterns ---
    const keyConcerns: string[] = [];
    const positivePatterns: string[] = [];

    if (sleepEntries.length > 0) {
      if (avgSleepMin < 360) {
        keyConcerns.push(`Average sleep only ${(avgSleepMin / 60).toFixed(1)} hours — below 6 hours increases insulin resistance by 30%`);
      } else if (avgSleepMin >= 420) {
        positivePatterns.push(`Good sleep duration averaging ${(avgSleepMin / 60).toFixed(1)} hours`);
      }
    }
    if (deepSleepEntries.length > 0 && avgDeepSleep < 45) {
      keyConcerns.push(`Deep sleep averaging only ${avgDeepSleep.toFixed(0)} minutes — insufficient for tissue repair`);
    }
    if (apneaEntries.length > 0) {
      keyConcerns.push(`Sleep apnea events detected on ${apneaEntries.length} nights — associated with hypertension and metabolic syndrome`);
    }
    if (heartEntries.length > 0) {
      if (avgRHR > 80) {
        keyConcerns.push(`Resting heart rate averaging ${avgRHR.toFixed(0)} bpm — elevated, may indicate poor cardiovascular fitness or chronic stress`);
      } else if (avgRHR < 65) {
        positivePatterns.push(`Good resting heart rate at ${avgRHR.toFixed(0)} bpm`);
      }
    }
    if (hrvEntries.length > 0 && avgHRV < 20) {
      keyConcerns.push(`HRV very low at ${avgHRV.toFixed(0)} ms — indicates high stress, poor recovery`);
    }
    if (hasNocturnalDesaturation) {
      keyConcerns.push('Nocturnal oxygen desaturation below 90% detected — possible sleep apnea, discuss with doctor');
    }
    if (activityEntries.length > 0) {
      if (avgSteps < 5000) {
        keyConcerns.push(`Averaging only ${avgSteps.toFixed(0)} steps/day — sedentary lifestyle worsens insulin resistance and TG`);
      } else if (avgSteps >= 8000) {
        positivePatterns.push(`Active lifestyle with ${avgSteps.toFixed(0)} average daily steps`);
      }
    }
    if (stressEntries.length > 0 && avgStress > 60) {
      keyConcerns.push(`Chronic stress detected (avg score ${avgStress.toFixed(0)}) — impacts cortisol, insulin resistance, and inflammation`);
    }
    if (waterEntries.length > 0 && avgWater < 2000) {
      keyConcerns.push(`Low water intake averaging ${(avgWater / 1000).toFixed(1)}L — aim for 2.5L+ in Indian climate`);
    } else if (waterEntries.length > 0 && avgWater >= 2500) {
      positivePatterns.push(`Good hydration at ${(avgWater / 1000).toFixed(1)}L average daily`);
    }

    // --- Build summary string ---
    const summaryParts = [
      sleepEntries.length ? `Sleep: ${(avgSleepMin / 60).toFixed(1)}hrs avg, deep sleep ${avgDeepSleep.toFixed(0)}min` : '',
      heartEntries.length ? `Heart: RHR ${avgRHR.toFixed(0)}bpm, HRV ${hrvEntries.length ? avgHRV.toFixed(0) + 'ms' : 'N/A'}` : '',
      activityEntries.length ? `Activity: ${avgSteps.toFixed(0)} steps/day, ${avgActiveMin.toFixed(0)} active min` : '',
      spo2AvgEntries.length ? `SpO2: avg ${avgSpo2.toFixed(1)}%` : '',
      stressEntries.length ? `Stress: avg ${avgStress.toFixed(0)}/100` : '',
      waterEntries.length ? `Hydration: ${(avgWater / 1000).toFixed(1)}L/day` : '',
    ].filter(Boolean).join('. ');

    return {
      sleep_quality: avgSleepMin >= 420 && avgDeepSleep >= 60 ? 'good' : avgSleepMin >= 360 ? 'fair' : 'poor',
      avg_sleep_hours: avgSleepMin / 60,
      deep_sleep_adequate: avgDeepSleep >= 45,
      has_apnea_risk: apneaEntries.length > 0 || hasNocturnalDesaturation,
      cardio_fitness: avgRHR > 0 && avgRHR < 60 ? 'excellent' : avgRHR < 70 ? 'good' : avgRHR < 80 ? 'fair' : 'poor',
      resting_hr_trend: rhrTrend,
      hrv_status: avgHRV >= 40 ? 'good' : avgHRV >= 20 ? 'low' : 'very_low',
      spo2_concern: hasNocturnalDesaturation || (avgSpo2 > 0 && avgSpo2 < 94),
      nocturnal_desaturation: hasNocturnalDesaturation,
      activity_level: avgSteps >= 10000 ? 'very_active' : avgSteps >= 7500 ? 'active' : avgSteps >= 5000 ? 'moderate' : avgSteps >= 2500 ? 'light' : 'sedentary',
      avg_daily_steps: avgSteps,
      meets_who_guidelines: avgActiveMin >= 21.4, // 150 min/week = ~21.4/day
      stress_level: avgStress > 70 ? 'chronic' : avgStress > 50 ? 'high' : avgStress > 30 ? 'moderate' : 'low',
      hydration_adequate: avgWater >= 2000,
      summary: summaryParts,
      key_concerns: keyConcerns,
      positive_patterns: positivePatterns,
    };
  }

  // ============================
  // Context Building (for AI Doctor Chat)
  // ============================

  async buildWearableContext(): Promise<string> {
    try {
      const summary = await this.getHealthSummary(30);
      if (!summary) return 'WEARABLE DATA: No data available';

      const lines: string[] = ['WEARABLE & DAILY HEALTH DATA (last 30 days)'];
      lines.push(summary.summary);

      if (summary.key_concerns.length > 0) {
        lines.push('\nKEY CONCERNS:');
        summary.key_concerns.forEach(c => lines.push(`- ⚠ ${c}`));
      }
      if (summary.positive_patterns.length > 0) {
        lines.push('\nPOSITIVE PATTERNS:');
        summary.positive_patterns.forEach(p => lines.push(`- ✓ ${p}`));
      }

      // Categorized status
      lines.push(`\nSLEEP: ${summary.sleep_quality} quality, ${summary.avg_sleep_hours.toFixed(1)}h avg, deep sleep ${summary.deep_sleep_adequate ? 'adequate' : 'insufficient'}, apnea risk: ${summary.has_apnea_risk ? 'YES' : 'no'}`);
      lines.push(`CARDIO: ${summary.cardio_fitness} fitness, RHR trend ${summary.resting_hr_trend}, HRV ${summary.hrv_status}`);
      lines.push(`ACTIVITY: ${summary.activity_level}, ${summary.avg_daily_steps.toFixed(0)} steps/day, WHO guidelines ${summary.meets_who_guidelines ? 'MET' : 'NOT MET'}`);
      lines.push(`STRESS: ${summary.stress_level}`);
      lines.push(`HYDRATION: ${summary.hydration_adequate ? 'adequate' : 'insufficient'}`);

      if (summary.spo2_concern) {
        lines.push(`SpO2: CONCERN — nocturnal desaturation detected`);
      }

      return lines.join('\n');
    } catch (err) {
      console.warn('[WearableService] buildContext error:', err);
      return 'WEARABLE DATA: Unable to load';
    }
  }
}
