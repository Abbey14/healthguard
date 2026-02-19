// ============================
// Diary Category Models — Phase 5A
// ============================

export type MealSlot = 'breakfast' | 'lunch' | 'dinner' | 'snack';
export type FoodSource = 'manual' | 'quick_log' | 'custom_meal' | 'photo' | 'routine_auto';
export type DrinkSource = 'manual' | 'quick_log' | 'custom_drink' | 'routine_auto';
export type SupplementTimeOfDay = 'morning' | 'afternoon' | 'evening' | 'night';
export type ExerciseSource = 'manual' | 'quick_log' | 'samsung_health' | 'routine_auto';
export type Intensity = 'light' | 'moderate' | 'intense';
export type Severity = 'mild' | 'moderate' | 'severe';
export type CustomMealType = 'meal' | 'drink' | 'snack';

// ---- Food ----

export interface FoodEntry {
  id: string;
  profile_id: string;
  entry_date: string;
  meal_slot: MealSlot;
  food_name: string;
  quantity: string | null;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  fiber_g: number | null;
  // Extended nutrition
  sugar_g: number | null;
  sodium_mg: number | null;
  iron_mg: number | null;
  calcium_mg: number | null;
  vitamin_a_mcg: number | null;
  vitamin_c_mg: number | null;
  vitamin_d_mcg: number | null;
  vitamin_b12_mcg: number | null;
  potassium_mg: number | null;
  cholesterol_mg: number | null;
  saturated_fat_g: number | null;
  trans_fat_g: number | null;
  photo_url: string | null;
  source: FoodSource;
  custom_meal_id: string | null;
  confidence: number | null;
  logged_at: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface FoodEntryInput {
  profile_id: string;
  entry_date: string;
  meal_slot: MealSlot;
  food_name: string;
  quantity?: string;
  calories?: number;
  protein_g?: number;
  carbs_g?: number;
  fat_g?: number;
  fiber_g?: number;
  source?: FoodSource;
  custom_meal_id?: string;
  confidence?: number;
  notes?: string;
}

// ---- Drinks ----

export interface DrinkEntry {
  id: string;
  profile_id: string;
  entry_date: string;
  drink_type: string;
  drink_name: string | null;
  quantity_ml: number | null;
  quantity_unit: string;
  quantity_count: number;
  calories: number | null;
  sugar_g: number | null;
  source: DrinkSource;
  custom_meal_id: string | null;
  logged_at: string;
  created_at: string;
}

export interface DrinkEntryInput {
  profile_id: string;
  entry_date: string;
  drink_type: string;
  drink_name?: string;
  quantity_ml?: number;
  quantity_unit?: string;
  quantity_count?: number;
  calories?: number;
  sugar_g?: number;
  source?: DrinkSource;
  custom_meal_id?: string;
}

// ---- Supplements ----

export interface SupplementEntry {
  id: string;
  profile_id: string;
  entry_date: string;
  supplement_name: string;
  brand: string | null;
  dosage: string | null;
  time_of_day: SupplementTimeOfDay;
  taken: boolean;
  source: string;
  logged_at: string;
  created_at: string;
}

export interface SupplementEntryInput {
  profile_id: string;
  entry_date: string;
  supplement_name: string;
  brand?: string;
  dosage?: string;
  time_of_day?: SupplementTimeOfDay;
  taken?: boolean;
  source?: string;
}

// ---- Exercise ----

export interface ExerciseEntry {
  id: string;
  profile_id: string;
  entry_date: string;
  exercise_type: string;
  exercise_name: string | null;
  duration_minutes: number | null;
  intensity: Intensity;
  calories_burned: number | null;
  distance_km: number | null;
  steps: number | null;
  source: ExerciseSource;
  samsung_exercise_id: string | null;
  logged_at: string;
  notes: string | null;
  created_at: string;
}

export interface ExerciseEntryInput {
  profile_id: string;
  entry_date: string;
  exercise_type: string;
  exercise_name?: string;
  duration_minutes?: number;
  intensity?: Intensity;
  calories_burned?: number;
  distance_km?: number;
  steps?: number;
  source?: ExerciseSource;
  samsung_exercise_id?: string;
  notes?: string;
}

// ---- Health Log ----

export interface HealthLogEntry {
  id: string;
  profile_id: string;
  entry_date: string;
  symptom: string;
  severity: Severity;
  body_area: string | null;
  started_at: string | null;
  duration: string | null;
  possible_trigger: string | null;
  notes: string | null;
  source: string;
  logged_at: string;
  created_at: string;
}

export interface HealthLogInput {
  profile_id: string;
  entry_date: string;
  symptom: string;
  severity?: Severity;
  body_area?: string;
  started_at?: string;
  duration?: string;
  possible_trigger?: string;
  notes?: string;
  source?: string;
}

// ---- Meal Ingredient (extended nutrition) ----

export interface MealIngredient {
  name: string;
  quantity: string;          // "1 scoop", "200ml", "2 pieces"
  grams: number;             // weight in grams
  is_main: boolean;          // true = main dish, false = side/accompaniment
  included_in_meal: boolean; // user's choice: true = part of saved meal, false = log separately

  // Core nutrition (always estimated)
  calories: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;

  // Extended nutrition (estimated when possible, null if unknown)
  sugar_g: number | null;
  sodium_mg: number | null;
  iron_mg: number | null;
  calcium_mg: number | null;
  vitamin_a_mcg: number | null;
  vitamin_c_mg: number | null;
  vitamin_d_mcg: number | null;
  vitamin_b12_mcg: number | null;
  potassium_mg: number | null;
  cholesterol_mg: number | null;
  saturated_fat_g: number | null;
  trans_fat_g: number | null;
}

// ---- Custom Meals ----

export interface CustomMeal {
  id: string;
  profile_id: string;
  name: string;
  meal_type: CustomMealType;
  category: string;
  icon: string | null;
  ingredients: MealIngredient[];
  total_calories: number | null;
  total_protein_g: number | null;
  total_carbs_g: number | null;
  total_fat_g: number | null;
  total_fiber_g: number | null;
  // Extended nutrition totals
  total_sugar_g: number | null;
  total_sodium_mg: number | null;
  total_iron_mg: number | null;
  total_calcium_mg: number | null;
  total_vitamin_a_mcg: number | null;
  total_vitamin_c_mg: number | null;
  total_vitamin_d_mcg: number | null;
  total_vitamin_b12_mcg: number | null;
  total_potassium_mg: number | null;
  total_cholesterol_mg: number | null;
  total_saturated_fat_g: number | null;
  total_trans_fat_g: number | null;
  // Photo & matching
  photo_url: string | null;
  photo_tags: string[];      // Gemini's raw identification labels for photo matching
  confidence: number;
  times_used: number;
  last_used_at: string | null;
  ai_conversation: any;
  linked_supplements: string[]; // supplement names that are part of this meal (auto-mark taken when logged)
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// ---- Summary ----

export interface DiaryCategorySummary {
  foodCount: number;
  waterGlasses: number;
  drinkCount: number;
  supplementsTaken: number;
  supplementsTotal: number;
  exerciseMinutes: number;
  symptomsCount: number;
}

// ---- AI Parsed Result ----

export interface ParsedDiaryResult {
  target_date: string | null;
  food: ParsedFoodItem[];
  drinks: ParsedDrinkItem[];
  supplements: ParsedSupplementItem[];
  exercise: ParsedExerciseItem[];
  health: ParsedHealthItem[];
  water_glasses: number | null;
  medication_mentions: string[];
  raw_text: string;
}

export interface ParsedFoodItem {
  meal_slot: MealSlot;
  food_name: string;
  quantity: string | null;
  calories: number | null;
  protein_g: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  fiber_g: number | null;
  confidence: number;
}

export interface ParsedDrinkItem {
  drink_type: string;
  drink_name: string;
  quantity_ml: number | null;
  quantity_count: number;
  quantity_unit: string;
  calories: number | null;
  sugar_g: number | null;
}

export interface ParsedSupplementItem {
  supplement_name: string;
  brand: string | null;
  dosage: string | null;
  time_of_day: SupplementTimeOfDay;
  taken: boolean;
}

export interface ParsedExerciseItem {
  exercise_type: string;
  exercise_name: string | null;
  duration_minutes: number | null;
  intensity: Intensity;
  calories_burned: number | null;
  distance_km: number | null;
}

export interface ParsedHealthItem {
  symptom: string;
  severity: Severity;
  body_area: string | null;
  started_at: string | null;
  duration: string | null;
  possible_trigger: string | null;
}
