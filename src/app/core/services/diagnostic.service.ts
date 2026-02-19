import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import {
  DiagnosticReport,
  DiagnosticReportD2,
  DiagnosticFinding,
  DiagnosticFeedback,
  UrgencyLevel,
  D2Progress,
  CMOSummary,
  SpecialistFinding,
  VotingAuditEntry,
  SpecialistConsensusCard,
  MODEL_LABELS,
  type SpecialistType,
  type ConsensusLevel,
} from '../models/diagnostic.model';

@Injectable({ providedIn: 'root' })
export class DiagnosticService {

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
  // Diagnostic Reports
  // ============================

  /**
   * Load all diagnostic reports for the current user,
   * ordered by most recent first.
   */
  async loadDiagnosticReports(): Promise<DiagnosticReport[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('diagnostic_reports')
      .select('*, medical_records(original_file_name, report_date, lab_name, report_type)')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[DiagnosticService] loadDiagnosticReports error:', error.message);
      return [];
    }

    return data ?? [];
  }

  /**
   * Load a single diagnostic report by ID.
   */
  async getDiagnosticReport(reportId: string): Promise<DiagnosticReport | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    const { data, error } = await this.supabase
      .from('diagnostic_reports')
      .select('*, medical_records(original_file_name, report_date, lab_name, report_type)')
      .eq('id', reportId)
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .single();

    if (error) {
      console.error('[DiagnosticService] getDiagnosticReport error:', error.message);
      return null;
    }

    return data;
  }

  /**
   * Load diagnostic report for a specific medical record.
   */
  async getDiagnosticReportForRecord(medicalRecordId: string): Promise<DiagnosticReport | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    const { data, error } = await this.supabase
      .from('diagnostic_reports')
      .select('*, medical_records(original_file_name, report_date, lab_name, report_type)')
      .eq('medical_record_id', medicalRecordId)
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .maybeSingle();

    if (error) {
      console.error('[DiagnosticService] getDiagnosticReportForRecord error:', error.message);
      return null;
    }

    return data;
  }

  /**
   * Manually trigger diagnostic triage for a medical record.
   * Normally auto-triggered after report processing, but this allows re-running.
   */
  async triggerDiagnosticTriage(medicalRecordId: string): Promise<{ success: boolean; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      const { data, error } = await this.supabase
        .functions()
        .invoke('diagnostic-triage', {
          body: {
            medical_record_id: medicalRecordId,
            user_id: userId,
            profile_id: profileId,
          },
        });

      if (error) {
        console.error('[DiagnosticService] triggerDiagnosticTriage error:', error);
        return { success: false, error: error.message };
      }

      return data ?? { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[DiagnosticService] triggerDiagnosticTriage exception:', msg);
      return { success: false, error: msg };
    }
  }

  // ============================
  // Summary & Aggregation
  // ============================

  /**
   * Get the latest diagnostic report (for dashboard widget).
   */
  async getLatestDiagnosticReport(): Promise<DiagnosticReport | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    const { data, error } = await this.supabase
      .from('diagnostic_reports')
      .select('*, medical_records(original_file_name, report_date, lab_name, report_type)')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('status', 'completed')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('[DiagnosticService] getLatestDiagnosticReport error:', error.message);
      return null;
    }

    return data;
  }

  /**
   * Count findings by severity across all recent reports.
   * Useful for dashboard summary.
   */
  async getRecentFindingsSummary(): Promise<{
    total: number;
    critical: number;
    severe: number;
    moderate: number;
    mild: number;
    info: number;
    urgentReports: number;
  }> {
    const reports = await this.loadDiagnosticReports();
    const completed = reports.filter(r => r.status === 'completed');

    const summary = {
      total: 0,
      critical: 0,
      severe: 0,
      moderate: 0,
      mild: 0,
      info: 0,
      urgentReports: 0,
    };

    for (const report of completed) {
      const findings = (report.findings || []) as DiagnosticFinding[];
      summary.total += findings.length;

      for (const f of findings) {
        if (f.severity === 'critical') summary.critical++;
        else if (f.severity === 'severe') summary.severe++;
        else if (f.severity === 'moderate') summary.moderate++;
        else if (f.severity === 'mild') summary.mild++;
        else summary.info++;
      }

      if (report.urgency_level === 'urgent' || report.urgency_level === 'emergency') {
        summary.urgentReports++;
      }
    }

    return summary;
  }

  // ============================
  // Existing Records Detection
  // ============================

  /**
   * Check if the user has ANY processed medical records (with extracted results)
   * that don't yet have a corresponding diagnostic report.
   * Returns records that are eligible for triage.
   */
  async getRecordsWithoutDiagnosis(): Promise<{ id: string; original_file_name: string; report_date: string | null; report_type: string | null; result_count: number }[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    // 1. Get all completed medical records that have results
    const { data: records, error: recErr } = await this.supabase
      .from('medical_records')
      .select('id, original_file_name, report_date, report_type, processing_status')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('processing_status', 'completed')
      .order('created_at', { ascending: false });

    if (recErr || !records?.length) return [];

    // 2. Get all existing diagnostic report medical_record_ids
    const { data: diagReports } = await this.supabase
      .from('diagnostic_reports')
      .select('medical_record_id')
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    const diagRecordIds = new Set((diagReports ?? []).map(d => d.medical_record_id));

    // 3. For each record WITHOUT a diagnostic report, count its results
    const eligible: { id: string; original_file_name: string; report_date: string | null; report_type: string | null; result_count: number }[] = [];

    for (const rec of records) {
      if (diagRecordIds.has(rec.id)) continue; // already has a diagnostic report

      const { count } = await this.supabase
        .from('medical_record_results')
        .select('id', { count: 'exact', head: true })
        .eq('medical_record_id', rec.id)
        .eq('user_id', userId)
        .eq('profile_id', profileId);

      if (count && count > 0) {
        eligible.push({
          id: rec.id,
          original_file_name: rec.original_file_name,
          report_date: rec.report_date,
          report_type: rec.report_type,
          result_count: count,
        });
      }
    }

    return eligible;
  }

  /**
   * Check if the user has any medical records at all (even without results).
   * Used to distinguish between "no records uploaded" and "records exist but no triage yet".
   */
  async hasAnyProcessedRecords(): Promise<boolean> {
    const profileId = this.getProfileId();
    if (!profileId) return false;

    const userId = await this.getUserId();
    if (!userId) return false;

    const { count } = await this.supabase
      .from('medical_records')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('processing_status', 'completed');

    return (count ?? 0) > 0;
  }

  /**
   * Trigger diagnostic triage for ALL eligible records (records with results but no diagnostic report).
   * Returns number of records triggered.
   */
  async triggerDiagnosticTriageForAllRecords(): Promise<{ triggered: number; errors: string[] }> {
    const eligible = await this.getRecordsWithoutDiagnosis();
    const errors: string[] = [];
    let triggered = 0;

    for (const rec of eligible) {
      const result = await this.triggerDiagnosticTriage(rec.id);
      if (result.success) {
        triggered++;
      } else {
        errors.push(`${rec.original_file_name}: ${result.error}`);
      }
    }

    return { triggered, errors };
  }

  // ============================
  // Helpers
  // ============================

  /**
   * Get the highest urgency level from a list of findings.
   */
  getHighestUrgency(findings: DiagnosticFinding[]): UrgencyLevel {
    let highest: UrgencyLevel = 'routine';

    for (const f of findings) {
      if (f.severity === 'critical') return 'emergency';
      if (f.severity === 'severe') highest = 'urgent';
      if (f.severity === 'moderate' && highest === 'routine') highest = 'soon';
    }

    return highest;
  }

  /**
   * Sort findings by severity (most critical first).
   */
  sortFindingsBySeverity(findings: DiagnosticFinding[]): DiagnosticFinding[] {
    const order: Record<string, number> = {
      critical: 0, severe: 1, moderate: 2, mild: 3, info: 4,
    };
    return [...findings].sort(
      (a, b) => (order[a.severity] ?? 5) - (order[b.severity] ?? 5)
    );
  }

  /**
   * Group findings by category.
   */
  groupFindingsByCategory(findings: DiagnosticFinding[]): Map<string, DiagnosticFinding[]> {
    const map = new Map<string, DiagnosticFinding[]>();
    for (const f of findings) {
      const cat = f.category;
      if (!map.has(cat)) map.set(cat, []);
      map.get(cat)!.push(f);
    }
    return map;
  }

  /**
   * Build a diagnostic context string for AI doctor chat.
   * When D2 analysis is available, use CMO summary + specialist findings for richer context.
   * Falls back to D1 findings otherwise.
   */
  async buildDiagnosticContext(): Promise<string> {
    const report = await this.getLatestDiagnosticReport() as DiagnosticReportD2 | null;
    if (!report || report.status !== 'completed') return '';

    // If D2 analysis is available, use it for richer context
    if (report.d2_status === 'completed' && report.d2_cmo_summary) {
      return this.buildD2DiagnosticContext(report);
    }

    // Fallback to D1 findings
    const findings = (report.findings || []) as DiagnosticFinding[];
    if (!findings.length) return '';

    const lines: string[] = [];
    lines.push('## LATEST DIAGNOSTIC ANALYSIS');
    lines.push(`Urgency: ${report.urgency_level?.toUpperCase()}`);
    if (report.summary) {
      lines.push(`Summary: ${report.summary}`);
    }
    lines.push('');

    const sorted = this.sortFindingsBySeverity(findings);
    for (const f of sorted) {
      lines.push(`### [${f.severity.toUpperCase()}] ${f.title}`);
      lines.push(f.details);
      if (f.affected_tests.length) {
        lines.push(`Tests: ${f.affected_tests.join(', ')}`);
      }
      if (f.recommendations.length) {
        lines.push(`Recommendations: ${f.recommendations.join('; ')}`);
      }
      lines.push('');
    }

    if (report.recommended_tests && report.recommended_tests.length) {
      lines.push('### RECOMMENDED FOLLOW-UP TESTS');
      lines.push(report.recommended_tests.join(', '));
      lines.push('');
    }

    if (report.recommended_actions && report.recommended_actions.length) {
      lines.push('### RECOMMENDED ACTIONS');
      for (const action of report.recommended_actions) {
        lines.push(`- ${action}`);
      }
    }

    return lines.join('\n');
  }

  /**
   * Build diagnostic context from D2 specialist analysis.
   */
  private buildD2DiagnosticContext(report: DiagnosticReportD2): string {
    const cmo = report.d2_cmo_summary!;
    const lines: string[] = [];

    lines.push('## LATEST DIAGNOSTIC ANALYSIS (Specialist Consensus)');
    lines.push(`Overall Assessment: ${cmo.overall_assessment}`);
    lines.push(`Health Score: ${cmo.health_score_label}`);
    lines.push(`Urgency: ${cmo.urgency_level.toUpperCase()}`);
    lines.push('');

    if (cmo.primary_concerns.length > 0) {
      lines.push('### PRIMARY CONCERNS');
      for (const concern of cmo.primary_concerns) {
        lines.push(`- **${concern.condition}** (confidence: ${Math.round(concern.confidence * 100)}%)`);
        lines.push(`  Root cause: ${concern.root_cause_explanation}`);
        lines.push(`  If untreated: ${concern.consequence_if_untreated}`);
        lines.push(`  Specialists agreed: ${concern.specialists_agreed.join(', ')}`);
      }
      lines.push('');
    }

    if (cmo.unified_causal_chain.length > 0) {
      lines.push('### CAUSAL CHAIN');
      for (const link of cmo.unified_causal_chain) {
        lines.push(`- ${link.from} -> ${link.to}: ${link.explanation}`);
      }
      lines.push('');
    }

    if (cmo.medication_alerts.length > 0) {
      lines.push('### MEDICATION ALERTS');
      for (const alert of cmo.medication_alerts) {
        lines.push(`- ${alert.medication}: ${alert.alert} [${alert.severity}]`);
      }
      lines.push('');
    }

    if (cmo.positive_findings.length > 0) {
      lines.push('### POSITIVE FINDINGS');
      for (const positive of cmo.positive_findings) {
        lines.push(`- ${positive}`);
      }
    }

    // Add specialist details for depth
    if (report.d2_specialist_findings?.length) {
      lines.push('');
      lines.push('### SPECIALIST DETAILS');
      for (const spec of report.d2_specialist_findings) {
        if (!spec.relevant || spec.consolidated_findings.length === 0) continue;
        for (const finding of spec.consolidated_findings) {
          lines.push(`- [${spec.specialist_name}] ${finding.title} (${finding.severity}): ${finding.clinical_reasoning}`);
        }
      }
    }

    return lines.join('\n');
  }

  // ============================
  // D2 — Specialist Analysis (Chained Edge Functions)
  // ============================

  /**
   * Initialize D2 analysis: sets up the diagnostic report for processing.
   * Must be called before specialist batches.
   */
  async initD2Analysis(reportId: string): Promise<{ success: boolean; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      // Set report status to processing with initial progress
      const allSpecialists = [
        'endocrinologist', 'cardiologist', 'nephrologist', 'hepatologist',
        'hematologist', 'nutritionist', 'immunologist',
        'metabolic_specialist', 'pharmacologist', 'cmo',
      ];

      const SPECIALIST_NAMES: Record<string, string> = {
        endocrinologist: 'Dr. Mehta', cardiologist: 'Dr. Sharma',
        nephrologist: 'Dr. Reddy', hepatologist: 'Dr. Patel',
        hematologist: 'Dr. Iyer', nutritionist: 'Dr. Krishnan',
        immunologist: 'Dr. Venkat', pharmacologist: 'Dr. Kapoor',
        metabolic_specialist: 'Dr. Gupta', cmo: 'Dr. Agarwal',
      };

      const progress = {
        total_specialists: 10,
        completed_specialists: 0,
        current_phase: 'specialists',
        specialists: allSpecialists.map(type => ({
          specialist_type: type,
          specialist_name: SPECIALIST_NAMES[type] ?? type,
          status: 'pending',
        })),
        started_at: new Date().toISOString(),
      };

      const { error } = await this.supabase
        .from('diagnostic_reports')
        .update({
          d2_status: 'processing',
          d2_started_at: new Date().toISOString(),
          d2_progress: progress,
          d2_specialist_findings: [],
          d2_cmo_summary: null,
          d2_pharmacologist_review: null,
          d2_total_cost: 0,
          d2_models_used: [],
          d2_error_message: null,
          d2_completed_at: null,
        })
        .eq('id', reportId)
        .eq('user_id', userId)
        .eq('profile_id', profileId);

      if (error) {
        console.error('[DiagnosticService] initD2Analysis error:', error.message);
        return { success: false, error: error.message };
      }

      return { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      return { success: false, error: msg };
    }
  }

  /**
   * Run a batch of specialists via the run-specialist-batch edge function.
   * Each batch runs 1-2 specialists with 3-model voting consensus.
   */
  async runSpecialistBatch(
    reportId: string,
    specialists: string[],
    medicalRecordId: string,
  ): Promise<{ success: boolean; results?: any[]; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      const { data, error } = await this.supabase
        .functions()
        .invoke('run-specialist-batch', {
          body: {
            report_id: reportId,
            specialists,
            user_id: userId,
            medical_record_id: medicalRecordId,
            profile_id: profileId,
          },
        });

      if (error) {
        console.error(`[DiagnosticService] runSpecialistBatch [${specialists.join(',')}] error:`, error);
        return { success: false, error: error.message };
      }

      return data ?? { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error(`[DiagnosticService] runSpecialistBatch exception:`, msg);
      return { success: false, error: msg };
    }
  }

  /**
   * Run the pharmacologist analysis via the run-pharmacologist edge function.
   */
  async runPharmacologist(
    reportId: string,
    medicalRecordId: string,
  ): Promise<{ success: boolean; skipped?: boolean; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      const { data, error } = await this.supabase
        .functions()
        .invoke('run-pharmacologist', {
          body: {
            report_id: reportId,
            user_id: userId,
            medical_record_id: medicalRecordId,
            profile_id: profileId,
          },
        });

      if (error) {
        console.error('[DiagnosticService] runPharmacologist error:', error);
        return { success: false, error: error.message };
      }

      return data ?? { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[DiagnosticService] runPharmacologist exception:', msg);
      return { success: false, error: msg };
    }
  }

  /**
   * Run the CMO synthesis via the run-cmo-synthesis edge function.
   * This is the final step that produces the unified assessment.
   */
  async runCMOSynthesis(
    reportId: string,
    medicalRecordId: string,
  ): Promise<{ success: boolean; d2_status?: string; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      const { data, error } = await this.supabase
        .functions()
        .invoke('run-cmo-synthesis', {
          body: {
            report_id: reportId,
            user_id: userId,
            medical_record_id: medicalRecordId,
            profile_id: profileId,
          },
        });

      if (error) {
        console.error('[DiagnosticService] runCMOSynthesis error:', error);
        return { success: false, error: error.message };
      }

      return data ?? { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[DiagnosticService] runCMOSynthesis exception:', msg);
      return { success: false, error: msg };
    }
  }

  /**
   * Determine the resume phase for a failed D2 analysis.
   * Returns which step to resume from based on existing progress,
   * or null if a full re-run is needed.
   */
  async getD2ResumePhase(reportId: string): Promise<{
    phase: 'specialists' | 'pharmacologist' | 'cmo' | null;
    completedSpecialists: string[];
    hasPharmacologist: boolean;
    hasCMO: boolean;
    specialistCount: number;
  }> {
    const profileId = this.getProfileId();
    if (!profileId) return { phase: null, completedSpecialists: [], hasPharmacologist: false, hasCMO: false, specialistCount: 0 };

    const { data: report } = await this.supabase
      .from('diagnostic_reports')
      .select('d2_status, d2_progress, d2_specialist_findings, d2_pharmacologist_review, d2_cmo_summary')
      .eq('id', reportId)
      .eq('profile_id', profileId)
      .maybeSingle();

    if (!report) return { phase: null, completedSpecialists: [], hasPharmacologist: false, hasCMO: false, specialistCount: 0 };

    const findings = report.d2_specialist_findings ?? [];
    const hasPharm = report.d2_pharmacologist_review != null;
    const hasCMO = report.d2_cmo_summary != null;
    const specialistCount = Array.isArray(findings) ? findings.length : 0;

    // Figure out which specialists completed
    const completedSpecialists = Array.isArray(findings)
      ? findings.map((f: any) => f.specialist_type).filter(Boolean)
      : [];

    // If we have specialists but no CMO → resume from pharmacologist or CMO
    if (specialistCount >= 1) {
      if (hasPharm) {
        // Both specialists and pharmacologist done, only CMO missing
        return { phase: 'cmo', completedSpecialists, hasPharmacologist: true, hasCMO, specialistCount };
      }
      // Specialists done, pharmacologist missing
      return { phase: 'pharmacologist', completedSpecialists, hasPharmacologist: false, hasCMO, specialistCount };
    }

    // No specialists → need full re-run
    return { phase: null, completedSpecialists: [], hasPharmacologist: false, hasCMO: false, specialistCount: 0 };
  }

  /**
   * Prepare a failed report for resume by setting status back to 'processing'
   * without wiping existing specialist findings.
   */
  async prepareForResume(reportId: string): Promise<{ success: boolean; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      const { error } = await this.supabase
        .from('diagnostic_reports')
        .update({
          d2_status: 'processing',
          d2_error_message: null,
          d2_completed_at: null,
        })
        .eq('id', reportId)
        .eq('user_id', userId)
        .eq('profile_id', profileId);

      if (error) return { success: false, error: error.message };
      return { success: true };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : String(err) };
    }
  }

  /**
   * Legacy: Trigger D2 specialist analysis via the single run-full-diagnosis edge function.
   * Kept for backward compatibility but the chained approach is preferred.
   */
  async triggerSpecialistAnalysis(medicalRecordId: string): Promise<{ success: boolean; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    // Refresh session first to avoid 401 errors on long-running edge functions
    const { data: sessionData, error: refreshError } = await this.supabase.client.auth.refreshSession();
    if (refreshError) {
      console.warn('[DiagnosticService] Session refresh failed, proceeding with current session:', refreshError.message);
    }

    const userId = sessionData?.session?.user?.id ?? await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      const { data, error } = await this.supabase
        .functions()
        .invoke('run-full-diagnosis', {
          body: {
            medical_record_id: medicalRecordId,
            user_id: userId,
            profile_id: profileId,
          },
        });

      if (error) {
        console.error('[DiagnosticService] triggerSpecialistAnalysis error:', error);
        return { success: false, error: error.message };
      }

      return data ?? { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[DiagnosticService] triggerSpecialistAnalysis exception:', msg);
      return { success: false, error: msg };
    }
  }

  /**
   * Load a diagnostic report with all D2 fields.
   */
  async loadD2Report(reportId: string): Promise<DiagnosticReportD2 | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    const { data, error } = await this.supabase
      .from('diagnostic_reports')
      .select('*, medical_records(original_file_name, report_date, lab_name, report_type)')
      .eq('id', reportId)
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .single();

    if (error) {
      console.error('[DiagnosticService] loadD2Report error:', error.message);
      return null;
    }

    return data as DiagnosticReportD2;
  }

  /**
   * Poll D2 progress for live UI updates.
   * Returns d2_status and d2_progress fields only.
   */
  async pollD2Progress(reportId: string): Promise<{
    d2_status: string | null;
    d2_progress: D2Progress | null;
  }> {
    const profileId = this.getProfileId();
    if (!profileId) return { d2_status: null, d2_progress: null };

    const userId = await this.getUserId();
    if (!userId) return { d2_status: null, d2_progress: null };

    const { data, error } = await this.supabase
      .from('diagnostic_reports')
      .select('d2_status, d2_progress')
      .eq('id', reportId)
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .single();

    if (error) {
      console.error('[DiagnosticService] pollD2Progress error:', error.message);
      return { d2_status: null, d2_progress: null };
    }

    return {
      d2_status: data?.d2_status ?? null,
      d2_progress: data?.d2_progress as D2Progress | null,
    };
  }

  /**
   * Check if a report has completed D2 analysis.
   */
  hasD2Analysis(report: DiagnosticReport): boolean {
    const d2 = report as DiagnosticReportD2;
    return d2.d2_status === 'completed' || d2.d2_status === 'partial';
  }

  /**
   * Submit user feedback for a diagnostic report.
   */
  async submitFeedback(feedback: DiagnosticFeedback): Promise<{ success: boolean; error?: string }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    const { error } = await this.supabase
      .from('diagnostic_feedback')
      .insert({
        user_id: userId,
        profile_id: profileId,
        diagnostic_report_id: feedback.diagnostic_report_id,
        rating: feedback.rating,
        helpful: feedback.helpful,
        feedback_text: feedback.feedback_text,
        feedback_category: feedback.feedback_category,
      });

    if (error) {
      console.error('[DiagnosticService] submitFeedback error:', error.message);
      return { success: false, error: error.message };
    }

    return { success: true };
  }

  /**
   * Load all diagnostic reports with D2 fields for the current user.
   */
  async loadDiagnosticReportsD2(): Promise<DiagnosticReportD2[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('diagnostic_reports')
      .select('*, medical_records(original_file_name, report_date, lab_name, report_type)')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[DiagnosticService] loadDiagnosticReportsD2 error:', error.message);
      return [];
    }

    return (data ?? []) as DiagnosticReportD2[];
  }

  // ============================
  // Voting Audit Log (Consensus Panel)
  // ============================

  /**
   * Load all voting audit log entries for a specific diagnostic report.
   * Groups by specialist_type for the consensus panel display.
   */
  async loadVotingAuditLog(reportId: string): Promise<VotingAuditEntry[]> {
    if (!reportId) return [];

    const { data, error } = await this.supabase
      .from('voting_audit_log')
      .select('*')
      .eq('diagnostic_report_id', reportId)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('[DiagnosticService] loadVotingAuditLog error:', error.message);
      return [];
    }

    return (data ?? []) as VotingAuditEntry[];
  }

  /**
   * Build consensus cards from raw audit log entries.
   * Groups by specialist and analyzes model agreement.
   */
  buildConsensusCards(auditEntries: VotingAuditEntry[]): SpecialistConsensusCard[] {
    const grouped = new Map<string, VotingAuditEntry[]>();
    for (const entry of auditEntries) {
      const key = entry.specialist_type;
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)!.push(entry);
    }

    const cards: SpecialistConsensusCard[] = [];
    for (const [specialistType, entries] of grouped) {
      const successfulEntries = entries.filter(e => e.success);

      const models = entries.map(entry => {
        const parsed = entry.parsed_response as Record<string, unknown> | null;
        const findings = (parsed?.['consolidated_findings'] as unknown[]) ?? [];
        const primaryConcerns = (parsed?.['primary_concerns'] as unknown[]) ?? [];

        // Extract key finding (first finding title or first concern)
        let keyFinding: string | null = null;
        let severity: string | null = null;
        let confidence: number | null = null;

        if (findings.length > 0) {
          const first = findings[0] as Record<string, unknown>;
          keyFinding = (first?.['title'] as string) ?? null;
          severity = (first?.['severity'] as string) ?? null;
          confidence = (first?.['confidence'] as number) ?? null;
        } else if (primaryConcerns.length > 0) {
          const first = primaryConcerns[0] as Record<string, unknown>;
          keyFinding = (first?.['condition'] as string) ?? null;
          confidence = (first?.['confidence'] as number) ?? null;
        }

        return {
          model_id: entry.model_id,
          model_label: MODEL_LABELS[entry.model_id] ?? entry.model_id,
          success: entry.success,
          latency_ms: entry.latency_ms,
          cost_estimate: entry.cost_estimate,
          findings_count: findings.length || primaryConcerns.length,
          key_finding: keyFinding,
          severity,
          confidence,
        };
      });

      // Determine consensus level
      let consensusLevel: ConsensusLevel = 'single';
      if (successfulEntries.length === 3) {
        // Check if findings are similar across models
        const findingTitles = models
          .filter(m => m.success && m.key_finding)
          .map(m => m.key_finding!.toLowerCase().split(' ').slice(0, 3).join(' '));
        const uniqueTitles = new Set(findingTitles);
        if (uniqueTitles.size <= 1) consensusLevel = 'full';
        else if (uniqueTitles.size === 2) consensusLevel = 'majority';
        else consensusLevel = 'split';
      } else if (successfulEntries.length === 2) {
        consensusLevel = 'majority';
      }

      const totalFindings = models.reduce((sum, m) => sum + m.findings_count, 0);

      cards.push({
        specialist_type: specialistType as SpecialistType,
        specialist_name: entries[0]?.specialist_type ?? specialistType,
        models,
        consensus_level: consensusLevel,
        total_findings: totalFindings,
      });
    }

    // Sort: specialists first, then pharmacologist, then CMO
    const order: Record<string, number> = { cmo: 99, pharmacologist: 98 };
    cards.sort((a, b) => (order[a.specialist_type] ?? 0) - (order[b.specialist_type] ?? 0));

    return cards;
  }

  // ============================
  // Audit Test Statuses
  // ============================

  /**
   * Trigger the AI-powered audit of all test result statuses.
   */
  async triggerStatusAudit(): Promise<{
    success: boolean;
    corrections_count?: number;
    total_results?: number;
    corrections?: { test_name: string; from: string; to: string; reasoning: string }[];
    error?: string;
  }> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) return { success: false, error: 'Not authenticated' };

    try {
      const { data, error } = await this.supabase
        .functions()
        .invoke('audit-test-statuses', {
          body: { user_id: userId, profile_id: profileId },
        });

      if (error) {
        console.error('[DiagnosticService] triggerStatusAudit error:', error.message);
        return { success: false, error: error.message };
      }

      return data ?? { success: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('[DiagnosticService] triggerStatusAudit exception:', msg);
      return { success: false, error: msg };
    }
  }
}
