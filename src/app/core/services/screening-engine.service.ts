import { Injectable } from '@angular/core';
import { FullProfile } from './profile.service';
import {
  RecommendedTest,
  TieredRecommendation,
  ScreeningHealthData,
  RecentBiomarkerResult,
  ActiveMedicationInfo,
  HealthScoreSummary,
  TreatmentTargetInfo,
} from '../models/screening.model';
import {
  SCREENING_TEST_CATALOG,
  ScreeningTestDefinition,
  MEDICATION_MONITORING_RULES,
} from '../constants/screening-tests';

// ============================
// Rule Context — derived facts from all data sources
// ============================

interface RuleContext {
  age: number;
  sex: 'male' | 'female' | 'other';
  bmi: number | null;
  // Condition sets (lowercased for matching)
  personalConditions: Set<string>;
  familyConditions: Set<string>;
  // Lifestyle flags
  isVegetarianOrVegan: boolean;
  isSmoker: boolean;
  isFormerSmoker: boolean;
  isTobaccoChewer: boolean;
  isRegularAlcohol: boolean;
  highStress: boolean;
  poorSleep: boolean;
  // Women's health
  isFemale: boolean;
  isFemaleReproductiveAge: boolean;
  hasPCOD: boolean;
  // Medication names
  medicationNames: Set<string>;
  // Data-driven context
  biomarkerMap: Map<string, RecentBiomarkerResult>;
  activeMedications: ActiveMedicationInfo[];
  healthScores: HealthScoreSummary | null;
  treatmentTargets: TreatmentTargetInfo[];
}

// Bump this when engine logic changes to force plan regeneration
const ENGINE_VERSION = 3;

@Injectable({ providedIn: 'root' })
export class ScreeningEngineService {

  /**
   * Main entry point: takes full health data (or just profile for fallback),
   * returns tiered recommendations with data-driven intelligence.
   */
  generateRecommendations(data: ScreeningHealthData): TieredRecommendation;
  generateRecommendations(profile: FullProfile): TieredRecommendation;
  generateRecommendations(input: ScreeningHealthData | FullProfile): TieredRecommendation {
    // Detect if we received ScreeningHealthData or FullProfile
    const isHealthData = 'fullProfile' in input;
    const fullProfile = isHealthData ? (input as ScreeningHealthData).fullProfile : (input as FullProfile);
    const healthData = isHealthData ? (input as ScreeningHealthData) : null;

    const ctx = this.buildContext(fullProfile, healthData);
    const profileHash = this.computeProfileHash(fullProfile);

    const essential: RecommendedTest[] = [];
    const recommended: RecommendedTest[] = [];
    const optional: RecommendedTest[] = [];
    const covered: RecommendedTest[] = [];

    // Evaluate every test in the catalog
    for (const testDef of Object.values(SCREENING_TEST_CATALOG)) {
      const result = this.evaluateTest(testDef, ctx);
      if (!result) continue; // Not eligible (sex/age filter)

      if (result.coveredByRecentResult) {
        covered.push(result);
      } else if (result.urgency === 'high') {
        // High urgency always goes to essential
        essential.push(result);
      } else {
        // Place in original tier
        switch (testDef.tier) {
          case 'essential':
            essential.push(result);
            break;
          case 'recommended':
            recommended.push(result);
            break;
          case 'optional':
            optional.push(result);
            break;
        }
      }
    }

    // Add medication-monitoring tests that aren't already included
    this.addMedicationMonitoringTests(ctx, essential, recommended, covered);

    return { essential, recommended, optional, covered, profileHash };
  }

  // ============================
  // Context Builder
  // ============================

  private buildContext(profile: FullProfile, healthData: ScreeningHealthData | null): RuleContext {
    const p = profile.profile;
    const age = this.calculateAge(p?.date_of_birth);
    const sex = (p?.sex as 'male' | 'female' | 'other') ?? 'other';
    const bmi = p?.bmi ?? this.calculateBMI(p?.height_cm, p?.weight_kg);

    // Personal conditions — lowercased
    const personalConditions = new Set<string>();
    for (const c of profile.conditions) {
      personalConditions.add(c.condition_name.toLowerCase());
    }

    // Family conditions
    const familyConditions = new Set<string>();
    for (const fm of profile.familyMembers) {
      if (fm.conditions) {
        for (const c of fm.conditions) {
          familyConditions.add(c.condition_name.toLowerCase());
        }
      }
    }

    // Lifestyle
    const ls = profile.lifestyle;
    const dietType = ls?.diet_type?.toLowerCase() ?? '';
    const isVegetarianOrVegan = ['vegetarian', 'vegan', 'jain vegetarian'].includes(dietType);
    const isSmoker = ls?.smoking_status === 'current';
    const isFormerSmoker = ls?.smoking_status === 'former';
    const isTobaccoChewer = ls?.tobacco_chewing === true;
    const isRegularAlcohol = ls?.alcohol_status === 'regular';
    const highStress = (ls?.stress_level ?? 0) >= 4;
    const poorSleep = (ls?.sleep_quality ?? 5) <= 2 || (ls?.sleep_hours_avg ?? 8) < 5;

    // Women's health
    const isFemale = sex === 'female';
    const wh = profile.womensHealth;
    const isFemaleReproductiveAge = isFemale && age >= 15 && age <= 45
      && (wh?.menopause_status === 'pre' || wh?.menopause_status === undefined || wh?.menopause_status === null);
    const hasPCOD = isFemale && (wh?.pcod_diagnosed === true || personalConditions.has('pcod/pcos'));

    // Medication names
    const medicationNames = new Set<string>();
    for (const m of profile.medications) {
      medicationNames.add(m.medicine_name.toLowerCase());
    }

    // Build biomarker lookup map (name → most recent result)
    const biomarkerMap = new Map<string, RecentBiomarkerResult>();
    if (healthData?.recentBiomarkers) {
      for (const b of healthData.recentBiomarkers) {
        biomarkerMap.set(b.biomarkerName.toLowerCase(), b);
      }
    }

    return {
      age, sex, bmi,
      personalConditions, familyConditions,
      isVegetarianOrVegan, isSmoker, isFormerSmoker, isTobaccoChewer, isRegularAlcohol,
      highStress, poorSleep,
      isFemale, isFemaleReproductiveAge, hasPCOD,
      medicationNames,
      biomarkerMap,
      activeMedications: healthData?.activeMedications ?? [],
      healthScores: healthData?.latestHealthScores ?? null,
      treatmentTargets: healthData?.activeTreatmentTargets ?? [],
    };
  }

  // ============================
  // Per-Test Evaluation
  // ============================

  private evaluateTest(testDef: ScreeningTestDefinition, ctx: RuleContext): RecommendedTest | null {
    // 1. Sex/Age eligibility filter
    if (testDef.sexSpecific && testDef.sexSpecific !== ctx.sex) return null;
    if (testDef.minAge && ctx.age < testDef.minAge) return null;
    if (testDef.maxAge && ctx.age > testDef.maxAge) return null;

    const reasons: string[] = [];
    let urgency: 'high' | 'medium' | 'low' = 'low';
    let lastTestedDate: string | null = null;
    let lastTestedValue: string | null = null;
    let lastTestedStatus: string | null = null;
    let isOverdue = false;
    let coveredByRecentResult = false;

    // 2. Check recent biomarker results
    const biomarkerResult = this.findMatchingBiomarker(testDef, ctx.biomarkerMap);
    if (biomarkerResult) {
      lastTestedDate = biomarkerResult.reportDate;
      lastTestedValue = `${biomarkerResult.value} ${biomarkerResult.unit ?? ''}`.trim();
      lastTestedStatus = biomarkerResult.status;

      const ageMonths = biomarkerResult.ageDays / 30.44;
      const severity = this.classifyStatus(biomarkerResult.status);
      const displayStatus = this.formatStatus(biomarkerResult.status);

      // Determine threshold: critical/abnormal → shorter follow-up, borderline/ok → standard
      let threshold: number;
      if (severity === 'critical' || severity === 'abnormal') {
        threshold = testDef.abnormalFollowupMonths;
      } else if (severity === 'borderline') {
        // Borderline uses standard interval (not abnormal follow-up)
        threshold = testDef.recencyThresholdMonths;
      } else {
        threshold = testDef.recencyThresholdMonths;
      }

      if (ageMonths <= threshold) {
        if (severity === 'critical') {
          // Recent but critical → urgent retest
          urgency = 'high';
          reasons.push(`Your ${biomarkerResult.biomarkerName} was ${lastTestedValue} (${displayStatus}) on ${this.formatDate(biomarkerResult.reportDate)} — urgent retest recommended`);
        } else if (severity === 'abnormal') {
          // Recent but abnormal → high urgency retest
          urgency = 'high';
          reasons.push(`Your ${biomarkerResult.biomarkerName} was ${lastTestedValue} (${displayStatus}) on ${this.formatDate(biomarkerResult.reportDate)} — retest recommended`);
        } else if (severity === 'borderline') {
          // Recent borderline → covered but note the borderline status
          coveredByRecentResult = true;
          const nextDue = this.calculateNextDueDate(biomarkerResult.reportDate, testDef.recencyThresholdMonths);
          reasons.push(`Last tested ${this.formatDate(biomarkerResult.reportDate)} — ${lastTestedValue} (${displayStatus}), monitor at next check ${nextDue}`);
        } else {
          // Recent and OK (normal/good/excellent) → covered
          if (testDef.isOneTime) {
            coveredByRecentResult = true;
            reasons.push(`Tested ${this.formatDate(biomarkerResult.reportDate)} — ${lastTestedValue} (${displayStatus}). One-time test completed.`);
          } else {
            coveredByRecentResult = true;
            const nextDue = this.calculateNextDueDate(biomarkerResult.reportDate, testDef.recencyThresholdMonths);
            reasons.push(`Last tested ${this.formatDate(biomarkerResult.reportDate)} — ${lastTestedValue} (${displayStatus}), next check ${nextDue}`);
          }
        }
      } else {
        // Overdue — test is older than threshold
        isOverdue = true;
        const monthsAgo = Math.round(ageMonths);
        if (severity === 'critical' || severity === 'abnormal') {
          urgency = 'high';
          reasons.push(`Your ${biomarkerResult.biomarkerName} was ${lastTestedValue} (${displayStatus}) ${monthsAgo} months ago — overdue for ${testDef.abnormalFollowupMonths}-month follow-up`);
        } else if (severity === 'borderline') {
          urgency = 'medium';
          reasons.push(`Last tested ${monthsAgo} months ago — ${lastTestedValue} was ${displayStatus}, due for ${testDef.recencyThresholdMonths}-month recheck`);
        } else {
          urgency = 'medium';
          reasons.push(`Last tested ${monthsAgo} months ago — due for ${testDef.recencyThresholdMonths}-month check`);
        }
      }
    }

    // If already covered by recent normal result, return early with covered flag
    if (coveredByRecentResult) {
      return {
        testKey: testDef.key,
        triggerReasons: reasons,
        urgency: 'low',
        lastTestedDate,
        lastTestedValue,
        lastTestedStatus,
        isOverdue: false,
        coveredByRecentResult: true,
      };
    }

    // 3. Condition triggers (personal)
    for (const cond of testDef.relatedConditions) {
      if (ctx.personalConditions.has(cond.toLowerCase())) {
        reasons.push(`Personal history of ${cond}`);
      }
    }

    // 4. Family condition triggers
    for (const cond of testDef.relatedFamilyConditions) {
      if (ctx.familyConditions.has(cond.toLowerCase())) {
        reasons.push(`Family history of ${cond}`);
      }
    }

    // 5. Medication generic name triggers
    for (const generic of testDef.relatedMedicationGenerics) {
      if (ctx.medicationNames.has(generic.toLowerCase())) {
        reasons.push(`On ${generic} — ${this.getTestName(testDef)} monitoring recommended`);
      }
    }

    // 6. Medication category triggers
    for (const cat of testDef.relatedMedicationCategories) {
      const matchingMed = ctx.activeMedications.find(m => m.category?.toLowerCase() === cat.toLowerCase());
      if (matchingMed) {
        const medName = matchingMed.medicationName || cat;
        reasons.push(`On ${medName} — ${this.getTestName(testDef)} monitoring required`);
      }
    }

    // 7. Health score pillar triggers
    if (ctx.healthScores && testDef.relatedHealthPillars.length > 0 && testDef.healthScoreThreshold > 0) {
      for (const pillar of testDef.relatedHealthPillars) {
        const score = this.getPillarScore(ctx.healthScores, pillar);
        if (score !== null && score < testDef.healthScoreThreshold) {
          reasons.push(`${this.formatPillarName(pillar)} health score is low (${Math.round(score)}/100)`);
          if (urgency === 'low') urgency = 'medium';
        }
      }
    }

    // 8. Treatment target triggers
    for (const target of ctx.treatmentTargets) {
      const targetNameLower = target.biomarkerName.toLowerCase();
      const matchesBiomarker = testDef.relatedBiomarkerNames.some(
        name => name.toLowerCase() === targetNameLower,
      );
      if (matchesBiomarker) {
        const valueInfo = target.baselineValue && target.latestValue
          ? ` (baseline ${target.baselineValue} → current ${target.latestValue})`
          : '';
        if (target.status === 'worsened') {
          urgency = 'high';
          reasons.push(`Treatment target for ${target.biomarkerName} has worsened${valueInfo}`);
        } else if (target.status === 'stalled') {
          if (urgency === 'low') urgency = 'medium';
          reasons.push(`Treatment target for ${target.biomarkerName} is stalled${valueInfo}`);
        }
      }
    }

    // 9. Lifestyle-specific triggers (preserve original engine behavior)
    this.addLifestyleReasons(testDef, ctx, reasons);

    // For essential tier tests, always include even without specific reasons
    if (testDef.tier === 'essential' && reasons.length === 0) {
      const desc = testDef.monitoringDescription
        ? `Annual screening — ${testDef.monitoringDescription}`
        : `Annual screening — part of the essential health panel`;
      reasons.push(desc);
    }

    // For recommended/optional: only include if there's at least one reason (or it's a lifestyle trigger)
    if (testDef.tier !== 'essential' && reasons.length === 0) {
      return null; // Not triggered — skip this test
    }

    return {
      testKey: testDef.key,
      triggerReasons: reasons,
      urgency,
      lastTestedDate,
      lastTestedValue,
      lastTestedStatus,
      isOverdue,
      coveredByRecentResult: false,
    };
  }

  // ============================
  // Medication Monitoring
  // ============================

  private addMedicationMonitoringTests(
    ctx: RuleContext,
    essential: RecommendedTest[],
    recommended: RecommendedTest[],
    covered: RecommendedTest[],
  ) {
    const allExistingKeys = new Set([
      ...essential.map(t => t.testKey),
      ...recommended.map(t => t.testKey),
      ...covered.map(t => t.testKey),
    ]);

    for (const rule of MEDICATION_MONITORING_RULES) {
      // Check if user is on this medication category
      const matchesMed = ctx.activeMedications.some(med => {
        const catMatch = med.category?.toLowerCase() === rule.category.toLowerCase();
        if (!catMatch) return false;

        // If rule has specific generics, also check generic name
        if (rule.specificGenerics && rule.specificGenerics.length > 0) {
          const genericLower = med.genericName?.toLowerCase() ?? '';
          return rule.specificGenerics.some(g => genericLower.includes(g.toLowerCase()));
        }
        return true;
      });

      if (!matchesMed) continue;

      // Add each required test that isn't already in the lists
      for (const testKey of rule.requiredTestKeys) {
        if (allExistingKeys.has(testKey)) continue;

        const testDef = SCREENING_TEST_CATALOG[testKey];
        if (!testDef) continue;

        // Check if already covered by recent result using monitoring interval
        const biomarkerResult = this.findMatchingBiomarker(testDef, ctx.biomarkerMap);
        if (biomarkerResult) {
          const ageMonths = biomarkerResult.ageDays / 30.44;
          const medSeverity = this.classifyStatus(biomarkerResult.status);
          if (ageMonths <= rule.checkIntervalMonths && (medSeverity === 'ok' || medSeverity === 'borderline')) {
            // Covered by recent normal result within monitoring interval
            const medNameCovered = ctx.activeMedications.find(
              m => m.category?.toLowerCase() === rule.category.toLowerCase(),
            )?.medicationName ?? rule.category;
            const nextMedDue = this.calculateNextDueDate(biomarkerResult.reportDate, rule.checkIntervalMonths);
            covered.push({
              testKey,
              triggerReasons: [`Last tested ${this.formatDate(biomarkerResult.reportDate)} — normal for ${medNameCovered} monitoring, next check ${nextMedDue}`],
              urgency: 'low',
              lastTestedDate: biomarkerResult.reportDate,
              lastTestedValue: `${biomarkerResult.value} ${biomarkerResult.unit ?? ''}`.trim(),
              lastTestedStatus: biomarkerResult.status,
              isOverdue: false,
              coveredByRecentResult: true,
            });
            allExistingKeys.add(testKey);
            continue;
          }
        }

        // Not covered — add as recommended with medication monitoring reason
        const medName = ctx.activeMedications.find(
          m => m.category?.toLowerCase() === rule.category.toLowerCase(),
        )?.medicationName ?? rule.category;
        const testName = testDef.shortName || testDef.name;

        recommended.push({
          testKey,
          triggerReasons: [`On ${medName} — ${testName} monitoring required every ${rule.checkIntervalMonths} months`],
          urgency: 'medium',
          lastTestedDate: biomarkerResult?.reportDate ?? null,
          lastTestedValue: biomarkerResult ? `${biomarkerResult.value} ${biomarkerResult.unit ?? ''}`.trim() : null,
          lastTestedStatus: biomarkerResult?.status ?? null,
          isOverdue: biomarkerResult ? (biomarkerResult.ageDays / 30.44) > rule.checkIntervalMonths : true,
          coveredByRecentResult: false,
        });
        allExistingKeys.add(testKey);
      }
    }
  }

  // ============================
  // Lifestyle Triggers (preserved from original engine)
  // ============================

  private addLifestyleReasons(testDef: ScreeningTestDefinition, ctx: RuleContext, reasons: string[]) {
    switch (testDef.key) {
      case 'fasting_insulin':
        if (ctx.bmi !== null && ctx.bmi > 25) reasons.push(`BMI is ${ctx.bmi.toFixed(1)} (above 25)`);
        if (ctx.age > 35 && reasons.length === 0) reasons.push('Age over 35');
        break;
      case 'hscrp':
      case 'homocysteine':
        if (ctx.isSmoker) reasons.push('Current smoker');
        if (ctx.age > 40 && reasons.length === 0) reasons.push('Age over 40');
        break;
      case 'iron_studies':
        if (ctx.isVegetarianOrVegan) reasons.push('Vegetarian/vegan diet');
        if (ctx.isFemaleReproductiveAge) reasons.push('Female of reproductive age');
        break;
      case 'folate':
        if (ctx.isVegetarianOrVegan) reasons.push('Vegetarian/vegan diet');
        break;
      case 'ggt':
        if (ctx.isRegularAlcohol) reasons.push('Regular alcohol consumption');
        break;
      case 'hormonal_panel':
        if (ctx.isFemaleReproductiveAge) reasons.push('Female of reproductive age (15-45)');
        break;
      case 'pcod_hormones':
        if (ctx.hasPCOD) reasons.push('PCOD/PCOS diagnosis');
        break;
      case 'uric_acid':
        if (ctx.bmi !== null && ctx.bmi > 30) reasons.push(`BMI is ${ctx.bmi.toFixed(1)} (above 30)`);
        break;
      case 'esr':
        if (ctx.age > 50) reasons.push('Age over 50');
        break;
      case 'psa':
        if (ctx.sex === 'male' && ctx.age > 45) reasons.push('Male over 45 — routine prostate screening');
        break;
      case 'chest_xray':
      case 'ct_chest':
        if (ctx.isSmoker) reasons.push('Current smoker');
        if (ctx.isTobaccoChewer) reasons.push('Tobacco chewer');
        if (ctx.isFormerSmoker) reasons.push('Former smoker');
        break;
      case 'magnesium':
        if (ctx.highStress) reasons.push('High stress level');
        if (ctx.poorSleep) reasons.push('Sleep quality concerns');
        break;
      case 'cortisol':
        if (ctx.highStress) reasons.push('High stress level reported');
        break;
      case 'zinc':
        if (ctx.highStress) reasons.push('High stress level');
        break;
    }
  }

  // ============================
  // Biomarker Matching
  // ============================

  private findMatchingBiomarker(
    testDef: ScreeningTestDefinition,
    biomarkerMap: Map<string, RecentBiomarkerResult>,
  ): RecentBiomarkerResult | null {
    if (testDef.relatedBiomarkerNames.length === 0) return null;

    // Pass 1 — Exact case-insensitive match (fast path)
    let bestMatch: RecentBiomarkerResult | null = null;
    let bestAgeDays = Infinity;

    for (const name of testDef.relatedBiomarkerNames) {
      const result = biomarkerMap.get(name.toLowerCase());
      if (result && result.ageDays < bestAgeDays) {
        bestMatch = result;
        bestAgeDays = result.ageDays;
      }
    }
    if (bestMatch) return bestMatch;

    // Pass 2 — Substring/contains fallback (safety net for aliases)
    for (const [dbKey, result] of biomarkerMap.entries()) {
      for (const name of testDef.relatedBiomarkerNames) {
        const nameLower = name.toLowerCase();
        // Guard: name must be at least 3 chars to prevent false positives
        if (nameLower.length < 3) continue;
        if (dbKey.includes(nameLower) || nameLower.includes(dbKey)) {
          if (result.ageDays < bestAgeDays) {
            bestMatch = result;
            bestAgeDays = result.ageDays;
          }
        }
      }
    }

    return bestMatch;
  }

  // ============================
  // Health Score Helpers
  // ============================

  private getPillarScore(scores: HealthScoreSummary, pillar: string): number | null {
    switch (pillar) {
      case 'cardiovascular': return scores.cardiovascularScore;
      case 'recovery_sleep': return scores.recoverySleepScore;
      case 'physical_fitness': return scores.physicalFitnessScore;
      case 'stress_mental': return scores.stressMentalScore;
      case 'body_metabolic': return scores.bodyMetabolicScore;
      default: return null;
    }
  }

  private formatPillarName(pillar: string): string {
    switch (pillar) {
      case 'cardiovascular': return 'Cardiovascular';
      case 'recovery_sleep': return 'Recovery & Sleep';
      case 'physical_fitness': return 'Physical Fitness';
      case 'stress_mental': return 'Stress & Mental';
      case 'body_metabolic': return 'Body & Metabolic';
      default: return pillar;
    }
  }

  // ============================
  // Utility Helpers
  // ============================

  private formatDate(dateStr: string): string {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }

  private calculateAge(dateOfBirth?: string | null): number {
    if (!dateOfBirth) return 30; // Default if unknown
    const dob = new Date(dateOfBirth);
    const today = new Date();
    let age = today.getFullYear() - dob.getFullYear();
    const monthDiff = today.getMonth() - dob.getMonth();
    if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < dob.getDate())) {
      age--;
    }
    return age;
  }

  private calculateBMI(heightCm?: number | null, weightKg?: number | null): number | null {
    if (!heightCm || !weightKg || heightCm <= 0) return null;
    const heightM = heightCm / 100;
    return weightKg / (heightM * heightM);
  }

  /**
   * Calculate the next due date from a report date + threshold months.
   * Returns a human-readable string like "Sep 2025".
   */
  private calculateNextDueDate(reportDate: string, thresholdMonths: number): string {
    try {
      const d = new Date(reportDate);
      d.setMonth(d.getMonth() + thresholdMonths);
      return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    } catch {
      return `${thresholdMonths} months after last test`;
    }
  }

  /**
   * Get short readable name for a test definition.
   */
  private getTestName(testDef: ScreeningTestDefinition): string {
    return testDef.shortName || testDef.name;
  }

  /**
   * Classify a biomarker status into a severity level.
   * - 'ok' → normal, good, excellent, unknown → treat as covered
   * - 'borderline' → borderline_low, borderline_high → mild concern, retest at standard interval
   * - 'abnormal' → low, high → retest sooner
   * - 'critical' → critical_low, critical_high → urgent retest
   */
  private classifyStatus(status: string): 'ok' | 'borderline' | 'abnormal' | 'critical' {
    switch (status) {
      case 'normal':
      case 'good':
      case 'excellent':
      case 'unknown':
        return 'ok';
      case 'borderline_low':
      case 'borderline_high':
        return 'borderline';
      case 'low':
      case 'high':
        return 'abnormal';
      case 'critical_low':
      case 'critical_high':
        return 'critical';
      default:
        return 'ok';
    }
  }

  /**
   * Format a raw status string for display (e.g., 'borderline_high' → 'borderline high').
   */
  private formatStatus(status: string): string {
    return status.replace(/_/g, ' ');
  }

  /**
   * Compute a simple hash of the profile to detect changes.
   * Not cryptographic — just for staleness detection.
   */
  computeProfileHash(profile: FullProfile): string {
    const data = JSON.stringify({
      _v: ENGINE_VERSION,
      p: profile.profile ? {
        dob: profile.profile.date_of_birth,
        sex: profile.profile.sex,
        bmi: profile.profile.bmi,
        h: profile.profile.height_cm,
        w: profile.profile.weight_kg,
      } : null,
      c: profile.conditions.map(c => c.condition_name).sort(),
      f: profile.familyMembers.map(f => ({
        r: f.relation,
        c: f.conditions?.map(c => c.condition_name).sort(),
      })),
      l: profile.lifestyle ? {
        d: profile.lifestyle.diet_type,
        s: profile.lifestyle.smoking_status,
        a: profile.lifestyle.alcohol_status,
        tc: profile.lifestyle.tobacco_chewing,
        sl: profile.lifestyle.stress_level,
        sq: profile.lifestyle.sleep_quality,
      } : null,
      w: profile.womensHealth ? {
        pcod: profile.womensHealth.pcod_diagnosed,
        ms: profile.womensHealth.menopause_status,
      } : null,
      m: profile.medications.map(m => m.medicine_name).sort(),
    });
    // Simple hash
    let hash = 0;
    for (let i = 0; i < data.length; i++) {
      const char = data.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash |= 0;
    }
    return hash.toString(36);
  }
}
