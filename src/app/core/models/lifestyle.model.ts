export interface Lifestyle {
  id?: string;
  user_id: string;
  diet_type?: 'vegetarian' | 'eggetarian' | 'non_vegetarian' | 'vegan';
  meals_per_day?: number;
  water_glasses_per_day?: number;
  smoking_status?: 'never' | 'former' | 'current';
  smoking_quantity?: string;
  alcohol_status?: 'never' | 'occasional' | 'regular';
  alcohol_frequency?: string;
  tobacco_chewing?: boolean;
  exercise_type?: string;
  exercise_frequency?: string;
  exercise_duration_minutes?: number;
  sleep_hours_avg?: number;
  sleep_quality?: number; // 1-5
  stress_level?: number; // 1-5
  occupation_type?: 'sedentary' | 'moderate' | 'active';
  screen_time_hours?: number;
  created_at?: string;
  updated_at?: string;
}
