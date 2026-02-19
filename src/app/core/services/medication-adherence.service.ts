import { Injectable, Injector } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { todayIST, formatDateIST } from '../../shared/utils/date.utils';
import {
  MedicationAdherence,
  MedicationIncident,
  MedicationAdherenceStats,
  DailyAdherenceSummary,
  AdherenceInsight,
  AdherenceStatus,
  AdherenceSlot,
  AdherenceSource,
  SkipReason,
  IncidentType,
  IncidentSeverity,
  IncidentAction,
  DailySlot,
  SLOT_LABELS,
  SLOT_TIMES,
} from '../models/medication-adherence.model';
import { MedicationRecord } from '../models/medication.model';

@Injectable({ providedIn: 'root' })
export class MedicationAdherenceService {
  constructor(
    private supabase: SupabaseService,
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
  // 1. Log Adherence
  // ============================

  async logAdherence(
    medicationId: string,
    date: string,
    status: AdherenceStatus,
    options?: {
      slot?: AdherenceSlot;
      skipReason?: SkipReason;
      notes?: string;
      source?: AdherenceSource;
    },
  ): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase.client
      .from('medication_adherence')
      .upsert(
        {
          user_id: userId,
          profile_id: profileId,
          medication_id: medicationId,
          date,
          slot: options?.slot || 'default',
          status,
          taken_at: status === 'taken' ? new Date().toISOString() : null,
          skip_reason: status === 'skipped' ? (options?.skipReason || null) : null,
          notes: options?.notes || null,
          source: options?.source || 'manual',
        },
        { onConflict: 'medication_id,date,slot' },
      );

    if (error) {
      console.error('[AdherenceService] logAdherence error:', error.message);
      throw error;
    }

    // Refresh gamification score (fire and forget)
    import('./gamification.service').then(m => {
      this.injector.get(m.GamificationService).refresh();
    }).catch(() => {});
  }

  // ============================
  // 2. Bulk Log Adherence (multiple meds at once)
  // ============================

  async bulkLogAdherence(
    entries: Array<{
      medication_id: string;
      date: string;
      status: AdherenceStatus;
      slot?: AdherenceSlot;
      skip_reason?: SkipReason;
      source?: AdherenceSource;
    }>,
  ): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const rows = entries.map(e => ({
      user_id: userId,
      profile_id: profileId,
      medication_id: e.medication_id,
      date: e.date,
      slot: e.slot || 'default',
      status: e.status,
      taken_at: e.status === 'taken' ? new Date().toISOString() : null,
      skip_reason: e.status === 'skipped' ? (e.skip_reason || null) : null,
      source: e.source || 'manual',
    }));

    const { error } = await this.supabase.client
      .from('medication_adherence')
      .upsert(rows, { onConflict: 'medication_id,date,slot' });

    if (error) {
      console.error('[AdherenceService] bulkLogAdherence error:', error.message);
      throw error;
    }
  }

  // ============================
  // 3. Get Today's Adherence
  // ============================

  async getTodayAdherence(): Promise<MedicationAdherence[]> {
    return this.getAdherenceForDate(todayIST());
  }

  // ============================
  // 4. Get Adherence for a Specific Date
  // ============================

  async getAdherenceForDate(date: string): Promise<MedicationAdherence[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase.client
      .from('medication_adherence')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('date', date);

    if (error) {
      console.error('[AdherenceService] getAdherenceForDate error:', error.message);
      throw error;
    }
    return data ?? [];
  }

  // ============================
  // 5. Get Adherence Range (for calendar view)
  // ============================

  async getAdherenceRange(
    startDate: string,
    endDate: string,
  ): Promise<MedicationAdherence[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase.client
      .from('medication_adherence')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: true });

    if (error) {
      console.error('[AdherenceService] getAdherenceRange error:', error.message);
      throw error;
    }
    return data ?? [];
  }

  // ============================
  // 6. Get Adherence for a Specific Medication
  // ============================

  async getMedicationAdherence(
    medicationId: string,
    days: number = 30,
  ): Promise<MedicationAdherence[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - days);

    const { data, error } = await this.supabase.client
      .from('medication_adherence')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('medication_id', medicationId)
      .gte('date', formatDateIST(cutoff))
      .order('date', { ascending: true });

    if (error) {
      console.error('[AdherenceService] getMedicationAdherence error:', error.message);
      throw error;
    }
    return data ?? [];
  }

  // ============================
  // 7. Get Per-Medication Stats
  // ============================

  async getAdherenceStats(
    medicationId: string,
    medication: MedicationRecord,
    days: number = 30,
  ): Promise<MedicationAdherenceStats> {
    const entries = await this.getMedicationAdherence(medicationId, days);

    const taken = entries.filter(e => e.status === 'taken').length;
    const missed = entries.filter(e => e.status === 'missed').length;
    const skipped = entries.filter(e => e.status === 'skipped').length;
    const totalLogged = taken + missed; // skipped doesn't count against adherence

    // Current streak (consecutive taken days, most recent first)
    let currentStreak = 0;
    const sorted = [...entries].sort((a, b) => b.date.localeCompare(a.date));
    for (const entry of sorted) {
      if (entry.status === 'taken') currentStreak++;
      else break;
    }

    // Longest streak
    let longestStreak = 0;
    let streak = 0;
    const chronological = [...entries].sort((a, b) => a.date.localeCompare(b.date));
    for (const entry of chronological) {
      if (entry.status === 'taken') {
        streak++;
        if (streak > longestStreak) longestStreak = streak;
      } else {
        streak = 0;
      }
    }

    // Most common skip reason
    const skipReasons = entries
      .filter(e => e.status === 'skipped' && e.skip_reason)
      .map(e => e.skip_reason!);
    const reasonCounts = new Map<SkipReason, number>();
    for (const r of skipReasons) {
      reasonCounts.set(r, (reasonCounts.get(r) || 0) + 1);
    }
    let mostCommonSkipReason: SkipReason | null = null;
    let maxCount = 0;
    for (const [reason, count] of reasonCounts) {
      if (count > maxCount) {
        maxCount = count;
        mostCommonSkipReason = reason;
      }
    }

    // Active incidents
    const incidents = await this.getIncidents(medicationId, false);

    return {
      medication_id: medicationId,
      medication_name: medication.medication_name,
      generic_name: medication.generic_name,
      total_days: entries.length,
      taken_count: taken,
      missed_count: missed,
      skipped_count: skipped,
      adherence_pct: totalLogged > 0 ? Math.round((taken / totalLogged) * 100) : 100,
      current_streak: currentStreak,
      longest_streak: longestStreak,
      most_common_skip_reason: mostCommonSkipReason,
      active_incidents: incidents.length,
    };
  }

  // ============================
  // 8. Get All Medication Stats
  // ============================

  async getAllAdherenceStats(
    medications: MedicationRecord[],
    days: number = 30,
  ): Promise<MedicationAdherenceStats[]> {
    const currentMeds = medications.filter(m => m.status === 'current');
    const stats = await Promise.all(
      currentMeds.map(m => this.getAdherenceStats(m.id!, m, days)),
    );
    return stats;
  }

  // ============================
  // 9. Daily Summary (for calendar)
  // ============================

  async getDailySummaries(
    startDate: string,
    endDate: string,
    totalMedications: number,
  ): Promise<Map<string, DailyAdherenceSummary>> {
    const entries = await this.getAdherenceRange(startDate, endDate);

    const byDate = new Map<string, MedicationAdherence[]>();
    for (const entry of entries) {
      const list = byDate.get(entry.date) ?? [];
      list.push(entry);
      byDate.set(entry.date, list);
    }

    const summaries = new Map<string, DailyAdherenceSummary>();
    for (const [date, dayEntries] of byDate) {
      const taken = dayEntries.filter(e => e.status === 'taken').length;
      const missed = dayEntries.filter(e => e.status === 'missed').length;
      const skipped = dayEntries.filter(e => e.status === 'skipped').length;
      const totalLogged = taken + missed;

      summaries.set(date, {
        date,
        total_medications: totalMedications,
        taken,
        missed,
        skipped,
        adherence_pct: totalLogged > 0 ? Math.round((taken / totalLogged) * 100) : 0,
      });
    }

    return summaries;
  }

  // ============================
  // 10. Report Incident
  // ============================

  async reportIncident(
    medicationId: string,
    incident: {
      incident_type: IncidentType;
      severity: IncidentSeverity;
      description: string;
      symptoms?: string[];
      occurred_at?: string;
      duration_hours?: number;
      action_taken?: IncidentAction;
      notes?: string;
    },
  ): Promise<MedicationIncident> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const { data, error } = await this.supabase.client
      .from('medication_incidents')
      .insert({
        user_id: userId,
        profile_id: profileId,
        medication_id: medicationId,
        incident_type: incident.incident_type,
        severity: incident.severity,
        description: incident.description,
        symptoms: incident.symptoms ?? [],
        occurred_at: incident.occurred_at ?? new Date().toISOString(),
        duration_hours: incident.duration_hours ?? null,
        action_taken: incident.action_taken ?? null,
        notes: incident.notes ?? null,
      })
      .select()
      .single();

    if (error) {
      console.error('[AdherenceService] reportIncident error:', error.message);
      throw error;
    }
    return data;
  }

  // ============================
  // 11. Get Incidents
  // ============================

  async getIncidents(
    medicationId?: string,
    unresolvedOnly: boolean = false,
  ): Promise<MedicationIncident[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    let query = this.supabase.client
      .from('medication_incidents')
      .select('*, medications_tracker(medication_name, generic_name)')
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (medicationId) {
      query = query.eq('medication_id', medicationId);
    }

    if (unresolvedOnly) {
      query = query.eq('resolved', false);
    }

    const { data, error } = await query.order('occurred_at', { ascending: false });

    if (error) {
      console.error('[AdherenceService] getIncidents error:', error.message);
      throw error;
    }

    // Map joined data
    return (data ?? []).map((row: any) => ({
      ...row,
      medication: row.medications_tracker ?? undefined,
      medications_tracker: undefined,
    }));
  }

  // ============================
  // 12. Resolve Incident
  // ============================

  async resolveIncident(incidentId: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase.client
      .from('medication_incidents')
      .update({
        resolved: true,
        resolved_at: new Date().toISOString(),
      })
      .eq('id', incidentId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[AdherenceService] resolveIncident error:', error.message);
      throw error;
    }
  }

  // ============================
  // 13. Frequency Logic — isDueToday
  // ============================

  isDueToday(medication: MedicationRecord, date?: string): boolean {
    const freq = (medication.frequency ?? '').toLowerCase();
    const checkDate = date ? new Date(date) : new Date();

    // As needed — never "due"
    if (freq.includes('as needed')) return false;

    // Weekly — check day of week
    if (freq.includes('weekly') && !freq.includes('twice')) {
      const startDate = medication.start_date ? new Date(medication.start_date) : new Date();
      const dayOfWeek = startDate.getDay();
      return checkDate.getDay() === dayOfWeek;
    }

    // Twice weekly — Mon & Thu
    if (freq.includes('twice weekly') || freq.includes('twice a week')) {
      const day = checkDate.getDay();
      return day === 1 || day === 4; // Monday, Thursday
    }

    // Monthly
    if (freq.includes('monthly')) {
      const startDate = medication.start_date ? new Date(medication.start_date) : new Date();
      return checkDate.getDate() === startDate.getDate();
    }

    // Alternate days
    if (freq.includes('alternate') || freq.includes('every other')) {
      const startDate = medication.start_date ? new Date(medication.start_date) : new Date();
      const diffDays = Math.floor(
        (checkDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24),
      );
      return diffDays % 2 === 0;
    }

    // Daily (once, twice, thrice, four times, every X hours)
    return true;
  }

  // ============================
  // 14. Frequency Logic — getDailySlots
  // ============================

  getDailySlots(medication: MedicationRecord): DailySlot[] {
    const freq = (medication.frequency ?? '').toLowerCase();
    const timing = (medication.timing_instructions ?? '').toLowerCase();

    // As needed — no fixed slots
    if (freq.includes('as needed')) return [];

    // Once daily
    if (freq.includes('once') || freq === '' ||
        freq.includes('weekly') || freq.includes('monthly') || freq.includes('alternate')) {
      if (timing.includes('bedtime') || timing.includes('night')) {
        return [{ slot: 'night', label: 'Night', time: '10:00 PM' }];
      }
      if (timing.includes('evening')) {
        return [{ slot: 'evening', label: 'Evening', time: '6:00 PM' }];
      }
      if (timing.includes('afternoon')) {
        return [{ slot: 'afternoon', label: 'Afternoon', time: '1:00 PM' }];
      }
      return [{ slot: 'morning', label: 'Morning', time: '8:00 AM' }];
    }

    // Twice daily
    if (freq.includes('twice') || freq.includes('every 12')) {
      return [
        { slot: 'morning', label: 'Morning', time: '8:00 AM' },
        { slot: 'night', label: 'Night', time: '8:00 PM' },
      ];
    }

    // Thrice daily
    if (freq.includes('thrice') || freq.includes('three') || freq.includes('every 8')) {
      return [
        { slot: 'morning', label: 'Morning', time: '8:00 AM' },
        { slot: 'afternoon', label: 'Afternoon', time: '2:00 PM' },
        { slot: 'night', label: 'Night', time: '8:00 PM' },
      ];
    }

    // Four times daily
    if (freq.includes('four') || freq.includes('every 6')) {
      return [
        { slot: 'morning', label: 'Morning', time: '6:00 AM' },
        { slot: 'afternoon', label: 'Noon', time: '12:00 PM' },
        { slot: 'evening', label: 'Evening', time: '6:00 PM' },
        { slot: 'night', label: 'Night', time: '12:00 AM' },
      ];
    }

    // Default: once daily morning
    return [{ slot: 'morning', label: 'Morning', time: '8:00 AM' }];
  }

  // ============================
  // 15. Smart Insights
  // ============================

  generateInsights(
    allStats: MedicationAdherenceStats[],
    incidents: MedicationIncident[],
  ): AdherenceInsight[] {
    const insights: AdherenceInsight[] = [];

    for (const stats of allStats) {
      // Streak celebration
      if (stats.current_streak >= 30) {
        insights.push({
          type: 'celebration',
          icon: '🏆',
          title: '30-Day Streak!',
          message: `Amazing! You've taken ${stats.medication_name} for ${stats.current_streak} consecutive days.`,
          medication_name: stats.medication_name,
        });
      } else if (stats.current_streak >= 7) {
        insights.push({
          type: 'celebration',
          icon: '🔥',
          title: `${stats.current_streak}-Day Streak`,
          message: `Great consistency with ${stats.medication_name}! Keep it going.`,
          medication_name: stats.medication_name,
        });
      }

      // Low adherence warning
      if (stats.adherence_pct < 80 && stats.total_days >= 7) {
        insights.push({
          type: 'warning',
          icon: '⚠️',
          title: 'Low Adherence',
          message: `${stats.medication_name} adherence is ${stats.adherence_pct}%. Missing doses may reduce effectiveness.`,
          medication_name: stats.medication_name,
        });
      }

      // Skip pattern
      if (stats.most_common_skip_reason === 'side_effects') {
        insights.push({
          type: 'pattern',
          icon: '💡',
          title: 'Side Effect Pattern',
          message: `You often skip ${stats.medication_name} due to side effects. Consider discussing with your doctor.`,
          medication_name: stats.medication_name,
        });
      }

      if (stats.most_common_skip_reason === 'forgot') {
        insights.push({
          type: 'tip',
          icon: '⏰',
          title: 'Set a Reminder',
          message: `You sometimes forget ${stats.medication_name}. Try setting a daily alarm or keeping it by your bedside.`,
          medication_name: stats.medication_name,
        });
      }

      if (stats.most_common_skip_reason === 'ran_out') {
        insights.push({
          type: 'tip',
          icon: '🛒',
          title: 'Stock Up',
          message: `You've run out of ${stats.medication_name} before. Consider ordering refills 1 week in advance.`,
          medication_name: stats.medication_name,
        });
      }
    }

    // Active incidents warning
    const unresolvedIncidents = incidents.filter(i => !i.resolved);
    if (unresolvedIncidents.length > 0) {
      const severeCount = unresolvedIncidents.filter(i => i.severity === 'severe' || i.severity === 'emergency').length;
      if (severeCount > 0) {
        insights.push({
          type: 'warning',
          icon: '🚨',
          title: 'Unresolved Severe Incident',
          message: `You have ${severeCount} severe incident${severeCount > 1 ? 's' : ''} that need attention. Please consult your doctor.`,
        });
      }
    }

    return insights;
  }

  // ============================
  // 16. Build Adherence Context for AI
  // ============================

  async buildAdherenceContext(
    medications: MedicationRecord[],
    days: number = 30,
  ): Promise<string> {
    try {
      const currentMeds = medications.filter(m => m.status === 'current');
      if (currentMeds.length === 0) return '';

      const allStats = await this.getAllAdherenceStats(currentMeds, days);
      const incidents = await this.getIncidents(undefined, true); // unresolved only

      if (allStats.every(s => s.total_days === 0) && incidents.length === 0) return '';

      const lines: string[] = ['## MEDICATION ADHERENCE (Last 30 days)'];

      // Overall
      const totalTaken = allStats.reduce((s, a) => s + a.taken_count, 0);
      const totalMissed = allStats.reduce((s, a) => s + a.missed_count, 0);
      const totalLogged = totalTaken + totalMissed;
      const overallPct = totalLogged > 0 ? Math.round((totalTaken / totalLogged) * 100) : 0;
      lines.push(`- Overall medication adherence: ${overallPct}%`);

      // Per medication
      for (const stats of allStats) {
        if (stats.total_days === 0) continue;
        let line = `- ${stats.medication_name}: ${stats.adherence_pct}% (${stats.taken_count}/${stats.taken_count + stats.missed_count} doses)`;
        if (stats.current_streak >= 7) line += ` [${stats.current_streak}-day streak]`;
        if (stats.most_common_skip_reason) line += ` [often skips: ${stats.most_common_skip_reason}]`;
        lines.push(line);
      }

      // Active incidents
      if (incidents.length > 0) {
        lines.push('');
        lines.push('### Active Side Effects / Incidents:');
        for (const inc of incidents.slice(0, 5)) {
          const medName = inc.medication?.medication_name ?? 'Unknown';
          lines.push(`- [${inc.severity.toUpperCase()}] ${medName}: ${inc.description} (${inc.incident_type})`);
          if (inc.action_taken) lines.push(`  Action: ${inc.action_taken}`);
        }
      }

      return lines.join('\n');
    } catch (err) {
      console.error('[AdherenceService] buildAdherenceContext error:', err);
      return '';
    }
  }
}
