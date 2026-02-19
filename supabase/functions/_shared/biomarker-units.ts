// ============================================================
// BIOMARKER UNIT NORMALIZATION
// Shared utility for converting biomarker values to standard units
// Used by: backfill-biomarkers, process-medical-record
// ============================================================

/**
 * Each entry maps a biomarker code to its standard unit and conversion factors
 * from commonly encountered alternative units.
 *
 * Structure:
 *   BIOMARKER_CODE → {
 *     standardUnit: the canonical unit we store in biomarker_history
 *     conversions: { alternativeUnit → multiplyFactor }
 *   }
 *
 * To convert: standardValue = originalValue * factor
 */

export interface UnitConversionEntry {
  standardUnit: string;
  conversions: Record<string, number>;
}

export const BIOMARKER_UNIT_MAP: Record<string, UnitConversionEntry> = {
  // ============================
  // LIPID PROFILE
  // ============================
  TG: {
    standardUnit: "mg/dL",
    conversions: {
      "mmol/l": 88.57,
      "mmol/L": 88.57,
    },
  },
  TC: {
    standardUnit: "mg/dL",
    conversions: {
      "mmol/l": 38.67,
      "mmol/L": 38.67,
    },
  },
  HDL: {
    standardUnit: "mg/dL",
    conversions: {
      "mmol/l": 38.67,
      "mmol/L": 38.67,
    },
  },
  LDL: {
    standardUnit: "mg/dL",
    conversions: {
      "mmol/l": 38.67,
      "mmol/L": 38.67,
    },
  },
  VLDL: {
    standardUnit: "mg/dL",
    conversions: {
      "mmol/l": 38.67,
      "mmol/L": 38.67,
    },
  },
  NON_HDL: {
    standardUnit: "mg/dL",
    conversions: {
      "mmol/l": 38.67,
      "mmol/L": 38.67,
    },
  },

  // ============================
  // DIABETES / GLUCOSE
  // ============================
  FG: {
    standardUnit: "mg/dL",
    conversions: {
      "mmol/l": 18.018,
      "mmol/L": 18.018,
    },
  },
  PPG: {
    standardUnit: "mg/dL",
    conversions: {
      "mmol/l": 18.018,
      "mmol/L": 18.018,
    },
  },
  RG: {
    standardUnit: "mg/dL",
    conversions: {
      "mmol/l": 18.018,
      "mmol/L": 18.018,
    },
  },
  ABG: {
    standardUnit: "mg/dL",
    conversions: {
      "mmol/l": 18.018,
      "mmol/L": 18.018,
    },
  },
  HBA1C: {
    standardUnit: "%",
    conversions: {
      // IFCC mmol/mol → NGSP %: NGSP = (IFCC * 0.0915) + 2.15
      "mmol/mol": 0.0915, // special handling required — see normalizeHbA1c
    },
  },
  FI: {
    standardUnit: "μIU/mL",
    conversions: {
      "pmol/l": 0.1445,
      "pmol/L": 0.1445,
      "miu/l": 1, // same as μIU/mL
      "mIU/L": 1,
    },
  },

  // ============================
  // THYROID
  // ============================
  TSH: {
    standardUnit: "μIU/mL",
    conversions: {
      "miu/l": 1,
      "mIU/L": 1,
    },
  },
  T3: {
    standardUnit: "ng/dL",
    conversions: {
      "nmol/l": 65.1,
      "nmol/L": 65.1,
    },
  },
  FT3: {
    standardUnit: "pg/mL",
    conversions: {
      "pmol/l": 0.651,
      "pmol/L": 0.651,
    },
  },
  T4: {
    standardUnit: "μg/dL",
    conversions: {
      "nmol/l": 0.0777,
      "nmol/L": 0.0777,
    },
  },
  FT4: {
    standardUnit: "ng/dL",
    conversions: {
      "pmol/l": 0.0777,
      "pmol/L": 0.0777,
    },
  },

  // ============================
  // LIVER FUNCTION
  // ============================
  AST: {
    standardUnit: "U/L",
    conversions: {
      "iu/l": 1,
      "IU/L": 1,
    },
  },
  ALT: {
    standardUnit: "U/L",
    conversions: {
      "iu/l": 1,
      "IU/L": 1,
    },
  },
  ALP: {
    standardUnit: "U/L",
    conversions: {
      "iu/l": 1,
      "IU/L": 1,
    },
  },
  GGT: {
    standardUnit: "U/L",
    conversions: {
      "iu/l": 1,
      "IU/L": 1,
    },
  },
  TBIL: {
    standardUnit: "mg/dL",
    conversions: {
      "μmol/l": 0.0585,
      "μmol/L": 0.0585,
      "umol/l": 0.0585,
      "umol/L": 0.0585,
    },
  },
  DBIL: {
    standardUnit: "mg/dL",
    conversions: {
      "μmol/l": 0.0585,
      "μmol/L": 0.0585,
      "umol/l": 0.0585,
      "umol/L": 0.0585,
    },
  },
  IBIL: {
    standardUnit: "mg/dL",
    conversions: {
      "μmol/l": 0.0585,
      "μmol/L": 0.0585,
      "umol/l": 0.0585,
      "umol/L": 0.0585,
    },
  },
  TP: {
    standardUnit: "g/dL",
    conversions: {
      "g/l": 0.1,
      "g/L": 0.1,
    },
  },
  ALB: {
    standardUnit: "g/dL",
    conversions: {
      "g/l": 0.1,
      "g/L": 0.1,
    },
  },
  GLOB: {
    standardUnit: "g/dL",
    conversions: {
      "g/l": 0.1,
      "g/L": 0.1,
    },
  },

  // ============================
  // KIDNEY FUNCTION
  // ============================
  CREAT: {
    standardUnit: "mg/dL",
    conversions: {
      "μmol/l": 0.0113,
      "μmol/L": 0.0113,
      "umol/l": 0.0113,
      "umol/L": 0.0113,
    },
  },
  UREA: {
    standardUnit: "mg/dL",
    conversions: {
      "mmol/l": 6.006,
      "mmol/L": 6.006,
    },
  },
  BUN: {
    standardUnit: "mg/dL",
    conversions: {
      "mmol/l": 2.801,
      "mmol/L": 2.801,
    },
  },
  UA: {
    standardUnit: "mg/dL",
    conversions: {
      "μmol/l": 0.0168,
      "μmol/L": 0.0168,
      "umol/l": 0.0168,
      "umol/L": 0.0168,
    },
  },
  EGFR: {
    standardUnit: "mL/min/1.73m²",
    conversions: {}, // typically already in standard unit
  },

  // ============================
  // VITAMINS & MINERALS
  // ============================
  VIT_D: {
    standardUnit: "ng/mL",
    conversions: {
      "nmol/l": 0.4006, // 1/2.496
      "nmol/L": 0.4006,
    },
  },
  VIT_B12: {
    standardUnit: "pg/mL",
    conversions: {
      "pmol/l": 1.355,
      "pmol/L": 1.355,
    },
  },
  FOLATE: {
    standardUnit: "ng/mL",
    conversions: {
      "nmol/l": 0.4414,
      "nmol/L": 0.4414,
    },
  },
  IRON: {
    standardUnit: "μg/dL",
    conversions: {
      "μmol/l": 5.585,
      "μmol/L": 5.585,
      "umol/l": 5.585,
      "umol/L": 5.585,
    },
  },
  FERRITIN: {
    standardUnit: "ng/mL",
    conversions: {
      "μg/l": 1, // same
      "μg/L": 1,
      "pmol/l": 0.4464,
      "pmol/L": 0.4464,
    },
  },
  TIBC: {
    standardUnit: "μg/dL",
    conversions: {
      "μmol/l": 5.585,
      "μmol/L": 5.585,
      "umol/l": 5.585,
      "umol/L": 5.585,
    },
  },
  TSAT: {
    standardUnit: "%",
    conversions: {}, // already a percentage
  },
  CA: {
    standardUnit: "mg/dL",
    conversions: {
      "mmol/l": 4.008,
      "mmol/L": 4.008,
    },
  },
  MG: {
    standardUnit: "mg/dL",
    conversions: {
      "mmol/l": 2.431,
      "mmol/L": 2.431,
    },
  },
  PHOS: {
    standardUnit: "mg/dL",
    conversions: {
      "mmol/l": 3.097,
      "mmol/L": 3.097,
    },
  },
  NA: {
    standardUnit: "mEq/L",
    conversions: {
      "mmol/l": 1, // same
      "mmol/L": 1,
    },
  },
  K: {
    standardUnit: "mEq/L",
    conversions: {
      "mmol/l": 1, // same
      "mmol/L": 1,
    },
  },
  CL: {
    standardUnit: "mEq/L",
    conversions: {
      "mmol/l": 1, // same
      "mmol/L": 1,
    },
  },

  // ============================
  // BLOOD COUNT (CBC)
  // ============================
  HB: {
    standardUnit: "g/dL",
    conversions: {
      "g/l": 0.1,
      "g/L": 0.1,
      "mmol/l": 1.611, // hemoglobin mmol/L to g/dL
      "mmol/L": 1.611,
    },
  },
  RBC: {
    standardUnit: "million/μL",
    conversions: {
      "10^12/l": 1, // same as million/μL
      "x10^12/l": 1,
    },
  },
  WBC: {
    standardUnit: "cells/μL",
    conversions: {
      "10^9/l": 1000, // convert to cells/μL
      "x10^9/l": 1000,
      "10^3/μl": 1000,
      "thou/μl": 1000,
      "thou/ul": 1000,
    },
  },
  PLT: {
    standardUnit: "cells/μL",
    conversions: {
      "10^9/l": 1000,
      "x10^9/l": 1000,
      "10^3/μl": 1000,
      "thou/μl": 1000,
      "thou/ul": 1000,
      "lakh/μl": 100000,
      "lac/μl": 100000,
    },
  },
  HCT: {
    standardUnit: "%",
    conversions: {
      "l/l": 100, // fraction to %
      "L/L": 100,
    },
  },
  MCV: {
    standardUnit: "fL",
    conversions: {}, // already fL
  },
  MCH: {
    standardUnit: "pg",
    conversions: {}, // already pg
  },
  MCHC: {
    standardUnit: "g/dL",
    conversions: {
      "g/l": 0.1,
      "g/L": 0.1,
    },
  },
  RDW: {
    standardUnit: "%",
    conversions: {}, // already %
  },
  ESR: {
    standardUnit: "mm/hr",
    conversions: {
      "mm/1st hr": 1,
      "mm/1st hour": 1,
    },
  },
  NEUT: {
    standardUnit: "%",
    conversions: {},
  },
  LYMPH: {
    standardUnit: "%",
    conversions: {},
  },
  MONO: {
    standardUnit: "%",
    conversions: {},
  },
  EOS: {
    standardUnit: "%",
    conversions: {},
  },
  BASO: {
    standardUnit: "%",
    conversions: {},
  },
  MPV: {
    standardUnit: "fL",
    conversions: {},
  },

  // ============================
  // INFLAMMATION
  // ============================
  CRP: {
    standardUnit: "mg/L",
    conversions: {
      "mg/dl": 10, // mg/dL → mg/L
      "mg/dL": 10,
    },
  },
  HSCRP: {
    standardUnit: "mg/L",
    conversions: {
      "mg/dl": 10,
      "mg/dL": 10,
    },
  },

  // ============================
  // HORMONES
  // ============================
  TESTO: {
    standardUnit: "ng/dL",
    conversions: {
      "nmol/l": 28.842,
      "nmol/L": 28.842,
    },
  },
  FTESTO: {
    standardUnit: "pg/mL",
    conversions: {
      "pmol/l": 0.2884,
      "pmol/L": 0.2884,
    },
  },
  DHEAS: {
    standardUnit: "μg/dL",
    conversions: {
      "μmol/l": 36.84,
      "μmol/L": 36.84,
      "umol/l": 36.84,
      "umol/L": 36.84,
    },
  },
  CORTISOL: {
    standardUnit: "μg/dL",
    conversions: {
      "nmol/l": 0.0362,
      "nmol/L": 0.0362,
    },
  },
  PRL: {
    standardUnit: "ng/mL",
    conversions: {
      "miu/l": 0.0472, // mIU/L to ng/mL (prolactin specific)
      "mIU/L": 0.0472,
    },
  },
  LH: {
    standardUnit: "mIU/mL",
    conversions: {
      "iu/l": 1,
      "IU/L": 1,
    },
  },
  FSH: {
    standardUnit: "mIU/mL",
    conversions: {
      "iu/l": 1,
      "IU/L": 1,
    },
  },
  E2: {
    standardUnit: "pg/mL",
    conversions: {
      "pmol/l": 0.2724,
      "pmol/L": 0.2724,
    },
  },
  PROG: {
    standardUnit: "ng/mL",
    conversions: {
      "nmol/l": 0.3145,
      "nmol/L": 0.3145,
    },
  },
  PSA: {
    standardUnit: "ng/mL",
    conversions: {
      "μg/l": 1, // same
      "μg/L": 1,
    },
  },

  // ============================
  // RATIOS (dimensionless — no conversion needed)
  // ============================
  TC_HDL: {
    standardUnit: "ratio",
    conversions: {},
  },
  LDL_HDL: {
    standardUnit: "ratio",
    conversions: {},
  },
  AG: {
    standardUnit: "ratio",
    conversions: {},
  },
  HOMA_IR: {
    standardUnit: "index",
    conversions: {},
  },
};

// ============================================================
// NORMALIZATION FUNCTION
// ============================================================

export interface NormalizationResult {
  normalizedValue: number;
  standardUnit: string;
  wasConverted: boolean;
  originalValue: number;
  originalUnit: string;
}

/**
 * Normalize a biomarker value to its standard unit.
 *
 * @param biomarkerCode - The canonical code (e.g., "VIT_D", "FG", "HB")
 * @param value - The numeric value from the report
 * @param unit - The unit from the report (e.g., "nmol/L", "mg/dL")
 * @returns NormalizationResult with converted value and metadata
 */
export function normalizeBiomarkerValue(
  biomarkerCode: string,
  value: number,
  unit: string | null,
): NormalizationResult {
  const entry = BIOMARKER_UNIT_MAP[biomarkerCode];

  if (!entry || !unit) {
    return {
      normalizedValue: value,
      standardUnit: unit || "unknown",
      wasConverted: false,
      originalValue: value,
      originalUnit: unit || "unknown",
    };
  }

  // Normalize unit string for matching
  const unitLower = unit.trim().toLowerCase();
  const standardUnitLower = entry.standardUnit.toLowerCase();

  // Check if already in standard unit
  if (unitLower === standardUnitLower) {
    return {
      normalizedValue: value,
      standardUnit: entry.standardUnit,
      wasConverted: false,
      originalValue: value,
      originalUnit: unit,
    };
  }

  // Look for a conversion factor — try exact match first, then case-insensitive
  let factor: number | undefined;

  // Exact match
  if (entry.conversions[unit]) {
    factor = entry.conversions[unit];
  }

  // Case-insensitive match
  if (factor === undefined) {
    for (const [altUnit, f] of Object.entries(entry.conversions)) {
      if (altUnit.toLowerCase() === unitLower) {
        factor = f;
        break;
      }
    }
  }

  // Fuzzy match — strip spaces, normalize μ/u
  if (factor === undefined) {
    const normalizedSearch = unitLower
      .replace(/\s+/g, "")
      .replace(/μ/g, "u")
      .replace(/µ/g, "u");

    for (const [altUnit, f] of Object.entries(entry.conversions)) {
      const normalizedAlt = altUnit.toLowerCase()
        .replace(/\s+/g, "")
        .replace(/μ/g, "u")
        .replace(/µ/g, "u");
      if (normalizedSearch === normalizedAlt) {
        factor = f;
        break;
      }
    }
  }

  if (factor === undefined) {
    // No conversion found — return as-is
    return {
      normalizedValue: value,
      standardUnit: unit,
      wasConverted: false,
      originalValue: value,
      originalUnit: unit,
    };
  }

  // Special case: HbA1c IFCC → NGSP requires addition
  if (biomarkerCode === "HBA1C" && unitLower.includes("mmol")) {
    const convertedValue = Math.round((value * 0.0915 + 2.15) * 100) / 100;
    return {
      normalizedValue: convertedValue,
      standardUnit: entry.standardUnit,
      wasConverted: true,
      originalValue: value,
      originalUnit: unit,
    };
  }

  const convertedValue = Math.round(value * factor * 1000) / 1000;

  return {
    normalizedValue: convertedValue,
    standardUnit: entry.standardUnit,
    wasConverted: true,
    originalValue: value,
    originalUnit: unit,
  };
}

/**
 * Convert reference range values using the same conversion factor
 * that normalizeBiomarkerValue() would use for the given biomarker + unit.
 *
 * CRITICAL: When a value is converted (e.g., Vitamin D nmol/L → ng/mL),
 * the reference ranges from the lab report are in the ORIGINAL unit and
 * must be converted with the same factor to stay consistent.
 *
 * @param biomarkerCode - The canonical code (e.g., "VIT_D", "FG", "HB")
 * @param refMin - The low end of the reference range (in original unit)
 * @param refMax - The high end of the reference range (in original unit)
 * @param originalUnit - The unit from the lab report (e.g., "nmol/L")
 * @returns Converted ref_min and ref_max in the standard unit
 */
export function convertRefRange(
  biomarkerCode: string,
  refMin: number | null,
  refMax: number | null,
  originalUnit: string | null,
): { ref_min: number | null; ref_max: number | null } {
  if (!originalUnit || (refMin == null && refMax == null)) {
    return { ref_min: refMin, ref_max: refMax };
  }

  const entry = BIOMARKER_UNIT_MAP[biomarkerCode];
  if (!entry) {
    return { ref_min: refMin, ref_max: refMax };
  }

  // Check if already in standard unit — no conversion needed
  const unitLower = originalUnit.trim().toLowerCase();
  const standardUnitLower = entry.standardUnit.toLowerCase();
  if (unitLower === standardUnitLower) {
    return { ref_min: refMin, ref_max: refMax };
  }

  // Find the conversion factor using the same logic as normalizeBiomarkerValue
  let factor: number | undefined;

  // Exact match
  if (entry.conversions[originalUnit]) {
    factor = entry.conversions[originalUnit];
  }

  // Case-insensitive match
  if (factor === undefined) {
    for (const [altUnit, f] of Object.entries(entry.conversions)) {
      if (altUnit.toLowerCase() === unitLower) {
        factor = f;
        break;
      }
    }
  }

  // Fuzzy match — strip spaces, normalize μ/u
  if (factor === undefined) {
    const normalizedSearch = unitLower
      .replace(/\s+/g, "")
      .replace(/μ/g, "u")
      .replace(/µ/g, "u");

    for (const [altUnit, f] of Object.entries(entry.conversions)) {
      const normalizedAlt = altUnit.toLowerCase()
        .replace(/\s+/g, "")
        .replace(/μ/g, "u")
        .replace(/µ/g, "u");
      if (normalizedSearch === normalizedAlt) {
        factor = f;
        break;
      }
    }
  }

  if (factor === undefined) {
    // No conversion found — return as-is
    return { ref_min: refMin, ref_max: refMax };
  }

  // Special case: HbA1c IFCC → NGSP requires addition, not just multiplication
  if (biomarkerCode === "HBA1C" && unitLower.includes("mmol")) {
    return {
      ref_min: refMin != null ? Math.round((refMin * 0.0915 + 2.15) * 100) / 100 : null,
      ref_max: refMax != null ? Math.round((refMax * 0.0915 + 2.15) * 100) / 100 : null,
    };
  }

  // Apply the same multiplication factor used for value conversion
  return {
    ref_min: refMin != null ? Math.round(refMin * factor * 1000) / 1000 : null,
    ref_max: refMax != null ? Math.round(refMax * factor * 1000) / 1000 : null,
  };
}

/**
 * Check if a unit appears to need conversion for a given biomarker.
 * Useful for quick checks before running full normalization.
 */
export function needsUnitConversion(
  biomarkerCode: string,
  unit: string | null,
): boolean {
  if (!unit) return false;
  const entry = BIOMARKER_UNIT_MAP[biomarkerCode];
  if (!entry) return false;

  const unitLower = unit.trim().toLowerCase();
  if (unitLower === entry.standardUnit.toLowerCase()) return false;

  // Check if we have a conversion for this unit
  for (const altUnit of Object.keys(entry.conversions)) {
    if (altUnit.toLowerCase() === unitLower) return true;
  }
  return false;
}

/**
 * Get the standard unit for a biomarker code.
 */
export function getStandardUnit(biomarkerCode: string): string | null {
  return BIOMARKER_UNIT_MAP[biomarkerCode]?.standardUnit ?? null;
}
