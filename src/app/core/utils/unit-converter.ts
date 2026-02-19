// ============================================================
// Unit Converter Utility
// Handles weight (kg/lbs) and height (cm/ft_in) conversions
// Used by: body-composition, profile, wearable forms
// ============================================================

// ============================
// WEIGHT CONVERSIONS
// ============================

const KG_TO_LBS = 2.20462;
const LBS_TO_KG = 1 / KG_TO_LBS;

export function kgToLbs(kg: number): number {
  return Math.round(kg * KG_TO_LBS * 10) / 10;
}

export function lbsToKg(lbs: number): number {
  return Math.round(lbs * LBS_TO_KG * 10) / 10;
}

// ============================
// HEIGHT CONVERSIONS
// ============================

const CM_PER_INCH = 2.54;
const INCHES_PER_FOOT = 12;

export interface FeetInches {
  feet: number;
  inches: number;
}

export function cmToFeetInches(cm: number): FeetInches {
  const totalInches = cm / CM_PER_INCH;
  const feet = Math.floor(totalInches / INCHES_PER_FOOT);
  const inches = Math.round(totalInches % INCHES_PER_FOOT);
  // Handle rounding: if inches === 12, bump feet
  if (inches >= 12) {
    return { feet: feet + 1, inches: 0 };
  }
  return { feet, inches };
}

export function feetInchesToCm(feet: number, inches: number): number {
  const totalInches = feet * INCHES_PER_FOOT + inches;
  return Math.round(totalInches * CM_PER_INCH * 10) / 10;
}

export function cmToInches(cm: number): number {
  return Math.round(cm / CM_PER_INCH * 10) / 10;
}

export function inchesToCm(inches: number): number {
  return Math.round(inches * CM_PER_INCH * 10) / 10;
}

// ============================
// DISPLAY FORMATTERS
// ============================

export function formatWeight(kg: number, unit: 'kg' | 'lbs'): string {
  if (unit === 'lbs') {
    return `${kgToLbs(kg)} lbs`;
  }
  return `${kg} kg`;
}

export function formatHeight(cm: number, unit: 'cm' | 'ft_in'): string {
  if (unit === 'ft_in') {
    const { feet, inches } = cmToFeetInches(cm);
    return `${feet}'${inches}"`;
  }
  return `${cm} cm`;
}

/**
 * Convert a display value back to the stored unit (kg/cm).
 * Used when saving forms that show values in user's preferred unit.
 */
export function toStoredWeight(value: number, displayUnit: 'kg' | 'lbs'): number {
  if (displayUnit === 'lbs') return lbsToKg(value);
  return value;
}

export function toStoredHeight(value: number, displayUnit: 'cm' | 'ft_in'): number {
  // For ft_in, use feetInchesToCm separately
  return value;
}

/**
 * Convert a stored value (kg/cm) to the user's display unit.
 */
export function toDisplayWeight(kg: number, displayUnit: 'kg' | 'lbs'): number {
  if (displayUnit === 'lbs') return kgToLbs(kg);
  return kg;
}

export function toDisplayHeight(cm: number, displayUnit: 'cm' | 'ft_in'): number {
  if (displayUnit === 'ft_in') return cmToInches(cm);
  return cm;
}

// ============================
// TEMPERATURE (bonus, for wearable skin temp)
// ============================

export function celsiusToFahrenheit(c: number): number {
  return Math.round((c * 9 / 5 + 32) * 10) / 10;
}

export function fahrenheitToCelsius(f: number): number {
  return Math.round(((f - 32) * 5 / 9) * 10) / 10;
}

// ============================
// UNIT LABELS
// ============================

export const WEIGHT_UNIT_OPTIONS = [
  { value: 'kg', label: 'kg (Kilograms)' },
  { value: 'lbs', label: 'lbs (Pounds)' },
] as const;

export const HEIGHT_UNIT_OPTIONS = [
  { value: 'cm', label: 'cm (Centimeters)' },
  { value: 'ft_in', label: 'ft/in (Feet & Inches)' },
] as const;
