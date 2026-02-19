import { Injectable, Injector, inject, signal } from '@angular/core';
import JSZip from 'jszip';
import Papa from 'papaparse';
import { SupabaseService } from './supabase.service';
import { HealthScoreService } from './health-score.service';
import { HealthEventsService } from './health-events.service';

export interface DiscoveredFile {
  filename: string;
  shortName: string;
  category: string;
  rowCount: number;
  columns: string[];
  dateRange: { earliest: string; latest: string } | null;
  sampleRows: any[];
  fileSizeKB: number;
  useful: boolean;
  description: string;
}

export interface ImportResult {
  totalImported: number;
  totalSkipped: number;
  totalUpdated: number;
  errors: string[];
  byTable: Record<string, { imported: number; skipped: number; updated: number }>;
}

interface KnownFileMeta {
  shortName: string;
  category: string;
  useful: boolean;
  description: string;
  timestampColumn: string;
  priority: number;
}

// Samsung exercise type codes
const SAMSUNG_EXERCISE_TYPES: Record<number, string> = {
  0: 'Custom', 1001: 'Walking', 1002: 'Running', 1003: 'Cycling', 1004: 'Hiking',
  2001: 'Treadmill', 2002: 'Elliptical', 2003: 'Rowing Machine', 2004: 'Stair Climber',
  3001: 'Weight Training', 3002: 'Calisthenics', 3003: 'Yoga', 3004: 'Pilates', 3005: 'Stretching',
  4001: 'Swimming', 5001: 'Basketball', 5002: 'Soccer', 5003: 'Tennis', 5004: 'Badminton', 5005: 'Cricket',
  6001: 'Dance', 7001: 'Martial Arts', 8001: 'Jump Rope', 10001: 'Other', 11007: 'Walking',
  13001: 'Functional Training', 14001: 'Cooldown', 15001: 'Circuit Training',
};

const KNOWN_FILES: Record<string, KnownFileMeta> = {
  // === HIGH PRIORITY — Core health data ===
  'com.samsung.shealth.step_daily_trend': { shortName: 'Steps (Daily)', category: 'activity', useful: true, description: 'Daily step count, calories burned, distance walked, speed', timestampColumn: 'create_time', priority: 1 },
  'com.samsung.shealth.sleep': { shortName: 'Sleep Sessions', category: 'sleep', useful: true, description: 'Sleep start/end times, duration, quality, efficiency', timestampColumn: 'start_time', priority: 1 },
  'com.samsung.health.sleep_stage': { shortName: 'Sleep Stages', category: 'sleep', useful: true, description: 'Detailed sleep stages: awake, light, deep, REM', timestampColumn: 'start_time', priority: 2 },
  'com.samsung.shealth.exercise': { shortName: 'Exercises / Workouts', category: 'exercise', useful: true, description: 'Workout sessions: type, duration, calories, distance, heart rate', timestampColumn: 'start_time', priority: 1 },
  'com.samsung.health.heart_rate': { shortName: 'Heart Rate', category: 'vitals', useful: true, description: 'Heart rate measurements: BPM, min, max', timestampColumn: 'start_time', priority: 1 },
  'com.samsung.health.weight': { shortName: 'Weight', category: 'body', useful: true, description: 'Weight measurements in kg', timestampColumn: 'start_time', priority: 1 },
  'com.samsung.health.blood_pressure': { shortName: 'Blood Pressure', category: 'vitals', useful: true, description: 'Systolic, diastolic, pulse readings', timestampColumn: 'start_time', priority: 1 },
  'com.samsung.health.blood_glucose': { shortName: 'Blood Glucose', category: 'vitals', useful: true, description: 'Blood sugar readings, measurement context', timestampColumn: 'start_time', priority: 1 },
  'com.samsung.health.oxygen_saturation': { shortName: 'Blood Oxygen (SpO2)', category: 'vitals', useful: true, description: 'Blood oxygen saturation percentage', timestampColumn: 'start_time', priority: 1 },
  'com.samsung.health.water_intake': { shortName: 'Water Intake', category: 'nutrition', useful: true, description: 'Daily water consumption in ml', timestampColumn: 'start_time', priority: 2 },
  'com.samsung.health.body_fat': { shortName: 'Body Fat %', category: 'body', useful: true, description: 'Body fat percentage measurements', timestampColumn: 'start_time', priority: 2 },
  'com.samsung.health.height': { shortName: 'Height', category: 'body', useful: true, description: 'Height entries', timestampColumn: 'start_time', priority: 3 },
  'com.samsung.health.floors_climbed': { shortName: 'Floors Climbed', category: 'activity', useful: true, description: 'Number of floors climbed per day', timestampColumn: 'start_time', priority: 3 },
  'com.samsung.shealth.stress': { shortName: 'Stress Level', category: 'vitals', useful: true, description: 'Stress score measurements from watch sensor', timestampColumn: 'start_time', priority: 2 },
  'com.samsung.health.food_intake': { shortName: 'Food / Calorie Intake', category: 'nutrition', useful: true, description: 'Logged food, calorie, protein, carb, fat intake', timestampColumn: 'start_time', priority: 2 },
  'com.samsung.health.caffeine_intake': { shortName: 'Caffeine Intake', category: 'nutrition', useful: true, description: 'Caffeine consumption tracking', timestampColumn: 'start_time', priority: 3 },

  // === MEDIUM PRIORITY — Aggregations & new discoveries ===
  'com.samsung.shealth.activity.day_summary': { shortName: 'Daily Activity Summary', category: 'activity', useful: true, description: 'Combined daily activity: total calories, active time, distance', timestampColumn: 'day_time', priority: 2 },
  'com.samsung.shealth.tracker.pedometer_day_summary': { shortName: 'Pedometer Daily Summary', category: 'activity', useful: true, description: 'Daily pedometer: steps, run steps, walk steps, distance', timestampColumn: 'day_time', priority: 2 },
  'com.samsung.health.hrv': { shortName: 'Heart Rate Variability (HRV)', category: 'vitals', useful: true, description: 'HRV measurements — key cardiovascular & stress recovery indicator', timestampColumn: 'start_time', priority: 1 },
  'com.samsung.health.respiratory_rate': { shortName: 'Respiratory Rate', category: 'vitals', useful: true, description: 'Breathing rate measurements (breaths per minute)', timestampColumn: 'start_time', priority: 2 },
  'com.samsung.health.skin_temperature': { shortName: 'Skin Temperature', category: 'vitals', useful: true, description: 'Wrist skin temperature — illness detection, circadian rhythm', timestampColumn: 'start_time', priority: 2 },
  'com.samsung.health.ecg': { shortName: 'ECG / Electrocardiogram', category: 'vitals', useful: true, description: 'ECG recordings with heart rate and rhythm analysis', timestampColumn: 'start_time', priority: 2 },
  'com.samsung.shealth.vitality_score': { shortName: 'Vitality / Energy Score', category: 'vitals', useful: true, description: 'Samsung composite energy/vitality score', timestampColumn: 'day_time', priority: 2 },
  'com.samsung.health.advanced_glycation_endproduct': { shortName: 'AGE Index (Skin Aging)', category: 'vitals', useful: true, description: 'Advanced Glycation Endproduct — oxidative stress / biological aging marker', timestampColumn: 'day_time', priority: 2 },
  'com.samsung.shealth.mean_arterial_pressure': { shortName: 'Mean Arterial Pressure (MAP)', category: 'vitals', useful: true, description: 'Average arterial pressure during one cardiac cycle', timestampColumn: 'start_time', priority: 2 },
  'com.samsung.shealth.sleep_snoring': { shortName: 'Sleep Snoring', category: 'sleep', useful: true, description: 'Snoring episodes during sleep', timestampColumn: 'start_time', priority: 3 },
  'com.samsung.shealth.stand_day_summary': { shortName: 'Standing Time (Daily)', category: 'activity', useful: true, description: 'Daily standing/sedentary time tracking', timestampColumn: 'day_time', priority: 3 },
  'com.samsung.shealth.alerted_heart_rate': { shortName: 'Heart Rate Alerts', category: 'vitals', useful: true, description: 'Abnormal heart rate alert events', timestampColumn: 'start_time', priority: 2 },
  'com.samsung.shealth.alerted_stress': { shortName: 'Stress Alerts', category: 'vitals', useful: true, description: 'High stress alert events', timestampColumn: 'start_time', priority: 3 },
  'com.samsung.shealth.blood_pressure': { shortName: 'Blood Pressure (Watch)', category: 'vitals', useful: true, description: 'Blood pressure from Samsung watch', timestampColumn: 'start_time', priority: 1 },
  'com.samsung.shealth.blood_glucose': { shortName: 'Blood Glucose', category: 'vitals', useful: true, description: 'Blood sugar readings', timestampColumn: 'start_time', priority: 1 },
  'com.samsung.shealth.tracker.oxygen_saturation': { shortName: 'Blood Oxygen (SpO2)', category: 'vitals', useful: true, description: 'SpO2 readings from watch', timestampColumn: 'start_time', priority: 1 },
  'com.samsung.shealth.calories_burned.details': { shortName: 'Calories Burned Details', category: 'activity', useful: true, description: 'Detailed daily calorie burn breakdown', timestampColumn: 'day_time', priority: 2 },
  'com.samsung.shealth.exercise.recovery_heart_rate': { shortName: 'Exercise Recovery HR', category: 'exercise', useful: false, description: 'Post-exercise heart rate recovery (JSON file refs, not parseable)', timestampColumn: 'start_time', priority: 10 },
  'com.samsung.shealth.exercise.weather': { shortName: 'Exercise Weather Context', category: 'exercise', useful: true, description: 'Weather conditions during workouts', timestampColumn: 'start_time', priority: 3 },
  'com.samsung.shealth.mood': { shortName: 'Mood Tracking', category: 'vitals', useful: false, description: 'Mood entries (no table yet)', timestampColumn: 'start_time', priority: 10 },
  'com.samsung.shealth.breathing': { shortName: 'Breathing Exercises', category: 'exercise', useful: false, description: 'Guided breathing sessions (no table yet)', timestampColumn: 'start_time', priority: 10 },
  'com.samsung.health.antioxidant': { shortName: 'Antioxidant Level', category: 'vitals', useful: true, description: 'Antioxidant measurement from watch sensor', timestampColumn: 'start_time', priority: 3 },
  'com.samsung.health.hba1c': { shortName: 'HbA1c', category: 'vitals', useful: false, description: 'Glycated hemoglobin (no table yet)', timestampColumn: 'start_time', priority: 10 },
  'com.samsung.health.nutrition': { shortName: 'Nutrition Details', category: 'nutrition', useful: true, description: 'Detailed nutrition with vitamins and minerals', timestampColumn: 'start_time', priority: 3 },
  'com.samsung.shealth.cycle.daily_temperature.raw': { shortName: 'Daily Temperature (Cycle)', category: 'vitals', useful: false, description: 'Daily temperature tracking (JSON file refs)', timestampColumn: 'start_time', priority: 10 },

  // === NOT USEFUL — metadata, settings, social, raw sensor ===
  'com.samsung.health.food_info': { shortName: 'Food Database', category: 'other', useful: false, description: 'Food nutrition reference data (not personal)', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.tracker.pedometer_step_count': { shortName: 'Step Count (Per-Minute)', category: 'activity', useful: false, description: 'Per-minute step readings — too large', timestampColumn: 'start_time', priority: 10 },
  'com.samsung.shealth.tracker.heart_rate': { shortName: 'Heart Rate (Continuous)', category: 'vitals', useful: false, description: 'Per-second HR readings — too large', timestampColumn: 'start_time', priority: 10 },
  'com.samsung.health.device_profile': { shortName: 'Device Profile', category: 'other', useful: false, description: 'Device info', timestampColumn: '', priority: 10 },
  'com.samsung.health.user_profile': { shortName: 'User Profile', category: 'other', useful: false, description: 'User demographics', timestampColumn: '', priority: 5 },
  'com.samsung.shealth.preferences': { shortName: 'App Preferences', category: 'other', useful: false, description: 'Samsung Health app settings', timestampColumn: '', priority: 10 },
  'com.samsung.health.movement': { shortName: 'Movement Data', category: 'activity', useful: false, description: 'Granular movement sensor data', timestampColumn: 'start_time', priority: 10 },
  'com.samsung.shealth.insight_message': { shortName: 'Insight Messages', category: 'other', useful: false, description: 'Samsung Health tips', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.insight.message_notification': { shortName: 'Insight Notifications', category: 'other', useful: false, description: 'Notification metadata', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.insight.milestones': { shortName: 'Milestones', category: 'other', useful: false, description: 'Achievement milestones', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.social.public_challenge.extra': { shortName: 'Social Challenges', category: 'other', useful: false, description: 'Social challenge data', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.social.public_challenge': { shortName: 'Social Challenges', category: 'other', useful: false, description: 'Social challenge data', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.social.public_challenge.history': { shortName: 'Challenge History', category: 'other', useful: false, description: 'Past challenge data', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.social.service_status': { shortName: 'Social Service', category: 'other', useful: false, description: 'Social service metadata', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.program.sleep_coaching.mission': { shortName: 'Sleep Coaching', category: 'other', useful: false, description: 'Sleep coaching program', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.program.sleep_coaching.session': { shortName: 'Sleep Coaching Sessions', category: 'other', useful: false, description: 'Sleep coaching sessions', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.badge': { shortName: 'Badges', category: 'other', useful: false, description: 'Achievement badges', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.rewards': { shortName: 'Rewards', category: 'other', useful: false, description: 'Reward tracking', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.best_records': { shortName: 'Best Records', category: 'other', useful: false, description: 'Personal best records', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.report': { shortName: 'Reports', category: 'other', useful: false, description: 'Samsung Health reports', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.shm_device': { shortName: 'Device Info', category: 'other', useful: false, description: 'Connected device metadata', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.hsp.references': { shortName: 'HSP References', category: 'other', useful: false, description: 'Internal reference mapping', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.goal': { shortName: 'Goals', category: 'other', useful: false, description: 'Goal settings', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.goal_history': { shortName: 'Goal History', category: 'other', useful: false, description: 'Goal changes', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.activity.goal': { shortName: 'Activity Goal', category: 'other', useful: false, description: 'Activity goal settings', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.floor_goal': { shortName: 'Floor Goal', category: 'other', useful: false, description: 'Floor climbing goal', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.sleep_goal': { shortName: 'Sleep Goal', category: 'other', useful: false, description: 'Sleep goal settings', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.food_goal': { shortName: 'Food Goal', category: 'other', useful: false, description: 'Nutrition goal settings', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.caloric_balance_goal': { shortName: 'Caloric Balance Goal', category: 'other', useful: false, description: 'Calorie goal settings', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.food_frequent': { shortName: 'Frequent Foods', category: 'other', useful: false, description: 'Frequently logged food items', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.food_favorite': { shortName: 'Favorite Foods', category: 'other', useful: false, description: 'Saved favorite foods', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.permission': { shortName: 'Permissions', category: 'other', useful: false, description: 'App permissions', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.service_preferences': { shortName: 'Service Preferences', category: 'other', useful: false, description: 'App preferences', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.stress.base_histogram': { shortName: 'Stress Histogram Base', category: 'other', useful: false, description: 'Stress calibration data', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.stress.histogram': { shortName: 'Stress Histogram', category: 'other', useful: false, description: 'Stress distribution data', timestampColumn: '', priority: 10 },
  'com.samsung.health.oxygen_saturation.raw': { shortName: 'SpO2 Raw', category: 'other', useful: false, description: 'Raw SpO2 sensor data', timestampColumn: '', priority: 10 },
  'com.samsung.health.advanced_glycation_endproduct.raw': { shortName: 'AGE Raw', category: 'other', useful: false, description: 'Raw AGE sensor data', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.sleep_data': { shortName: 'Sleep Data (Legacy)', category: 'other', useful: false, description: 'Legacy sleep format', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.sleep_raw_data': { shortName: 'Sleep Raw Data', category: 'other', useful: false, description: 'Raw sleep sensor data', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.sleep_combined': { shortName: 'Sleep Combined', category: 'other', useful: false, description: 'Combined sleep sessions', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.calibration_blood_pressure': { shortName: 'BP Calibration', category: 'other', useful: false, description: 'Blood pressure calibration data', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.exercise.max_heart_rate': { shortName: 'Max HR Settings', category: 'other', useful: false, description: 'Max heart rate configuration', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.exercise.periodization_training_schedule': { shortName: 'Training Schedule', category: 'other', useful: false, description: 'Training program schedule', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.exercise.periodization_training_program': { shortName: 'Training Program', category: 'other', useful: false, description: 'Training program definition', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.tracker.pedometer_recommendation': { shortName: 'Pedometer Recommendation', category: 'other', useful: false, description: 'Step goal recommendations', timestampColumn: '', priority: 10 },
  'com.samsung.shealth.tracker.floors_day_summary': { shortName: 'Floors Day Summary (Tracker)', category: 'activity', useful: false, description: 'Duplicate of floors_climbed', timestampColumn: 'day_time', priority: 10 },
  'com.samsung.shealth.activity_level': { shortName: 'Activity Level', category: 'other', useful: false, description: 'Activity level classification', timestampColumn: '', priority: 10 },
};

@Injectable({ providedIn: 'root' })
export class SamsungHealthImportService {
  private supabase = inject(SupabaseService);
  private healthScoreService = inject(HealthScoreService);
  private healthEventsService = inject(HealthEventsService);
  private injector = inject(Injector);

  // State
  loading = signal(false);
  progress = signal(0);
  progressMessage = signal('');

  // Discovery results
  discoveredFiles = signal<DiscoveredFile[]>([]);
  rawDataPreview = signal<Record<string, any[]>>({});
  allColumns = signal<Record<string, string[]>>({});
  dateRange = signal<{ earliest: Date; latest: Date } | null>(null);
  totalRows = signal<Record<string, number>>({});

  // Parsed data (for import)
  parsedData = signal<Record<string, any[]>>({});

  // Error tracking
  errors = signal<string[]>([]);
  warnings = signal<string[]>([]);

  // Import state
  importProgress = signal(0);
  importMessage = signal('');

  // FIX 3: Import errors signal for visible error tracking
  importErrors = signal<string[]>([]);

  // ============ MAIN ENTRY POINT ============
  async processZipFile(file: File): Promise<void> {
    this.resetState();
    this.loading.set(true);

    try {
      this.progressMessage.set('Reading ZIP file...');
      this.progress.set(5);

      const zip = await JSZip.loadAsync(file);
      this.progress.set(15);

      const csvFiles: { path: string; zipEntry: JSZip.JSZipObject }[] = [];
      zip.forEach((relativePath: string, zipEntry: JSZip.JSZipObject) => {
        if (
          relativePath.endsWith('.csv') &&
          !relativePath.startsWith('jsons/') &&
          !relativePath.startsWith('files/') &&
          !zipEntry.dir
        ) {
          csvFiles.push({ path: relativePath, zipEntry });
        }
      });

      this.progressMessage.set(`Found ${csvFiles.length} CSV files. Analyzing...`);
      this.progress.set(20);

      const discovered: DiscoveredFile[] = [];
      const allParsed: Record<string, any[]> = {};
      const allCols: Record<string, string[]> = {};
      const allRowCounts: Record<string, number> = {};
      const allPreviews: Record<string, any[]> = {};
      const errorList: string[] = [];
      const warningList: string[] = [];

      let globalEarliest: Date | null = null;
      let globalLatest: Date | null = null;

      for (let i = 0; i < csvFiles.length; i++) {
        const { path, zipEntry } = csvFiles[i];
        const progressPct = 20 + Math.round((i / csvFiles.length) * 70);
        this.progress.set(progressPct);

        const baseName = this.extractBaseName(path);
        const knownMeta = KNOWN_FILES[baseName];

        this.progressMessage.set(`Parsing: ${knownMeta?.shortName || baseName}...`);

        try {
          const rawContent = await zipEntry.async('string');
          const fileSizeKB = Math.round(rawContent.length / 1024);

          // Skip very large files marked as not useful
          if (fileSizeKB > 10000 && knownMeta && !knownMeta.useful) {
            warningList.push(`Skipped ${knownMeta.shortName} (${fileSizeKB}KB) — too granular`);
            discovered.push({
              filename: path, shortName: knownMeta?.shortName || baseName,
              category: knownMeta?.category || 'other', rowCount: 0, columns: [],
              dateRange: null, sampleRows: [], fileSizeKB, useful: false,
              description: (knownMeta?.description || 'Unknown') + ' (Skipped — too large)',
            });
            continue;
          }

          // ======== FIXED CSV PARSING ========
          // Samsung Health CSVs have a non-standard format:
          // Row 0: metadata (table_name, version, column_count)
          // Row 1: actual column headers
          // Row 2+: data rows
          const parsed = Papa.parse(rawContent, {
            header: false,
            skipEmptyLines: true,
            dynamicTyping: false,
          });

          const rawRows = parsed.data as string[][];
          if (rawRows.length < 2) {
            warningList.push(`${path}: Only ${rawRows.length} rows, skipping`);
            continue;
          }

          // Row 0 = metadata, Row 1 = headers, Row 2+ = data
          const headerRow = rawRows[1];
          const dataRows = rawRows.slice(2);

          // Clean header names
          const columns = headerRow.map(h => (h || '').trim()).filter(h => h.length > 0);

          // Convert data rows to objects using headers
          const rows: Record<string, string>[] = [];
          for (const dataRow of dataRows) {
            const obj: Record<string, string> = {};
            let hasData = false;
            for (let ci = 0; ci < columns.length; ci++) {
              const val = (dataRow[ci] || '').trim();
              obj[columns[ci]] = val;
              if (val) hasData = true;
            }
            if (hasData) rows.push(obj);
          }

          if (parsed.errors.length > 0) {
            warningList.push(`${path}: ${parsed.errors.length} parse warnings`);
          }

          // Find timestamp column
          const timestampCandidates = [
            'start_time', 'create_time', 'day_time', 'update_time',
          ];
          let tsColumn = '';
          if (knownMeta?.timestampColumn) {
            tsColumn = columns.find(c => c === knownMeta.timestampColumn || c.endsWith(knownMeta.timestampColumn)) || '';
          }
          if (!tsColumn) {
            for (const candidate of timestampCandidates) {
              const found = columns.find(c => c === candidate || c.endsWith('.' + candidate));
              if (found) { tsColumn = found; break; }
            }
          }

          let earliest: Date | null = null;
          let latest: Date | null = null;

          if (tsColumn && rows.length > 0) {
            for (const row of rows) {
              const ts = this.parseTimestamp(row[tsColumn]);
              if (ts) {
                if (!earliest || ts < earliest) earliest = ts;
                if (!latest || ts > latest) latest = ts;
              }
            }

            if (earliest && (!globalEarliest || earliest < globalEarliest)) globalEarliest = earliest;
            if (latest && (!globalLatest || latest > globalLatest)) globalLatest = latest;
          }

          const sampleRows = rows.slice(0, 5);

          discovered.push({
            filename: path,
            shortName: knownMeta?.shortName || this.humanizeName(baseName),
            category: knownMeta?.category || 'other',
            rowCount: rows.length,
            columns,
            dateRange: earliest && latest ? {
              earliest: earliest.toISOString().split('T')[0],
              latest: latest.toISOString().split('T')[0],
            } : null,
            sampleRows,
            fileSizeKB,
            useful: knownMeta?.useful ?? rows.length > 0,
            description: knownMeta?.description || `${rows.length} rows, ${columns.length} columns`,
          });

          allParsed[path] = rows;
          allCols[path] = columns;
          allRowCounts[path] = rows.length;
          allPreviews[path] = sampleRows;
        } catch (err: any) {
          errorList.push(`Failed to parse ${path}: ${err.message}`);
        }
      }

      // Sort: useful first, then by priority
      discovered.sort((a, b) => {
        if (a.useful !== b.useful) return a.useful ? -1 : 1;
        const aPriority = KNOWN_FILES[this.extractBaseName(a.filename)]?.priority ?? 5;
        const bPriority = KNOWN_FILES[this.extractBaseName(b.filename)]?.priority ?? 5;
        return aPriority - bPriority;
      });

      this.discoveredFiles.set(discovered);
      this.parsedData.set(allParsed);
      this.allColumns.set(allCols);
      this.totalRows.set(allRowCounts);
      this.rawDataPreview.set(allPreviews);
      this.errors.set(errorList);
      this.warnings.set(warningList);

      if (globalEarliest && globalLatest) {
        this.dateRange.set({ earliest: globalEarliest, latest: globalLatest });
      }

      this.progress.set(100);
      this.progressMessage.set(`Done! Found ${discovered.length} files spanning ${this.getDateRangeText()}`);
    } catch (err: any) {
      this.errors.update(e => [...e, `ZIP processing failed: ${err.message}`]);
      this.progressMessage.set('Failed to process ZIP file');
    } finally {
      this.loading.set(false);
    }
  }

  // ============ COLUMN DIAGNOSTIC ============
  getColumnDiagnostic(): string {
    const files = this.discoveredFiles();
    let report = '=== COLUMN DIAGNOSTIC REPORT ===\n';

    for (const file of files) {
      if (!file.useful || file.rowCount === 0) continue;
      report += `\n=== ${file.shortName} (${this.extractBaseName(file.filename)}) ===\n`;
      report += `Columns (${file.columns.length}): ${file.columns.join(', ')}\n`;
      if (file.sampleRows.length > 0) {
        report += `Sample row:\n`;
        const sample = file.sampleRows[0];
        for (const [key, val] of Object.entries(sample)) {
          const v = String(val || '').substring(0, 80);
          if (v) report += `  ${key} = ${v}\n`;
        }
      }
    }

    return report;
  }

  // ============ IMPORT DATA ============
  async importData(
    profileId: string,
    dateRange: { from: Date; to: Date } | null,
    selectedFiles: Set<string>,
  ): Promise<ImportResult> {
    const result: ImportResult = { totalImported: 0, totalSkipped: 0, totalUpdated: 0, errors: [], byTable: {} };

    // FIX 3: Reset import errors at start
    this.importErrors.set([]);

    // Create import log entry
    const importLogId = await this.createImportLog(profileId);

    const parsedData = this.parsedData();
    const fileEntries = Object.entries(parsedData);

    // FIX 4: Import ordering — primary tables first, dependent tables after
    // Dependent tables like exercise.weather need exercises imported first
    const DEPENDENT_FILES = new Set([
      'com.samsung.shealth.exercise.weather',  // needs exercises imported first
    ]);

    // Sort: non-dependent files first (by priority), then dependent files
    const sortedEntries = fileEntries
      .filter(([filepath]) => {
        const baseName = this.extractBaseName(filepath);
        return selectedFiles.has(baseName);
      })
      .sort(([a], [b]) => {
        const baseA = this.extractBaseName(a);
        const baseB = this.extractBaseName(b);
        const depA = DEPENDENT_FILES.has(baseA) ? 1 : 0;
        const depB = DEPENDENT_FILES.has(baseB) ? 1 : 0;
        if (depA !== depB) return depA - depB; // non-dependent first
        const priA = KNOWN_FILES[baseA]?.priority ?? 5;
        const priB = KNOWN_FILES[baseB]?.priority ?? 5;
        return priA - priB;
      });

    let processed = 0;

    for (const [filepath, rows] of sortedEntries) {
      const baseName = this.extractBaseName(filepath);
      const meta = KNOWN_FILES[baseName];
      if (meta && !meta.useful) continue;

      processed++;
      this.importProgress.set(Math.round((processed / sortedEntries.length) * 100));
      this.importMessage.set(`Importing: ${meta?.shortName || baseName}...`);

      try {
        const filteredRows = dateRange ? this.filterByDateRange(rows, baseName, dateRange) : rows;
        if (filteredRows.length === 0) continue;

        const importRes = await this.importFileData(profileId, baseName, filteredRows, importLogId);
        result.totalImported += importRes.imported;
        result.totalSkipped += importRes.skipped;
        result.totalUpdated += importRes.updated;
        if (importRes.imported > 0 || importRes.skipped > 0 || importRes.updated > 0) {
          result.byTable[baseName] = importRes;
        }
      } catch (err: any) {
        result.errors.push(`${meta?.shortName || baseName}: ${err.message}`);
      }
    }

    // Merge import errors into result
    if (this.importErrors().length > 0) {
      result.errors.push(...this.importErrors());
    }

    // Update import log
    await this.updateImportLog(importLogId, result);
    this.importProgress.set(100);
    this.importMessage.set('Import complete!');

    // Trigger health score recomputation after successful import
    if (result.totalImported > 0) {
      this.healthScoreService.computeScore(profileId).catch(err =>
        console.warn('[SamsungImport] Health score recomputation failed:', err)
      );

      // Create timeline event (fire-and-forget)
      const tableCount = Object.keys(result.byTable).length;
      this.healthEventsService.createEvent({
        event_type: 'samsung_import',
        title: `Samsung Health data imported — ${result.totalImported} rows from ${tableCount} categories`,
        category: 'wearable',
        severity: 'info',
        structured_data: {
          total_imported: result.totalImported,
          total_skipped: result.totalSkipped,
          total_updated: result.totalUpdated,
          tables: Object.keys(result.byTable),
        },
      }).catch(err => console.warn('[SamsungImport] Timeline event failed:', err));

      // Trigger gamification refresh (fire-and-forget, lazy import)
      import('./gamification.service').then(m => {
        this.injector.get(m.GamificationService).refresh();
      }).catch(() => {});
    }

    return result;
  }

  private async createImportLog(profileId: string): Promise<string> {
    const range = this.dateRange();
    const { data, error } = await this.supabase.from('samsung_import_log').insert({
      profile_id: profileId,
      date_range_start: range?.earliest.toISOString().split('T')[0] || null,
      date_range_end: range?.latest.toISOString().split('T')[0] || null,
      status: 'processing',
    }).select('id').single();
    if (error) {
      console.error('Failed to create import log:', error);
      return 'unknown';
    }
    return data.id;
  }

  private async updateImportLog(importLogId: string, result: ImportResult): Promise<void> {
    if (importLogId === 'unknown') return;
    await this.supabase.from('samsung_import_log').update({
      rows_imported: result.totalImported,
      rows_skipped: result.totalSkipped,
      rows_updated: result.totalUpdated,
      files_processed: Object.keys(result.byTable).length,
      errors: result.errors.length > 0 ? result.errors : null,
      status: result.errors.length > 0 && result.totalImported === 0 ? 'failed' : 'completed',
    }).eq('id', importLogId);
  }

  // Route data to the correct table
  private async importFileData(
    profileId: string, baseName: string, rows: Record<string, string>[], importLogId: string,
  ): Promise<{ imported: number; skipped: number; updated: number }> {

    // DEBUG: Log columns for first row
    if (rows.length > 0) {
      console.log(`[Samsung Import] ${baseName} columns:`, Object.keys(rows[0]));
      console.log(`[Samsung Import] ${baseName} sample:`, rows[0]);
    }

    switch (baseName) {
      case 'com.samsung.shealth.step_daily_trend':
      case 'com.samsung.shealth.activity.day_summary':
      case 'com.samsung.shealth.tracker.pedometer_day_summary':
      case 'com.samsung.shealth.stand_day_summary':
      case 'com.samsung.shealth.calories_burned.details':
        return this.importDailyActivity(profileId, baseName, rows, importLogId);
      case 'com.samsung.shealth.sleep':
        return this.importSleep(profileId, rows, importLogId);
      case 'com.samsung.health.sleep_stage':
        return this.importSleepStages(profileId, rows, importLogId);
      case 'com.samsung.shealth.exercise':
        return this.importExercises(profileId, rows, importLogId);
      case 'com.samsung.health.weight':
        return this.importBodyMetrics(profileId, rows, importLogId, 'weight');
      case 'com.samsung.health.height':
        return this.importBodyMetrics(profileId, rows, importLogId, 'height');
      case 'com.samsung.health.body_fat':
        return this.importBodyMetrics(profileId, rows, importLogId, 'body_fat');
      case 'com.samsung.shealth.blood_pressure':
      case 'com.samsung.health.blood_pressure':
        return this.importBloodPressure(profileId, rows, importLogId);
      case 'com.samsung.shealth.mean_arterial_pressure':
        return this.importMeanArterialPressure(profileId, rows, importLogId);
      case 'com.samsung.shealth.stress':
        return this.importStress(profileId, rows, importLogId);
      case 'com.samsung.shealth.tracker.oxygen_saturation':
      case 'com.samsung.health.oxygen_saturation':
        return this.importSpO2(profileId, rows, importLogId);
      case 'com.samsung.health.hrv':
        return this.importHRV(profileId, rows, importLogId);
      case 'com.samsung.health.respiratory_rate':
        return this.importRespiratoryRate(profileId, rows, importLogId);
      case 'com.samsung.health.skin_temperature':
        return this.importSkinTemperature(profileId, rows, importLogId);
      case 'com.samsung.health.ecg':
        return this.importECG(profileId, rows, importLogId);
      case 'com.samsung.health.advanced_glycation_endproduct':
        return this.importAGE(profileId, rows, importLogId);
      case 'com.samsung.shealth.vitality_score':
        return this.importVitalityScore(profileId, rows, importLogId);
      case 'com.samsung.health.food_intake':
      case 'com.samsung.health.water_intake':
      case 'com.samsung.health.caffeine_intake':
      case 'com.samsung.health.nutrition':
        return this.importNutrition(profileId, baseName, rows, importLogId);
      case 'com.samsung.health.antioxidant':
        return this.importAntioxidant(profileId, rows, importLogId);
      case 'com.samsung.shealth.alerted_heart_rate':
      case 'com.samsung.shealth.alerted_stress':
        return this.importAlerts(profileId, baseName, rows, importLogId);
      case 'com.samsung.health.floors_climbed':
        return this.importFloorsClimbed(profileId, rows, importLogId);
      case 'com.samsung.shealth.sleep_snoring':
        return this.importSleepSnoring(profileId, rows, importLogId);
      case 'com.samsung.shealth.exercise.weather':
        return this.importExerciseWeather(profileId, rows, importLogId);
      case 'com.samsung.health.blood_glucose':
      case 'com.samsung.shealth.blood_glucose':
        return this.importBloodGlucose(profileId, rows, importLogId);
      default:
        console.log(`[Samsung Import] No handler for: ${baseName}`);
        return { imported: 0, skipped: rows.length, updated: 0 };
    }
  }

  // ============ FLEXIBLE COLUMN ACCESS HELPERS ============
  // Samsung CSV columns may be prefixed with full qualified names like:
  //   "com.samsung.health.weight.start_time" instead of just "start_time"
  // These helpers try exact match first, then suffix match.

  private getVal(row: Record<string, string>, ...columnNames: string[]): string | null {
    // 1. Exact match (highest priority)
    for (const col of columnNames) {
      if (row[col] !== undefined && row[col] !== null && row[col] !== '') return row[col];
    }

    // 2. Suffix match — handles "com.samsung.health.blood_pressure.systolic" when looking for "systolic"
    const keys = Object.keys(row);
    for (const col of columnNames) {
      for (const key of keys) {
        if (key !== col && (key.endsWith('.' + col) || key.endsWith('_' + col))) {
          if (row[key] !== undefined && row[key] !== null && row[key] !== '') {
            return row[key];
          }
        }
      }
    }

    return null;
  }

  private getNum(row: Record<string, string>, ...columnNames: string[]): number | null {
    const val = this.getVal(row, ...columnNames);
    if (!val) return null;
    const n = parseFloat(val);
    return isNaN(n) ? null : n;
  }

  private getInt(row: Record<string, string>, ...columnNames: string[]): number | null {
    const val = this.getVal(row, ...columnNames);
    if (!val) return null;
    const n = parseInt(val, 10);
    return isNaN(n) ? null : n;
  }

  /**
   * Extract timestamp from a row, trying multiple column names.
   * Samsung uses TWO formats:
   * 1. Epoch milliseconds (in day_time columns for some files): "1506124800000"
   * 2. DateTime strings (in start_time/create_time): "2017-09-23 04:13:35.803"
   *
   * Returns epoch milliseconds (number) or null.
   */
  private getTs(row: Record<string, string>, ...columnNames: string[]): number | null {
    const rawVal = this.getVal(row, ...columnNames);
    if (!rawVal || rawVal.trim() === '') return null;

    const val = rawVal.trim();

    // Try 1: Pure numeric — epoch milliseconds or seconds
    const num = Number(val);
    if (!isNaN(num)) {
      if (num > 1_000_000_000_000 && num < 3_000_000_000_000) {
        return num; // Already ms epoch
      }
      if (num > 1_000_000_000 && num < 3_000_000_000) {
        return num * 1000; // Seconds → ms
      }
    }

    // Try 2: DateTime string — "2017-09-23 04:13:35.803" or "2017-09-23 22:30:00.000"
    // Samsung stores these WITHOUT timezone info in the string itself.
    // The timezone is in a separate "time_offset" column (e.g., "UTC+0530").
    if (/^\d{4}-\d{2}-\d{2}/.test(val)) {
      // Get timezone offset from the row
      const tzOffset = this.getVal(row, 'time_offset');

      // Convert "UTC+0530" → "+05:30" for ISO format
      let isoTz = '+05:30'; // Default to IST if no timezone found (user is in India)
      if (tzOffset) {
        const tzMatch = tzOffset.match(/UTC([+-])(\d{2})(\d{2})/);
        if (tzMatch) {
          isoTz = `${tzMatch[1]}${tzMatch[2]}:${tzMatch[3]}`;
        }
      }

      // Replace space with T and append timezone → valid ISO 8601
      // "2017-09-23 04:13:35.803" → "2017-09-23T04:13:35.803+05:30"
      const isoString = val.replace(' ', 'T') + isoTz;
      const date = new Date(isoString);

      if (!isNaN(date.getTime())) {
        return date.getTime();
      }

      // Fallback: try without timezone (will be interpreted as local)
      const fallbackDate = new Date(val.replace(' ', 'T'));
      if (!isNaN(fallbackDate.getTime())) {
        return fallbackDate.getTime();
      }
    }

    // Try 3: Any other parseable date format
    const lastResort = new Date(val);
    if (!isNaN(lastResort.getTime())) {
      return lastResort.getTime();
    }

    return null;
  }

  /** Convert epoch ms to ISO timestamptz string for Supabase */
  private tsToIso(ms: number): string {
    return new Date(ms).toISOString();
  }

  /**
   * Extract day_date from a row. Samsung uses TWO formats for day_time:
   * 1. Epoch ms: "1506124800000" — Samsung stores local midnight as epoch
   * 2. DateTime string: "2025-02-04 00:00:00.000" — extract date directly
   */
  private getDayDate(row: Record<string, string>, ...columnNames: string[]): string | null {
    // First try to get raw value to check if it's a datetime string
    const rawVal = this.getVal(row, ...columnNames);
    if (!rawVal || rawVal.trim() === '') return null;

    const val = rawVal.trim();

    // If datetime string, extract date directly from string (most reliable)
    if (/^\d{4}-\d{2}-\d{2}/.test(val)) {
      return val.substring(0, 10);
    }

    // Otherwise try parsing as epoch ms
    const num = Number(val);
    if (!isNaN(num) && num > 1_000_000_000_000) {
      // Samsung stores local midnight as UTC epoch for day_time
      // So UTC date extraction gives the correct local date
      return new Date(num).toISOString().split('T')[0];
    }
    if (!isNaN(num) && num > 1_000_000_000 && num < 3_000_000_000) {
      return new Date(num * 1000).toISOString().split('T')[0];
    }

    return null;
  }

  private clean(obj: any): any {
    const result: any = {};
    for (const [k, v] of Object.entries(obj)) {
      if (v !== null && v !== undefined) result[k] = v;
    }
    return result;
  }

  private getExerciseTypeName(code: number | string): string {
    const numCode = typeof code === 'string' ? parseInt(code, 10) : code;
    if (isNaN(numCode)) return `Exercise (${code})`;
    return SAMSUNG_EXERCISE_TYPES[numCode] || `Exercise (${numCode})`;
  }

  // ============ IMPORT METHODS ============

  private async importDailyActivity(profileId: string, baseName: string, rows: Record<string, string>[], importLogId: string) {
    return this.batchUpsert(rows, 'samsung_daily_activity', 'profile_id,day_date', (row) => {
      const dayDate = this.getDayDate(row, 'day_time', 'create_time', 'start_time', 'update_time');
      if (!dayDate) return null;

      const dayTs = this.getTs(row, 'day_time', 'create_time', 'start_time', 'update_time');

      const rec: any = {
        profile_id: profileId,
        day_date: dayDate,
        raw_day_timestamp: dayTs,
        source_pkg: baseName,
        import_id: importLogId,
        updated_at: new Date().toISOString(),
      };

      if (baseName.includes('step_daily_trend')) {
        // step_daily_trend: count, speed, distance, calorie, day_time (EPOCH MS), create_time
        rec.step_count = this.getInt(row, 'count', 'step_count', 'total_count');
        rec.step_calorie = this.getNum(row, 'calorie', 'calories', 'total_calorie');
        rec.step_distance = this.getNum(row, 'distance', 'total_distance');
        rec.step_speed = this.getNum(row, 'speed', 'avg_speed', 'mean_speed');
      } else if (baseName.includes('pedometer_day_summary')) {
        // pedometer_day_summary: step_count, walk_step_count, run_step_count, active_time, distance, calorie, day_time (EPOCH MS)
        rec.step_count = this.getInt(row, 'step_count', 'count', 'total_step_count');
        rec.walk_step_count = this.getInt(row, 'walk_step_count', 'walk_count');
        rec.run_step_count = this.getInt(row, 'run_step_count', 'run_count');
        rec.active_time = this.getInt(row, 'active_time'); // milliseconds
      } else if (baseName.includes('activity.day_summary')) {
        // activity.day_summary: step_count, exercise_time, active_time, calorie, distance, floor_count, day_time (DATETIME STRING!)
        rec.step_count = this.getInt(row, 'step_count');
        rec.exercise_time = this.getInt(row, 'exercise_time');
        rec.active_time = this.getInt(row, 'active_time');
        rec.total_calorie = this.getNum(row, 'calorie', 'total_calorie');
        const floorFloat = this.getNum(row, 'floor_count');
        rec.floors_climbed = floorFloat != null ? Math.round(floorFloat) : null;
      } else if (baseName.includes('stand_day_summary')) {
        // stand_day_summary: stand_time, day_time (EPOCH MS)
        rec.stand_time = this.getInt(row, 'stand_time', 'stand_count');
      } else if (baseName.includes('calories_burned')) {
        // calories_burned.details: com.samsung.shealth.calories_burned.active_calorie, .rest_calorie, .day_time (EPOCH MS)
        rec.active_calorie = this.getNum(row, 'active_calorie', 'active_calories');
        rec.exercise_calorie = this.getNum(row, 'exercise_calories', 'total_exercise_calories');
        const rest = this.getNum(row, 'rest_calorie', 'rest_calories');
        const active = rec.active_calorie;
        if (rest != null && active != null) {
          rec.total_calorie = Math.round((rest + active) * 10) / 10;
        }
      }
      return this.clean(rec);
    });
  }

  private async importSleep(profileId: string, rows: Record<string, string>[], importLogId: string) {
    return this.batchUpsert(rows, 'samsung_sleep', 'profile_id,source_timestamp', (row) => {
      const startTs = this.getTs(row, 'start_time', 'create_time');
      if (!startTs) return null;
      const endTs = this.getTs(row, 'end_time');

      // Duration: Samsung stores in milliseconds
      const sleepDurationMs = this.getNum(row, 'sleep_duration');
      const totalRemMs = this.getNum(row, 'total_rem_duration');
      const totalLightMs = this.getNum(row, 'total_light_duration');

      return this.clean({
        profile_id: profileId,
        start_time: this.tsToIso(startTs),
        end_time: endTs ? this.tsToIso(endTs) : null,
        duration_minutes: endTs ? Math.round((endTs - startTs) / 60000) : null,
        efficiency: this.getNum(row, 'efficiency'),
        original_efficiency: this.getNum(row, 'original_efficiency'),
        sleep_score: this.getInt(row, 'sleep_score'),
        // Samsung stores durations in milliseconds — convert to minutes
        total_sleep_time: sleepDurationMs != null ? Math.round(sleepDurationMs / 60000) : null,
        rem_sleep_time: totalRemMs != null ? Math.round(totalRemMs / 60000) : null,
        light_sleep_time: totalLightMs != null ? Math.round(totalLightMs / 60000) : null,
        mental_recovery: this.getNum(row, 'mental_recovery'),
        physical_recovery: this.getNum(row, 'physical_recovery'),
        wake_score: this.getNum(row, 'wake_score'),
        quality: this.getInt(row, 'quality'),
        samsung_data_uuid: this.getVal(row, 'datauuid'),
        source_timestamp: startTs,
        source_device: this.getVal(row, 'deviceuuid'),
        import_id: importLogId,
      });
    });
  }

  private async importSleepStages(profileId: string, rows: Record<string, string>[], importLogId: string) {
    return this.batchUpsert(rows, 'samsung_sleep_stages', 'profile_id,source_timestamp', (row) => {
      const startTs = this.getTs(row, 'start_time', 'create_time');
      if (!startTs) return null;
      const endTs = this.getTs(row, 'end_time');
      return this.clean({
        profile_id: profileId,
        stage: this.getVal(row, 'stage', 'sleep_stage', 'type'),
        start_time: this.tsToIso(startTs),
        end_time: endTs ? this.tsToIso(endTs) : null,
        duration_seconds: endTs ? Math.round((endTs - startTs) / 1000) : null,
        source_timestamp: startTs,
        import_id: importLogId,
      });
    });
  }

  private async importExercises(profileId: string, rows: Record<string, string>[], importLogId: string) {
    return this.batchUpsert(rows, 'samsung_exercises', 'profile_id,source_timestamp', (row) => {
      const startTs = this.getTs(row, 'start_time', 'create_time');
      if (!startTs) return null;
      const endTs = this.getTs(row, 'end_time');

      const exTypeVal = this.getVal(row, 'exercise_type', 'type', 'activity_type');
      const exType = exTypeVal ? parseInt(exTypeVal, 10) : null;

      // Duration is in MILLISECONDS from Samsung
      const durationMs = this.getNum(row, 'duration', 'total_time');

      return this.clean({
        profile_id: profileId,
        start_time: this.tsToIso(startTs),
        end_time: endTs ? this.tsToIso(endTs) : null,
        duration_minutes: durationMs ? Math.round(durationMs / 60000) :
          (endTs ? Math.round((endTs - startTs) / 60000) : null),
        exercise_type: exType,
        exercise_type_name: exType != null && !isNaN(exType) ? this.getExerciseTypeName(exType) : null,
        calorie: this.getNum(row, 'calorie'),
        total_calorie: this.getNum(row, 'total_calorie'),
        distance: this.getNum(row, 'distance'),
        max_speed: this.getNum(row, 'max_speed'),
        mean_speed: this.getNum(row, 'mean_speed', 'avg_speed', 'speed'),
        min_heart_rate: this.getInt(row, 'min_heart_rate'),
        max_heart_rate: this.getInt(row, 'max_heart_rate'),
        mean_heart_rate: this.getInt(row, 'mean_heart_rate'),
        start_latitude: this.getNum(row, 'start_latitude'),
        start_longitude: this.getNum(row, 'start_longitude'),
        completion_status: this.getInt(row, 'completion_status'),
        samsung_data_uuid: this.getVal(row, 'datauuid'),
        source_timestamp: startTs,
        source_device: this.getVal(row, 'deviceuuid'),
        import_id: importLogId,
      });
    });
  }

  private async importBodyMetrics(profileId: string, rows: Record<string, string>[], importLogId: string, sourceType: string) {
    return this.batchUpsert(rows, 'samsung_body_metrics', 'profile_id,source_timestamp,source_type', (row) => {
      const ts = this.getTs(row, 'start_time', 'create_time', 'update_time');
      if (!ts) return null;
      const rec: any = {
        profile_id: profileId,
        recorded_at: this.tsToIso(ts),
        source_timestamp: ts,
        source_type: sourceType,
        source_device: this.getVal(row, 'deviceuuid'),
        import_id: importLogId,
      };
      if (sourceType === 'weight') {
        const weightKg = this.getNum(row, 'weight');
        const heightCm = this.getNum(row, 'height');
        rec.weight_kg = weightKg;
        rec.body_fat_mass = this.getNum(row, 'body_fat_mass');
        rec.body_fat_percent = this.getNum(row, 'body_fat');
        rec.muscle_mass = this.getNum(row, 'muscle_mass');
        rec.skeletal_muscle_mass = this.getNum(row, 'skeletal_muscle_mass', 'skeletal_muscle');
        rec.height_cm = heightCm;
        // Calculate BMI
        if (weightKg && heightCm && heightCm > 0) {
          rec.bmi = Math.round((weightKg / Math.pow(heightCm / 100, 2)) * 10) / 10;
        }
      } else if (sourceType === 'height') {
        rec.height_cm = this.getNum(row, 'height');
      } else if (sourceType === 'body_fat') {
        rec.body_fat_percent = this.getNum(row, 'body_fat', 'body_fat_percent', 'fat_percent', 'value');
        rec.body_fat_mass = this.getNum(row, 'body_fat_mass', 'fat_mass');
        rec.muscle_mass = this.getNum(row, 'muscle_mass');
        rec.skeletal_muscle_mass = this.getNum(row, 'skeletal_muscle', 'skeletal_muscle_mass');
      }
      return this.clean(rec);
    });
  }

  private async importBloodPressure(profileId: string, rows: Record<string, string>[], importLogId: string) {
    return this.batchUpsert(rows, 'samsung_blood_pressure', 'profile_id,source_timestamp', (row) => {
      const ts = this.getTs(row, 'start_time', 'create_time');
      if (!ts) return null;
      return this.clean({
        profile_id: profileId,
        recorded_at: this.tsToIso(ts),
        systolic: this.getInt(row, 'systolic'),
        diastolic: this.getInt(row, 'diastolic'),
        pulse: this.getInt(row, 'pulse'),
        mean_arterial_pressure: this.getNum(row, 'mean'),
        source_timestamp: ts,
        source_device: this.getVal(row, 'deviceuuid'),
        import_id: importLogId,
      });
    });
  }

  private async importMeanArterialPressure(profileId: string, rows: Record<string, string>[], importLogId: string) {
    return this.batchUpsert(rows, 'samsung_blood_pressure', 'profile_id,source_timestamp', (row) => {
      const ts = this.getTs(row, 'start_time', 'create_time');
      if (!ts) return null;
      return this.clean({
        profile_id: profileId,
        recorded_at: this.tsToIso(ts),
        mean_arterial_pressure: this.getNum(row, 'measurement'),
        source_timestamp: ts,
        source_device: this.getVal(row, 'deviceuuid'),
        import_id: importLogId,
      });
    });
  }

  private async importStress(profileId: string, rows: Record<string, string>[], importLogId: string) {
    return this.batchUpsert(rows, 'samsung_stress', 'profile_id,source_timestamp', (row) => {
      const ts = this.getTs(row, 'start_time', 'create_time', 'update_time');
      if (!ts) return null;
      return this.clean({
        profile_id: profileId,
        recorded_at: this.tsToIso(ts),
        score: this.getInt(row, 'score', 'max'),
        min_score: this.getInt(row, 'min'),
        max_score: this.getInt(row, 'max'),
        reading_type: 'point',
        source_timestamp: ts,
        source_device: this.getVal(row, 'deviceuuid'),
        import_id: importLogId,
      });
    });
  }

  private async importSpO2(profileId: string, rows: Record<string, string>[], importLogId: string) {
    return this.batchUpsert(rows, 'samsung_spo2', 'profile_id,source_timestamp', (row) => {
      const ts = this.getTs(row, 'start_time', 'create_time');
      if (!ts) return null;
      return this.clean({
        profile_id: profileId,
        recorded_at: this.tsToIso(ts),
        spo2_percent: this.getNum(row, 'spo2'),
        source_timestamp: ts,
        source_device: this.getVal(row, 'deviceuuid'),
        import_id: importLogId,
      });
    });
  }

  private async importHRV(profileId: string, rows: Record<string, string>[], importLogId: string) {
    return this.batchUpsert(rows, 'samsung_hrv', 'profile_id,source_timestamp', (row) => {
      const ts = this.getTs(row, 'start_time', 'create_time');
      if (!ts) return null;
      // binning_data is a FILENAME reference like "71920ba2-...binning_data.json", NOT actual JSON
      // We store just the filename reference — can't parse JSON files from CSV
      const binningData = this.getVal(row, 'binning_data');
      return this.clean({
        profile_id: profileId,
        recorded_at: this.tsToIso(ts),
        raw_binning_data: binningData,
        // HRV values would be inside the referenced JSON file, not in the CSV columns
        source_timestamp: ts,
        source_device: this.getVal(row, 'deviceuuid'),
        import_id: importLogId,
      });
    });
  }

  private async importRespiratoryRate(profileId: string, rows: Record<string, string>[], importLogId: string) {
    return this.batchUpsert(rows, 'samsung_respiratory_rate', 'profile_id,source_timestamp', (row) => {
      const ts = this.getTs(row, 'start_time', 'create_time');
      if (!ts) return null;
      return this.clean({
        profile_id: profileId,
        recorded_at: this.tsToIso(ts),
        rate_avg: this.getNum(row, 'average', 'respiratory_rate', 'rate', 'value'),
        rate_min: this.getNum(row, 'lower_limit', 'min'),
        rate_max: this.getNum(row, 'upper_limit', 'max'),
        source_timestamp: ts,
        source_device: this.getVal(row, 'deviceuuid'),
        import_id: importLogId,
      });
    });
  }

  private async importSkinTemperature(profileId: string, rows: Record<string, string>[], importLogId: string) {
    return this.batchUpsert(rows, 'samsung_skin_temperature', 'profile_id,source_timestamp', (row) => {
      const ts = this.getTs(row, 'start_time', 'create_time');
      if (!ts) return null;
      const temp = this.getNum(row, 'temperature', 'value', 'skin_temperature');
      const base = this.getNum(row, 'baseline');
      return this.clean({
        profile_id: profileId,
        recorded_at: this.tsToIso(ts),
        temperature: temp,
        baseline: base,
        deviation: temp != null && base != null ? Math.round((temp - base) * 100) / 100 : null,
        source_timestamp: ts,
        source_device: this.getVal(row, 'deviceuuid'),
        import_id: importLogId,
      });
    });
  }

  private async importECG(profileId: string, rows: Record<string, string>[], importLogId: string) {
    return this.batchUpsert(rows, 'samsung_ecg', 'profile_id,source_timestamp', (row) => {
      const ts = this.getTs(row, 'start_time', 'create_time');
      if (!ts) return null;
      return this.clean({
        profile_id: profileId,
        recorded_at: this.tsToIso(ts),
        mean_heart_rate: this.getInt(row, 'mean_heart_rate'),
        min_heart_rate: this.getInt(row, 'min_heart_rate'),
        max_heart_rate: this.getInt(row, 'max_heart_rate'),
        sample_frequency: this.getInt(row, 'sample_frequency'),
        classification: this.getVal(row, 'classification'),
        source_timestamp: ts,
        source_device: this.getVal(row, 'deviceuuid'),
        import_id: importLogId,
      });
    });
  }

  private async importAGE(profileId: string, rows: Record<string, string>[], importLogId: string) {
    return this.batchUpsert(rows, 'samsung_age_index', 'profile_id,source_timestamp', (row) => {
      const ts = this.getTs(row, 'start_time', 'day_time', 'create_time', 'update_time');
      if (!ts) return null;
      return this.clean({
        profile_id: profileId,
        recorded_at: this.tsToIso(ts),
        score: this.getNum(row, 'score', 'age_index', 'value'),
        percent: this.getNum(row, 'percent'),
        measurement_result: this.getVal(row, 'measurement_result'),
        level_boundary: this.getVal(row, 'level_boundary'),
        source_timestamp: ts,
        source_device: this.getVal(row, 'deviceuuid'),
        import_id: importLogId,
      });
    });
  }

  private async importVitalityScore(profileId: string, rows: Record<string, string>[], importLogId: string) {
    return this.batchUpsert(rows, 'samsung_vitality_score', 'profile_id,day_date', (row) => {
      // day_time is a DATETIME STRING like "2024-07-24 00:00:00.000", NOT epoch ms!
      const dayDate = this.getDayDate(row, 'day_time', 'create_time', 'start_time');
      if (!dayDate) return null;

      const ts = this.getTs(row, 'day_time', 'create_time', 'start_time');

      return this.clean({
        profile_id: profileId,
        day_date: dayDate,
        vitality_score: this.getInt(row, 'total_score', 'vitality_score', 'score'),
        activity_score: this.getInt(row, 'activity_score'),
        activity_level: this.getVal(row, 'activity_level'),
        sleep_score: this.getInt(row, 'sleep_score'),
        hr_score: this.getInt(row, 'shr_score'),  // Samsung calls it "shr_score" (stable heart rate)
        // Store rich data in JSONB
        raw_data: JSON.stringify(this.clean({
          shrv_score: this.getNum(row, 'shrv_score'),
          sleep_balance: this.getNum(row, 'sleep_balance'),
          activity_balance: this.getNum(row, 'activity_balance'),
          sleep_regularity: this.getNum(row, 'sleep_regularity'),
          mvpa_time: this.getNum(row, 'mvpa_time'),
          mvpa_impulse: this.getNum(row, 'mvpa_impulse'),
          sleep_duration: this.getNum(row, 'sleep_duration'),
          active_time: this.getNum(row, 'active_time'),
        })),
        source_timestamp: ts,
        source_device: this.getVal(row, 'deviceuuid'),
        import_id: importLogId,
      });
    });
  }

  private async importNutrition(profileId: string, baseName: string, rows: Record<string, string>[], importLogId: string) {
    let entryType: string;
    if (baseName.includes('water')) entryType = 'water';
    else if (baseName.includes('caffeine')) entryType = 'caffeine';
    else if (baseName === 'com.samsung.health.nutrition') entryType = 'nutrition';
    else entryType = 'food';

    return this.batchUpsert(rows, 'samsung_nutrition', 'profile_id,source_timestamp,entry_type', (row) => {
      const ts = this.getTs(row, 'start_time', 'create_time', 'update_time');
      if (!ts) return null;
      const rec: any = {
        profile_id: profileId,
        recorded_at: this.tsToIso(ts),
        entry_type: entryType,
        source_timestamp: ts,
        import_id: importLogId,
      };

      if (entryType === 'food') {
        rec.food_name = this.getVal(row, 'name', 'food_name', 'title');
        rec.meal_type = this.getVal(row, 'meal_type');
        rec.calorie = this.getNum(row, 'calorie');
        rec.amount = this.getNum(row, 'amount');
        rec.unit = this.getVal(row, 'unit');
        rec.protein_g = this.getNum(row, 'protein');
        rec.carbs_g = this.getNum(row, 'carbohydrate', 'total_carbohydrate');
        rec.fat_g = this.getNum(row, 'total_fat', 'fat');
        rec.fiber_g = this.getNum(row, 'dietary_fiber', 'fiber');
        rec.sodium_mg = this.getNum(row, 'sodium');
      } else if (entryType === 'nutrition') {
        // Detailed nutrition with vitamins
        rec.food_name = this.getVal(row, 'title', 'name');
        rec.meal_type = this.getVal(row, 'meal_type');
        rec.calorie = this.getNum(row, 'calorie');
        rec.protein_g = this.getNum(row, 'protein');
        rec.carbs_g = this.getNum(row, 'carbohydrate');
        rec.fat_g = this.getNum(row, 'total_fat');
        rec.fiber_g = this.getNum(row, 'dietary_fiber');
        rec.sodium_mg = this.getNum(row, 'sodium');
        // Store vitamins/minerals in a JSON field
        rec.vitamins = JSON.stringify(this.clean({
          vitamin_a: this.getNum(row, 'vitamin_a'),
          vitamin_c: this.getNum(row, 'vitamin_c'),
          vitamin_d: this.getNum(row, 'vitamin_d'),
          vitamin_e: this.getNum(row, 'vitamin_e'),
          vitamin_k: this.getNum(row, 'vitamin_k'),
          vitamin_b6: this.getNum(row, 'vitamin_b6'),
          vitamin_b12: this.getNum(row, 'vitamin_b12'),
          calcium: this.getNum(row, 'calcium'),
          iron: this.getNum(row, 'iron'),
          potassium: this.getNum(row, 'potassium'),
          magnesium: this.getNum(row, 'magnesium'),
          zinc: this.getNum(row, 'zinc'),
          cholesterol: this.getNum(row, 'cholesterol'),
          sugar: this.getNum(row, 'sugar'),
          saturated_fat: this.getNum(row, 'saturated_fat'),
          trans_fat: this.getNum(row, 'trans_fat'),
        }));
        // Re-type as food for storage
        rec.entry_type = 'food';
      } else if (entryType === 'water') {
        rec.water_ml = this.getNum(row, 'amount', 'unit_amount');
      } else if (entryType === 'caffeine') {
        rec.calorie = this.getNum(row, 'amount', 'caffeine_amount');
      }
      return this.clean(rec);
    });
  }

  private async importAntioxidant(profileId: string, rows: Record<string, string>[], importLogId: string) {
    return this.batchUpsert(rows, 'samsung_antioxidant', 'profile_id,source_timestamp', (row) => {
      const ts = this.getTs(row, 'start_time', 'create_time', 'update_time');
      if (!ts) return null;
      return this.clean({
        profile_id: profileId,
        recorded_at: this.tsToIso(ts),
        antioxidant_level: this.getNum(row, 'antioxidant', 'antioxidant_level', 'value', 'score'),
        source_timestamp: ts,
        source_device: this.getVal(row, 'deviceuuid'),
        import_id: importLogId,
      });
    });
  }

  private async importAlerts(profileId: string, baseName: string, rows: Record<string, string>[], importLogId: string) {
    const alertType = baseName.includes('heart_rate') ? 'high_heart_rate' : 'high_stress';
    return this.batchUpsert(rows, 'samsung_health_alerts', 'profile_id,source_timestamp,alert_type', (row) => {
      const ts = this.getTs(row, 'start_time', 'create_time', 'update_time');
      if (!ts) return null;
      return this.clean({
        profile_id: profileId,
        recorded_at: this.tsToIso(ts),
        alert_type: alertType,
        threshold: this.getNum(row, 'threshold'),
        value: this.getNum(row, 'heart_rate', 'value', 'score'),
        source_timestamp: ts,
        source_device: this.getVal(row, 'deviceuuid'),
        import_id: importLogId,
      });
    });
  }

  private async importFloorsClimbed(profileId: string, rows: Record<string, string>[], importLogId: string) {
    // Floors climbed is per-event. Aggregate into daily_activity by day.
    const floorsPerDay: Record<string, number> = {};

    for (const row of rows) {
      const ts = this.getTs(row, 'start_time', 'create_time');
      if (!ts) continue;
      const dayDate = new Date(ts).toISOString().split('T')[0];
      const floor = this.getNum(row, 'floor');
      if (floor == null) continue;
      if (!floorsPerDay[dayDate]) floorsPerDay[dayDate] = 0;
      floorsPerDay[dayDate] += Math.round(floor);
    }

    // Build records — already aggregated by day so no duplicates possible
    const records = Object.entries(floorsPerDay).map(([dayDate, floors]) => this.clean({
      profile_id: profileId,
      day_date: dayDate,
      floors_climbed: floors,
      source_pkg: 'com.samsung.health.floors_climbed',
      import_id: importLogId,
      updated_at: new Date().toISOString(),
    }));

    if (records.length === 0) return { imported: 0, skipped: rows.length, updated: 0 };

    let imported = 0, skipped = 0;
    const BATCH = 200;
    for (let i = 0; i < records.length; i += BATCH) {
      const batch = records.slice(i, i + BATCH);
      const { error } = await this.supabase.from('samsung_daily_activity')
        .upsert(batch, { onConflict: 'profile_id,day_date', ignoreDuplicates: false });
      if (error) {
        console.error('[Samsung] floors_climbed upsert error:', error);
        this.importErrors.update(errs => [...errs,
          `floors_climbed: ${error.message} (code: ${error.code || 'N/A'})`
        ]);
        skipped += batch.length;
      } else {
        imported += batch.length;
      }
    }
    return { imported, skipped, updated: 0 };
  }

  private async importSleepSnoring(profileId: string, rows: Record<string, string>[], importLogId: string) {
    // Sleep snoring — individual episodes. We store each as a record.
    // In the future, aggregate per-night snoring duration into samsung_sleep.
    // For now, just count them as imported (there's no dedicated table, skip gracefully).
    let counted = 0;
    for (const row of rows) {
      const ts = this.getTs(row, 'start_time');
      if (ts) counted++;
    }
    console.log(`[Samsung Import] sleep_snoring: ${counted} episodes found (no dedicated table, skipping)`);
    return { imported: 0, skipped: rows.length, updated: 0 };
  }

  private async importExerciseWeather(profileId: string, rows: Record<string, string>[], importLogId: string) {
    // Exercise weather — no dedicated columns in samsung_exercises table yet.
    // Skip gracefully. When weather columns are added via migration, this can be wired up.
    console.log(`[Samsung Import] exercise.weather: ${rows.length} rows found (no weather columns in exercises table, skipping)`);
    return { imported: 0, skipped: rows.length, updated: 0 };
  }

  private async importBloodGlucose(profileId: string, rows: Record<string, string>[], importLogId: string) {
    // Blood glucose — no dedicated table yet. Log gracefully and skip.
    // Data is rare (usually 0-1 rows). When a table is added, this will be wired up.
    console.log(`[Samsung Import] blood_glucose: ${rows.length} rows found (no dedicated table, skipping gracefully)`);
    return { imported: 0, skipped: rows.length, updated: 0 };
  }

  // ============ BATCH DEDUPLICATION ============
  /**
   * Deduplicate records based on unique constraint columns.
   * Postgres upsert fails with "ON CONFLICT DO UPDATE cannot affect row a second time"
   * if the same key appears twice in one batch.
   * When duplicates exist, merge their non-null values (last one wins for conflicts).
   */
  private deduplicateBatch(
    records: Record<string, any>[],
    keyColumns: string[]
  ): Record<string, any>[] {
    const map = new Map<string, Record<string, any>>();

    for (const record of records) {
      const key = keyColumns.map(col => String(record[col] ?? '')).join('|');

      if (map.has(key)) {
        // Merge: keep existing non-null values, overwrite with new non-null values
        const existing = map.get(key)!;
        for (const [k, v] of Object.entries(record)) {
          if (v !== null && v !== undefined) {
            existing[k] = v;
          }
        }
      } else {
        map.set(key, { ...record });
      }
    }

    return Array.from(map.values());
  }

  // ============ BATCH UPSERT HELPER ============
  private async batchUpsert(
    rows: Record<string, string>[],
    table: string,
    onConflict: string,
    mapper: (row: Record<string, string>) => any | null,
  ): Promise<{ imported: number; skipped: number; updated: number }> {
    let skipped = 0;
    let firstSkipReason = '';

    // Step 1: Map all rows to records, collecting skip info
    const allRecords: any[] = [];
    for (const row of rows) {
      const rec = mapper(row);
      if (rec) {
        allRecords.push(rec);
      } else {
        skipped++;
        if (!firstSkipReason) {
          const sampleKeys = Object.keys(row).slice(0, 8).join(', ');
          firstSkipReason = `Mapper returned null. Sample cols: [${sampleKeys}]`;
        }
      }
    }

    if (allRecords.length === 0) {
      if (firstSkipReason && skipped > 0) {
        console.log(`[Samsung Import] ${table}: ${skipped} skipped. First skip reason: ${firstSkipReason}`);
      }
      return { imported: 0, skipped, updated: 0 };
    }

    // Step 2: Deduplicate the ENTIRE record set based on unique constraint columns
    const keyColumns = onConflict.split(',').map(c => c.trim());
    const dedupedRecords = this.deduplicateBatch(allRecords, keyColumns);

    const totalDeduped = allRecords.length - dedupedRecords.length;
    if (totalDeduped > 0) {
      console.log(`[Samsung Import] ${table}: Deduped ${totalDeduped} duplicate records (${allRecords.length} → ${dedupedRecords.length})`);
    }

    // Step 3: Batch upsert the deduped records
    let imported = 0;
    const BATCH = 200;

    for (let i = 0; i < dedupedRecords.length; i += BATCH) {
      const batch = dedupedRecords.slice(i, i + BATCH);

      const { error } = await this.supabase.from(table)
        .upsert(batch, { onConflict, ignoreDuplicates: false });

      if (error) {
        console.error(`[Samsung] ${table} upsert error:`, error);
        this.importErrors.update(errs => [...errs,
          `${table}: ${error.message} (code: ${error.code || 'N/A'}, details: ${error.details || 'N/A'}, hint: ${error.hint || 'N/A'})`
        ]);
        skipped += batch.length;
      } else {
        imported += batch.length;
      }
    }

    if (firstSkipReason && skipped > 0) {
      console.log(`[Samsung Import] ${table}: ${skipped} skipped. First skip reason: ${firstSkipReason}`);
    }

    return { imported, skipped, updated: 0 };
  }

  // ============ PUBLIC TIMESTAMP PARSER (for discovery) ============
  parseTimestamp(value: string | undefined | null): Date | null {
    if (!value) return null;
    const val = value.trim();

    let d: Date | null = null;

    // Epoch ms
    const num = Number(val);
    if (!isNaN(num) && num > 1_000_000_000_000) d = new Date(num);
    else if (!isNaN(num) && num > 1_000_000_000 && num < 3_000_000_000) d = new Date(num * 1000);

    // DateTime string: "2017-09-23 04:13:35.803"
    if (!d && /^\d{4}-\d{2}-\d{2}/.test(val)) {
      const parsed = new Date(val.replace(' ', 'T'));
      if (!isNaN(parsed.getTime())) d = parsed;
    }

    if (!d) {
      const parsed = new Date(val);
      if (!isNaN(parsed.getTime())) d = parsed;
    }

    // FIX 1: Validate year range — skip dates before 2010 or after 2030
    // This prevents epoch 0 (1970-01-01), invalid (1969-12-31), and garbage dates
    if (d) {
      const year = d.getFullYear();
      if (year < 2010 || year > 2030) return null;
    }

    return d;
  }

  private filterByDateRange(rows: Record<string, string>[], baseName: string, range: { from: Date; to: Date }): Record<string, string>[] {
    const meta = KNOWN_FILES[baseName];
    const tsCol = meta?.timestampColumn || 'start_time';
    return rows.filter(row => {
      const ts = this.getTs(row, tsCol, 'start_time', 'create_time', 'day_time', 'update_time');
      if (!ts) return true; // include rows without timestamps
      const date = new Date(ts);
      return date >= range.from && date <= range.to;
    });
  }

  // ============ GENERIC HELPERS ============
  extractBaseName(path: string): string {
    let name = path.split('/').pop() || path;
    name = name.replace('.csv', '');
    name = name.replace(/\.\d{12,}$/, '');
    return name;
  }

  humanizeName(baseName: string): string {
    let name = baseName.replace('com.samsung.shealth.', '').replace('com.samsung.health.', '').replace('com.samsung.shealth.tracker.', 'Tracker: ');
    return name.split(/[._]/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  }

  getDateRangeText(): string {
    const range = this.dateRange();
    if (!range) return 'unknown date range';
    const days = Math.round((range.latest.getTime() - range.earliest.getTime()) / (1000 * 60 * 60 * 24));
    return `${range.earliest.toISOString().split('T')[0]} to ${range.latest.toISOString().split('T')[0]} (${days} days)`;
  }

  resetState(): void {
    this.loading.set(false); this.progress.set(0); this.progressMessage.set('');
    this.discoveredFiles.set([]); this.parsedData.set({}); this.allColumns.set({});
    this.totalRows.set({}); this.rawDataPreview.set({});
    this.errors.set([]); this.warnings.set([]); this.dateRange.set(null);
    this.importProgress.set(0); this.importMessage.set('');
    this.importErrors.set([]);
  }

  getDiscoveryReport(): string {
    const files = this.discoveredFiles();
    let report = '=== SAMSUNG HEALTH DATA DISCOVERY REPORT ===\n\n';
    report += `Date Range: ${this.getDateRangeText()}\n`;
    report += `Files Found: ${files.length}\n`;
    report += `Useful Files: ${files.filter(f => f.useful).length}\n\n`;
    for (const file of files) {
      report += `--- ${file.shortName} (${file.category}) ---\n`;
      report += `  File: ${file.filename}\n`;
      report += `  Size: ${file.fileSizeKB}KB, Rows: ${file.rowCount}\n`;
      report += `  Useful: ${file.useful ? 'YES' : 'NO'}\n`;
      report += `  Date Range: ${file.dateRange ? `${file.dateRange.earliest} to ${file.dateRange.latest}` : 'N/A'}\n`;
      report += `  Columns:\n`;
      for (const col of file.columns) { report += `    - ${col}\n`; }
      if (file.sampleRows.length > 0) {
        report += `  Sample Row (first):\n`;
        for (const [key, val] of Object.entries(file.sampleRows[0])) {
          const valStr = String(val || '').substring(0, 100);
          if (valStr) report += `    ${key}: ${valStr}\n`;
        }
      }
      report += '\n';
    }
    return report;
  }
}
