import { Injectable, Injector } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { todayIST } from '../../shared/utils/date.utils';
import {
  MedicationRecord,
  MedicationInteraction,
  InteractionCheckResult,
  MedicationStatus,
} from '../models/medication.model';
import { MedicationTip, TIMING_BASED_TIPS } from '../models/medication-tip.model';
import { Medicine, SaltInteractionResult, DuplicateSaltWarning, formatComposition, formatLabEffects } from '../models/medicine.model';
import { MedicinesDatabaseService } from './medicines-database.service';

export interface MedicationFilters {
  status?: MedicationStatus | 'all';
  medicationType?: string;
  category?: string;
}

@Injectable({ providedIn: 'root' })
export class MedicationsService {
  constructor(
    private supabase: SupabaseService,
    private medicinesDb: MedicinesDatabaseService,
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
  // CRUD Operations
  // ============================

  async loadMedications(filters?: MedicationFilters): Promise<MedicationRecord[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    let query = this.supabase
      .from('medications_tracker')
      .select('*, medicines(*)')
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (filters?.status && filters.status !== 'all') {
      query = query.eq('status', filters.status);
    }
    if (filters?.medicationType && filters.medicationType !== 'all') {
      query = query.eq('medication_type', filters.medicationType);
    }
    if (filters?.category && filters.category !== 'all') {
      query = query.eq('category', filters.category);
    }

    const { data, error } = await query.order('created_at', { ascending: false });

    if (error) {
      console.error('[MedicationsService] loadMedications error:', error.message);
      throw error;
    }
    return (data ?? []).map(this.parseRecord);
  }

  async loadCurrentMedications(): Promise<MedicationRecord[]> {
    return this.loadMedications({ status: 'current' });
  }

  async loadMedicationHistory(): Promise<MedicationRecord[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('medications_tracker')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .in('status', ['completed', 'discontinued', 'paused'])
      .order('end_date', { ascending: false, nullsFirst: false });

    if (error) {
      console.error('[MedicationsService] loadHistory error:', error.message);
      throw error;
    }
    return (data ?? []).map(this.parseRecord);
  }

  async addMedication(med: Partial<MedicationRecord>): Promise<MedicationRecord> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const insertData = {
      user_id: userId,
      profile_id: profileId,
      medication_name: med.medication_name,
      generic_name: med.generic_name || null,
      medication_type: med.medication_type || 'medication',
      category: med.category || 'other',
      dosage: med.dosage || null,
      frequency: med.frequency || null,
      route: med.route || 'oral',
      timing_instructions: med.timing_instructions || null,
      status: med.status || 'current',
      start_date: med.start_date || todayIST(),
      end_date: med.end_date || null,
      prescribed_by_doctor: med.prescribed_by_doctor ?? false,
      prescribing_doctor_name: med.prescribing_doctor_name || null,
      reason_purpose: med.reason_purpose || null,
      related_condition: med.related_condition || null,
      side_effects: med.side_effects ?? [],
      notes: med.notes || null,
      source: med.source || 'manual',
      source_conversation_id: med.source_conversation_id || null,
      medicine_id: med.medicine_id || null,
    };

    const { data, error } = await this.supabase
      .from('medications_tracker')
      .insert(insertData)
      .select()
      .single();

    if (error) {
      console.error('[MedicationsService] addMedication error:', error.message);
      throw error;
    }
    return this.parseRecord(data);
  }

  async updateMedication(id: string, updates: Partial<MedicationRecord>): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    // Only allow safe updates
    const safeUpdates: Record<string, unknown> = {};
    const allowedFields = [
      'medication_name', 'generic_name', 'medication_type', 'category',
      'dosage', 'frequency', 'route', 'timing_instructions',
      'status', 'start_date', 'end_date',
      'prescribed_by_doctor', 'prescribing_doctor_name',
      'reason_purpose', 'related_condition', 'discontinuation_reason',
      'side_effects', 'effectiveness_rating', 'notes',
      'medicine_id',
    ];

    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        safeUpdates[key] = value;
      }
    }

    const { error } = await this.supabase
      .from('medications_tracker')
      .update(safeUpdates)
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[MedicationsService] updateMedication error:', error.message);
      throw error;
    }
  }

  async discontinueMedication(id: string, reason: string, endDate?: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('medications_tracker')
      .update({
        status: 'discontinued',
        discontinuation_reason: reason,
        end_date: endDate || todayIST(),
      })
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[MedicationsService] discontinueMedication error:', error.message);
      throw error;
    }

    // Sync routine: remove discontinued medication from auto-log slots (fire-and-forget)
    this.onMedicationRemoved(id).catch(() => {});
  }

  async pauseMedication(id: string): Promise<void> {
    await this.updateMedication(id, { status: 'paused' as MedicationStatus });
  }

  async resumeMedication(id: string): Promise<void> {
    await this.updateMedication(id, { status: 'current' as MedicationStatus });
  }

  async deleteMedication(id: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('medications_tracker')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[MedicationsService] deleteMedication error:', error.message);
      throw error;
    }

    // Sync routine: remove deleted medication from auto-log slots (fire-and-forget)
    this.onMedicationRemoved(id).catch(() => {});
  }

  // ============================
  // Routine Auto-Log Sync
  // ============================

  async onMedicationRemoved(medicationId: string): Promise<void> {
    try {
      // Lazy import to avoid circular dependency
      const { RoutineService } = await import('./routine.service');
      const routineService = this.injector.get(RoutineService);

      const blueprint = await routineService.getActiveBlueprint();
      if (!blueprint?.time_slots) return;

      let updated = false;
      const updatedSlots = blueprint.time_slots.map(slot => {
        if (!slot.auto_log_config?.diary_entries) return slot;

        const hasRemovedMed = slot.auto_log_config.diary_entries.some(
          (e: any) => e.type === 'supplement' && e.medication_id === medicationId
        );

        if (hasRemovedMed) {
          updated = true;
          const filtered = slot.auto_log_config.diary_entries.filter(
            (e: any) => !(e.type === 'supplement' && e.medication_id === medicationId)
          );
          return {
            ...slot,
            auto_log_config: { ...slot.auto_log_config, diary_entries: filtered },
            is_auto_log: filtered.length > 0 ? slot.is_auto_log : false,
          };
        }
        return slot;
      });

      if (updated) {
        await routineService.updateBlueprint(blueprint.id, { time_slots: updatedSlots });
        console.log('[MedicationsService] Routine updated — removed discontinued medication from auto-log');
      }
    } catch (err) {
      console.warn('[MedicationsService] onMedicationRemoved failed:', err);
    }
  }

  // ============================
  // Interaction Checking
  // ============================

  async checkInteractions(medications: MedicationRecord[]): Promise<InteractionCheckResult[]> {
    if (medications.length < 2) return [];

    // Load all interactions from the reference table
    const { data: allInteractions, error } = await this.supabase
      .from('medication_interactions')
      .select('*');

    if (error || !allInteractions) {
      console.error('[MedicationsService] loadInteractions error:', error?.message);
      return [];
    }

    const results: InteractionCheckResult[] = [];

    // Check each pair of current medications
    for (let i = 0; i < medications.length; i++) {
      for (let j = i + 1; j < medications.length; j++) {
        const med1 = medications[i].medication_name.toLowerCase();
        const med1Generic = medications[i].generic_name?.toLowerCase() ?? '';
        const med2 = medications[j].medication_name.toLowerCase();
        const med2Generic = medications[j].generic_name?.toLowerCase() ?? '';

        for (const interaction of allInteractions) {
          const intA = interaction.medication_a.toLowerCase();
          const intB = interaction.medication_b.toLowerCase();

          // Check if this interaction applies to the pair (in either direction)
          const matchForward =
            (med1.includes(intA) || med1Generic.includes(intA)) &&
            (med2.includes(intB) || med2Generic.includes(intB));

          const matchReverse =
            (med1.includes(intB) || med1Generic.includes(intB)) &&
            (med2.includes(intA) || med2Generic.includes(intA));

          if (matchForward || matchReverse) {
            results.push({
              medication1: medications[i].medication_name,
              medication2: medications[j].medication_name,
              interaction,
            });
          }
        }
      }
    }

    // Sort by severity (most severe first)
    const severityOrder: Record<string, number> = {
      contraindicated: 0,
      severe: 1,
      moderate: 2,
      mild: 3,
    };
    results.sort((a, b) =>
      (severityOrder[a.interaction.severity] ?? 4) - (severityOrder[b.interaction.severity] ?? 4)
    );

    return results;
  }

  async checkNewMedicationInteractions(
    newMedName: string,
    existingMeds: MedicationRecord[],
  ): Promise<InteractionCheckResult[]> {
    // Create a temporary record for the new med
    const tempRecord: MedicationRecord = {
      user_id: '',
      medication_name: newMedName,
      medication_type: 'medication',
      category: 'other',
      route: 'oral',
      status: 'current',
      prescribed_by_doctor: false,
      side_effects: [],
      source: 'manual',
    };

    const allMeds = [...existingMeds, tempRecord];
    const allResults = await this.checkInteractions(allMeds);

    // Filter to only interactions involving the new medication
    return allResults.filter(
      r => r.medication1 === newMedName || r.medication2 === newMedName
    );
  }

  // ============================
  // Salt-Level Interaction Checking
  // ============================

  /**
   * Run BOTH traditional brand-level interaction checks AND salt-level
   * interaction checks from the medicines database. Returns merged results.
   */
  async checkAllInteractions(medications: MedicationRecord[]): Promise<{
    brandInteractions: InteractionCheckResult[];
    saltInteractions: SaltInteractionResult[];
    duplicateSalts: DuplicateSaltWarning[];
  }> {
    const current = medications.filter(m => m.status === 'current');

    // Brand-level interactions (existing logic)
    const brandInteractions = current.length >= 2
      ? await this.checkInteractions(current)
      : [];

    // Salt-level interactions from medicines database
    const medsWithMedicineId = current.filter(m => m.medicine_id);
    let saltInteractions: SaltInteractionResult[] = [];
    let duplicateSalts: DuplicateSaltWarning[] = [];

    if (medsWithMedicineId.length > 0) {
      const ids = medsWithMedicineId.map(m => m.medicine_id!);
      const medicineMap = await this.medicinesDb.getMedicinesForIds(ids);

      duplicateSalts = this.medicinesDb.checkDuplicateSalts(current, medicineMap);
      saltInteractions = this.medicinesDb.checkSaltInteractions(current, medicineMap);
    }

    return { brandInteractions, saltInteractions, duplicateSalts };
  }

  // ============================
  // Context Building (for AI Doctor)
  // ============================

  async buildMedicationsContext(): Promise<string> {
    try {
      const meds = await this.loadCurrentMedications();
      if (meds.length === 0) return 'CURRENT MEDICATIONS: None';

      // Fetch medicine database entries for linked medications
      const medsWithId = meds.filter(m => m.medicine_id);
      const medicineMap = medsWithId.length > 0
        ? await this.medicinesDb.getMedicinesForIds(medsWithId.map(m => m.medicine_id!))
        : new Map<string, Medicine>();

      // Build per-medication lines with salt-level detail
      const lines = meds.map(m => {
        const medicine = m.medicine_id ? medicineMap.get(m.medicine_id) : null;

        let line = `- ${m.medication_name}`;

        // Salt-level composition (more useful than generic_name)
        if (medicine?.generic_composition?.length) {
          const salts = medicine.generic_composition
            .map(c => `${c.salt} ${c.strength}`)
            .join(' + ');
          line += ` (${salts})`;
        } else if (m.generic_name) {
          line += ` (${m.generic_name})`;
        }

        if (m.dosage) line += ` ${m.dosage}`;
        if (m.frequency) line += ` ${m.frequency}`;
        if (m.timing_instructions) line += ` [${m.timing_instructions}]`;

        // Drug class
        if (medicine?.drug_class) {
          line += ` {${medicine.drug_class}}`;
        }

        if (m.reason_purpose) line += ` — for ${m.reason_purpose}`;
        if (m.prescribed_by_doctor) line += ' [prescribed]';
        else line += ' [self-medication]';

        // Known serious side effects
        if (medicine?.serious_side_effects?.length) {
          line += `\n  ⚠ Serious side effects: ${medicine.serious_side_effects.join(', ')}`;
        }

        // Lab effects per medication
        if (medicine?.lab_effects && Object.keys(medicine.lab_effects).length > 0) {
          const effects = formatLabEffects(medicine.lab_effects);
          line += `\n  Lab effects: ${effects.join(', ')}`;
        }

        return line;
      });

      let context = `CURRENT MEDICATIONS:\n${lines.join('\n')}`;

      // Aggregate DUPLICATE SALT WARNINGS
      const duplicates = this.medicinesDb.checkDuplicateSalts(meds, medicineMap);
      if (duplicates.length > 0) {
        context += '\n\nDUPLICATE SALT WARNINGS:';
        for (const dup of duplicates) {
          context += `\n- ⚠ ${dup.salt} found in MULTIPLE medications: ${dup.found_in.join(', ')} — risk of double-dosing`;
        }
      }

      // Aggregate MEDICATION LAB EFFECTS SUMMARY
      const allLabEffects = new Map<string, { effect: string; sources: string[] }>();
      for (const med of meds) {
        const medicine = med.medicine_id ? medicineMap.get(med.medicine_id) : null;
        if (medicine?.lab_effects) {
          for (const [test, effect] of Object.entries(medicine.lab_effects)) {
            const key = `${test}|${effect}`;
            if (!allLabEffects.has(key)) {
              allLabEffects.set(key, { effect, sources: [] });
            }
            allLabEffects.get(key)!.sources.push(med.medication_name);
          }
        }
      }

      if (allLabEffects.size > 0) {
        context += '\n\nMEDICATION LAB EFFECTS SUMMARY:';
        for (const [key, info] of allLabEffects) {
          const test = key.split('|')[0];
          context += `\n- ${test}: ${info.effect} (due to ${info.sources.join(', ')})`;
        }
      }

      // Salt-level interactions
      const saltInteractions = this.medicinesDb.checkSaltInteractions(meds, medicineMap);
      if (saltInteractions.length > 0) {
        context += '\n\nKNOWN DRUG INTERACTIONS:';
        for (const interaction of saltInteractions) {
          context += `\n- [${interaction.severity.toUpperCase()}] ${interaction.medications.join(' + ')}: ${interaction.description}`;
        }
      }

      return context;
    } catch (err) {
      console.warn('[MedicationsService] buildContext error:', err);
      return 'CURRENT MEDICATIONS: Unable to load';
    }
  }

  // ============================
  // Schedule Generation
  // ============================

  generateSchedule(medications: MedicationRecord[]): Record<string, MedicationRecord[]> {
    const schedule: Record<string, MedicationRecord[]> = {
      'Morning (Empty Stomach)': [],
      'Morning (With Breakfast)': [],
      'Afternoon (With Lunch)': [],
      'Evening': [],
      'Night (With Dinner)': [],
      'Bedtime': [],
      'As Needed': [],
      'Other': [],
    };

    for (const med of medications) {
      if (med.status !== 'current') continue;

      const timing = (med.timing_instructions ?? '').toLowerCase();
      const freq = (med.frequency ?? '').toLowerCase();

      // Categorize by timing
      if (timing.includes('empty stomach') || timing.includes('before meals')) {
        schedule['Morning (Empty Stomach)'].push(med);
        if (freq.includes('twice') || freq.includes('thrice') || freq.includes('three')) {
          schedule['Evening'].push(med);
        }
        if (freq.includes('thrice') || freq.includes('three')) {
          schedule['Afternoon (With Lunch)'].push(med);
        }
      } else if (timing.includes('morning')) {
        schedule['Morning (With Breakfast)'].push(med);
      } else if (timing.includes('bedtime') || timing.includes('night')) {
        schedule['Bedtime'].push(med);
      } else if (timing.includes('after meals') || timing.includes('with food')) {
        // Distribute based on frequency
        schedule['Morning (With Breakfast)'].push(med);
        if (freq.includes('twice') || freq.includes('thrice') || freq.includes('three') || freq.includes('four')) {
          schedule['Night (With Dinner)'].push(med);
        }
        if (freq.includes('thrice') || freq.includes('three') || freq.includes('four')) {
          schedule['Afternoon (With Lunch)'].push(med);
        }
      } else if (freq.includes('as needed')) {
        schedule['As Needed'].push(med);
      } else if (freq.includes('once')) {
        schedule['Morning (With Breakfast)'].push(med);
      } else if (freq.includes('twice')) {
        schedule['Morning (With Breakfast)'].push(med);
        schedule['Night (With Dinner)'].push(med);
      } else if (freq.includes('thrice') || freq.includes('three')) {
        schedule['Morning (With Breakfast)'].push(med);
        schedule['Afternoon (With Lunch)'].push(med);
        schedule['Night (With Dinner)'].push(med);
      } else {
        schedule['Other'].push(med);
      }
    }

    return schedule;
  }

  // ============================
  // Medication Tips
  // ============================

  async loadAllTips(): Promise<MedicationTip[]> {
    const { data, error } = await this.supabase
      .from('medication_tips')
      .select('*');

    if (error) {
      console.warn('[MedicationsService] loadTips error:', error.message);
      return [];
    }
    return data ?? [];
  }

  findTipForMedication(tips: MedicationTip[], medicationName: string, genericName?: string | null): MedicationTip | null {
    const name = medicationName.toLowerCase();
    const generic = genericName?.toLowerCase() ?? '';

    for (const tip of tips) {
      const tipGeneric = tip.medication_generic_name.toLowerCase();
      // Match by generic name
      if (generic && generic.includes(tipGeneric)) return tip;
      if (tipGeneric && name.includes(tipGeneric)) return tip;
      // Match by brand names
      if (tip.brand_names?.some(b => name.includes(b.toLowerCase()))) return tip;
    }
    return null;
  }

  getFallbackTip(timing?: string | null): string {
    if (!timing) return 'Take consistently at the same time each day.';
    const t = timing.toLowerCase();
    for (const [key, value] of Object.entries(TIMING_BASED_TIPS)) {
      if (t.includes(key)) return value;
    }
    return 'Take consistently at the same time each day.';
  }

  // ============================
  // Enhanced Schedule Generation (for daily chart)
  // ============================

  generateDailyTimeline(medications: MedicationRecord[]): Record<string, MedicationRecord[]> {
    const timeline: Record<string, MedicationRecord[]> = {
      'wake_up': [],
      'breakfast': [],
      'mid_morning': [],
      'lunch': [],
      'afternoon': [],
      'dinner': [],
      'bedtime': [],
    };

    for (const med of medications) {
      if (med.status !== 'current') continue;

      const timing = (med.timing_instructions ?? '').toLowerCase();
      const freq = (med.frequency ?? '').toLowerCase();

      // Categorize based on timing + frequency
      if (timing.includes('empty stomach') || timing.includes('before breakfast')) {
        timeline['wake_up'].push(med);
        if (freq.includes('twice')) {
          timeline['dinner'].push(med);
        }
        if (freq.includes('thrice') || freq.includes('three')) {
          timeline['lunch'].push(med);
          timeline['dinner'].push(med);
        }
      } else if (timing.includes('before meals')) {
        timeline['wake_up'].push(med);
        if (freq.includes('twice') || freq.includes('thrice') || freq.includes('three')) {
          timeline['dinner'].push(med);
        }
        if (freq.includes('thrice') || freq.includes('three')) {
          timeline['lunch'].push(med);
        }
      } else if (timing.includes('bedtime') || timing.includes('at night')) {
        timeline['bedtime'].push(med);
      } else if (timing.includes('morning')) {
        timeline['breakfast'].push(med);
      } else if (timing.includes('evening')) {
        timeline['dinner'].push(med);
      } else if (timing.includes('afternoon')) {
        timeline['afternoon'].push(med);
      } else if (timing.includes('after meals') || timing.includes('with food') || timing.includes('after food')) {
        timeline['breakfast'].push(med);
        if (freq.includes('twice') || freq.includes('thrice') || freq.includes('three') || freq.includes('four')) {
          timeline['dinner'].push(med);
        }
        if (freq.includes('thrice') || freq.includes('three') || freq.includes('four')) {
          timeline['lunch'].push(med);
        }
      } else if (freq.includes('as needed')) {
        // Don't place in timeline — show separately
      } else if (freq.includes('once')) {
        timeline['breakfast'].push(med);
      } else if (freq.includes('twice')) {
        timeline['breakfast'].push(med);
        timeline['dinner'].push(med);
      } else if (freq.includes('thrice') || freq.includes('three')) {
        timeline['breakfast'].push(med);
        timeline['lunch'].push(med);
        timeline['dinner'].push(med);
      } else {
        timeline['breakfast'].push(med);
      }
    }

    return timeline;
  }

  getAsNeededMedications(medications: MedicationRecord[]): MedicationRecord[] {
    return medications.filter(
      m => m.status === 'current' && (m.frequency ?? '').toLowerCase().includes('as needed')
    );
  }

  // ============================
  // Helpers
  // ============================

  private parseRecord(data: any): MedicationRecord {
    // Extract joined medicine data from FK join (Supabase returns it as 'medicines')
    const medicine = data.medicines ?? null;
    const record: any = { ...data };
    delete record.medicines; // Remove Supabase join key

    return {
      ...record,
      side_effects: Array.isArray(record.side_effects) ? record.side_effects : [],
      medicine: medicine,
    };
  }
}
