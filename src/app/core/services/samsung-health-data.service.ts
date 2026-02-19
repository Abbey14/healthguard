import { Injectable, inject, signal, computed } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';

// ============ INTERFACES ============

export interface DailyActivity {
  id: string;
  day_date: string;
  step_count: number | null;
  walk_step_count: number | null;
  run_step_count: number | null;
  step_calorie: number | null;
  step_distance: number | null;
  step_speed: number | null;
  active_time: number | null;
  exercise_time: number | null;
  total_calorie: number | null;
  active_calorie: number | null;
  exercise_calorie: number | null;
  floors_climbed: number | null;
  stand_time: number | null;
}

export interface SleepSession {
  id: string;
  start_time: string;
  end_time: string | null;
  duration_minutes: number | null;
  efficiency: number | null;
  sleep_score: number | null;
  total_sleep_time: number | null;
  rem_sleep_time: number | null;
  light_sleep_time: number | null;
  deep_sleep_time: number | null;
  mental_recovery: number | null;
  physical_recovery: number | null;
}

export interface StressReading {
  id: string;
  recorded_at: string;
  score: number | null;
  min_score: number | null;
  max_score: number | null;
}

export interface HrvReading {
  id: string;
  recorded_at: string;
  hrv_value: number | null;
  rmssd: number | null;
  sdnn: number | null;
}

export interface Spo2Reading {
  id: string;
  recorded_at: string;
  spo2_percent: number | null;
}

export interface BloodPressureReading {
  id: string;
  recorded_at: string;
  systolic: number | null;
  diastolic: number | null;
  pulse: number | null;
  mean_arterial_pressure: number | null;
}

export interface BodyMetric {
  id: string;
  recorded_at: string;
  source_type: string;
  weight_kg: number | null;
  body_fat_percent: number | null;
  muscle_mass: number | null;
  skeletal_muscle_mass: number | null;
  bmi: number | null;
  height_cm: number | null;
}

export interface ExerciseSession {
  id: string;
  start_time: string;
  end_time: string | null;
  duration_minutes: number | null;
  exercise_type: number | null;
  exercise_type_name: string | null;
  calorie: number | null;
  total_calorie: number | null;
  distance: number | null;
  mean_speed: number | null;
  mean_heart_rate: number | null;
  max_heart_rate: number | null;
}

export interface VitalityScore {
  id: string;
  day_date: string;
  vitality_score: number | null;
  activity_score: number | null;
  sleep_score: number | null;
  hr_score: number | null;
}

export interface SkinTempReading {
  id: string;
  recorded_at: string;
  temperature: number | null;
  baseline: number | null;
  deviation: number | null;
}

export interface RespiratoryReading {
  id: string;
  recorded_at: string;
  rate_avg: number | null;
  rate_min: number | null;
  rate_max: number | null;
}

export interface AgeIndexReading {
  id: string;
  recorded_at: string;
  score: number | null;
  percent: number | null;
}

// ============ SERVICE ============

@Injectable({ providedIn: 'root' })
export class SamsungHealthDataService {
  private supabase = inject(SupabaseService);
  private profileService = inject(HealthProfileService);

  loading = signal(false);

  // Data signals
  dailyActivity = signal<DailyActivity[]>([]);
  sleepSessions = signal<SleepSession[]>([]);
  stressReadings = signal<StressReading[]>([]);
  hrvReadings = signal<HrvReading[]>([]);
  spo2Readings = signal<Spo2Reading[]>([]);
  bloodPressure = signal<BloodPressureReading[]>([]);
  bodyMetrics = signal<BodyMetric[]>([]);
  exercises = signal<ExerciseSession[]>([]);
  vitalityScores = signal<VitalityScore[]>([]);
  skinTemperature = signal<SkinTempReading[]>([]);
  respiratoryRate = signal<RespiratoryReading[]>([]);
  ageIndex = signal<AgeIndexReading[]>([]);

  // Summary metrics (computed)
  latestWeight = computed(() => {
    const metrics = this.bodyMetrics();
    return metrics.find(m => m.weight_kg) || null;
  });

  todaySteps = computed(() => {
    const today = new Date().toISOString().split('T')[0];
    const activity = this.dailyActivity().find(a => a.day_date === today);
    return activity?.step_count || 0;
  });

  avgSleepScore = computed(() => {
    const sessions = this.sleepSessions().filter(s => s.sleep_score);
    if (sessions.length === 0) return null;
    const count = Math.min(sessions.length, 30);
    return Math.round(sessions.slice(0, count).reduce((sum, s) => sum + (s.sleep_score || 0), 0) / count);
  });

  avgStress = computed(() => {
    const readings = this.stressReadings().slice(0, 100);
    if (readings.length === 0) return null;
    return Math.round(readings.reduce((sum, r) => sum + (r.score || 0), 0) / readings.length);
  });

  // Load all data for dashboard
  async loadDashboardData(days: number = 90): Promise<void> {
    this.loading.set(true);
    const profileId = this.profileService.activeProfileId();
    if (!profileId) { this.loading.set(false); return; }

    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - days);
    const since = sinceDate.toISOString().split('T')[0];

    try {
      await Promise.all([
        this.loadDailyActivity(profileId, since),
        this.loadSleep(profileId, since),
        this.loadStress(profileId, since),
        this.loadHRV(profileId, since),
        this.loadSpO2(profileId, since),
        this.loadBloodPressure(profileId, since),
        this.loadBodyMetrics(profileId),
        this.loadExercises(profileId, since),
        this.loadVitality(profileId, since),
        this.loadSkinTemp(profileId, since),
        this.loadRespRate(profileId, since),
        this.loadAGE(profileId, since),
      ]);
    } finally {
      this.loading.set(false);
    }
  }

  // Individual loaders
  private async loadDailyActivity(profileId: string, since: string): Promise<void> {
    const { data } = await this.supabase.from('samsung_daily_activity')
      .select('*')
      .eq('profile_id', profileId)
      .gte('day_date', since)
      .order('day_date', { ascending: false })
      .limit(1000);
    this.dailyActivity.set((data as DailyActivity[]) || []);
  }

  private async loadSleep(profileId: string, since: string): Promise<void> {
    const { data } = await this.supabase.from('samsung_sleep')
      .select('*')
      .eq('profile_id', profileId)
      .gte('start_time', since)
      .order('start_time', { ascending: false })
      .limit(500);
    this.sleepSessions.set((data as SleepSession[]) || []);
  }

  private async loadStress(profileId: string, since: string): Promise<void> {
    const { data } = await this.supabase.from('samsung_stress')
      .select('*')
      .eq('profile_id', profileId)
      .gte('recorded_at', since)
      .order('recorded_at', { ascending: false })
      .limit(1000);
    this.stressReadings.set((data as StressReading[]) || []);
  }

  private async loadHRV(profileId: string, since: string): Promise<void> {
    const { data } = await this.supabase.from('samsung_hrv')
      .select('*')
      .eq('profile_id', profileId)
      .gte('recorded_at', since)
      .order('recorded_at', { ascending: false })
      .limit(1000);
    this.hrvReadings.set((data as HrvReading[]) || []);
  }

  private async loadSpO2(profileId: string, since: string): Promise<void> {
    const { data } = await this.supabase.from('samsung_spo2')
      .select('*')
      .eq('profile_id', profileId)
      .gte('recorded_at', since)
      .order('recorded_at', { ascending: false })
      .limit(500);
    this.spo2Readings.set((data as Spo2Reading[]) || []);
  }

  private async loadBloodPressure(profileId: string, since: string): Promise<void> {
    const { data } = await this.supabase.from('samsung_blood_pressure')
      .select('*')
      .eq('profile_id', profileId)
      .gte('recorded_at', since)
      .order('recorded_at', { ascending: false })
      .limit(200);
    this.bloodPressure.set((data as BloodPressureReading[]) || []);
  }

  private async loadBodyMetrics(profileId: string): Promise<void> {
    const { data } = await this.supabase.from('samsung_body_metrics')
      .select('*')
      .eq('profile_id', profileId)
      .order('recorded_at', { ascending: false })
      .limit(100);
    this.bodyMetrics.set((data as BodyMetric[]) || []);
  }

  private async loadExercises(profileId: string, since: string): Promise<void> {
    const { data } = await this.supabase.from('samsung_exercises')
      .select('*')
      .eq('profile_id', profileId)
      .gte('start_time', since)
      .order('start_time', { ascending: false })
      .limit(500);
    this.exercises.set((data as ExerciseSession[]) || []);
  }

  private async loadVitality(profileId: string, since: string): Promise<void> {
    const { data } = await this.supabase.from('samsung_vitality_score')
      .select('*')
      .eq('profile_id', profileId)
      .gte('day_date', since)
      .order('day_date', { ascending: false })
      .limit(500);
    this.vitalityScores.set((data as VitalityScore[]) || []);
  }

  private async loadSkinTemp(profileId: string, since: string): Promise<void> {
    const { data } = await this.supabase.from('samsung_skin_temperature')
      .select('*')
      .eq('profile_id', profileId)
      .gte('recorded_at', since)
      .order('recorded_at', { ascending: false })
      .limit(500);
    this.skinTemperature.set((data as SkinTempReading[]) || []);
  }

  private async loadRespRate(profileId: string, since: string): Promise<void> {
    const { data } = await this.supabase.from('samsung_respiratory_rate')
      .select('*')
      .eq('profile_id', profileId)
      .gte('recorded_at', since)
      .order('recorded_at', { ascending: false })
      .limit(500);
    this.respiratoryRate.set((data as RespiratoryReading[]) || []);
  }

  private async loadAGE(profileId: string, since: string): Promise<void> {
    const { data } = await this.supabase.from('samsung_age_index')
      .select('*')
      .eq('profile_id', profileId)
      .gte('recorded_at', since)
      .order('recorded_at', { ascending: false })
      .limit(500);
    this.ageIndex.set((data as AgeIndexReading[]) || []);
  }
}
