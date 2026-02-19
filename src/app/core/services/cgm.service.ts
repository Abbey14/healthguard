import { Injectable, inject, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { HealthProfileService } from './health-profile.service';

// ============================
// Interfaces
// ============================

export interface CGMReading {
  id?: string;
  profile_id?: string;
  reading_time: string;   // ISO string
  reading_date: string;   // YYYY-MM-DD
  glucose_mg_dl: number;
  glucose_mmol_l?: number;
  reading_type: 'cgm' | 'scan' | 'finger_prick' | 'manual';
  source: 'libre_csv' | 'dexcom_csv' | 'generic_csv' | 'pdf_extract' | 'manual';
  import_batch_id?: string;
  meal_context?: 'fasting' | 'pre_meal' | 'post_meal_1h' | 'post_meal_2h' | 'random' | null;
  notes?: string;
}

export interface DailySummary {
  id?: string;
  profile_id?: string;
  summary_date: string;
  readings_count: number;
  avg_glucose: number;
  min_glucose: number;
  max_glucose: number;
  std_deviation: number;
  time_very_low: number;
  time_low: number;
  time_in_range: number;
  time_high: number;
  time_very_high: number;
  fasting_glucose: number | null;
  gmi: number | null;
  cv: number | null;
  breakfast_peak: number | null;
  breakfast_peak_time: string | null;
  lunch_peak: number | null;
  lunch_peak_time: string | null;
  dinner_peak: number | null;
  dinner_peak_time: string | null;
  overnight_avg: number | null;
  dawn_phenomenon: boolean;
}

export interface MealCorrelation {
  id?: string;
  profile_id?: string;
  food_entry_id?: string;
  custom_meal_id?: string;
  meal_date: string;
  meal_slot: string;
  meal_time: string;
  meal_description: string;
  meal_calories: number | null;
  meal_carbs_g: number | null;
  meal_sugar_g: number | null;
  meal_fiber_g: number | null;
  meal_protein_g: number | null;
  meal_fat_g: number | null;
  pre_meal_glucose: number;
  peak_glucose: number;
  peak_time_minutes: number;
  post_1h_glucose: number | null;
  post_2h_glucose: number | null;
  glucose_rise: number;
  recovery_time_minutes: number | null;
  glucose_response_score: number;
}

export interface FoodScore {
  id?: string;
  food_name: string;
  custom_meal_id?: string;
  avg_glucose_rise: number;
  avg_peak_glucose: number;
  avg_recovery_minutes: number;
  avg_response_score: number;
  times_eaten: number;
  last_eaten: string;
  glucose_impact: 'excellent' | 'good' | 'moderate' | 'high' | 'very_high';
  better_alternatives: any[];
}

export interface ImportLog {
  id: string;
  import_date: string;
  source: string;
  file_name: string;
  total_readings: number;
  new_readings: number;
  duplicate_readings: number;
  date_range_start: string;
  date_range_end: string;
  status: string;
}

export interface GlucoseInsight {
  id?: string;
  insight_date: string;
  period_start: string;
  period_end: string;
  analysis_type: 'daily' | 'weekly' | 'monthly';
  analysis: any;
  model_used?: string;
  tokens_used?: number;
  created_at?: string;
}

export interface ParseResult {
  format: 'libre' | 'dexcom' | 'generic';
  unit: 'mg/dL' | 'mmol/L';
  readings: CGMReading[];
  dateRange: { start: string; end: string };
  totalParsed: number;
  duplicatesRemoved: number;
}

export interface ImportResult {
  success: boolean;
  newReadings: number;
  duplicateReadings: number;
  summariesComputed: number;
  correlationsFound: number;
  error?: string;
}

export interface ManualReading {
  glucose: number;
  unit: 'mg/dL' | 'mmol/L';
  date: string;
  time: string;
  meal_context: string | null;
  notes: string;
}

// ============================
// Service
// ============================

@Injectable({ providedIn: 'root' })
export class CgmService {
  private supabase = inject(SupabaseService);
  private healthProfileService = inject(HealthProfileService);

  // Signals for import progress
  importing = signal(false);
  importProgress = signal(0);
  importMessage = signal('');

  private get profileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  private get client() {
    return this.supabase.client;
  }

  // ============================
  // CSV PARSING
  // ============================

  async parseCSV(fileContent: string, fileName: string): Promise<ParseResult> {
    const lines = fileContent.split('\n').map(l => l.trim()).filter(l => l.length > 0);
    if (lines.length < 2) throw new Error('CSV file is empty or has no data rows');

    // Step 1: Detect format
    const headerIdx = this.findHeaderLineIndex(lines);
    const headerLine = lines[headerIdx].toLowerCase();

    let format: 'libre' | 'dexcom' | 'generic' = 'generic';
    if (headerLine.includes('historic glucose') || headerLine.includes('scan glucose') || headerLine.includes('freestyle') || headerLine.includes('libre')) {
      format = 'libre';
    } else if (headerLine.includes('event type') || headerLine.includes('dexcom') || headerLine.includes('egv')) {
      format = 'dexcom';
    }

    const dataLines = lines.slice(headerIdx + 1);

    // Step 2: Detect unit
    const unit = this.detectUnit(dataLines, format, headerLine);

    // Step 3: Detect date format
    const dateFormat = this.detectDateFormat(dataLines, format);

    // Step 4: Parse each line
    const headers = this.parseCSVLine(lines[headerIdx]);
    const readings: CGMReading[] = [];
    const source = format === 'libre' ? 'libre_csv' : format === 'dexcom' ? 'dexcom_csv' : 'generic_csv';

    for (const line of dataLines) {
      const cols = this.parseCSVLine(line);
      if (cols.length < 2) continue;

      const reading = this.parseLine(cols, headers, format, unit, dateFormat, source);
      if (reading && reading.glucose_mg_dl > 20 && reading.glucose_mg_dl < 600) {
        readings.push(reading);
      }
    }

    // Step 5: Deduplicate
    const deduped = this.deduplicateReadings(readings);
    const dates = deduped.map(r => r.reading_date).sort();

    return {
      format,
      unit,
      readings: deduped,
      dateRange: { start: dates[0] || '', end: dates[dates.length - 1] || '' },
      totalParsed: readings.length,
      duplicatesRemoved: readings.length - deduped.length,
    };
  }

  private findHeaderLineIndex(lines: string[]): number {
    // Skip metadata rows — headers usually contain "glucose" or "timestamp" or "date"
    for (let i = 0; i < Math.min(5, lines.length); i++) {
      const lower = lines[i].toLowerCase();
      if (lower.includes('glucose') || lower.includes('timestamp') || lower.includes('date') || lower.includes('record type') || lower.includes('event type')) {
        return i;
      }
    }
    return 0; // fallback to first line
  }

  private parseCSVLine(line: string): string[] {
    const result: string[] = [];
    let current = '';
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        inQuotes = !inQuotes;
      } else if (ch === ',' && !inQuotes) {
        result.push(current.trim());
        current = '';
      } else {
        current += ch;
      }
    }
    result.push(current.trim());
    return result;
  }

  private detectUnit(dataLines: string[], format: string, headerLine: string): 'mg/dL' | 'mmol/L' {
    // Check header for explicit unit
    if (headerLine.includes('mg/dl')) return 'mg/dL';
    if (headerLine.includes('mmol/l') || headerLine.includes('mmol')) return 'mmol/L';

    // Sample first 10 data values to determine
    let glucoseValues: number[] = [];
    for (const line of dataLines.slice(0, 10)) {
      const cols = this.parseCSVLine(line);
      for (const col of cols) {
        const num = parseFloat(col);
        if (!isNaN(num) && num > 0 && num < 600) {
          glucoseValues.push(num);
        }
      }
      if (glucoseValues.length >= 5) break;
    }

    if (glucoseValues.length === 0) return 'mg/dL';
    const avg = glucoseValues.reduce((a, b) => a + b, 0) / glucoseValues.length;
    return avg < 33 ? 'mmol/L' : 'mg/dL';
  }

  private detectDateFormat(dataLines: string[], format: string): string {
    for (const line of dataLines.slice(0, 5)) {
      const cols = this.parseCSVLine(line);
      for (const col of cols) {
        if (col.includes('T') && col.includes(':')) return 'iso';  // 2026-01-15T07:30:00
        if (/^\d{4}-\d{2}-\d{2}/.test(col)) return 'yyyy-mm-dd';
        if (/^\d{2}-\d{2}-\d{4}/.test(col)) {
          // Could be MM-DD-YYYY or DD-MM-YYYY — check month value
          const parts = col.split(/[-/]/);
          const first = parseInt(parts[0]);
          if (first > 12) return 'dd-mm-yyyy';
          return 'mm-dd-yyyy'; // default US format
        }
        if (/^\d{2}\/\d{2}\/\d{4}/.test(col)) {
          const parts = col.split('/');
          const first = parseInt(parts[0]);
          if (first > 12) return 'dd-mm-yyyy';
          return 'mm-dd-yyyy';
        }
      }
    }
    return 'yyyy-mm-dd';
  }

  private parseLine(cols: string[], headers: string[], format: string, unit: 'mg/dL' | 'mmol/L', dateFormat: string, source: string): CGMReading | null {
    try {
      let timestamp: string | null = null;
      let glucose: number | null = null;
      let readingType: 'cgm' | 'scan' = 'cgm';
      const lowerHeaders = headers.map(h => h.toLowerCase().trim());

      if (format === 'libre') {
        // Libre CSV: Device Timestamp col, Historic Glucose or Scan Glucose
        const tsIdx = lowerHeaders.findIndex(h => h.includes('device timestamp') || h.includes('timestamp'));
        const historicIdx = lowerHeaders.findIndex(h => h.includes('historic glucose'));
        const scanIdx = lowerHeaders.findIndex(h => h.includes('scan glucose'));
        const recordTypeIdx = lowerHeaders.findIndex(h => h.includes('record type'));

        if (tsIdx >= 0 && tsIdx < cols.length) {
          timestamp = this.parseTimestamp(cols[tsIdx], dateFormat);
        }

        // Prefer historic glucose (CGM), fall back to scan
        if (historicIdx >= 0 && historicIdx < cols.length && cols[historicIdx]) {
          const val = parseFloat(cols[historicIdx]);
          if (!isNaN(val) && val > 0) { glucose = val; readingType = 'cgm'; }
        }
        if (!glucose && scanIdx >= 0 && scanIdx < cols.length && cols[scanIdx]) {
          const val = parseFloat(cols[scanIdx]);
          if (!isNaN(val) && val > 0) { glucose = val; readingType = 'scan'; }
        }

        // Also check Record Type: 0 = auto, 1 = scan
        if (recordTypeIdx >= 0 && cols[recordTypeIdx] === '1') readingType = 'scan';

      } else if (format === 'dexcom') {
        // Dexcom: Timestamp, Event Type = EGV, Glucose Value
        const tsIdx = lowerHeaders.findIndex(h => h.includes('timestamp'));
        const eventIdx = lowerHeaders.findIndex(h => h.includes('event type'));
        const glucoseIdx = lowerHeaders.findIndex(h => h.includes('glucose'));

        if (eventIdx >= 0 && cols[eventIdx]?.toUpperCase() !== 'EGV') return null;

        if (tsIdx >= 0 && tsIdx < cols.length) {
          timestamp = this.parseTimestamp(cols[tsIdx], dateFormat);
        }
        if (glucoseIdx >= 0 && glucoseIdx < cols.length) {
          const val = parseFloat(cols[glucoseIdx]);
          if (!isNaN(val) && val > 0) glucose = val;
        }

      } else {
        // Generic: find columns by name
        const tsIdx = lowerHeaders.findIndex(h => h.includes('timestamp') || h.includes('date') || h.includes('time'));
        const glucoseIdx = lowerHeaders.findIndex(h => h.includes('glucose') || h.includes('value') || h.includes('reading'));

        // Try combined timestamp or separate date+time
        if (tsIdx >= 0 && tsIdx < cols.length) {
          const val = cols[tsIdx];
          // Check if there's a separate time column
          const timeIdx = lowerHeaders.findIndex((h, i) => i !== tsIdx && (h === 'time' || h.includes('time')));
          if (timeIdx >= 0 && timeIdx < cols.length && !val.includes(':')) {
            timestamp = this.parseTimestamp(val + ' ' + cols[timeIdx], dateFormat);
          } else {
            timestamp = this.parseTimestamp(val, dateFormat);
          }
        }

        if (glucoseIdx >= 0 && glucoseIdx < cols.length) {
          const val = parseFloat(cols[glucoseIdx]);
          if (!isNaN(val) && val > 0) glucose = val;
        }
      }

      if (!timestamp || !glucose) return null;

      // Convert unit
      const mgDl = this.toMgDl(glucose, unit);
      const date = timestamp.split('T')[0];

      return {
        reading_time: timestamp,
        reading_date: date,
        glucose_mg_dl: Math.round(mgDl * 10) / 10,
        glucose_mmol_l: Math.round(mgDl / 18 * 100) / 100,
        reading_type: readingType,
        source: source as any,
      };
    } catch {
      return null;
    }
  }

  private parseTimestamp(raw: string, dateFormat: string): string | null {
    try {
      raw = raw.trim().replace(/"/g, '');
      if (!raw) return null;

      // ISO 8601
      if (raw.includes('T')) {
        const d = new Date(raw);
        return isNaN(d.getTime()) ? null : d.toISOString();
      }

      // Split date and time
      const parts = raw.split(/[\sT]+/);
      const datePart = parts[0];
      const timePart = parts[1] || '00:00:00';

      let year: number, month: number, day: number;
      const dateParts = datePart.split(/[-/]/);

      if (dateFormat === 'yyyy-mm-dd') {
        year = parseInt(dateParts[0]); month = parseInt(dateParts[1]); day = parseInt(dateParts[2]);
      } else if (dateFormat === 'dd-mm-yyyy') {
        day = parseInt(dateParts[0]); month = parseInt(dateParts[1]); year = parseInt(dateParts[2]);
      } else {
        month = parseInt(dateParts[0]); day = parseInt(dateParts[1]); year = parseInt(dateParts[2]);
      }

      if (isNaN(year) || isNaN(month) || isNaN(day)) return null;
      if (year < 100) year += 2000;

      const iso = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}T${timePart}`;
      const d = new Date(iso);
      return isNaN(d.getTime()) ? null : d.toISOString();
    } catch {
      return null;
    }
  }

  toMgDl(value: number, unit: 'mg/dL' | 'mmol/L' | string): number {
    return unit === 'mmol/L' ? value * 18.0 : value;
  }

  private deduplicateReadings(readings: CGMReading[]): CGMReading[] {
    const seen = new Set<string>();
    return readings.filter(r => {
      const key = `${r.reading_time}_${r.reading_type}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }

  // ============================
  // IMPORT READINGS
  // ============================

  async importReadings(readings: CGMReading[], source: string, fileName: string): Promise<ImportResult> {
    const profileId = this.profileId;
    if (!profileId) throw new Error('No active profile');

    this.importing.set(true);
    this.importProgress.set(0);
    this.importMessage.set('Preparing import...');

    try {
      const batchId = crypto.randomUUID();
      const dates = readings.map(r => r.reading_date).sort();
      const dateStart = dates[0];
      const dateEnd = dates[dates.length - 1];

      // Insert readings in batches of 500
      let newCount = 0;
      let dupCount = 0;
      const batchSize = 500;
      const total = readings.length;

      for (let i = 0; i < total; i += batchSize) {
        const batch = readings.slice(i, i + batchSize).map(r => ({
          ...r,
          profile_id: profileId,
          import_batch_id: batchId,
          source,
        }));

        const { data, error } = await this.client
          .from('cgm_readings')
          .upsert(batch, { onConflict: 'profile_id,reading_time,reading_type', ignoreDuplicates: true })
          .select('id');

        if (error) {
          console.warn('CGM import batch error:', error.message);
          dupCount += batch.length;
        } else {
          newCount += (data?.length || 0);
          dupCount += batch.length - (data?.length || 0);
        }

        this.importProgress.set(Math.round(((i + batchSize) / total) * 50));
        this.importMessage.set(`Imported ${Math.min(i + batchSize, total)} of ${total} readings...`);
      }

      // Compute daily summaries
      this.importMessage.set('Computing daily summaries...');
      this.importProgress.set(60);
      const summaryCount = await this.computeDailySummariesBulk(profileId, dateStart, dateEnd);

      // Correlate meals
      this.importMessage.set('Correlating with meals...');
      this.importProgress.set(80);
      const corrCount = await this.correlateMealsWithGlucose(profileId, dateStart, dateEnd);

      // Update food scores
      this.importMessage.set('Updating food scores...');
      this.importProgress.set(90);
      await this.updateFoodScores(profileId);

      // Log import
      await this.client.from('cgm_import_log').insert({
        profile_id: profileId,
        source,
        file_name: fileName,
        total_readings: total,
        new_readings: newCount,
        duplicate_readings: dupCount,
        date_range_start: dateStart,
        date_range_end: dateEnd,
        status: 'completed',
      });

      this.importProgress.set(100);
      this.importMessage.set('Import complete!');

      return { success: true, newReadings: newCount, duplicateReadings: dupCount, summariesComputed: summaryCount, correlationsFound: corrCount };
    } catch (err: any) {
      return { success: false, newReadings: 0, duplicateReadings: 0, summariesComputed: 0, correlationsFound: 0, error: err.message };
    } finally {
      this.importing.set(false);
    }
  }

  // ============================
  // MANUAL ENTRY
  // ============================

  async addManualReading(reading: ManualReading): Promise<void> {
    const profileId = this.profileId;
    const mgDl = this.toMgDl(reading.glucose, reading.unit);
    const isoTime = new Date(`${reading.date}T${reading.time}`).toISOString();

    await this.client.from('cgm_readings').insert({
      profile_id: profileId,
      reading_time: isoTime,
      reading_date: reading.date,
      glucose_mg_dl: Math.round(mgDl * 10) / 10,
      glucose_mmol_l: Math.round(mgDl / 18 * 100) / 100,
      reading_type: 'manual',
      source: 'manual',
      meal_context: reading.meal_context || null,
      notes: reading.notes || null,
    });

    // Recompute that day's summary
    await this.computeDailySummary(profileId, reading.date);
  }

  // ============================
  // READ DATA
  // ============================

  async getReadings(dateStart: string, dateEnd: string): Promise<CGMReading[]> {
    const { data } = await this.client
      .from('cgm_readings')
      .select('*')
      .eq('profile_id', this.profileId)
      .gte('reading_date', dateStart)
      .lte('reading_date', dateEnd)
      .order('reading_time', { ascending: true });
    return data || [];
  }

  async getReadingsForDate(date: string): Promise<CGMReading[]> {
    return this.getReadings(date, date);
  }

  async getLatestReading(): Promise<CGMReading | null> {
    const { data } = await this.client
      .from('cgm_readings')
      .select('*')
      .eq('profile_id', this.profileId)
      .order('reading_time', { ascending: false })
      .limit(1)
      .maybeSingle();
    return data;
  }

  async getDailySummary(date: string): Promise<DailySummary | null> {
    const { data } = await this.client
      .from('cgm_daily_summary')
      .select('*')
      .eq('profile_id', this.profileId)
      .eq('summary_date', date)
      .maybeSingle();
    return data;
  }

  async getDailySummaries(dateStart: string, dateEnd: string): Promise<DailySummary[]> {
    const { data } = await this.client
      .from('cgm_daily_summary')
      .select('*')
      .eq('profile_id', this.profileId)
      .gte('summary_date', dateStart)
      .lte('summary_date', dateEnd)
      .order('summary_date', { ascending: true });
    return data || [];
  }

  // ============================
  // COMPUTE DAILY SUMMARY
  // ============================

  async computeDailySummary(profileId: string, date: string): Promise<DailySummary | null> {
    const { data: readings } = await this.client
      .from('cgm_readings')
      .select('*')
      .eq('profile_id', profileId)
      .eq('reading_date', date)
      .order('reading_time', { ascending: true });

    if (!readings || readings.length === 0) return null;

    const values = readings.map((r: any) => r.glucose_mg_dl);
    const count = values.length;
    const avg = values.reduce((a: number, b: number) => a + b, 0) / count;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const variance = values.reduce((sum: number, v: number) => sum + Math.pow(v - avg, 2), 0) / count;
    const stdDev = Math.sqrt(variance);
    const cv = avg > 0 ? (stdDev / avg) * 100 : 0;
    const gmi = 3.31 + (0.02392 * avg);

    // Time in ranges
    const timeVeryLow = (values.filter((v: number) => v < 54).length / count) * 100;
    const timeLow = (values.filter((v: number) => v >= 54 && v < 70).length / count) * 100;
    const timeInRange = (values.filter((v: number) => v >= 70 && v <= 180).length / count) * 100;
    const timeHigh = (values.filter((v: number) => v > 180 && v <= 250).length / count) * 100;
    const timeVeryHigh = (values.filter((v: number) => v > 250).length / count) * 100;

    // Fasting glucose: earliest reading between 4am-8am
    const fastingReadings = readings.filter((r: any) => {
      const hour = new Date(r.reading_time).getHours();
      return hour >= 4 && hour < 8;
    });
    const fastingGlucose = fastingReadings.length > 0 ? fastingReadings[0].glucose_mg_dl : null;

    // Meal peaks (breakfast: 7-10am, lunch: 12-3pm, dinner: 7-10pm)
    const getPeak = (startHour: number, endHour: number) => {
      const mealReadings = readings.filter((r: any) => {
        const h = new Date(r.reading_time).getHours();
        return h >= startHour && h < endHour;
      });
      if (mealReadings.length === 0) return { peak: null, peakTime: null };
      const peakR = mealReadings.reduce((max: any, r: any) => r.glucose_mg_dl > max.glucose_mg_dl ? r : max, mealReadings[0]);
      return { peak: peakR.glucose_mg_dl, peakTime: peakR.reading_time };
    };

    const breakfast = getPeak(7, 10);
    const lunch = getPeak(12, 15);
    const dinner = getPeak(19, 22);

    // Overnight average (12am-6am)
    const overnightReadings = readings.filter((r: any) => {
      const h = new Date(r.reading_time).getHours();
      return h >= 0 && h < 6;
    });
    const overnightAvg = overnightReadings.length > 0
      ? overnightReadings.reduce((s: number, r: any) => s + r.glucose_mg_dl, 0) / overnightReadings.length
      : null;

    // Dawn phenomenon: glucose rises between 3am-6am
    const dawn3am = readings.filter((r: any) => { const h = new Date(r.reading_time).getHours(); return h === 3; });
    const dawn6am = readings.filter((r: any) => { const h = new Date(r.reading_time).getHours(); return h === 6; });
    const dawnPhenomenon = dawn3am.length > 0 && dawn6am.length > 0
      ? (dawn6am[dawn6am.length - 1].glucose_mg_dl - dawn3am[0].glucose_mg_dl) > 20
      : false;

    const summary: any = {
      profile_id: profileId,
      summary_date: date,
      readings_count: count,
      avg_glucose: Math.round(avg * 10) / 10,
      min_glucose: min,
      max_glucose: max,
      std_deviation: Math.round(stdDev * 10) / 10,
      time_very_low: Math.round(timeVeryLow * 10) / 10,
      time_low: Math.round(timeLow * 10) / 10,
      time_in_range: Math.round(timeInRange * 10) / 10,
      time_high: Math.round(timeHigh * 10) / 10,
      time_very_high: Math.round(timeVeryHigh * 10) / 10,
      fasting_glucose: fastingGlucose,
      gmi: Math.round(gmi * 100) / 100,
      cv: Math.round(cv * 10) / 10,
      breakfast_peak: breakfast.peak,
      breakfast_peak_time: breakfast.peakTime,
      lunch_peak: lunch.peak,
      lunch_peak_time: lunch.peakTime,
      dinner_peak: dinner.peak,
      dinner_peak_time: dinner.peakTime,
      overnight_avg: overnightAvg ? Math.round(overnightAvg * 10) / 10 : null,
      dawn_phenomenon: dawnPhenomenon,
      updated_at: new Date().toISOString(),
    };

    await this.client.from('cgm_daily_summary').upsert(summary, { onConflict: 'profile_id,summary_date' });
    return summary;
  }

  async computeDailySummariesBulk(profileId: string, dateStart: string, dateEnd: string): Promise<number> {
    const start = new Date(dateStart);
    const end = new Date(dateEnd);
    let count = 0;

    for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
      const dateStr = d.toISOString().split('T')[0];
      const result = await this.computeDailySummary(profileId, dateStr);
      if (result) count++;
    }
    return count;
  }

  // ============================
  // MEAL-GLUCOSE CORRELATION
  // ============================

  async correlateMealsWithGlucose(profileId: string, dateStart: string, dateEnd: string): Promise<number> {
    // Get food entries in range
    const { data: foodEntries } = await this.client
      .from('diary_food_entries')
      .select('id, food_name, meal_slot, entry_date, logged_at, custom_meal_id, calories, protein_g, carbs_g, fat_g, sugar_g, fiber_g')
      .eq('profile_id', profileId)
      .gte('entry_date', dateStart)
      .lte('entry_date', dateEnd)
      .order('entry_date');

    if (!foodEntries || foodEntries.length === 0) return 0;

    // Get CGM readings in range
    const { data: readings } = await this.client
      .from('cgm_readings')
      .select('reading_time, glucose_mg_dl')
      .eq('profile_id', profileId)
      .gte('reading_date', dateStart)
      .lte('reading_date', dateEnd)
      .order('reading_time');

    if (!readings || readings.length === 0) return 0;

    const readingsWithTs = readings.map((r: any) => ({ ...r, ts: new Date(r.reading_time).getTime() }));
    let corrCount = 0;

    // Default meal times for slot estimation
    const slotTimes: Record<string, number> = { breakfast: 8, morning_snack: 10, lunch: 13, afternoon_snack: 16, dinner: 20, evening_snack: 22 };

    for (const entry of foodEntries) {
      let mealTime: Date;
      if (entry.logged_at) {
        mealTime = new Date(entry.logged_at);
      } else {
        const hour = slotTimes[entry.meal_slot] || 12;
        mealTime = new Date(`${entry.entry_date}T${String(hour).padStart(2, '0')}:00:00`);
      }
      const mealTs = mealTime.getTime();

      // Find pre-meal glucose (15 min before)
      const preMealReading = this.findClosestReading(readingsWithTs, mealTs, -20 * 60000, 0);
      // Find post-meal readings (0-3h after)
      const postMealReadings = readingsWithTs.filter((r: any) => r.ts > mealTs && r.ts <= mealTs + 180 * 60000);

      if (!preMealReading || postMealReadings.length < 3) continue;

      const peak = Math.max(...postMealReadings.map((r: any) => r.glucose_mg_dl));
      const peakReading = postMealReadings.find((r: any) => r.glucose_mg_dl === peak);
      const peakMinutes = peakReading ? Math.round((peakReading.ts - mealTs) / 60000) : 0;

      const post1h = this.findClosestReading(postMealReadings, mealTs + 60 * 60000, -5 * 60000, 5 * 60000);
      const post2h = this.findClosestReading(postMealReadings, mealTs + 120 * 60000, -5 * 60000, 5 * 60000);

      const glucoseRise = peak - preMealReading.glucose_mg_dl;

      // Recovery: when glucose returns within 10 mg/dL of pre-meal
      const recoveryReading = postMealReadings.find((r: any) =>
        r.ts > (peakReading?.ts || 0) && r.glucose_mg_dl <= preMealReading.glucose_mg_dl + 10
      );
      const recoveryMinutes = recoveryReading ? Math.round((recoveryReading.ts - mealTs) / 60000) : null;

      const score = this.computeResponseScore(glucoseRise, recoveryMinutes);

      await this.client.from('cgm_meal_correlations').upsert({
        profile_id: profileId,
        food_entry_id: entry.id,
        custom_meal_id: entry.custom_meal_id || null,
        meal_date: entry.entry_date,
        meal_slot: entry.meal_slot,
        meal_time: mealTime.toISOString(),
        meal_description: entry.food_name,
        meal_calories: entry.calories,
        meal_carbs_g: entry.carbs_g,
        meal_sugar_g: entry.sugar_g,
        meal_fiber_g: entry.fiber_g,
        meal_protein_g: entry.protein_g,
        meal_fat_g: entry.fat_g,
        pre_meal_glucose: preMealReading.glucose_mg_dl,
        peak_glucose: peak,
        peak_time_minutes: peakMinutes,
        post_1h_glucose: post1h?.glucose_mg_dl || null,
        post_2h_glucose: post2h?.glucose_mg_dl || null,
        glucose_rise: Math.round(glucoseRise * 10) / 10,
        recovery_time_minutes: recoveryMinutes,
        glucose_response_score: score,
      }, { onConflict: 'profile_id,meal_date,meal_slot' });

      corrCount++;
    }

    return corrCount;
  }

  private findClosestReading(readings: any[], targetTs: number, minOffset: number, maxOffset: number): any | null {
    const windowStart = targetTs + minOffset;
    const windowEnd = targetTs + maxOffset;
    const inWindow = readings.filter((r: any) => r.ts >= windowStart && r.ts <= windowEnd);
    if (inWindow.length === 0) return null;

    return inWindow.reduce((closest: any, r: any) => {
      return Math.abs(r.ts - targetTs) < Math.abs(closest.ts - targetTs) ? r : closest;
    }, inWindow[0]);
  }

  private computeResponseScore(glucoseRise: number, recoveryMinutes: number | null): number {
    let score: number;
    if (glucoseRise < 30) score = 100;
    else if (glucoseRise < 50) score = 80;
    else if (glucoseRise < 80) score = 60;
    else if (glucoseRise < 120) score = 40;
    else score = 20;

    if (recoveryMinutes !== null) {
      if (recoveryMinutes < 90) score = Math.min(100, score + 10);
      else if (recoveryMinutes > 150) score = Math.max(0, score - 10);
    }

    return score;
  }

  // ============================
  // FOOD SCORES
  // ============================

  async updateFoodScores(profileId: string): Promise<void> {
    const { data } = await this.client
      .from('cgm_meal_correlations')
      .select('meal_description, custom_meal_id, glucose_rise, peak_glucose, recovery_time_minutes, glucose_response_score, meal_date')
      .eq('profile_id', profileId)
      .order('meal_date', { ascending: false });

    if (!data || data.length === 0) return;

    // Group by food name
    const grouped = new Map<string, any[]>();
    for (const entry of data) {
      const name = (entry.meal_description || '').trim().toLowerCase();
      if (!name) continue;
      if (!grouped.has(name)) grouped.set(name, []);
      grouped.get(name)!.push(entry);
    }

    for (const [foodName, entries] of grouped) {
      const avg = (arr: number[]) => arr.length > 0 ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;

      const avgRise = avg(entries.map(e => e.glucose_rise));
      const avgPeak = avg(entries.map(e => e.peak_glucose));
      const recoveries = entries.filter(e => e.recovery_time_minutes != null).map(e => e.recovery_time_minutes);
      const avgRecovery = avg(recoveries);
      const avgScore = avg(entries.map(e => e.glucose_response_score));

      let impact: string = 'excellent';
      if (avgRise >= 120) impact = 'very_high';
      else if (avgRise >= 80) impact = 'high';
      else if (avgRise >= 50) impact = 'moderate';
      else if (avgRise >= 30) impact = 'good';

      await this.client.from('cgm_food_scores').upsert({
        profile_id: profileId,
        food_name: foodName,
        custom_meal_id: entries[0].custom_meal_id || null,
        avg_glucose_rise: Math.round(avgRise * 10) / 10,
        avg_peak_glucose: Math.round(avgPeak * 10) / 10,
        avg_recovery_minutes: Math.round(avgRecovery),
        avg_response_score: Math.round(avgScore),
        times_eaten: entries.length,
        last_eaten: entries[0].meal_date,
        glucose_impact: impact,
        updated_at: new Date().toISOString(),
      }, { onConflict: 'profile_id,food_name' });
    }
  }

  async getFoodScores(): Promise<FoodScore[]> {
    const { data } = await this.client
      .from('cgm_food_scores')
      .select('*')
      .eq('profile_id', this.profileId)
      .order('times_eaten', { ascending: false });
    return data || [];
  }

  // ============================
  // MEAL CORRELATIONS READ
  // ============================

  async getMealCorrelations(dateStart: string, dateEnd: string): Promise<MealCorrelation[]> {
    const { data } = await this.client
      .from('cgm_meal_correlations')
      .select('*')
      .eq('profile_id', this.profileId)
      .gte('meal_date', dateStart)
      .lte('meal_date', dateEnd)
      .order('meal_date', { ascending: false });
    return data || [];
  }

  async getCorrelationForMeal(foodEntryId: string): Promise<MealCorrelation | null> {
    const { data } = await this.client
      .from('cgm_meal_correlations')
      .select('*')
      .eq('food_entry_id', foodEntryId)
      .maybeSingle();
    return data;
  }

  // ============================
  // AI INSIGHTS
  // ============================

  async generateGlucoseInsight(type: 'weekly' | 'monthly' = 'weekly'): Promise<GlucoseInsight | null> {
    const profileId = this.profileId;
    const today = new Date().toISOString().split('T')[0];
    const days = type === 'weekly' ? 7 : 30;
    const startDate = new Date(Date.now() - days * 86400000).toISOString().split('T')[0];

    const { data } = await this.client.functions.invoke('analyze-glucose', {
      body: { profile_id: profileId, period_start: startDate, period_end: today, analysis_type: type },
    });

    return data;
  }

  async getLatestInsight(): Promise<GlucoseInsight | null> {
    const { data } = await this.client
      .from('cgm_insights')
      .select('*')
      .eq('profile_id', this.profileId)
      .order('insight_date', { ascending: false })
      .limit(1)
      .maybeSingle();
    return data;
  }

  async getInsightHistory(): Promise<GlucoseInsight[]> {
    const { data } = await this.client
      .from('cgm_insights')
      .select('*')
      .eq('profile_id', this.profileId)
      .order('insight_date', { ascending: false })
      .limit(10);
    return data || [];
  }

  async canGenerateInsight(): Promise<boolean> {
    const latest = await this.getLatestInsight();
    if (!latest) return true;
    const daysSince = (Date.now() - new Date(latest.created_at || '').getTime()) / 86400000;
    return daysSince >= 6;
  }

  // ============================
  // IMPORT HISTORY
  // ============================

  async getImportHistory(): Promise<ImportLog[]> {
    const { data } = await this.client
      .from('cgm_import_log')
      .select('*')
      .eq('profile_id', this.profileId)
      .order('import_date', { ascending: false })
      .limit(20);
    return data || [];
  }

  // ============================
  // PDF EXTRACTION (via edge function)
  // ============================

  async extractFromPDF(fileBase64: string, fileName: string): Promise<ParseResult | null> {
    const { data, error } = await this.client.functions.invoke('extract-cgm-pdf', {
      body: { file_base64: fileBase64, file_name: fileName, profile_id: this.profileId },
    });

    if (error || !data) return null;

    // Convert extracted data to ParseResult format
    const readings: CGMReading[] = [];

    if (data.individual_readings) {
      for (const r of data.individual_readings) {
        readings.push({
          reading_time: r.timestamp,
          reading_date: r.timestamp.split('T')[0],
          glucose_mg_dl: r.glucose_mg_dl,
          glucose_mmol_l: Math.round(r.glucose_mg_dl / 18 * 100) / 100,
          reading_type: 'cgm',
          source: 'pdf_extract',
        });
      }
    }

    // If we got daily summaries but no individual readings, create synthetic readings
    if (readings.length === 0 && data.daily_summaries) {
      for (const day of data.daily_summaries) {
        if (day.avg) {
          readings.push({
            reading_time: `${day.date}T12:00:00.000Z`,
            reading_date: day.date,
            glucose_mg_dl: day.avg,
            glucose_mmol_l: Math.round(day.avg / 18 * 100) / 100,
            reading_type: 'cgm',
            source: 'pdf_extract',
          });
        }
      }
    }

    const dates = readings.map(r => r.reading_date).sort();

    return {
      format: 'generic',
      unit: 'mg/dL',
      readings,
      dateRange: { start: dates[0] || data.date_range?.start || '', end: dates[dates.length - 1] || data.date_range?.end || '' },
      totalParsed: readings.length,
      duplicatesRemoved: 0,
    };
  }

  // ============================
  // UTILITY: Time in range targets
  // ============================

  getTimeInRangeTargets(conditions: string[]): { tirTarget: number; label: string } {
    const hasDiabetes = conditions.some(c => /type\s*(1|2)\s*diabet/i.test(c) || c.toLowerCase().includes('diabetes'));
    const hasPreDiabetes = conditions.some(c => /pre.?diabet/i.test(c));

    if (hasDiabetes) return { tirTarget: 70, label: 'Diabetes (>70%)' };
    if (hasPreDiabetes) return { tirTarget: 90, label: 'Pre-diabetes (>90%)' };
    return { tirTarget: 90, label: 'Wellness (>90%)' };
  }

  // ============================
  // AGGREGATE PERIOD STATS
  // ============================

  computePeriodStats(summaries: DailySummary[]): {
    avgGlucose: number; avgTIR: number; avgCV: number; avgGMI: number;
    totalReadings: number; daysWithData: number;
    avgFasting: number | null;
  } {
    if (summaries.length === 0) return { avgGlucose: 0, avgTIR: 0, avgCV: 0, avgGMI: 0, totalReadings: 0, daysWithData: 0, avgFasting: null };

    const avg = (arr: number[]) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
    const fastingVals = summaries.filter(s => s.fasting_glucose != null).map(s => s.fasting_glucose!);

    return {
      avgGlucose: Math.round(avg(summaries.map(s => s.avg_glucose)) * 10) / 10,
      avgTIR: Math.round(avg(summaries.map(s => s.time_in_range)) * 10) / 10,
      avgCV: Math.round(avg(summaries.filter(s => s.cv != null).map(s => s.cv!)) * 10) / 10,
      avgGMI: Math.round(avg(summaries.filter(s => s.gmi != null).map(s => s.gmi!)) * 100) / 100,
      totalReadings: summaries.reduce((s, d) => s + d.readings_count, 0),
      daysWithData: summaries.length,
      avgFasting: fastingVals.length > 0 ? Math.round(avg(fastingVals) * 10) / 10 : null,
    };
  }

  // Quick check: does user have any CGM data?
  async hasCGMData(): Promise<boolean> {
    const { count } = await this.client
      .from('cgm_readings')
      .select('id', { count: 'exact', head: true })
      .eq('profile_id', this.profileId)
      .limit(1);
    return (count || 0) > 0;
  }

  /**
   * Build CGM context for AI chat — last 14 days of daily summaries + problem foods.
   */
  async buildCGMContext(): Promise<string> {
    try {
      const profileId = this.profileId;
      if (!profileId) return '';

      const fourteenDaysAgo = new Date();
      fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);
      const cutoff = fourteenDaysAgo.toISOString().split('T')[0];

      const summaries = await this.getDailySummaries(cutoff, new Date().toISOString().split('T')[0]);
      if (!summaries?.length) return '';

      const avg = (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length;
      const avgTIR = avg(summaries.map(d => d.time_in_range ?? 0)).toFixed(1);
      const avgGlucose = avg(summaries.map(d => d.avg_glucose ?? 0)).toFixed(0);
      const avgCV = avg(summaries.map(d => d.cv ?? 0)).toFixed(1);

      const foodScores = await this.getFoodScores();
      const topSpikers = foodScores
        .sort((a, b) => (b.avg_glucose_rise ?? 0) - (a.avg_glucose_rise ?? 0))
        .slice(0, 5);

      const lines: string[] = [`## CGM / GLUCOSE MONITORING (Last 14 days, ${summaries.length} days of data)`];
      lines.push(`- Average Time in Range (70-180): ${avgTIR}%`);
      lines.push(`- Average Glucose: ${avgGlucose} mg/dL`);
      lines.push(`- Average CV: ${avgCV}%`);

      lines.push(`\nDaily summaries (most recent 7 days):`);
      for (const day of summaries.slice(0, 7)) {
        let line = `  ${day.summary_date}: TIR=${day.time_in_range}%, Avg=${day.avg_glucose}mg/dL, CV=${day.cv}%`;
        const belowRange = (day.time_low ?? 0) + (day.time_very_low ?? 0);
        const aboveRange = (day.time_high ?? 0) + (day.time_very_high ?? 0);
        if (belowRange > 5) line += ` ⚠️ ${belowRange.toFixed(1)}% below range`;
        if (aboveRange > 30) line += ` ⚠️ ${aboveRange.toFixed(1)}% above range`;
        lines.push(line);
      }

      if (topSpikers.length) {
        lines.push(`\nHighest glucose-spiking foods:`);
        for (const food of topSpikers) {
          lines.push(`  ${food.food_name}: avg spike +${food.avg_glucose_rise}mg/dL (${food.times_eaten} occurrences)`);
        }
      }

      return lines.join('\n');
    } catch (err) {
      console.warn('[CgmService] buildCGMContext error:', err);
      return '';
    }
  }
}
