// ============================
// Report Export Service
// Aggregates ALL health data into a structured report object for PDF generation
// ============================

import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { ProfileService } from './profile.service';
import { HealthProfileService } from './health-profile.service';
import { DiagnosticService } from './diagnostic.service';
import { TreatmentService } from './treatment.service';
import { LongitudinalService } from './longitudinal.service';
import { ChecklistService } from './checklist.service';
import { WearableService } from './wearable.service';
import { DiaryService } from './diary.service';
import { UserProfile } from '../models/user-profile.model';
import { DiagnosticReport, DiagnosticFinding, DiagnosticReportD2, CMOSummary } from '../models/diagnostic.model';
import { TreatmentPlan, FinalPlan, FinalFindingTreated } from '../models/treatment.model';
import { LongitudinalSummary, BiomarkerTimeline, TreatmentTarget } from '../models/longitudinal.model';
import { WearableData } from '../models/wearable.model';
import { ChecklistAdherence } from '../models/checklist.model';
import { MedicationAdherenceService } from './medication-adherence.service';
import { MedicationAdherenceStats, MedicationIncident } from '../models/medication-adherence.model';

// ============================
// Report Interface
// ============================

export interface HealthReport {
  generated_at: string;
  patient: PatientInfo;
  reports_summary: ReportsSummary;
  diagnosis: DiagnosisSection | null;
  treatment: TreatmentSection | null;
  longitudinal: LongitudinalSection | null;
  adherence: AdherenceSection | null;
  medication_adherence: MedAdherenceSection | null;
  wearable: WearableSection | null;
  body_composition: BodyCompSection | null;
  diary: DiarySection | null;
  profile_details: ProfileDetailsSection | null;
}

export interface PatientInfo {
  name: string;
  age?: number;
  gender?: string;
  blood_type?: string;
  height_cm?: number;
  weight_kg?: number;
  bmi?: number;
}

export interface ReportsSummary {
  total_reports: number;
  reports: { date: string; name: string; lab?: string; type?: string }[];
}

export interface DiagnosisSection {
  date: string;
  urgency_level: string;
  summary: string;
  findings: {
    title: string;
    severity: string;
    category: string;
    details: string;
    affected_tests: string[];
    recommendations: string[];
    confidence: number;
  }[];
  recommended_tests: string[];
  recommended_actions: string[];
  cmo_summary?: string;
}

export interface TreatmentSection {
  date: string;
  status: string;
  overall_summary: string;
  health_score_projection?: { current: number; projected_3_months: number; projected_6_months: number };
  total_monthly_cost?: string;
  key_message?: string;
  findings_treated: {
    finding: string;
    tier: number;
    tier_label: string;
    current_value: string;
    target_value: string;
    expected_timeline: string;
    lifestyle: { action: string; frequency: string; impact: string }[];
    supplements: { name: string; dosage: string; timing: string }[];
    medications: { name: string; dosage: string; timing: string }[];
    safety_notes: string[];
  }[];
  retest_schedule: { test: string; when: string; why: string }[];
  doctor_visits: { specialist: string; reason: string; urgency: string }[];
}

export interface LongitudinalSection {
  report_count: number;
  date_range_start: string | null;
  date_range_end: string | null;
  improving_count: number;
  worsening_count: number;
  stable_count: number;
  target_achieved_count: number;
  biomarkers: {
    name: string;
    unit: string | null;
    latest_value: number;
    latest_status: string;
    previous_value: number | null;
    change_percent: number | null;
    trend: string;
    ref_min: number | null;
    ref_max: number | null;
  }[];
  targets: {
    name: string;
    baseline_value: number;
    latest_value: number | null;
    target_value: number | null;
    target_direction: string | null;
    progress_pct: number | null;
    status: string;
  }[];
}

export interface AdherenceSection {
  days_tracked: number;
  overall_pct: number;
  current_streak: number;
  categories: { name: string; pct: number | null }[];
  weekly_averages: { week: string; pct: number }[];
}

export interface MedAdherenceSection {
  per_medication: {
    name: string;
    adherence_pct: number;
    taken: number;
    missed: number;
    skipped: number;
    streak: number;
    active_incidents: number;
  }[];
  active_incidents: {
    medication_name: string;
    type: string;
    severity: string;
    description: string;
  }[];
}

export interface WearableSection {
  days_logged: number;
  averages: {
    sleep_hours: number | null;
    resting_hr: number | null;
    steps: number | null;
    spo2: number | null;
    stress: number | null;
    active_minutes: number | null;
  };
  latest: WearableData | null;
}

export interface BodyCompSection {
  scans: number;
  latest: any;
  trend: { weight_change: number; fat_change: number } | null;
}

export interface DiarySection {
  total_entries: number;
  recent_days: number;
}

export interface ProfileDetailsSection {
  conditions: { name: string; status: string; severity?: string }[];
  medications: { name: string; dosage?: string; frequency?: string }[];
  allergies: { allergen: string; severity?: string; type?: string }[];
  lifestyle: {
    diet_type?: string;
    smoking_status?: string;
    alcohol_frequency?: string;
    exercise_frequency?: string;
    sleep_hours?: number;
    stress_level?: number;
  } | null;
}

// ============================
// Service
// ============================

@Injectable({ providedIn: 'root' })
export class ReportExportService {

  constructor(
    private supabase: SupabaseService,
    private profileService: ProfileService,
    private healthProfileService: HealthProfileService,
    private diagnosticService: DiagnosticService,
    private treatmentService: TreatmentService,
    private longitudinalService: LongitudinalService,
    private checklistService: ChecklistService,
    private wearableService: WearableService,
    private diaryService: DiaryService,
    private medAdherenceService: MedicationAdherenceService,
  ) {}

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }

  /**
   * Aggregate all health data into a structured report object.
   */
  async aggregateReportData(): Promise<HealthReport> {
    const [
      fullProfile,
      diagReport,
      treatmentPlan,
      longitudinalSummary,
      adherenceHistory,
      medAdherenceData,
      wearableEntries,
      bodyCompScans,
      diaryStats,
      reportsList,
    ] = await Promise.all([
      this.profileService.loadFullProfile().catch(() => ({ profile: null, conditions: [], surgeries: [], familyMembers: [], lifestyle: null, womensHealth: null, medications: [], allergies: [] })),
      this.diagnosticService.getLatestDiagnosticReport().catch(() => null),
      this.treatmentService.getLatestCompletedPlan().catch(() => null),
      this.longitudinalService.buildSummary().catch(() => null),
      this.checklistService.getAdherenceHistory(30).catch(() => []),
      this.getMedAdherenceData(),
      this.getRecentWearableData(),
      this.getRecentBodyComp(),
      this.getDiaryStats(),
      this.getReportsList(),
    ]);

    const profile = fullProfile.profile;

    // Use active health profile info (multi-profile aware), fall back to user_profiles
    const activeHp = this.healthProfileService.activeProfile();
    const patientName = activeHp?.name || profile?.full_name || 'Patient';
    const patientAge = activeHp?.age ?? (profile?.date_of_birth ? this.calculateAge(profile.date_of_birth) : undefined);
    const patientGender = activeHp?.gender || profile?.sex;
    const patientBloodType = activeHp?.blood_type || profile?.blood_type;
    const patientHeightCm = activeHp?.height_cm ?? profile?.height_cm;
    const patientWeightKg = activeHp?.weight_kg ?? profile?.weight_kg;

    return {
      generated_at: new Date().toISOString(),

      patient: {
        name: patientName,
        age: patientAge ?? undefined,
        gender: patientGender ?? undefined,
        blood_type: patientBloodType ?? undefined,
        height_cm: patientHeightCm ?? undefined,
        weight_kg: patientWeightKg ?? undefined,
        bmi: profile?.bmi,
      },

      reports_summary: {
        total_reports: reportsList.length,
        reports: reportsList.map((r: any) => ({
          date: r.report_date || r.created_at,
          name: r.original_file_name || r.report_name || 'Blood Report',
          lab: r.lab_name,
          type: r.report_type,
        })),
      },

      diagnosis: this.buildDiagnosisSection(diagReport),
      treatment: this.buildTreatmentSection(treatmentPlan),
      longitudinal: this.buildLongitudinalSection(longitudinalSummary),
      adherence: this.buildAdherenceSection(adherenceHistory),
      medication_adherence: medAdherenceData,
      wearable: this.buildWearableSection(wearableEntries),
      body_composition: this.buildBodyCompSection(bodyCompScans),
      diary: diaryStats,

      profile_details: {
        conditions: fullProfile.conditions.map((c: any) => ({
          name: c.condition_name,
          status: c.status || 'active',
          severity: c.severity,
        })),
        medications: fullProfile.medications.map((m: any) => ({
          name: m.medication_name || m.name,
          dosage: m.dosage,
          frequency: m.frequency,
        })),
        allergies: fullProfile.allergies.map((a: any) => ({
          allergen: a.allergen,
          severity: a.severity,
          type: a.allergy_type,
        })),
        lifestyle: fullProfile.lifestyle ? {
          diet_type: fullProfile.lifestyle.diet_type,
          smoking_status: fullProfile.lifestyle.smoking_status,
          alcohol_frequency: fullProfile.lifestyle.alcohol_frequency,
          exercise_frequency: fullProfile.lifestyle.exercise_frequency,
          sleep_hours: fullProfile.lifestyle.sleep_hours_avg,
          stress_level: fullProfile.lifestyle.stress_level,
        } : null,
      },
    };
  }

  // ==========================================
  // SECTION BUILDERS
  // ==========================================

  private buildDiagnosisSection(report: DiagnosticReport | null): DiagnosisSection | null {
    if (!report) return null;
    return {
      date: report.created_at || '',
      urgency_level: report.urgency_level,
      summary: report.summary || '',
      findings: (report.findings || []).map((f: DiagnosticFinding) => ({
        title: f.title,
        severity: f.severity,
        category: f.category,
        details: f.details,
        affected_tests: f.affected_tests || [],
        recommendations: f.recommendations || [],
        confidence: f.confidence,
      })),
      recommended_tests: report.recommended_tests || [],
      recommended_actions: report.recommended_actions || [],
    };
  }

  private buildTreatmentSection(plan: TreatmentPlan | null): TreatmentSection | null {
    if (!plan?.final_plan) return null;
    const fp = plan.final_plan;
    return {
      date: plan.created_at,
      status: plan.status,
      overall_summary: fp.overall_summary || '',
      health_score_projection: fp.health_score_projection ? {
        current: fp.health_score_projection.current,
        projected_3_months: fp.health_score_projection.projected_3_months,
        projected_6_months: fp.health_score_projection.projected_6_months,
      } : undefined,
      total_monthly_cost: fp.total_monthly_supplement_cost,
      key_message: fp.key_message,
      findings_treated: (fp.findings_treated || []).map((ft: FinalFindingTreated) => ({
        finding: ft.finding,
        tier: ft.tier,
        tier_label: ft.tier_label,
        current_value: ft.current_value,
        target_value: ft.target_value,
        expected_timeline: ft.expected_timeline,
        lifestyle: (ft.lifestyle || []).map(l => ({
          action: l.action,
          frequency: l.frequency,
          impact: l.impact,
        })),
        supplements: (ft.supplements || []).map(s => ({
          name: s.name,
          dosage: s.dosage,
          timing: s.timing,
        })),
        medications: (ft.medications || []).map(m => ({
          name: m.name,
          dosage: m.dosage,
          timing: m.timing,
        })),
        safety_notes: ft.safety_notes || [],
      })),
      retest_schedule: (fp.retest_schedule || []).map(r => ({
        test: r.test,
        when: r.when,
        why: r.why,
      })),
      doctor_visits: (fp.doctor_visits_needed || []).map(d => ({
        specialist: d.specialist,
        reason: d.reason,
        urgency: d.urgency,
      })),
    };
  }

  private buildLongitudinalSection(summary: LongitudinalSummary | null): LongitudinalSection | null {
    if (!summary || summary.report_count < 2) return null;
    return {
      report_count: summary.report_count,
      date_range_start: summary.date_range_start,
      date_range_end: summary.date_range_end,
      improving_count: summary.improving_count,
      worsening_count: summary.worsening_count,
      stable_count: summary.stable_count,
      target_achieved_count: summary.target_achieved_count,
      biomarkers: summary.timelines.map((t: BiomarkerTimeline) => ({
        name: t.biomarker_name,
        unit: t.unit,
        latest_value: t.latest_value,
        latest_status: t.latest_status,
        previous_value: t.previous_value,
        change_percent: t.change_percent,
        trend: t.trend,
        ref_min: t.ref_min,
        ref_max: t.ref_max,
      })),
      targets: summary.targets.map((t: TreatmentTarget) => ({
        name: t.biomarker_name,
        baseline_value: t.baseline_value,
        latest_value: t.latest_value,
        target_value: t.target_value,
        target_direction: t.target_direction,
        progress_pct: t.progress_pct,
        status: t.status,
      })),
    };
  }

  private buildAdherenceSection(history: ChecklistAdherence[]): AdherenceSection | null {
    if (!history.length) return null;

    const overall_pct = history.reduce((sum, d) => sum + (d.adherence_pct || 0), 0) / history.length;

    const categoryPct = (completedField: string, totalField: string): number | null => {
      const totals = history.reduce((acc, d) => {
        acc.completed += (d as any)[completedField] || 0;
        acc.total += (d as any)[totalField] || 0;
        return acc;
      }, { completed: 0, total: 0 });
      return totals.total > 0 ? +((totals.completed / totals.total) * 100).toFixed(1) : null;
    };

    // Weekly averages
    const weekMap = new Map<string, number[]>();
    for (const d of history) {
      const date = new Date(d.date);
      const weekStart = new Date(date);
      weekStart.setDate(date.getDate() - date.getDay());
      const key = weekStart.toISOString().split('T')[0];
      if (!weekMap.has(key)) weekMap.set(key, []);
      weekMap.get(key)!.push(d.adherence_pct || 0);
    }
    const weekly_averages = [...weekMap.entries()].map(([week, values]) => ({
      week,
      pct: +(values.reduce((a, b) => a + b, 0) / values.length).toFixed(1),
    })).sort((a, b) => a.week.localeCompare(b.week));

    return {
      days_tracked: history.length,
      overall_pct: +overall_pct.toFixed(1),
      current_streak: (history[0] as any)?.streak_days || 0,
      categories: [
        { name: 'Supplements', pct: categoryPct('supplement_completed', 'supplement_total') },
        { name: 'Medications', pct: categoryPct('medication_completed', 'medication_total') },
        { name: 'Lifestyle', pct: categoryPct('lifestyle_completed', 'lifestyle_total') },
        { name: 'Exercise', pct: categoryPct('exercise_completed', 'exercise_total') },
        { name: 'Diet', pct: categoryPct('diet_completed', 'diet_total') },
        { name: 'Sleep', pct: categoryPct('sleep_completed', 'sleep_total') },
      ],
      weekly_averages,
    };
  }

  private async getMedAdherenceData(): Promise<MedAdherenceSection | null> {
    try {
      const [stats, incidents] = await Promise.all([
        this.medAdherenceService.getAllAdherenceStats([], 30).catch(() => []),
        this.medAdherenceService.getIncidents(undefined, true).catch(() => []),
      ]);

      if (!stats.length && !incidents.length) return null;

      return {
        per_medication: stats.map(s => ({
          name: s.medication_name,
          adherence_pct: s.adherence_pct,
          taken: s.taken_count,
          missed: s.missed_count,
          skipped: s.skipped_count,
          streak: s.current_streak,
          active_incidents: s.active_incidents,
        })),
        active_incidents: incidents.map(i => ({
          medication_name: i.medication?.medication_name || 'Unknown',
          type: i.incident_type,
          severity: i.severity,
          description: i.description,
        })),
      };
    } catch {
      return null;
    }
  }

  private buildWearableSection(entries: WearableData[]): WearableSection | null {
    if (!entries.length) return null;

    const avg = (field: string): number | null => {
      const values = entries.map((d: any) => d[field]).filter((v: any) => v != null);
      return values.length ? +(values.reduce((a: number, b: number) => a + b, 0) / values.length).toFixed(1) : null;
    };

    return {
      days_logged: entries.length,
      averages: {
        sleep_hours: avg('sleep_duration_minutes') != null ? +(avg('sleep_duration_minutes')! / 60).toFixed(1) : null,
        resting_hr: avg('resting_heart_rate'),
        steps: avg('steps') != null ? Math.round(avg('steps')!) : null,
        spo2: avg('spo2_avg'),
        stress: avg('stress_score'),
        active_minutes: avg('active_minutes'),
      },
      latest: entries[0] || null,
    };
  }

  private buildBodyCompSection(scans: any[]): BodyCompSection | null {
    if (!scans.length) return null;
    return {
      scans: scans.length,
      latest: scans[0],
      trend: scans.length >= 2 ? {
        weight_change: (scans[0].weight_kg || 0) - (scans[scans.length - 1].weight_kg || 0),
        fat_change: (scans[0].body_fat_percent || 0) - (scans[scans.length - 1].body_fat_percent || 0),
      } : null,
    };
  }

  // ==========================================
  // DATA FETCHING HELPERS
  // ==========================================

  private async getRecentWearableData(): Promise<WearableData[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    try {
      const userId = await this.getUserId();
      const { data } = await this.supabase
        .from('wearable_data')
        .select('*')
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .order('date', { ascending: false })
        .limit(14);
      return data || [];
    } catch { return []; }
  }

  private async getRecentBodyComp(): Promise<any[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    try {
      const userId = await this.getUserId();
      const { data } = await this.supabase
        .from('body_composition')
        .select('*')
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .order('measured_at', { ascending: false })
        .limit(5);
      return data || [];
    } catch { return []; }
  }

  private async getDiaryStats(): Promise<DiarySection | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    try {
      const userId = await this.getUserId();
      const { count } = await this.supabase
        .from('lifestyle_diary')
        .select('id', { count: 'exact', head: true })
        .eq('user_id', userId)
        .eq('profile_id', profileId);
      return {
        total_entries: count || 0,
        recent_days: 0, // approximate
      };
    } catch {
      return null;
    }
  }

  private async getReportsList(): Promise<any[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    try {
      const userId = await this.getUserId();
      const { data } = await this.supabase
        .from('medical_records')
        .select('id, original_file_name, report_date, lab_name, report_type, created_at')
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .order('report_date', { ascending: false });
      return data || [];
    } catch { return []; }
  }

  // ==========================================
  // UTILITY
  // ==========================================

  private calculateAge(dateOfBirth: string): number {
    const dob = new Date(dateOfBirth);
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const m = today.getMonth() - dob.getMonth();
    if (m < 0 || (m === 0 && today.getDate() < dob.getDate())) age--;
    return age;
  }
}
