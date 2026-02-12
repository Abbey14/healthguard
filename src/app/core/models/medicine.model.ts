// ============================
// Medicine Reference Database Model
// ============================

export interface SaltComposition {
  salt: string;
  strength: string;
}

export interface DrugInteraction {
  drug: string;
  severity: 'mild' | 'moderate' | 'severe' | 'contraindicated';
  description: string;
}

export interface Medicine {
  id?: string;

  // Identity
  brand_name: string;
  manufacturer?: string | null;
  generic_composition: SaltComposition[];

  // Classification
  drug_class?: string | null;
  drug_category?: string | null;
  medication_type?: string | null; // medication, supplement, vitamin, herbal, otc

  // Formulation
  dosage_forms?: string[];
  available_strengths?: string[];
  route?: string | null;

  // Clinical
  common_usage?: string | null;
  mechanism?: string | null;
  common_side_effects?: string[];
  serious_side_effects?: string[];
  contraindications?: string[];
  food_interactions?: string | null;
  drug_interactions?: DrugInteraction[];

  // Lab Effects (CRITICAL for diagnostic engine)
  // e.g., { "Vitamin B12": "decrease", "HbA1c": "decrease", "Liver Enzymes": "increase" }
  lab_effects?: Record<string, string>;

  // Regulatory
  is_otc?: boolean;
  is_supplement?: boolean;
  prescription_required?: boolean;

  // Dosage guidance
  typical_dosage_adult?: string | null;
  max_daily_dose?: string | null;
  pregnancy_category?: string | null;
  storage_instructions?: string | null;

  // Search
  aliases?: string[];

  // Self-growing knowledge base
  scan_count?: number;
  source?: string; // 'seed' | 'ai_identified' | 'user_contributed'
  key_claims?: string[];

  // Crowd-sourced tracking
  contributed_by_user?: boolean;
  verified?: boolean;

  // Timestamps
  created_at?: string;
  updated_at?: string;
}

// ============================
// Salt Interaction Types
// ============================

export interface SaltInfo {
  salt: string;
  strength: string;
  source_medication: string;
}

export interface SaltInteractionResult {
  type: 'duplicate_salt' | 'salt_interaction';
  salt?: string;
  medications: string[];
  severity: 'mild' | 'moderate' | 'severe' | 'contraindicated';
  description: string;
  recommendation: string;
}

export interface DuplicateSaltWarning {
  salt: string;
  strength: string;
  found_in: string[];
}

// ============================
// Camera Identification Types
// ============================

export interface MedicineIdentificationResult {
  identified: boolean;
  extracted_data: {
    brand_name: string;
    product_type?: string; // medicine | supplement | vitamin | herbal | otc
    generic_name?: string; // full ingredient description
    manufacturer?: string;
    generic_composition?: SaltComposition[];
    dosage_form?: string;
    strength?: string;
    category?: string; // pain_relief | liver_support | vitamin | etc.
    is_otc?: boolean;
    batch_number?: string;
    expiry_date?: string;
    special_instructions?: string;
    pack_size?: string;
    mrp?: string;
    key_claims?: string[];
    notes?: string;
    common_usage?: string;
    food_interactions?: string;
  };
  matched_medicine?: Medicine | null;
  confidence: number;
  source?: string; // 'local_db_match' | 'ai_identified' | 'ai_auto_saved' | 'ai_failed' | 'ai_parse_error'
  error?: string; // AI error details if identification failed
}

// ============================
// Helpers
// ============================

export function formatComposition(composition: SaltComposition[]): string {
  if (!composition || composition.length === 0) return '';
  return composition.map(c => `${c.salt} ${c.strength}`).join(' + ');
}

export function formatLabEffects(labEffects: Record<string, string> | undefined): string[] {
  if (!labEffects || Object.keys(labEffects).length === 0) return [];
  return Object.entries(labEffects).map(([test, effect]) => {
    const arrow = effect.toLowerCase().includes('decrease') ? '↓'
      : effect.toLowerCase().includes('increase') ? '↑'
      : '~';
    return `${test} ${arrow}`;
  });
}
