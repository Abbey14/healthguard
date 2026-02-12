import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { ProfileService, FullProfile } from './profile.service';
import { RecordsService } from './records.service';
import { MedicationsService } from './medications.service';
import { HealthEventsService } from './health-events.service';
import { ChatService } from './chat.service';
import { ScreeningService } from './screening.service';
import { MedicalRecord, MedicalRecordResult, TestCatalogEntry, StatusFlag } from '../models/medical-record.model';
import { MedicationRecord } from '../models/medication.model';
import { HealthEvent } from '../models/health-event.model';
import { Conversation } from '../models/chat.model';

// ============================
// Dashboard Data Interfaces
// ============================

export interface DashboardData {
  profile: FullProfile | null;
  userName: string;
  userEmail: string;
  doctorName: string;
  doctorPersona: 'arjun' | 'aanya';

  // Health score
  healthScore: HealthScore;

  // Action items
  actionItems: ActionItem[];

  // Health overview by category
  healthCategories: HealthCategoryCard[];

  // Active health events
  activeEvents: HealthEvent[];

  // Medications
  currentMedications: MedicationRecord[];
  dailyTimeline: Record<string, MedicationRecord[]>;

  // Recent activity
  recentActivity: ActivityItem[];

  // Quick stats
  totalTestResults: number;
  totalReports: number;
  profileCompleteness: number; // 0–100
  lastReportDate: string | null;
}

export interface HealthScore {
  score: number; // 0–100, -1 means insufficient data
  label: string;
  color: string; // tailwind color class
  breakdown: ScoreBreakdown;
  disclaimer: string;
  basedOn: string; // "Based on X test results and your health profile"
}

export interface ScoreBreakdown {
  testResultsScore: number;   // 0-40 points
  profileScore: number;       // 0-20 points
  testingFreshness: number;   // 0-20 points
  activeIssuesScore: number;  // 0-20 points
}

export interface ActionItem {
  id: string;
  type: 'discuss' | 'test' | 'update' | 'review';
  priority: 'urgent' | 'important' | 'routine';
  title: string;
  description: string;
  icon: string;
  route: string;
  chatContext?: string; // pre-filled message for chat
}

export interface HealthCategoryCard {
  id: string;
  name: string;
  emoji: string;
  status: 'good' | 'attention' | 'concerning';
  statusLabel: string;
  keyMetric: string; // e.g., "LDL: 99 mg/dL"
  keyMetricStatus: string;
  totalTests: number;
  abnormalCount: number;
  category: string; // maps to test catalog category
}

export interface ActivityItem {
  id: string;
  type: 'chat' | 'report' | 'event' | 'medication' | 'profile';
  title: string;
  timestamp: string;
  route: string;
  icon: string;
}

// ============================
// Category Configuration
// ============================

const CATEGORY_CONFIG: Record<string, { name: string; emoji: string; keyTests: string[] }> = {
  'Lipid Profile': { name: 'Heart & Cardiovascular', emoji: '❤️', keyTests: ['LDL Cholesterol', 'HDL Cholesterol', 'Total Cholesterol', 'Triglycerides'] },
  'Complete Blood Count': { name: 'Blood Health', emoji: '🩸', keyTests: ['Hemoglobin', 'RBC Count', 'WBC Count', 'Platelet Count'] },
  'Diabetes & Metabolic': { name: 'Blood Sugar & Metabolic', emoji: '🍬', keyTests: ['HbA1c', 'Fasting Glucose', 'Fasting Blood Sugar', 'Random Blood Sugar'] },
  'Kidney Function': { name: 'Kidney Health', emoji: '🫘', keyTests: ['Creatinine', 'BUN', 'Urea', 'eGFR', 'Uric Acid'] },
  'Liver Function': { name: 'Liver Health', emoji: '🫁', keyTests: ['SGPT / ALT', 'SGOT / AST', 'Total Bilirubin', 'Albumin', 'GGT'] },
  'Vitamins & Minerals': { name: 'Vitamins & Minerals', emoji: '🦴', keyTests: ['Vitamin D', 'Vitamin B12', 'Iron', 'Calcium', 'Ferritin'] },
  'Thyroid': { name: 'Thyroid', emoji: '🦋', keyTests: ['TSH', 'Free T4', 'Free T3', 'T3', 'T4'] },
  'Hormones': { name: 'Hormones', emoji: '🔬', keyTests: ['Testosterone', 'Estradiol', 'FSH', 'LH', 'Prolactin', 'Cortisol'] },
  'Inflammatory Markers': { name: 'Inflammatory Markers', emoji: '🧪', keyTests: ['CRP', 'ESR', 'Homocysteine'] },
  'Urine Analysis': { name: 'Urine Analysis', emoji: '💧', keyTests: ['Urine pH', 'Urine Protein', 'Urine Glucose'] },
  'Electrolytes': { name: 'Electrolytes', emoji: '⚡', keyTests: ['Sodium', 'Potassium', 'Chloride', 'Magnesium'] },
  'Iron Studies': { name: 'Iron Studies', emoji: '🔩', keyTests: ['Iron', 'Ferritin', 'TIBC', 'Transferrin Saturation'] },
};

// ============================
// Dashboard Service
// ============================

@Injectable({ providedIn: 'root' })
export class DashboardService {

  constructor(
    private supabase: SupabaseService,
    private profileService: ProfileService,
    private recordsService: RecordsService,
    private medicationsService: MedicationsService,
    private healthEventsService: HealthEventsService,
    private chatService: ChatService,
    private screeningService: ScreeningService,
  ) {}

  /**
   * Load all dashboard data in parallel for maximum performance.
   */
  async loadDashboardData(): Promise<DashboardData> {
    // Get user session
    const { data: sessionData } = await this.supabase.getSession();
    const userEmail = sessionData.session?.user?.email ?? '';

    // Parallel fetch of all data sources
    const [
      profile,
      records,
      testCatalog,
      allResultsMap,
      currentMeds,
      activeEvents,
      conversations,
      screeningPlan,
    ] = await Promise.all([
      this.profileService.loadFullProfile().catch(() => null),
      this.recordsService.loadRecords().catch(() => []),
      this.recordsService.loadTestCatalog().catch(() => []),
      this.loadAllResults().catch(() => new Map<string, MedicalRecordResult[]>()),
      this.medicationsService.loadCurrentMedications().catch(() => []),
      this.healthEventsService.loadActiveEvents().catch(() => []),
      this.chatService.loadConversations().catch(() => []),
      this.screeningService.loadLatestPlan().catch(() => null),
    ]);

    // Flatten all results
    const allResults: MedicalRecordResult[] = [];
    for (const results of allResultsMap.values()) {
      allResults.push(...results);
    }

    // Determine doctor persona
    const sex = profile?.profile?.sex;
    const doctorPersona: 'arjun' | 'aanya' = sex === 'female' ? 'aanya' : 'arjun';
    const doctorName = doctorPersona === 'aanya' ? 'Dr. Aanya' : 'Dr. Arjun';

    // Get user name (extract first name from full_name)
    const fullName = profile?.profile?.full_name ?? '';
    const firstName = fullName.split(' ')[0];
    const userName = firstName || userEmail.split('@')[0] || 'there';

    // Profile completeness
    const profileCompleteness = this.computeProfileCompleteness(profile);

    // Last report date
    const completedRecords = records.filter(r => r.processing_status === 'completed');
    const lastReportDate = this.getLastReportDate(completedRecords);

    // Health categories
    const healthCategories = this.buildHealthCategories(allResults, testCatalog);

    // Health score
    const healthScore = computeHealthScore(
      allResults,
      activeEvents,
      profileCompleteness,
      lastReportDate,
    );

    // Action items
    const actionItems = this.generateActionItems(
      allResults,
      activeEvents,
      profile,
      lastReportDate,
      profileCompleteness,
      doctorName,
      currentMeds,
      healthCategories,
    );

    // Daily timeline
    const dailyTimeline = this.medicationsService.generateDailyTimeline(currentMeds);

    // Recent activity
    const recentActivity = this.buildRecentActivity(records, conversations, activeEvents);

    return {
      profile,
      userName,
      userEmail,
      doctorName,
      doctorPersona,
      healthScore,
      actionItems,
      healthCategories,
      activeEvents,
      currentMedications: currentMeds,
      dailyTimeline,
      recentActivity,
      totalTestResults: allResults.length,
      totalReports: completedRecords.length,
      profileCompleteness,
      lastReportDate,
    };
  }

  // ============================
  // Private Helpers
  // ============================

  private async loadAllResults(): Promise<Map<string, MedicalRecordResult[]>> {
    const records = await this.recordsService.loadRecords();
    const completed = records.filter(r => r.processing_status === 'completed');
    const map = new Map<string, MedicalRecordResult[]>();

    const promises = completed.map(async (record) => {
      try {
        const results = await this.recordsService.loadRecordResults(record.id!);
        map.set(record.id!, results);
      } catch { /* skip */ }
    });

    // Also load manual entries
    promises.push(
      this.recordsService.loadManualResults().then(manual => {
        if (manual.length > 0) map.set('__manual__', manual);
      }).catch(() => {}),
    );

    await Promise.all(promises);
    return map;
  }

  private computeProfileCompleteness(profile: FullProfile | null): number {
    if (!profile) return 0;
    let sections = 0;
    const total = 7; // core sections
    if (profile.profile?.full_name) sections++;
    if (profile.conditions && profile.conditions.length >= 0 && profile.profile?.wizard_current_step && profile.profile.wizard_current_step >= 2) sections++;
    if (profile.surgeries && profile.profile?.wizard_current_step && profile.profile.wizard_current_step >= 3) sections++;
    if (profile.familyMembers && profile.profile?.wizard_current_step && profile.profile.wizard_current_step >= 4) sections++;
    if (profile.lifestyle) sections++;
    if (profile.medications && profile.profile?.wizard_current_step && profile.profile.wizard_current_step >= 7) sections++;
    if (profile.allergies && profile.profile?.wizard_current_step && profile.profile.wizard_current_step >= 8) sections++;
    return Math.round((sections / total) * 100);
  }

  private getLastReportDate(records: MedicalRecord[]): string | null {
    if (records.length === 0) return null;
    const sorted = [...records].sort((a, b) => {
      const dateA = a.report_date || a.created_at || '';
      const dateB = b.report_date || b.created_at || '';
      return dateB.localeCompare(dateA);
    });
    return sorted[0].report_date || sorted[0].created_at || null;
  }

  private buildHealthCategories(
    allResults: MedicalRecordResult[],
    testCatalog: TestCatalogEntry[],
  ): HealthCategoryCard[] {
    // Group results by test catalog category
    const categoryMap = new Map<string, { results: MedicalRecordResult[]; catalogEntries: TestCatalogEntry[] }>();

    for (const result of allResults) {
      // Find catalog entry
      const catalogEntry = testCatalog.find(t =>
        t.standardized_name === result.test_name_standardized ||
        t.aliases?.some(a => a.toLowerCase() === result.test_name_original?.toLowerCase()),
      );

      const category = catalogEntry?.category || 'Other';
      if (category === 'Other') continue;

      if (!categoryMap.has(category)) {
        categoryMap.set(category, { results: [], catalogEntries: [] });
      }
      const group = categoryMap.get(category)!;
      group.results.push(result);
      if (catalogEntry && !group.catalogEntries.find(c => c.id === catalogEntry.id)) {
        group.catalogEntries.push(catalogEntry);
      }
    }

    const cards: HealthCategoryCard[] = [];

    for (const [category, data] of categoryMap) {
      const config = CATEGORY_CONFIG[category];
      if (!config) continue;

      // Get latest result for each test (deduplicate by test name, keep most recent)
      const latestByTest = new Map<string, MedicalRecordResult>();
      for (const r of data.results) {
        const key = r.test_name_standardized || r.test_name_original;
        const existing = latestByTest.get(key);
        if (!existing || (r.report_date || r.created_at || '') > (existing.report_date || existing.created_at || '')) {
          latestByTest.set(key, r);
        }
      }

      const latestResults = Array.from(latestByTest.values());
      const abnormalResults = latestResults.filter(r => isAbnormal(r.status_flag));
      const abnormalCount = abnormalResults.length;
      const totalTests = latestResults.length;

      // Determine status
      let status: 'good' | 'attention' | 'concerning';
      let statusLabel: string;
      if (abnormalCount === 0) {
        status = 'good';
        statusLabel = 'All Good';
      } else if (abnormalCount <= Math.ceil(totalTests * 0.3)) {
        status = 'attention';
        statusLabel = 'Needs Attention';
      } else {
        status = 'concerning';
        statusLabel = 'Concerning';
      }

      // Find key metric — prioritize the most important test in this category
      let keyMetric = '';
      let keyMetricStatus = '';
      for (const keyTestName of config.keyTests) {
        const matchResult = latestResults.find(r =>
          (r.test_name_standardized || r.test_name_original)?.toLowerCase().includes(keyTestName.toLowerCase()),
        );
        if (matchResult) {
          const value = matchResult.value != null
            ? `${matchResult.value} ${matchResult.unit || ''}`
            : matchResult.value_text || '';
          const flagLabel = getStatusLabel(matchResult.status_flag);
          keyMetric = `${keyTestName}: ${value.trim()}`;
          keyMetricStatus = flagLabel;
          break;
        }
      }

      if (!keyMetric && latestResults.length > 0) {
        const first = latestResults[0];
        const value = first.value != null
          ? `${first.value} ${first.unit || ''}`
          : first.value_text || '';
        keyMetric = `${first.test_name_standardized || first.test_name_original}: ${value.trim()}`;
        keyMetricStatus = getStatusLabel(first.status_flag);
      }

      cards.push({
        id: category,
        name: config.name,
        emoji: config.emoji,
        status,
        statusLabel,
        keyMetric,
        keyMetricStatus,
        totalTests,
        abnormalCount,
        category,
      });
    }

    // Sort: concerning first, then attention, then good
    cards.sort((a, b) => {
      const order = { concerning: 0, attention: 1, good: 2 };
      return order[a.status] - order[b.status];
    });

    return cards;
  }

  private generateActionItems(
    allResults: MedicalRecordResult[],
    activeEvents: HealthEvent[],
    profile: FullProfile | null,
    lastReportDate: string | null,
    profileCompleteness: number,
    doctorName: string,
    currentMeds: MedicationRecord[],
    healthCategories: HealthCategoryCard[],
  ): ActionItem[] {
    const items: ActionItem[] = [];
    let idCounter = 0;

    // a) Abnormal test results → discuss with doctor
    const abnormalResults = allResults.filter(r => isAbnormal(r.status_flag));
    if (abnormalResults.length > 0) {
      const count = abnormalResults.length;
      items.push({
        id: `action-${idCounter++}`,
        type: 'discuss',
        priority: 'urgent',
        title: `${count} test result${count > 1 ? 's' : ''} need${count === 1 ? 's' : ''} attention`,
        description: `Discuss your abnormal results with ${doctorName}`,
        icon: '💬',
        route: '/chat',
        chatContext: `I'd like to discuss my recent test results. I have ${count} result(s) that are flagged as abnormal.`,
      });
    }

    // b) Active symptoms → follow up
    const symptoms = activeEvents.filter(e => e.event_type === 'symptom' || e.event_type === 'concern');
    if (symptoms.length > 0) {
      items.push({
        id: `action-${idCounter++}`,
        type: 'discuss',
        priority: 'important',
        title: `Follow up on ${symptoms[0].title}`,
        description: `Check in with ${doctorName} about your ongoing symptoms`,
        icon: '🩺',
        route: '/chat',
        chatContext: `I'd like to follow up on my ${symptoms[0].title}. It's still active.`,
      });
    }

    // c) Testing freshness
    if (lastReportDate) {
      const daysSinceTest = Math.floor((Date.now() - new Date(lastReportDate).getTime()) / (1000 * 60 * 60 * 24));
      if (daysSinceTest > 180) {
        const months = Math.floor(daysSinceTest / 30);
        items.push({
          id: `action-${idCounter++}`,
          type: 'test',
          priority: months > 365 ? 'urgent' : 'important',
          title: `Last test was ${months} month${months > 1 ? 's' : ''} ago`,
          description: 'Schedule a comprehensive checkup',
          icon: '🧪',
          route: '/screening',
        });
      }
    } else if (allResults.length === 0) {
      items.push({
        id: `action-${idCounter++}`,
        type: 'test',
        priority: 'important',
        title: 'Upload your first lab report',
        description: 'Get your health overview by uploading a blood test report',
        icon: '📋',
        route: '/records',
      });
    }

    // d) Profile completeness
    if (profileCompleteness < 100) {
      const incompleteSection = this.getIncompleteSection(profile);
      items.push({
        id: `action-${idCounter++}`,
        type: 'update',
        priority: 'routine',
        title: incompleteSection.title,
        description: incompleteSection.description,
        icon: '📝',
        route: '/profile',
      });
    }

    // e) Unverified health events
    const unverified = activeEvents.filter(e => !e.user_verified);
    if (unverified.length > 0) {
      items.push({
        id: `action-${idCounter++}`,
        type: 'review',
        priority: 'routine',
        title: `${unverified.length} unverified health event${unverified.length > 1 ? 's' : ''}`,
        description: 'Review events extracted from your conversations',
        icon: '✅',
        route: '/timeline',
      });
    }

    // f) Medications review (if > 5 medications)
    if (currentMeds.length > 5) {
      items.push({
        id: `action-${idCounter++}`,
        type: 'review',
        priority: 'routine',
        title: 'Review your medications',
        description: `You have ${currentMeds.length} active medications — check for updates`,
        icon: '💊',
        route: '/medications',
      });
    }

    // Sort by priority
    const priorityOrder = { urgent: 0, important: 1, routine: 2 };
    items.sort((a, b) => priorityOrder[a.priority] - priorityOrder[b.priority]);

    return items;
  }

  private getIncompleteSection(profile: FullProfile | null): { title: string; description: string } {
    if (!profile?.profile?.full_name) {
      return { title: 'Complete your basic info', description: 'Add your personal details for better recommendations' };
    }
    const step = profile?.profile?.wizard_current_step ?? 1;
    if (step < 4) return { title: 'Complete your medical history', description: 'Add conditions, surgeries, and family history' };
    if (step < 5) return { title: 'Add your lifestyle info', description: 'Exercise, diet, and habits for personalized advice' };
    if (step < 7) return { title: 'Add your medications', description: 'Track your medications for interaction checking' };
    if (step < 8) return { title: 'Add your allergies', description: 'Complete your allergy profile for safety alerts' };
    return { title: 'Complete your health profile', description: 'Finish the remaining sections for better recommendations' };
  }

  private buildRecentActivity(
    records: MedicalRecord[],
    conversations: Conversation[],
    events: HealthEvent[],
  ): ActivityItem[] {
    const items: ActivityItem[] = [];

    // Recent conversations (last 3)
    for (const conv of conversations.slice(0, 3)) {
      items.push({
        id: `conv-${conv.id}`,
        type: 'chat',
        title: `Chat: ${conv.title || 'Conversation'}`,
        timestamp: conv.updated_at || conv.created_at || '',
        route: '/chat',
        icon: '💬',
      });
    }

    // Recent reports (last 3)
    for (const rec of records.slice(0, 3)) {
      const resultCount = rec.processing_status === 'completed' ? '' : ` (${rec.processing_status})`;
      items.push({
        id: `rec-${rec.id}`,
        type: 'report',
        title: `Report: ${rec.original_file_name}${resultCount}`,
        timestamp: rec.created_at || '',
        route: '/records',
        icon: '📋',
      });
    }

    // Recent health events (last 3)
    for (const evt of events.slice(0, 3)) {
      items.push({
        id: `evt-${evt.id}`,
        type: 'event',
        title: evt.title,
        timestamp: evt.created_at || evt.event_date || '',
        route: '/timeline',
        icon: '🔔',
      });
    }

    // Sort by timestamp descending
    items.sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));

    // Return top 7
    return items.slice(0, 7);
  }
}

// ============================
// Health Score Calculator (Pure Function)
// ============================

/**
 * Computes a wellness tracking score (0–100) based on:
 *
 * 1. Test Results Score (0–40 points):
 *    - Percentage of test results in normal/good/excellent range
 *    - Each critical result deducts extra points
 *
 * 2. Profile Completeness (0–20 points):
 *    - Direct percentage of profile completion
 *
 * 3. Testing Freshness (0–20 points):
 *    - Full points if tested within 3 months
 *    - Decreasing points up to 12 months
 *    - 0 if no tests or > 12 months
 *
 * 4. Active Issues Score (0–20 points):
 *    - Full points if no active health events/symptoms
 *    - Deducts 4 points per active symptom (up to 20)
 *
 * Returns -1 if insufficient data (no test results and no profile).
 */
export function computeHealthScore(
  allResults: MedicalRecordResult[],
  activeEvents: HealthEvent[],
  profileCompleteness: number, // 0–100
  lastReportDate: string | null,
): HealthScore {
  const hasData = allResults.length > 0 || profileCompleteness > 0;

  if (!hasData) {
    return {
      score: -1,
      label: 'No Data',
      color: 'text-gray-400',
      breakdown: { testResultsScore: 0, profileScore: 0, testingFreshness: 0, activeIssuesScore: 0 },
      disclaimer: 'This is a wellness tracking score, not a medical assessment',
      basedOn: 'Complete your profile and upload a report to see your score',
    };
  }

  // 1. Test Results Score (0–40)
  let testResultsScore = 0;
  if (allResults.length > 0) {
    // Get latest result per test
    const latestByTest = new Map<string, MedicalRecordResult>();
    for (const r of allResults) {
      const key = r.test_name_standardized || r.test_name_original;
      const existing = latestByTest.get(key);
      if (!existing || (r.report_date || r.created_at || '') > (existing.report_date || existing.created_at || '')) {
        latestByTest.set(key, r);
      }
    }

    const latest = Array.from(latestByTest.values());
    const totalLatest = latest.length;

    if (totalLatest > 0) {
      const normalCount = latest.filter(r => !isAbnormal(r.status_flag)).length;
      const criticalCount = latest.filter(r => r.status_flag === 'critical_low' || r.status_flag === 'critical_high').length;
      const normalPct = normalCount / totalLatest;
      testResultsScore = Math.round(normalPct * 40) - (criticalCount * 5);
      testResultsScore = Math.max(0, Math.min(40, testResultsScore));
    }
  }

  // 2. Profile Score (0–20)
  const profileScore = Math.round((profileCompleteness / 100) * 20);

  // 3. Testing Freshness (0–20)
  let testingFreshness = 0;
  if (lastReportDate) {
    const daysSince = Math.floor((Date.now() - new Date(lastReportDate).getTime()) / (1000 * 60 * 60 * 24));
    if (daysSince <= 90) testingFreshness = 20;
    else if (daysSince <= 180) testingFreshness = 15;
    else if (daysSince <= 270) testingFreshness = 10;
    else if (daysSince <= 365) testingFreshness = 5;
    else testingFreshness = 0;
  }

  // 4. Active Issues Score (0–20)
  const activeSymptoms = activeEvents.filter(e => e.event_type === 'symptom' || e.event_type === 'concern');
  const activeIssuesScore = Math.max(0, 20 - activeSymptoms.length * 4);

  // Total
  const score = Math.min(100, testResultsScore + profileScore + testingFreshness + activeIssuesScore);

  // Label and color
  let label: string;
  let color: string;
  if (score >= 80) { label = 'Excellent'; color = 'text-accent-600'; }
  else if (score >= 60) { label = 'Good'; color = 'text-yellow-500'; }
  else if (score >= 40) { label = 'Fair'; color = 'text-warning-600'; }
  else { label = 'Needs Work'; color = 'text-danger-600'; }

  const basedOnParts: string[] = [];
  if (allResults.length > 0) basedOnParts.push(`${allResults.length} test result${allResults.length > 1 ? 's' : ''}`);
  if (profileCompleteness > 0) basedOnParts.push('your health profile');
  const basedOn = basedOnParts.length > 0
    ? `Based on ${basedOnParts.join(' and ')}`
    : 'Complete your profile and upload a report';

  return {
    score,
    label,
    color,
    breakdown: { testResultsScore, profileScore, testingFreshness, activeIssuesScore },
    disclaimer: 'This is a wellness tracking score, not a medical assessment',
    basedOn,
  };
}

// ============================
// Utility Functions
// ============================

function isAbnormal(flag?: StatusFlag | null): boolean {
  if (!flag) return false;
  return ['low', 'high', 'critical_low', 'critical_high', 'borderline_low', 'borderline_high'].includes(flag);
}

function getStatusLabel(flag?: StatusFlag | null): string {
  switch (flag) {
    case 'excellent': return 'Excellent';
    case 'good': return 'Good';
    case 'normal': return 'Normal';
    case 'low': return 'Low';
    case 'high': return 'High';
    case 'critical_low': return 'Critical Low';
    case 'critical_high': return 'Critical High';
    case 'borderline_low': return 'Borderline Low';
    case 'borderline_high': return 'Borderline High';
    default: return '';
  }
}
