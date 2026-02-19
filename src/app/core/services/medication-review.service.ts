import { Injectable, signal, computed } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { MedicationsService } from './medications.service';
import { MedicationRecord } from '../models/medication.model';

// ============================
// Types
// ============================

export type ReviewStatus = 'pending' | 'running' | 'completed' | 'failed';
export type RiskLevel = 'low' | 'moderate' | 'high' | 'critical';
export type AlertSeverity = 'critical' | 'high' | 'moderate' | 'low' | 'info';
export type InteractionType = 'pharmacokinetic' | 'pharmacodynamic' | 'drug-supplement' | 'drug-food' | 'duplicate';
export type LifestyleCategory = 'alcohol' | 'exercise' | 'diet' | 'smoking' | 'hydration' | 'sun_exposure';

export interface CriticalAlert {
  severity: 'critical' | 'high';
  title: string;
  description: string;
  medications: string[];
  action_needed: string;
}

export interface ReviewInteraction {
  drug1: string;
  drug2: string;
  severity: AlertSeverity;
  type: InteractionType;
  mechanism: string;
  clinical_effect: string;
  recommendation: string;
  evidence: 'established' | 'probable' | 'theoretical';
}

export interface ScheduleEntry {
  name: string;
  instruction: string;
  reason: string;
}

export interface TimingOptimization {
  current_issues: string[];
  optimal_schedule: {
    wake_up_empty_stomach?: ScheduleEntry[];
    with_breakfast?: ScheduleEntry[];
    mid_morning?: ScheduleEntry[];
    with_lunch?: ScheduleEntry[];
    afternoon?: ScheduleEntry[];
    with_dinner?: ScheduleEntry[];
    bedtime?: ScheduleEntry[];
    as_needed?: ScheduleEntry[];
  };
  spacing_rules: {
    medications: string[];
    gap_hours: number;
    reason: string;
  }[];
}

export interface NutrientDepletion {
  nutrient: string;
  caused_by: string[];
  symptoms: string;
  supplement_suggestion: string;
}

export interface NutrientExcess {
  nutrient: string;
  sources: string[];
  total_daily: string;
  safe_limit: string;
  recommendation: string;
}

export interface AbsorptionConflict {
  nutrient: string;
  blocker: string;
  solution: string;
}

export interface NutrientAnalysis {
  depletions: NutrientDepletion[];
  excesses: NutrientExcess[];
  absorption_conflicts: AbsorptionConflict[];
}

export interface ConditionContradiction {
  medication: string;
  condition: string;
  risk: string;
  recommendation: string;
}

export interface LifestyleWarning {
  medication: string;
  warning: string;
  category: LifestyleCategory;
  recommendation: string;
}

export interface DurationAlert {
  medication: string;
  duration_months: number;
  concern: string;
  recommendation: string;
}

export interface MissingCompanion {
  current_medication: string;
  suggested_addition: string;
  reason: string;
}

export interface MedicationWarningBadge {
  warning_count: number;
  top_warning: string;
  severity: AlertSeverity;
}

export interface MedicationReviewData {
  critical_alerts: CriticalAlert[];
  interactions: ReviewInteraction[];
  timing_optimization: TimingOptimization;
  nutrient_analysis: NutrientAnalysis;
  condition_contradictions: ConditionContradiction[];
  lifestyle_warnings: LifestyleWarning[];
  duration_alerts: DurationAlert[];
  missing_companions: MissingCompanion[];
  good_practices: string[];
  per_medication_warnings: Record<string, MedicationWarningBadge>;
  overall_risk_level: RiskLevel;
  summary: string;
}

export interface MedicationReview {
  id: string;
  user_id: string;
  profile_id: string;
  status: ReviewStatus;
  medication_hash: string | null;
  medication_count: number;
  review_data: MedicationReviewData;
  medication_warnings: Record<string, MedicationWarningBadge>;
  optimal_schedule: Record<string, ScheduleEntry[]>;
  model_used: string | null;
  tokens_used: any;
  error_message: string | null;
  created_at: string;
  updated_at: string;
}

// ============================
// Display Constants
// ============================

export const RISK_LEVEL_CONFIG: Record<RiskLevel, { label: string; color: string; bgColor: string; icon: string }> = {
  low: {
    label: 'Low Risk',
    color: 'text-accent-700',
    bgColor: 'bg-accent-50 border-accent-200',
    icon: '✓',
  },
  moderate: {
    label: 'Moderate Risk',
    color: 'text-warning-700',
    bgColor: 'bg-warning-50 border-warning-200',
    icon: '⚡',
  },
  high: {
    label: 'High Risk',
    color: 'text-danger-700',
    bgColor: 'bg-danger-50 border-danger-200',
    icon: '⚠',
  },
  critical: {
    label: 'Critical',
    color: 'text-danger-800',
    bgColor: 'bg-danger-100 border-danger-300',
    icon: '🚨',
  },
};

export const SEVERITY_CONFIG: Record<AlertSeverity, { label: string; color: string; bgColor: string }> = {
  critical: { label: 'Critical', color: 'text-red-800', bgColor: 'bg-red-100 border-red-300' },
  high: { label: 'High', color: 'text-red-700', bgColor: 'bg-red-50 border-red-200' },
  moderate: { label: 'Moderate', color: 'text-amber-700', bgColor: 'bg-amber-50 border-amber-200' },
  low: { label: 'Low', color: 'text-yellow-700', bgColor: 'bg-yellow-50 border-yellow-200' },
  info: { label: 'Info', color: 'text-blue-700', bgColor: 'bg-blue-50 border-blue-200' },
};

export const SCHEDULE_SLOT_CONFIG: Record<string, { label: string; emoji: string; time: string }> = {
  wake_up_empty_stomach: { label: 'Wake Up (Empty Stomach)', emoji: '🌅', time: '6:00 AM' },
  with_breakfast: { label: 'With Breakfast', emoji: '🍳', time: '8:00 AM' },
  mid_morning: { label: 'Mid-Morning', emoji: '☕', time: '10:30 AM' },
  with_lunch: { label: 'With Lunch', emoji: '🍛', time: '1:00 PM' },
  afternoon: { label: 'Afternoon', emoji: '🕐', time: '4:00 PM' },
  with_dinner: { label: 'With Dinner', emoji: '🍽️', time: '8:00 PM' },
  bedtime: { label: 'Bedtime', emoji: '🌙', time: '10:00 PM' },
  as_needed: { label: 'As Needed', emoji: '📋', time: 'When Required' },
};

// ============================
// Service
// ============================

@Injectable({ providedIn: 'root' })
export class MedicationReviewService {
  // State signals
  latestReview = signal<MedicationReview | null>(null);
  reviewing = signal(false);
  reviewError = signal<string | null>(null);

  // Computed
  hasReview = computed(() => !!this.latestReview() && this.latestReview()!.status === 'completed');
  reviewData = computed((): MedicationReviewData | null => {
    const raw = this.latestReview()?.review_data;
    if (!raw) return null;
    // Normalize: ensure all array/object properties have safe defaults
    // (AI-generated JSON from DB may have missing fields)
    return {
      critical_alerts: raw.critical_alerts ?? [],
      interactions: raw.interactions ?? [],
      timing_optimization: raw.timing_optimization ?? { current_issues: [], optimal_schedule: {}, spacing_rules: [] },
      nutrient_analysis: raw.nutrient_analysis ?? { depletions: [], excesses: [], absorption_conflicts: [] },
      condition_contradictions: raw.condition_contradictions ?? [],
      lifestyle_warnings: raw.lifestyle_warnings ?? [],
      duration_alerts: raw.duration_alerts ?? [],
      missing_companions: raw.missing_companions ?? [],
      good_practices: raw.good_practices ?? [],
      per_medication_warnings: raw.per_medication_warnings ?? {},
      overall_risk_level: raw.overall_risk_level ?? 'low',
      summary: raw.summary ?? 'Analysis complete.',
    };
  });
  overallRisk = computed(() => this.reviewData()?.overall_risk_level ?? 'low');
  medicationWarnings = computed(() => this.latestReview()?.medication_warnings ?? {});
  criticalAlertCount = computed(() => this.reviewData()?.critical_alerts?.length ?? 0);
  interactionCount = computed(() => this.reviewData()?.interactions?.length ?? 0);

  // Change detection
  lastKnownHash = signal<string | null>(null);
  needsReview = computed(() => {
    const review = this.latestReview();
    if (!review) return true;
    if (review.status !== 'completed') return false;
    return this.lastKnownHash() !== null && this.lastKnownHash() !== review.medication_hash;
  });

  constructor(
    private supabase: SupabaseService,
    private healthProfileService: HealthProfileService,
    private medicationsService: MedicationsService,
  ) {}

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  // ============================
  // Load latest review
  // ============================

  async loadLatestReview(): Promise<MedicationReview | null> {
    const userId = await this.getUserId();
    const profileId = this.getProfileId();
    if (!userId || !profileId) return null;

    const { data, error } = await this.supabase
      .from('medication_reviews')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('status', 'completed')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn('[MedReviewService] loadLatestReview error:', error.message);
      return null;
    }

    if (data) {
      this.latestReview.set(data as MedicationReview);
    }
    return data as MedicationReview | null;
  }

  // ============================
  // Run new review
  // ============================

  async runReview(): Promise<MedicationReview | null> {
    const userId = await this.getUserId();
    const profileId = this.getProfileId();
    if (!userId || !profileId) {
      this.reviewError.set('Not authenticated');
      return null;
    }

    this.reviewing.set(true);
    this.reviewError.set(null);

    try {
      const { data, error } = await this.supabase
        .functions()
        .invoke('run-medication-review', {
          body: { user_id: userId, profile_id: profileId },
        });

      if (error) {
        throw new Error(error.message || 'Review failed');
      }

      if (data?.status === 'completed' && data?.review_data) {
        // Build full review object
        const review: MedicationReview = {
          id: data.review_id,
          user_id: userId,
          profile_id: profileId,
          status: 'completed',
          medication_hash: null,
          medication_count: 0,
          review_data: data.review_data,
          medication_warnings: data.medication_warnings || {},
          optimal_schedule: data.optimal_schedule || {},
          model_used: null,
          tokens_used: null,
          error_message: null,
          created_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        };
        this.latestReview.set(review);
        return review;
      } else {
        throw new Error(data?.error || 'Review did not complete successfully');
      }
    } catch (err: any) {
      console.error('[MedReviewService] runReview error:', err);
      this.reviewError.set(err?.message ?? 'Failed to run medication review');
      return null;
    } finally {
      this.reviewing.set(false);
    }
  }

  // ============================
  // Change detection
  // ============================

  computeMedicationHash(medications: MedicationRecord[]): string {
    const current = medications.filter(m => m.status === 'current');
    const sorted = current
      .map(m => `${m.medication_name}|${m.dosage || ''}|${m.frequency || ''}`)
      .sort()
      .join(';');

    let hash = 0;
    for (let i = 0; i < sorted.length; i++) {
      const char = sorted.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash |= 0;
    }
    return `h${Math.abs(hash).toString(36)}`;
  }

  updateMedicationHash(medications: MedicationRecord[]): void {
    this.lastKnownHash.set(this.computeMedicationHash(medications));
  }

  // ============================
  // Helper: get warning for a specific medication
  // ============================

  getWarningForMedication(medicationName: string): MedicationWarningBadge | null {
    const warnings = this.medicationWarnings();
    // Try exact match first, then case-insensitive
    if (warnings[medicationName]) return warnings[medicationName];
    const lower = medicationName.toLowerCase();
    for (const [key, value] of Object.entries(warnings)) {
      if (key.toLowerCase() === lower) return value;
    }
    return null;
  }

  // ============================
  // Helper: format review age
  // ============================

  getReviewAge(): string {
    const review = this.latestReview();
    if (!review) return '';
    const createdAt = new Date(review.created_at);
    const now = new Date();
    const diffMs = now.getTime() - createdAt.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMins / 60);
    const diffDays = Math.floor(diffHours / 24);

    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return createdAt.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }

  // ============================
  // Generate printable doctor report
  // ============================

  generateDoctorReport(
    medications: MedicationRecord[],
    reviewData: MedicationReviewData | null,
    patientName: string,
  ): string {
    const today = new Date().toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });

    const currentMeds = medications.filter(m => m.status === 'current');

    let html = `
<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Medication Report — ${patientName}</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; color: #1a1a1a; padding: 32px; max-width: 800px; margin: 0 auto; font-size: 14px; line-height: 1.6; }
    .header { text-align: center; border-bottom: 3px solid #2563eb; padding-bottom: 16px; margin-bottom: 24px; }
    .header h1 { font-size: 22px; color: #2563eb; margin-bottom: 4px; }
    .header p { color: #6b7280; font-size: 13px; }
    .patient-info { display: flex; justify-content: space-between; background: #f8fafc; padding: 12px 16px; border-radius: 8px; margin-bottom: 20px; font-size: 13px; }
    .section { margin-bottom: 24px; }
    .section h2 { font-size: 16px; color: #1e40af; border-bottom: 1px solid #dbeafe; padding-bottom: 6px; margin-bottom: 12px; }
    .section h3 { font-size: 14px; color: #374151; margin: 12px 0 6px; }
    .med-table { width: 100%; border-collapse: collapse; font-size: 13px; }
    .med-table th { background: #eff6ff; color: #1e40af; padding: 8px 12px; text-align: left; font-weight: 600; border: 1px solid #dbeafe; }
    .med-table td { padding: 8px 12px; border: 1px solid #e5e7eb; vertical-align: top; }
    .med-table tr:nth-child(even) { background: #f9fafb; }
    .schedule-slot { margin-bottom: 12px; }
    .schedule-slot .slot-label { font-weight: 600; color: #1e40af; font-size: 13px; }
    .schedule-slot .slot-meds { margin-left: 16px; }
    .alert { padding: 10px 14px; border-radius: 6px; margin-bottom: 8px; font-size: 13px; }
    .alert-critical { background: #fef2f2; border-left: 4px solid #dc2626; }
    .alert-high { background: #fef2f2; border-left: 4px solid #ef4444; }
    .alert-moderate { background: #fffbeb; border-left: 4px solid #f59e0b; }
    .alert-low { background: #f0fdf4; border-left: 4px solid #22c55e; }
    .footer { margin-top: 32px; padding-top: 16px; border-top: 2px solid #e5e7eb; text-align: center; font-size: 11px; color: #9ca3af; }
    @media print {
      body { padding: 16px; font-size: 12px; }
      .no-print { display: none !important; }
      .section { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="header">
    <h1>Medication Report</h1>
    <p>Prepared for doctor consultation</p>
  </div>

  <div class="patient-info">
    <span><strong>Patient:</strong> ${patientName}</span>
    <span><strong>Date:</strong> ${today}</span>
    <span><strong>Total Medications:</strong> ${currentMeds.length}</span>
  </div>

  <div class="section">
    <h2>Current Medications</h2>
    <table class="med-table">
      <thead>
        <tr>
          <th>Medication</th>
          <th>Dosage</th>
          <th>Frequency</th>
          <th>Timing</th>
          <th>Purpose</th>
          <th>Since</th>
        </tr>
      </thead>
      <tbody>`;

    for (const med of currentMeds) {
      const startDate = med.start_date
        ? new Date(med.start_date).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })
        : '—';
      html += `
        <tr>
          <td><strong>${med.medication_name}</strong>${med.generic_name ? `<br><span style="color:#6b7280;font-size:12px">${med.generic_name}</span>` : ''}</td>
          <td>${med.dosage || '—'}</td>
          <td>${med.frequency || '—'}</td>
          <td>${med.timing_instructions || '—'}</td>
          <td>${med.reason_purpose || '—'}</td>
          <td>${startDate}</td>
        </tr>`;
    }

    html += `
      </tbody>
    </table>
  </div>`;

    // Optimal Schedule section
    if (reviewData?.timing_optimization?.optimal_schedule) {
      const schedule = reviewData.timing_optimization.optimal_schedule;
      const slotOrder: (keyof typeof schedule)[] = [
        'wake_up_empty_stomach', 'with_breakfast', 'mid_morning',
        'with_lunch', 'afternoon', 'with_dinner', 'bedtime', 'as_needed',
      ];
      const slotLabels: Record<string, string> = {
        wake_up_empty_stomach: '🌅 Wake Up (Empty Stomach)',
        with_breakfast: '🍳 With Breakfast',
        mid_morning: '☕ Mid-Morning',
        with_lunch: '🍛 With Lunch',
        afternoon: '🕐 Afternoon',
        with_dinner: '🍽️ With Dinner',
        bedtime: '🌙 Bedtime',
        as_needed: '📋 As Needed',
      };

      html += `
  <div class="section">
    <h2>Recommended Daily Schedule</h2>`;

      for (const slot of slotOrder) {
        const entries = schedule[slot];
        if (!entries || entries.length === 0) continue;
        html += `
    <div class="schedule-slot">
      <div class="slot-label">${slotLabels[slot as string] || slot}</div>
      <div class="slot-meds">`;
        for (const entry of entries) {
          html += `<div>• <strong>${entry.name}</strong> — ${entry.instruction}</div>`;
        }
        html += `</div></div>`;
      }
      html += `</div>`;
    }

    // Critical alerts
    if (reviewData && (reviewData.critical_alerts?.length ?? 0) > 0) {
      html += `
  <div class="section">
    <h2>⚠ Important Alerts for Doctor Review</h2>`;
      for (const alert of (reviewData.critical_alerts ?? [])) {
        html += `
    <div class="alert alert-${alert.severity}">
      <strong>${alert.title}</strong><br>
      ${alert.description}<br>
      <em>Medications: ${alert.medications.join(', ')}</em>
    </div>`;
      }
      html += `</div>`;
    }

    // Interactions
    if (reviewData && (reviewData.interactions?.length ?? 0) > 0) {
      const significant = reviewData.interactions.filter(i =>
        i.severity === 'critical' || i.severity === 'high' || i.severity === 'moderate'
      );
      if (significant.length > 0) {
        html += `
  <div class="section">
    <h2>Drug Interactions</h2>`;
        for (const interaction of significant) {
          html += `
    <div class="alert alert-${interaction.severity}">
      <strong>${interaction.drug1} + ${interaction.drug2}</strong> (${interaction.severity})<br>
      ${interaction.mechanism}<br>
      <em>Recommendation: ${interaction.recommendation}</em>
    </div>`;
        }
        html += `</div>`;
      }
    }

    html += `
  <div class="footer">
    <p>Generated by HealthGuard AI Pharmacist Analysis • ${today}</p>
    <p>This report is for informational purposes. Please discuss findings with your healthcare provider.</p>
  </div>
  <div class="no-print" style="text-align:center;margin-top:20px;">
    <button onclick="window.print()" style="padding:10px 24px;background:#2563eb;color:white;border:none;border-radius:8px;cursor:pointer;font-size:14px;">🖨️ Print Report</button>
  </div>
</body>
</html>`;

    return html;
  }
}
