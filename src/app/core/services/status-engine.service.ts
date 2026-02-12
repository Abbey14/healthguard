import { Injectable } from '@angular/core';
import {
  StatusFlag,
  TestCatalogEntry,
  ConditionalTarget,
  MatchedConditionalTarget,
} from '../models/medical-record.model';
import { FullProfile } from './profile.service';

export interface StatusResult {
  status: StatusFlag;
  rangeLow: number | null;
  rangeHigh: number | null;
  rangeSource: 'catalog_sex' | 'catalog_default' | 'pdf_range' | 'none';
}

export interface DeviationResult {
  percent: number;
  direction: 'below' | 'above' | 'within';
}

@Injectable({ providedIn: 'root' })
export class StatusEngineService {
  /**
   * Compute status flag for a test result value.
   * Priority: qualitative_mappings (text) → zero_is_ideal → catalog sex-specific → catalog default → PDF range → unknown
   * Borderline: within 10% of range width from boundary
   * Critical: beyond 30% of range width from boundary
   * Good/Excellent: within optimal sub-ranges (if defined in catalog)
   */
  computeStatus(
    value: number | null | undefined,
    catalogEntry: TestCatalogEntry | null,
    userSex: string | null | undefined,
    pdfRangeLow: number | null | undefined,
    pdfRangeHigh: number | null | undefined,
    valueText?: string | null,
  ): StatusResult {
    // Handle text-based results (e.g., "Negative", "Pale Yellow", "Clear")
    if (value == null && valueText) {
      const textStatus = this.resolveTextStatus(valueText, catalogEntry);
      if (textStatus) {
        return { status: textStatus, rangeLow: null, rangeHigh: null, rangeSource: 'none' };
      }
      return { status: 'unknown', rangeLow: null, rangeHigh: null, rangeSource: 'none' };
    }

    if (value == null) {
      return { status: 'unknown', rangeLow: null, rangeHigh: null, rangeSource: 'none' };
    }

    // Handle zero_is_ideal tests (Urine absence tests, serology, etc.)
    if (catalogEntry?.zero_is_ideal) {
      if (value === 0 || value < 0) {
        return { status: 'good', rangeLow: null, rangeHigh: null, rangeSource: 'none' };
      }
      // Very low positive values on zero_is_ideal tests (0.1-1.0) are negligible
      if (value <= 1.0) {
        return { status: 'good', rangeLow: null, rangeHigh: null, rangeSource: 'none' };
      }
      // Positive value on a zero_is_ideal test is concerning
      // Use range if available to determine critical vs high
      const rangeInfo = this.getApplicableRange(catalogEntry, userSex, pdfRangeLow, pdfRangeHigh);
      if (rangeInfo.rangeHigh != null && value > rangeInfo.rangeHigh) {
        const rangeWidth = Math.max((rangeInfo.rangeHigh - (rangeInfo.rangeLow ?? 0)), 1);
        const criticalMargin = rangeWidth * 0.30;
        if (value > rangeInfo.rangeHigh + criticalMargin) {
          return { status: 'critical_high', rangeLow: rangeInfo.rangeLow, rangeHigh: rangeInfo.rangeHigh, rangeSource: rangeInfo.source };
        }
        return { status: 'high', rangeLow: rangeInfo.rangeLow, rangeHigh: rangeInfo.rangeHigh, rangeSource: rangeInfo.source };
      }
      // Any positive value above 1.0 = high for zero_is_ideal
      return { status: 'high', rangeLow: null, rangeHigh: null, rangeSource: 'none' };
    }

    // Determine applicable range
    const rangeInfo = this.getApplicableRange(catalogEntry, userSex, pdfRangeLow, pdfRangeHigh);

    // Handle one-directional ranges (only upper or only lower bound)
    if (rangeInfo.rangeLow == null && rangeInfo.rangeHigh == null) {
      return { status: 'unknown', rangeLow: null, rangeHigh: null, rangeSource: rangeInfo.source };
    }

    const { rangeLow, rangeHigh } = rangeInfo;

    // Case 1: Both bounds available (standard two-sided range)
    if (rangeLow != null && rangeHigh != null) {
      let rangeWidth = rangeHigh - rangeLow;
      if (rangeWidth <= 0) rangeWidth = 1;

      const borderlineMargin = rangeWidth * 0.10;
      const criticalMargin = rangeWidth * 0.30;

      let status: StatusFlag;

      if (value < rangeLow - criticalMargin) {
        status = 'critical_low';
      } else if (value > rangeHigh + criticalMargin) {
        status = 'critical_high';
      } else if (value < rangeLow) {
        status = 'low';
      } else if (value > rangeHigh) {
        status = 'high';
      } else if (value < rangeLow + borderlineMargin) {
        status = 'borderline_low';
      } else if (value > rangeHigh - borderlineMargin) {
        status = 'borderline_high';
      } else {
        // Value is within normal range — check for good/excellent
        status = 'normal';

        if (catalogEntry?.optimal_range) {
          const excellentRange = this.resolveOptimalRange(catalogEntry, userSex, 'excellent');
          const goodRange = this.resolveOptimalRange(catalogEntry, userSex, 'good');

          // Check excellent first (it's a subset of good)
          if (excellentRange && value >= excellentRange.low && value <= excellentRange.high) {
            status = 'excellent';
          } else if (goodRange && value >= goodRange.low && value <= goodRange.high) {
            status = 'good';
          }
        }
      }

      return { status, rangeLow, rangeHigh, rangeSource: rangeInfo.source };
    }

    // Case 2: Upper-limit only (e.g., "<37" for ESR, "<200" for Total Cholesterol)
    if (rangeLow == null && rangeHigh != null) {
      const margin = rangeHigh * 0.10; // 10% of upper bound for borderline
      const criticalMargin = rangeHigh * 0.30; // 30% for critical

      let status: StatusFlag;
      if (value > rangeHigh + criticalMargin) {
        status = 'critical_high';
      } else if (value > rangeHigh) {
        status = 'high';
      } else if (value > rangeHigh - margin) {
        status = 'borderline_high';
      } else {
        status = 'normal';
        // Check for good/excellent sub-ranges
        if (catalogEntry?.optimal_range) {
          const excellentRange = this.resolveOptimalRange(catalogEntry, userSex, 'excellent');
          const goodRange = this.resolveOptimalRange(catalogEntry, userSex, 'good');
          if (excellentRange && value >= excellentRange.low && value <= excellentRange.high) {
            status = 'excellent';
          } else if (goodRange && value >= goodRange.low && value <= goodRange.high) {
            status = 'good';
          }
        }
      }
      return { status, rangeLow: null, rangeHigh, rangeSource: rangeInfo.source };
    }

    // Case 3: Lower-limit only (e.g., ">25" for Vitamin D sufficiency)
    if (rangeLow != null && rangeHigh == null) {
      const margin = rangeLow * 0.10; // 10% of lower bound for borderline
      const criticalMargin = rangeLow * 0.30; // 30% for critical

      let status: StatusFlag;
      if (value < rangeLow - criticalMargin) {
        status = 'critical_low';
      } else if (value < rangeLow) {
        status = 'low';
      } else if (value < rangeLow + margin) {
        status = 'borderline_low';
      } else {
        status = 'normal';
        if (catalogEntry?.optimal_range) {
          const excellentRange = this.resolveOptimalRange(catalogEntry, userSex, 'excellent');
          const goodRange = this.resolveOptimalRange(catalogEntry, userSex, 'good');
          if (excellentRange && value >= excellentRange.low && value <= excellentRange.high) {
            status = 'excellent';
          } else if (goodRange && value >= goodRange.low && value <= goodRange.high) {
            status = 'good';
          }
        }
      }
      return { status, rangeLow, rangeHigh: null, rangeSource: rangeInfo.source };
    }

    // Fallback (should never reach here)
    return { status: 'unknown', rangeLow: null, rangeHigh: null, rangeSource: 'none' };
  }

  /**
   * Resolve sex-specific or generic optimal range for a tier.
   */
  private resolveOptimalRange(
    catalogEntry: TestCatalogEntry,
    userSex: string | null | undefined,
    tier: 'good' | 'excellent',
  ): { low: number; high: number } | null {
    const opt = catalogEntry.optimal_range;
    if (!opt) return null;

    // Try sex-specific first
    if (userSex === 'male') {
      const sexKey = tier === 'good' ? 'good_male' : 'excellent_male';
      if (opt[sexKey]) return opt[sexKey]!;
    }
    if (userSex === 'female') {
      const sexKey = tier === 'good' ? 'good_female' : 'excellent_female';
      if (opt[sexKey]) return opt[sexKey]!;
    }

    // Generic fallback
    return opt[tier] ?? null;
  }

  /**
   * Resolve status for text-based results using qualitative_mappings.
   * Falls back to generic negative/positive detection for zero_is_ideal tests.
   */
  private resolveTextStatus(
    valueText: string,
    catalogEntry: TestCatalogEntry | null,
  ): StatusFlag | null {
    const normalized = valueText.toLowerCase().trim();

    // 1. Check qualitative_mappings from catalog (exact match)
    if (catalogEntry?.qualitative_mappings) {
      const mapped = catalogEntry.qualitative_mappings[normalized];
      if (mapped) return mapped;

      // Also try partial matching for multi-word values
      for (const [key, status] of Object.entries(catalogEntry.qualitative_mappings)) {
        if (normalized.includes(key) || key.includes(normalized)) {
          return status;
        }
      }
    }

    // 2. Generic negative/positive detection for zero_is_ideal tests
    if (catalogEntry?.zero_is_ideal) {
      const negativeTerms = [
        'negative', 'non-reactive', 'non reactive', 'not detected',
        'absent', 'nil', 'none', 'normal', '0',
        'not seen', 'none seen', 'not present',
      ];
      if (negativeTerms.includes(normalized)) return 'good';
      if (normalized === 'trace' || normalized === 'rare') return 'normal';

      const positiveTerms = ['positive', 'reactive', 'detected', 'present'];
      if (positiveTerms.includes(normalized)) return 'high';
    }

    return null;
  }

  /**
   * Get the applicable reference range for a test.
   * Priority: catalog sex-specific → catalog default → PDF range
   */
  getApplicableRange(
    catalogEntry: TestCatalogEntry | null,
    userSex: string | null | undefined,
    pdfRangeLow?: number | null,
    pdfRangeHigh?: number | null,
  ): { rangeLow: number | null; rangeHigh: number | null; source: StatusResult['rangeSource'] } {
    if (catalogEntry?.reference_range) {
      const ref = catalogEntry.reference_range;

      // Try sex-specific first
      if (userSex === 'male' && ref.male) {
        return { rangeLow: ref.male.low, rangeHigh: ref.male.high, source: 'catalog_sex' };
      }
      if (userSex === 'female' && ref.female) {
        return { rangeLow: ref.female.low, rangeHigh: ref.female.high, source: 'catalog_sex' };
      }

      // Fallback to default
      if (ref.default) {
        return { rangeLow: ref.default.low, rangeHigh: ref.default.high, source: 'catalog_default' };
      }

      // If sex-specific exists but not for this user's sex, use whichever exists
      if (ref.male) {
        return { rangeLow: ref.male.low, rangeHigh: ref.male.high, source: 'catalog_default' };
      }
      if (ref.female) {
        return { rangeLow: ref.female.low, rangeHigh: ref.female.high, source: 'catalog_default' };
      }
    }

    // Fallback to PDF range
    if (pdfRangeLow != null || pdfRangeHigh != null) {
      return { rangeLow: pdfRangeLow ?? null, rangeHigh: pdfRangeHigh ?? null, source: 'pdf_range' };
    }

    return { rangeLow: null, rangeHigh: null, source: 'none' };
  }

  /**
   * Get personalized targets applicable to a test based on user profile.
   */
  getPersonalizedTargets(
    catalogEntry: TestCatalogEntry | null,
    profile: FullProfile | null,
  ): MatchedConditionalTarget[] {
    if (!catalogEntry?.conditional_targets?.length || !profile) return [];

    const matched: MatchedConditionalTarget[] = [];

    for (const target of catalogEntry.conditional_targets) {
      const match = this.matchTarget(target, profile);
      if (match) {
        matched.push(match);
      }
    }

    return matched;
  }

  /**
   * Compute percentage deviation from reference range.
   */
  computePercentDeviation(
    value: number,
    rangeLow: number,
    rangeHigh: number,
  ): DeviationResult {
    if (value < rangeLow) {
      const rangeWidth = rangeHigh - rangeLow || 1;
      const deviation = rangeLow - value;
      return { percent: Math.round((deviation / rangeWidth) * 100), direction: 'below' };
    }
    if (value > rangeHigh) {
      const rangeWidth = rangeHigh - rangeLow || 1;
      const deviation = value - rangeHigh;
      return { percent: Math.round((deviation / rangeWidth) * 100), direction: 'above' };
    }
    return { percent: 0, direction: 'within' };
  }

  /**
   * Format a status flag for display.
   */
  formatStatus(status: StatusFlag | null | undefined): string {
    switch (status) {
      case 'excellent': return 'Excellent';
      case 'good': return 'Good';
      case 'normal': return 'Normal';
      case 'low': return 'Low';
      case 'high': return 'High';
      case 'critical_low': return 'Critical Low';
      case 'critical_high': return 'Critical High';
      case 'borderline_low': return 'Borderline Low';
      case 'borderline_high': return 'Borderline High';
      case 'unknown': return 'Unknown';
      default: return '--';
    }
  }

  /**
   * Get CSS classes for a status badge.
   */
  getStatusBadgeClasses(status: StatusFlag | null | undefined): string {
    switch (status) {
      case 'excellent': return 'bg-emerald-100 text-emerald-800 font-semibold';
      case 'good': return 'bg-green-50 text-green-700';
      case 'normal': return 'bg-gray-100 text-gray-600';
      case 'low': return 'bg-blue-50 text-blue-700';
      case 'high': return 'bg-red-50 text-red-700';
      case 'critical_low': return 'bg-blue-100 text-blue-800 font-semibold';
      case 'critical_high': return 'bg-red-100 text-red-800 font-semibold';
      case 'borderline_low': return 'bg-yellow-50 text-yellow-700';
      case 'borderline_high': return 'bg-yellow-50 text-yellow-700';
      case 'unknown': return 'bg-gray-50 text-gray-500';
      default: return 'bg-gray-50 text-gray-400';
    }
  }

  /**
   * Determine severity order for sorting (higher = more severe).
   */
  getStatusSeverity(status: StatusFlag | null | undefined): number {
    switch (status) {
      case 'critical_high': return 6;
      case 'critical_low': return 5;
      case 'high': return 4;
      case 'low': return 3;
      case 'borderline_high': return 2;
      case 'borderline_low': return 1;
      case 'normal': return 0;
      case 'good': return -1;
      case 'excellent': return -2;
      case 'unknown': return -3;
      default: return -4;
    }
  }

  /**
   * Check if a status is abnormal (needs medical attention).
   * Good, excellent, normal, and unknown are NOT abnormal.
   */
  isAbnormal(status: StatusFlag | null | undefined): boolean {
    return !!status
      && status !== 'normal'
      && status !== 'good'
      && status !== 'excellent'
      && status !== 'unknown';
  }

  // --- Private helpers ---

  private matchTarget(target: ConditionalTarget, profile: FullProfile): MatchedConditionalTarget | null {
    const matchValue = target.trigger_match_value.toLowerCase();

    switch (target.trigger_type) {
      case 'condition':
        return this.matchCondition(target, profile, matchValue);
      case 'family_history':
        return this.matchFamilyHistory(target, profile, matchValue);
      case 'lifestyle':
        return this.matchLifestyle(target, profile, matchValue);
      case 'womens_health':
        return this.matchWomensHealth(target, profile, matchValue);
      default:
        return null;
    }
  }

  private matchCondition(
    target: ConditionalTarget, profile: FullProfile, matchValue: string,
  ): MatchedConditionalTarget | null {
    // Check user's active/managed conditions
    const match = profile.conditions.find(
      c => c.condition_name.toLowerCase().includes(matchValue) &&
           (c.status === 'active' || c.status === 'managed'),
    );
    if (match) {
      return {
        target,
        matchedFrom: `Your condition: ${match.condition_name} (${match.status})`,
      };
    }
    return null;
  }

  private matchFamilyHistory(
    target: ConditionalTarget, profile: FullProfile, matchValue: string,
  ): MatchedConditionalTarget | null {
    for (const member of profile.familyMembers) {
      if (!member.conditions?.length) continue;
      const condMatch = member.conditions.find(
        c => c.condition_name.toLowerCase().includes(matchValue),
      );
      if (condMatch) {
        const relation = member.relation_name || member.relation;
        return {
          target,
          matchedFrom: `Family history: ${relation} — ${condMatch.condition_name}`,
        };
      }
    }
    return null;
  }

  private matchLifestyle(
    target: ConditionalTarget, profile: FullProfile, matchValue: string,
  ): MatchedConditionalTarget | null {
    if (!profile.lifestyle) return null;

    const field = target.trigger_match_field;
    if (field === 'diet_type') {
      if (profile.lifestyle.diet_type?.toLowerCase() === matchValue) {
        return {
          target,
          matchedFrom: `Your diet: ${profile.lifestyle.diet_type}`,
        };
      }
    }
    if (field === 'smoking_status') {
      if (profile.lifestyle.smoking_status?.toLowerCase() === matchValue) {
        return {
          target,
          matchedFrom: `Smoking status: ${profile.lifestyle.smoking_status}`,
        };
      }
    }

    return null;
  }

  private matchWomensHealth(
    target: ConditionalTarget, profile: FullProfile, matchValue: string,
  ): MatchedConditionalTarget | null {
    // Check conditions for PCOS
    if (matchValue === 'pcos') {
      const pcosCondition = profile.conditions.find(
        c => c.condition_name.toLowerCase().includes('pcos') ||
             c.condition_name.toLowerCase().includes('pcod'),
      );
      if (pcosCondition) {
        return { target, matchedFrom: `Your condition: ${pcosCondition.condition_name}` };
      }
      // Also check womensHealth.pcod_diagnosed
      if (profile.womensHealth?.pcod_diagnosed) {
        return { target, matchedFrom: 'Your profile: PCOD/PCOS diagnosed' };
      }
    }

    // Check for pregnancy
    if (matchValue === 'pregnancy') {
      const pregnancyCondition = profile.conditions.find(
        c => c.condition_name.toLowerCase().includes('pregnan') &&
             c.status === 'active',
      );
      if (pregnancyCondition) {
        return { target, matchedFrom: `Your condition: ${pregnancyCondition.condition_name}` };
      }
    }

    return null;
  }
}
