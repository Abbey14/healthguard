// ============================
// Routine Auto-Log Service
// Converts routine blueprint slots into diary entries automatically
// "Set your routine once, diary fills itself every day"
// ============================

import { Injectable, inject, Injector } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { RoutineService, Blueprint, TimeSlot, AutoLogEntry } from './routine.service';

export interface AutoLogResult {
  logged: number;
  skipped: number;
  entries_created: number;
}

@Injectable({ providedIn: 'root' })
export class RoutineAutoLogService {

  private supabase = inject(SupabaseService);
  private profileService = inject(HealthProfileService);
  private routineService = inject(RoutineService);
  private injector = inject(Injector);

  private _processing = false;

  private getProfileId(): string {
    return this.profileService.activeProfileId() || '';
  }

  // ============================
  // Main: Process all due auto-log slots for today
  // ============================

  async processAutoLogForToday(profileId?: string): Promise<AutoLogResult> {
    if (this._processing) return { logged: 0, skipped: 0, entries_created: 0 };
    this._processing = true;

    try {
      const pid = profileId || this.getProfileId();
      if (!pid) return { logged: 0, skipped: 0, entries_created: 0 };

      const now = new Date();
      const today = now.toISOString().split('T')[0];
      const currentTime = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

      // 1. Get active blueprint
      const blueprint = await this.routineService.getActiveBlueprint();
      if (!blueprint?.time_slots?.length) return { logged: 0, skipped: 0, entries_created: 0 };

      // 2. Get already-logged slots for today
      const alreadyLogged = await this.getAlreadyLoggedSlots(pid, today);
      const loggedSlotIds = new Set(alreadyLogged.map(l => l.slot_id));

      // 3. Filter to slots that are due and not yet logged
      const slotsToProcess = blueprint.time_slots.filter(slot =>
        slot.is_auto_log &&
        slot.auto_log_config?.diary_entries?.length &&
        slot.time <= currentTime &&
        !loggedSlotIds.has(slot.id)
      );

      let logged = 0;
      let skipped = 0;
      let entries_created = 0;

      for (const slot of slotsToProcess) {
        const result = await this.processSlot(pid, blueprint.id, slot, today);
        if (result.status === 'logged') {
          logged++;
          entries_created += result.entries;
        } else {
          skipped++;
        }
      }

      return { logged, skipped, entries_created };
    } catch (err) {
      console.warn('[RoutineAutoLog] processAutoLogForToday error:', err);
      return { logged: 0, skipped: 0, entries_created: 0 };
    } finally {
      this._processing = false;
    }
  }

  // ============================
  // Process a single slot
  // ============================

  private async processSlot(
    profileId: string,
    blueprintId: string,
    slot: TimeSlot,
    date: string,
  ): Promise<{ status: 'logged' | 'skipped'; entries: number }> {
    const createdEntries: { table: string; entry_id: string }[] = [];

    for (const entry of (slot.auto_log_config?.diary_entries || [])) {
      try {
        // Check for duplicate
        const isDuplicate = await this.checkDuplicate(profileId, date, entry, slot.time);
        if (isDuplicate) continue;

        let entryId: string | null = null;

        switch (entry.type) {
          case 'food':
            entryId = await this.createFoodEntry(profileId, date, slot.time, entry);
            break;
          case 'supplement':
            entryId = await this.createSupplementEntry(profileId, date, slot.time, entry);
            if (entry.medication_id && entry.auto_mark_taken) {
              await this.markMedicationTaken(profileId, entry.medication_id, date, slot.time);
            }
            break;
          case 'drink':
            entryId = await this.createDrinkEntry(profileId, date, slot.time, entry);
            break;
          case 'exercise':
            entryId = await this.createExerciseEntry(profileId, date, slot.time, entry);
            break;
        }

        if (entryId) {
          createdEntries.push({
            table: entry.type === 'supplement' ? 'diary_supplement_entries' : `diary_${entry.type}_entries`,
            entry_id: entryId,
          });
        }
      } catch (err) {
        console.warn(`[RoutineAutoLog] Failed for slot ${slot.id} entry:`, err);
      }
    }

    // Record in routine_auto_log
    try {
      await this.supabase.from('routine_auto_log').insert({
        profile_id: profileId,
        blueprint_id: blueprintId,
        slot_id: slot.id,
        log_date: date,
        created_entries: createdEntries,
        status: createdEntries.length > 0 ? 'logged' : 'skipped',
      });
    } catch (err: any) {
      console.warn('[RoutineAutoLog] Insert tracking error:', err);
    }

    // Also mark routine check-in slot as done (fire-and-forget)
    this.markRoutineSlotDone(profileId, slot.id, date).catch(() => {});

    return {
      status: createdEntries.length > 0 ? 'logged' : 'skipped',
      entries: createdEntries.length,
    };
  }

  // ============================
  // Entry Creators
  // ============================

  private async createFoodEntry(profileId: string, date: string, time: string, entry: AutoLogEntry): Promise<string | null> {
    const { data, error } = await this.supabase.from('diary_food_entries').insert({
      profile_id: profileId,
      entry_date: date,
      food_name: entry.name,
      meal_slot: entry.meal_slot || this.inferMealSlot(time),
      calories: entry.nutrition?.calories || null,
      protein_g: entry.nutrition?.protein_g || null,
      carbs_g: entry.nutrition?.carbs_g || null,
      fat_g: entry.nutrition?.fat_g || null,
      fiber_g: entry.nutrition?.fiber_g || null,
      sugar_g: entry.nutrition?.sugar_g || null,
      sodium_mg: entry.nutrition?.sodium_mg || null,
      custom_meal_id: entry.custom_meal_id || null,
      logged_at: `${date}T${time}:00`,
      source: 'routine_auto',
    }).select('id').single();

    if (error) { console.warn('[RoutineAutoLog] createFoodEntry error:', error); return null; }
    return data?.id || null;
  }

  private async createSupplementEntry(profileId: string, date: string, time: string, entry: AutoLogEntry): Promise<string | null> {
    const hour = parseInt(time.split(':')[0], 10);
    const timeOfDay = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : hour < 21 ? 'evening' : 'night';

    const { data, error } = await this.supabase.from('diary_supplement_entries').upsert({
      profile_id: profileId,
      entry_date: date,
      supplement_name: entry.name,
      dosage: entry.dosage || null,
      time_of_day: timeOfDay,
      taken: true,
      logged_at: `${date}T${time}:00`,
      source: 'routine_auto',
    }, { onConflict: 'profile_id,entry_date,supplement_name,time_of_day' }).select('id').single();

    if (error) { console.warn('[RoutineAutoLog] createSupplementEntry error:', error); return null; }
    return data?.id || null;
  }

  private async markMedicationTaken(profileId: string, medicationId: string, date: string, time: string): Promise<void> {
    // Check if already marked today
    const { data: existing } = await this.supabase
      .from('medication_adherence')
      .select('id')
      .eq('profile_id', profileId)
      .eq('medication_id', medicationId)
      .eq('date', date)
      .limit(1);

    if (existing?.length) return; // already tracked

    const { data: session } = await this.supabase.getSession();
    const userId = session.session?.user?.id;
    if (!userId) return;

    await this.supabase.client.from('medication_adherence').upsert({
      user_id: userId,
      profile_id: profileId,
      medication_id: medicationId,
      date,
      slot: 'default',
      status: 'taken',
      taken_at: `${date}T${time}:00`,
      source: 'routine_auto',
    }, { onConflict: 'medication_id,date,slot' });
  }

  private async createDrinkEntry(profileId: string, date: string, time: string, entry: AutoLogEntry): Promise<string | null> {
    const isWater = entry.name.toLowerCase() === 'water';
    const { data, error } = await this.supabase.from('diary_drink_entries').insert({
      profile_id: profileId,
      entry_date: date,
      drink_type: isWater ? 'water' : 'other',
      drink_name: entry.name,
      quantity_ml: entry.quantity_ml || 250,
      quantity_count: entry.glasses || 1,
      quantity_unit: 'glass',
      logged_at: `${date}T${time}:00`,
      source: 'routine_auto',
    }).select('id').single();

    if (error) { console.warn('[RoutineAutoLog] createDrinkEntry error:', error); return null; }
    return data?.id || null;
  }

  private async createExerciseEntry(profileId: string, date: string, time: string, entry: AutoLogEntry): Promise<string | null> {
    const { data, error } = await this.supabase.from('diary_exercise_entries').insert({
      profile_id: profileId,
      entry_date: date,
      exercise_type: entry.name.toLowerCase().replace(/\s+/g, '_'),
      exercise_name: entry.name,
      duration_minutes: entry.duration_minutes || null,
      intensity: entry.intensity || 'moderate',
      calories_burned: entry.calories_burned || null,
      logged_at: `${date}T${time}:00`,
      source: 'routine_auto',
    }).select('id').single();

    if (error) { console.warn('[RoutineAutoLog] createExerciseEntry error:', error); return null; }
    return data?.id || null;
  }

  // ============================
  // Duplicate Detection
  // ============================

  private async checkDuplicate(profileId: string, date: string, entry: AutoLogEntry, time: string): Promise<boolean> {
    switch (entry.type) {
      case 'food': {
        const { data } = await this.supabase.from('diary_food_entries')
          .select('id')
          .eq('profile_id', profileId)
          .eq('entry_date', date)
          .ilike('food_name', `%${entry.name.split(' ')[0]}%`)
          .eq('meal_slot', entry.meal_slot || this.inferMealSlot(time))
          .limit(1);
        return (data?.length || 0) > 0;
      }
      case 'supplement': {
        if (entry.medication_id) {
          const { data } = await this.supabase
            .from('medication_adherence')
            .select('id')
            .eq('profile_id', profileId)
            .eq('medication_id', entry.medication_id)
            .eq('date', date)
            .limit(1);
          return (data?.length || 0) > 0;
        }
        const { data } = await this.supabase.from('diary_supplement_entries')
          .select('id')
          .eq('profile_id', profileId)
          .eq('entry_date', date)
          .ilike('supplement_name', `%${entry.name.split(' ')[0]}%`)
          .limit(1);
        return (data?.length || 0) > 0;
      }
      case 'drink': {
        // Water always adds (no duplicate check)
        if (entry.name.toLowerCase() === 'water') return false;
        const { data } = await this.supabase.from('diary_drink_entries')
          .select('id')
          .eq('profile_id', profileId)
          .eq('entry_date', date)
          .ilike('drink_name', `%${entry.name}%`)
          .limit(1);
        return (data?.length || 0) > 0;
      }
      case 'exercise': {
        const { data } = await this.supabase.from('diary_exercise_entries')
          .select('id')
          .eq('profile_id', profileId)
          .eq('entry_date', date)
          .ilike('exercise_name', `%${entry.name.split(' ')[0]}%`)
          .limit(1);
        return (data?.length || 0) > 0;
      }
    }
    return false;
  }

  // ============================
  // Skip / Undo
  // ============================

  async skipSlotToday(profileId: string, blueprintId: string, slotId: string): Promise<void> {
    const today = new Date().toISOString().split('T')[0];
    await this.supabase.from('routine_auto_log').upsert({
      profile_id: profileId,
      blueprint_id: blueprintId,
      slot_id: slotId,
      log_date: today,
      status: 'skipped',
      created_entries: [],
    }, { onConflict: 'profile_id,slot_id,log_date' });
  }

  async undoAutoLog(profileId: string, slotId: string, date: string): Promise<void> {
    // Get the auto-log record
    const { data: record } = await this.supabase
      .from('routine_auto_log')
      .select('id, created_entries')
      .eq('profile_id', profileId)
      .eq('slot_id', slotId)
      .eq('log_date', date)
      .maybeSingle();

    if (!record) return;

    // Delete created diary entries
    const entries: { table: string; entry_id: string }[] = record.created_entries || [];
    for (const entry of entries) {
      try {
        await this.supabase.from(entry.table).delete().eq('id', entry.entry_id);
      } catch { /* ignore delete errors for individual entries */ }
    }

    // Mark as undone
    await this.supabase
      .from('routine_auto_log')
      .update({ status: 'undone' })
      .eq('id', record.id);
  }

  async disableAutoLogForSlot(blueprintId: string, slotId: string): Promise<void> {
    const blueprint = await this.routineService.getActiveBlueprint();
    if (!blueprint) return;
    const updatedSlots = blueprint.time_slots.map(s =>
      s.id === slotId ? { ...s, is_auto_log: false } : s
    );
    await this.routineService.updateBlueprint(blueprintId, { time_slots: updatedSlots });
  }

  // ============================
  // Helpers
  // ============================

  private async getAlreadyLoggedSlots(profileId: string, date: string): Promise<{ slot_id: string; status: string }[]> {
    const { data } = await this.supabase
      .from('routine_auto_log')
      .select('slot_id, status')
      .eq('profile_id', profileId)
      .eq('log_date', date);
    return data || [];
  }

  private async markRoutineSlotDone(profileId: string, slotId: string, date: string): Promise<void> {
    // Update existing check-in if exists
    const { data: checkin } = await this.supabase
      .from('routine_checkin')
      .select('id, slot_status')
      .eq('profile_id', profileId)
      .eq('checkin_date', date)
      .maybeSingle();

    if (checkin) {
      const slotStatus = checkin.slot_status || {};
      if (!slotStatus[slotId] || slotStatus[slotId].status === 'pending') {
        slotStatus[slotId] = { status: 'done', notes: 'Auto-logged from routine' };
        await this.supabase
          .from('routine_checkin')
          .update({ slot_status: slotStatus, updated_at: new Date().toISOString() })
          .eq('id', checkin.id);
      }
    }
  }

  private inferMealSlot(time: string): string {
    const hour = parseInt(time.split(':')[0], 10);
    if (hour >= 5 && hour < 11) return 'breakfast';
    if (hour >= 11 && hour < 15) return 'lunch';
    if (hour >= 15 && hour < 18) return 'snack';
    if (hour >= 18 && hour <= 23) return 'dinner';
    return 'snack';
  }

  // ============================
  // Get today's auto-log status
  // ============================

  async getTodayAutoLogStatus(profileId: string): Promise<{ slot_id: string; status: string; created_entries: any[] }[]> {
    const today = new Date().toISOString().split('T')[0];
    const { data } = await this.supabase
      .from('routine_auto_log')
      .select('slot_id, status, created_entries')
      .eq('profile_id', profileId)
      .eq('log_date', today);
    return data || [];
  }
}
