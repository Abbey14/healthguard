import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { ProfileService, FullProfile } from './profile.service';
import { ScreeningEngineService } from './screening-engine.service';
import {
  ScreeningPlan,
  ScreeningPlanTest,
  TieredRecommendation,
  AISummaryRequest,
  AISummaryResponse,
  ProfileSummaryForAI,
  BiomarkerContextForAI,
  ScreeningHealthData,
} from '../models/screening.model';
import { SCREENING_TEST_CATALOG } from '../constants/screening-tests';

@Injectable({ providedIn: 'root' })
export class ScreeningService {
  constructor(
    private supabase: SupabaseService,
    private healthProfileService: HealthProfileService,
    private profileService: ProfileService,
    private engine: ScreeningEngineService,
  ) {}

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    const userId = data.session?.user?.id ?? '';
    if (!userId) {
      console.warn('[ScreeningService] No user session found');
    }
    return userId;
  }

  // ============================
  // Plan CRUD
  // ============================

  async loadLatestPlan(): Promise<ScreeningPlan | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    const { data, error } = await this.supabase
      .from('screening_plans')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      if (error.code === '42P01' || error.code === 'PGRST205' || error.message?.includes('Could not find the table')) {
        console.warn('[ScreeningService] screening_plans table does not exist yet — run migration');
        return null;
      }
      console.error('[ScreeningService] loadLatestPlan error:', error.message);
      throw error;
    }
    return data;
  }

  async loadPlanTests(planId: string): Promise<ScreeningPlanTest[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('screening_plan_tests')
      .select('*')
      .eq('plan_id', planId)
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('sort_order');

    if (error) {
      console.error('[ScreeningService] loadPlanTests error:', error.message);
      throw error;
    }
    return data ?? [];
  }

  /**
   * Create a new screening plan from rule engine recommendations.
   * Persists plan + all test rows including new data-driven fields.
   */
  async createPlan(
    recommendation: TieredRecommendation,
    profile: FullProfile,
  ): Promise<{ plan: ScreeningPlan; tests: ScreeningPlanTest[] }> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    // 1. Insert plan
    const { data: plan, error: planError } = await this.supabase
      .from('screening_plans')
      .insert({
        user_id: userId,
        profile_id: profileId,
        status: 'draft',
        profile_snapshot_hash: recommendation.profileHash,
      })
      .select()
      .single();

    if (planError) {
      console.error('[ScreeningService] createPlan error:', planError.message);
      throw planError;
    }

    // 2. Build test rows
    const testRows: Partial<ScreeningPlanTest>[] = [];
    let sortOrder = 0;

    const addTests = (
      tests: { testKey: string; triggerReasons: string[]; urgency?: string; lastTestedDate?: string | null; lastTestedValue?: string | null; lastTestedStatus?: string | null; isOverdue?: boolean }[],
      tier: 'essential' | 'recommended' | 'optional' | 'covered',
    ) => {
      for (const t of tests) {
        const catalog = SCREENING_TEST_CATALOG[t.testKey];
        if (!catalog) continue;
        testRows.push({
          plan_id: plan.id,
          user_id: userId,
          profile_id: profileId,
          test_key: t.testKey,
          test_name: catalog.name,
          test_category: catalog.category,
          tier,
          trigger_reasons: t.triggerReasons,
          description: catalog.description,
          frequency_suggestion: catalog.defaultFrequency,
          is_selected: tier === 'essential' || tier === 'recommended',
          completion_status: 'pending',
          sort_order: sortOrder++,
          urgency: (t.urgency as 'high' | 'medium' | 'low') ?? 'low',
          last_tested_date: t.lastTestedDate ?? null,
          last_tested_value: t.lastTestedValue ?? null,
          last_tested_status: t.lastTestedStatus ?? null,
          is_overdue: t.isOverdue ?? false,
        });
      }
    };

    addTests(recommendation.essential, 'essential');
    addTests(recommendation.recommended, 'recommended');
    addTests(recommendation.optional, 'optional');
    addTests(recommendation.covered, 'covered');

    // 3. Insert all tests
    const { data: tests, error: testError } = await this.supabase
      .from('screening_plan_tests')
      .insert(testRows)
      .select();

    if (testError) {
      console.error('[ScreeningService] createPlan tests error:', testError.message);
      throw testError;
    }

    return { plan, tests: tests ?? [] };
  }

  /**
   * Delete an existing plan and its tests.
   */
  async deletePlan(planId: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    await this.supabase
      .from('screening_plan_tests')
      .delete()
      .eq('plan_id', planId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    const { error } = await this.supabase
      .from('screening_plans')
      .delete()
      .eq('id', planId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[ScreeningService] deletePlan error:', error.message);
      throw error;
    }
  }

  // ============================
  // Test Selection & Status
  // ============================

  async toggleTestSelection(testId: string, isSelected: boolean): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('screening_plan_tests')
      .update({ is_selected: isSelected })
      .eq('id', testId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[ScreeningService] toggleTestSelection error:', error.message);
      throw error;
    }
  }

  async updateTestStatus(
    testId: string,
    status: 'pending' | 'scheduled' | 'completed' | 'skipped',
  ): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const update: any = { completion_status: status };
    if (status === 'completed') {
      update.completed_at = new Date().toISOString();
    }

    const { error } = await this.supabase
      .from('screening_plan_tests')
      .update(update)
      .eq('id', testId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[ScreeningService] updateTestStatus error:', error.message);
      throw error;
    }
  }

  // ============================
  // Finalize Plan
  // ============================

  async finalizePlan(planId: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('screening_plans')
      .update({ status: 'finalized' })
      .eq('id', planId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[ScreeningService] finalizePlan error:', error.message);
      throw error;
    }
  }

  // ============================
  // AI Summary (Edge Function)
  // ============================

  async generateAISummary(
    profile: FullProfile,
    recommendation: TieredRecommendation,
    healthData?: ScreeningHealthData | null,
  ): Promise<AISummaryResponse | null> {
    try {
      const request = this.buildAISummaryRequest(profile, recommendation, healthData);

      const { data, error } = await this.supabase.functions().invoke('ai-health-summary', {
        body: request,
      });

      if (error) {
        console.error('[ScreeningService] AI summary edge function error:', error.message);
        return null;
      }

      return data as AISummaryResponse;
    } catch (err) {
      console.error('[ScreeningService] AI summary failed:', err);
      return null;
    }
  }

  async saveAISummary(planId: string, response: AISummaryResponse): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('screening_plans')
      .update({
        ai_summary: response.summary,
        ai_tier_notes: response.tierNotes,
        ai_observations: response.observations,
        ai_generated_at: new Date().toISOString(),
      })
      .eq('id', planId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[ScreeningService] saveAISummary error:', error.message);
      throw error;
    }
  }

  // ============================
  // Helper: Build AI Request
  // ============================

  private buildAISummaryRequest(
    profile: FullProfile,
    recommendation: TieredRecommendation,
    healthData?: ScreeningHealthData | null,
  ): AISummaryRequest {
    const p = profile.profile;
    const ls = profile.lifestyle;
    const wh = profile.womensHealth;

    const profileSummary: ProfileSummaryForAI = {
      age: this.calculateAge(p?.date_of_birth),
      sex: p?.sex ?? 'unknown',
      bmi: p?.bmi ?? null,
      conditions: profile.conditions.map(c => c.condition_name),
      familyConditions: this.extractFamilyConditions(profile),
      lifestyle: {
        diet: ls?.diet_type ?? 'unknown',
        smoking: ls?.smoking_status ?? 'unknown',
        alcohol: ls?.alcohol_status ?? 'unknown',
        exercise: ls?.exercise_frequency ?? 'unknown',
      },
    };

    if (p?.sex === 'female' && wh) {
      profileSummary.womensHealth = {
        pcod: wh.pcod_diagnosed === true,
        menopause: wh.menopause_status ?? 'unknown',
      };
    }

    const tests: AISummaryRequest['tests'] = {
      essential: recommendation.essential.map(t => ({
        name: SCREENING_TEST_CATALOG[t.testKey]?.name ?? t.testKey,
        key: t.testKey,
        urgency: t.urgency,
        lastTested: t.lastTestedDate ?? undefined,
      })),
      recommended: recommendation.recommended.map(t => ({
        name: SCREENING_TEST_CATALOG[t.testKey]?.name ?? t.testKey,
        key: t.testKey,
        reasons: t.triggerReasons,
        urgency: t.urgency,
        lastTested: t.lastTestedDate ?? undefined,
      })),
      optional: recommendation.optional.map(t => ({
        name: SCREENING_TEST_CATALOG[t.testKey]?.name ?? t.testKey,
        key: t.testKey,
      })),
      covered: recommendation.covered.map(t => ({
        name: SCREENING_TEST_CATALOG[t.testKey]?.name ?? t.testKey,
        key: t.testKey,
        lastTested: t.lastTestedDate ?? undefined,
        lastValue: t.lastTestedValue ?? undefined,
      })),
    };

    // Build biomarker context if health data is available
    let biomarkerContext: BiomarkerContextForAI | undefined;
    if (healthData) {
      const abnormalResults = (healthData.recentBiomarkers ?? [])
        .filter(b => b.status !== 'normal')
        .slice(0, 10)
        .map(b => ({
          name: b.biomarkerName,
          value: `${b.value} ${b.unit ?? ''}`.trim(),
          status: b.status,
          date: b.reportDate,
        }));

      const medicationMonitoring = (healthData.activeMedications ?? [])
        .slice(0, 10)
        .map(m => ({
          medication: m.medicationName,
          requiredTests: [] as string[],
        }));

      const weakPillars: BiomarkerContextForAI['weakPillars'] = [];
      if (healthData.latestHealthScores) {
        const s = healthData.latestHealthScores;
        const pillars = [
          { pillar: 'Cardiovascular', score: s.cardiovascularScore },
          { pillar: 'Recovery & Sleep', score: s.recoverySleepScore },
          { pillar: 'Physical Fitness', score: s.physicalFitnessScore },
          { pillar: 'Stress & Mental', score: s.stressMentalScore },
          { pillar: 'Body & Metabolic', score: s.bodyMetabolicScore },
        ];
        for (const pl of pillars) {
          if (pl.score < 50) weakPillars.push(pl);
        }
      }

      const stalledTargets = (healthData.activeTreatmentTargets ?? [])
        .filter(t => t.status === 'stalled' || t.status === 'worsened')
        .map(t => ({ biomarker: t.biomarkerName, status: t.status }));

      biomarkerContext = {
        abnormalResults,
        medicationMonitoring,
        weakPillars,
        stalledTargets,
        coveredTestCount: recommendation.covered.length,
      };
    }

    return { profileSummary, tests, biomarkerContext };
  }

  private extractFamilyConditions(profile: FullProfile): string[] {
    const conditions = new Set<string>();
    for (const fm of profile.familyMembers) {
      if (fm.conditions) {
        for (const c of fm.conditions) {
          conditions.add(c.condition_name);
        }
      }
    }
    return Array.from(conditions);
  }

  private calculateAge(dateOfBirth?: string | null): number {
    if (!dateOfBirth) return 30;
    const dob = new Date(dateOfBirth);
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const monthDiff = today.getMonth() - dob.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
      age--;
    }
    return age;
  }
}
