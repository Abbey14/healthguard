import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { ProfileService, FullProfile } from './profile.service';
import {
  ScreeningHealthData,
  RecentBiomarkerResult,
  ActiveMedicationInfo,
  HealthScoreSummary,
  TreatmentTargetInfo,
  HealthEventInfo,
  PreviousScreeningTest,
} from '../models/screening.model';

/**
 * Data collection layer for the screening engine.
 * Gathers all health data needed for data-driven recommendations
 * via parallel Supabase queries.
 */
@Injectable({ providedIn: 'root' })
export class ScreeningDataService {
  constructor(
    private supabase: SupabaseService,
    private healthProfileService: HealthProfileService,
    private profileService: ProfileService,
  ) {}

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }

  /**
   * Main entry point: gathers ALL health data in parallel for the screening engine.
   */
  async gatherScreeningData(): Promise<ScreeningHealthData> {
    const [
      fullProfile,
      recentBiomarkers,
      activeMedications,
      latestHealthScores,
      activeTreatmentTargets,
      activeHealthEvents,
      previousScreeningTests,
    ] = await Promise.all([
      this.profileService.loadFullProfile(),
      this.loadRecentBiomarkers(),
      this.loadActiveMedications(),
      this.loadLatestHealthScores(),
      this.loadActiveTreatmentTargets(),
      this.loadActiveHealthEvents(),
      this.loadPreviousScreeningTests(),
    ]);

    return {
      fullProfile,
      recentBiomarkers,
      activeMedications,
      latestHealthScores,
      activeTreatmentTargets,
      activeHealthEvents,
      previousScreeningTests,
    };
  }

  // ============================
  // Individual Data Loaders
  // ============================

  /**
   * Load the most recent result per biomarker from biomarker_history.
   * Uses DISTINCT ON to get only the latest per biomarker_name.
   */
  private async loadRecentBiomarkers(): Promise<RecentBiomarkerResult[]> {
    try {
      const userId = await this.getUserId();
      if (!userId) return [];

      // Get all biomarker history for this user, ordered by recency
      // We'll de-duplicate client-side to get the latest per biomarker
      const { data, error } = await this.supabase
        .from('biomarker_history')
        .select('biomarker_name, biomarker_code, category, value, unit, ref_min, ref_max, status, report_date, report_name')
        .eq('user_id', userId)
        .order('report_date', { ascending: false })
        .limit(500);

      if (error) {
        console.warn('[ScreeningDataService] loadRecentBiomarkers error:', error.message);
        return [];
      }

      if (!data || data.length === 0) return [];

      // De-duplicate: keep only the latest result per biomarker_name
      const seen = new Set<string>();
      const results: RecentBiomarkerResult[] = [];
      const now = new Date();

      for (const row of data) {
        const key = row.biomarker_name.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);

        const reportDate = new Date(row.report_date);
        const ageDays = Math.floor((now.getTime() - reportDate.getTime()) / (1000 * 60 * 60 * 24));

        results.push({
          biomarkerName: row.biomarker_name,
          biomarkerCode: row.biomarker_code,
          category: row.category,
          value: row.value,
          unit: row.unit,
          refMin: row.ref_min,
          refMax: row.ref_max,
          status: row.status,
          reportDate: row.report_date,
          reportName: row.report_name,
          ageDays,
        });
      }

      return results;
    } catch {
      console.warn('[ScreeningDataService] loadRecentBiomarkers failed silently');
      return [];
    }
  }

  /**
   * Load active medications from medications_tracker.
   */
  private async loadActiveMedications(): Promise<ActiveMedicationInfo[]> {
    try {
      const userId = await this.getUserId();
      if (!userId) return [];

      const { data, error } = await this.supabase
        .from('medications_tracker')
        .select('medication_name, generic_name, category, dosage, frequency, status, start_date, reason_purpose, related_condition')
        .eq('user_id', userId)
        .eq('status', 'current');

      if (error) {
        console.warn('[ScreeningDataService] loadActiveMedications error:', error.message);
        return [];
      }

      return (data ?? []).map(row => ({
        medicationName: row.medication_name,
        genericName: row.generic_name,
        category: row.category,
        dosage: row.dosage,
        frequency: row.frequency,
        status: row.status,
        startDate: row.start_date,
        reasonPurpose: row.reason_purpose,
        relatedCondition: row.related_condition,
      }));
    } catch {
      console.warn('[ScreeningDataService] loadActiveMedications failed silently');
      return [];
    }
  }

  /**
   * Load latest health scores (5-pillar system).
   */
  private async loadLatestHealthScores(): Promise<HealthScoreSummary | null> {
    try {
      const profileId = this.getProfileId();
      if (!profileId) return null;

      const { data, error } = await this.supabase
        .from('health_scores')
        .select('overall_score, overall_confidence, cardiovascular_score, cardiovascular_confidence, recovery_sleep_score, recovery_sleep_confidence, physical_fitness_score, physical_fitness_confidence, stress_mental_score, stress_mental_confidence, body_metabolic_score, body_metabolic_confidence, score_date')
        .eq('profile_id', profileId)
        .order('score_date', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (error || !data) {
        if (error) console.warn('[ScreeningDataService] loadLatestHealthScores error:', error.message);
        return null;
      }

      return {
        overallScore: data.overall_score,
        overallConfidence: data.overall_confidence,
        cardiovascularScore: data.cardiovascular_score,
        cardiovascularConfidence: data.cardiovascular_confidence,
        recoverySleepScore: data.recovery_sleep_score,
        recoverySleepConfidence: data.recovery_sleep_confidence,
        physicalFitnessScore: data.physical_fitness_score,
        physicalFitnessConfidence: data.physical_fitness_confidence,
        stressMentalScore: data.stress_mental_score,
        stressMentalConfidence: data.stress_mental_confidence,
        bodyMetabolicScore: data.body_metabolic_score,
        bodyMetabolicConfidence: data.body_metabolic_confidence,
        scoreDate: data.score_date,
      };
    } catch {
      console.warn('[ScreeningDataService] loadLatestHealthScores failed silently');
      return null;
    }
  }

  /**
   * Load active treatment targets (active, stalled, worsened).
   */
  private async loadActiveTreatmentTargets(): Promise<TreatmentTargetInfo[]> {
    try {
      const userId = await this.getUserId();
      if (!userId) return [];

      const { data, error } = await this.supabase
        .from('treatment_targets')
        .select('biomarker_name, biomarker_code, baseline_value, target_value, latest_value, latest_date, progress_pct, status')
        .eq('user_id', userId)
        .in('status', ['active', 'stalled', 'worsened']);

      if (error) {
        console.warn('[ScreeningDataService] loadActiveTreatmentTargets error:', error.message);
        return [];
      }

      return (data ?? []).map(row => ({
        biomarkerName: row.biomarker_name,
        biomarkerCode: row.biomarker_code,
        baselineValue: row.baseline_value,
        targetValue: row.target_value,
        latestValue: row.latest_value,
        latestDate: row.latest_date,
        progressPct: row.progress_pct,
        status: row.status,
      }));
    } catch {
      console.warn('[ScreeningDataService] loadActiveTreatmentTargets failed silently');
      return [];
    }
  }

  /**
   * Load active health events.
   */
  private async loadActiveHealthEvents(): Promise<HealthEventInfo[]> {
    try {
      const userId = await this.getUserId();
      if (!userId) return [];

      const { data, error } = await this.supabase
        .from('health_events')
        .select('event_type, category, title, description, event_date, status')
        .eq('user_id', userId)
        .eq('status', 'active')
        .order('event_date', { ascending: false })
        .limit(50);

      if (error) {
        console.warn('[ScreeningDataService] loadActiveHealthEvents error:', error.message);
        return [];
      }

      return (data ?? []).map(row => ({
        eventType: row.event_type,
        category: row.category,
        title: row.title,
        description: row.description,
        eventDate: row.event_date,
        status: row.status,
      }));
    } catch {
      console.warn('[ScreeningDataService] loadActiveHealthEvents failed silently');
      return [];
    }
  }

  /**
   * Load previously completed screening tests from the latest plan.
   */
  private async loadPreviousScreeningTests(): Promise<PreviousScreeningTest[]> {
    try {
      const profileId = this.getProfileId();
      const userId = await this.getUserId();
      if (!profileId || !userId) return [];

      // Get the latest finalized/completed plan
      const { data: plan, error: planError } = await this.supabase
        .from('screening_plans')
        .select('id')
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .in('status', ['finalized', 'completed'])
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (planError || !plan) return [];

      // Get tests from that plan
      const { data: tests, error: testError } = await this.supabase
        .from('screening_plan_tests')
        .select('test_key, test_name, completion_status, completed_at, tier')
        .eq('plan_id', plan.id)
        .eq('user_id', userId)
        .eq('profile_id', profileId);

      if (testError) {
        console.warn('[ScreeningDataService] loadPreviousScreeningTests error:', testError.message);
        return [];
      }

      return (tests ?? []).map(row => ({
        testKey: row.test_key,
        testName: row.test_name,
        completionStatus: row.completion_status,
        completedAt: row.completed_at,
        tier: row.tier,
      }));
    } catch {
      console.warn('[ScreeningDataService] loadPreviousScreeningTests failed silently');
      return [];
    }
  }
}
