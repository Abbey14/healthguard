// ============================
// Health Camera Service
// Universal image capture → AI classify → route to correct module
// ============================

import { Injectable, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { CameraService } from './camera.service';
import { WearableService } from './wearable.service';
import { HealthProfileService } from './health-profile.service';
import { todayIST } from '../../shared/utils/date.utils';
import { DiaryService } from './diary.service';
import { WearableData } from '../models/wearable.model';

export type ImageType =
  | 'wearable_screenshot'
  | 'medical_report'
  | 'body_composition'
  | 'food_photo'
  | 'medicine_photo'
  | 'prescription'
  | 'exercise_screenshot'
  | 'skin_condition'
  | 'unknown';

export type RoutingTarget =
  | 'wearable_data'
  | 'medical_records'
  | 'body_composition'
  | 'diary_entries'
  | 'medications_tracker'
  | 'none';

export interface ClassificationResult {
  success: boolean;
  image_type: ImageType;
  classification_confidence: number;
  extracted_data: Record<string, unknown>;
  routing_suggestion: RoutingTarget;
  summary: string;
  ai_model: string;
  ai_cost_usd: number;
  processing_time_ms: number;
  error?: string;
}

export interface RoutingResult {
  success: boolean;
  target: RoutingTarget;
  record_id?: string;
  summary?: string;
  diaryText?: string;          // Text suitable for a diary entry about this capture
  imageThumbnail?: string;     // Small base64 thumbnail (for food photos in diary)
  error?: string;
}

// Map of image types to human-readable labels
export const IMAGE_TYPE_LABELS: Record<ImageType, string> = {
  wearable_screenshot: 'Wearable Screenshot',
  medical_report: 'Medical Report',
  body_composition: 'Body Composition',
  food_photo: 'Food Photo',
  medicine_photo: 'Medicine Photo',
  prescription: 'Prescription',
  exercise_screenshot: 'Exercise Screenshot',
  skin_condition: 'Skin Condition',
  unknown: 'Unknown',
};

export const IMAGE_TYPE_ICONS: Record<ImageType, string> = {
  wearable_screenshot: '⌚',
  medical_report: '🧪',
  body_composition: '⚖️',
  food_photo: '🍽️',
  medicine_photo: '💊',
  prescription: '📋',
  exercise_screenshot: '🏃',
  skin_condition: '🩺',
  unknown: '❓',
};

export const ROUTING_TARGET_LABELS: Record<RoutingTarget, string> = {
  wearable_data: 'Wearable Data',
  medical_records: 'Medical Records',
  body_composition: 'Body Composition',
  diary_entries: 'Diary',
  medications_tracker: 'Medications',
  none: 'None',
};

@Injectable({ providedIn: 'root' })
export class HealthCameraService {
  // State
  processing = signal(false);
  saving = signal(false);

  constructor(
    private supabase: SupabaseService,
    private cameraService: CameraService,
    private wearableService: WearableService,
    private diaryService: DiaryService,
    private healthProfileService: HealthProfileService,
  ) {}

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }

  // ============================
  // Image Capture Helpers
  // ============================

  /**
   * Compress an image data URL using CameraService's existing compression.
   * Returns the compressed data URL for sending to AI.
   */
  async compressForAI(dataUrl: string): Promise<string> {
    const blob = await this.cameraService.compressImage(dataUrl, 1280, 0.85);
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('Failed to read compressed image'));
      reader.readAsDataURL(blob);
    });
  }

  /**
   * Create a data URL from a File/Blob picked from gallery or camera input.
   */
  fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsDataURL(file);
    });
  }

  // ============================
  // Core: Classify Image
  // ============================

  /**
   * Send image to AI for classification + data extraction.
   * Returns the full classification result.
   */
  async classifyImage(imageDataUrl: string, contextHint?: string): Promise<ClassificationResult> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    this.processing.set(true);
    try {
      const userId = await this.getUserId();
      if (!userId) throw new Error('Not authenticated');

      // Compress before sending
      const compressed = await this.compressForAI(imageDataUrl);

      // Invoke edge function with timeout protection (60s)
      const classifyPromise = this.supabase
        .functions()
        .invoke('classify-health-image', {
          body: {
            image_data_url: compressed,
            context_hint: contextHint || null,
            user_id: userId,
            profile_id: profileId,
          },
        });

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('Classification timed out. Please try again.')), 60_000)
      );

      const { data, error } = await Promise.race([classifyPromise, timeoutPromise]);

      if (error) {
        console.error('[HealthCameraService] classify error:', error.message);
        throw new Error(error.message || 'Classification failed');
      }

      // Handle string or object response
      let result: ClassificationResult;
      if (typeof data === 'string') {
        try {
          result = JSON.parse(data);
        } catch {
          throw new Error('Failed to parse classification response');
        }
      } else {
        result = data as ClassificationResult;
      }

      if (!result.success) {
        throw new Error(result.error || 'Classification failed');
      }

      return result;
    } finally {
      this.processing.set(false);
    }
  }

  // ============================
  // Routing: Save extracted data to target module
  // ============================

  /**
   * Route extracted data to the appropriate module service.
   * Returns routing result with the created record ID + diary text for cross-posting.
   */
  async routeToModule(
    classification: ClassificationResult,
    editedData?: Record<string, unknown>,
    imageThumbnail?: string,
  ): Promise<RoutingResult> {
    this.saving.set(true);
    try {
      const data = editedData || classification.extracted_data;
      const target = classification.routing_suggestion;

      switch (target) {
        case 'wearable_data':
          return await this.saveToWearable(data, classification);

        case 'body_composition':
          return await this.saveToBodyComp(data, classification.summary);

        case 'diary_entries':
          return await this.saveToDiary(data, classification.summary, imageThumbnail);

        case 'medical_records': {
          const testCount = Array.isArray(data['tests']) ? (data['tests'] as any[]).length : 0;
          const labName = (data['report_name'] as string) || 'lab';
          return {
            success: true,
            target,
            summary: testCount > 0
              ? `${testCount} tests detected from ${labName}. Upload on Medical Records for full analysis.`
              : 'Medical report detected. Upload on Medical Records for full analysis.',
            diaryText: `📸 Medical report captured${testCount ? ` — ${testCount} tests detected from ${labName}` : ''}`,
          };
        }

        case 'medications_tracker': {
          const medName = (data['brand_name'] as string) || (data['generic_name'] as string) || 'medicine';
          const strength = data['strength'] ? ` ${data['strength']}` : '';
          return {
            success: true,
            target,
            summary: `Medicine detected: ${medName}${strength}. Use Medications page for full identification.`,
            diaryText: `📸 Medicine photo captured — ${medName}${strength}`,
          };
        }

        case 'none':
          return {
            success: true,
            target: 'none',
            summary: classification.summary,
            diaryText: `📸 ${classification.summary || 'Photo captured'}`,
          };

        default:
          return { success: false, target: 'none', error: `Unknown target: ${target}` };
      }
    } catch (err) {
      console.error('[HealthCameraService] routing error:', err);
      return {
        success: false,
        target: classification.routing_suggestion,
        error: (err as Error).message,
      };
    } finally {
      this.saving.set(false);
    }
  }

  // ============================
  // Module-specific save methods
  // ============================

  private async saveToWearable(
    data: Record<string, unknown>,
    classification: ClassificationResult,
  ): Promise<RoutingResult> {
    const imageType = classification.image_type;

    // Build WearableData partial from extracted data
    const entry: Partial<WearableData> = {
      date: (data['date'] as string) || todayIST(),
      source: (data['source'] as WearableData['source']) || 'other',
      device_name: (data['device_name'] as string) || null as any,
    };

    // Map all wearable fields from extracted data
    const wearableFields = [
      'sleep_duration_minutes', 'sleep_score', 'deep_sleep_minutes', 'light_sleep_minutes',
      'rem_sleep_minutes', 'awake_minutes', 'sleep_start', 'sleep_end',
      'snoring_minutes', 'sleep_apnea_events', 'sleep_breathing_rate',
      'resting_heart_rate', 'avg_heart_rate', 'max_heart_rate', 'min_heart_rate',
      'heart_rate_variability', 'hrv_during_sleep',
      'spo2_avg', 'spo2_min',
      'steps', 'distance_km', 'active_minutes', 'calories_burned', 'exercise_minutes',
      'stress_score', 'energy_level',
      'respiratory_rate', 'skin_temperature_deviation', 'systolic_bp', 'diastolic_bp',
      'water_intake_ml',
    ];

    for (const field of wearableFields) {
      if (data[field] != null) {
        (entry as any)[field] = data[field];
      }
    }

    // If it's an exercise screenshot, map exercise-specific fields
    if (imageType === 'exercise_screenshot') {
      if (data['duration_minutes'] != null) entry.exercise_minutes = data['duration_minutes'] as number;
      if (data['calories_burned'] != null) entry.calories_burned = data['calories_burned'] as number;
      if (data['avg_heart_rate'] != null) entry.avg_heart_rate = data['avg_heart_rate'] as number;
      if (data['distance_km'] != null) entry.distance_km = data['distance_km'] as number;
      if (data['exercise_type']) {
        entry.exercises = [{
          type: data['exercise_type'] as string,
          duration_min: (data['duration_minutes'] as number) || 0,
          calories: (data['calories_burned'] as number) || undefined,
          avg_hr: (data['avg_heart_rate'] as number) || undefined,
        }];
      }
    }

    // Store raw extraction data
    entry.raw_data = { source: 'health_camera', extracted: data };

    const saved = await this.wearableService.addEntry(entry);

    // Build summary for diary cross-posting
    const parts: string[] = [];
    const device = (data['device_name'] as string) || '';
    if (data['sleep_duration_minutes']) parts.push(`${((data['sleep_duration_minutes'] as number) / 60).toFixed(1)}h sleep`);
    if (data['steps']) parts.push(`${data['steps']} steps`);
    if (data['resting_heart_rate']) parts.push(`RHR ${data['resting_heart_rate']} bpm`);
    if (data['spo2_avg']) parts.push(`SpO2 ${data['spo2_avg']}%`);
    if (data['calories_burned']) parts.push(`${data['calories_burned']} cal`);
    if (data['distance_km']) parts.push(`${data['distance_km']} km`);

    const summaryText = parts.length > 0 ? parts.join(', ') : classification.summary;
    const diaryText = `📸 ${device ? device + ' screenshot' : 'Watch data captured'} — ${summaryText}`;

    return {
      success: true,
      target: 'wearable_data',
      record_id: saved.id,
      summary: summaryText,
      diaryText,
    };
  }

  private async saveToBodyComp(data: Record<string, unknown>, summary: string): Promise<RoutingResult> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, target: 'body_composition', error: 'No active profile' };

    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const insertData: Record<string, unknown> = {
      user_id: userId,
      profile_id: profileId,
      measured_at: data['measured_at'] || new Date().toISOString(),
      source: 'photo_scan',
      device_model: data['device_model'] || null,
    };

    const bodyCompFields = [
      'weight_kg', 'height_cm', 'bmi', 'body_fat_percent', 'visceral_fat_level',
      'muscle_mass_kg', 'fat_free_body_weight', 'basal_metabolic_rate', 'body_age',
      'score', 'body_type', 'smi', 'waist_hip_ratio',
      'body_water_percent', 'bone_mass_kg', 'metabolic_age', 'protein_percent',
      'subcutaneous_fat_percent',
    ];

    for (const field of bodyCompFields) {
      if (data[field] != null) {
        insertData[field] = data[field];
      }
    }

    insertData['raw_scan_data'] = { source: 'health_camera', extracted: data };

    const { data: saved, error } = await this.supabase
      .from('body_composition')
      .insert(insertData)
      .select('id')
      .single();

    if (error) {
      console.error('[HealthCameraService] body comp save error:', error.message);
      throw error;
    }

    // Build diary text for cross-posting
    const parts: string[] = [];
    if (data['weight_kg']) parts.push(`${data['weight_kg']}kg`);
    if (data['body_fat_percent']) parts.push(`${data['body_fat_percent']}% body fat`);
    if (data['muscle_mass_kg']) parts.push(`${data['muscle_mass_kg']}kg muscle`);
    const diaryText = `📸 Body composition captured — ${parts.length > 0 ? parts.join(', ') : summary}`;

    return {
      success: true,
      target: 'body_composition',
      record_id: saved.id,
      summary: parts.length > 0 ? parts.join(', ') : summary,
      diaryText,
    };
  }

  private async saveToDiary(
    data: Record<string, unknown>,
    summary: string,
    imageThumbnail?: string,
  ): Promise<RoutingResult> {
    const profileId = this.getProfileId();
    if (!profileId) return { success: false, target: 'diary_entries', error: 'No active profile' };
    // Build natural diary text from food photo extraction
    let diaryText = '';
    let totalCalories: number | null = null;

    if (data['food_items'] && Array.isArray(data['food_items'])) {
      const items = data['food_items'] as any[];
      const itemNames = items.map((i: any) => i.name).join(', ');
      totalCalories = (data['total_calories_est'] as number) || items.reduce((s: number, i: any) => s + (i.calories_est || 0), 0);
      const mealType = (data['meal_type'] as string) || 'meal';
      const mealLabel = mealType.charAt(0).toUpperCase() + mealType.slice(1);
      diaryText = `📸 ${mealLabel}: ${itemNames}. ~${totalCalories} calories`;
    } else if (data['description']) {
      diaryText = `📸 ${data['description'] as string}`;
    } else if (summary) {
      diaryText = `📸 ${summary}`;
    } else {
      diaryText = '📸 Food photo captured';
    }

    // Save via DiaryService (triggers background AI extraction)
    const saved = await this.diaryService.saveEntry(diaryText, 'text');

    // Attach photo metadata to the diary entry's extracted_data (fire-and-forget)
    if (imageThumbnail || totalCalories) {
      const photoMeta: Record<string, unknown> = {};
      if (imageThumbnail) photoMeta['_photo_thumbnail'] = imageThumbnail;
      if (totalCalories) photoMeta['_photo_calories'] = totalCalories;
      photoMeta['_photo_type'] = 'Food Photo';
      photoMeta['_photo_type_key'] = 'food_photo';

      const userId = await this.getUserId();
      Promise.resolve(
        this.supabase
          .from('lifestyle_diary')
          .update({ extracted_data: photoMeta })
          .eq('id', saved.id)
          .eq('user_id', userId)
          .eq('profile_id', profileId)
      ).catch((err: any) => console.warn('[HealthCameraService] photo meta attach failed:', err));
    }

    return {
      success: true,
      target: 'diary_entries',
      record_id: saved.id,
      summary: diaryText,
      diaryText,
      imageThumbnail,
    };
  }

  // ============================
  // Diary cross-posting: save a diary note for non-diary captures
  // ============================

  /**
   * Save a diary note when a capture was routed to another module.
   * Called from the diary context to ensure every photo taken appears in the diary.
   */
  async saveDiaryNote(text: string): Promise<void> {
    try {
      await this.diaryService.saveEntry(text, 'text');
    } catch (err) {
      console.warn('[HealthCameraService] diary cross-post failed:', err);
    }
  }

  // ============================
  // Generate thumbnail for diary display
  // ============================

  /**
   * Generate a small thumbnail (200px wide) from an image data URL.
   * Returns base64 string without the data URL prefix.
   */
  async generateThumbnail(imageDataUrl: string): Promise<string> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        const maxWidth = 200;
        const scale = Math.min(maxWidth / img.width, 1);
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) { reject(new Error('Canvas context unavailable')); return; }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        // Return just the base64 portion (without data:image/jpeg;base64, prefix)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.6);
        resolve(dataUrl.split(',')[1] || '');
      };
      img.onerror = () => reject(new Error('Failed to load image for thumbnail'));
      img.src = imageDataUrl;
    });
  }

  // ============================
  // Upload image to storage
  // ============================

  /**
   * Upload captured image to Supabase storage for permanent record.
   */
  async uploadCapture(imageDataUrl: string): Promise<string> {
    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const blob = await this.cameraService.compressImage(imageDataUrl);
    const fileName = `${userId}/${Date.now()}_health_capture.jpg`;

    const { data, error } = await this.supabase
      .storage('chat-attachments')
      .upload(fileName, blob, {
        contentType: 'image/jpeg',
        cacheControl: '3600',
      });

    if (error) {
      console.error('[HealthCameraService] upload error:', error.message);
      throw error;
    }

    const { data: urlData } = this.supabase
      .storage('chat-attachments')
      .getPublicUrl(data.path);

    return urlData.publicUrl;
  }

  // ============================
  // Update capture record routing status
  // ============================

  async updateCaptureStatus(
    captureId: string,
    status: 'saved' | 'discarded' | 'error',
    routedRecordId?: string,
  ): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId || !captureId) return;

    await this.supabase
      .from('health_image_captures')
      .update({
        routing_status: status,
        routed_record_id: routedRecordId || null,
        user_confirmed: status === 'saved',
      })
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('id', captureId);
  }
}
