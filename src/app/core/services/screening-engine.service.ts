import { Injectable } from '@angular/core';
import { FullProfile } from './profile.service';
import { RecommendedTest, TieredRecommendation } from '../models/screening.model';
import { SCREENING_TEST_CATALOG, ESSENTIAL_TEST_KEYS, OPTIONAL_TEST_KEYS } from '../constants/screening-tests';

// ============================
// Rule Context — derived facts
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
}

@Injectable({ providedIn: 'root' })
export class ScreeningEngineService {

  /**
   * Main entry point: takes full profile, returns tiered recommendations.
   */
  generateRecommendations(profile: FullProfile): TieredRecommendation {
    const ctx = this.buildContext(profile);
    const essential = this.getEssentialTests();
    const recommended = this.evaluateTier2Rules(ctx);
    const optional = this.getOptionalTests(ctx);
    const profileHash = this.computeProfileHash(profile);
    return { essential, recommended, optional, profileHash };
  }

  // ============================
  // Context Builder
  // ============================

  private buildContext(profile: FullProfile): RuleContext {
    const p = profile.profile;
    const age = this.calculateAge(p?.date_of_birth);
    const sex = (p?.sex as 'male' | 'female' | 'other') ?? 'other';
    const bmi = p?.bmi ?? this.calculateBMI(p?.height_cm, p?.weight_kg);

    // Personal conditions — lowercased for matching
    const personalConditions = new Set<string>();
    for (const c of profile.conditions) {
      personalConditions.add(c.condition_name.toLowerCase());
    }

    // Family conditions — from JSONB arrays across all family members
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

    return {
      age, sex, bmi,
      personalConditions, familyConditions,
      isVegetarianOrVegan, isSmoker, isFormerSmoker, isTobaccoChewer, isRegularAlcohol,
      highStress, poorSleep,
      isFemale, isFemaleReproductiveAge, hasPCOD,
      medicationNames,
    };
  }

  // ============================
  // Tier 1: Essential (everyone)
  // ============================

  private getEssentialTests(): RecommendedTest[] {
    return ESSENTIAL_TEST_KEYS.map(key => ({
      testKey: key,
      triggerReasons: ['Part of the essential screening panel for all adults'],
    }));
  }

  // ============================
  // Tier 2: Rule-based
  // ============================

  private evaluateTier2Rules(ctx: RuleContext): RecommendedTest[] {
    const rules: ((ctx: RuleContext) => RecommendedTest | null)[] = [
      this.ruleFastingInsulin,
      this.ruleHsCRP,
      this.ruleHomocysteine,
      this.ruleLpA,
      this.ruleIronStudies,
      this.ruleFolate,
      this.ruleGGT,
      this.ruleHormonalPanel,
      this.rulePCODHormones,
      this.ruleMicroalbumin,
      this.ruleElectrolytes,
      this.ruleUricAcid,
      this.ruleESR,
      this.rulePSA,
      this.ruleChestXray,
    ];

    const results: RecommendedTest[] = [];
    for (const rule of rules) {
      const result = rule.call(this, ctx);
      if (result) results.push(result);
    }
    return results;
  }

  // --- Individual Rules ---

  private ruleFastingInsulin(ctx: RuleContext): RecommendedTest | null {
    const reasons: string[] = [];
    if (this.hasFamilyCondition(ctx, 'type 2 diabetes'))
      reasons.push('Family history of diabetes');
    if (ctx.personalConditions.has('type 2 diabetes'))
      reasons.push('Personal history of diabetes');
    if (ctx.bmi !== null && ctx.bmi > 25)
      reasons.push(`BMI is ${ctx.bmi.toFixed(1)} (above 25)`);
    if (ctx.age > 35)
      reasons.push('Age over 35');
    return reasons.length > 0 ? { testKey: 'fasting_insulin', triggerReasons: reasons } : null;
  }

  private ruleHsCRP(ctx: RuleContext): RecommendedTest | null {
    const reasons: string[] = [];
    if (this.hasFamilyCondition(ctx, 'heart disease'))
      reasons.push('Family history of heart disease');
    if (ctx.age > 40)
      reasons.push('Age over 40');
    if (ctx.isSmoker)
      reasons.push('Current smoker');
    return reasons.length > 0 ? { testKey: 'hscrp', triggerReasons: reasons } : null;
  }

  private ruleHomocysteine(ctx: RuleContext): RecommendedTest | null {
    const reasons: string[] = [];
    if (this.hasFamilyCondition(ctx, 'heart disease'))
      reasons.push('Family history of heart disease');
    if (ctx.age > 40)
      reasons.push('Age over 40');
    if (ctx.isSmoker)
      reasons.push('Current smoker');
    return reasons.length > 0 ? { testKey: 'homocysteine', triggerReasons: reasons } : null;
  }

  private ruleLpA(ctx: RuleContext): RecommendedTest | null {
    const reasons: string[] = [];
    if (this.hasFamilyCondition(ctx, 'heart disease'))
      reasons.push('Family history of heart disease');
    if (ctx.personalConditions.has('heart disease'))
      reasons.push('Personal history of heart disease');
    if (ctx.personalConditions.has('high cholesterol'))
      reasons.push('Personal history of high cholesterol');
    return reasons.length > 0 ? { testKey: 'lp_a', triggerReasons: reasons } : null;
  }

  private ruleIronStudies(ctx: RuleContext): RecommendedTest | null {
    const reasons: string[] = [];
    if (ctx.isVegetarianOrVegan)
      reasons.push('Vegetarian/vegan diet');
    if (ctx.isFemaleReproductiveAge)
      reasons.push('Female of reproductive age');
    if (ctx.personalConditions.has('anemia'))
      reasons.push('History of anemia');
    return reasons.length > 0 ? { testKey: 'iron_studies', triggerReasons: reasons } : null;
  }

  private ruleFolate(ctx: RuleContext): RecommendedTest | null {
    const reasons: string[] = [];
    if (ctx.isVegetarianOrVegan)
      reasons.push('Vegetarian/vegan diet');
    if (ctx.personalConditions.has('anemia'))
      reasons.push('History of anemia');
    return reasons.length > 0 ? { testKey: 'folate', triggerReasons: reasons } : null;
  }

  private ruleGGT(ctx: RuleContext): RecommendedTest | null {
    const reasons: string[] = [];
    if (ctx.isRegularAlcohol)
      reasons.push('Regular alcohol consumption');
    if (ctx.personalConditions.has('liver disease'))
      reasons.push('History of liver disease');
    return reasons.length > 0 ? { testKey: 'ggt', triggerReasons: reasons } : null;
  }

  private ruleHormonalPanel(ctx: RuleContext): RecommendedTest | null {
    if (ctx.isFemaleReproductiveAge) {
      return {
        testKey: 'hormonal_panel',
        triggerReasons: ['Female of reproductive age (15-45)'],
      };
    }
    return null;
  }

  private rulePCODHormones(ctx: RuleContext): RecommendedTest | null {
    if (ctx.hasPCOD) {
      return {
        testKey: 'pcod_hormones',
        triggerReasons: ['PCOD/PCOS diagnosis'],
      };
    }
    return null;
  }

  private ruleMicroalbumin(ctx: RuleContext): RecommendedTest | null {
    const reasons: string[] = [];
    if (ctx.personalConditions.has('hypertension'))
      reasons.push('History of hypertension');
    if (ctx.personalConditions.has('type 2 diabetes'))
      reasons.push('History of diabetes');
    if (ctx.personalConditions.has('kidney disease'))
      reasons.push('History of kidney disease');
    return reasons.length > 0 ? { testKey: 'microalbumin', triggerReasons: reasons } : null;
  }

  private ruleElectrolytes(ctx: RuleContext): RecommendedTest | null {
    const reasons: string[] = [];
    if (ctx.personalConditions.has('hypertension'))
      reasons.push('History of hypertension');
    if (ctx.personalConditions.has('kidney disease'))
      reasons.push('History of kidney disease');
    // Check for diuretics or BP medications
    for (const med of ctx.medicationNames) {
      if (med.includes('diuretic') || med.includes('furosemide') || med.includes('hydrochlorothiazide')
        || med.includes('torsemide') || med.includes('spironolactone') || med.includes('amiloride')) {
        reasons.push('Currently on diuretic/BP medication');
        break;
      }
    }
    return reasons.length > 0 ? { testKey: 'electrolytes', triggerReasons: reasons } : null;
  }

  private ruleUricAcid(ctx: RuleContext): RecommendedTest | null {
    const reasons: string[] = [];
    if (ctx.personalConditions.has('gout/high uric acid'))
      reasons.push('History of gout or high uric acid');
    if (ctx.bmi !== null && ctx.bmi > 30)
      reasons.push(`BMI is ${ctx.bmi.toFixed(1)} (above 30)`);
    return reasons.length > 0 ? { testKey: 'uric_acid', triggerReasons: reasons } : null;
  }

  private ruleESR(ctx: RuleContext): RecommendedTest | null {
    const reasons: string[] = [];
    if (ctx.age > 50)
      reasons.push('Age over 50');
    if (ctx.personalConditions.has('arthritis'))
      reasons.push('History of arthritis');
    // Check for autoimmune conditions
    for (const cond of ctx.personalConditions) {
      if (cond.includes('autoimmune') || cond.includes('lupus') || cond.includes('rheumatoid')) {
        reasons.push('History of autoimmune condition');
        break;
      }
    }
    return reasons.length > 0 ? { testKey: 'esr', triggerReasons: reasons } : null;
  }

  private rulePSA(ctx: RuleContext): RecommendedTest | null {
    if (ctx.sex === 'male' && ctx.age > 45) {
      return {
        testKey: 'psa',
        triggerReasons: ['Male over 45 — routine prostate screening'],
      };
    }
    return null;
  }

  private ruleChestXray(ctx: RuleContext): RecommendedTest | null {
    const reasons: string[] = [];
    if (ctx.isSmoker)
      reasons.push('Current smoker');
    if (ctx.isTobaccoChewer)
      reasons.push('Tobacco chewer');
    if (ctx.isFormerSmoker)
      reasons.push('Former smoker');
    return reasons.length > 0 ? { testKey: 'chest_xray', triggerReasons: reasons } : null;
  }

  // ============================
  // Tier 3: Optional
  // ============================

  private getOptionalTests(ctx: RuleContext): RecommendedTest[] {
    const optional: RecommendedTest[] = [];

    optional.push({ testKey: 'vitamin_a', triggerReasons: ['General wellness optimization'] });

    // Zinc — more relevant with stress/poor immunity indicators
    const zincReasons: string[] = ['General wellness'];
    if (ctx.highStress) zincReasons.push('High stress level');
    optional.push({ testKey: 'zinc', triggerReasons: zincReasons });

    // Magnesium — relevant for stress/sleep issues
    const magReasons: string[] = ['General wellness'];
    if (ctx.highStress) magReasons.push('High stress level');
    if (ctx.poorSleep) magReasons.push('Sleep quality concerns');
    optional.push({ testKey: 'magnesium', triggerReasons: magReasons });

    // Cortisol — relevant for high stress
    const cortisolReasons: string[] = ['Stress monitoring'];
    if (ctx.highStress) cortisolReasons.push('High stress level reported');
    optional.push({ testKey: 'cortisol', triggerReasons: cortisolReasons });

    // HbA1c repeat — relevant for family diabetes or prediabetic risk
    const hba1cReasons: string[] = ['More frequent monitoring'];
    if (this.hasFamilyCondition(ctx, 'type 2 diabetes'))
      hba1cReasons.push('Family history of diabetes');
    if (ctx.personalConditions.has('type 2 diabetes'))
      hba1cReasons.push('Personal history of diabetes');
    optional.push({ testKey: 'hba1c_repeat', triggerReasons: hba1cReasons });

    return optional;
  }

  // ============================
  // Helpers
  // ============================

  private hasFamilyCondition(ctx: RuleContext, conditionName: string): boolean {
    return ctx.familyConditions.has(conditionName.toLowerCase());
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
   * Compute a simple hash of the profile to detect changes.
   * Not cryptographic — just for staleness detection.
   */
  computeProfileHash(profile: FullProfile): string {
    const data = JSON.stringify({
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
