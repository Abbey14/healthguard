import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import {
  MenstrualCycle, CycleDailyLog, CyclePrediction, PerimenopauseTracking,
  CyclePhase, CycleStats, CalendarDay, CyclePhaseInfo, FlowIntensity,
  PerimenopauseStage,
} from '../models/cycle-tracking.model';

const DEFAULT_CYCLE_LENGTH = 28;
const DEFAULT_PERIOD_LENGTH = 5;

@Injectable({ providedIn: 'root' })
export class CycleTrackingService {
  constructor(
    private supabase: SupabaseService,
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
  // Cycle Management
  // ============================

  /** Start a new period (creates a new cycle) */
  async startPeriod(date: string): Promise<void> {
    const profileId = this.getProfileId();
    const userId = await this.getUserId();
    if (!profileId || !userId) throw new Error('No active profile');

    // Close previous cycle by computing its cycle_length
    const prevCycle = await this.getCurrentCycle();
    if (prevCycle && !prevCycle.period_end) {
      // Previous period never ended — end it 1 day before new one
      const prevEnd = this.addDays(date, -1);
      await this.endPeriod(prevEnd);
    }

    // Compute cycle_length for previous cycle if it exists
    if (prevCycle) {
      const cycleLength = this.daysBetween(prevCycle.period_start, date);
      await this.supabase
        .from('menstrual_cycles')
        .update({ cycle_length: cycleLength })
        .eq('id', prevCycle.id!);
    }

    // Get next cycle number
    const { data: countData } = await this.supabase
      .from('menstrual_cycles')
      .select('cycle_number')
      .eq('profile_id', profileId)
      .order('cycle_number', { ascending: false })
      .limit(1);

    const nextNumber = ((countData?.[0]?.cycle_number as number) || 0) + 1;

    // Create new cycle
    const { error } = await this.supabase
      .from('menstrual_cycles')
      .insert({
        user_id: userId,
        profile_id: profileId,
        cycle_number: nextNumber,
        period_start: date,
      });

    if (error) throw error;

    // Mark today as period day in daily log
    await this.logDailyEntry(date, {
      is_period_day: true,
      flow_intensity: 'medium',
    });
  }

  /** End the current period */
  async endPeriod(date: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    const cycle = await this.getCurrentCycle();
    if (!cycle) throw new Error('No active cycle');

    const periodLength = this.daysBetween(cycle.period_start, date) + 1;

    const { error } = await this.supabase
      .from('menstrual_cycles')
      .update({
        period_end: date,
        period_length: periodLength,
      })
      .eq('id', cycle.id!);

    if (error) throw error;
  }

  /** Get the current (most recent) cycle */
  async getCurrentCycle(): Promise<MenstrualCycle | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const { data, error } = await this.supabase
      .from('menstrual_cycles')
      .select('*')
      .eq('profile_id', profileId)
      .order('period_start', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data;
  }

  /** Get cycle history */
  async getCycleHistory(limit = 12): Promise<MenstrualCycle[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const { data, error } = await this.supabase
      .from('menstrual_cycles')
      .select('*')
      .eq('profile_id', profileId)
      .order('period_start', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data || [];
  }

  // ============================
  // Daily Log
  // ============================

  /** Upsert a daily log entry */
  async logDailyEntry(date: string, data: Partial<CycleDailyLog>): Promise<void> {
    const profileId = this.getProfileId();
    const userId = await this.getUserId();
    if (!profileId || !userId) throw new Error('No active profile');

    // Find which cycle this date belongs to
    const cycle = await this.findCycleForDate(date);
    let cycleDay: number | null = null;
    let cyclePhase: CyclePhase | null = null;

    if (cycle) {
      cycleDay = this.daysBetween(cycle.period_start, date) + 1;
      const stats = await this.getCycleStats();
      cyclePhase = this.calculatePhaseForDay(cycleDay, stats.avgCycleLength, cycle.period_length || DEFAULT_PERIOD_LENGTH);
    }

    const payload = {
      user_id: userId,
      profile_id: profileId,
      date,
      cycle_id: cycle?.id || null,
      cycle_day: cycleDay,
      cycle_phase: cyclePhase,
      is_period_day: data.is_period_day ?? false,
      flow_intensity: data.flow_intensity ?? null,
      symptoms: data.symptoms ?? [],
      symptom_severity: data.symptom_severity ?? null,
      mood: data.mood ?? null,
      energy_level: data.energy_level ?? null,
      hot_flashes: data.hot_flashes ?? 0,
      night_sweats: data.night_sweats ?? false,
      brain_fog: data.brain_fog ?? false,
      joint_pain: data.joint_pain ?? false,
      vaginal_dryness: data.vaginal_dryness ?? false,
      notes: data.notes ?? null,
    };

    const { error } = await this.supabase
      .from('cycle_daily_log')
      .upsert(payload, { onConflict: 'profile_id,date' });

    if (error) throw error;
  }

  /** Get daily log for a specific date */
  async getDailyLog(date: string): Promise<CycleDailyLog | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const { data, error } = await this.supabase
      .from('cycle_daily_log')
      .select('*')
      .eq('profile_id', profileId)
      .eq('date', date)
      .maybeSingle();

    if (error) throw error;
    return data;
  }

  /** Get daily logs for a date range */
  async getDailyLogsRange(startDate: string, endDate: string): Promise<CycleDailyLog[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const { data, error } = await this.supabase
      .from('cycle_daily_log')
      .select('*')
      .eq('profile_id', profileId)
      .gte('date', startDate)
      .lte('date', endDate)
      .order('date', { ascending: true });

    if (error) throw error;
    return data || [];
  }

  // ============================
  // Cycle Intelligence
  // ============================

  /** Get current cycle phase (today). Returns null if tracking not enabled or no cycle data. */
  async getCurrentPhase(): Promise<CyclePhaseInfo | null> {
    const enabled = await this.isCycleTrackingEnabled();
    if (!enabled) return null;
    const today = new Date().toISOString().split('T')[0];
    return this.calculateCyclePhase(today);
  }

  /** Calculate cycle phase for a given date */
  async calculateCyclePhase(date: string): Promise<CyclePhaseInfo | null> {
    const cycle = await this.findCycleForDate(date);
    if (!cycle) return null;

    const stats = await this.getCycleStats();
    const cycleDay = this.daysBetween(cycle.period_start, date) + 1;
    const avgCycle = stats.avgCycleLength || DEFAULT_CYCLE_LENGTH;
    const avgPeriod = cycle.period_length || stats.avgPeriodLength || DEFAULT_PERIOD_LENGTH;
    const phase = this.calculatePhaseForDay(cycleDay, avgCycle, avgPeriod);

    // Calculate phase boundaries
    const phases = this.getPhaseBoundaries(avgCycle, avgPeriod);
    const currentPhaseBounds = phases[phase];
    const dayInPhase = cycleDay - currentPhaseBounds.start + 1;
    const totalPhaseDays = currentPhaseBounds.end - currentPhaseBounds.start + 1;

    return {
      phase,
      dayInPhase,
      totalPhaseDays,
      cycleDay,
      totalCycleDays: avgCycle,
      daysUntilNextPeriod: Math.max(0, avgCycle - cycleDay),
    };
  }

  /** Predict next period start date */
  async predictNextPeriod(): Promise<CyclePrediction | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const cycles = await this.getCycleHistory(6);
    const completedCycles = cycles.filter(c => c.cycle_length != null && c.cycle_length > 0);

    if (completedCycles.length === 0 && cycles.length > 0) {
      // Only current cycle, use default prediction
      const latest = cycles[0];
      const predictedStart = this.addDays(latest.period_start, DEFAULT_CYCLE_LENGTH);
      return {
        profile_id: profileId,
        predicted_period_start: predictedStart,
        predicted_period_end: this.addDays(predictedStart, DEFAULT_PERIOD_LENGTH - 1),
        confidence: 0.3,
        based_on_cycles: 0,
      };
    }

    if (completedCycles.length === 0) return null;

    // Weighted average (recent cycles weighted more)
    const lengths = completedCycles.map(c => c.cycle_length!);
    const weights = lengths.map((_, i) => lengths.length - i); // most recent = highest weight
    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    const weightedAvg = lengths.reduce((sum, len, i) => sum + len * weights[i], 0) / totalWeight;
    const avgLength = Math.round(weightedAvg);

    // Standard deviation for confidence
    const mean = lengths.reduce((s, l) => s + l, 0) / lengths.length;
    const variance = lengths.reduce((s, l) => s + Math.pow(l - mean, 2), 0) / lengths.length;
    const stdDev = Math.sqrt(variance);
    let confidence = 1 - (stdDev / mean);
    confidence = Math.max(0.3, Math.min(0.95, confidence));
    if (completedCycles.length < 3) confidence = Math.min(confidence, 0.5);

    // Predicted start = latest period_start + avgLength
    const latestCycle = cycles[0];
    const predictedStart = this.addDays(latestCycle.period_start, avgLength);

    // Average period length
    const periodLengths = cycles.filter(c => c.period_length).map(c => c.period_length!);
    const avgPeriod = periodLengths.length > 0
      ? Math.round(periodLengths.reduce((s, l) => s + l, 0) / periodLengths.length)
      : DEFAULT_PERIOD_LENGTH;
    const predictedEnd = this.addDays(predictedStart, avgPeriod - 1);

    const prediction: CyclePrediction = {
      profile_id: profileId,
      predicted_period_start: predictedStart,
      predicted_period_end: predictedEnd,
      confidence: Math.round(confidence * 100) / 100,
      based_on_cycles: completedCycles.length,
    };

    // Save prediction
    try {
      await this.supabase
        .from('cycle_predictions')
        .upsert({
          ...prediction,
          computed_at: new Date().toISOString(),
        }, { onConflict: 'profile_id,predicted_period_start' });
    } catch {
      // Non-critical — continue even if save fails
    }

    return prediction;
  }

  /** Compute cycle statistics */
  async getCycleStats(): Promise<CycleStats> {
    const cycles = await this.getCycleHistory(12);
    const completed = cycles.filter(c => c.cycle_length && c.cycle_length > 0);

    if (completed.length === 0) {
      return {
        avgCycleLength: DEFAULT_CYCLE_LENGTH,
        avgPeriodLength: DEFAULT_PERIOD_LENGTH,
        regularityScore: 0,
        cyclesTracked: cycles.length,
        longestCycle: 0,
        shortestCycle: 0,
        stdDeviation: 0,
      };
    }

    const lengths = completed.map(c => c.cycle_length!);
    const avg = lengths.reduce((s, l) => s + l, 0) / lengths.length;
    const variance = lengths.reduce((s, l) => s + Math.pow(l - avg, 2), 0) / lengths.length;
    const stdDev = Math.sqrt(variance);
    const regularityScore = Math.round(Math.max(0, Math.min(100, (1 - stdDev / avg) * 100)));

    const periodLengths = cycles.filter(c => c.period_length).map(c => c.period_length!);
    const avgPeriod = periodLengths.length > 0
      ? Math.round(periodLengths.reduce((s, l) => s + l, 0) / periodLengths.length)
      : DEFAULT_PERIOD_LENGTH;

    return {
      avgCycleLength: Math.round(avg),
      avgPeriodLength: avgPeriod,
      regularityScore,
      cyclesTracked: cycles.length,
      longestCycle: Math.max(...lengths),
      shortestCycle: Math.min(...lengths),
      stdDeviation: Math.round(stdDev * 10) / 10,
    };
  }

  // ============================
  // Perimenopause
  // ============================

  async savePerimenopauseAssessment(data: Partial<PerimenopauseTracking>): Promise<void> {
    const profileId = this.getProfileId();
    const userId = await this.getUserId();
    if (!profileId || !userId) throw new Error('No active profile');

    // Auto-calculate estimated stage
    const stage = this.estimatePerimenopauseStage(data);

    const payload = {
      user_id: userId,
      profile_id: profileId,
      assessment_date: data.assessment_date || new Date().toISOString().split('T')[0],
      cycle_regularity: data.cycle_regularity ?? null,
      months_since_last_period: data.months_since_last_period ?? null,
      hot_flash_frequency: data.hot_flash_frequency ?? null,
      night_sweat_frequency: data.night_sweat_frequency ?? null,
      mood_change_frequency: data.mood_change_frequency ?? null,
      sleep_disruption_frequency: data.sleep_disruption_frequency ?? null,
      fsh_level: data.fsh_level ?? null,
      lh_level: data.lh_level ?? null,
      estradiol_level: data.estradiol_level ?? null,
      progesterone_level: data.progesterone_level ?? null,
      amh_level: data.amh_level ?? null,
      estimated_stage: stage,
      notes: data.notes ?? null,
    };

    const { error } = await this.supabase
      .from('perimenopause_tracking')
      .upsert(payload, { onConflict: 'profile_id,assessment_date' });

    if (error) throw error;
  }

  async getPerimenopauseHistory(limit = 12): Promise<PerimenopauseTracking[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const { data, error } = await this.supabase
      .from('perimenopause_tracking')
      .select('*')
      .eq('profile_id', profileId)
      .order('assessment_date', { ascending: false })
      .limit(limit);

    if (error) throw error;
    return data || [];
  }

  async getLatestAssessment(): Promise<PerimenopauseTracking | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const { data, error } = await this.supabase
      .from('perimenopause_tracking')
      .select('*')
      .eq('profile_id', profileId)
      .order('assessment_date', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) throw error;
    return data;
  }

  // ============================
  // Calendar Data
  // ============================

  /** Get full month calendar data with cycle overlay */
  async getMonthData(year: number, month: number): Promise<CalendarDay[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    // Build date range for the calendar grid (include prev/next month padding)
    const firstOfMonth = new Date(year, month - 1, 1);
    const lastOfMonth = new Date(year, month, 0);
    const startDayOfWeek = firstOfMonth.getDay(); // 0=Sun
    const gridStart = new Date(firstOfMonth);
    gridStart.setDate(gridStart.getDate() - ((startDayOfWeek + 6) % 7)); // Monday start
    const gridEnd = new Date(gridStart);
    gridEnd.setDate(gridEnd.getDate() + 41); // 6 weeks

    const startStr = this.formatDate(gridStart);
    const endStr = this.formatDate(gridEnd);
    const todayStr = this.formatDate(new Date());

    // Fetch data in parallel
    const [logs, cycles, prediction] = await Promise.all([
      this.getDailyLogsRange(startStr, endStr),
      this.getCycleHistory(6),
      this.predictNextPeriod(),
    ]);

    const stats = await this.getCycleStats();
    const logMap = new Map(logs.map(l => [l.date, l]));

    // Build predicted period dates set
    const predictedDates = new Set<string>();
    if (prediction) {
      const pStart = new Date(prediction.predicted_period_start);
      const pEnd = prediction.predicted_period_end
        ? new Date(prediction.predicted_period_end)
        : new Date(pStart.getTime() + (stats.avgPeriodLength - 1) * 86400000);
      for (let d = new Date(pStart); d <= pEnd; d.setDate(d.getDate() + 1)) {
        predictedDates.add(this.formatDate(d));
      }
    }

    // Build calendar days
    const days: CalendarDay[] = [];
    const cursor = new Date(gridStart);
    for (let i = 0; i < 42; i++) {
      const dateStr = this.formatDate(cursor);
      const log = logMap.get(dateStr);

      // Determine cycle phase for this date
      let cyclePhase: CyclePhase | null = null;
      let cycleDay: number | null = null;
      const matchingCycle = this.findCycleForDateSync(dateStr, cycles);
      if (matchingCycle) {
        cycleDay = this.daysBetween(matchingCycle.period_start, dateStr) + 1;
        cyclePhase = this.calculatePhaseForDay(
          cycleDay,
          stats.avgCycleLength,
          matchingCycle.period_length || stats.avgPeriodLength,
        );
      }

      days.push({
        date: dateStr,
        dayOfMonth: cursor.getDate(),
        isCurrentMonth: cursor.getMonth() === month - 1,
        isToday: dateStr === todayStr,
        isPeriodDay: log?.is_period_day || false,
        isPredictedPeriod: predictedDates.has(dateStr) && !log?.is_period_day,
        cyclePhase: log?.cycle_phase as CyclePhase || cyclePhase,
        cycleDay: log?.cycle_day || cycleDay,
        flow: log?.flow_intensity as FlowIntensity || null,
        hasLog: !!log,
        symptoms: (log?.symptoms as string[]) || [],
        mood: log?.mood as any || null,
      });

      cursor.setDate(cursor.getDate() + 1);
    }

    return days;
  }

  // ============================
  // Profile / Feature Toggle
  // ============================

  /** Check if cycle tracking is enabled for active profile */
  async isCycleTrackingEnabled(): Promise<boolean> {
    const profile = this.healthProfileService.activeProfile();
    return !!(profile as any)?.cycle_tracking_enabled;
  }

  /** Enable/disable cycle tracking for active profile */
  async setCycleTrackingEnabled(enabled: boolean): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const { error } = await this.supabase
      .from('health_profiles')
      .update({ cycle_tracking_enabled: enabled })
      .eq('id', profileId);

    if (error) throw error;

    // Refresh the profiles list so the signal updates
    await this.healthProfileService.initialize();
  }

  // ============================
  // Phase Calculation Helpers
  // ============================

  /** Determine cycle phase for a given cycle day */
  calculatePhaseForDay(cycleDay: number, avgCycleLength: number, periodLength: number): CyclePhase {
    if (cycleDay <= periodLength) return 'menstrual';

    const ovulationStart = avgCycleLength - 15;
    const ovulationEnd = avgCycleLength - 12;
    const lutealStart = ovulationEnd + 1;

    if (cycleDay < ovulationStart) return 'follicular';
    if (cycleDay <= ovulationEnd) return 'ovulation';
    if (cycleDay >= lutealStart) return 'luteal';
    return 'follicular';
  }

  /** Get phase start/end boundaries */
  private getPhaseBoundaries(avgCycle: number, periodLength: number): Record<CyclePhase, { start: number; end: number }> {
    const ovulationStart = avgCycle - 15;
    const ovulationEnd = avgCycle - 12;
    return {
      menstrual:  { start: 1, end: periodLength },
      follicular: { start: periodLength + 1, end: ovulationStart - 1 },
      ovulation:  { start: ovulationStart, end: ovulationEnd },
      luteal:     { start: ovulationEnd + 1, end: avgCycle },
    };
  }

  /** Estimate perimenopause stage from assessment data */
  private estimatePerimenopauseStage(data: Partial<PerimenopauseTracking>): PerimenopauseStage {
    // If no period for 12+ months → postmenopause
    if (data.months_since_last_period && data.months_since_last_period >= 12) {
      return 'postmenopause';
    }

    // Score-based approach
    let score = 0;

    if (data.cycle_regularity === 'very_irregular') score += 3;
    else if (data.cycle_regularity === 'slightly_irregular') score += 1;
    else if (data.cycle_regularity === 'absent') score += 4;

    const freqScore = (f?: string | null) => {
      if (f === 'multiple_daily') return 3;
      if (f === 'daily') return 2;
      if (f === 'weekly') return 1;
      return 0;
    };

    score += freqScore(data.hot_flash_frequency);
    score += freqScore(data.night_sweat_frequency);
    score += freqScore(data.mood_change_frequency);
    score += freqScore(data.sleep_disruption_frequency);

    // Hormonal indicators
    if (data.fsh_level && data.fsh_level > 25) score += 2;
    if (data.estradiol_level && data.estradiol_level < 30) score += 2;
    if (data.amh_level != null && data.amh_level < 0.5) score += 2;

    if (score >= 10) return 'late_perimenopause';
    if (score >= 4) return 'early_perimenopause';
    return 'premenopause';
  }

  // ============================
  // Utility Helpers
  // ============================

  /** Find which cycle a date falls into (sync version using pre-fetched cycles) */
  private findCycleForDateSync(date: string, cycles: MenstrualCycle[]): MenstrualCycle | null {
    const dateMs = new Date(date).getTime();
    for (const cycle of cycles) {
      const startMs = new Date(cycle.period_start).getTime();
      // A date belongs to a cycle if it's >= period_start and either:
      // - There's no next cycle, or
      // - It's before the next cycle's period_start
      const cycleEnd = cycle.cycle_length
        ? startMs + (cycle.cycle_length - 1) * 86400000
        : startMs + (DEFAULT_CYCLE_LENGTH - 1) * 86400000;

      if (dateMs >= startMs && dateMs <= cycleEnd) return cycle;
    }
    return null;
  }

  /** Find which cycle a date falls into (async) */
  private async findCycleForDate(date: string): Promise<MenstrualCycle | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const { data, error } = await this.supabase
      .from('menstrual_cycles')
      .select('*')
      .eq('profile_id', profileId)
      .lte('period_start', date)
      .order('period_start', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;
    return data;
  }

  /** Days between two date strings */
  daysBetween(start: string, end: string): number {
    const s = new Date(start);
    const e = new Date(end);
    return Math.round((e.getTime() - s.getTime()) / 86400000);
  }

  /** Add days to a date string, return new date string */
  addDays(date: string, days: number): string {
    const d = new Date(date);
    d.setDate(d.getDate() + days);
    return this.formatDate(d);
  }

  /** Format Date object to YYYY-MM-DD */
  formatDate(d: Date): string {
    return d.toISOString().split('T')[0];
  }

  /**
   * Build menstrual cycle context for AI chat — last 3 cycles + current phase.
   */
  async buildCycleContext(): Promise<string> {
    try {
      const enabled = await this.isCycleTrackingEnabled();
      if (!enabled) return '';

      const cycles = await this.getCycleHistory(3);
      if (!cycles?.length) return '';

      const currentCycle = cycles[0];
      const phase = await this.calculateCyclePhase(this.formatDate(new Date()));

      const avgCycleLength = cycles.reduce((sum, c) => sum + (c.cycle_length || 28), 0) / cycles.length;

      const lines: string[] = ['## MENSTRUAL CYCLE DATA'];
      if (phase) {
        lines.push(`- Current cycle day: ${phase.cycleDay} (${phase.phase} phase)`);
      }
      lines.push(`- Last period start: ${currentCycle.period_start}`);
      lines.push(`- Average cycle length: ${avgCycleLength.toFixed(0)} days`);

      lines.push('\nLast 3 cycles:');
      for (const cycle of cycles) {
        let line = `  Started ${cycle.period_start}, length: ${cycle.cycle_length || 'ongoing'} days`;
        if (cycle.period_length) line += `, period: ${cycle.period_length} days`;
        lines.push(line);
      }

      // Recent daily logs
      const today = this.formatDate(new Date());
      const weekAgo = this.addDays(today, -7);
      const dailyLogs = await this.getDailyLogsRange(weekAgo, today);
      if (dailyLogs?.length) {
        lines.push('\nRecent cycle symptoms (last 7 days):');
        for (const day of dailyLogs) {
          const symptoms: string[] = [];
          if (day.flow_intensity) symptoms.push(`flow: ${day.flow_intensity}`);
          if (day.mood) symptoms.push(`mood: ${day.mood}`);
          if (day.energy_level) symptoms.push(`energy: ${day.energy_level}/5`);
          if (day.hot_flashes) symptoms.push(`hot flashes: ${day.hot_flashes}`);
          if (day.night_sweats) symptoms.push('night sweats');
          if (day.brain_fog) symptoms.push('brain fog');
          if (symptoms.length) lines.push(`  ${day.date}: ${symptoms.join(', ')}`);
        }
      }

      // Perimenopause
      const periData = await this.getLatestAssessment();
      if (periData) {
        lines.push(`\nPerimenopause assessment: ${periData.estimated_stage || 'tracked'}`);
        if (periData.cycle_regularity) lines.push(`  Cycle regularity: ${periData.cycle_regularity}`);
      }

      if (phase) {
        lines.push(`\nClinical note: Current ${phase.phase} phase may affect hormone levels (FSH, LH, estradiol, progesterone), iron/ferritin (if menstrual), thyroid function, and insulin sensitivity.`);
      }

      return lines.join('\n');
    } catch (err) {
      console.warn('[CycleTrackingService] buildCycleContext error:', err);
      return '';
    }
  }
}
