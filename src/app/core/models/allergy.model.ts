export interface Allergy {
  id?: string;
  user_id: string;
  allergy_type?: 'drug' | 'food' | 'environmental' | 'other';
  allergen: string;
  severity?: 'mild' | 'moderate' | 'severe';
  reaction_description?: string;
  created_at?: string;
}
