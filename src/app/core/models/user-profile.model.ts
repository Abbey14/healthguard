export interface UserProfile {
  id?: string;
  user_id: string;
  full_name?: string;
  date_of_birth?: string;
  sex?: 'male' | 'female' | 'other';
  blood_type?: 'A+' | 'A-' | 'B+' | 'B-' | 'AB+' | 'AB-' | 'O+' | 'O-' | 'unknown';
  height_cm?: number;
  weight_kg?: number;
  waist_circumference_cm?: number;
  bmi?: number; // GENERATED column — read-only
  profile_completed?: boolean;
  wizard_current_step?: number;
  created_at?: string;
  updated_at?: string;
}
