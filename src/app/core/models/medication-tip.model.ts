export interface MedicationTip {
  id?: string;
  medication_generic_name: string;
  brand_names: string[];
  tip_text: string;
  timing_recommendation?: string;
  absorption_notes?: string;
  warnings?: string;
  food_interaction?: string;
}

// Fallback tips for medications not in the database
export const TIMING_BASED_TIPS: Record<string, string> = {
  'before meals': 'Take 30 minutes before eating for best absorption.',
  'after meals': 'Take with or right after food to reduce stomach upset.',
  'with food': 'Take with a meal for better tolerance.',
  'empty stomach': 'Take on an empty stomach — at least 1 hour before or 2 hours after food.',
  'morning': 'Take in the morning at a consistent time daily.',
  'bedtime': 'Take at bedtime. Consistency helps maintain steady levels.',
  'anytime': 'Can be taken anytime — just be consistent with your chosen time.',
};

export const MEDICATION_ICONS: Record<string, string> = {
  oral: '\uD83D\uDC8A',        // pill
  topical: '\uD83E\uDDF4',     // lotion bottle
  injection: '\uD83D\uDC89',   // syringe
  inhaler: '\uD83C\uDF2C\uFE0F',  // wind
  drops: '\uD83D\uDCA7',       // drop
  supplement: '\uD83E\uDEE7',  // bubbles
  vitamin: '\uD83D\uDC8A',     // pill (default)
};

export function getMedicationIcon(route?: string, type?: string): string {
  if (type === 'supplement' || type === 'vitamin' || type === 'herbal') return '\uD83E\uDEE7';
  if (route && MEDICATION_ICONS[route]) return MEDICATION_ICONS[route];
  return '\uD83D\uDC8A';
}
