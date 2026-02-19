/**
 * HealthScoreService — Phase 3A: Health Scoring Engine
 *
 * Computes 5 health pillar scores (0-100) with confidence levels by combining
 * ALL data sources: Samsung Health wearable, blood reports/biomarkers, body metrics,
 * lifestyle diary, medications, and diagnosis history.
 *
 * Pillars:
 *   1. Cardiovascular Health (25%)
 *   2. Recovery & Sleep (25%)
 *   3. Physical Fitness (20%)
 *   4. Stress & Mental Wellness (15%)
 *   5. Body & Metabolic Health (15%)
 *
 * This is a BACKEND SERVICE — no UI. Pure computation + persistence.
 * AI insights (ai_insights field) will be added in Phase 3C.
 */
import { Injectable, inject, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { CycleTrackingService } from './cycle-tracking.service';

// =====================================================================
// TYPES
// =====================================================================

export interface HealthScore {
  id?: string;
  profile_id: string;
  score_date: string;       // YYYY-MM-DD
  computed_at: string;

  overall_score: number;    // 0-100
  overall_confidence: number; // 0-100

  cardiovascular_score: number;
  cardiovascular_confidence: number;

  recovery_sleep_score: number;
  recovery_sleep_confidence: number;

  physical_fitness_score: number;
  physical_fitness_confidence: number;

  stress_mental_score: number;
  stress_mental_confidence: number;

  body_metabolic_score: number;
  body_metabolic_confidence: number;

  data_sources: DataSourcesSummary;
  pillar_details: Record<string, PillarDetail>;
  ai_insights: AIInsights | null;
  cycle_context: CycleContext | null;

  computation_version: string;
  computation_time_ms: number;
}

export interface PillarResult {
  score: number;        // 0-100
  confidence: number;   // 0-100
  details: PillarDetail;
}

export interface PillarDetail {
  components: MetricComponent[];
  missing_data: string[];
  improvement_tips: string[];
}

export interface MetricComponent {
  metric: string;
  display_name: string;
  value: any;
  unit: string;
  score: number;         // 0-100 normalized
  weight: number;        // 0-1
  source: string;        // wearable, blood_report, diary, profile, medication
  recency_days: number;
  status: 'excellent' | 'good' | 'fair' | 'poor' | 'critical';
  reference_range?: string;
}

export interface DataSourcesSummary {
  wearable: { available: boolean; records: number; recency_days: number };
  blood_reports: { available: boolean; reports: number; recency_days: number };
  imaging: { available: boolean; reports: number; recency_days: number };
  body_metrics: { available: boolean; records: number; recency_days: number };
  diary: { available: boolean; entries: number; recency_days: number };
  medications: { available: boolean; active: number };
  diagnosis: { available: boolean; conditions: number };
}

export interface AIInsights {
  summary: string;
  improvements: string[];
  alerts: string[];
  correlations: string[];
}

export interface CycleAdjustment {
  affected_pillars: string[];
  message: string;
  suppress_decline_alerts: boolean;
  expected_changes: Record<string, string>;
}

export interface CycleContext {
  phase: string;
  day_in_phase: number;
  cycle_day: number;
  adjustments: CycleAdjustment;
}

/** Raw data gathered from all sources */
interface RawHealthData {
  dailyActivity: any[];
  sleepData: any[];
  stressData: any[];
  hrvData: any[];
  spo2Data: any[];
  bpData: any[];
  respiratoryData: any[];
  skinTempData: any[];
  exerciseData: any[];
  bodyMetrics: any[];
  ecgData: any[];
  ageIndex: any[];
  vitalityScores: any[];
  antioxidantData: any[];
  healthAlerts: any[];
  biomarkers: any[];
  healthProfile: any;
  diaryEntries: any[];
  dailySummaries: any[];
  medications: any[];
  adherence: any[];
  diagnoses: any[];
  cgmDailySummaries: any[];
  targetDate: Date;
}

// =====================================================================
// SERVICE
// =====================================================================

@Injectable({ providedIn: 'root' })
export class HealthScoreService {
  private supabase = inject(SupabaseService);
  private profileService = inject(HealthProfileService);
  private cycleService = inject(CycleTrackingService);

  // Current computed scores (signals)
  currentScore = signal<HealthScore | null>(null);
  scoreHistory = signal<HealthScore[]>([]);
  loading = signal(false);
  lastError = signal<string | null>(null);

  // =======================================
  // MAIN PUBLIC METHODS
  // =======================================

  /**
   * Compute health score for a specific date (default: today).
   * Gathers all data, computes each pillar, calculates confidence,
   * saves to database, and returns the result.
   */
  async computeScore(profileId: string, targetDate?: Date): Promise<HealthScore> {
    const date = targetDate || new Date();
    const startTime = Date.now();

    this.loading.set(true);
    this.lastError.set(null);

    try {
      // 1. Gather all raw data from all sources
      const rawData = await this.gatherAllData(profileId, date);

      // 2. Compute each pillar score
      const cardiovascular = this.computeCardiovascularScore(rawData);
      const recoverySleep = this.computeRecoverySleepScore(rawData);
      const physicalFitness = this.computePhysicalFitnessScore(rawData);
      const stressMental = this.computeStressMentalScore(rawData);
      const bodyMetabolic = this.computeBodyMetabolicScore(rawData);

      // 3. Compute overall score (weighted average)
      const overall = this.computeOverallScore(
        cardiovascular, recoverySleep, physicalFitness, stressMental, bodyMetabolic
      );

      // 4. Build data sources summary
      const dataSources = this.buildDataSourcesSummary(rawData);

      // 5. Build pillar details
      const pillarDetails = {
        cardiovascular: cardiovascular.details,
        recovery_sleep: recoverySleep.details,
        physical_fitness: physicalFitness.details,
        stress_mental: stressMental.details,
        body_metabolic: bodyMetabolic.details,
      };

      // 6. Assemble final score object
      const score: HealthScore = {
        profile_id: profileId,
        score_date: date.toISOString().split('T')[0],
        computed_at: new Date().toISOString(),

        overall_score: overall.score,
        overall_confidence: overall.confidence,

        cardiovascular_score: cardiovascular.score,
        cardiovascular_confidence: cardiovascular.confidence,

        recovery_sleep_score: recoverySleep.score,
        recovery_sleep_confidence: recoverySleep.confidence,

        physical_fitness_score: physicalFitness.score,
        physical_fitness_confidence: physicalFitness.confidence,

        stress_mental_score: stressMental.score,
        stress_mental_confidence: stressMental.confidence,

        body_metabolic_score: bodyMetabolic.score,
        body_metabolic_confidence: bodyMetabolic.confidence,

        data_sources: dataSources,
        pillar_details: pillarDetails,
        ai_insights: null, // Phase 3C
        cycle_context: null, // populated below if cycle tracking enabled

        computation_version: '1.0',
        computation_time_ms: Date.now() - startTime,
      };

      // 6b. Add cycle context annotation (if cycle tracking enabled)
      try {
        const cyclePhase = await this.cycleService.getCurrentPhase();
        if (cyclePhase) {
          score.cycle_context = {
            phase: cyclePhase.phase,
            day_in_phase: cyclePhase.dayInPhase,
            cycle_day: cyclePhase.cycleDay,
            adjustments: this.getCycleAdjustments(cyclePhase.phase),
          };
        }
      } catch {
        // Cycle context is non-critical — don't block scoring
      }

      // 7. Save to database (upsert on profile_id + score_date)
      await this.saveScore(score);

      // 8. Update signals
      this.currentScore.set(score);

      console.log(`[HealthScore] Computed in ${score.computation_time_ms}ms — overall: ${score.overall_score} (confidence: ${score.overall_confidence}%)`);
      return score;

    } catch (err: any) {
      console.error('[HealthScore] Computation failed:', err);
      this.lastError.set(err?.message || 'Score computation failed');
      throw err;
    } finally {
      this.loading.set(false);
    }
  }

  // =======================================
  // CYCLE-AWARE ADJUSTMENTS
  // =======================================

  /**
   * Returns context annotations for a given cycle phase.
   * Does NOT modify raw scores — only provides interpretation context.
   */
  private getCycleAdjustments(phase: string): CycleAdjustment {
    switch (phase) {
      case 'menstrual':
        return {
          affected_pillars: ['recovery_sleep', 'stress_mental', 'physical_fitness'],
          message: 'Menstrual phase — lower energy and recovery scores are normal',
          suppress_decline_alerts: true,
          expected_changes: {
            recovery_sleep: 'May show -5 to -15% — normal due to menstruation',
            stress_mental: 'May show elevated — normal hormonal response',
            physical_fitness: 'Reduced exercise performance is expected',
          },
        };
      case 'follicular':
        return {
          affected_pillars: [],
          message: 'Follicular phase — energy typically increasing',
          suppress_decline_alerts: false,
          expected_changes: {},
        };
      case 'ovulation':
        return {
          affected_pillars: [],
          message: 'Ovulatory phase — peak energy window',
          suppress_decline_alerts: false,
          expected_changes: {},
        };
      case 'luteal':
        return {
          affected_pillars: ['stress_mental', 'recovery_sleep', 'body_metabolic'],
          message: 'Luteal phase — PMS symptoms may affect stress, sleep, and weight',
          suppress_decline_alerts: true,
          expected_changes: {
            stress_mental: 'May show elevated — normal pre-menstrual response',
            recovery_sleep: 'Sleep disruption common in late luteal phase',
            body_metabolic: 'Water retention may cause weight fluctuation (+1-2 kg normal)',
          },
        };
      default:
        return {
          affected_pillars: [],
          message: '',
          suppress_decline_alerts: false,
          expected_changes: {},
        };
    }
  }

  /**
   * Get score history for trend charts.
   */
  async getScoreHistory(profileId: string, days: number = 30): Promise<HealthScore[]> {
    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - days);

    try {
      const { data } = await this.supabase.client
        .from('health_scores')
        .select('*')
        .eq('profile_id', profileId)
        .gte('score_date', sinceDate.toISOString().split('T')[0])
        .order('score_date', { ascending: true });

      const history = (data || []) as HealthScore[];
      this.scoreHistory.set(history);
      return history;
    } catch (err) {
      console.error('[HealthScore] Failed to get history:', err);
      return [];
    }
  }

  /**
   * Get the latest saved score without recomputing.
   */
  async getLatestScore(profileId: string): Promise<HealthScore | null> {
    try {
      const { data } = await this.supabase.client
        .from('health_scores')
        .select('*')
        .eq('profile_id', profileId)
        .order('score_date', { ascending: false })
        .limit(1)
        .single();

      if (data) {
        this.currentScore.set(data as HealthScore);
      }
      return data as HealthScore | null;
    } catch {
      return null;
    }
  }

  /**
   * Check if score should be recomputed (last computation > 24hrs ago).
   */
  async shouldRecompute(profileId: string): Promise<boolean> {
    const latest = await this.getLatestScore(profileId);
    if (!latest) return true;

    const hoursSinceComputed = (Date.now() - new Date(latest.computed_at).getTime()) / (1000 * 60 * 60);
    return hoursSinceComputed > 24;
  }

  // =======================================
  // DATA GATHERING LAYER
  // =======================================

  /**
   * Fetch ALL data sources in parallel.
   * Each fetch is resilient — catches errors individually so one failing table
   * doesn't block the entire computation.
   */
  private async gatherAllData(profileId: string, targetDate: Date): Promise<RawHealthData> {
    const thirtyDaysAgo = new Date(targetDate);
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const sinceStr = thirtyDaysAgo.toISOString();
    const sinceDateStr = thirtyDaysAgo.toISOString().split('T')[0];

    const [
      dailyActivity, sleepData, stressData, hrvData, spo2Data,
      bpData, respiratoryData, skinTempData, exerciseData, bodyMetrics,
      ecgData, ageIndex, vitalityScores, antioxidantData, healthAlerts,
      biomarkers, healthProfile, diaryEntries, dailySummaries,
      medications, adherence, diagnoses, cgmDailySummaries,
    ] = await Promise.all([
      this.safeFetch(() => this.fetchSamsungTable(profileId, 'samsung_daily_activity', 'day_date', sinceDateStr, 30)),
      this.safeFetch(() => this.fetchSamsungTable(profileId, 'samsung_sleep', 'start_time', sinceStr, 30)),
      this.safeFetch(() => this.fetchSamsungTable(profileId, 'samsung_stress', 'recorded_at', sinceStr, 100)),
      this.safeFetch(() => this.fetchSamsungTable(profileId, 'samsung_hrv', 'recorded_at', sinceStr, 100)),
      this.safeFetch(() => this.fetchSamsungTable(profileId, 'samsung_spo2', 'recorded_at', sinceStr, 60)),
      this.safeFetch(() => this.fetchSamsungTable(profileId, 'samsung_blood_pressure', 'recorded_at', sinceStr, 30)),
      this.safeFetch(() => this.fetchSamsungTable(profileId, 'samsung_respiratory_rate', 'recorded_at', sinceStr, 30)),
      this.safeFetch(() => this.fetchSamsungTable(profileId, 'samsung_skin_temperature', 'recorded_at', sinceStr, 30)),
      this.safeFetch(() => this.fetchSamsungTable(profileId, 'samsung_exercises', 'start_time', sinceStr, 50)),
      this.safeFetch(() => this.fetchSamsungTable(profileId, 'samsung_body_metrics', 'recorded_at', sinceStr, 30)),
      this.safeFetch(() => this.fetchSamsungTable(profileId, 'samsung_ecg', 'recorded_at', sinceStr, 20)),
      this.safeFetch(() => this.fetchSamsungTable(profileId, 'samsung_age_index', 'recorded_at', sinceStr, 10)),
      this.safeFetch(() => this.fetchSamsungTable(profileId, 'samsung_vitality_score', 'day_date', sinceDateStr, 30)),
      this.safeFetch(() => this.fetchSamsungTable(profileId, 'samsung_antioxidant', 'recorded_at', sinceStr, 10)),
      this.safeFetch(() => this.fetchSamsungTable(profileId, 'samsung_health_alerts', 'recorded_at', sinceStr, 50)),
      this.safeFetch(() => this.fetchBiomarkers(profileId)),
      this.safeFetch(() => this.fetchHealthProfile(profileId)),
      this.safeFetch(() => this.fetchDiaryEntries(profileId, sinceDateStr)),
      this.safeFetch(() => this.fetchDailySummaries(profileId, sinceDateStr)),
      this.safeFetch(() => this.fetchMedications(profileId)),
      this.safeFetch(() => this.fetchAdherence(profileId, sinceDateStr)),
      this.safeFetch(() => this.fetchDiagnoses(profileId)),
      this.safeFetch(() => this.fetchCgmDailySummaries(profileId, sinceDateStr)),
    ]);

    return {
      dailyActivity, sleepData, stressData, hrvData, spo2Data,
      bpData, respiratoryData, skinTempData, exerciseData, bodyMetrics,
      ecgData, ageIndex, vitalityScores, antioxidantData, healthAlerts,
      biomarkers, healthProfile, diaryEntries, dailySummaries,
      medications, adherence, diagnoses, cgmDailySummaries, targetDate,
    };
  }

  /** Wraps a fetch in try/catch — returns empty array/null on error */
  private async safeFetch<T>(fn: () => Promise<T>): Promise<T> {
    try {
      return await fn();
    } catch (err) {
      console.warn('[HealthScore] Data fetch warning:', err);
      return [] as any;
    }
  }

  // ------------- Individual fetch methods -------------

  private async fetchSamsungTable(
    profileId: string, table: string, dateCol: string, since: string, limit: number
  ): Promise<any[]> {
    const { data } = await this.supabase.client
      .from(table)
      .select('*')
      .eq('profile_id', profileId)
      .gte(dateCol, since)
      .order(dateCol, { ascending: false })
      .limit(limit);
    return data || [];
  }

  private async fetchBiomarkers(profileId: string): Promise<any[]> {
    // Get latest biomarker values from biomarker_history (no date filter — we want latest)
    const { data } = await this.supabase.client
      .from('biomarker_history')
      .select('*')
      .eq('profile_id', profileId)
      .order('report_date', { ascending: false })
      .limit(200);
    return data || [];
  }

  private async fetchHealthProfile(profileId: string): Promise<any> {
    const { data } = await this.supabase.client
      .from('health_profiles')
      .select('*')
      .eq('id', profileId)
      .single();
    return data;
  }

  private async fetchDiaryEntries(profileId: string, since: string): Promise<any[]> {
    const { data } = await this.supabase.client
      .from('lifestyle_diary')
      .select('*')
      .eq('profile_id', profileId)
      .gte('date', since)
      .order('date', { ascending: false })
      .limit(30);
    return data || [];
  }

  private async fetchDailySummaries(profileId: string, since: string): Promise<any[]> {
    const { data } = await this.supabase.client
      .from('lifestyle_daily_summary')
      .select('*')
      .eq('profile_id', profileId)
      .gte('date', since)
      .order('date', { ascending: false })
      .limit(30);
    return data || [];
  }

  private async fetchMedications(profileId: string): Promise<any[]> {
    const { data } = await this.supabase.client
      .from('medications_tracker')
      .select('*')
      .eq('profile_id', profileId)
      .eq('status', 'current')
      .limit(50);
    return data || [];
  }

  private async fetchAdherence(profileId: string, since: string): Promise<any[]> {
    const { data } = await this.supabase.client
      .from('checklist_adherence')
      .select('*')
      .eq('profile_id', profileId)
      .gte('date', since)
      .order('date', { ascending: false })
      .limit(30);
    return data || [];
  }

  private async fetchDiagnoses(profileId: string): Promise<any[]> {
    // medical_conditions uses user_id for RLS, profile_id added later (may be null)
    // Try profile_id first, fallback to no profile filter (RLS handles user isolation)
    const { data, error } = await this.supabase.client
      .from('medical_conditions')
      .select('*')
      .eq('profile_id', profileId)
      .is('is_active', true)
      .limit(30);
    if (error || !data || data.length === 0) {
      // Fallback: query without profile_id filter (RLS on user_id still protects)
      const { data: fallbackData } = await this.supabase.client
        .from('medical_conditions')
        .select('*')
        .is('is_active', true)
        .limit(30);
      return fallbackData || [];
    }
    return data;
  }

  private async fetchCgmDailySummaries(profileId: string, since: string): Promise<any[]> {
    const { data } = await this.supabase.client
      .from('cgm_daily_summary')
      .select('*')
      .eq('profile_id', profileId)
      .gte('summary_date', since)
      .order('summary_date', { ascending: false })
      .limit(30);
    return data || [];
  }

  // =======================================
  // SCORING ALGORITHMS
  // =======================================

  // --- Overall Score ---
  // Weights: Cardio 25%, Recovery 25%, Physical 20%, Stress 15%, Body 15%

  private computeOverallScore(
    cardio: PillarResult,
    recovery: PillarResult,
    physical: PillarResult,
    stress: PillarResult,
    body: PillarResult,
  ): { score: number; confidence: number } {
    const pillars = [
      { result: cardio, weight: 0.25 },
      { result: recovery, weight: 0.25 },
      { result: physical, weight: 0.20 },
      { result: stress, weight: 0.15 },
      { result: body, weight: 0.15 },
    ];

    const score = Math.round(
      pillars.reduce((sum, p) => sum + p.result.score * p.weight, 0)
    );
    const confidence = Math.round(
      pillars.reduce((sum, p) => sum + p.result.confidence * p.weight, 0)
    );

    return { score, confidence };
  }

  // ==========================================================
  // PILLAR 1: CARDIOVASCULAR HEALTH (25%)
  // ==========================================================

  private computeCardiovascularScore(data: RawHealthData): PillarResult {
    const components: MetricComponent[] = [];
    const missingData: string[] = [];
    const gender = data.healthProfile?.gender || 'male';

    // --- WEARABLE SOURCES ---

    // Resting HR (from HRV readings taken at rest — lowest readings as proxy)
    if (data.hrvData.length > 0) {
      const hrValues = data.hrvData.map((h: any) => h.mean_heart_rate || h.min_heart_rate).filter(Boolean);
      if (hrValues.length > 0) {
        const avgRestingHR = Math.round(avg(hrValues));
        const score = normalizeMetric(avgRestingHR, 60, 100, { min: 55, max: 70 });
        components.push({
          metric: 'resting_hr', display_name: 'Resting Heart Rate', value: avgRestingHR,
          unit: 'bpm', score, weight: 0.10, source: 'wearable',
          recency_days: daysSince(data.hrvData[0].recorded_at, data.targetDate),
          status: getStatus(score), reference_range: '55-70 bpm (optimal)',
        });
      }
    } else {
      missingData.push('Heart rate data — import Samsung Health or wear your watch');
    }

    // HRV (RMSSD avg)
    if (data.hrvData.length > 0) {
      const rmssdValues = data.hrvData.map((h: any) => h.rmssd || h.hrv_value).filter(Boolean);
      if (rmssdValues.length > 0) {
        const avgHRV = Math.round(avg(rmssdValues));
        const score = normalizeMetric(avgHRV, 60, 15); // higher is better
        components.push({
          metric: 'hrv_rmssd', display_name: 'Heart Rate Variability', value: avgHRV,
          unit: 'ms', score, weight: 0.12, source: 'wearable',
          recency_days: daysSince(data.hrvData[0].recorded_at, data.targetDate),
          status: getStatus(score), reference_range: '>40ms (good), >60ms (excellent)',
        });
      }
    } else {
      missingData.push('HRV data — wear your watch more consistently');
    }

    // Blood Pressure
    if (data.bpData.length > 0) {
      const latestBP = data.bpData[0];
      if (latestBP.systolic && latestBP.diastolic) {
        const systolicScore = normalizeMetric(latestBP.systolic, 115, 180, { min: 100, max: 125 });
        const diastolicScore = normalizeMetric(latestBP.diastolic, 75, 110, { min: 65, max: 85 });
        const bpScore = Math.round((systolicScore + diastolicScore) / 2);
        components.push({
          metric: 'blood_pressure', display_name: 'Blood Pressure',
          value: `${latestBP.systolic}/${latestBP.diastolic}`, unit: 'mmHg',
          score: bpScore, weight: 0.12, source: 'wearable',
          recency_days: daysSince(latestBP.recorded_at, data.targetDate),
          status: getStatus(bpScore), reference_range: '110-125/65-85 mmHg',
        });
      }
    } else {
      missingData.push('Blood pressure readings');
    }

    // SpO2
    if (data.spo2Data.length > 0) {
      const spo2Values = data.spo2Data.map((r: any) => r.spo2_percent).filter(Boolean);
      if (spo2Values.length > 0) {
        const avgSpo2 = avg(spo2Values);
        // SpO2: 98-100 = 100, <90 = 0
        const score = normalizeMetric(avgSpo2, 99, 88, { min: 96, max: 100 });
        components.push({
          metric: 'spo2', display_name: 'Blood Oxygen', value: Math.round(avgSpo2 * 10) / 10,
          unit: '%', score, weight: 0.08, source: 'wearable',
          recency_days: daysSince(data.spo2Data[0].recorded_at, data.targetDate),
          status: getStatus(score), reference_range: '96-100%',
        });
      }
    } else {
      missingData.push('Blood oxygen (SpO2) data');
    }

    // ECG (% normal readings)
    // Samsung Health uses classification values like "SINUS_RHYTHM", "INCONCLUSIVE", "AFib", etc.
    if (data.ecgData.length > 0) {
      const normalKeywords = ['normal', 'sinus', 'sinus_rhythm'];
      const abnormalKeywords = ['afib', 'atrial_fibrillation', 'abnormal', 'irregular'];
      const normalCount = data.ecgData.filter((e: any) => {
        const cls = (e.classification || '').toLowerCase().replace(/\s+/g, '_');
        return normalKeywords.some(kw => cls.includes(kw));
      }).length;
      const abnormalCount = data.ecgData.filter((e: any) => {
        const cls = (e.classification || '').toLowerCase().replace(/\s+/g, '_');
        return abnormalKeywords.some(kw => cls.includes(kw));
      }).length;
      const unrecognizedCount = data.ecgData.length - normalCount - abnormalCount;

      let normalPct: number;
      let score: number;
      let confidence = 0.05; // default weight

      if (normalCount === 0 && abnormalCount === 0) {
        // All classifications are unrecognized strings — data quality issue, not a health concern
        normalPct = -1; // flag as indeterminate
        score = 50; // neutral score instead of critical 0
        confidence = 0.01; // very low weight — don't let this influence overall score
        console.warn(`[HealthScore] ECG: ${data.ecgData.length} records but 0 recognized classifications — treating as indeterminate`);
      } else {
        const recognizedTotal = normalCount + abnormalCount;
        normalPct = Math.round((normalCount / recognizedTotal) * 100);
        score = normalPct; // 100% normal of recognized = 100
      }

      components.push({
        metric: 'ecg_normal', display_name: 'ECG Readings',
        value: normalPct === -1 ? `${data.ecgData.length} readings (unclassified)` : `${normalPct}% normal`,
        unit: normalPct === -1 ? '' : '%', score, weight: confidence, source: 'wearable',
        recency_days: daysSince(data.ecgData[0].recorded_at, data.targetDate),
        status: normalPct === -1 ? 'fair' as any : getStatus(score),
        reference_range: '100% normal',
      });
    }

    // Exercise regularity (days per week with exercise)
    if (data.exerciseData.length > 0) {
      const exerciseDays = new Set(data.exerciseData.map((e: any) =>
        (e.start_time || '').split('T')[0]
      )).size;
      const daysPerWeek = Math.round((exerciseDays / 4.3) * 10) / 10; // ~4.3 weeks in 30 days
      const score = normalizeMetric(daysPerWeek, 5, 0); // 5 days/week = 100
      components.push({
        metric: 'exercise_regularity', display_name: 'Exercise Regularity',
        value: Math.round(daysPerWeek * 10) / 10, unit: 'days/wk',
        score, weight: 0.05, source: 'wearable',
        recency_days: daysSince(data.exerciseData[0].start_time, data.targetDate),
        status: getStatus(score), reference_range: '4-5 days/week',
      });
    }

    // --- BLOOD REPORT SOURCES ---

    // LDL Cholesterol
    const ldl = this.findBiomarker(data.biomarkers, ['LDL', 'LDL Cholesterol', 'LDL-C', 'LDL DIRECT']);
    if (ldl) {
      const score = normalizeMetric(ldl.value, 70, 190); // lower is better
      components.push({
        metric: 'ldl_cholesterol', display_name: 'LDL Cholesterol', value: ldl.value,
        unit: 'mg/dL', score, weight: 0.12, source: 'blood_report',
        recency_days: daysSince(ldl.date, data.targetDate),
        status: getStatus(score), reference_range: '<100 mg/dL (optimal <70)',
      });
    } else {
      missingData.push('LDL Cholesterol — upload lipid panel');
    }

    // HDL Cholesterol
    const hdl = this.findBiomarker(data.biomarkers, ['HDL', 'HDL Cholesterol', 'HDL-C', 'HDL DIRECT']);
    if (hdl) {
      const idealHDL = gender === 'female' ? 55 : 50;
      const score = normalizeMetric(hdl.value, idealHDL + 10, 25); // higher is better
      components.push({
        metric: 'hdl_cholesterol', display_name: 'HDL Cholesterol', value: hdl.value,
        unit: 'mg/dL', score, weight: 0.08, source: 'blood_report',
        recency_days: daysSince(hdl.date, data.targetDate),
        status: getStatus(score), reference_range: `>${idealHDL} mg/dL`,
      });
    } else {
      missingData.push('HDL Cholesterol — upload lipid panel');
    }

    // Triglycerides
    const tg = this.findBiomarker(data.biomarkers, ['Triglycerides', 'TG', 'TRIGLYCERIDE']);
    if (tg) {
      const score = normalizeMetric(tg.value, 100, 500); // lower is better
      components.push({
        metric: 'triglycerides', display_name: 'Triglycerides', value: tg.value,
        unit: 'mg/dL', score, weight: 0.08, source: 'blood_report',
        recency_days: daysSince(tg.date, data.targetDate),
        status: getStatus(score), reference_range: '<150 mg/dL',
      });
    } else {
      missingData.push('Triglycerides — upload lipid panel');
    }

    // hs-CRP
    const crp = this.findBiomarker(data.biomarkers, ['CRP', 'hs-CRP', 'C-REACTIVE PROTEIN', 'C REACTIVE PROTEIN']);
    if (crp) {
      const score = normalizeMetric(crp.value, 0.5, 10); // lower is better
      components.push({
        metric: 'hs_crp', display_name: 'hs-CRP (Inflammation)', value: crp.value,
        unit: 'mg/L', score, weight: 0.07, source: 'blood_report',
        recency_days: daysSince(crp.date, data.targetDate),
        status: getStatus(score), reference_range: '<1 mg/L',
      });
    }

    // Homocysteine
    const homocysteine = this.findBiomarker(data.biomarkers, ['Homocysteine', 'HOMOCYSTEINE']);
    if (homocysteine) {
      const score = normalizeMetric(homocysteine.value, 8, 20); // lower is better
      components.push({
        metric: 'homocysteine', display_name: 'Homocysteine', value: homocysteine.value,
        unit: '\u00b5mol/L', score, weight: 0.05, source: 'blood_report',
        recency_days: daysSince(homocysteine.date, data.targetDate),
        status: getStatus(score), reference_range: '<12 \u00b5mol/L',
      });
    }

    // --- COMPUTE PILLAR SCORE ---
    const { pillarScore, confidence } = this.computePillarScoreAndConfidence(components, missingData, data);

    return {
      score: pillarScore,
      confidence,
      details: {
        components,
        missing_data: missingData,
        improvement_tips: this.getCardiovascularTips(components, missingData),
      },
    };
  }

  // ==========================================================
  // PILLAR 2: RECOVERY & SLEEP (25%)
  // ==========================================================

  private computeRecoverySleepScore(data: RawHealthData): PillarResult {
    const components: MetricComponent[] = [];
    const missingData: string[] = [];

    // Sleep Duration (avg)
    if (data.sleepData.length > 0) {
      const durations = data.sleepData.map((s: any) => s.duration_minutes).filter(Boolean);
      if (durations.length > 0) {
        const avgMin = avg(durations);
        const avgHrs = avgMin / 60;
        // 7-9 hrs ideal, <4 or >11 = 0
        let score: number;
        if (avgHrs >= 7 && avgHrs <= 9) {
          score = 100;
        } else if (avgHrs < 7) {
          score = normalizeMetric(avgHrs, 7, 4);
        } else {
          score = normalizeMetric(avgHrs, 9, 12); // over-sleeping is also bad
        }
        components.push({
          metric: 'sleep_duration', display_name: 'Sleep Duration',
          value: Math.round(avgHrs * 10) / 10, unit: 'hrs',
          score, weight: 0.15, source: 'wearable',
          recency_days: daysSince(data.sleepData[0].start_time, data.targetDate),
          status: getStatus(score), reference_range: '7-9 hours',
        });
      }
    } else {
      missingData.push('Sleep data — wear your watch to bed');
    }

    // Sleep Efficiency (avg)
    if (data.sleepData.length > 0) {
      const efficiencies = data.sleepData.map((s: any) => s.efficiency).filter(Boolean);
      if (efficiencies.length > 0) {
        const avgEff = avg(efficiencies);
        const score = normalizeMetric(avgEff, 95, 70); // higher is better
        components.push({
          metric: 'sleep_efficiency', display_name: 'Sleep Efficiency',
          value: Math.round(avgEff), unit: '%',
          score, weight: 0.12, source: 'wearable',
          recency_days: daysSince(data.sleepData[0].start_time, data.targetDate),
          status: getStatus(score), reference_range: '>90%',
        });
      }
    }

    // Deep Sleep %
    if (data.sleepData.length > 0) {
      const deepSleepPcts = data.sleepData
        .filter((s: any) => s.deep_sleep_time && s.total_sleep_time && s.total_sleep_time > 0)
        .map((s: any) => (s.deep_sleep_time / s.total_sleep_time) * 100);
      if (deepSleepPcts.length > 0) {
        const avgDeep = avg(deepSleepPcts);
        // 15-25% ideal
        let score: number;
        if (avgDeep >= 15 && avgDeep <= 25) score = 100;
        else if (avgDeep < 15) score = normalizeMetric(avgDeep, 15, 5);
        else score = normalizeMetric(avgDeep, 25, 40);
        components.push({
          metric: 'deep_sleep_pct', display_name: 'Deep Sleep',
          value: Math.round(avgDeep), unit: '%',
          score, weight: 0.12, source: 'wearable',
          recency_days: daysSince(data.sleepData[0].start_time, data.targetDate),
          status: getStatus(score), reference_range: '15-25%',
        });
      }
    }

    // REM Sleep %
    if (data.sleepData.length > 0) {
      const remPcts = data.sleepData
        .filter((s: any) => s.rem_sleep_time && s.total_sleep_time && s.total_sleep_time > 0)
        .map((s: any) => (s.rem_sleep_time / s.total_sleep_time) * 100);
      if (remPcts.length > 0) {
        const avgRem = avg(remPcts);
        let score: number;
        if (avgRem >= 20 && avgRem <= 25) score = 100;
        else if (avgRem < 20) score = normalizeMetric(avgRem, 20, 10);
        else score = normalizeMetric(avgRem, 25, 35);
        components.push({
          metric: 'rem_sleep_pct', display_name: 'REM Sleep',
          value: Math.round(avgRem), unit: '%',
          score, weight: 0.10, source: 'wearable',
          recency_days: daysSince(data.sleepData[0].start_time, data.targetDate),
          status: getStatus(score), reference_range: '20-25%',
        });
      }
    }

    // Sleep Score (Samsung)
    if (data.sleepData.length > 0) {
      const scores = data.sleepData.map((s: any) => s.sleep_score).filter(Boolean);
      if (scores.length > 0) {
        const avgScore = avg(scores);
        const score = normalizeMetric(avgScore, 90, 40); // higher is better
        components.push({
          metric: 'sleep_score', display_name: 'Samsung Sleep Score',
          value: Math.round(avgScore), unit: 'pts',
          score, weight: 0.08, source: 'wearable',
          recency_days: daysSince(data.sleepData[0].start_time, data.targetDate),
          status: getStatus(score), reference_range: '>80 (good), >90 (excellent)',
        });
      }
    }

    // Sleep Consistency (bedtime variance)
    if (data.sleepData.length >= 7) {
      const bedtimes = data.sleepData
        .map((s: any) => {
          if (!s.start_time) return null;
          const d = new Date(s.start_time);
          return d.getHours() * 60 + d.getMinutes(); // minutes from midnight
        })
        .filter((v: any) => v !== null) as number[];
      if (bedtimes.length >= 7) {
        const mean = avg(bedtimes);
        const variance = Math.sqrt(avg(bedtimes.map(b => Math.pow(b - mean, 2))));
        // <15 min variance = 100, >120 min = 0
        const score = normalizeMetric(variance, 15, 120); // lower is better
        components.push({
          metric: 'sleep_consistency', display_name: 'Sleep Consistency',
          value: Math.round(variance), unit: 'min variance',
          score, weight: 0.08, source: 'wearable',
          recency_days: daysSince(data.sleepData[0].start_time, data.targetDate),
          status: getStatus(score), reference_range: '<30 min variance',
        });
      }
    }

    // Respiratory Rate (sleep)
    if (data.respiratoryData.length > 0) {
      const rates = data.respiratoryData.map((r: any) => r.rate_avg).filter(Boolean);
      if (rates.length > 0) {
        const avgRate = avg(rates);
        let score: number;
        if (avgRate >= 12 && avgRate <= 20) score = 100;
        else if (avgRate < 12) score = normalizeMetric(avgRate, 12, 8);
        else score = normalizeMetric(avgRate, 20, 25);
        components.push({
          metric: 'respiratory_rate', display_name: 'Respiratory Rate',
          value: Math.round(avgRate * 10) / 10, unit: 'br/min',
          score, weight: 0.08, source: 'wearable',
          recency_days: daysSince(data.respiratoryData[0].recorded_at, data.targetDate),
          status: getStatus(score), reference_range: '12-20 br/min',
        });
      }
    }

    // Skin Temperature deviation
    if (data.skinTempData.length > 0) {
      const deviations = data.skinTempData.map((r: any) => Math.abs(r.deviation || 0)).filter(Boolean);
      if (deviations.length > 0) {
        const avgDev = avg(deviations);
        const score = normalizeMetric(avgDev, 0.3, 1.5); // lower is better
        components.push({
          metric: 'skin_temp_deviation', display_name: 'Skin Temp Deviation',
          value: Math.round(avgDev * 100) / 100, unit: '\u00b0C',
          score, weight: 0.05, source: 'wearable',
          recency_days: daysSince(data.skinTempData[0].recorded_at, data.targetDate),
          status: getStatus(score), reference_range: '<0.3\u00b0C deviation',
        });
      }
    }

    // --- BLOOD REPORT SOURCES ---

    // Vitamin D
    const vitD = this.findBiomarker(data.biomarkers, ['Vitamin D', 'VITAMIN D', '25-OH VITAMIN D', '25 HYDROXY VITAMIN D', 'VITAMIN D3']);
    if (vitD) {
      const score = normalizeMetric(vitD.value, 50, 10); // higher is better
      components.push({
        metric: 'vitamin_d', display_name: 'Vitamin D', value: vitD.value,
        unit: 'ng/mL', score, weight: 0.07, source: 'blood_report',
        recency_days: daysSince(vitD.date, data.targetDate),
        status: getStatus(score), reference_range: '>40 ng/mL',
      });
    } else {
      missingData.push('Vitamin D levels — upload blood report');
    }

    // Vitamin B12
    const b12 = this.findBiomarker(data.biomarkers, ['Vitamin B12', 'VITAMIN B12', 'B12', 'CYANOCOBALAMIN']);
    if (b12) {
      const score = normalizeMetric(b12.value, 500, 150); // higher is better
      components.push({
        metric: 'vitamin_b12', display_name: 'Vitamin B12', value: b12.value,
        unit: 'pg/mL', score, weight: 0.05, source: 'blood_report',
        recency_days: daysSince(b12.date, data.targetDate),
        status: getStatus(score), reference_range: '>400 pg/mL',
      });
    }

    // Iron/Ferritin
    const ferritin = this.findBiomarker(data.biomarkers, ['Ferritin', 'FERRITIN', 'Iron', 'SERUM IRON']);
    if (ferritin) {
      const score = normalizeMetric(ferritin.value, 50, 10); // higher is better
      components.push({
        metric: 'ferritin', display_name: 'Ferritin/Iron', value: ferritin.value,
        unit: 'ng/mL', score, weight: 0.05, source: 'blood_report',
        recency_days: daysSince(ferritin.date, data.targetDate),
        status: getStatus(score), reference_range: '>30 ng/mL',
      });
    }

    const { pillarScore, confidence } = this.computePillarScoreAndConfidence(components, missingData, data);

    return {
      score: pillarScore, confidence,
      details: { components, missing_data: missingData, improvement_tips: this.getRecoverySleepTips(components, missingData) },
    };
  }

  // ==========================================================
  // PILLAR 3: PHYSICAL FITNESS (20%)
  // ==========================================================

  private computePhysicalFitnessScore(data: RawHealthData): PillarResult {
    const components: MetricComponent[] = [];
    const missingData: string[] = [];
    const gender = data.healthProfile?.gender || 'male';

    // Daily Steps (avg)
    if (data.dailyActivity.length > 0) {
      const steps = data.dailyActivity.map((a: any) => a.step_count).filter(Boolean);
      if (steps.length > 0) {
        const avgSteps = avg(steps);
        const score = normalizeMetric(avgSteps, 10000, 1000, { min: 8000, max: 12000 });
        components.push({
          metric: 'daily_steps', display_name: 'Daily Steps', value: Math.round(avgSteps),
          unit: 'steps', score, weight: 0.15, source: 'wearable',
          recency_days: daysSince(data.dailyActivity[0].day_date, data.targetDate),
          status: getStatus(score), reference_range: '8,000-12,000 steps',
        });
      }
    } else {
      missingData.push('Daily step data — import Samsung Health');
    }

    // Active Minutes (avg)
    if (data.dailyActivity.length > 0) {
      const activeMin = data.dailyActivity.map((a: any) => a.active_time).filter(Boolean);
      if (activeMin.length > 0) {
        const avgActive = avg(activeMin);
        const score = normalizeMetric(avgActive, 60, 5); // higher is better
        components.push({
          metric: 'active_minutes', display_name: 'Active Minutes', value: Math.round(avgActive),
          unit: 'min/day', score, weight: 0.12, source: 'wearable',
          recency_days: daysSince(data.dailyActivity[0].day_date, data.targetDate),
          status: getStatus(score), reference_range: '>30 min/day',
        });
      }
    }

    // Exercise Frequency (days/week)
    if (data.exerciseData.length > 0) {
      const exerciseDays = new Set(data.exerciseData.map((e: any) =>
        (e.start_time || '').split('T')[0]
      )).size;
      const daysPerWeek = (exerciseDays / 4.3);
      const score = normalizeMetric(daysPerWeek, 5, 0);
      components.push({
        metric: 'exercise_frequency', display_name: 'Exercise Frequency',
        value: Math.round(daysPerWeek * 10) / 10, unit: 'days/wk',
        score, weight: 0.15, source: 'wearable',
        recency_days: daysSince(data.exerciseData[0].start_time, data.targetDate),
        status: getStatus(score), reference_range: '4-5 days/week',
      });
    } else {
      missingData.push('Exercise data');
    }

    // Exercise Duration (avg per session)
    if (data.exerciseData.length > 0) {
      const durations = data.exerciseData.map((e: any) => e.duration_minutes).filter(Boolean);
      if (durations.length > 0) {
        const avgDur = avg(durations);
        const score = normalizeMetric(avgDur, 45, 10); // higher is better
        components.push({
          metric: 'exercise_duration', display_name: 'Avg Exercise Duration',
          value: Math.round(avgDur), unit: 'min',
          score, weight: 0.08, source: 'wearable',
          recency_days: daysSince(data.exerciseData[0].start_time, data.targetDate),
          status: getStatus(score), reference_range: '>30 min/session',
        });
      }
    }

    // Exercise Variety (unique types)
    if (data.exerciseData.length > 0) {
      const types = new Set(data.exerciseData.map((e: any) =>
        e.exercise_type_name || e.exercise_type
      ).filter(Boolean));
      const variety = types.size;
      const score = normalizeMetric(variety, 3, 1, { min: 3, max: 10 }); // 3+ types = 100
      components.push({
        metric: 'exercise_variety', display_name: 'Exercise Variety',
        value: variety, unit: 'types',
        score, weight: 0.05, source: 'wearable',
        recency_days: daysSince(data.exerciseData[0].start_time, data.targetDate),
        status: getStatus(score), reference_range: '2-3+ types',
      });
    }

    // Calories Burned (active) per day
    if (data.dailyActivity.length > 0) {
      const activeCals = data.dailyActivity.map((a: any) => a.active_calorie || a.exercise_calorie).filter(Boolean);
      if (activeCals.length > 0) {
        const avgCals = avg(activeCals);
        const score = normalizeMetric(avgCals, 500, 50); // higher is better
        components.push({
          metric: 'active_calories', display_name: 'Active Calories', value: Math.round(avgCals),
          unit: 'kcal/day', score, weight: 0.08, source: 'wearable',
          recency_days: daysSince(data.dailyActivity[0].day_date, data.targetDate),
          status: getStatus(score), reference_range: '>300 kcal/day',
        });
      }
    }

    // Floors Climbed
    if (data.dailyActivity.length > 0) {
      const floors = data.dailyActivity.map((a: any) => a.floors_climbed).filter(Boolean);
      if (floors.length > 0) {
        const avgFloors = avg(floors);
        const score = normalizeMetric(avgFloors, 10, 0); // higher is better
        components.push({
          metric: 'floors_climbed', display_name: 'Floors Climbed', value: Math.round(avgFloors),
          unit: 'floors/day', score, weight: 0.05, source: 'wearable',
          recency_days: daysSince(data.dailyActivity[0].day_date, data.targetDate),
          status: getStatus(score), reference_range: '>5 floors/day',
        });
      }
    }

    // Body Fat %
    if (data.bodyMetrics.length > 0) {
      const bodyFat = data.bodyMetrics.find((m: any) => m.body_fat_percent);
      if (bodyFat) {
        const idealFat = gender === 'female' ? 23 : 18;
        const worstFat = gender === 'female' ? 40 : 35;
        const score = normalizeMetric(bodyFat.body_fat_percent, idealFat, worstFat,
          { min: gender === 'female' ? 20 : 15, max: gender === 'female' ? 30 : 25 });
        components.push({
          metric: 'body_fat_pct', display_name: 'Body Fat', value: bodyFat.body_fat_percent,
          unit: '%', score, weight: 0.08, source: 'wearable',
          recency_days: daysSince(bodyFat.recorded_at, data.targetDate),
          status: getStatus(score),
          reference_range: gender === 'female' ? '20-30%' : '15-25%',
        });
      }
    }

    // Muscle Mass
    if (data.bodyMetrics.length > 0) {
      const muscleMass = data.bodyMetrics.find((m: any) => m.skeletal_muscle_mass || m.muscle_mass);
      if (muscleMass) {
        const mm = muscleMass.skeletal_muscle_mass || muscleMass.muscle_mass;
        // Gender-aware: men typically 30-40kg, women 20-30kg
        const ideal = gender === 'female' ? 25 : 35;
        const worst = gender === 'female' ? 15 : 20;
        const score = normalizeMetric(mm, ideal, worst);
        components.push({
          metric: 'muscle_mass', display_name: 'Muscle Mass', value: Math.round(mm * 10) / 10,
          unit: 'kg', score, weight: 0.05, source: 'wearable',
          recency_days: daysSince(muscleMass.recorded_at, data.targetDate),
          status: getStatus(score),
          reference_range: gender === 'female' ? '20-30 kg' : '30-40 kg',
        });
      }
    }

    // Hemoglobin
    const hb = this.findBiomarker(data.biomarkers, ['Hemoglobin', 'HEMOGLOBIN', 'Hb', 'HGB', 'HAEMOGLOBIN']);
    if (hb) {
      const ideal = gender === 'female' ? 13 : 15;
      const worst = 8;
      const score = normalizeMetric(hb.value, ideal, worst);
      components.push({
        metric: 'hemoglobin', display_name: 'Hemoglobin', value: hb.value,
        unit: 'g/dL', score, weight: 0.06, source: 'blood_report',
        recency_days: daysSince(hb.date, data.targetDate),
        status: getStatus(score),
        reference_range: gender === 'female' ? '12-14 g/dL' : '14-16 g/dL',
      });
    }

    // BMI
    const bmi = data.healthProfile?.bmi ||
      (data.bodyMetrics.length > 0 ? data.bodyMetrics.find((m: any) => m.bmi)?.bmi : null);
    if (bmi) {
      let score: number;
      if (bmi >= 18.5 && bmi <= 24.9) {
        score = bmi >= 21 && bmi <= 23 ? 100 : 85;
      } else if (bmi < 18.5) {
        score = normalizeMetric(bmi, 18.5, 16);
      } else {
        score = normalizeMetric(bmi, 24.9, 35);
      }
      components.push({
        metric: 'bmi', display_name: 'BMI', value: Math.round(bmi * 10) / 10,
        unit: 'kg/m\u00b2', score, weight: 0.05, source: 'profile',
        recency_days: 0, status: getStatus(score), reference_range: '18.5-24.9',
      });
    }

    const { pillarScore, confidence } = this.computePillarScoreAndConfidence(components, missingData, data);

    return {
      score: pillarScore, confidence,
      details: { components, missing_data: missingData, improvement_tips: this.getPhysicalFitnessTips(components, missingData) },
    };
  }

  // ==========================================================
  // PILLAR 4: STRESS & MENTAL WELLNESS (15%)
  // ==========================================================

  private computeStressMentalScore(data: RawHealthData): PillarResult {
    const components: MetricComponent[] = [];
    const missingData: string[] = [];

    // Stress Score (avg) — lower is better
    if (data.stressData.length > 0) {
      const scores = data.stressData.map((r: any) => r.score).filter(Boolean);
      if (scores.length > 0) {
        const avgStress = avg(scores);
        const score = normalizeMetric(avgStress, 20, 80); // lower stress is better
        components.push({
          metric: 'stress_score', display_name: 'Stress Level', value: Math.round(avgStress),
          unit: 'pts', score, weight: 0.18, source: 'wearable',
          recency_days: daysSince(data.stressData[0].recorded_at, data.targetDate),
          status: getStatus(score), reference_range: '<30 (relaxed)',
        });
      }
    } else {
      missingData.push('Stress data — wear your Samsung watch');
    }

    // Stress Alerts count (per week) — lower is better
    if (data.healthAlerts.length > 0) {
      const stressAlerts = data.healthAlerts.filter((a: any) =>
        a.alert_type?.toLowerCase()?.includes('stress')
      );
      const alertsPerWeek = (stressAlerts.length / 4.3);
      const score = normalizeMetric(alertsPerWeek, 0, 5); // lower is better
      components.push({
        metric: 'stress_alerts', display_name: 'Stress Alerts',
        value: Math.round(alertsPerWeek * 10) / 10, unit: '/week',
        score, weight: 0.08, source: 'wearable',
        recency_days: stressAlerts.length > 0 ? daysSince(stressAlerts[0].recorded_at, data.targetDate) : 30,
        status: getStatus(score), reference_range: '0/week',
      });
    }

    // HRV Trend (improving/stable = good, declining = bad)
    if (data.hrvData.length >= 6) {
      const hrvValues = data.hrvData.map((h: any) => h.rmssd || h.hrv_value).filter(Boolean);
      const trend = computeTrend(hrvValues);
      const trendScore = trend === 'improving' ? 100 : trend === 'stable' ? 75 : trend === 'declining' ? 30 : 50;
      components.push({
        metric: 'hrv_trend', display_name: 'HRV Trend', value: trend,
        unit: '', score: trendScore, weight: 0.12, source: 'wearable',
        recency_days: daysSince(data.hrvData[0].recorded_at, data.targetDate),
        status: getStatus(trendScore), reference_range: 'Stable or improving',
      });
    }

    // Sleep Quality impact
    if (data.sleepData.length > 0) {
      const sleepScores = data.sleepData.map((s: any) => s.sleep_score).filter(Boolean);
      if (sleepScores.length > 0) {
        const avgSleepScore = avg(sleepScores);
        const score = normalizeMetric(avgSleepScore, 85, 50); // higher is better
        components.push({
          metric: 'sleep_quality_impact', display_name: 'Sleep Quality', value: Math.round(avgSleepScore),
          unit: 'pts', score, weight: 0.10, source: 'wearable',
          recency_days: daysSince(data.sleepData[0].start_time, data.targetDate),
          status: getStatus(score), reference_range: '>85 (good)',
        });
      }
    }

    // Energy/Vitality Score
    if (data.vitalityScores.length > 0) {
      const vScores = data.vitalityScores.map((v: any) => v.vitality_score).filter(Boolean);
      if (vScores.length > 0) {
        const avgVitality = avg(vScores);
        const score = normalizeMetric(avgVitality, 80, 30); // higher is better
        components.push({
          metric: 'vitality_score', display_name: 'Vitality/Energy', value: Math.round(avgVitality),
          unit: 'pts', score, weight: 0.10, source: 'wearable',
          recency_days: daysSince(data.vitalityScores[0].day_date, data.targetDate),
          status: getStatus(score), reference_range: '>70 (good)',
        });
      }
    }

    // Mood from diary summaries
    if (data.dailySummaries.length > 0) {
      const stressLevels = data.dailySummaries
        .map((s: any) => s.stress_level)
        .filter(Boolean);
      if (stressLevels.length > 0) {
        const stressMap: Record<string, number> = { low: 100, moderate: 60, high: 20 };
        const avgMood = avg(stressLevels.map((s: string) => stressMap[s] || 50));
        components.push({
          metric: 'diary_mood', display_name: 'Diary Mood/Stress', value: Math.round(avgMood),
          unit: 'pts', score: Math.round(avgMood), weight: 0.08, source: 'diary',
          recency_days: daysSince(data.dailySummaries[0].date, data.targetDate),
          status: getStatus(Math.round(avgMood)), reference_range: 'Low stress',
        });
      }
    }

    // Thyroid (TSH) — impacts energy/mental health
    const tsh = this.findBiomarker(data.biomarkers, ['TSH', 'THYROID STIMULATING HORMONE', 'T.S.H.']);
    if (tsh) {
      let score: number;
      if (tsh.value >= 0.5 && tsh.value <= 4.5) {
        score = tsh.value >= 1 && tsh.value <= 3 ? 100 : 80;
      } else if (tsh.value < 0.5) {
        score = normalizeMetric(tsh.value, 0.5, 0.1);
      } else {
        score = normalizeMetric(tsh.value, 4.5, 10);
      }
      components.push({
        metric: 'tsh', display_name: 'TSH (Thyroid)', value: tsh.value,
        unit: 'mIU/L', score, weight: 0.08, source: 'blood_report',
        recency_days: daysSince(tsh.date, data.targetDate),
        status: getStatus(score), reference_range: '0.5-4.5 mIU/L (optimal 1-3)',
      });
    }

    // Vitamin D (also impacts mood)
    const vitD = this.findBiomarker(data.biomarkers, ['Vitamin D', 'VITAMIN D', '25-OH VITAMIN D', '25 HYDROXY VITAMIN D']);
    if (vitD) {
      const score = normalizeMetric(vitD.value, 50, 10);
      components.push({
        metric: 'vitamin_d_mood', display_name: 'Vitamin D', value: vitD.value,
        unit: 'ng/mL', score, weight: 0.06, source: 'blood_report',
        recency_days: daysSince(vitD.date, data.targetDate),
        status: getStatus(score), reference_range: '>40 ng/mL',
      });
    }

    // B12 (impacts mood and energy)
    const b12 = this.findBiomarker(data.biomarkers, ['Vitamin B12', 'VITAMIN B12', 'B12']);
    if (b12) {
      const score = normalizeMetric(b12.value, 500, 150);
      components.push({
        metric: 'b12_mood', display_name: 'Vitamin B12', value: b12.value,
        unit: 'pg/mL', score, weight: 0.05, source: 'blood_report',
        recency_days: daysSince(b12.date, data.targetDate),
        status: getStatus(score), reference_range: '>400 pg/mL',
      });
    }

    // Medication Adherence
    if (data.adherence.length > 0) {
      const avgAdherence = avg(data.adherence.map((a: any) => a.adherence_pct || 0));
      const score = normalizeMetric(avgAdherence, 100, 50);
      components.push({
        metric: 'med_adherence', display_name: 'Medication Adherence',
        value: Math.round(avgAdherence), unit: '%',
        score, weight: 0.05, source: 'medication',
        recency_days: daysSince(data.adherence[0].date, data.targetDate),
        status: getStatus(score), reference_range: '>90%',
      });
    }

    const { pillarScore, confidence } = this.computePillarScoreAndConfidence(components, missingData, data);

    return {
      score: pillarScore, confidence,
      details: { components, missing_data: missingData, improvement_tips: this.getStressMentalTips(components, missingData) },
    };
  }

  // ==========================================================
  // PILLAR 5: BODY & METABOLIC HEALTH (15%)
  // ==========================================================

  private computeBodyMetabolicScore(data: RawHealthData): PillarResult {
    const components: MetricComponent[] = [];
    const missingData: string[] = [];
    const gender = data.healthProfile?.gender || 'male';

    // HbA1c
    const hba1c = this.findBiomarker(data.biomarkers, ['HbA1c', 'HBA1C', 'GLYCOSYLATED HEMOGLOBIN', 'GLYCATED HAEMOGLOBIN', 'HB A1C']);
    if (hba1c) {
      const score = normalizeMetric(hba1c.value, 5.4, 9); // lower is better
      components.push({
        metric: 'hba1c', display_name: 'HbA1c', value: hba1c.value,
        unit: '%', score, weight: 0.12, source: 'blood_report',
        recency_days: daysSince(hba1c.date, data.targetDate),
        status: getStatus(score), reference_range: '<5.7% (normal)',
      });
    } else {
      missingData.push('HbA1c — upload blood sugar report');
    }

    // Fasting Glucose
    const glucose = this.findBiomarker(data.biomarkers, ['Fasting Glucose', 'FASTING GLUCOSE', 'FBS', 'FASTING BLOOD SUGAR', 'GLUCOSE FASTING', 'BLOOD SUGAR FASTING']);
    if (glucose) {
      let score: number;
      if (glucose.value >= 80 && glucose.value <= 95) score = 100;
      else if (glucose.value < 80) score = normalizeMetric(glucose.value, 80, 60);
      else score = normalizeMetric(glucose.value, 95, 200);
      components.push({
        metric: 'fasting_glucose', display_name: 'Fasting Glucose', value: glucose.value,
        unit: 'mg/dL', score, weight: 0.10, source: 'blood_report',
        recency_days: daysSince(glucose.date, data.targetDate),
        status: getStatus(score), reference_range: '80-100 mg/dL',
      });
    } else {
      missingData.push('Fasting glucose — upload blood sugar report');
    }

    // BMI
    const bmi = data.healthProfile?.bmi ||
      (data.bodyMetrics.length > 0 ? data.bodyMetrics.find((m: any) => m.bmi)?.bmi : null) ||
      (data.healthProfile?.weight_kg && data.healthProfile?.height_cm
        ? (data.healthProfile.weight_kg / Math.pow(data.healthProfile.height_cm / 100, 2))
        : null);
    if (bmi) {
      let score: number;
      if (bmi >= 18.5 && bmi <= 24.9) score = bmi >= 21 && bmi <= 23 ? 100 : 85;
      else if (bmi < 18.5) score = normalizeMetric(bmi, 18.5, 16);
      else score = normalizeMetric(bmi, 24.9, 35);
      components.push({
        metric: 'bmi_metabolic', display_name: 'BMI', value: Math.round(bmi * 10) / 10,
        unit: 'kg/m\u00b2', score, weight: 0.10, source: 'profile',
        recency_days: 0, status: getStatus(score), reference_range: '18.5-24.9',
      });
    }

    // Body Fat %
    if (data.bodyMetrics.length > 0) {
      const bf = data.bodyMetrics.find((m: any) => m.body_fat_percent);
      if (bf) {
        const idealFat = gender === 'female' ? 23 : 18;
        const worstFat = gender === 'female' ? 40 : 35;
        const score = normalizeMetric(bf.body_fat_percent, idealFat, worstFat,
          { min: gender === 'female' ? 20 : 15, max: gender === 'female' ? 30 : 25 });
        components.push({
          metric: 'body_fat_metabolic', display_name: 'Body Fat', value: bf.body_fat_percent,
          unit: '%', score, weight: 0.08, source: 'wearable',
          recency_days: daysSince(bf.recorded_at, data.targetDate),
          status: getStatus(score),
          reference_range: gender === 'female' ? '20-30%' : '15-25%',
        });
      }
    }

    // AGE Index
    if (data.ageIndex.length > 0) {
      const latestAGE = data.ageIndex[0];
      if (latestAGE.score) {
        // AGE: lower is better (less glycation)
        const score = normalizeMetric(latestAGE.score, 1, 10); // lower is better
        components.push({
          metric: 'age_index', display_name: 'AGE Index', value: latestAGE.score,
          unit: '', score, weight: 0.08, source: 'wearable',
          recency_days: daysSince(latestAGE.recorded_at, data.targetDate),
          status: getStatus(score), reference_range: 'Lowest quartile',
        });
      }
    }

    // Antioxidant Level
    if (data.antioxidantData.length > 0) {
      const latest = data.antioxidantData[0];
      if (latest.antioxidant_level) {
        const score = normalizeMetric(latest.antioxidant_level, 80, 20); // higher is better
        components.push({
          metric: 'antioxidant', display_name: 'Antioxidant Level', value: latest.antioxidant_level,
          unit: '', score, weight: 0.05, source: 'wearable',
          recency_days: daysSince(latest.recorded_at, data.targetDate),
          status: getStatus(score), reference_range: 'Above average',
        });
      }
    }

    // Liver: ALT
    const alt = this.findBiomarker(data.biomarkers, ['ALT', 'SGPT', 'ALANINE TRANSAMINASE', 'ALANINE AMINOTRANSFERASE']);
    if (alt) {
      const score = normalizeMetric(alt.value, 25, 100); // lower is better
      components.push({
        metric: 'alt_liver', display_name: 'ALT (Liver)', value: alt.value,
        unit: 'U/L', score, weight: 0.06, source: 'blood_report',
        recency_days: daysSince(alt.date, data.targetDate),
        status: getStatus(score), reference_range: '<40 U/L',
      });
    }

    // Liver: GGT
    const ggt = this.findBiomarker(data.biomarkers, ['GGT', 'GAMMA GT', 'GAMMA GLUTAMYL TRANSFERASE', 'GAMMA GLUTAMYL TRANSPEPTIDASE']);
    if (ggt) {
      const score = normalizeMetric(ggt.value, 20, 100); // lower is better
      components.push({
        metric: 'ggt_liver', display_name: 'GGT (Liver)', value: ggt.value,
        unit: 'U/L', score, weight: 0.04, source: 'blood_report',
        recency_days: daysSince(ggt.date, data.targetDate),
        status: getStatus(score), reference_range: '<30 U/L',
      });
    }

    // Kidney: eGFR
    const egfr = this.findBiomarker(data.biomarkers, ['eGFR', 'EGFR', 'ESTIMATED GFR', 'GLOMERULAR FILTRATION RATE']);
    if (egfr) {
      const score = normalizeMetric(egfr.value, 100, 30); // higher is better
      components.push({
        metric: 'egfr_kidney', display_name: 'eGFR (Kidney)', value: egfr.value,
        unit: 'mL/min', score, weight: 0.08, source: 'blood_report',
        recency_days: daysSince(egfr.date, data.targetDate),
        status: getStatus(score), reference_range: '>90 mL/min',
      });
    }

    // Kidney: Creatinine
    const creatinine = this.findBiomarker(data.biomarkers, ['Creatinine', 'CREATININE', 'SERUM CREATININE']);
    if (creatinine) {
      let score: number;
      if (creatinine.value >= 0.7 && creatinine.value <= 1.2) score = creatinine.value >= 0.9 && creatinine.value <= 1.0 ? 100 : 85;
      else if (creatinine.value < 0.7) score = normalizeMetric(creatinine.value, 0.7, 0.4);
      else score = normalizeMetric(creatinine.value, 1.2, 2.5);
      components.push({
        metric: 'creatinine', display_name: 'Creatinine', value: creatinine.value,
        unit: 'mg/dL', score, weight: 0.05, source: 'blood_report',
        recency_days: daysSince(creatinine.date, data.targetDate),
        status: getStatus(score), reference_range: '0.7-1.2 mg/dL',
      });
    }

    // Uric Acid
    const uricAcid = this.findBiomarker(data.biomarkers, ['Uric Acid', 'URIC ACID', 'SERUM URIC ACID']);
    if (uricAcid) {
      const idealUA = gender === 'female' ? 5 : 6;
      const score = normalizeMetric(uricAcid.value, idealUA, 9); // lower is better
      components.push({
        metric: 'uric_acid', display_name: 'Uric Acid', value: uricAcid.value,
        unit: 'mg/dL', score, weight: 0.05, source: 'blood_report',
        recency_days: daysSince(uricAcid.date, data.targetDate),
        status: getStatus(score), reference_range: gender === 'female' ? '<5 mg/dL' : '<6 mg/dL',
      });
    }

    // Water Intake from diary
    if (data.dailySummaries.length > 0) {
      // Approximate from diary data
      const waterEntries = data.dailySummaries
        .map((s: any) => {
          const bev = s.beverages;
          if (bev && bev.water) return bev.water.total_ml || bev.water.glasses * 250;
          return null;
        })
        .filter(Boolean);
      if (waterEntries.length > 0) {
        const avgWater = avg(waterEntries) / 1000; // convert to liters
        const score = normalizeMetric(avgWater, 2.5, 0.5); // higher is better
        components.push({
          metric: 'water_intake', display_name: 'Water Intake', value: Math.round(avgWater * 10) / 10,
          unit: 'L/day', score, weight: 0.05, source: 'diary',
          recency_days: daysSince(data.dailySummaries[0].date, data.targetDate),
          status: getStatus(score), reference_range: '>2L/day',
        });
      }
    }

    // Triglycerides (also metabolic)
    const tg = this.findBiomarker(data.biomarkers, ['Triglycerides', 'TG', 'TRIGLYCERIDE']);
    if (tg) {
      const score = normalizeMetric(tg.value, 100, 500);
      components.push({
        metric: 'tg_metabolic', display_name: 'Triglycerides', value: tg.value,
        unit: 'mg/dL', score, weight: 0.04, source: 'blood_report',
        recency_days: daysSince(tg.date, data.targetDate),
        status: getStatus(score), reference_range: '<150 mg/dL',
      });
    }

    // ---- CGM Metrics (continuous glucose monitoring) ----
    if (data.cgmDailySummaries && data.cgmDailySummaries.length > 0) {
      const cgmSorted = [...data.cgmDailySummaries].sort((a, b) => b.summary_date.localeCompare(a.summary_date));
      const latest = cgmSorted[0];
      const cgmRecency = daysSince(latest.summary_date, data.targetDate);

      // Time in Range (TIR) — target ≥70%
      if (latest.time_in_range != null) {
        const avgTIR = avg(cgmSorted.map((s: any) => s.time_in_range).filter(Boolean));
        const tirScore = Math.min(100, Math.max(0, avgTIR * (100 / 70))); // 70% TIR → 100 score
        components.push({
          metric: 'cgm_tir', display_name: 'Time in Range (CGM)', value: Math.round(avgTIR),
          unit: '%', score: Math.round(tirScore), weight: 0.10, source: 'cgm',
          recency_days: cgmRecency,
          status: getStatus(Math.round(tirScore)), reference_range: '≥70%',
        });
      }

      // Glucose Variability (CV) — target ≤33%
      if (latest.cv != null) {
        const avgCV = avg(cgmSorted.map((s: any) => s.cv).filter(Boolean));
        const cvScore = avgCV <= 33 ? 100 : normalizeMetric(avgCV, 33, 60); // lower is better
        components.push({
          metric: 'cgm_cv', display_name: 'Glucose Variability (CGM)', value: Math.round(avgCV * 10) / 10,
          unit: '% CV', score: Math.round(cvScore), weight: 0.06, source: 'cgm',
          recency_days: cgmRecency,
          status: getStatus(Math.round(cvScore)), reference_range: '≤33%',
        });
      }

      // CGM Fasting Glucose Trend
      const fastingValues = cgmSorted.map((s: any) => s.fasting_glucose).filter(Boolean);
      if (fastingValues.length >= 3) {
        const avgFasting = avg(fastingValues);
        let fScore: number;
        if (avgFasting >= 80 && avgFasting <= 95) fScore = 100;
        else if (avgFasting < 80) fScore = normalizeMetric(avgFasting, 80, 60);
        else fScore = normalizeMetric(avgFasting, 95, 200);
        components.push({
          metric: 'cgm_fasting', display_name: 'Fasting Glucose (CGM)', value: Math.round(avgFasting),
          unit: 'mg/dL', score: Math.round(fScore), weight: 0.08, source: 'cgm',
          recency_days: cgmRecency,
          status: getStatus(Math.round(fScore)), reference_range: '80-95 mg/dL',
        });
      }

      // GMI (Glucose Management Indicator) — target <6.5%
      const gmiValues = cgmSorted.map((s: any) => s.gmi).filter(Boolean);
      if (gmiValues.length >= 3) {
        const avgGMI = avg(gmiValues);
        const gmiScore = avgGMI < 5.7 ? 100 : normalizeMetric(avgGMI, 5.7, 9); // lower is better
        components.push({
          metric: 'cgm_gmi', display_name: 'GMI (est. HbA1c)', value: Math.round(avgGMI * 10) / 10,
          unit: '%', score: Math.round(gmiScore), weight: 0.06, source: 'cgm',
          recency_days: cgmRecency,
          status: getStatus(Math.round(gmiScore)), reference_range: '<5.7%',
        });
      }
    } else {
      missingData.push('CGM data — import from Libre/Dexcom CSV or log manually');
    }

    const { pillarScore, confidence } = this.computePillarScoreAndConfidence(components, missingData, data);

    return {
      score: pillarScore, confidence,
      details: { components, missing_data: missingData, improvement_tips: this.getBodyMetabolicTips(components, missingData) },
    };
  }

  // =======================================
  // CONFIDENCE CALCULATION
  // =======================================

  private computePillarScoreAndConfidence(
    components: MetricComponent[],
    missingData: string[],
    data: RawHealthData,
  ): { pillarScore: number; confidence: number } {
    // --- Pillar Score ---
    const totalWeight = components.reduce((sum, c) => sum + c.weight, 0);
    const weightedSum = components.reduce((sum, c) => sum + (c.score * c.weight), 0);
    const pillarScore = totalWeight > 0 ? Math.round(weightedSum / totalWeight) : 0;

    // --- Confidence ---
    const wearablePresent = data.hrvData.length > 0 || data.bpData.length > 0 ||
      data.sleepData.length > 0 || data.dailyActivity.length > 0 || data.stressData.length > 0;
    const bloodReportPresent = data.biomarkers.length > 0;
    const diaryPresent = data.diaryEntries.length > 0 || data.dailySummaries.length > 0;
    const medicationPresent = data.medications.length > 0;

    // Source diversity (out of 100)
    let sourceConfidence = 0;
    if (wearablePresent) sourceConfidence += 35;
    if (bloodReportPresent) sourceConfidence += 35;
    if (diaryPresent) sourceConfidence += 15;
    if (medicationPresent) sourceConfidence += 15;

    // Data completeness factor
    const totalPossibleComponents = components.length + missingData.length;
    const dataCompleteness = totalPossibleComponents > 0
      ? components.length / totalPossibleComponents
      : 0;

    // Recency factor
    const recencyValues = components.map(c => c.recency_days);
    const avgRecency = recencyValues.length > 0 ? avg(recencyValues) : 90;
    const recencyFactor = avgRecency <= 7 ? 1.0
      : avgRecency <= 30 ? 0.9
      : avgRecency <= 90 ? 0.7
      : 0.4;

    const confidence = Math.min(100, Math.max(0,
      Math.round(sourceConfidence * dataCompleteness * recencyFactor)
    ));

    return { pillarScore, confidence };
  }

  // =======================================
  // DATA SOURCES SUMMARY
  // =======================================

  private buildDataSourcesSummary(data: RawHealthData): DataSourcesSummary {
    const wearableRecords = data.dailyActivity.length + data.sleepData.length +
      data.stressData.length + data.hrvData.length + data.spo2Data.length +
      data.bpData.length + data.exerciseData.length + data.bodyMetrics.length +
      data.ecgData.length + data.ageIndex.length + data.vitalityScores.length +
      data.respiratoryData.length + data.skinTempData.length +
      data.antioxidantData.length + data.healthAlerts.length;

    const wearableRecency = (() => {
      const dates = [
        ...data.dailyActivity.map((d: any) => d.day_date),
        ...data.sleepData.map((d: any) => d.start_time),
        ...data.stressData.map((d: any) => d.recorded_at),
      ].filter(Boolean);
      if (dates.length === 0) return 999;
      return daysSince(dates[0], data.targetDate);
    })();

    const biomarkerRecency = (() => {
      if (data.biomarkers.length === 0) return 999;
      return daysSince(data.biomarkers[0].report_date, data.targetDate);
    })();

    return {
      wearable: { available: wearableRecords > 0, records: wearableRecords, recency_days: wearableRecency },
      blood_reports: { available: data.biomarkers.length > 0, reports: data.biomarkers.length, recency_days: biomarkerRecency },
      imaging: { available: false, reports: 0, recency_days: 999 }, // TODO: add imaging support
      body_metrics: { available: data.bodyMetrics.length > 0, records: data.bodyMetrics.length, recency_days: data.bodyMetrics.length > 0 ? daysSince(data.bodyMetrics[0].recorded_at, data.targetDate) : 999 },
      diary: { available: data.diaryEntries.length > 0, entries: data.diaryEntries.length, recency_days: data.diaryEntries.length > 0 ? daysSince(data.diaryEntries[0].date, data.targetDate) : 999 },
      medications: { available: data.medications.length > 0, active: data.medications.length },
      diagnosis: { available: data.diagnoses.length > 0, conditions: data.diagnoses.length },
    };
  }

  // =======================================
  // SCORE PERSISTENCE
  // =======================================

  private async saveScore(score: HealthScore): Promise<void> {
    try {
      const { error } = await this.supabase.client
        .from('health_scores')
        .upsert({
          profile_id: score.profile_id,
          score_date: score.score_date,
          computed_at: score.computed_at,
          overall_score: score.overall_score,
          overall_confidence: score.overall_confidence,
          cardiovascular_score: score.cardiovascular_score,
          cardiovascular_confidence: score.cardiovascular_confidence,
          recovery_sleep_score: score.recovery_sleep_score,
          recovery_sleep_confidence: score.recovery_sleep_confidence,
          physical_fitness_score: score.physical_fitness_score,
          physical_fitness_confidence: score.physical_fitness_confidence,
          stress_mental_score: score.stress_mental_score,
          stress_mental_confidence: score.stress_mental_confidence,
          body_metabolic_score: score.body_metabolic_score,
          body_metabolic_confidence: score.body_metabolic_confidence,
          data_sources: score.data_sources,
          pillar_details: score.pillar_details,
          ai_insights: score.ai_insights,
          computation_version: score.computation_version,
          computation_time_ms: score.computation_time_ms,
        }, {
          onConflict: 'profile_id,score_date',
          ignoreDuplicates: false,
        });

      if (error) {
        console.error('[HealthScore] Failed to save score:', error);
      }
    } catch (err) {
      console.error('[HealthScore] Save error:', err);
    }
  }

  // =======================================
  // BIOMARKER LOOKUP
  // =======================================

  /**
   * Search biomarkers for any matching name (case-insensitive).
   * Returns the MOST RECENT value for the first match found.
   * Uses biomarker_history table which has biomarker_name column.
   */
  private findBiomarker(
    biomarkers: any[],
    possibleNames: string[],
  ): { value: number; unit: string; date: string; status: string } | null {
    for (const name of possibleNames) {
      const match = biomarkers.find((b: any) =>
        b.biomarker_name?.toLowerCase()?.includes(name.toLowerCase()) ||
        b.biomarker_code?.toLowerCase()?.includes(name.toLowerCase())
      );
      if (match && match.value != null) {
        return {
          value: parseFloat(match.value),
          unit: match.unit || '',
          date: match.report_date || match.created_at || '',
          status: match.status || 'unknown',
        };
      }
    }
    return null;
  }

  // =======================================
  // IMPROVEMENT TIPS
  // =======================================

  private getCardiovascularTips(components: MetricComponent[], missing: string[]): string[] {
    const tips: string[] = [];
    if (missing.some(m => m.includes('LDL') || m.includes('lipid'))) {
      tips.push('Upload a lipid panel to increase cardiovascular confidence by ~25%');
    }
    if (missing.some(m => m.includes('HRV'))) {
      tips.push('Wear your Samsung watch more consistently for HRV tracking');
    }
    const low = components.filter(c => c.score < 60);
    for (const comp of low) {
      switch (comp.metric) {
        case 'resting_hr': tips.push('Regular aerobic exercise can lower resting heart rate over time'); break;
        case 'hrv_rmssd': tips.push('Improve HRV with breathing exercises, meditation, and consistent sleep'); break;
        case 'blood_pressure': tips.push('Reduce sodium intake and increase potassium-rich foods for better blood pressure'); break;
        case 'ldl_cholesterol': tips.push('Increase fiber, reduce saturated fats for LDL reduction'); break;
        case 'hdl_cholesterol': tips.push('Regular exercise and healthy fats (olive oil, nuts) boost HDL'); break;
        case 'triglycerides': tips.push('Reduce refined carbs and alcohol to lower triglycerides'); break;
        case 'hs_crp': tips.push('Anti-inflammatory diet (omega-3, turmeric) can reduce CRP'); break;
      }
    }
    return tips.slice(0, 5);
  }

  private getRecoverySleepTips(components: MetricComponent[], missing: string[]): string[] {
    const tips: string[] = [];
    if (missing.some(m => m.includes('Sleep'))) {
      tips.push('Wear your watch to bed to track sleep quality and stages');
    }
    if (missing.some(m => m.includes('Vitamin D'))) {
      tips.push('Upload blood report with Vitamin D levels — deficiency impacts sleep');
    }
    const low = components.filter(c => c.score < 60);
    for (const comp of low) {
      switch (comp.metric) {
        case 'sleep_duration': tips.push('Aim for 7-9 hours of sleep — set a consistent bedtime alarm'); break;
        case 'sleep_efficiency': tips.push('Reduce screen time 1 hour before bed to improve sleep efficiency'); break;
        case 'deep_sleep_pct': tips.push('Regular exercise and avoiding alcohol before bed increases deep sleep'); break;
        case 'rem_sleep_pct': tips.push('Maintain consistent sleep schedule to improve REM sleep'); break;
        case 'sleep_consistency': tips.push('Go to bed and wake up at the same time daily, even weekends'); break;
        case 'vitamin_d': tips.push('Supplement Vitamin D3 if levels are low — improves sleep quality'); break;
        case 'vitamin_b12': tips.push('B12 deficiency can cause fatigue — consider supplementation'); break;
      }
    }
    return tips.slice(0, 5);
  }

  private getPhysicalFitnessTips(components: MetricComponent[], missing: string[]): string[] {
    const tips: string[] = [];
    if (missing.some(m => m.includes('step'))) {
      tips.push('Import Samsung Health data to track daily step counts');
    }
    const low = components.filter(c => c.score < 60);
    for (const comp of low) {
      switch (comp.metric) {
        case 'daily_steps': tips.push('Aim for 8,000-10,000 steps daily — take walking meetings'); break;
        case 'active_minutes': tips.push('Get 30+ minutes of moderate activity daily'); break;
        case 'exercise_frequency': tips.push('Exercise 4-5 days per week — even 20-minute sessions count'); break;
        case 'exercise_variety': tips.push('Add variety — mix cardio, strength training, and flexibility work'); break;
        case 'body_fat_pct': tips.push('Combine strength training with balanced nutrition to reduce body fat'); break;
        case 'bmi': tips.push('Focus on body composition rather than just weight'); break;
        case 'hemoglobin': tips.push('Include iron-rich foods (spinach, lentils) to improve hemoglobin'); break;
      }
    }
    return tips.slice(0, 5);
  }

  private getStressMentalTips(components: MetricComponent[], missing: string[]): string[] {
    const tips: string[] = [];
    if (missing.some(m => m.includes('Stress'))) {
      tips.push('Wear your Samsung watch to track stress levels throughout the day');
    }
    const low = components.filter(c => c.score < 60);
    for (const comp of low) {
      switch (comp.metric) {
        case 'stress_score': tips.push('Try Samsung Health breathing exercises to lower stress'); break;
        case 'hrv_trend': tips.push('Declining HRV suggests overtraining or chronic stress — prioritize recovery'); break;
        case 'sleep_quality_impact': tips.push('Poor sleep amplifies stress — focus on sleep hygiene first'); break;
        case 'vitality_score': tips.push('Low vitality suggests exhaustion — take rest days and improve nutrition'); break;
        case 'tsh': tips.push('TSH out of range — consult endocrinologist for thyroid evaluation'); break;
        case 'med_adherence': tips.push('Use the HealthGuard checklist to improve medication adherence'); break;
      }
    }
    return tips.slice(0, 5);
  }

  private getBodyMetabolicTips(components: MetricComponent[], missing: string[]): string[] {
    const tips: string[] = [];
    if (missing.some(m => m.includes('HbA1c') || m.includes('glucose'))) {
      tips.push('Upload blood sugar report to assess metabolic health');
    }
    const low = components.filter(c => c.score < 60);
    for (const comp of low) {
      switch (comp.metric) {
        case 'hba1c': tips.push('Reduce refined carbs and sugar to improve HbA1c'); break;
        case 'fasting_glucose': tips.push('Intermittent fasting and regular exercise lower fasting glucose'); break;
        case 'bmi_metabolic': tips.push('Gradual weight loss of 0.5-1kg/week through sustainable diet changes'); break;
        case 'age_index': tips.push('Reduce sugar and processed foods to lower AGE index'); break;
        case 'alt_liver': tips.push('Elevated ALT suggests liver stress — reduce alcohol, processed foods'); break;
        case 'egfr_kidney': tips.push('Stay hydrated and monitor protein intake for kidney health'); break;
        case 'uric_acid': tips.push('Reduce red meat, organ meats, and alcohol to lower uric acid'); break;
        case 'water_intake': tips.push('Drink 2-3 liters of water daily — set hourly reminders'); break;
      }
    }
    return tips.slice(0, 5);
  }
}

// =====================================================================
// UTILITY FUNCTIONS (module-level)
// =====================================================================

/** Linear normalization between ideal and worst values */
function normalizeMetric(
  value: number,
  idealValue: number,
  worstValue: number,
  optimalRange?: { min: number; max: number },
): number {
  if (optimalRange && value >= optimalRange.min && value <= optimalRange.max) return 100;

  if (idealValue < worstValue) {
    // Lower is better (e.g., LDL)
    if (value <= idealValue) return 100;
    if (value >= worstValue) return 0;
    return Math.round(100 * (worstValue - value) / (worstValue - idealValue));
  } else {
    // Higher is better (e.g., HDL)
    if (value >= idealValue) return 100;
    if (value <= worstValue) return 0;
    return Math.round(100 * (value - worstValue) / (idealValue - worstValue));
  }
}

/** Classify a 0-100 score into status categories */
function getStatus(score: number): 'excellent' | 'good' | 'fair' | 'poor' | 'critical' {
  if (score >= 85) return 'excellent';
  if (score >= 70) return 'good';
  if (score >= 50) return 'fair';
  if (score >= 25) return 'poor';
  return 'critical';
}

/** Simple average of numbers */
function avg(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

/** Days since a date string */
function daysSince(dateStr: string, refDate: Date): number {
  if (!dateStr) return 999;
  const d = new Date(dateStr);
  return Math.max(0, Math.round((refDate.getTime() - d.getTime()) / (1000 * 60 * 60 * 24)));
}

/** Compute trend direction from a series of values (most recent first) */
function computeTrend(values: number[]): 'improving' | 'stable' | 'declining' | 'insufficient' {
  if (values.length < 3) return 'insufficient';
  // Compare first half (recent) vs second half (older)
  const mid = Math.floor(values.length / 2);
  const recentAvg = avg(values.slice(0, mid));
  const olderAvg = avg(values.slice(mid));
  if (olderAvg === 0) return 'stable';
  const changePercent = ((recentAvg - olderAvg) / olderAvg) * 100;
  if (Math.abs(changePercent) < 3) return 'stable';
  // For HRV: higher recent = improving; caller knows context
  return changePercent > 0 ? 'improving' : 'declining';
}
