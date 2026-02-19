import { Injectable, inject, Injector } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { DiaryCategoriesService } from './diary-categories.service';
import { MedicationAdherenceService } from './medication-adherence.service';

// ============================
// Types
// ============================

export interface TimeSlotDetails {
  food_items?: string[];
  custom_meal_id?: string;
  supplements?: string[];
  exercise_type?: string;
  exercise_duration?: number;
  exercise_intensity?: string;
  drink?: string;
  notes?: string;
}

export interface AutoLogEntry {
  type: 'food' | 'supplement' | 'drink' | 'exercise';
  name: string;
  // Food-specific
  meal_slot?: string;
  custom_meal_id?: string;
  nutrition?: {
    calories?: number;
    protein_g?: number;
    carbs_g?: number;
    fat_g?: number;
    fiber_g?: number;
    sugar_g?: number;
    sodium_mg?: number;
  };
  // Supplement-specific
  medication_id?: string;
  dosage?: string;
  auto_mark_taken?: boolean;
  matched_from?: string;
  match_confidence?: string;
  // Drink-specific
  quantity_ml?: number;
  glasses?: number;
  // Exercise-specific
  duration_minutes?: number;
  intensity?: string;
  calories_burned?: number;
}

export interface AutoLogConfig {
  diary_entries: AutoLogEntry[];
}

export interface TimeSlot {
  id: string;
  time: string;         // "07:00"
  label: string;
  category: 'wake' | 'meal' | 'supplement' | 'exercise' | 'work' | 'rest' | 'sleep' | 'water' | 'custom';
  details: TimeSlotDetails;
  is_optional: boolean;
  is_auto_log?: boolean;
  auto_log_config?: AutoLogConfig;
}

export interface Blueprint {
  id: string;
  profile_id: string;
  name: string;
  routine_type: 'daily' | 'weekday' | 'weekend';
  time_slots: TimeSlot[];
  water_target_glasses: number;
  sleep_target_hours: number;
  exercise_target_minutes: number;
  calorie_target: number | null;
  protein_target_g: number | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SlotStatus {
  status: 'done' | 'skipped' | 'modified' | 'partial' | 'pending';
  actual_time?: string;
  reason?: string;
  modification?: string;
  notes?: string;
}

export interface Checkin {
  id: string;
  profile_id: string;
  checkin_date: string;
  blueprint_id: string | null;
  slot_status: Record<string, SlotStatus>;
  overall_adherence: number | null;
  slots_completed: number;
  slots_total: number;
  deviations: { time: string; description: string; category: string }[];
  morning_energy: 'low' | 'medium' | 'high' | null;
  afternoon_energy: 'low' | 'medium' | 'high' | null;
  evening_energy: 'low' | 'medium' | 'high' | null;
  overall_mood: 'poor' | 'okay' | 'good' | 'great' | null;
  auto_data: Record<string, any>;
  created_at: string;
  updated_at: string;
}

export interface RoutineReview {
  id: string;
  profile_id: string;
  review_date: string;
  period_start: string;
  period_end: string;
  review_type: 'weekly' | 'monthly';
  analysis: any;
  model_used: string | null;
  tokens_used: number | null;
  created_at: string;
}

export interface AutoData {
  water_logged: number;
  supplements_taken: number;
  supplements_total: number;
  exercise_minutes: number;
  calories_logged: number;
  protein_logged: number;
  steps: number;
  sleep_hours: number;
  medications_taken: number;
  medications_total: number;
  symptoms: string[];
  diary_entries: number;
}

@Injectable({ providedIn: 'root' })
export class RoutineService {

  private supabase = inject(SupabaseService);
  private profileService = inject(HealthProfileService);
  private catService = inject(DiaryCategoriesService);
  private injector = inject(Injector);
  private adherenceService = inject(MedicationAdherenceService);

  private getProfileId(): string {
    return this.profileService.activeProfileId() || '';
  }

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }

  // ============================
  // Blueprint CRUD
  // ============================

  async getActiveBlueprint(type?: string): Promise<Blueprint | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    let query = this.supabase
      .from('routine_blueprint')
      .select('*')
      .eq('profile_id', profileId)
      .eq('is_active', true);

    if (type) {
      query = query.eq('routine_type', type);
    }

    const { data } = await query.order('created_at', { ascending: false }).limit(1).maybeSingle();
    return data || null;
  }

  async saveBlueprint(blueprint: {
    name: string;
    routineType: 'daily' | 'weekday' | 'weekend';
    timeSlots: TimeSlot[];
    waterTarget: number;
    sleepTarget: number;
    exerciseTarget: number;
    calorieTarget?: number | null;
    proteinTarget?: number | null;
  }): Promise<Blueprint> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    // Deactivate existing blueprints of same type
    await this.supabase
      .from('routine_blueprint')
      .update({ is_active: false })
      .eq('profile_id', profileId)
      .eq('routine_type', blueprint.routineType)
      .eq('is_active', true);

    const { data, error } = await this.supabase
      .from('routine_blueprint')
      .insert({
        profile_id: profileId,
        name: blueprint.name,
        routine_type: blueprint.routineType,
        time_slots: blueprint.timeSlots,
        water_target_glasses: blueprint.waterTarget,
        sleep_target_hours: blueprint.sleepTarget,
        exercise_target_minutes: blueprint.exerciseTarget,
        calorie_target: blueprint.calorieTarget ?? null,
        protein_target_g: blueprint.proteinTarget ?? null,
        is_active: true,
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async updateBlueprint(id: string, updates: Partial<{
    name: string;
    time_slots: TimeSlot[];
    water_target_glasses: number;
    sleep_target_hours: number;
    exercise_target_minutes: number;
    calorie_target: number | null;
    protein_target_g: number | null;
  }>): Promise<Blueprint> {
    const { data, error } = await this.supabase
      .from('routine_blueprint')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  addTimeSlot(blueprintId: string, blueprint: Blueprint, slot: TimeSlot): Promise<Blueprint> {
    const newSlots = [...blueprint.time_slots, slot].sort((a, b) => a.time.localeCompare(b.time));
    return this.updateBlueprint(blueprintId, { time_slots: newSlots });
  }

  removeTimeSlot(blueprintId: string, blueprint: Blueprint, slotId: string): Promise<Blueprint> {
    const newSlots = blueprint.time_slots.filter(s => s.id !== slotId);
    return this.updateBlueprint(blueprintId, { time_slots: newSlots });
  }

  updateTimeSlot(blueprintId: string, blueprint: Blueprint, slotId: string, updates: Partial<TimeSlot>): Promise<Blueprint> {
    const newSlots = blueprint.time_slots.map(s =>
      s.id === slotId ? { ...s, ...updates } : s
    ).sort((a, b) => a.time.localeCompare(b.time));
    return this.updateBlueprint(blueprintId, { time_slots: newSlots });
  }

  // ============================
  // Check-in
  // ============================

  async getTodayCheckin(): Promise<Checkin | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;
    const today = new Date().toISOString().split('T')[0];
    const { data } = await this.supabase
      .from('routine_checkin')
      .select('*')
      .eq('profile_id', profileId)
      .eq('checkin_date', today)
      .maybeSingle();
    return data || null;
  }

  async getCheckinForDate(date: string): Promise<Checkin | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;
    const { data } = await this.supabase
      .from('routine_checkin')
      .select('*')
      .eq('profile_id', profileId)
      .eq('checkin_date', date)
      .maybeSingle();
    return data || null;
  }

  async saveCheckin(checkin: {
    date: string;
    blueprintId: string | null;
    slotStatus: Record<string, SlotStatus>;
    deviations: any[];
    morningEnergy?: string | null;
    afternoonEnergy?: string | null;
    eveningEnergy?: string | null;
    overallMood?: string | null;
    autoData: Record<string, any>;
  }): Promise<Checkin> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    // Calculate adherence
    const statuses = Object.values(checkin.slotStatus);
    const total = statuses.length;
    const completed = statuses.filter(s => s.status === 'done' || s.status === 'modified').length;
    const adherence = total > 0 ? Math.round((completed / total) * 100) : 0;

    const row = {
      profile_id: profileId,
      checkin_date: checkin.date,
      blueprint_id: checkin.blueprintId,
      slot_status: checkin.slotStatus,
      overall_adherence: adherence,
      slots_completed: completed,
      slots_total: total,
      deviations: checkin.deviations,
      morning_energy: checkin.morningEnergy || null,
      afternoon_energy: checkin.afternoonEnergy || null,
      evening_energy: checkin.eveningEnergy || null,
      overall_mood: checkin.overallMood || null,
      auto_data: checkin.autoData,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await this.supabase
      .from('routine_checkin')
      .upsert(row, { onConflict: 'profile_id,checkin_date' })
      .select()
      .single();
    if (error) throw error;

    // Fire-and-forget: cross-sync completed slots to checklist + medication adherence
    this.crossSyncFromRoutine(checkin.slotStatus, checkin.date).catch(err =>
      console.warn('[RoutineService] Cross-sync to checklist/adherence failed:', err)
    );

    return data;
  }

  async getCheckinHistory(days = 30): Promise<Checkin[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const { data } = await this.supabase
      .from('routine_checkin')
      .select('*')
      .eq('profile_id', profileId)
      .gte('checkin_date', startDate.toISOString().split('T')[0])
      .order('checkin_date', { ascending: false });
    return data || [];
  }

  // ============================
  // Auto-population
  // ============================

  async autoPopulateCheckin(date: string, blueprint: Blueprint): Promise<Record<string, SlotStatus>> {
    const profileId = this.getProfileId();
    if (!profileId) return {};

    const [foods, drinks, supplements, exercises, healthLog] = await Promise.all([
      this.catService.getFoodEntries(date),
      this.catService.getDrinkEntries(date),
      this.catService.getSupplementEntries(date),
      this.catService.getExerciseEntries(date),
      this.catService.getHealthLogEntries(date),
    ]);

    const slotStatus: Record<string, SlotStatus> = {};

    for (const slot of blueprint.time_slots) {
      const hour = parseInt(slot.time.split(':')[0], 10);

      switch (slot.category) {
        case 'meal': {
          const mealSlot = this.inferMealSlot(hour);
          const mealEntries = foods.filter((f: any) => f.meal_slot === mealSlot);
          if (mealEntries.length > 0) {
            slotStatus[slot.id] = { status: 'done', actual_time: mealEntries[0].logged_at };
          }
          break;
        }
        case 'supplement': {
          const slotSupps: string[] = slot.details?.supplements || [];
          const takenSupps = supplements.filter((s: any) => s.taken);
          if (slotSupps.length > 0) {
            const allTaken = slotSupps.every(name =>
              takenSupps.some((s: any) => s.supplement_name?.toLowerCase().includes(name.toLowerCase()))
            );
            if (allTaken) {
              slotStatus[slot.id] = { status: 'done' };
            } else if (takenSupps.some((s: any) => slotSupps.some(name =>
              s.supplement_name?.toLowerCase().includes(name.toLowerCase())
            ))) {
              slotStatus[slot.id] = { status: 'partial' };
            }
          }
          break;
        }
        case 'exercise': {
          const exerciseMatch = exercises.some((e: any) =>
            e.exercise_type === slot.details?.exercise_type ||
            (e.duration_minutes && e.duration_minutes >= (slot.details?.exercise_duration || 0) * 0.7)
          );
          if (exerciseMatch) {
            slotStatus[slot.id] = { status: 'done' };
          }
          break;
        }
        case 'water': {
          const waterCount = drinks
            .filter((d: any) => d.drink_type === 'water')
            .reduce((s: number, d: any) => s + (d.quantity_count || 0), 0);
          if (waterCount >= (blueprint.water_target_glasses || 8)) {
            slotStatus[slot.id] = { status: 'done' };
          }
          break;
        }
        case 'wake':
        case 'sleep':
        case 'work':
        case 'rest':
        case 'custom':
          // These need manual confirmation
          break;
      }

      // Default to pending
      if (!slotStatus[slot.id]) {
        slotStatus[slot.id] = { status: 'pending' };
      }
    }

    return slotStatus;
  }

  async getAutoData(date: string): Promise<AutoData> {
    const profileId = this.getProfileId();
    if (!profileId) return this.emptyAutoData();

    try {
      const [foods, drinks, supplements, exercises, healthLog] = await Promise.all([
        this.catService.getFoodEntries(date),
        this.catService.getDrinkEntries(date),
        this.catService.getSupplementEntries(date),
        this.catService.getExerciseEntries(date),
        this.catService.getHealthLogEntries(date),
      ]);

      // Try to get Samsung data
      let steps = 0;
      let sleepHours = 0;
      try {
        const { data: samsung } = await this.supabase
          .from('samsung_daily_activity')
          .select('step_count')
          .eq('profile_id', profileId)
          .eq('day_date', date)
          .maybeSingle();
        steps = samsung?.step_count || 0;
      } catch { /* non-critical */ }

      try {
        const { data: sleep } = await this.supabase
          .from('samsung_sleep')
          .select('duration_minutes')
          .eq('profile_id', profileId)
          .gte('start_time', `${date}T00:00:00`)
          .lte('start_time', `${date}T23:59:59`)
          .order('start_time', { ascending: false })
          .limit(1)
          .maybeSingle();
        sleepHours = sleep?.duration_minutes ? Math.round(sleep.duration_minutes / 60 * 10) / 10 : 0;
      } catch { /* non-critical */ }

      // Medication adherence
      let medsTaken = 0;
      let medsTotal = 0;
      try {
        const { data: meds } = await this.supabase
          .from('medication_adherence')
          .select('status')
          .eq('profile_id', profileId)
          .eq('adherence_date', date);
        medsTotal = meds?.length || 0;
        medsTaken = (meds || []).filter((m: any) => m.status === 'taken').length;
      } catch { /* non-critical */ }

      return {
        water_logged: drinks.filter((d: any) => d.drink_type === 'water').reduce((s: number, d: any) => s + (d.quantity_count || 0), 0),
        supplements_taken: supplements.filter((s: any) => s.taken).length,
        supplements_total: supplements.length,
        exercise_minutes: exercises.reduce((s: number, e: any) => s + (e.duration_minutes || 0), 0),
        calories_logged: Math.round(foods.reduce((s: number, f: any) => s + (f.calories || 0), 0)),
        protein_logged: Math.round(foods.reduce((s: number, f: any) => s + (f.protein_g || 0), 0)),
        steps,
        sleep_hours: sleepHours,
        medications_taken: medsTaken,
        medications_total: medsTotal,
        symptoms: healthLog.map((h: any) => h.symptom),
        diary_entries: foods.length + drinks.length,
      };
    } catch {
      return this.emptyAutoData();
    }
  }

  // ============================
  // AI Review
  // ============================

  async getLatestReview(): Promise<RoutineReview | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;
    const { data } = await this.supabase
      .from('routine_reviews')
      .select('*')
      .eq('profile_id', profileId)
      .order('review_date', { ascending: false })
      .limit(1)
      .maybeSingle();
    return data || null;
  }

  async generateReview(type: 'weekly' | 'monthly' = 'weekly'): Promise<RoutineReview> {
    const profileId = this.getProfileId();
    const userId = await this.getUserId();
    if (!profileId || !userId) throw new Error('No active profile');

    const { data, error } = await this.supabase
      .functions()
      .invoke('analyze-routine', {
        body: { profile_id: profileId, user_id: userId, review_type: type },
      });
    if (error) throw error;
    return data;
  }

  async getReviewHistory(): Promise<RoutineReview[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];
    const { data } = await this.supabase
      .from('routine_reviews')
      .select('*')
      .eq('profile_id', profileId)
      .order('review_date', { ascending: false })
      .limit(20);
    return data || [];
  }

  canGenerateReview(lastReview: RoutineReview | null): boolean {
    if (!lastReview) return true;
    const lastDate = new Date(lastReview.created_at);
    const daysSince = (Date.now() - lastDate.getTime()) / (1000 * 60 * 60 * 24);
    return daysSince >= 6; // Allow once per week
  }

  // ============================
  // AI Blueprint Generation
  // ============================

  async generateBlueprint(): Promise<any> {
    const profileId = this.getProfileId();
    const userId = await this.getUserId();
    if (!profileId || !userId) throw new Error('No active profile');

    const { data, error } = await this.supabase
      .functions()
      .invoke('generate-routine-blueprint', {
        body: { profile_id: profileId, user_id: userId },
      });
    if (error) throw error;
    return data;
  }

  // ============================
  // Apply optimization to blueprint
  // ============================

  async applyOptimization(blueprint: Blueprint, optimization: any): Promise<Blueprint> {
    const slots = [...blueprint.time_slots];

    if (optimization.category === 'supplement_timing' && optimization.move_supplement) {
      // Find and move supplement to new time
      const suppName = optimization.move_supplement.toLowerCase();
      for (const slot of slots) {
        if (slot.category === 'supplement' && slot.details?.supplements) {
          const idx = slot.details.supplements.findIndex(
            (s: string) => s.toLowerCase().includes(suppName)
          );
          if (idx >= 0) {
            slot.details.supplements.splice(idx, 1);
            // Find target slot or create one
            const targetSlot = slots.find(s =>
              s.time === optimization.target_time && s.category === 'supplement'
            );
            if (targetSlot && targetSlot.details?.supplements) {
              targetSlot.details.supplements.push(optimization.move_supplement);
            } else {
              // Add to nearest meal slot
              const nearestMeal = slots.find(s =>
                s.time === optimization.target_time && s.category === 'meal'
              );
              if (nearestMeal) {
                if (!nearestMeal.details) nearestMeal.details = {};
                if (!nearestMeal.details.supplements) nearestMeal.details.supplements = [];
                nearestMeal.details.supplements.push(optimization.move_supplement);
              }
            }
          }
        }
      }
    }

    if (optimization.target_time && optimization.slot_id) {
      // Move a specific slot to new time
      const slot = slots.find(s => s.id === optimization.slot_id);
      if (slot) {
        slot.time = optimization.target_time;
      }
    }

    const sorted = slots.sort((a, b) => a.time.localeCompare(b.time));
    return this.updateBlueprint(blueprint.id, { time_slots: sorted });
  }

  // ============================
  // Analytics
  // ============================

  async getAdherenceTrend(days = 14): Promise<{ date: string; adherence: number }[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];
    const startDate = new Date();
    startDate.setDate(startDate.getDate() - days);
    const { data } = await this.supabase
      .from('routine_checkin')
      .select('checkin_date, overall_adherence')
      .eq('profile_id', profileId)
      .gte('checkin_date', startDate.toISOString().split('T')[0])
      .order('checkin_date', { ascending: true });
    return (data || []).map((d: any) => ({ date: d.checkin_date, adherence: d.overall_adherence || 0 }));
  }

  // ============================
  // Helpers
  // ============================

  private inferMealSlot(hour: number): string {
    if (hour >= 5 && hour < 11) return 'breakfast';
    if (hour >= 11 && hour < 15) return 'lunch';
    if (hour >= 15 && hour < 18) return 'snack';
    return 'dinner';
  }

  private emptyAutoData(): AutoData {
    return {
      water_logged: 0, supplements_taken: 0, supplements_total: 0,
      exercise_minutes: 0, calories_logged: 0, protein_logged: 0,
      steps: 0, sleep_hours: 0, medications_taken: 0, medications_total: 0,
      symptoms: [], diary_entries: 0,
    };
  }

  generateSlotId(): string {
    return 'slot_' + crypto.randomUUID().slice(0, 8);
  }

  // ============================
  // Cross-sync: Routine → Checklist + Medication Adherence
  // ============================

  private _crossSyncInProgress = false;

  private async crossSyncFromRoutine(
    slotStatus: Record<string, SlotStatus>,
    date: string,
  ): Promise<void> {
    if (this._crossSyncInProgress) return;
    this._crossSyncInProgress = true;
    try {
      const profileId = this.getProfileId();
      if (!profileId) return;

      // 1. Get the active blueprint to know slot categories
      const blueprint = await this.getActiveBlueprint();
      if (!blueprint?.time_slots?.length) return;

      // Find completed supplement/exercise slots
      const completedSlots = blueprint.time_slots.filter(slot =>
        slotStatus[slot.id]?.status === 'done' &&
        (slot.category === 'supplement' || slot.category === 'exercise')
      );
      if (completedSlots.length === 0) return;

      // 2. Cross-sync supplement slots → medication adherence
      for (const slot of completedSlots) {
        if (slot.category === 'supplement' && slot.details?.supplements?.length) {
          for (const suppName of slot.details.supplements) {
            await this.crossSyncSupplementToAdherence(suppName, date).catch(() => {});
          }
        }
      }

      // 3. Cross-sync to checklist (lazy-load to avoid circular DI)
      const { ChecklistService } = await import('./checklist.service');
      const checklistService = this.injector.get(ChecklistService);

      const userId = await this.getUserId();
      if (!userId) return;

      // Get today's checklist items
      const { data: checklistItems } = await this.supabase.client
        .from('checklist_items')
        .select('id, title, category, is_active')
        .eq('profile_id', profileId)
        .eq('is_active', true);
      if (!checklistItems?.length) return;

      // Get today's status
      const { data: dailyStatus } = await this.supabase.client
        .from('checklist_daily')
        .select('item_id, is_completed')
        .eq('profile_id', profileId)
        .eq('date', date);
      const completedIds = new Set((dailyStatus || []).filter(d => d.is_completed).map(d => d.item_id));

      for (const slot of completedSlots) {
        for (const item of checklistItems) {
          if (completedIds.has(item.id)) continue; // already done

          let match = false;
          if (slot.category === 'supplement' && (item.category === 'medication' || item.category === 'supplement')) {
            const slotSupps: string[] = slot.details?.supplements || [slot.label];
            const titleLower = item.title.toLowerCase();
            match = slotSupps.some(name =>
              titleLower.includes(name.toLowerCase()) || name.toLowerCase().includes(titleLower)
            );
          } else if (slot.category === 'exercise' && item.category === 'exercise') {
            match = true;
          }

          if (match) {
            await this.supabase.client
              .from('checklist_daily')
              .upsert({
                user_id: userId,
                profile_id: profileId,
                item_id: item.id,
                date,
                is_completed: true,
                completed_at: new Date().toISOString(),
              }, { onConflict: 'item_id,date' });
            completedIds.add(item.id);
            console.log(`[RoutineService] Cross-synced checklist item: ${item.title}`);
          }
        }
      }
    } finally {
      this._crossSyncInProgress = false;
    }
  }

  private async crossSyncSupplementToAdherence(suppName: string, date: string): Promise<void> {
    const profileId = this.getProfileId();
    const userId = await this.getUserId();
    if (!profileId || !userId) return;

    // Find matching medication in medications_tracker
    const { data: meds } = await this.supabase.client
      .from('medications_tracker')
      .select('id, medication_name')
      .eq('user_id', userId)
      .eq('status', 'current');
    if (!meds?.length) return;

    const nameLower = suppName.toLowerCase();
    const matchedMed = meds.find(m => {
      const medLower = m.medication_name.toLowerCase();
      return nameLower.includes(medLower) || medLower.includes(nameLower);
    });

    if (matchedMed) {
      await this.adherenceService.logAdherence(matchedMed.id, date, 'taken', { source: 'routine_checkin' as any });
    }
  }
}
