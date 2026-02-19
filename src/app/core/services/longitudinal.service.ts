import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import {
  BiomarkerHistoryRow,
  BiomarkerDataPoint,
  BiomarkerTimeline,
  TreatmentTarget,
  LongitudinalAnalysisRow,
  LongitudinalAIAnalysis,
  LongitudinalSummary,
  TrendDirection,
  TargetStatus,
  NonLabResult,
  HIGHER_IS_BETTER,
  LOWER_IS_BETTER,
  BIOMARKER_CATEGORY_LABELS,
  BIOMARKER_CATEGORY_ORDER,
} from '../models/longitudinal.model';
import {
  FinalPlan,
  FinalFindingTreated,
} from '../models/treatment.model';

@Injectable({ providedIn: 'root' })
export class LongitudinalService {
  constructor(
    private supabase: SupabaseService,
    private healthProfileService: HealthProfileService,
  ) {}

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  // ============================
  // 1. Biomarker History CRUD
  // ============================

  /**
   * Fetch all biomarker history rows for the user, ordered by date DESC.
   */
  async getBiomarkerHistory(limit = 1000): Promise<BiomarkerHistoryRow[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('biomarker_history')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('report_date', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('[LongitudinalService] getBiomarkerHistory error:', error.message);
      return [];
    }
    return data ?? [];
  }

  /**
   * Fetch history for a specific biomarker, ordered by date ASC (for charting).
   */
  async getBiomarkerTimeSeries(biomarkerName: string): Promise<BiomarkerHistoryRow[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('biomarker_history')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('biomarker_name', biomarkerName)
      .order('report_date', { ascending: true });

    if (error) {
      console.error('[LongitudinalService] getBiomarkerTimeSeries error:', error.message);
      return [];
    }
    return data ?? [];
  }

  /**
   * Get distinct biomarker names available for the user.
   */
  async getAvailableBiomarkers(): Promise<{ name: string; code: string | null; category: string | null; count: number }[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('biomarker_history')
      .select('biomarker_name, biomarker_code, category')
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[LongitudinalService] getAvailableBiomarkers error:', error.message);
      return [];
    }

    // Group by biomarker_name and count
    const map = new Map<string, { name: string; code: string | null; category: string | null; count: number }>();
    for (const row of data ?? []) {
      const existing = map.get(row.biomarker_name);
      if (existing) {
        existing.count++;
      } else {
        map.set(row.biomarker_name, {
          name: row.biomarker_name,
          code: row.biomarker_code,
          category: row.category,
          count: 1,
        });
      }
    }

    return Array.from(map.values())
      .sort((a, b) => {
        // Sort by category order, then by name
        const catA = BIOMARKER_CATEGORY_ORDER.indexOf(a.category ?? '');
        const catB = BIOMARKER_CATEGORY_ORDER.indexOf(b.category ?? '');
        const orderA = catA === -1 ? 999 : catA;
        const orderB = catB === -1 ? 999 : catB;
        if (orderA !== orderB) return orderA - orderB;
        return a.name.localeCompare(b.name);
      });
  }

  /**
   * Get the number of distinct reports that contributed biomarker data.
   */
  async getReportCount(): Promise<number> {
    const profileId = this.getProfileId();
    if (!profileId) return 0;

    const userId = await this.getUserId();
    if (!userId) return 0;

    const { data, error } = await this.supabase
      .from('biomarker_history')
      .select('report_id')
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) return 0;
    const uniqueReports = new Set((data ?? []).map(r => r.report_id));
    return uniqueReports.size;
  }

  /**
   * Fetch non-lab results (Imaging, Procedures, etc.) — qualitative findings
   * from medical_record_results where value_text is present but numeric value is null.
   * These include Fibroscan, Endoscopy, CT-Scan, Ultrasound, etc.
   */
  async getNonLabResults(): Promise<NonLabResult[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('medical_record_results')
      .select(`
        id,
        test_name_standardized,
        test_name_original,
        value,
        value_text,
        unit,
        status_flag,
        report_date,
        medical_records!inner(id, report_type, report_date)
      `)
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .not('value_text', 'is', null)
      .is('value', null)
      .order('report_date', { ascending: false });

    if (error) {
      console.error('[LongitudinalService] getNonLabResults error:', error.message);
      return [];
    }

    const rawResults = (data ?? []).map((r: any) => {
      const record = r.medical_records;
      const testName = r.test_name_standardized || r.test_name_original || 'Unknown Test';

      // Categorize by test name patterns
      let category = 'Other';
      const lower = testName.toLowerCase();

      // Imaging & Procedures
      if (lower.includes('fibroscan') || lower.includes('elastography')) category = 'Fibroscan';
      else if (lower.includes('endoscopy') || lower.includes('gastroscopy') || lower.includes('colonoscopy')) category = 'Endoscopy';
      else if (lower.includes('ct') || lower.includes('computed tomography')) category = 'CT Scan';
      else if (lower.includes('ultrasound') || lower.includes('usg') || lower.includes('sonography')) category = 'Ultrasound';
      else if (lower.includes('mri') || lower.includes('magnetic resonance')) category = 'MRI';
      else if (lower.includes('x-ray') || lower.includes('xray') || lower.includes('radiograph')) category = 'X-Ray';
      else if (lower.includes('ecg') || lower.includes('ekg') || lower.includes('electrocardiogram')) category = 'ECG';
      else if (lower.includes('echo') || lower.includes('echocardiogram')) category = 'Echocardiogram';
      // Qualitative lab tests
      else if (lower.includes('urine') || lower.includes('urinary')) category = 'Urine Analysis';
      else if (lower.includes('gfr') || lower.includes('glomerular')) category = 'Kidney Function';
      else if (lower.includes('blood group') || lower.includes('rh factor') || lower.includes('abo')) category = 'Blood Typing';
      else if (lower.includes('colour') || lower.includes('color') || lower.includes('transparency') || lower.includes('appearance') || lower.includes('clarity')) category = 'Urine Analysis';
      else if (lower.includes('pus cell') || lower.includes('epithelial') || lower.includes('cast') || lower.includes('crystal') || lower.includes('bacteria') || lower.includes('mucus') || lower.includes('yeast')) category = 'Urine Analysis';

      return {
        id: r.id,
        test_name: testName,
        value_text: r.value_text,
        value: r.value,
        unit: r.unit,
        status_flag: r.status_flag,
        report_date: r.report_date || record?.report_date || '',
        report_name: record?.report_type ?? null,
        category,
      } as NonLabResult;
    });

    // Group by test_name: combine same-name tests across reports into
    // a single entry showing the latest result with history count.
    // This prevents "GFR Category" appearing 4 separate times.
    const groupedByTest = new Map<string, NonLabResult[]>();
    for (const r of rawResults) {
      const key = r.test_name.toLowerCase().trim();
      const list = groupedByTest.get(key) ?? [];
      list.push(r);
      groupedByTest.set(key, list);
    }

    const consolidated: NonLabResult[] = [];
    for (const [, entries] of groupedByTest) {
      // Sort by date descending (most recent first)
      entries.sort((a, b) => (b.report_date || '').localeCompare(a.report_date || ''));
      const latest = entries[0];

      if (entries.length > 1) {
        // Combine: show latest value with history
        const history = entries
          .map(e => `${e.value_text} (${e.report_date ? new Date(e.report_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }) : 'N/A'})`)
          .join('  →  ');
        consolidated.push({
          ...latest,
          value_text: history,
        });
      } else {
        consolidated.push(latest);
      }
    }

    return consolidated;
  }

  // ============================
  // 2. Timeline Builder
  // ============================

  /**
   * Build timelines for all tracked biomarkers.
   * Each timeline contains data points, computed trend, and change values.
   */
  async buildTimelines(): Promise<BiomarkerTimeline[]> {
    const allRows = await this.getBiomarkerHistory();
    if (allRows.length === 0) return [];

    // Group by biomarker_name
    const groups = new Map<string, BiomarkerHistoryRow[]>();
    for (const row of allRows) {
      const list = groups.get(row.biomarker_name) ?? [];
      list.push(row);
      groups.set(row.biomarker_name, list);
    }

    const timelines: BiomarkerTimeline[] = [];

    for (const [name, rows] of groups) {
      // Sort by date ASC for timeline building
      const sorted = rows.sort((a, b) => a.report_date.localeCompare(b.report_date));

      const dataPoints: BiomarkerDataPoint[] = sorted.map(r => ({
        date: r.report_date,
        value: r.value,
        unit: r.unit,
        status: r.status,
        ref_min: r.ref_min,
        ref_max: r.ref_max,
        report_id: r.report_id,
        report_name: r.report_name,
        lab_name: r.lab_name,
        original_value: r.original_value ?? null,
        original_unit: r.original_unit ?? null,
        was_converted: r.was_converted ?? false,
      }));

      const latest = sorted[sorted.length - 1];
      const previous = sorted.length >= 2 ? sorted[sorted.length - 2] : null;

      const changeAbsolute = previous ? latest.value - previous.value : null;
      const changePercent = previous && previous.value !== 0
        ? ((latest.value - previous.value) / Math.abs(previous.value)) * 100
        : null;

      const trend = this.computeTrend(name, latest.value, previous?.value ?? null, latest.status);

      timelines.push({
        biomarker_name: name,
        biomarker_code: latest.biomarker_code,
        category: latest.category ?? 'other',
        unit: latest.unit,
        data_points: dataPoints,
        latest_value: latest.value,
        latest_date: latest.report_date,
        latest_status: latest.status,
        previous_value: previous?.value ?? null,
        previous_date: previous?.report_date ?? null,
        change_absolute: changeAbsolute != null ? Math.round(changeAbsolute * 100) / 100 : null,
        change_percent: changePercent != null ? Math.round(changePercent * 10) / 10 : null,
        trend,
        ref_min: latest.ref_min,
        ref_max: latest.ref_max,
      });
    }

    // Sort by category order, then by name
    timelines.sort((a, b) => {
      const catA = BIOMARKER_CATEGORY_ORDER.indexOf(a.category);
      const catB = BIOMARKER_CATEGORY_ORDER.indexOf(b.category);
      const orderA = catA === -1 ? 999 : catA;
      const orderB = catB === -1 ? 999 : catB;
      if (orderA !== orderB) return orderA - orderB;
      return a.biomarker_name.localeCompare(b.biomarker_name);
    });

    return timelines;
  }

  /**
   * Compute trend direction for a biomarker based on value change.
   */
  private computeTrend(
    biomarkerName: string,
    latestValue: number,
    previousValue: number | null,
    latestStatus: string,
  ): TrendDirection {
    if (previousValue == null) return 'insufficient_data';

    const diff = latestValue - previousValue;
    // Threshold: <2% change = stable
    const pctChange = previousValue !== 0 ? Math.abs(diff / previousValue) * 100 : Math.abs(diff);
    if (pctChange < 2) return 'stable';

    const increased = diff > 0;

    // Is this biomarker "higher is better" or "lower is better"?
    if (HIGHER_IS_BETTER.includes(biomarkerName)) {
      return increased ? 'improving' : 'worsening';
    }
    if (LOWER_IS_BETTER.includes(biomarkerName)) {
      return increased ? 'worsening' : 'improving';
    }

    // Default: if current status is normal/good/excellent and it was abnormal → improving
    const normalStatuses = ['normal', 'good', 'excellent'];
    if (normalStatuses.includes(latestStatus)) {
      return 'improving';
    }

    // If unknown directionality, just report based on movement toward/away from normal
    return 'stable';
  }

  // ============================
  // 3. Treatment Targets
  // ============================

  /**
   * Load active treatment targets.
   */
  async getTargets(status?: TargetStatus): Promise<TreatmentTarget[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    let query = this.supabase
      .from('treatment_targets')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('created_at', { ascending: false });

    if (status) {
      query = query.eq('status', status);
    }

    const { data, error } = await query;

    if (error) {
      console.error('[LongitudinalService] getTargets error:', error.message);
      return [];
    }
    return data ?? [];
  }

  /**
   * Extract treatment targets from a finalized treatment plan
   * and insert them into the treatment_targets table.
   */
  async extractTargetsFromPlan(planId: string, finalizedPlan: FinalPlan): Promise<number> {
    const profileId = this.getProfileId();
    if (!profileId) return 0;

    const userId = await this.getUserId();
    if (!userId) return 0;

    const findings = finalizedPlan.findings_treated ?? [];
    if (findings.length === 0) return 0;

    const rows: Record<string, unknown>[] = [];

    for (const finding of findings) {
      // Parse current_value and target_value (they are strings like "145 mg/dL" or "6.8 %")
      const currentParsed = this.parseValueFromString(finding.current_value);
      const targetParsed = this.parseValueFromString(finding.target_value);

      if (currentParsed.value == null) continue; // Can't track without a numeric baseline

      // Determine target direction
      let direction: 'lower' | 'higher' | 'maintain' | 'normalize' = 'normalize';
      if (targetParsed.value != null) {
        if (targetParsed.value < currentParsed.value) direction = 'lower';
        else if (targetParsed.value > currentParsed.value) direction = 'higher';
        else direction = 'maintain';
      }

      // Parse timeframe from expected_timeline (e.g., "3-6 months", "8-12 weeks")
      const timeframeMonths = this.parseTimeframeMonths(finding.expected_timeline);

      // Calculate deadline
      const deadline = new Date();
      deadline.setMonth(deadline.getMonth() + timeframeMonths);

      rows.push({
        user_id: userId,
        profile_id: profileId,
        treatment_plan_id: planId,
        biomarker_name: finding.finding,
        biomarker_code: null,
        baseline_value: currentParsed.value,
        baseline_date: new Date().toISOString().substring(0, 10),
        baseline_unit: currentParsed.unit,
        target_value: targetParsed.value,
        target_direction: direction,
        target_timeframe_months: timeframeMonths,
        target_deadline: deadline.toISOString().substring(0, 10),
        latest_value: currentParsed.value,
        latest_date: new Date().toISOString().substring(0, 10),
        progress_pct: 0,
        is_achieved: false,
        status: 'active',
      });
    }

    if (rows.length === 0) return 0;

    const { error } = await this.supabase
      .from('treatment_targets')
      .upsert(rows, { onConflict: 'user_id,treatment_plan_id,biomarker_name' });

    if (error) {
      console.error('[LongitudinalService] extractTargetsFromPlan error:', error.message);
      return 0;
    }

    console.log(`[LongitudinalService] Extracted ${rows.length} treatment targets from plan ${planId}`);
    return rows.length;
  }

  /**
   * Update treatment targets with latest biomarker values.
   * Called after new biomarker data is backfilled.
   */
  async updateTargetProgress(): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const targets = await this.getTargets('active');
    if (targets.length === 0) return;

    for (const target of targets) {
      // Find latest biomarker value for this target's biomarker_name
      const { data: latest } = await this.supabase
        .from('biomarker_history')
        .select('value, report_date, unit')
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .eq('biomarker_name', target.biomarker_name)
        .order('report_date', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (!latest || latest.value == null) continue;

      // Compute progress
      const progress = this.computeTargetProgress(target, latest.value);

      // Update target row
      const updates: Record<string, unknown> = {
        latest_value: latest.value,
        latest_date: latest.report_date,
        progress_pct: progress.pct,
        status: progress.status,
        is_achieved: progress.status === 'achieved',
      };

      if (progress.status === 'achieved') {
        updates['achieved_date'] = latest.report_date;
      }

      await this.supabase
        .from('treatment_targets')
        .update(updates)
        .eq('id', target.id)
        .eq('user_id', userId)
        .eq('profile_id', profileId);
    }
  }

  /**
   * Compute progress percentage and status for a treatment target.
   */
  private computeTargetProgress(
    target: TreatmentTarget,
    latestValue: number,
  ): { pct: number; status: TargetStatus } {
    const baseline = target.baseline_value;
    const targetVal = target.target_value;

    if (targetVal == null) {
      // No explicit target — just check if value has improved
      return { pct: 0, status: 'active' };
    }

    const totalChange = targetVal - baseline;
    if (Math.abs(totalChange) < 0.001) {
      // Target = baseline → maintain
      return { pct: 100, status: 'achieved' };
    }

    const actualChange = latestValue - baseline;
    const pct = Math.round((actualChange / totalChange) * 100);

    // Check if achieved (within 5% of target)
    const tolerance = Math.abs(targetVal) * 0.05;
    if (target.target_direction === 'lower' && latestValue <= targetVal + tolerance) {
      return { pct: Math.min(pct, 100), status: 'achieved' };
    }
    if (target.target_direction === 'higher' && latestValue >= targetVal - tolerance) {
      return { pct: Math.min(pct, 100), status: 'achieved' };
    }

    // Check if worsened (moved in wrong direction by >10%)
    if (pct < -10) {
      return { pct: Math.max(pct, -100), status: 'worsened' };
    }

    // Check if stalled (no progress for extended period — simplified: progress < 10%)
    if (pct >= 0 && pct < 10 && target.target_deadline) {
      const deadline = new Date(target.target_deadline);
      const now = new Date();
      const totalTime = deadline.getTime() - new Date(target.baseline_date).getTime();
      const elapsed = now.getTime() - new Date(target.baseline_date).getTime();
      if (totalTime > 0 && elapsed / totalTime > 0.5) {
        return { pct, status: 'stalled' };
      }
    }

    // Check if expired
    if (target.target_deadline) {
      const deadline = new Date(target.target_deadline);
      if (new Date() > deadline && pct < 80) {
        return { pct, status: 'expired' };
      }
    }

    return { pct: Math.max(0, Math.min(pct, 100)), status: 'active' };
  }

  // ============================
  // 4. Longitudinal Summary (assembled)
  // ============================

  /**
   * Build a full longitudinal summary for the current user.
   */
  async buildSummary(): Promise<LongitudinalSummary> {
    const [timelines, targets, cachedAnalysis] = await Promise.all([
      this.buildTimelines(),
      this.getTargets(),
      this.getCachedAnalysis(),
    ]);

    // Compute date range
    let dateStart: string | null = null;
    let dateEnd: string | null = null;
    for (const tl of timelines) {
      if (tl.data_points.length > 0) {
        const first = tl.data_points[0].date;
        const last = tl.data_points[tl.data_points.length - 1].date;
        if (!dateStart || first < dateStart) dateStart = first;
        if (!dateEnd || last > dateEnd) dateEnd = last;
      }
    }

    // Compute report count from unique report_ids across all data points
    const reportIds = new Set<string>();
    for (const tl of timelines) {
      for (const dp of tl.data_points) {
        reportIds.add(dp.report_id);
      }
    }

    // Count aggregates
    const improvingCount = timelines.filter(t => t.trend === 'improving').length;
    const worseningCount = timelines.filter(t => t.trend === 'worsening').length;
    const stableCount = timelines.filter(t => t.trend === 'stable').length;
    const abnormalStatuses = ['low', 'high', 'critical_low', 'critical_high', 'borderline_low', 'borderline_high'];
    const abnormalCount = timelines.filter(t => abnormalStatuses.includes(t.latest_status)).length;
    const targetAchievedCount = targets.filter(t => t.status === 'achieved').length;
    const targetActiveCount = targets.filter(t => t.status === 'active').length;

    return {
      timelines,
      targets,
      cached_analysis: cachedAnalysis?.ai_analysis ?? null,
      report_count: reportIds.size,
      date_range_start: dateStart,
      date_range_end: dateEnd,
      improving_count: improvingCount,
      worsening_count: worseningCount,
      stable_count: stableCount,
      abnormal_count: abnormalCount,
      target_achieved_count: targetAchievedCount,
      target_active_count: targetActiveCount,
    };
  }

  // ============================
  // 5. Cached AI Analysis
  // ============================

  /**
   * Fetch the most recent cached AI longitudinal analysis.
   */
  async getCachedAnalysis(): Promise<LongitudinalAnalysisRow | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    const { data, error } = await this.supabase
      .from('longitudinal_analysis')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('[LongitudinalService] getCachedAnalysis error:', error.message);
      return null;
    }
    return data;
  }

  /**
   * Save a new AI analysis to the cache.
   */
  async saveCachedAnalysis(analysis: {
    report_ids: string[];
    report_count: number;
    date_range_start: string | null;
    date_range_end: string | null;
    ai_analysis: LongitudinalAIAnalysis;
    ai_model: string;
    ai_cost_usd: number;
    generation_time_seconds: number;
  }): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('longitudinal_analysis')
      .insert({
        user_id: userId,
        profile_id: profileId,
        ...analysis,
      });

    if (error) {
      console.error('[LongitudinalService] saveCachedAnalysis error:', error.message);
    }
  }

  // ============================
  // 6. AI Context Builder
  // ============================

  /**
   * Build a text summary of longitudinal data for AI doctor chat context.
   */
  async buildLongitudinalContext(): Promise<string | null> {
    try {
      const timelines = await this.buildTimelines();
      if (timelines.length === 0) return null;

      const sections: string[] = ['BIOMARKER TRENDS (Multi-Report Analysis):'];

      // Group by category
      const byCategory = new Map<string, BiomarkerTimeline[]>();
      for (const tl of timelines) {
        const cat = tl.category;
        const list = byCategory.get(cat) ?? [];
        list.push(tl);
        byCategory.set(cat, list);
      }

      for (const cat of BIOMARKER_CATEGORY_ORDER) {
        const group = byCategory.get(cat);
        if (!group || group.length === 0) continue;

        const label = BIOMARKER_CATEGORY_LABELS[cat] ?? cat;
        sections.push(`\n  [${label}]`);

        for (const tl of group) {
          let line = `  - ${tl.biomarker_name}: ${tl.latest_value} ${tl.unit ?? ''}`;
          line += ` [${tl.latest_status.toUpperCase()}]`;

          if (tl.trend !== 'insufficient_data') {
            line += ` — trend: ${tl.trend}`;
            if (tl.change_percent != null) {
              const sign = tl.change_percent >= 0 ? '+' : '';
              line += ` (${sign}${tl.change_percent}%)`;
            }
          }

          if (tl.data_points.length > 1) {
            line += ` — ${tl.data_points.length} readings (${tl.data_points[0].date} → ${tl.data_points[tl.data_points.length - 1].date})`;
          }

          sections.push(line);
        }
      }

      // Add treatment targets if any
      const targets = await this.getTargets('active');
      if (targets.length > 0) {
        sections.push('\nACTIVE TREATMENT TARGETS:');
        for (const t of targets) {
          let line = `  - ${t.biomarker_name}: baseline ${t.baseline_value} → target ${t.target_value ?? 'normalize'} ${t.baseline_unit ?? ''}`;
          if (t.latest_value != null) {
            line += `, current ${t.latest_value}`;
          }
          if (t.progress_pct != null) {
            line += ` (${t.progress_pct}% progress)`;
          }
          line += ` [${t.status}]`;
          sections.push(line);
        }
      }

      return sections.join('\n');
    } catch (err) {
      console.error('[LongitudinalService] buildLongitudinalContext error:', err);
      return null;
    }
  }

  // ============================
  // 6b. Non-Lab Results Context (for Doctor Chat)
  // ============================

  /**
   * Build context string for non-lab results (Endoscopy, CT Scan, Fibroscan,
   * Ultrasound, etc.) to include in the Doctor chat context.
   * These are qualitative findings that don't have numeric values.
   */
  async buildNonLabContext(): Promise<string | null> {
    try {
      const results = await this.getNonLabResults();
      if (results.length === 0) return null;

      // Group by category
      const byCategory = new Map<string, NonLabResult[]>();
      for (const r of results) {
        const list = byCategory.get(r.category) ?? [];
        list.push(r);
        byCategory.set(r.category, list);
      }

      const sections: string[] = ['IMAGING & PROCEDURE RESULTS:'];

      // Order: Fibroscan, Endoscopy, CT Scan, Ultrasound, MRI, X-Ray, ECG, Echocardiogram, then Others
      const categoryOrder = ['Fibroscan', 'Endoscopy', 'CT Scan', 'Ultrasound', 'MRI', 'X-Ray', 'ECG', 'Echocardiogram', 'Urine Analysis', 'Kidney Function', 'Blood Typing', 'Other'];

      for (const cat of categoryOrder) {
        const group = byCategory.get(cat);
        if (!group || group.length === 0) continue;

        sections.push(`\n  [${cat}]`);
        for (const r of group) {
          let line = `  - ${r.test_name}: ${r.value_text}`;
          if (r.unit) line += ` ${r.unit}`;
          if (r.status_flag && r.status_flag !== 'normal' && r.status_flag !== 'good') {
            line += ` [${r.status_flag.toUpperCase()}]`;
          }
          if (r.report_date) {
            const dateStr = new Date(r.report_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
            line += ` (${dateStr})`;
          }
          sections.push(line);
        }
      }

      // Check for any categories not in the order list
      for (const [cat, group] of byCategory) {
        if (!categoryOrder.includes(cat)) {
          sections.push(`\n  [${cat}]`);
          for (const r of group) {
            let line = `  - ${r.test_name}: ${r.value_text}`;
            if (r.report_date) {
              const dateStr = new Date(r.report_date).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
              line += ` (${dateStr})`;
            }
            sections.push(line);
          }
        }
      }

      return sections.join('\n');
    } catch (err) {
      console.error('[LongitudinalService] buildNonLabContext error:', err);
      return null;
    }
  }

  // ============================
  // 7. Utility Helpers
  // ============================

  /**
   * Parse a numeric value from a string like "145 mg/dL", "6.8 %", "< 100 mg/dL".
   */
  private parseValueFromString(str: string | null | undefined): { value: number | null; unit: string | null } {
    if (!str) return { value: null, unit: null };

    // Try to extract a number and unit from the string
    const match = str.match(/<?=?\s*([\d.]+)\s*(.*)/);
    if (!match) return { value: null, unit: null };

    const value = parseFloat(match[1]);
    if (isNaN(value)) return { value: null, unit: null };

    const unit = match[2].trim() || null;
    return { value, unit };
  }

  /**
   * Parse a timeframe string (e.g., "3-6 months", "8 weeks", "3 months") into months.
   * Returns the lower bound if a range is given.
   */
  private parseTimeframeMonths(timeline: string | null | undefined): number {
    if (!timeline) return 3; // Default: 3 months

    const lower = timeline.toLowerCase();

    // Try "X-Y months"
    const monthsRange = lower.match(/(\d+)\s*[-–]\s*(\d+)\s*month/);
    if (monthsRange) return parseInt(monthsRange[1]);

    // Try "X months"
    const monthsSingle = lower.match(/(\d+)\s*month/);
    if (monthsSingle) return parseInt(monthsSingle[1]);

    // Try "X weeks" → convert to months
    const weeksMatch = lower.match(/(\d+)\s*week/);
    if (weeksMatch) return Math.max(1, Math.round(parseInt(weeksMatch[1]) / 4));

    return 3; // Default
  }

  // ============================
  // 8. AI Trend Analysis
  // ============================

  /**
   * Run AI trend analysis. Returns cached result if available,
   * otherwise invokes the analyze-trends edge function.
   */
  async analyzeTrends(): Promise<{ analysis: any; cached: boolean }> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    // Check cache first
    const cached = await this.getCachedAnalysis();
    if (cached) {
      return { analysis: cached.ai_analysis, cached: true };
    }

    // Build data
    const summary = await this.buildSummary();
    if (summary.report_count < 2) {
      throw new Error('Need at least 2 reports for trend analysis');
    }

    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    // Call edge function
    const { data, error } = await this.supabase.functions().invoke('analyze-trends', {
      body: {
        user_id: userId,
        profile_id: profileId,
        timelines: summary.timelines,
        targets: summary.targets,
      },
    });

    if (error) {
      console.error('[LongitudinalService] analyzeTrends invoke error:', error);
      throw new Error(`Analysis failed: ${error.message}`);
    }

    if (!data?.success) {
      throw new Error(data?.error ?? 'Analysis failed');
    }

    return { analysis: data.analysis, cached: false };
  }

  /**
   * Run backfill for ALL existing reports (one-time initialization).
   * Returns the result from the edge function.
   */
  async runFullBackfill(): Promise<{ success: boolean; count?: number; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      const { data, error } = await this.supabase.functions().invoke('backfill-biomarkers', {
        body: { user_id: userId, profile_id: profileId },
      });

      if (error) {
        return { success: false, error: error.message };
      }

      return {
        success: data?.success ?? false,
        count: data?.upserted ?? 0,
        error: data?.error,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { success: false, error: msg };
    }
  }

  /**
   * Refresh all active targets with latest biomarker values.
   * Called after a new report is processed and backfilled.
   */
  async refreshAllTargets(): Promise<void> {
    await this.updateTargetProgress();
  }

  /**
   * Invoke the backfill-biomarkers edge function for a specific report.
   * Fire-and-forget pattern — does not block the caller.
   */
  async triggerBackfill(reportId?: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    this.supabase.functions().invoke('backfill-biomarkers', {
      body: { user_id: userId, report_id: reportId, profile_id: profileId },
    }).then(({ data, error }) => {
      if (error) {
        console.warn('[LongitudinalService] Backfill error:', error);
      } else {
        console.log('[LongitudinalService] Backfill completed:', JSON.stringify(data));
      }
    }).catch((err: unknown) => {
      console.warn('[LongitudinalService] Backfill failed:', err);
    });
  }
}
