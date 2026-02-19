import { Injectable, Injector } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { todayIST, formatDateIST } from '../../shared/utils/date.utils';
import {
  ChecklistItem,
  ChecklistDaily,
  ChecklistAdherence,
  ChecklistCategory,
  TimeSlot,
  CATEGORY_ICONS,
} from '../models/checklist.model';

@Injectable({ providedIn: 'root' })
export class ChecklistService {
  constructor(
    private supabase: SupabaseService,
    private healthProfileService: HealthProfileService,
    private injector: Injector,
  ) {}

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }

  // ============================
  // 1. Generate from treatment plan
  // ============================

  async generateFromPlan(treatmentPlanId: string): Promise<ChecklistItem[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const { data, error } = await this.supabase.functions().invoke('generate-checklist', {
      body: { treatment_plan_id: treatmentPlanId, profile_id: profileId },
    });

    if (error) throw new Error(`Generate checklist failed: ${error.message}`);
    if (!data?.success) throw new Error(data?.error ?? 'Unknown error generating checklist');

    return data.items ?? [];
  }

  // ============================
  // 2. Get all active items
  // ============================

  async getItems(): Promise<ChecklistItem[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    const { data, error } = await this.supabase.client
      .from('checklist_items')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('is_active', true)
      .order('sort_order', { ascending: true });

    if (error) throw error;
    return data ?? [];
  }

  // ============================
  // 2b. Get all items (including inactive) for management
  // ============================

  async getAllItems(): Promise<ChecklistItem[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    const { data, error } = await this.supabase.client
      .from('checklist_items')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('sort_order', { ascending: true });

    if (error) throw error;
    return data ?? [];
  }

  // ============================
  // 3. Get items grouped by time slot
  // ============================

  async getItemsByTimeSlot(): Promise<Record<string, ChecklistItem[]>> {
    const items = await this.getItems();
    const grouped: Record<string, ChecklistItem[]> = {
      morning: [],
      midday: [],
      evening: [],
      night: [],
      anytime: [],
    };

    for (const item of items) {
      const slot = grouped[item.time_slot];
      if (slot) {
        slot.push(item);
      } else {
        grouped['anytime'].push(item);
      }
    }

    return grouped;
  }

  // ============================
  // 4. Get today's completion status
  // ============================

  async getTodayStatus(): Promise<Map<string, boolean>> {
    const profileId = this.getProfileId();
    if (!profileId) return new Map();

    const userId = await this.getUserId();
    const today = todayIST();

    const { data, error } = await this.supabase.client
      .from('checklist_daily')
      .select('item_id, is_completed')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('date', today);

    if (error) throw error;

    const map = new Map<string, boolean>();
    for (const row of data ?? []) {
      map.set(row.item_id, row.is_completed);
    }
    return map;
  }

  // ============================
  // 4b. Get completion status for a specific date
  // ============================

  async getStatusForDate(date: string): Promise<Map<string, boolean>> {
    const profileId = this.getProfileId();
    if (!profileId) return new Map();

    const userId = await this.getUserId();
    const { data, error } = await this.supabase.client
      .from('checklist_daily')
      .select('item_id, is_completed')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('date', date);

    if (error) throw error;

    const map = new Map<string, boolean>();
    for (const row of data ?? []) {
      map.set(row.item_id, row.is_completed);
    }
    return map;
  }

  // ============================
  // 5. Toggle item completion
  // ============================

  async toggleItem(itemId: string, completed: boolean, note?: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    const today = todayIST();

    const upsertData: any = {
      user_id: userId,
      profile_id: profileId,
      item_id: itemId,
      date: today,
      is_completed: completed,
      completed_at: completed ? new Date().toISOString() : null,
    };
    if (note !== undefined) upsertData.note = note;

    const { error } = await this.supabase.client
      .from('checklist_daily')
      .upsert(upsertData, { onConflict: 'item_id,date' });

    if (error) throw error;

    // Fire-and-forget adherence update
    this.updateAdherence(today).catch((err) =>
      console.error('[ChecklistService] Adherence update failed:', err)
    );

    // Fire-and-forget: auto-log medication adherence if this is a medication/supplement item
    this.autoLogMedicationAdherence(itemId, today, completed).catch((err) =>
      console.error('[ChecklistService] Medication adherence auto-log failed:', err)
    );

    // Refresh gamification score (fire and forget)
    import('./gamification.service').then(m => {
      this.injector.get(m.GamificationService).refresh();
    }).catch(() => {});

    // Fire-and-forget: cross-sync to routine if applicable
    if (completed) {
      this.crossSyncToRoutine(itemId, today).catch(err =>
        console.warn('[ChecklistService] Routine cross-sync failed:', err)
      );
    }
  }

  // ============================
  // 5b. Toggle item for a specific date (past days)
  // ============================

  canToggleDate(date: string): boolean {
    const d = new Date(date);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    d.setHours(0, 0, 0, 0);
    const diffDays = Math.floor((today.getTime() - d.getTime()) / (1000 * 60 * 60 * 24));
    return diffDays <= 2;
  }

  async toggleItemForDate(itemId: string, completed: boolean, date: string, note?: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    if (!this.canToggleDate(date)) {
      throw new Error('Cannot modify checklist entries older than 2 days');
    }

    const userId = await this.getUserId();

    const upsertData: any = {
      user_id: userId,
      profile_id: profileId,
      item_id: itemId,
      date,
      is_completed: completed,
      completed_at: completed ? new Date().toISOString() : null,
    };
    if (note !== undefined) upsertData.note = note;

    const { error } = await this.supabase.client
      .from('checklist_daily')
      .upsert(upsertData, { onConflict: 'item_id,date' });

    if (error) throw error;

    this.updateAdherence(date).catch((err) =>
      console.error('[ChecklistService] Adherence update failed:', err)
    );

    // Fire-and-forget: auto-log medication adherence if this is a medication/supplement item
    this.autoLogMedicationAdherence(itemId, date, completed).catch((err) =>
      console.error('[ChecklistService] Medication adherence auto-log failed:', err)
    );
  }

  // ============================
  // 6. Update adherence summary
  // ============================

  async updateAdherence(date: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();

    // Fetch active items
    const { data: items } = await this.supabase.client
      .from('checklist_items')
      .select('id, category, time_slot')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('is_active', true);

    if (!items?.length) return;

    // Fetch daily checks for this date
    const { data: checks } = await this.supabase.client
      .from('checklist_daily')
      .select('item_id, is_completed')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('date', date);

    const completedSet = new Set<string>();
    for (const c of checks ?? []) {
      if (c.is_completed) completedSet.add(c.item_id);
    }

    // Calculate totals
    const totals = {
      total_items: items.length,
      completed_items: 0,
      supplement_total: 0, supplement_completed: 0,
      medication_total: 0, medication_completed: 0,
      lifestyle_total: 0, lifestyle_completed: 0,
      exercise_total: 0, exercise_completed: 0,
      diet_total: 0, diet_completed: 0,
      sleep_total: 0, sleep_completed: 0,
      morning_total: 0, morning_completed: 0,
      midday_total: 0, midday_completed: 0,
      evening_total: 0, evening_completed: 0,
      night_total: 0, night_completed: 0,
      anytime_total: 0, anytime_completed: 0,
    };

    for (const item of items) {
      const done = completedSet.has(item.id);
      if (done) totals.completed_items++;

      // Category breakdown
      const cat = item.category as string;
      if (cat === 'supplement') {
        totals.supplement_total++;
        if (done) totals.supplement_completed++;
      } else if (cat === 'medication') {
        totals.medication_total++;
        if (done) totals.medication_completed++;
      } else if (cat === 'lifestyle') {
        totals.lifestyle_total++;
        if (done) totals.lifestyle_completed++;
      } else if (cat === 'exercise') {
        totals.exercise_total++;
        if (done) totals.exercise_completed++;
      } else if (cat === 'diet') {
        totals.diet_total++;
        if (done) totals.diet_completed++;
      } else if (cat === 'sleep') {
        totals.sleep_total++;
        if (done) totals.sleep_completed++;
      }

      // Time slot breakdown
      const slot = item.time_slot as string;
      if (slot === 'morning') {
        totals.morning_total++;
        if (done) totals.morning_completed++;
      } else if (slot === 'midday') {
        totals.midday_total++;
        if (done) totals.midday_completed++;
      } else if (slot === 'evening') {
        totals.evening_total++;
        if (done) totals.evening_completed++;
      } else if (slot === 'night') {
        totals.night_total++;
        if (done) totals.night_completed++;
      } else if (slot === 'anytime') {
        totals.anytime_total++;
        if (done) totals.anytime_completed++;
      }
    }

    const adherencePct = totals.total_items > 0
      ? Math.round((totals.completed_items / totals.total_items) * 100)
      : 0;

    const streak = await this.calculateStreak(date);

    const { error } = await this.supabase.client
      .from('checklist_adherence')
      .upsert(
        {
          user_id: userId,
          profile_id: profileId,
          date,
          ...totals,
          adherence_pct: adherencePct,
          streak_days: streak,
          computed_at: new Date().toISOString(),
        },
        { onConflict: 'user_id,date' }
      );

    if (error) {
      console.error('[ChecklistService] Adherence upsert error:', error);
    }
  }

  // ============================
  // 7. Calculate streak
  // ============================

  async calculateStreak(fromDate: string): Promise<number> {
    const profileId = this.getProfileId();
    if (!profileId) return 0;

    const userId = await this.getUserId();

    const { data } = await this.supabase.client
      .from('checklist_adherence')
      .select('date, adherence_pct')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .lt('date', fromDate)
      .order('date', { ascending: false })
      .limit(365);

    if (!data?.length) return 0;

    let streak = 0;
    const dateObj = new Date(fromDate);

    for (let i = 0; i < data.length; i++) {
      // Check that dates are consecutive
      dateObj.setDate(dateObj.getDate() - 1);
      const expectedDate = formatDateIST(dateObj);

      if (data[i].date !== expectedDate) break;
      if ((data[i].adherence_pct ?? 0) < 80) break;

      streak++;
    }

    return streak;
  }

  // ============================
  // 8. Get adherence history
  // ============================

  async getAdherenceHistory(days: number = 30): Promise<ChecklistAdherence[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);

    const { data, error } = await this.supabase.client
      .from('checklist_adherence')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .gte('date', formatDateIST(cutoff))
      .order('date', { ascending: true });

    if (error) throw error;
    return data ?? [];
  }

  // ============================
  // 9. Get weekly averages
  // ============================

  async getWeeklyAverages(
    weeks: number = 8
  ): Promise<Array<{ week: string; avg_adherence: number; days_tracked: number }>> {
    const history = await this.getAdherenceHistory(weeks * 7);

    const weekMap = new Map<string, { total: number; count: number }>();

    for (const entry of history) {
      const d = new Date(entry.date);
      // ISO week: get Monday of the week
      const dayOfWeek = d.getDay() || 7; // Convert Sunday=0 to 7
      const monday = new Date(d);
      monday.setDate(d.getDate() - dayOfWeek + 1);
      const weekKey = formatDateIST(monday);

      const existing = weekMap.get(weekKey) ?? { total: 0, count: 0 };
      existing.total += entry.adherence_pct;
      existing.count++;
      weekMap.set(weekKey, existing);
    }

    return Array.from(weekMap.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([week, { total, count }]) => ({
        week,
        avg_adherence: Math.round(total / count),
        days_tracked: count,
      }));
  }

  // ============================
  // 10. Update item
  // ============================

  async updateItem(id: string, updates: Partial<ChecklistItem>): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const { error } = await this.supabase.client
      .from('checklist_items')
      .update(updates)
      .eq('id', id)
      .eq('profile_id', profileId);

    if (error) throw error;
  }

  // ============================
  // 11. Deactivate item
  // ============================

  async deactivateItem(id: string): Promise<void> {
    await this.updateItem(id, { is_active: false } as Partial<ChecklistItem>);
  }

  // ============================
  // 12. Reactivate item
  // ============================

  async reactivateItem(id: string): Promise<void> {
    await this.updateItem(id, { is_active: true } as Partial<ChecklistItem>);
  }

  // ============================
  // 12b. Delete item (hard delete)
  // ============================

  async deleteItem(id: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();

    const { error } = await this.supabase.client
      .from('checklist_items')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) throw error;
  }

  // ============================
  // 13. Add custom item
  // ============================

  async addCustomItem(
    title: string,
    category: ChecklistCategory,
    timeSlot: TimeSlot,
    description?: string,
    suggestedTime?: string,
  ): Promise<ChecklistItem> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    const userId = await this.getUserId();

    const { data, error } = await this.supabase.client
      .from('checklist_items')
      .insert({
        user_id: userId,
        profile_id: profileId,
        title,
        category,
        time_slot: timeSlot,
        description: description ?? null,
        suggested_time: suggestedTime ?? null,
        source: 'custom',
        icon: this.getDefaultIcon(category),
        is_active: true,
      })
      .select()
      .single();

    if (error) throw error;
    return data;
  }

  // ============================
  // 14. Get default icon for category
  // ============================

  getDefaultIcon(category: string): string {
    return CATEGORY_ICONS[category as ChecklistCategory] ?? '✅';
  }

  // ============================
  // 15. Build adherence context for AI prompts
  // ============================

  async buildAdherenceContext(days: number = 30): Promise<string> {
    try {
      const history = await this.getAdherenceHistory(days);
      if (!history.length) return '';

      const totalDays = history.length;
      const avgAdherence = Math.round(
        history.reduce((s, h) => s + h.adherence_pct, 0) / totalDays
      );

      // Category averages
      const catAvg = (totalKey: keyof ChecklistAdherence, compKey: keyof ChecklistAdherence) => {
        const total = history.reduce((s, h) => s + ((h[totalKey] as number) || 0), 0);
        const completed = history.reduce((s, h) => s + ((h[compKey] as number) || 0), 0);
        return total > 0 ? Math.round((completed / total) * 100) : -1;
      };

      const suppPct = catAvg('supplement_total', 'supplement_completed');
      const medPct = catAvg('medication_total', 'medication_completed');
      const lifePct = catAvg('lifestyle_total', 'lifestyle_completed');
      const exercisePct = catAvg('exercise_total', 'exercise_completed');
      const dietPct = catAvg('diet_total', 'diet_completed');
      const sleepPct = catAvg('sleep_total', 'sleep_completed');

      // Slot averages
      const slotAvg = (totalKey: keyof ChecklistAdherence, compKey: keyof ChecklistAdherence) => {
        const total = history.reduce((s, h) => s + ((h[totalKey] as number) || 0), 0);
        const completed = history.reduce((s, h) => s + ((h[compKey] as number) || 0), 0);
        return total > 0 ? Math.round((completed / total) * 100) : -1;
      };

      const morningPct = slotAvg('morning_total', 'morning_completed');
      const middayPct = slotAvg('midday_total', 'midday_completed');
      const eveningPct = slotAvg('evening_total', 'evening_completed');
      const nightPct = slotAvg('night_total', 'night_completed');
      const anytimePct = slotAvg('anytime_total', 'anytime_completed');

      // Current streak
      const latestStreak = history.length > 0 ? history[history.length - 1].streak_days : 0;

      // Find weakest category
      const catScores = [
        { name: 'supplements', pct: suppPct },
        { name: 'medication', pct: medPct },
        { name: 'lifestyle', pct: lifePct },
        { name: 'exercise', pct: exercisePct },
        { name: 'diet', pct: dietPct },
        { name: 'sleep', pct: sleepPct },
      ].filter(c => c.pct >= 0);

      const weakestCat = catScores.length > 0
        ? catScores.sort((a, b) => a.pct - b.pct)[0]
        : null;

      // Find weakest time slot
      const slotScores = [
        { name: 'morning', pct: morningPct },
        { name: 'midday', pct: middayPct },
        { name: 'evening', pct: eveningPct },
        { name: 'night', pct: nightPct },
        { name: 'anytime', pct: anytimePct },
      ].filter(s => s.pct >= 0);

      const weakestSlot = slotScores.length > 0
        ? slotScores.sort((a, b) => a.pct - b.pct)[0]
        : null;

      // Build text
      const lines: string[] = [`TREATMENT ADHERENCE (${totalDays} days):`];
      lines.push(`- Overall adherence: ${avgAdherence}%`);
      lines.push(`- Current streak: ${latestStreak} days (≥80%)`);

      if (suppPct >= 0) lines.push(`- Supplement adherence: ${suppPct}%`);
      if (medPct >= 0) lines.push(`- Medication adherence: ${medPct}%`);
      if (exercisePct >= 0) lines.push(`- Exercise adherence: ${exercisePct}%`);
      if (lifePct >= 0) lines.push(`- Lifestyle adherence: ${lifePct}%`);
      if (dietPct >= 0) lines.push(`- Diet adherence: ${dietPct}%`);
      if (sleepPct >= 0) lines.push(`- Sleep adherence: ${sleepPct}%`);

      if (weakestCat && weakestCat.pct < 70) {
        lines.push(`- Weakest category: ${weakestCat.name} (${weakestCat.pct}%)`);
      }
      if (weakestSlot && weakestSlot.pct < 70) {
        lines.push(`- Weakest time slot: ${weakestSlot.name} (${weakestSlot.pct}%)`);
      }

      // Trend (compare last 7 days vs previous 7)
      if (totalDays >= 14) {
        const recent7 = history.slice(-7);
        const prev7 = history.slice(-14, -7);
        const recentAvg = Math.round(recent7.reduce((s, h) => s + h.adherence_pct, 0) / 7);
        const prevAvg = Math.round(prev7.reduce((s, h) => s + h.adherence_pct, 0) / 7);
        const diff = recentAvg - prevAvg;
        if (Math.abs(diff) >= 5) {
          lines.push(`- Trend: ${diff > 0 ? '↑' : '↓'} ${Math.abs(diff)}% (last 7d vs prior 7d)`);
        }
      }

      return lines.join('\n');
    } catch (err) {
      console.error('[ChecklistService] buildAdherenceContext error:', err);
      return '';
    }
  }

  // ============================
  // 16. Get notes for a date
  // ============================

  async getNotesForDate(date: string): Promise<Map<string, string>> {
    const profileId = this.getProfileId();
    if (!profileId) return new Map();

    const userId = await this.getUserId();
    const { data, error } = await this.supabase.client
      .from('checklist_daily')
      .select('item_id, note')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('date', date)
      .not('note', 'is', null);

    if (error) throw error;

    const map = new Map<string, string>();
    for (const row of data ?? []) {
      if (row.note) map.set(row.item_id, row.note);
    }
    return map;
  }

  // ============================
  // 17. Save note on a daily entry
  // ============================

  async saveNote(itemId: string, date: string, note: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();

    const { error } = await this.supabase.client
      .from('checklist_daily')
      .upsert(
        {
          user_id: userId,
          profile_id: profileId,
          item_id: itemId,
          date,
          note: note || null,
        },
        { onConflict: 'item_id,date' }
      );

    if (error) throw error;
  }

  // ============================
  // 18. Auto-log medication adherence from checklist
  // ============================

  private async autoLogMedicationAdherence(
    itemId: string,
    date: string,
    completed: boolean,
  ): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();

    // 1. Fetch the checklist item to check category
    const { data: item } = await this.supabase.client
      .from('checklist_items')
      .select('title, category')
      .eq('id', itemId)
      .single();

    if (!item) return;
    if (item.category !== 'medication' && item.category !== 'supplement') return;

    // 2. Find matching medication in medications_tracker by name (fuzzy match)
    const { data: meds } = await this.supabase.client
      .from('medications_tracker')
      .select('id, medication_name')
      .eq('user_id', userId)
      .eq('status', 'current');

    if (!meds?.length) return;

    // Match by checking if medication_name is contained in the checklist title or vice versa
    const titleLower = item.title.toLowerCase();
    const matchedMed = meds.find(m => {
      const medNameLower = m.medication_name.toLowerCase();
      return titleLower.includes(medNameLower) || medNameLower.includes(titleLower);
    });

    if (!matchedMed) return;

    // 3. Log adherence via MedicationAdherenceService (lazy-loaded to avoid circular DI)
    const { MedicationAdherenceService } = await import('./medication-adherence.service');
    const adherenceService = this.injector.get(MedicationAdherenceService);

    const status = completed ? 'taken' : 'missed';
    await adherenceService.logAdherence(matchedMed.id, date, status, { source: 'checklist' });
  }

  // ============================
  // Cross-sync: Checklist → Routine
  // ============================

  private _crossSyncInProgress = false;

  private async crossSyncToRoutine(itemId: string, date: string): Promise<void> {
    if (this._crossSyncInProgress) return;
    this._crossSyncInProgress = true;
    try {
      const profileId = this.getProfileId();
      if (!profileId) return;

      // 1. Get the checklist item
      const { data: item } = await this.supabase.client
        .from('checklist_items')
        .select('title, category')
        .eq('id', itemId)
        .single();
      if (!item) return;
      if (!['medication', 'supplement', 'exercise'].includes(item.category)) return;

      // 2. Lazy-load RoutineService to avoid circular DI
      const { RoutineService } = await import('./routine.service');
      const routineService = this.injector.get(RoutineService);

      // 3. Get active blueprint + today's checkin
      const blueprint = await routineService.getActiveBlueprint();
      if (!blueprint?.time_slots?.length) return;

      const checkin = await routineService.getCheckinForDate(date);
      if (!checkin) return;

      const slotStatus = { ...(checkin.slot_status || {}) };
      let updated = false;

      // 4. Find matching routine slot by category + fuzzy name
      for (const slot of blueprint.time_slots) {
        if (slotStatus[slot.id]?.status === 'done') continue; // already done

        if ((item.category === 'medication' || item.category === 'supplement') && slot.category === 'supplement') {
          const slotSupps: string[] = slot.details?.supplements || [];
          const titleLower = item.title.toLowerCase();
          const match = slotSupps.some(name =>
            titleLower.includes(name.toLowerCase()) || name.toLowerCase().includes(titleLower)
          );
          if (match || (slotSupps.length === 0 && slot.label?.toLowerCase().includes(item.title.toLowerCase().split(' ')[0]))) {
            slotStatus[slot.id] = { ...slotStatus[slot.id], status: 'done', notes: 'Auto-synced from checklist' };
            updated = true;
          }
        } else if (item.category === 'exercise' && slot.category === 'exercise') {
          slotStatus[slot.id] = { ...slotStatus[slot.id], status: 'done', notes: 'Auto-synced from checklist' };
          updated = true;
        }
      }

      // 5. Save if changed
      if (updated) {
        await this.supabase.client
          .from('routine_checkin')
          .update({ slot_status: slotStatus, updated_at: new Date().toISOString() })
          .eq('id', checkin.id);
        console.log('[ChecklistService] Cross-synced to routine');
      }
    } finally {
      this._crossSyncInProgress = false;
    }
  }
}
