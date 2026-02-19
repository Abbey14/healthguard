import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { TreatmentPlan, TreatmentItemStatus, ReviewItemStatus, FinalPlan } from '../models/treatment.model';
import { todayIST } from '../../shared/utils/date.utils';

@Injectable({ providedIn: 'root' })
export class TreatmentService {

  constructor(private supabase: SupabaseService, private healthProfileService: HealthProfileService) {}

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }

  // ============================
  // Treatment Plan CRUD
  // ============================

  /**
   * Load all treatment plans for the current user.
   */
  async loadTreatmentPlans(): Promise<TreatmentPlan[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('treatment_plans')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[TreatmentService] loadTreatmentPlans error:', error.message);
      return [];
    }

    return data ?? [];
  }

  /**
   * Load treatment plan for a specific diagnostic report.
   */
  async getTreatmentPlanForReport(reportId: string): Promise<TreatmentPlan | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    const { data, error } = await this.supabase
      .from('treatment_plans')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('report_id', reportId)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('[TreatmentService] getTreatmentPlanForReport error:', error.message);
      return null;
    }

    return data;
  }

  /**
   * Load a single treatment plan by ID.
   */
  async getTreatmentPlan(planId: string): Promise<TreatmentPlan | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    const { data, error } = await this.supabase
      .from('treatment_plans')
      .select('*')
      .eq('id', planId)
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .single();

    if (error) {
      console.error('[TreatmentService] getTreatmentPlan error:', error.message);
      return null;
    }

    return data;
  }

  // ============================
  // Treatment Pipeline
  // ============================

  /**
   * Create a new treatment plan record.
   */
  async createTreatmentPlan(reportId: string): Promise<{ success: boolean; plan_id?: string; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      const { data, error } = await this.supabase
        .from('treatment_plans')
        .insert({
          user_id: userId,
          profile_id: profileId,
          report_id: reportId,
          status: 'pending',
          tier_assessments: [],
          tier_distribution: {},
          specialist_recommendations: [],
          pharmacologist_review: null,
          final_plan: null,
          total_findings_treated: 0,
          total_cost: 0,
          generation_time_seconds: 0,
          progress: [],
        })
        .select('id')
        .single();

      if (error) {
        console.error('[TreatmentService] createTreatmentPlan error:', error.message);
        return { success: false, error: error.message };
      }

      return { success: true, plan_id: data.id };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[TreatmentService] createTreatmentPlan exception:', msg);
      return { success: false, error: msg };
    }
  }

  /**
   * Step 1: Run tier assessment.
   */
  async runTierAssessment(planId: string, reportId: string): Promise<{ success: boolean; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    try {
      const { data, error } = await this.supabase
        .functions()
        .invoke('run-tier-assessment', {
          body: { treatment_plan_id: planId, report_id: reportId, profile_id: profileId },
        });

      if (error) {
        console.error('[TreatmentService] runTierAssessment error:', error);
        return { success: false, error: error.message };
      }

      return data ?? { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[TreatmentService] runTierAssessment exception:', msg);
      return { success: false, error: msg };
    }
  }

  /**
   * Step 2: Run specialist recommendations.
   */
  async runSpecialist(planId: string): Promise<{ success: boolean; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    try {
      const { data, error } = await this.supabase
        .functions()
        .invoke('run-treatment-specialist', {
          body: { treatment_plan_id: planId, profile_id: profileId },
        });

      if (error) {
        console.error('[TreatmentService] runSpecialist error:', error);
        return { success: false, error: error.message };
      }

      return data ?? { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[TreatmentService] runSpecialist exception:', msg);
      return { success: false, error: msg };
    }
  }

  /**
   * Step 3: Run pharmacologist review.
   */
  async runPharmacologist(planId: string): Promise<{ success: boolean; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    try {
      const { data, error } = await this.supabase
        .functions()
        .invoke('run-treatment-pharmacologist', {
          body: { treatment_plan_id: planId, profile_id: profileId },
        });

      if (error) {
        console.error('[TreatmentService] runPharmacologist error:', error);
        return { success: false, error: error.message };
      }

      return data ?? { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[TreatmentService] runPharmacologist exception:', msg);
      return { success: false, error: msg };
    }
  }

  /**
   * Step 4: Run final synthesis.
   */
  async runSynthesis(planId: string): Promise<{ success: boolean; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    try {
      const { data, error } = await this.supabase
        .functions()
        .invoke('run-treatment-synthesis', {
          body: { treatment_plan_id: planId, profile_id: profileId },
        });

      if (error) {
        console.error('[TreatmentService] runSynthesis error:', error);
        return { success: false, error: error.message };
      }

      return data ?? { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[TreatmentService] runSynthesis exception:', msg);
      return { success: false, error: msg };
    }
  }

  /**
   * Run the full treatment pipeline sequentially.
   * Returns step-by-step status via callback.
   */
  async runFullPipeline(
    reportId: string,
    onStepUpdate: (stepKey: string, status: 'running' | 'completed' | 'failed', error?: string) => void,
  ): Promise<{ success: boolean; plan_id?: string; error?: string }> {

    // Step 0: Create plan
    const createResult = await this.createTreatmentPlan(reportId);
    if (!createResult.success || !createResult.plan_id) {
      return { success: false, error: createResult.error ?? 'Failed to create plan' };
    }
    const planId = createResult.plan_id;

    // Step 1: Tier Assessment
    onStepUpdate('tier_assessment', 'running');
    const tierResult = await this.runTierAssessment(planId, reportId);
    if (!tierResult.success) {
      onStepUpdate('tier_assessment', 'failed', tierResult.error);
      return { success: false, plan_id: planId, error: `Tier assessment failed: ${tierResult.error}` };
    }
    onStepUpdate('tier_assessment', 'completed');

    // Step 2: Specialist Recommendations
    onStepUpdate('specialist', 'running');
    const specResult = await this.runSpecialist(planId);
    if (!specResult.success) {
      onStepUpdate('specialist', 'failed', specResult.error);
      return { success: false, plan_id: planId, error: `Specialist failed: ${specResult.error}` };
    }
    onStepUpdate('specialist', 'completed');

    // Step 3: Pharmacologist Review
    onStepUpdate('pharmacologist', 'running');
    const pharmResult = await this.runPharmacologist(planId);
    if (!pharmResult.success) {
      onStepUpdate('pharmacologist', 'failed', pharmResult.error);
      return { success: false, plan_id: planId, error: `Pharmacologist failed: ${pharmResult.error}` };
    }
    onStepUpdate('pharmacologist', 'completed');

    // Step 4: Final Synthesis
    onStepUpdate('synthesis', 'running');
    const synthResult = await this.runSynthesis(planId);
    if (!synthResult.success) {
      onStepUpdate('synthesis', 'failed', synthResult.error);
      return { success: false, plan_id: planId, error: `Synthesis failed: ${synthResult.error}` };
    }
    onStepUpdate('synthesis', 'completed');

    return { success: true, plan_id: planId };
  }

  // ============================
  // Dashboard Summary
  // ============================

  /**
   * Load latest completed treatment plan for dashboard widget.
   * Uses a lightweight select to avoid pulling full plan data.
   */
  async getLatestCompletedPlan(): Promise<TreatmentPlan | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    const { data, error } = await this.supabase
      .from('treatment_plans')
      .select('id, status, final_plan, report_id, created_at, total_findings_treated, total_cost, generation_time_seconds, tier_assessments, tier_distribution, specialist_recommendations, pharmacologist_review, user_id, updated_at, progress, review_status, finalized_plan, reviewed_at')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('status', 'completed')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('[TreatmentService] getLatestCompletedPlan error:', error.message);
      return null;
    }

    return data;
  }

  /**
   * Archive a completed plan (mark as superseded). Used before regeneration.
   */
  async archivePlan(planId: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const { error } = await this.supabase
      .from('treatment_plans')
      .update({ status: 'superseded' })
      .eq('id', planId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[TreatmentService] archivePlan error:', error.message);
    }
  }

  /**
   * Load all plans (lightweight) for the history dropdown.
   */
  async loadPlanHistory(): Promise<{ id: string; created_at: string; status: string; total_findings_treated: number; report_id: string }[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('treatment_plans')
      .select('id, created_at, status, total_findings_treated, report_id')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .in('status', ['completed', 'failed'])
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[TreatmentService] loadPlanHistory error:', error.message);
      return [];
    }

    return data ?? [];
  }

  // ============================
  // Medication Tracker Integration
  // ============================

  /**
   * Add a supplement from treatment plan to user's medication tracker.
   * Includes duplicate prevention and medicines catalog lookup.
   */
  async addSupplementToTracker(supp: {
    name: string;
    generic: string;
    dosage: string;
    timing: string;
    duration: string;
    finding: string;
  }): Promise<{ success: boolean; error?: string; reason?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      // 1. Check for existing active medication with same name (duplicate prevention)
      const { data: existing } = await this.supabase
        .from('medications_tracker')
        .select('id')
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .ilike('medication_name', supp.name || supp.generic)
        .eq('status', 'current')
        .limit(1);

      if (existing?.length) {
        return { success: false, reason: 'already_exists', error: 'This supplement is already in your medications' };
      }

      // 2. Search medicines catalog for a matching entry
      let medicineId: string | null = null;
      const searchName = supp.name || supp.generic;
      if (searchName) {
        const { data: catalogMatch } = await this.supabase
          .from('medicines')
          .select('id')
          .or(`brand_name.ilike.%${searchName}%,aliases.cs.{${searchName}}`)
          .limit(1)
          .maybeSingle();

        medicineId = catalogMatch?.id ?? null;
      }

      // 3. Insert into medications_tracker
      const { error } = await this.supabase
        .from('medications_tracker')
        .insert({
          user_id: userId,
          profile_id: profileId,
          medication_name: supp.name || supp.generic,
          generic_name: supp.generic || null,
          dosage: supp.dosage || null,
          frequency: 'daily',
          medication_type: 'supplement',
          category: 'other',
          status: 'current',
          timing_instructions: supp.timing || null,
          start_date: todayIST(),
          reason_purpose: `Treatment plan: ${supp.finding}`,
          notes: supp.duration ? `Duration: ${supp.duration}` : null,
          source: 'manual',
          medicine_id: medicineId,
          prescribed_by_doctor: false,
          side_effects: [],
        });

      if (error) {
        console.error('[TreatmentService] addSupplementToTracker error:', error.message);
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[TreatmentService] addSupplementToTracker exception:', msg);
      return { success: false, error: msg };
    }
  }

  // ============================
  // Treatment Negotiation / Review
  // ============================

  /**
   * Initialize review items for a treatment plan.
   * Creates treatment_item_status rows for every item in the plan's findings_treated.
   */
  async initializeReviewItems(planId: string): Promise<{ success: boolean; count?: number; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      const plan = await this.getTreatmentPlan(planId);
      if (!plan?.final_plan) return { success: false, error: 'Plan not found or incomplete' };

      const items: any[] = [];
      for (const finding of plan.final_plan.findings_treated) {
        // Lifestyle items
        finding.lifestyle.forEach((action: any, idx: number) => {
          items.push({
            treatment_plan_id: planId,
            item_type: 'lifestyle',
            item_key: `${finding.finding}:lifestyle:${idx}`,
            finding_name: finding.finding,
            original_recommendation: action,
            status: 'pending',
            user_id: userId,
            profile_id: profileId,
          });
        });
        // Supplement items
        finding.supplements.forEach((supp: any, idx: number) => {
          items.push({
            treatment_plan_id: planId,
            item_type: 'supplement',
            item_key: `${finding.finding}:supplement:${idx}`,
            finding_name: finding.finding,
            original_recommendation: supp,
            status: 'pending',
            user_id: userId,
            profile_id: profileId,
          });
        });
        // Medication items
        (finding.medications ?? []).forEach((med: any, idx: number) => {
          items.push({
            treatment_plan_id: planId,
            item_type: 'medication',
            item_key: `${finding.finding}:medication:${idx}`,
            finding_name: finding.finding,
            original_recommendation: med,
            status: 'pending',
            user_id: userId,
            profile_id: profileId,
          });
        });
      }

      if (items.length === 0) return { success: true, count: 0 };

      const { error } = await this.supabase
        .from('treatment_item_status')
        .upsert(items, { onConflict: 'treatment_plan_id,item_key' });

      if (error) {
        console.error('[TreatmentService] initializeReviewItems error:', error.message);
        return { success: false, error: error.message };
      }

      // Update plan review_status
      await this.supabase
        .from('treatment_plans')
        .update({ review_status: 'in_progress', updated_at: new Date().toISOString() })
        .eq('id', planId)
        .eq('user_id', userId)
        .eq('profile_id', profileId);

      return { success: true, count: items.length };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[TreatmentService] initializeReviewItems exception:', msg);
      return { success: false, error: msg };
    }
  }

  /**
   * Load all review items for a treatment plan.
   */
  async loadReviewItems(planId: string): Promise<TreatmentItemStatus[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('treatment_item_status')
      .select('*')
      .eq('treatment_plan_id', planId)
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('[TreatmentService] loadReviewItems error:', error.message);
      return [];
    }
    return data ?? [];
  }

  /**
   * Update a single review item's status (real-time save).
   */
  async updateItemStatus(
    itemId: string,
    status: ReviewItemStatus,
    selectedAlternative?: any,
    declineReason?: string,
    escalation?: { escalated_to_tier: number; escalation_item: any; escalation_status: string },
  ): Promise<{ success: boolean; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    const updateData: any = {
      status,
      selected_alternative: selectedAlternative ?? null,
      decline_reason: declineReason ?? null,
      updated_at: new Date().toISOString(),
    };

    if (escalation) {
      updateData.escalated_to_tier = escalation.escalated_to_tier;
      updateData.escalation_item = escalation.escalation_item;
      updateData.escalation_status = escalation.escalation_status;
    }

    const { error } = await this.supabase
      .from('treatment_item_status')
      .update(updateData)
      .eq('id', itemId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[TreatmentService] updateItemStatus error:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  }

  /**
   * Bulk-accept all pending items (Skip — Accept All).
   */
  async acceptAllPending(planId: string): Promise<{ success: boolean; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    const { error } = await this.supabase
      .from('treatment_item_status')
      .update({
        status: 'accepted',
        updated_at: new Date().toISOString(),
      })
      .eq('treatment_plan_id', planId)
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('status', 'pending');

    if (error) {
      console.error('[TreatmentService] acceptAllPending error:', error.message);
      return { success: false, error: error.message };
    }
    return { success: true };
  }

  /**
   * Generate alternatives for a supplement/medication on-demand.
   */
  async generateAlternatives(
    planId: string,
    findingName: string,
    originalItem: any,
    itemType: 'supplement' | 'medication',
    declineReason?: string,
  ): Promise<{ success: boolean; alternatives?: any[]; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    try {
      const { data, error } = await this.supabase
        .functions()
        .invoke('generate-treatment-alternative', {
          body: {
            treatment_plan_id: planId,
            finding_name: findingName,
            original_item: originalItem,
            item_type: itemType,
            decline_reason: declineReason ?? null,
            profile_id: profileId,
          },
        });

      if (error) {
        console.error('[TreatmentService] generateAlternatives error:', error);
        return { success: false, error: error.message };
      }

      return {
        success: true,
        alternatives: data?.alternatives ?? [],
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[TreatmentService] generateAlternatives exception:', msg);
      return { success: false, error: msg };
    }
  }

  /**
   * Finalize the treatment plan after all items reviewed.
   * Builds finalized_plan from accepted/alternative items, auto-adds supplements to tracker.
   */
  async finalizePlan(planId: string): Promise<{ success: boolean; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      const [plan, reviewItems] = await Promise.all([
        this.getTreatmentPlan(planId),
        this.loadReviewItems(planId),
      ]);

      if (!plan?.final_plan) return { success: false, error: 'Plan not found' };
      if (reviewItems.some(item => item.status === 'pending')) {
        return { success: false, error: 'Not all items have been reviewed' };
      }

      // Deep clone the original final plan
      const finalizedPlan: FinalPlan = JSON.parse(JSON.stringify(plan.final_plan));

      for (const finding of finalizedPlan.findings_treated) {
        const findingItems = reviewItems.filter(i => i.finding_name === finding.finding);

        // Rebuild lifestyle with accepted items + alternatives
        finding.lifestyle = findingItems
          .filter(i => i.item_type === 'lifestyle' && (i.status === 'accepted' || i.status === 'alternative_selected'))
          .map(i => i.status === 'alternative_selected' ? i.selected_alternative : i.original_recommendation);

        // Collect escalated supplements (from lifestyle escalation)
        const escalatedItems = findingItems.filter(
          i => i.item_type === 'lifestyle' && i.escalation_status === 'accepted' && i.escalation_item
        );

        // Rebuild supplements: accepted/alternative-selected items + escalated items
        finding.supplements = [
          ...findingItems
            .filter(i => i.item_type === 'supplement' && (i.status === 'accepted' || i.status === 'alternative_selected'))
            .map(i => i.status === 'alternative_selected' ? i.selected_alternative : i.original_recommendation),
          ...escalatedItems.map(i => i.escalation_item),
        ];

        // Rebuild medications
        finding.medications = findingItems
          .filter(i => i.item_type === 'medication' && (i.status === 'accepted' || i.status === 'alternative_selected'))
          .map(i => i.status === 'alternative_selected' ? i.selected_alternative : i.original_recommendation);
      }

      // Remove findings with zero items after filtering
      finalizedPlan.findings_treated = finalizedPlan.findings_treated.filter(
        (f: any) => f.lifestyle.length > 0 || f.supplements.length > 0 || (f.medications?.length ?? 0) > 0
      );

      // Save finalized plan
      await this.supabase
        .from('treatment_plans')
        .update({
          finalized_plan: finalizedPlan,
          review_status: 'completed',
          reviewed_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq('id', planId)
        .eq('user_id', userId)
        .eq('profile_id', profileId);

      // Auto-add accepted supplements to medications_tracker
      const acceptedSupplements = reviewItems.filter(
        i => i.item_type === 'supplement' && (i.status === 'accepted' || i.status === 'alternative_selected')
      );
      // Also add escalated supplements
      const escalatedSupps = reviewItems.filter(
        i => i.escalation_status === 'accepted' && i.escalation_item
      );

      const allSuppsToAdd = [
        ...acceptedSupplements.map(item => ({
          supp: item.status === 'alternative_selected' ? item.selected_alternative : item.original_recommendation,
          finding: item.finding_name,
        })),
        ...escalatedSupps.map(item => ({
          supp: item.escalation_item,
          finding: item.finding_name,
        })),
      ];

      for (const { supp, finding } of allSuppsToAdd) {
        await this.addSupplementToTracker({
          name: supp.name,
          generic: supp.generic,
          dosage: supp.dosage,
          timing: supp.timing,
          duration: supp.duration,
          finding: finding,
        });
      }

      return { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[TreatmentService] finalizePlan exception:', msg);
      return { success: false, error: msg };
    }
  }

  // ============================
  // Inline Q&A — Ask Dr. Arjun
  // ============================

  /**
   * Send a message to Dr. Arjun about a specific treatment item.
   * Passes treatment context via profileContext so it's included in the system prompt.
   */
  async askDoctorAboutItem(
    messages: { role: string; content: string }[],
    treatmentContext: string,
  ): Promise<{ success: boolean; content?: string; error?: string }> {
    try {
      const { data, error } = await this.supabase
        .functions()
        .invoke('ai-doctor-chat', {
          body: {
            messages,
            profileContext: treatmentContext,
            doctorPersona: 'arjun',
          },
        });

      if (error) {
        console.error('[TreatmentService] askDoctorAboutItem error:', error);
        return { success: false, error: error.message };
      }

      // data can be string or object depending on client version
      let content: string;
      if (typeof data === 'string') {
        try {
          const parsed = JSON.parse(data);
          content = parsed.content ?? '';
        } catch {
          content = data;
        }
      } else {
        content = data?.content ?? '';
      }

      return { success: true, content };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[TreatmentService] askDoctorAboutItem exception:', msg);
      return { success: false, error: msg };
    }
  }
}
