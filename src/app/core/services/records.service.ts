import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { StatusEngineService } from './status-engine.service';
import { LongitudinalService } from './longitudinal.service';
import { HealthProfileService } from './health-profile.service';
import { HealthScoreService } from './health-score.service';
import { HealthEventsService } from './health-events.service';
import { ScreeningService } from './screening.service';
import { parseStoragePaths } from '../utils/storage-paths';
import {
  MedicalRecord,
  MedicalRecordResult,
  ProcessRecordRequest,
  ProcessRecordResponse,
  TestCatalogEntry,
  CATEGORY_ORDER,
  CATEGORY_LABELS,
} from '../models/medical-record.model';
import { getReportCategory, ReportCategory } from '../models/report-categories.model';

// Classification result from the classify-medical-report edge function
export interface ClassificationSection {
  category: string;
  sub_type: string | null;
  confidence: number;
  page_range: string;
  title_hint: string;
  summary: string;
}

export interface ClassificationResult {
  success: boolean;
  is_composite: boolean;
  total_pages_detected: number;
  sections: ClassificationSection[];
  latency_ms?: number;
  error?: string;
  fallback?: boolean;
}

export interface SmartUploadResult {
  records: MedicalRecord[];
  classification: ClassificationResult;
  upload_session_id: string | null;
}

@Injectable({ providedIn: 'root' })
export class RecordsService {
  private catalogCache: TestCatalogEntry[] | null = null;

  constructor(
    private supabase: SupabaseService,
    private statusEngine: StatusEngineService,
    private longitudinalService: LongitudinalService,
    private healthProfileService: HealthProfileService,
    private healthScoreService: HealthScoreService,
    private healthEventsService: HealthEventsService,
    private screeningService: ScreeningService,
  ) {}

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    const userId = data.session?.user?.id ?? '';
    if (!userId) {
      console.warn('[RecordsService] No user session found');
    }
    return userId;
  }

  private getProfileId(): string {
    return this.healthProfileService.activeProfileId() || '';
  }

  /**
   * Invalidate all cached analyses when new report data arrives.
   * This forces re-generation on next visit to each feature.
   */
  private async invalidateAnalyses(): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;
    const userId = await this.getUserId();
    if (!userId) return;

    // 1. Mark screening recommendations as stale
    this.screeningService.markRecommendationsStale().catch(err =>
      console.warn('[RecordsService] Failed to mark screening stale:', err),
    );

    // 2. Delete cached health insights so they regenerate with new data
    this.supabase
      .from('health_insights')
      .delete()
      .eq('profile_id', profileId)
      .then(() => console.log('[RecordsService] Health insights cleared for regeneration'));

    // 3. Trigger clinical snapshot update via edge function (fire-and-forget)
    this.supabase.functions().invoke('update-clinical-snapshot', {
      body: { profile_id: profileId, trigger_source: 'new_report_upload' },
    }).then(({ error }) => {
      if (error) console.warn('[RecordsService] Clinical snapshot update failed:', error);
      else console.log('[RecordsService] Clinical snapshot update triggered');
    });

    // 4. Organ scores re-compute automatically when snapshot changes — no action needed
  }

  // ============================
  // Record CRUD
  // ============================

  async loadRecords(): Promise<MedicalRecord[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('medical_records')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('report_date', { ascending: false, nullsFirst: false });

    if (error) {
      console.error('[RecordsService] loadRecords error:', error.message, error.code);
      throw error;
    }

    const records = data ?? [];

    // Auto-recover records stuck in "processing" for more than 10 minutes
    const TEN_MINUTES = 10 * 60 * 1000;
    const now = Date.now();
    for (const r of records) {
      // The list label (getExtractionStatusLabel) reads extraction_status FIRST,
      // so a stale value there mislabels the row regardless of processing_status.
      //
      // Case 1 — processing finished but extraction_status was never updated
      // (process-medical-record used to write only processing_status). The row
      // showed "Extracting..." forever despite having results. Heal it forward.
      if (r.processing_status === 'completed' && r.extraction_status === 'processing') {
        console.warn(`[RecordsService] Healing stale extraction_status on completed record ${r.id}`);
        r.extraction_status = 'completed';
        this.supabase
          .from('medical_records')
          .update({ extraction_status: 'completed' })
          .eq('id', r.id!)
          .eq('user_id', userId)
          .eq('profile_id', profileId)
          .then(() => {});
        continue;
      }

      // Case 2 — genuinely stuck in flight. Sweep BOTH columns, since recovering
      // only processing_status leaves the list label stale.
      const stuck =
        r.processing_status === 'processing' || r.extraction_status === 'processing';
      if (stuck && r.updated_at) {
        const updatedAt = new Date(r.updated_at).getTime();
        if (now - updatedAt > TEN_MINUTES) {
          console.warn(`[RecordsService] Auto-recovering stale record ${r.id} (stuck since ${r.updated_at})`);
          r.processing_status = 'failed';
          r.extraction_status = 'failed';
          r.error_message = 'Processing timed out. Please re-upload this report.';
          // Fire-and-forget DB update
          this.supabase
            .from('medical_records')
            .update({
              processing_status: 'failed',
              extraction_status: 'failed',
              error_message: r.error_message,
            })
            .eq('id', r.id!)
            .eq('user_id', userId)
            .eq('profile_id', profileId)
            .then(() => {});
        }
      }
    }

    return records;
  }

  async loadRecord(recordId: string): Promise<MedicalRecord | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    const { data, error } = await this.supabase
      .from('medical_records')
      .select('*')
      .eq('id', recordId)
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .maybeSingle();

    if (error) {
      console.error('[RecordsService] loadRecord error:', error.message);
      return null;
    }
    return data;
  }

  async createRecord(record: Partial<MedicalRecord>): Promise<MedicalRecord> {
    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const { data, error } = await this.supabase
      .from('medical_records')
      .insert({
        user_id: userId,
        profile_id: profileId,
        original_file_name: record.original_file_name,
        storage_path: record.storage_path,
        report_date: record.report_date ?? null,
        lab_name: record.lab_name ?? null,
        situation_tag: record.situation_tag ?? null,
        situation_detail: record.situation_detail ?? null,
        user_notes: record.user_notes ?? null,
        processing_status: 'pending',
        // Report classification fields
        report_category: record.report_category ?? null,
        report_sub_type: record.report_sub_type ?? null,
        confidence_tier: record.confidence_tier ?? null,
        is_gold_standard: record.is_gold_standard ?? false,
        extraction_status: 'pending',
        extraction_strategy: record.extraction_strategy ?? null,
        feeds_into_organs: record.feeds_into_organs ?? [],
        // Duplicate detection fields
        file_hash: record.file_hash ?? null,
        file_size_bytes: record.file_size_bytes ?? null,
        // Smart Upload — composite PDF grouping
        upload_session_id: record.upload_session_id ?? null,
      })
      .select()
      .single();

    if (error) {
      console.error('[RecordsService] createRecord error:', error.message);
      throw error;
    }

    // Invalidate all analyses when new reports are uploaded — forces re-generation
    this.invalidateAnalyses().catch((err: unknown) =>
      console.warn('[RecordsService] Failed to invalidate analyses:', err),
    );

    return data;
  }

  async deleteRecord(recordId: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    // Get storage path before deleting
    const record = await this.loadRecord(recordId);

    // Delete results (cascade would handle it, but be explicit)
    await this.supabase
      .from('medical_record_results')
      .delete()
      .eq('medical_record_id', recordId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    // Delete record
    const { error } = await this.supabase
      .from('medical_records')
      .delete()
      .eq('id', recordId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[RecordsService] deleteRecord error:', error.message);
      throw error;
    }

    // Delete file(s) from storage (best-effort, don't throw if it fails)
    // Handles both legacy single-path and new JSON array formats
    if (record?.storage_path) {
      try {
        const paths = parseStoragePaths(record.storage_path);
        await this.supabase.storage('medical-records').remove(paths);
      } catch (storageErr) {
        console.warn('[RecordsService] Failed to delete storage file(s):', storageErr);
      }
    }
  }

  // ============================
  // Results CRUD
  // ============================

  /**
   * Load diagnostic test results (imaging/diagnostic reports like CT, MRI, ultrasound, etc.)
   * These are stored in the diagnostic_tests table with a JSONB results field.
   */
  async loadDiagnosticResults(recordId: string): Promise<any | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    try {
      // Use limit(1) + order instead of maybeSingle() — maybeSingle errors on multiple rows
      // which can happen if a report was re-processed with a different test_date
      const { data, error } = await this.supabase
        .from('diagnostic_tests')
        .select('*')
        .eq('source_document_id', recordId)
        .order('updated_at', { ascending: false })
        .limit(1);

      if (error) {
        console.warn('[RecordsService] loadDiagnosticResults error:', error.message);
        return null;
      }

      return data?.[0] ?? null;
    } catch (err) {
      console.warn('[RecordsService] loadDiagnosticResults exception:', err);
      return null;
    }
  }

  async loadRecordResults(recordId: string): Promise<MedicalRecordResult[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('medical_record_results')
      .select('*')
      .eq('medical_record_id', recordId)
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('test_name_standardized', { ascending: true });

    if (error) {
      console.error('[RecordsService] loadRecordResults error:', error.message);
      throw error;
    }
    return data ?? [];
  }

  async loadManualResults(): Promise<MedicalRecordResult[]> {
    const profileId = this.getProfileId();
    if (!profileId) return [];

    const userId = await this.getUserId();
    if (!userId) return [];

    const { data, error } = await this.supabase
      .from('medical_record_results')
      .select('*')
      .is('medical_record_id', null)
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .order('report_date', { ascending: false });

    if (error) {
      console.warn('[RecordsService] loadManualResults error:', error.message);
      return [];
    }
    return data ?? [];
  }

  async deleteRecordResults(recordId: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('medical_record_results')
      .delete()
      .eq('medical_record_id', recordId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.warn('[RecordsService] deleteRecordResults error:', error.message);
    }
  }

  async updateResult(resultId: string, updates: Partial<MedicalRecordResult>): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('medical_record_results')
      .update({
        value: updates.value,
        value_text: updates.value_text,
        unit: updates.unit,
        test_name_standardized: updates.test_name_standardized,
        user_verified: true,
      })
      .eq('id', resultId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[RecordsService] updateResult error:', error.message);
      throw error;
    }
  }

  /**
   * After a user edits a result, sync the change to biomarker_history
   * so "My Health Data", trends, and risk engines reflect the correction.
   * Uses direct UPDATE for speed, then fires a full backfill for consistency.
   */
  async syncBiomarkerAfterEdit(
    medicalRecordId: string,
    testNameStandardized: string,
    newValue: number | null,
    newValueText: string | null,
    unit: string | null,
  ): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    // Fast path: Direct update of biomarker_history for immediate consistency
    if (newValue != null && testNameStandardized) {
      try {
        const { error } = await this.supabase
          .from('biomarker_history')
          .update({ value: newValue, ...(unit ? { unit } : {}) })
          .eq('profile_id', profileId)
          .eq('report_id', medicalRecordId)
          .eq('biomarker_name', testNameStandardized);

        if (error) {
          console.warn('[RecordsService] Direct biomarker_history update failed:', error.message);
        } else {
          console.log(`[RecordsService] biomarker_history updated directly for ${testNameStandardized} → ${newValue}`);
        }
      } catch (err) {
        console.warn('[RecordsService] syncBiomarkerAfterEdit direct update error:', err);
      }
    }

    // Full backfill for complete consistency (handles status, unit normalization, ref ranges)
    this.backfillBiomarkers(userId, medicalRecordId);
  }

  async verifyAllResults(recordId: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('medical_record_results')
      .update({ user_verified: true })
      .eq('medical_record_id', recordId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[RecordsService] verifyAllResults error:', error.message);
      throw error;
    }
  }

  // ============================
  // Duplicate Detection
  // ============================

  /**
   * Compute SHA-256 hash of a file for duplicate detection.
   * Uses the Web Crypto API (available in all modern browsers).
   */
  async computeFileHash(file: File): Promise<string> {
    const buffer = await file.arrayBuffer();
    const hashBuffer = await crypto.subtle.digest('SHA-256', buffer);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }

  /**
   * Check if a file with the same hash already exists for this user/profile.
   * Returns the matching record if found, null otherwise.
   */
  async checkDuplicate(fileHash: string): Promise<MedicalRecord | null> {
    const profileId = this.getProfileId();
    if (!profileId) return null;

    const userId = await this.getUserId();
    if (!userId) return null;

    const { data, error } = await this.supabase
      .from('medical_records')
      .select('*')
      .eq('user_id', userId)
      .eq('profile_id', profileId)
      .eq('file_hash', fileHash)
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn('[RecordsService] checkDuplicate error:', error.message);
      return null;
    }
    return data;
  }

  /**
   * Compute a combined SHA-256 hash for multiple files.
   * For single file, returns the file hash directly.
   * For multiple files, hashes each individually then hashes the combined string.
   */
  async computeMultiFileHash(files: File[]): Promise<string> {
    if (files.length === 1) return this.computeFileHash(files[0]);
    const hashes: string[] = [];
    for (const file of files) {
      hashes.push(await this.computeFileHash(file));
    }
    const combined = new TextEncoder().encode(hashes.join('|'));
    const hashBuffer = await crypto.subtle.digest('SHA-256', combined);
    return Array.from(new Uint8Array(hashBuffer)).map(b => b.toString(16).padStart(2, '0')).join('');
  }

  // ============================
  // File Storage
  // ============================

  async uploadFile(file: File): Promise<string> {
    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    // Sanitize filename
    const sanitized = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const uniqueId = crypto.randomUUID().substring(0, 8);
    const storagePath = `${userId}/${uniqueId}-${sanitized}`;

    const { error } = await this.supabase
      .storage('medical-records')
      .upload(storagePath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (error) {
      console.error('[RecordsService] uploadFile error:', error.message);
      throw error;
    }

    return storagePath;
  }

  /**
   * Upload multiple files sequentially. Returns array of storage paths.
   */
  async uploadFiles(files: File[]): Promise<string[]> {
    const paths: string[] = [];
    for (const file of files) {
      paths.push(await this.uploadFile(file));
    }
    return paths;
  }

  async getRecordFileUrl(storagePath: string): Promise<string> {
    const { data } = await this.supabase
      .storage('medical-records')
      .createSignedUrl(storagePath, 3600); // 1 hour

    return data?.signedUrl ?? '';
  }

  // ============================
  // DICOM / CD File Storage
  // ============================

  /**
   * Upload a DICOM/CD file (ZIP, .dcm) to the dicom-files bucket.
   * Updates the medical_records row with dicom metadata.
   * Max file size: 500 MB.
   */
  async uploadDicomFile(recordId: string, file: File): Promise<void> {
    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    const storagePath = `${userId}/${recordId}/dicom_${file.name}`;

    // Mark as uploading
    await this.supabase
      .from('medical_records')
      .update({
        dicom_upload_status: 'uploading',
        dicom_file_size_bytes: file.size,
      })
      .eq('id', recordId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    try {
      const { error: uploadError } = await this.supabase
        .storage('dicom-files')
        .upload(storagePath, file, {
          contentType: file.type || 'application/octet-stream',
          upsert: true,
        });

      if (uploadError) {
        // Mark as failed
        await this.supabase
          .from('medical_records')
          .update({ dicom_upload_status: 'failed' })
          .eq('id', recordId)
          .eq('user_id', userId)
          .eq('profile_id', profileId);
        throw uploadError;
      }

      // Mark as completed
      await this.supabase
        .from('medical_records')
        .update({
          dicom_storage_path: storagePath,
          dicom_upload_status: 'completed',
          dicom_file_size_bytes: file.size,
        })
        .eq('id', recordId)
        .eq('user_id', userId)
        .eq('profile_id', profileId);

      console.log('[RecordsService] DICOM file uploaded:', storagePath, `(${(file.size / 1024 / 1024).toFixed(1)} MB)`);
    } catch (err) {
      console.error('[RecordsService] uploadDicomFile error:', err);
      throw err;
    }
  }

  /**
   * Get a signed download URL for the DICOM file.
   * URL valid for 1 hour.
   */
  async getDicomFileUrl(dicomStoragePath: string): Promise<string> {
    const { data } = await this.supabase
      .storage('dicom-files')
      .createSignedUrl(dicomStoragePath, 3600); // 1 hour

    return data?.signedUrl ?? '';
  }

  /**
   * Delete the DICOM file from storage and clear the record fields.
   */
  async deleteDicomFile(recordId: string): Promise<void> {
    const userId = await this.getUserId();
    if (!userId) return;

    const profileId = this.getProfileId();
    if (!profileId) return;

    // Get the current DICOM path
    const record = await this.loadRecord(recordId);
    if (record?.dicom_storage_path) {
      try {
        await this.supabase.storage('dicom-files').remove([record.dicom_storage_path]);
      } catch (err) {
        console.warn('[RecordsService] Failed to delete DICOM file from storage:', err);
      }
    }

    // Clear DICOM fields from record
    await this.supabase
      .from('medical_records')
      .update({
        dicom_storage_path: null,
        dicom_file_size_bytes: null,
        dicom_upload_status: null,
      })
      .eq('id', recordId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);
  }

  // ============================
  // Processing (Edge Function)
  // ============================

  async triggerProcessing(record: MedicalRecord): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const request: ProcessRecordRequest = {
      record_id: record.id!,
      storage_path: record.storage_path,
      original_file_name: record.original_file_name,
      situation_tag: record.situation_tag ?? undefined,
      situation_detail: record.situation_detail ?? undefined,
      user_id: userId,
      profile_id: profileId,
    };

    console.log('[RecordsService] triggerProcessing — invoking edge function (fire-and-forget):', JSON.stringify(request));

    // First, reset the record status to 'processing' so UI updates immediately
    await this.supabase
      .from('medical_records')
      .update({ processing_status: 'processing', error_message: null })
      .eq('id', record.id!)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    // Fire-and-forget: The edge function takes 30-90 seconds for PDF processing.
    // It updates the DB directly when done, so polling will pick up the result.
    // Don't await — just kick it off.
    this.supabase.functions().invoke('process-medical-record', {
      body: request,
    }).then(({ data, error }) => {
      if (error) {
        console.error('[RecordsService] Edge function invocation error:', error);
        // Mark record as failed so polling picks it up instead of stuck "processing"
        this.supabase
          .from('medical_records')
          .update({ processing_status: 'failed', error_message: `Edge function error: ${error.message ?? error}` })
          .eq('id', record.id!)
          .eq('user_id', userId)
          .eq('profile_id', profileId)
          .then(() => {});
      } else {
        console.log('[RecordsService] Edge function completed:', JSON.stringify(data));

        // Fire-and-forget: backfill biomarker_history for longitudinal tracking
        this.backfillBiomarkers(userId, record.id!);
      }
    }).catch((err: unknown) => {
      console.error('[RecordsService] Edge function call failed:', err);
      // Mark record as failed so it doesn't stay stuck in "processing"
      this.supabase
        .from('medical_records')
        .update({ processing_status: 'failed', error_message: `Invocation failed: ${err instanceof Error ? err.message : String(err)}` })
        .eq('id', record.id!)
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .then(() => {});
    });
  }

  /**
   * Trigger category-specific AI extraction for non-blood-test reports.
   * Calls the process-categorized-report edge function.
   * Fire-and-forget — polling handles status.
   */
  async triggerCategorizedProcessing(record: MedicalRecord): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const request = {
      record_id: record.id!,
      storage_path: record.storage_path,
      original_file_name: record.original_file_name,
      report_category: record.report_category,
      report_sub_type: record.report_sub_type,
      situation_tag: record.situation_tag ?? undefined,
      situation_detail: record.situation_detail ?? undefined,
      user_id: userId,
      profile_id: profileId,
    };

    console.log('[RecordsService] triggerCategorizedProcessing:', JSON.stringify(request));

    // Update status to processing
    await this.supabase
      .from('medical_records')
      .update({
        processing_status: 'processing',
        extraction_status: 'processing',
        error_message: null,
      })
      .eq('id', record.id!)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    // Fire-and-forget
    this.supabase.functions().invoke('process-categorized-report', {
      body: request,
    }).then(({ data, error }) => {
      if (error) {
        console.error('[RecordsService] Categorized extraction error:', error);
        // Mark record as failed so polling picks it up
        this.supabase
          .from('medical_records')
          .update({
            processing_status: 'failed',
            extraction_status: 'failed',
            error_message: `Edge function error: ${error.message ?? error}`,
          })
          .eq('id', record.id!)
          .eq('user_id', userId)
          .eq('profile_id', profileId)
          .then(() => {});
      } else {
        console.log('[RecordsService] Categorized extraction completed:', JSON.stringify(data));
      }
    }).catch((err: unknown) => {
      console.error('[RecordsService] Categorized extraction failed:', err);
      // Mark record as failed so it doesn't stay stuck in "processing"
      this.supabase
        .from('medical_records')
        .update({
          processing_status: 'failed',
          extraction_status: 'failed',
          error_message: `Invocation failed: ${err instanceof Error ? err.message : String(err)}`,
        })
        .eq('id', record.id!)
        .eq('user_id', userId)
        .eq('profile_id', profileId)
        .then(() => {});
    });
  }

  // ============================
  // Smart Upload — Classification + Multi-Record Processing
  // ============================

  /**
   * Call the classify-medical-report edge function to detect report types.
   */
  async classifyReport(storagePaths: string[], originalFileNames: string[]): Promise<ClassificationResult> {
    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    const { data, error } = await this.supabase.functions().invoke('classify-medical-report', {
      body: {
        storage_paths: storagePaths,
        original_file_names: originalFileNames,
        user_id: userId,
        profile_id: profileId,
      },
    });

    if (error) {
      console.error('[RecordsService] classifyReport edge function error:', error);
      return { success: false, is_composite: false, total_pages_detected: 0, sections: [], error: error.message, fallback: true };
    }

    if (!data?.success) {
      console.warn('[RecordsService] classifyReport failed:', data?.error);
      return { success: false, is_composite: false, total_pages_detected: 0, sections: [], error: data?.error, fallback: true };
    }

    return data as ClassificationResult;
  }

  /**
   * Smart Upload: Classify a report, then create N records (one per detected section)
   * and trigger the correct processing pipeline for each.
   *
   * @param files - Already uploaded files
   * @param storagePaths - Storage paths from uploadFiles()
   * @param fileHash - Pre-computed file hash
   * @param fileSizeBytes - Total file size
   * @param sections - Detected sections from classifyReport()
   * @param metadata - Shared metadata (report_date, lab_name, situation_tag, etc.)
   */
  async processClassifiedSections(
    storagePaths: string[],
    originalFileNames: string[],
    fileHash: string,
    fileSizeBytes: number,
    sections: ClassificationSection[],
    metadata: {
      report_date?: string | null;
      lab_name?: string | null;
      situation_tag?: string | null;
      situation_detail?: string | null;
      user_notes?: string | null;
    },
  ): Promise<SmartUploadResult> {
    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    const profileId = this.getProfileId();
    if (!profileId) throw new Error('No active profile');

    // Generate upload_session_id for composite reports
    const uploadSessionId = sections.length > 1 ? crypto.randomUUID() : null;

    // Storage path: JSON array of all paths, or single path
    const storagePathValue = storagePaths.length === 1
      ? storagePaths[0]
      : JSON.stringify(storagePaths);

    const originalFileName = originalFileNames.join(', ');
    const records: MedicalRecord[] = [];

    for (const section of sections) {
      const categoryDef = getReportCategory(section.category);

      const record = await this.createRecord({
        original_file_name: originalFileName,
        storage_path: storagePathValue,
        report_date: metadata.report_date,
        lab_name: metadata.lab_name,
        situation_tag: metadata.situation_tag as any,
        situation_detail: metadata.situation_detail,
        user_notes: metadata.user_notes,
        report_category: section.category,
        report_sub_type: section.sub_type,
        confidence_tier: categoryDef?.confidenceTier ?? 'screening',
        is_gold_standard: categoryDef?.goldBadge ?? false,
        extraction_strategy: categoryDef?.extractionStrategy ?? 'generic',
        feeds_into_organs: categoryDef?.feedsIntoOrgans ?? [],
        file_hash: fileHash,
        file_size_bytes: fileSizeBytes,
        upload_session_id: uploadSessionId,
      });

      records.push(record);

      // Trigger the appropriate processing pipeline (fire-and-forget)
      if (section.category === 'blood_test') {
        this.triggerProcessing(record).catch(err =>
          console.error('[RecordsService] Smart upload triggerProcessing error:', err),
        );
      } else {
        this.triggerCategorizedProcessing(record).catch(err =>
          console.error('[RecordsService] Smart upload triggerCategorizedProcessing error:', err),
        );
      }
    }

    console.log(
      `[RecordsService] Smart upload complete: ${records.length} record(s) created, ` +
      `session=${uploadSessionId}, categories=[${sections.map(s => s.category).join(', ')}]`,
    );

    return {
      records,
      classification: {
        success: true,
        is_composite: sections.length > 1,
        total_pages_detected: 0,
        sections,
      },
      upload_session_id: uploadSessionId,
    };
  }

  /**
   * Update a record's category (for reclassification).
   */
  async updateRecordCategory(
    recordId: string,
    category: string,
    subType: string | null,
    confidenceTier: string,
    isGoldStandard: boolean,
    extractionStrategy: string,
    feedsIntoOrgans: string[],
  ): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('medical_records')
      .update({
        report_category: category,
        report_sub_type: subType,
        confidence_tier: confidenceTier,
        is_gold_standard: isGoldStandard,
        extraction_strategy: extractionStrategy,
        feeds_into_organs: feedsIntoOrgans,
      })
      .eq('id', recordId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[RecordsService] updateRecordCategory error:', error.message);
      throw error;
    }
  }

  // ============================
  // Test Catalog
  // ============================

  async loadTestCatalog(): Promise<TestCatalogEntry[]> {
    // Return cached if available
    if (this.catalogCache) return this.catalogCache;

    const { data, error } = await this.supabase
      .from('test_catalog')
      .select('*')
      .order('category', { ascending: true })
      .order('standardized_name', { ascending: true });

    if (error) {
      console.warn('[RecordsService] loadTestCatalog error:', error.message, error.code);
      return [];
    }

    this.catalogCache = data ?? [];
    return this.catalogCache;
  }

  async updateRecordDate(recordId: string, reportDate: string): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) return;

    const { error } = await this.supabase
      .from('medical_records')
      .update({ report_date: reportDate })
      .eq('id', recordId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);

    if (error) {
      console.error('[RecordsService] updateRecordDate error:', error.message);
      throw error;
    }

    // Also update report_date on all results for this record
    await this.supabase
      .from('medical_record_results')
      .update({ report_date: reportDate })
      .eq('medical_record_id', recordId)
      .eq('user_id', userId)
      .eq('profile_id', profileId);
  }

  // ============================
  // Manual Entry
  // ============================

  async addManualResult(data: {
    test_catalog_id: string;
    test_name_standardized: string;
    value: number | null;
    value_text: string | null;
    unit: string;
    report_date: string;
    notes: string;
  }): Promise<void> {
    const profileId = this.getProfileId();
    if (!profileId) return;

    const userId = await this.getUserId();
    if (!userId) throw new Error('Not authenticated');

    // Determine status using StatusEngine (sex-aware + borderline/critical + text)
    let statusFlag = 'normal';
    if (this.catalogCache) {
      const catalogEntry = this.catalogCache.find(c => c.id === data.test_catalog_id) ?? null;
      // Get user sex for sex-specific ranges
      let userSex: string | null = null;
      try {
        const { data: profileData } = await this.supabase
          .from('user_profiles')
          .select('sex')
          .eq('user_id', userId)
          .eq('profile_id', profileId)
          .maybeSingle();
        userSex = profileData?.sex ?? null;
      } catch { /* ignore — will use default range */ }

      const result = this.statusEngine.computeStatus(data.value, catalogEntry, userSex, null, null, data.value_text);
      statusFlag = result.status;
    }

    const { error } = await this.supabase
      .from('medical_record_results')
      .insert({
        medical_record_id: null,
        user_id: userId,
        profile_id: profileId,
        test_name_original: data.test_name_standardized,
        test_name_standardized: data.test_name_standardized,
        value: data.value,
        value_text: data.value_text,
        unit: data.unit,
        status_flag: statusFlag,
        report_date: data.report_date,
        user_verified: true,
        test_catalog_id: data.test_catalog_id,
        situation_tag: null,
        situation_detail: data.notes || null,
      });

    if (error) {
      console.error('[RecordsService] addManualResult error:', error.message);
      throw error;
    }
  }

  // ============================
  // Biomarker Backfill (longitudinal tracking)
  // ============================

  /**
   * Fire-and-forget: Invoke backfill-biomarkers edge function to populate
   * biomarker_history table after a report is processed.
   */
  private backfillBiomarkers(userId: string, reportId: string): void {
    const profileId = this.getProfileId();
    if (!profileId) return;

    this.supabase.functions().invoke('backfill-biomarkers', {
      body: { user_id: userId, report_id: reportId, profile_id: profileId },
    }).then(({ data, error }) => {
      if (error) {
        console.warn('[RecordsService] Biomarker backfill error:', error);
      } else {
        console.log('[RecordsService] Biomarker backfill completed:', JSON.stringify(data));
        // Refresh treatment target progress after backfill (fire-and-forget)
        this.longitudinalService.refreshAllTargets().catch(() => {});
        // Recompute health scores with new biomarker data (fire-and-forget)
        const scoreProfileId = this.healthProfileService.activeProfileId();
        if (scoreProfileId) {
          this.healthScoreService.computeScore(scoreProfileId).then(score => {
            console.log(`[RecordsService] Health score recomputed after backfill: ${score.overall_score}`);
          }).catch(err => {
            console.warn('[RecordsService] Health score recomputation failed:', err);
          });
        }

        // Create timeline event for the processed report (fire-and-forget)
        const biomarkerCount = data?.inserted ?? data?.biomarkers_inserted ?? 0;
        this.healthEventsService.createEvent({
          event_type: 'record_upload',
          title: `Blood report processed${biomarkerCount ? ` — ${biomarkerCount} biomarkers extracted` : ''}`,
          category: 'medical',
          severity: 'info',
          related_id: reportId,
        }).catch(err => console.warn('[RecordsService] Timeline event failed:', err));
      }
    }).catch((err: unknown) => {
      console.warn('[RecordsService] Biomarker backfill failed:', err);
    });
  }

  // ============================
  // Chat Context (for AI doctor)
  // ============================

  async loadRecordsSummaryForChat(): Promise<string | null> {
    try {
      const records = await this.loadRecords();
      const completedRecords = records.filter(r => r.processing_status === 'completed');
      if (completedRecords.length === 0) return null;

      // Load catalog for category grouping
      const catalog = await this.loadTestCatalog();
      const catalogMap = new Map<string, TestCatalogEntry>();
      for (const entry of catalog) {
        catalogMap.set(entry.id, entry);
      }

      // Load results for the 5 most recent completed records
      const recentRecords = completedRecords.slice(0, 5);
      const sections: string[] = ['RECENT LAB REPORTS:'];

      for (const record of recentRecords) {
        const results = await this.loadRecordResults(record.id!);
        const date = record.report_date ?? record.created_at?.substring(0, 10) ?? 'Unknown date';
        const lab = record.lab_name ?? 'Unknown lab';
        const context = record.situation_tag
          ? ` (${record.situation_tag.replace(/_/g, ' ')})`
          : '';

        sections.push(`\n${record.report_type ?? 'Report'} -- ${lab}, ${date}${context}:`);

        // Group by category
        const groups = new Map<string, MedicalRecordResult[]>();
        for (const r of results) {
          const catEntry = r.test_catalog_id ? catalogMap.get(r.test_catalog_id) : null;
          const category = catEntry?.category ?? 'Other';
          if (!groups.has(category)) groups.set(category, []);
          groups.get(category)!.push(r);
        }

        // Sort by CATEGORY_ORDER
        const sortedCategories = [...groups.keys()].sort((a, b) => {
          const ia = CATEGORY_ORDER.indexOf(a);
          const ib = CATEGORY_ORDER.indexOf(b);
          return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
        });

        for (const cat of sortedCategories) {
          sections.push(`  [${CATEGORY_LABELS[cat] ?? cat}]`);
          for (const r of groups.get(cat)!) {
            let line = `  - ${r.test_name_standardized ?? r.test_name_original}: ${r.value ?? r.value_text ?? 'N/A'} ${r.unit ?? ''}`;
            if (r.status_flag && r.status_flag !== 'normal' && r.status_flag !== 'good' && r.status_flag !== 'excellent') {
              line += ` [${r.status_flag.toUpperCase()}]`;
            }
            if (r.reference_range_text) {
              line += ` (ref: ${r.reference_range_text})`;
            }
            sections.push(line);
          }
        }
      }

      return sections.join('\n');
    } catch (err) {
      console.error('[RecordsService] loadRecordsSummaryForChat error:', err);
      return null;
    }
  }
}
