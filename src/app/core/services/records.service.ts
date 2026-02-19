import { Injectable } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { StatusEngineService } from './status-engine.service';
import { LongitudinalService } from './longitudinal.service';
import { HealthProfileService } from './health-profile.service';
import { HealthScoreService } from './health-score.service';
import { HealthEventsService } from './health-events.service';
import {
  MedicalRecord,
  MedicalRecordResult,
  ProcessRecordRequest,
  ProcessRecordResponse,
  TestCatalogEntry,
  CATEGORY_ORDER,
  CATEGORY_LABELS,
} from '../models/medical-record.model';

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
    return data ?? [];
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
      })
      .select()
      .single();

    if (error) {
      console.error('[RecordsService] createRecord error:', error.message);
      throw error;
    }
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

    // Delete file from storage (best-effort, don't throw if it fails)
    if (record?.storage_path) {
      try {
        await this.supabase.storage('medical-records').remove([record.storage_path]);
      } catch (storageErr) {
        console.warn('[RecordsService] Failed to delete storage file:', storageErr);
      }
    }
  }

  // ============================
  // Results CRUD
  // ============================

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

  async getRecordFileUrl(storagePath: string): Promise<string> {
    const { data } = await this.supabase
      .storage('medical-records')
      .createSignedUrl(storagePath, 3600); // 1 hour

    return data?.signedUrl ?? '';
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
      } else {
        console.log('[RecordsService] Edge function completed:', JSON.stringify(data));

        // Fire-and-forget: backfill biomarker_history for longitudinal tracking
        this.backfillBiomarkers(userId, record.id!);
      }
    }).catch((err: unknown) => {
      console.error('[RecordsService] Edge function call failed:', err);
    });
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
