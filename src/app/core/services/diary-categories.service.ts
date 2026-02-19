import { Injectable, inject } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';
import { MedicationsService } from './medications.service';
import {
  FoodEntry, FoodEntryInput,
  DrinkEntry, DrinkEntryInput,
  SupplementEntry, SupplementEntryInput,
  ExerciseEntry, ExerciseEntryInput,
  HealthLogEntry, HealthLogInput,
  CustomMeal, DiaryCategorySummary,
  ParsedDiaryResult,
} from '../models/diary-categories.model';

@Injectable({ providedIn: 'root' })
export class DiaryCategoriesService {

  private medicationsService = inject(MedicationsService);

  constructor(
    private supabase: SupabaseService,
    private healthProfileService: HealthProfileService,
  ) {}

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  // ============================
  // Food Entries
  // ============================

  async getFoodEntries(date: string): Promise<FoodEntry[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];
    const { data } = await this.supabase
      .from('diary_food_entries')
      .select('*')
      .eq('profile_id', profileId)
      .eq('entry_date', date)
      .order('logged_at', { ascending: true });
    return data || [];
  }

  async addFoodEntry(entry: FoodEntryInput): Promise<FoodEntry> {
    const { data, error } = await this.supabase
      .from('diary_food_entries')
      .insert(entry)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async deleteFoodEntry(id: string): Promise<void> {
    await this.supabase.from('diary_food_entries').delete().eq('id', id);
  }

  async getFrequentFoods(mealSlot?: string, limit = 10): Promise<{ food_name: string; count: number }[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const startDate = thirtyDaysAgo.toISOString().split('T')[0];

    let query = this.supabase
      .from('diary_food_entries')
      .select('food_name')
      .eq('profile_id', profileId)
      .gte('entry_date', startDate);

    if (mealSlot) {
      query = query.eq('meal_slot', mealSlot);
    }

    const { data } = await query;
    if (!data?.length) return [];

    const freq: Record<string, number> = {};
    for (const row of data) {
      freq[row.food_name] = (freq[row.food_name] || 0) + 1;
    }
    return Object.entries(freq)
      .map(([food_name, count]) => ({ food_name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, limit);
  }

  // ============================
  // Drink Entries
  // ============================

  async getDrinkEntries(date: string): Promise<DrinkEntry[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];
    const { data } = await this.supabase
      .from('diary_drink_entries')
      .select('*')
      .eq('profile_id', profileId)
      .eq('entry_date', date)
      .order('logged_at', { ascending: true });
    return data || [];
  }

  async addDrinkEntry(entry: DrinkEntryInput): Promise<DrinkEntry> {
    const { data, error } = await this.supabase
      .from('diary_drink_entries')
      .insert(entry)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async deleteDrinkEntry(id: string): Promise<void> {
    await this.supabase.from('diary_drink_entries').delete().eq('id', id);
  }

  async getWaterCount(date: string): Promise<number> {
    const profileId = this.getProfileId();
    if (!profileId) return 0;
    const { data } = await this.supabase
      .from('diary_drink_entries')
      .select('quantity_count')
      .eq('profile_id', profileId)
      .eq('entry_date', date)
      .eq('drink_type', 'water');
    return (data || []).reduce((sum, d) => sum + (d.quantity_count || 0), 0);
  }

  async addWater(date: string, glasses = 1): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;
    await this.supabase.from('diary_drink_entries').insert({
      profile_id: profileId,
      entry_date: date,
      drink_type: 'water',
      drink_name: 'Water',
      quantity_count: glasses,
      quantity_unit: 'glass',
      quantity_ml: glasses * 250,
      source: 'manual',
    });
  }

  async removeWater(date: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;
    // Delete the most recent water entry for this date
    const { data } = await this.supabase
      .from('diary_drink_entries')
      .select('id')
      .eq('profile_id', profileId)
      .eq('entry_date', date)
      .eq('drink_type', 'water')
      .order('logged_at', { ascending: false })
      .limit(1);
    if (data?.length) {
      await this.supabase.from('diary_drink_entries').delete().eq('id', data[0].id);
    }
  }

  // ============================
  // Supplement Entries
  // ============================

  async getSupplementEntries(date: string): Promise<SupplementEntry[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];
    const { data } = await this.supabase
      .from('diary_supplement_entries')
      .select('*')
      .eq('profile_id', profileId)
      .eq('entry_date', date)
      .order('time_of_day', { ascending: true });
    return data || [];
  }

  async addSupplementEntry(entry: SupplementEntryInput): Promise<SupplementEntry> {
    const { data, error } = await this.supabase
      .from('diary_supplement_entries')
      .upsert(entry, { onConflict: 'profile_id,entry_date,supplement_name,time_of_day' })
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async toggleSupplement(id: string, taken: boolean): Promise<void> {
    await this.supabase
      .from('diary_supplement_entries')
      .update({ taken })
      .eq('id', id);
  }

  async deleteSupplementEntry(id: string): Promise<void> {
    await this.supabase.from('diary_supplement_entries').delete().eq('id', id);
  }

  async getRegularSupplements(): Promise<{ supplement_name: string; brand: string | null; dosage: string | null; time_of_day: string }[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
    const startDate = fourteenDaysAgo.toISOString().split('T')[0];

    const { data } = await this.supabase
      .from('diary_supplement_entries')
      .select('supplement_name, brand, dosage, time_of_day')
      .eq('profile_id', profileId)
      .gte('entry_date', startDate);

    if (!data?.length) return [];

    // Count frequency, return those logged 3+ times
    const freq: Record<string, { count: number; brand: string | null; dosage: string | null; time_of_day: string }> = {};
    for (const row of data) {
      const key = `${row.supplement_name}|${row.time_of_day}`;
      if (!freq[key]) {
        freq[key] = { count: 0, brand: row.brand, dosage: row.dosage, time_of_day: row.time_of_day };
      }
      freq[key].count++;
    }

    return Object.entries(freq)
      .filter(([_, v]) => v.count >= 3)
      .map(([key, v]) => ({
        supplement_name: key.split('|')[0],
        brand: v.brand,
        dosage: v.dosage,
        time_of_day: v.time_of_day,
      }));
  }

  // ============================
  // Exercise Entries
  // ============================

  async getExerciseEntries(date: string): Promise<ExerciseEntry[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];
    const { data } = await this.supabase
      .from('diary_exercise_entries')
      .select('*')
      .eq('profile_id', profileId)
      .eq('entry_date', date)
      .order('logged_at', { ascending: true });
    return data || [];
  }

  async addExerciseEntry(entry: ExerciseEntryInput): Promise<ExerciseEntry> {
    const { data, error } = await this.supabase
      .from('diary_exercise_entries')
      .insert(entry)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async deleteExerciseEntry(id: string): Promise<void> {
    await this.supabase.from('diary_exercise_entries').delete().eq('id', id);
  }

  // ============================
  // Health Log
  // ============================

  async getHealthLogEntries(date: string): Promise<HealthLogEntry[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];
    const { data } = await this.supabase
      .from('diary_health_log')
      .select('*')
      .eq('profile_id', profileId)
      .eq('entry_date', date)
      .order('logged_at', { ascending: true });
    return data || [];
  }

  async addHealthLogEntry(entry: HealthLogInput): Promise<HealthLogEntry> {
    const { data, error } = await this.supabase
      .from('diary_health_log')
      .insert(entry)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async deleteHealthLogEntry(id: string): Promise<void> {
    await this.supabase.from('diary_health_log').delete().eq('id', id);
  }

  async getRecentSymptomPatterns(symptom: string): Promise<number> {
    const profileId = this.getProfileId();
    if (!profileId) return 0;

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);
    const startDate = sevenDaysAgo.toISOString().split('T')[0];

    const { data } = await this.supabase
      .from('diary_health_log')
      .select('id')
      .eq('profile_id', profileId)
      .eq('symptom', symptom)
      .gte('entry_date', startDate);

    return data?.length || 0;
  }

  async getCommonSymptoms(limit = 10): Promise<string[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const startDate = thirtyDaysAgo.toISOString().split('T')[0];

    const { data } = await this.supabase
      .from('diary_health_log')
      .select('symptom')
      .eq('profile_id', profileId)
      .gte('entry_date', startDate);

    if (!data?.length) return [];

    const freq: Record<string, number> = {};
    for (const row of data) {
      freq[row.symptom] = (freq[row.symptom] || 0) + 1;
    }
    return Object.entries(freq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, limit)
      .map(([s]) => s);
  }

  // ============================
  // Custom Meals
  // ============================

  async getCustomMeals(activeOnly = true): Promise<CustomMeal[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    let query = this.supabase
      .from('diary_custom_meals')
      .select('*')
      .eq('profile_id', profileId);

    if (activeOnly) {
      query = query.eq('is_active', true);
    }

    const { data } = await query.order('times_used', { ascending: false });
    return data || [];
  }

  async logCustomMeal(customMeal: CustomMeal, date: string, mealSlot: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    if (customMeal.meal_type === 'drink') {
      await this.addDrinkEntry({
        profile_id: profileId,
        entry_date: date,
        drink_type: 'other',
        drink_name: customMeal.name,
        calories: customMeal.total_calories || undefined,
        source: 'custom_drink',
        custom_meal_id: customMeal.id,
      });
    } else {
      await this.addFoodEntry({
        profile_id: profileId,
        entry_date: date,
        meal_slot: mealSlot as any,
        food_name: customMeal.name,
        calories: customMeal.total_calories || undefined,
        protein_g: customMeal.total_protein_g || undefined,
        carbs_g: customMeal.total_carbs_g || undefined,
        fat_g: customMeal.total_fat_g || undefined,
        fiber_g: customMeal.total_fiber_g || undefined,
        source: 'custom_meal',
        custom_meal_id: customMeal.id,
        confidence: customMeal.confidence,
      });
    }

    // Increment usage
    await this.supabase
      .from('diary_custom_meals')
      .update({
        times_used: (customMeal.times_used || 0) + 1,
        last_used_at: new Date().toISOString(),
      })
      .eq('id', customMeal.id);
  }

  // ============================
  // Daily Summary (aggregate)
  // ============================

  async getDailySummary(date: string): Promise<DiaryCategorySummary> {
    const profileId = this.getProfileId();
    if (!profileId) return { foodCount: 0, waterGlasses: 0, drinkCount: 0, supplementsTaken: 0, supplementsTotal: 0, exerciseMinutes: 0, symptomsCount: 0 };

    const [food, drinks, supplements, exercise, health] = await Promise.all([
      this.getFoodEntries(date),
      this.getDrinkEntries(date),
      this.getSupplementEntries(date),
      this.getExerciseEntries(date),
      this.getHealthLogEntries(date),
    ]);

    const waterGlasses = drinks
      .filter(d => d.drink_type === 'water')
      .reduce((s, d) => s + (d.quantity_count || 0), 0);

    const nonWaterDrinks = drinks.filter(d => d.drink_type !== 'water');

    return {
      foodCount: food.length,
      waterGlasses,
      drinkCount: nonWaterDrinks.length + waterGlasses,
      supplementsTaken: supplements.filter(s => s.taken).length,
      supplementsTotal: supplements.length,
      exerciseMinutes: exercise.reduce((s, e) => s + (e.duration_minutes || 0), 0),
      symptomsCount: health.length,
    };
  }

  // ============================
  // Distribute parsed Quick Log data to category tables
  // ============================

  async distributeParsedData(parsed: ParsedDiaryResult, date: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const promises: Promise<any>[] = [];

    // Food
    for (const food of parsed.food || []) {
      promises.push(this.addFoodEntry({
        profile_id: profileId,
        entry_date: date,
        meal_slot: food.meal_slot,
        food_name: food.food_name,
        quantity: food.quantity || undefined,
        calories: food.calories || undefined,
        protein_g: food.protein_g || undefined,
        carbs_g: food.carbs_g || undefined,
        fat_g: food.fat_g || undefined,
        fiber_g: food.fiber_g || undefined,
        source: 'quick_log',
        confidence: food.confidence,
      }));
    }

    // Drinks
    for (const drink of parsed.drinks || []) {
      promises.push(this.addDrinkEntry({
        profile_id: profileId,
        entry_date: date,
        drink_type: drink.drink_type,
        drink_name: drink.drink_name,
        quantity_ml: drink.quantity_ml || undefined,
        quantity_count: drink.quantity_count || 1,
        quantity_unit: drink.quantity_unit || 'glass',
        calories: drink.calories || undefined,
        sugar_g: drink.sugar_g || undefined,
        source: 'quick_log',
      }));
    }

    // Water glasses
    if (parsed.water_glasses && parsed.water_glasses > 0) {
      promises.push(this.addDrinkEntry({
        profile_id: profileId,
        entry_date: date,
        drink_type: 'water',
        drink_name: 'Water',
        quantity_count: parsed.water_glasses,
        quantity_unit: 'glass',
        quantity_ml: parsed.water_glasses * 250,
        source: 'quick_log',
      }));
    }

    // Supplements
    for (const supp of parsed.supplements || []) {
      promises.push(this.addSupplementEntry({
        profile_id: profileId,
        entry_date: date,
        supplement_name: supp.supplement_name,
        brand: supp.brand || undefined,
        dosage: supp.dosage || undefined,
        time_of_day: supp.time_of_day || 'morning',
        taken: supp.taken !== false,
        source: 'quick_log',
      }));
    }

    // Exercise
    for (const ex of parsed.exercise || []) {
      promises.push(this.addExerciseEntry({
        profile_id: profileId,
        entry_date: date,
        exercise_type: ex.exercise_type,
        exercise_name: ex.exercise_name || undefined,
        duration_minutes: ex.duration_minutes || undefined,
        intensity: ex.intensity || 'moderate',
        calories_burned: ex.calories_burned || undefined,
        distance_km: ex.distance_km || undefined,
        source: 'quick_log',
      }));
    }

    // Health
    for (const h of parsed.health || []) {
      promises.push(this.addHealthLogEntry({
        profile_id: profileId,
        entry_date: date,
        symptom: h.symptom,
        severity: h.severity || 'mild',
        body_area: h.body_area || undefined,
        started_at: h.started_at || undefined,
        duration: h.duration || undefined,
        possible_trigger: h.possible_trigger || undefined,
        source: 'quick_log',
      }));
    }

    await Promise.allSettled(promises);
  }

  async createCustomMeal(meal: {
    name: string;
    mealType: 'meal' | 'drink' | 'snack';
    category: string;
    icon: string;
    ingredients: any[];
    totalCalories: number;
    totalProtein: number;
    totalCarbs: number;
    totalFat: number;
    totalFiber: number;
    // Extended nutrition totals
    totalSugar?: number;
    totalSodium?: number;
    totalIron?: number;
    totalCalcium?: number;
    totalVitaminA?: number;
    totalVitaminC?: number;
    totalVitaminD?: number;
    totalVitaminB12?: number;
    totalPotassium?: number;
    totalCholesterol?: number;
    totalSaturatedFat?: number;
    totalTransFat?: number;
    // Photo & matching
    photoUrl?: string;
    photoTags?: string[];
    confidence: number;
    aiConversation: any[];
    linkedSupplements?: string[];
  }): Promise<CustomMeal> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');
    const { data, error } = await this.supabase
      .from('diary_custom_meals')
      .insert({
        profile_id: profileId,
        name: meal.name,
        meal_type: meal.mealType,
        category: meal.category,
        icon: meal.icon,
        ingredients: meal.ingredients,
        total_calories: meal.totalCalories,
        total_protein_g: meal.totalProtein,
        total_carbs_g: meal.totalCarbs,
        total_fat_g: meal.totalFat,
        total_fiber_g: meal.totalFiber,
        total_sugar_g: meal.totalSugar ?? null,
        total_sodium_mg: meal.totalSodium ?? null,
        total_iron_mg: meal.totalIron ?? null,
        total_calcium_mg: meal.totalCalcium ?? null,
        total_vitamin_a_mcg: meal.totalVitaminA ?? null,
        total_vitamin_c_mg: meal.totalVitaminC ?? null,
        total_vitamin_d_mcg: meal.totalVitaminD ?? null,
        total_vitamin_b12_mcg: meal.totalVitaminB12 ?? null,
        total_potassium_mg: meal.totalPotassium ?? null,
        total_cholesterol_mg: meal.totalCholesterol ?? null,
        total_saturated_fat_g: meal.totalSaturatedFat ?? null,
        total_trans_fat_g: meal.totalTransFat ?? null,
        photo_url: meal.photoUrl ?? null,
        photo_tags: meal.photoTags ?? [],
        confidence: meal.confidence,
        ai_conversation: meal.aiConversation,
        linked_supplements: meal.linkedSupplements || [],
        is_active: true,
        times_used: 0,
      })
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async updateCustomMeal(id: string, updates: Partial<{
    name: string;
    category: string;
    icon: string;
    ingredients: any[];
    total_calories: number;
    total_protein_g: number;
    total_carbs_g: number;
    total_fat_g: number;
    total_fiber_g: number;
    total_sugar_g: number;
    total_sodium_mg: number;
    total_iron_mg: number;
    total_calcium_mg: number;
    total_vitamin_a_mcg: number;
    total_vitamin_c_mg: number;
    total_vitamin_d_mcg: number;
    total_vitamin_b12_mcg: number;
    total_potassium_mg: number;
    total_cholesterol_mg: number;
    total_saturated_fat_g: number;
    total_trans_fat_g: number;
    photo_url: string;
    photo_tags: string[];
    confidence: number;
    ai_conversation: any[];
    linked_supplements: string[];
  }>): Promise<CustomMeal> {
    const { data, error } = await this.supabase
      .from('diary_custom_meals')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  async deactivateCustomMeal(id: string): Promise<void> {
    await this.supabase
      .from('diary_custom_meals')
      .update({ is_active: false })
      .eq('id', id);
  }

  async deleteCustomMealPermanently(id: string): Promise<void> {
    await this.supabase.from('diary_custom_meals').delete().eq('id', id);
  }

  async continueCustomMealConversation(
    conversation: { role: string; content: string }[],
    mealType: string,
    action: 'continue' | 'finalize',
    imageDataUrl?: string,
  ): Promise<any> {
    const body: any = { conversation, meal_type: mealType, action };
    if (imageDataUrl) body.image_data_url = imageDataUrl;

    // Build supplement & medication context for the AI
    try {
      const [supplementsContext, medicationsContext] = await Promise.all([
        this.buildSupplementsContext(),
        this.medicationsService.buildMedicationsContext(),
      ]);
      if (supplementsContext) body.supplements_context = supplementsContext;
      if (medicationsContext) body.medications_context = medicationsContext;
    } catch (err) {
      console.warn('[DiaryCategoriesService] Failed to build supplement/medication context:', err);
    }

    const { data, error } = await this.supabase
      .functions()
      .invoke('build-custom-meal', { body });
    if (error) throw error;
    return data;
  }

  /**
   * Build a text context of the user's current supplements for the AI meal builder.
   * Includes supplement names, brands, dosages, and timing from recent entries + medications tracker.
   */
  private async buildSupplementsContext(): Promise<string> {
    const profileId = this.getProfileId();
    if (!profileId) return '';

    try {
      // Get regular supplements from diary entries
      const regularSupps = await this.getRegularSupplements();

      // Get supplement-type medications from medications tracker (these have composition data)
      const medSupps = await this.medicationsService.loadCurrentMedications();
      const supplementMeds = medSupps.filter(m =>
        m.medication_type === 'supplement' || m.medication_type === 'vitamin' ||
        m.medication_type === 'herbal' || m.category === 'protein'
      );

      if (regularSupps.length === 0 && supplementMeds.length === 0) return '';

      let context = 'USER\'S SUPPLEMENTS:\n';

      // From diary entries (regular supplements)
      if (regularSupps.length > 0) {
        context += 'Daily supplements (from diary):\n';
        for (const s of regularSupps) {
          let line = `- ${s.supplement_name}`;
          if (s.brand) line += ` (Brand: ${s.brand})`;
          if (s.dosage) line += ` — ${s.dosage}`;
          line += ` [${s.time_of_day}]`;
          context += line + '\n';
        }
      }

      // From medications tracker (with rich composition data)
      if (supplementMeds.length > 0) {
        context += '\nSupplements from medications tracker (with composition details):\n';
        for (const m of supplementMeds) {
          let line = `- ${m.medication_name}`;
          if (m.generic_name) line += ` (${m.generic_name})`;
          if (m.medicine?.generic_composition?.length) {
            const salts = m.medicine.generic_composition
              .map(c => `${c.salt} ${c.strength}`)
              .join(' + ');
            line += ` — Composition: ${salts}`;
          }
          if (m.dosage) line += ` — Dosage: ${m.dosage}`;
          if (m.frequency) line += `, ${m.frequency}`;
          if (m.timing_instructions) line += ` [${m.timing_instructions}]`;
          if (m.reason_purpose) line += ` — Purpose: ${m.reason_purpose}`;
          context += line + '\n';
        }
      }

      return context;
    } catch (err) {
      console.warn('[DiaryCategoriesService] buildSupplementsContext error:', err);
      return '';
    }
  }

  async recognizeFoodPhoto(imageDataUrl: string, contextHint?: string): Promise<any> {
    const { data, error } = await this.supabase
      .functions()
      .invoke('recognize-food-photo', {
        body: { image_data_url: imageDataUrl, context_hint: contextHint },
      });
    if (error) throw error;
    return data;
  }

  /**
   * Photo-mode meal builder conversation using two-stage AI:
   * Stage 1 (Gemini Flash): Quick visual identification
   * Stage 2 (Claude Sonnet 4): Detailed nutritional conversation
   */
  async continuePhotoMealConversation(
    conversation: { role: string; content: string }[],
    mealType: string,
    action: 'continue' | 'finalize',
    photoBase64?: string,
    initialIdentification?: any,
  ): Promise<any> {
    const body: any = {
      conversation,
      meal_type: mealType,
      action,
      mode: 'photo',
    };
    if (photoBase64) body.photo_base64 = photoBase64;
    if (initialIdentification) body.initial_identification = initialIdentification;

    // Build supplement & medication context
    try {
      const [supplementsContext, medicationsContext] = await Promise.all([
        this.buildSupplementsContext(),
        this.medicationsService.buildMedicationsContext(),
      ]);
      if (supplementsContext) body.supplements_context = supplementsContext;
      if (medicationsContext) body.medications_context = medicationsContext;
    } catch (err) {
      console.warn('[DiaryCategoriesService] Failed to build supplement/medication context:', err);
    }

    const { data, error } = await this.supabase
      .functions()
      .invoke('build-custom-meal', { body });
    if (error) throw error;
    return data;
  }

  /**
   * Match a photo's identified items against user's saved custom meals.
   * Uses photo_tags (Gemini vocabulary) for consistent matching.
   * Returns best match with score, or null if no match >= 70%.
   */
  async matchPhotoToCustomMeals(
    identifiedItems: { name: string }[],
  ): Promise<{ meal: CustomMeal; matchScore: number } | null> {
    const customMeals = await this.getCustomMeals(true);
    if (!customMeals.length || !identifiedItems.length) return null;

    let bestMatch: { meal: CustomMeal; matchScore: number } | null = null;

    for (const meal of customMeals) {
      // PRIMARY: Match against photo_tags (Gemini labels from creation)
      const photoTags: string[] = ((meal.photo_tags as any) || []).map((t: string) => t.toLowerCase());

      // FALLBACK: If no photo_tags (text-created meal), match against main ingredient names
      const fallbackTags: string[] = photoTags.length > 0 ? [] :
        (meal.ingredients || [])
          .filter((i: any) => i.is_main !== false)
          .map((i: any) => (i.name || i.food_name || '').toLowerCase().split('(')[0].trim())
          .filter((n: string) => n.length > 0);

      const tagsToMatch = photoTags.length > 0 ? photoTags : fallbackTags;
      if (tagsToMatch.length === 0) continue;

      const identifiedNames = identifiedItems.map(i => i.name.toLowerCase());

      // Count matches using fuzzy comparison
      let matches = 0;
      for (const tag of tagsToMatch) {
        const found = identifiedNames.some(name =>
          name.includes(tag) ||
          tag.includes(name) ||
          // Handle common variations: "samosa" matches "aloo samosa"
          tag.split(' ').some(word => word.length > 3 && name.includes(word)) ||
          name.split(' ').some(word => word.length > 3 && tag.includes(word))
        );
        if (found) matches++;
      }

      const matchScore = matches / tagsToMatch.length;

      // Need 70%+ tag match AND at least 1 match
      if (matchScore >= 0.7 && matches >= 1) {
        if (!bestMatch || matchScore > bestMatch.matchScore) {
          bestMatch = { meal, matchScore };
        }
      }
    }

    return bestMatch;
  }

  // ============================
  // Pattern Detection
  // ============================

  async checkForRepeatingPatterns(): Promise<{
    items: string[];
    count: number;
    slot: string;
    suggestion: string;
    signature: string;
  } | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const startDate = thirtyDaysAgo.toISOString().split('T')[0];

    const { data: recentEntries } = await this.supabase
      .from('diary_food_entries')
      .select('food_name, meal_slot, entry_date')
      .eq('profile_id', profileId)
      .gte('entry_date', startDate)
      .order('entry_date', { ascending: false });

    if (!recentEntries?.length) return null;

    // Group by (entry_date + meal_slot)
    const mealCombos = new Map<string, { items: string[]; slot: string }>();
    for (const entry of recentEntries) {
      const key = `${entry.entry_date}|${entry.meal_slot}`;
      if (!mealCombos.has(key)) {
        mealCombos.set(key, { items: [], slot: entry.meal_slot });
      }
      mealCombos.get(key)!.items.push(entry.food_name.toLowerCase());
    }

    // Build combo signatures
    const comboSignatures = new Map<string, { count: number; items: string[]; slot: string }>();
    for (const combo of mealCombos.values()) {
      if (combo.items.length < 2) continue;
      const sig = [...combo.items].sort().join(' + ');
      const existing = comboSignatures.get(sig);
      if (existing) {
        existing.count++;
      } else {
        comboSignatures.set(sig, { count: 1, items: combo.items, slot: combo.slot });
      }
    }

    // Find combos with count >= 4
    const existingMeals = await this.getCustomMeals(true);
    const existingMealNames = new Set(existingMeals.map(m => m.name.toLowerCase()));

    for (const [sig, data] of comboSignatures) {
      if (data.count >= 4) {
        const comboLabel = data.items.map(i =>
          i.charAt(0).toUpperCase() + i.slice(1)
        ).join(' + ');
        if (!existingMealNames.has(comboLabel.toLowerCase())) {
          // Check if dismissed
          const dismissed = await this.isDismissedPattern(sig);
          if (!dismissed) {
            return {
              items: data.items,
              count: data.count,
              slot: data.slot,
              suggestion: `You've logged "${comboLabel}" ${data.count} times. Save as a custom meal for one-tap logging?`,
              signature: sig,
            };
          }
        }
      }
    }

    return null;
  }

  async dismissPatternSuggestion(patternSignature: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;
    try {
      await this.supabase
        .from('diary_dismissed_suggestions')
        .upsert({
          profile_id: profileId,
          pattern_signature: patternSignature,
          dismissed_at: new Date().toISOString(),
        }, { onConflict: 'profile_id,pattern_signature' });
    } catch { /* table may not exist yet */ }
  }

  private async isDismissedPattern(patternSignature: string): Promise<boolean> {
    const profileId = this.getProfileId();
    if (!profileId) return false;
    try {
      const { data } = await this.supabase
        .from('diary_dismissed_suggestions')
        .select('id')
        .eq('profile_id', profileId)
        .eq('pattern_signature', patternSignature)
        .maybeSingle();
      return !!data;
    } catch {
      return false;
    }
  }

  // ============================
  // Samsung Health Exercise Integration
  // ============================

  async getSamsungExercises(date: string): Promise<any[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];
    try {
      const { data } = await this.supabase
        .from('samsung_exercises')
        .select('*')
        .eq('profile_id', profileId)
        .eq('start_date', date)
        .order('start_time', { ascending: true });
      return data || [];
    } catch {
      return [];
    }
  }
}
