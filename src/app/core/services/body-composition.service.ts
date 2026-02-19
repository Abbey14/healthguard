import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { ProfileService } from './profile.service';
import { HealthProfileService } from './health-profile.service';
import {
  BodyComposition,
  BodyCompReference,
  MetricStatus,
  MetricWithStatus,
  BodyCompSummary,
  DiagnosticFlags,
  BODY_COMP_METRICS,
} from '../models/body-composition.model';

@Injectable({ providedIn: 'root' })
export class BodyCompositionService {
  constructor(
    private supabase: SupabaseService,
    private profileService: ProfileService,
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
  // CRUD Operations
  // ============================

  async getEntries(limit = 50): Promise<BodyComposition[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('body_composition')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('measured_at', { ascending: false })
      .limit(limit);

    if (error) {
      console.error('[BodyCompositionService] getEntries error:', error.message);
      throw error;
    }
    return data ?? [];
  }

  async getLatestEntry(): Promise<BodyComposition | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    const { data, error } = await this.supabase
      .from('body_composition')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('measured_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.error('[BodyCompositionService] getLatestEntry error:', error.message);
      throw error;
    }
    return data;
  }

  async addEntry(entry: Partial<BodyComposition>): Promise<BodyComposition> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    // Auto-calculate BMI if weight and height provided
    let bmi = entry.bmi;
    if (!bmi && entry.weight_kg && entry.height_cm) {
      const heightM = entry.height_cm / 100;
      bmi = parseFloat((entry.weight_kg / (heightM * heightM)).toFixed(1));
    }

    // Auto-calculate SMI if muscle mass and height provided
    let smi = entry.smi;
    if (!smi && entry.muscle_mass_kg && entry.height_cm) {
      const heightM = entry.height_cm / 100;
      smi = parseFloat((entry.muscle_mass_kg / (heightM * heightM)).toFixed(2));
    }

    const insertData: Record<string, unknown> = {
      user_id: userId,
      profile_id: profileId,
      measured_at: entry.measured_at || new Date().toISOString(),
      source: entry.source || 'manual',
      device_model: entry.device_model || null,
      weight_kg: entry.weight_kg ?? null,
      height_cm: entry.height_cm ?? null,
      bmi: bmi ?? null,
      body_fat_percent: entry.body_fat_percent ?? null,
      visceral_fat_level: entry.visceral_fat_level ?? null,
      muscle_mass_kg: entry.muscle_mass_kg ?? null,
      fat_free_body_weight: entry.fat_free_body_weight ?? null,
      basal_metabolic_rate: entry.basal_metabolic_rate ?? null,
      body_age: entry.body_age ?? null,
      score: entry.score ?? null,
      body_type: entry.body_type || null,
      smi: smi ?? null,
      waist_hip_ratio: entry.waist_hip_ratio ?? null,
      body_water_percent: entry.body_water_percent ?? null,
      bone_mass_kg: entry.bone_mass_kg ?? null,
      metabolic_age: entry.metabolic_age ?? null,
      protein_percent: entry.protein_percent ?? null,
      subcutaneous_fat_percent: entry.subcutaneous_fat_percent ?? null,
      segmental_lean: entry.segmental_lean || null,
      segmental_fat: entry.segmental_fat || null,
      weight_control: entry.weight_control || null,
      body_balance: entry.body_balance || null,
      impedance_data: entry.impedance_data || null,
      historical_readings: entry.historical_readings || null,
      notes: entry.notes || null,
      photo_url: entry.photo_url || null,
      raw_scan_data: entry.raw_scan_data || null,
    };

    const { data, error } = await this.supabase
      .from('body_composition')
      .insert(insertData)
      .select()
      .single();

    if (error) {
      console.error('[BodyCompositionService] addEntry error:', error.message);
      throw error;
    }
    return data;
  }

  async updateEntry(id: string, updates: Partial<BodyComposition>): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const allowedFields = [
      'measured_at', 'source', 'device_model',
      'weight_kg', 'height_cm', 'bmi', 'body_fat_percent', 'visceral_fat_level',
      'muscle_mass_kg', 'fat_free_body_weight', 'basal_metabolic_rate',
      'body_age', 'score', 'body_type', 'smi', 'waist_hip_ratio',
      'body_water_percent', 'bone_mass_kg', 'metabolic_age', 'protein_percent', 'subcutaneous_fat_percent',
      'segmental_lean', 'segmental_fat',
      'weight_control', 'body_balance', 'impedance_data', 'historical_readings',
      'notes', 'photo_url', 'raw_scan_data',
    ];

    const safeUpdates: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (allowedFields.includes(key)) {
        safeUpdates[key] = value;
      }
    }

    // Re-calculate BMI and SMI if relevant fields changed
    if (safeUpdates['weight_kg'] && safeUpdates['height_cm']) {
      const heightM = (safeUpdates['height_cm'] as number) / 100;
      safeUpdates['bmi'] = parseFloat(((safeUpdates['weight_kg'] as number) / (heightM * heightM)).toFixed(1));
    }
    if (safeUpdates['muscle_mass_kg'] && safeUpdates['height_cm']) {
      const heightM = (safeUpdates['height_cm'] as number) / 100;
      safeUpdates['smi'] = parseFloat(((safeUpdates['muscle_mass_kg'] as number) / (heightM * heightM)).toFixed(2));
    }

    const { error } = await this.supabase
      .from('body_composition')
      .update(safeUpdates)
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[BodyCompositionService] updateEntry error:', error.message);
      throw error;
    }
  }

  async deleteEntry(id: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('body_composition')
      .delete()
      .eq('id', id)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[BodyCompositionService] deleteEntry error:', error.message);
      throw error;
    }
  }

  // ============================
  // Reference Ranges
  // ============================

  async getReferences(gender: string, age: number): Promise<BodyCompReference[]> {
    const { data, error } = await this.supabase
      .from('body_comp_references')
      .select('*')
      .eq('gender', gender)
      .lte('age_min', age)
      .gte('age_max', age);

    if (error) {
      console.error('[BodyCompositionService] getReferences error:', error.message);
      return [];
    }
    return data ?? [];
  }

  getMetricStatus(metric: string, value: number, references: BodyCompReference[]): MetricStatus {
    const ref = references.find(r => r.metric === metric);
    if (!ref) return 'normal';

    if (ref.high !== null && value >= ref.high) return 'very_high';
    if (value > ref.normal_high) return 'high';
    if (ref.low !== null && value < ref.low) return 'low';
    if (value < ref.normal_low) return 'low';
    return 'normal';
  }

  getReferenceForMetric(metric: string, references: BodyCompReference[]): BodyCompReference | undefined {
    return references.find(r => r.metric === metric);
  }

  // ============================
  // Photo Scan
  // ============================

  async uploadPhoto(blob: Blob, userId: string): Promise<string> {
    const timestamp = Date.now();
    const path = `${userId}/body-comp-${timestamp}.jpg`;

    const { error: uploadError } = await this.supabase
      .storage('body-composition-scans')
      .upload(path, blob, { contentType: 'image/jpeg', upsert: false });

    if (uploadError) {
      console.error('[BodyCompositionService] uploadPhoto error:', uploadError.message);
      throw uploadError;
    }

    const { data: urlData } = this.supabase
      .storage('body-composition-scans')
      .getPublicUrl(path);

    return urlData.publicUrl;
  }

  async scanPhoto(imageUrl: string, deviceHint?: string): Promise<Partial<BodyComposition>> {
    const { data, error } = await this.supabase
      .functions()
      .invoke('extract-body-composition', {
        body: { image_url: imageUrl, device_hint: deviceHint || null },
      });

    if (error) {
      console.error('[BodyCompositionService] scanPhoto error:', error.message);
      throw error;
    }

    // Handle string or object response
    let result: any;
    if (typeof data === 'string') {
      try {
        result = JSON.parse(data);
      } catch {
        throw new Error('Failed to parse scan response');
      }
    } else {
      result = data;
    }

    if (!result.success) {
      throw new Error(result.error || 'Scan failed');
    }

    return result.extracted_data;
  }

  // ============================
  // Trends
  // ============================

  async getTrends(months = 12): Promise<BodyComposition[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const cutoff = new Date();
    cutoff.setMonth(cutoff.getMonth() - months);

    const { data, error } = await this.supabase
      .from('body_composition')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .gte('measured_at', cutoff.toISOString())
      .order('measured_at', { ascending: true });

    if (error) {
      console.error('[BodyCompositionService] getTrends error:', error.message);
      return [];
    }
    return data ?? [];
  }

  // ============================
  // Diagnostic Flags
  // ============================

  detectMuscleLoss(entries: BodyComposition[]): boolean {
    // Need at least 3 entries with muscle mass data
    const withMuscle = entries
      .filter(e => e.muscle_mass_kg != null)
      .sort((a, b) => new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime());

    if (withMuscle.length < 3) return false;

    // Check if last 3+ readings show declining trend
    const recent = withMuscle.slice(-3);
    let declining = true;
    for (let i = 1; i < recent.length; i++) {
      if ((recent[i].muscle_mass_kg ?? 0) >= (recent[i - 1].muscle_mass_kg ?? 0)) {
        declining = false;
        break;
      }
    }
    return declining;
  }

  calculateDiagnosticFlags(
    entry: BodyComposition,
    age: number,
    gender: string,
    references: BodyCompReference[],
    recentEntries: BodyComposition[],
  ): DiagnosticFlags {
    // Skinny fat: Normal BMI but high body fat
    const bmiRef = references.find(r => r.metric === 'bmi');
    const fatRef = references.find(r => r.metric === 'body_fat_percent');
    const is_skinny_fat = !!(
      entry.bmi != null && entry.body_fat_percent != null &&
      bmiRef && fatRef &&
      entry.bmi < 23 && // Asian normal BMI cutoff
      entry.body_fat_percent > fatRef.normal_high
    );

    // Sarcopenia: Low SMI or muscle mass for age/gender
    const smiRef = references.find(r => r.metric === 'smi');
    const muscleRef = references.find(r => r.metric === 'muscle_mass_kg');
    const is_sarcopenic = !!(
      (entry.smi != null && smiRef && entry.smi < smiRef.normal_low) ||
      (entry.muscle_mass_kg != null && muscleRef && entry.muscle_mass_kg < muscleRef.normal_low)
    );

    // Central obesity: High visceral fat OR waist-hip ratio above threshold
    const whrRef = references.find(r => r.metric === 'waist_hip_ratio');
    const has_central_obesity = !!(
      (entry.visceral_fat_level != null && entry.visceral_fat_level >= 10) ||
      (entry.waist_hip_ratio != null && whrRef && entry.waist_hip_ratio > whrRef.normal_high)
    );

    // Metabolic age gap
    const metabolic_age_gap = entry.metabolic_age != null ? entry.metabolic_age - age : 0;

    // Muscle loss trend
    const is_losing_muscle = this.detectMuscleLoss(recentEntries);

    return {
      is_skinny_fat,
      is_sarcopenic,
      has_central_obesity,
      metabolic_age_gap,
      is_losing_muscle,
    };
  }

  // ============================
  // Health Summary (for diagnosis pipeline)
  // ============================

  async getHealthSummary(): Promise<BodyCompSummary> {
    const emptyFlags: DiagnosticFlags = {
      is_skinny_fat: false,
      is_sarcopenic: false,
      has_central_obesity: false,
      metabolic_age_gap: 0,
      is_losing_muscle: false,
    };

    const emptySummary: BodyCompSummary = {
      latest_entry: null,
      metrics: [],
      risk_factors: [],
      improvements: [],
      measured_at: null,
      flags: emptyFlags,
    };

    try {
      const [latest, profile, recentEntries] = await Promise.all([
        this.getLatestEntry(),
        this.profileService.loadProfile(),
        this.getTrends(6),
      ]);

      if (!latest || !profile) return emptySummary;

      // Calculate age from date_of_birth
      const gender = profile.sex === 'female' ? 'female' : 'male';
      let age = 30; // default
      if (profile.date_of_birth) {
        const dob = new Date(profile.date_of_birth);
        const today = new Date();
        age = Math.floor((today.getTime() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
      }

      const references = await this.getReferences(gender, age);

      // Build metrics with status
      const metrics: MetricWithStatus[] = [];
      for (const metric of BODY_COMP_METRICS) {
        const value = (latest as any)[metric.key] as number | null | undefined;
        if (value == null) continue;

        const ref = this.getReferenceForMetric(metric.key, references);
        const status = ref ? this.getMetricStatus(metric.key, value, references) : 'normal';

        metrics.push({
          value,
          unit: metric.unit,
          status,
          reference: ref ? {
            low: ref.low,
            normal_low: ref.normal_low,
            normal_high: ref.normal_high,
            high: ref.high,
          } : undefined,
          label: metric.label,
          key: metric.key,
        });
      }

      // Calculate diagnostic flags
      const flags = this.calculateDiagnosticFlags(latest, age, gender, references, recentEntries);

      // Build risk factors
      const risk_factors: string[] = [];
      if (flags.is_skinny_fat) {
        risk_factors.push('Skinny fat pattern detected — normal BMI but elevated body fat percentage');
      }
      if (flags.is_sarcopenic) {
        risk_factors.push('Sarcopenia risk — low muscle mass for age and gender (below Asian Working Group cutoff)');
      }
      if (flags.has_central_obesity) {
        risk_factors.push('Central obesity — elevated visceral fat or waist-hip ratio indicating abdominal fat accumulation');
      }
      if (flags.metabolic_age_gap > 5) {
        risk_factors.push(`Accelerated metabolic aging — metabolic age is ${flags.metabolic_age_gap} years above actual age`);
      }
      if (flags.is_losing_muscle) {
        risk_factors.push('Muscle loss trend — declining muscle mass over recent measurements');
      }

      // Check individual metric statuses for additional risks
      for (const m of metrics) {
        if (m.status === 'very_high' && !risk_factors.some(r => r.includes(m.label))) {
          risk_factors.push(`${m.label} is very high at ${m.value} ${m.unit}`);
        }
      }

      // Build improvements
      const improvements: string[] = [];
      if (recentEntries.length >= 2) {
        const prev = recentEntries[recentEntries.length - 2];
        const curr = recentEntries[recentEntries.length - 1];

        if (prev.body_fat_percent != null && curr.body_fat_percent != null && curr.body_fat_percent < prev.body_fat_percent) {
          improvements.push(`Body fat decreased from ${prev.body_fat_percent}% to ${curr.body_fat_percent}%`);
        }
        if (prev.muscle_mass_kg != null && curr.muscle_mass_kg != null && curr.muscle_mass_kg > prev.muscle_mass_kg) {
          improvements.push(`Muscle mass increased from ${prev.muscle_mass_kg}kg to ${curr.muscle_mass_kg}kg`);
        }
        if (prev.visceral_fat_level != null && curr.visceral_fat_level != null && curr.visceral_fat_level < prev.visceral_fat_level) {
          improvements.push(`Visceral fat level improved from ${prev.visceral_fat_level} to ${curr.visceral_fat_level}`);
        }
      }

      return {
        latest_entry: latest,
        metrics,
        risk_factors,
        improvements,
        measured_at: latest.measured_at,
        flags,
      };
    } catch (err) {
      console.warn('[BodyCompositionService] getHealthSummary error:', err);
      return emptySummary;
    }
  }

  // ============================
  // Context Building (for AI Doctor)
  // ============================

  async buildBodyCompContext(): Promise<string> {
    try {
      const summary = await this.getHealthSummary();
      if (!summary.latest_entry) return 'BODY COMPOSITION: No data available';

      const lines: string[] = [`BODY COMPOSITION (latest — ${new Date(summary.measured_at!).toLocaleDateString('en-IN')})`];

      // Add metrics with status
      for (const m of summary.metrics) {
        const statusLabel = m.status === 'normal' ? '' : ` [${m.status.toUpperCase()}]`;
        lines.push(`- ${m.label}: ${m.value} ${m.unit}${statusLabel}`);
      }

      // Add body type
      if (summary.latest_entry.body_type) {
        lines.push(`- Body Type: ${summary.latest_entry.body_type}`);
      }

      // Add diagnostic flags
      const flagLines: string[] = [];
      if (summary.flags.is_skinny_fat) flagLines.push('SKINNY FAT pattern (normal BMI, high body fat)');
      if (summary.flags.is_sarcopenic) flagLines.push('SARCOPENIA risk (low muscle mass)');
      if (summary.flags.has_central_obesity) flagLines.push('CENTRAL OBESITY detected');
      if (summary.flags.metabolic_age_gap > 5) flagLines.push(`METABOLIC AGE GAP: +${summary.flags.metabolic_age_gap} years`);
      if (summary.flags.is_losing_muscle) flagLines.push('MUSCLE LOSS TREND detected');

      if (flagLines.length > 0) {
        lines.push('\nDIAGNOSTIC FLAGS:');
        flagLines.forEach(f => lines.push(`- \u26A0 ${f}`));
      }

      // Add weight control targets if available
      const wc = summary.latest_entry.weight_control;
      if (wc) {
        lines.push(`\nWEIGHT CONTROL TARGETS: Target ${wc.target_weight}kg, Fat change ${wc.fat_change}kg, Muscle change ${wc.muscle_change}kg`);
      }

      if (summary.risk_factors.length > 0) {
        lines.push('\nRISK FACTORS:');
        summary.risk_factors.forEach(r => lines.push(`- ${r}`));
      }

      if (summary.improvements.length > 0) {
        lines.push('\nIMPROVEMENTS:');
        summary.improvements.forEach(i => lines.push(`- ${i}`));
      }

      return lines.join('\n');
    } catch (err) {
      console.warn('[BodyCompositionService] buildContext error:', err);
      return 'BODY COMPOSITION: Unable to load';
    }
  }
}
