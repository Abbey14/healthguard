import { Component, OnInit, OnDestroy, signal, computed } from '@angular/core';
import { RecordsService } from '../../core/services/records.service';
import { NotificationService } from '../../core/services/notification.service';
import { ProfileService, FullProfile } from '../../core/services/profile.service';
import { DiagnosticService } from '../../core/services/diagnostic.service';
import {
  MedicalRecord,
  MedicalRecordResult,
  TestCatalogEntry,
  SituationTag,
} from '../../core/models/medical-record.model';
import { RecordsListComponent } from './components/records-list.component';
import { RecordUploadComponent } from './components/record-upload.component';
import { RecordDetailComponent } from './components/record-detail.component';
import { AllResultsComponent } from './components/all-results.component';
import { TrendsComponent } from './components/trends/trends.component';
import { ManualEntryComponent, ManualEntryData } from './components/manual-entry.component';

type Tab = 'reports' | 'all-results' | 'trends' | 'manual-entry';
type ReportsView = 'list' | 'upload' | 'detail';

@Component({
  selector: 'app-records',
  standalone: true,
  imports: [
    RecordsListComponent, RecordUploadComponent, RecordDetailComponent,
    AllResultsComponent, TrendsComponent, ManualEntryComponent,
  ],
  template: `
    <div class="space-y-5 pb-8 animate-fade-in">

      <!-- ============================================ -->
      <!-- Header                                        -->
      <!-- ============================================ -->
      <header class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="font-display text-2xl font-bold text-gray-900">Medical Records</h1>
          <p class="text-sm text-gray-500 mt-1">Upload reports, track results, and monitor trends across all your lab tests.</p>
        </div>
        <button
          (click)="runStatusAudit()"
          [disabled]="auditRunning()"
          class="btn-secondary btn-sm w-full sm:w-auto shrink-0"
          [class.opacity-50]="auditRunning()"
          [class.cursor-not-allowed]="auditRunning()"
        >
          @if (auditRunning()) {
            <div class="w-3.5 h-3.5 border-2 border-current border-t-transparent rounded-full animate-spin"></div>
            Auditing...
          } @else {
            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
            Audit Statuses
          }
        </button>
      </header>

      <!-- ============================================ -->
      <!-- Audit Result Banner                           -->
      <!-- ============================================ -->
      @if (auditResult(); as result) {
        <div class="rounded-2xl shadow-soft p-4 border"
          [class]="result.corrections_count > 0 ? 'bg-success-50 border-success-200' : 'bg-primary-50 border-primary-200'">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-2">
              @if (result.corrections_count > 0) {
                <div class="w-8 h-8 rounded-xl bg-success-100 flex items-center justify-center shrink-0">
                  <svg class="w-4 h-4 text-success-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                </div>
                <span class="text-xs font-semibold text-success-700">{{ result.corrections_count }} status corrections applied</span>
              } @else {
                <div class="w-8 h-8 rounded-xl bg-primary-100 flex items-center justify-center shrink-0">
                  <svg class="w-4 h-4 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
                  </svg>
                </div>
                <span class="text-xs font-semibold text-primary-700">All {{ result.total_results }} test statuses verified correct</span>
              }
            </div>
            <button (click)="auditResult.set(null)" class="text-gray-400 hover:text-gray-600 transition-colors">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
              </svg>
            </button>
          </div>
          @if (result.corrections_count > 0) {
            <div class="mt-2 space-y-1 pl-10">
              @for (c of result.corrections; track c.test_name) {
                <p class="text-[10px] text-success-600">
                  {{ c.test_name }}: <span class="line-through opacity-60">{{ c.from }}</span> &rarr; <span class="font-semibold">{{ c.to }}</span>
                  <span class="opacity-50 ml-1">{{ c.reasoning }}</span>
                </p>
              }
            </div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- Loading State                                 -->
      <!-- ============================================ -->
      @if (loading()) {
        <div class="flex items-center justify-center py-24">
          <div class="text-center">
            <div class="w-14 h-14 rounded-2xl gradient-primary flex items-center justify-center mx-auto mb-4">
              <svg class="animate-spin h-6 w-6 text-white" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
              </svg>
            </div>
            <p class="text-sm font-medium text-gray-500">Loading medical records...</p>
          </div>
        </div>
      } @else if (initError()) {
        <!-- ============================================ -->
        <!-- Error / Setup Required State                  -->
        <!-- ============================================ -->
        <div class="rounded-2xl shadow-soft bg-white border border-gray-100 p-8 text-center">
          <div class="w-14 h-14 rounded-2xl bg-warning-50 flex items-center justify-center mx-auto mb-4">
            <svg class="w-7 h-7 text-warning-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
          <h3 class="text-lg font-semibold font-display text-gray-900 mb-2">Setup Required</h3>
          <p class="text-sm text-gray-500 mb-5 max-w-md mx-auto">Medical records tables haven't been created yet. Please run migrations 004_medical_records.sql and 005_test_catalog.sql in Supabase.</p>
          <button (click)="initialize()" class="btn-primary btn-md">
            Retry
          </button>
        </div>
      } @else {
        <!-- ============================================ -->
        <!-- Tab Navigation                                -->
        <!-- ============================================ -->
        <div class="rounded-2xl shadow-soft bg-white border border-gray-100 overflow-hidden">
          <nav class="tab-bar px-2">
            @for (tab of tabs; track tab.id) {
              <button
                (click)="switchTab(tab.id)"
                [class]="'tab-item ' + (activeTab() === tab.id ? 'tab-active' : 'tab-inactive')"
              >
                <span class="w-4 h-4" [innerHTML]="tab.icon"></span>
                {{ tab.label }}
                @if (tab.id === 'all-results' && totalResultsCount() > 0) {
                  <span class="inline-flex items-center gap-1 font-medium rounded-full border px-2 py-0.5 text-xs bg-gray-100 text-gray-700 border-gray-200">{{ totalResultsCount() }}</span>
                }
              </button>
            }
          </nav>
        </div>

        <!-- ============================================ -->
        <!-- TAB 1: Reports                                -->
        <!-- ============================================ -->
        @if (activeTab() === 'reports') {
          @if (reportsView() === 'list') {
            <app-records-list
              [records]="filteredRecords()"
              (uploadClicked)="showUpload()"
              (recordSelected)="viewRecord($event)"
              (recordDeleted)="deleteRecord($event)"
              (searchChanged)="searchQuery.set($event)"
              (filterChanged)="filterTag.set($event)"
            />
          }

          @if (reportsView() === 'upload') {
            <app-record-upload
              (uploadComplete)="onUploadComplete($event)"
              (cancelled)="showList()"
            />
          }

          @if (reportsView() === 'detail') {
            <app-record-detail
              [record]="selectedRecord()!"
              [results]="selectedResults()"
              [testCatalog]="testCatalog()"
              (backClicked)="showList()"
              (resultUpdated)="onResultUpdated($event)"
              (allVerified)="onAllVerified()"
              (retryClicked)="onRetryProcessing()"
              (dateEntered)="onDateEntered($event)"
            />
          }
        }

        <!-- ============================================ -->
        <!-- TAB 2: All Results                            -->
        <!-- ============================================ -->
        @if (activeTab() === 'all-results') {
          <app-all-results
            [records]="records()"
            [allResults]="allResultsMap()"
            [testCatalog]="testCatalog()"
            (viewReport)="viewReportFromAllResults($event)"
          />
        }

        <!-- ============================================ -->
        <!-- TAB 3: Trends                                 -->
        <!-- ============================================ -->
        @if (activeTab() === 'trends') {
          <app-trends
            [records]="records()"
            [allResults]="allResultsMap()"
            [testCatalog]="testCatalog()"
            [profile]="profile()"
          />
        }

        <!-- ============================================ -->
        <!-- TAB 4: Manual Entry                           -->
        <!-- ============================================ -->
        @if (activeTab() === 'manual-entry') {
          <app-manual-entry
            [testCatalog]="testCatalog()"
            (entrySubmitted)="onManualEntry($event)"
          />
        }
      }
    </div>
  `,
})
export class RecordsComponent implements OnInit, OnDestroy {
  // State
  loading = signal(true);
  initError = signal(false);
  activeTab = signal<Tab>('reports');
  reportsView = signal<ReportsView>('list');
  records = signal<MedicalRecord[]>([]);
  selectedRecord = signal<MedicalRecord | null>(null);
  selectedResults = signal<MedicalRecordResult[]>([]);
  testCatalog = signal<TestCatalogEntry[]>([]);
  allResultsMap = signal<Map<string, MedicalRecordResult[]>>(new Map());
  profile = signal<FullProfile | null>(null);
  searchQuery = signal('');
  filterTag = signal<SituationTag | ''>('');
  auditRunning = signal(false);
  auditResult = signal<{ corrections_count: number; total_results: number; corrections: { test_name: string; from: string; to: string; reasoning: string }[] } | null>(null);

  private pollTimer: ReturnType<typeof setInterval> | null = null;

  tabs = [
    { id: 'reports' as Tab, label: 'Reports', icon: '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>' },
    { id: 'all-results' as Tab, label: 'All Results', icon: '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"/></svg>' },
    { id: 'trends' as Tab, label: 'Trends', icon: '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z"/></svg>' },
    { id: 'manual-entry' as Tab, label: 'Manual Entry', icon: '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>' },
  ];

  filteredRecords = computed(() => {
    let recs = this.records();
    const query = this.searchQuery().toLowerCase();
    const tag = this.filterTag();

    if (query) {
      recs = recs.filter(
        r =>
          r.original_file_name.toLowerCase().includes(query) ||
          (r.lab_name?.toLowerCase().includes(query) ?? false) ||
          (r.report_type?.toLowerCase().includes(query) ?? false),
      );
    }

    if (tag) {
      recs = recs.filter(r => r.situation_tag === tag);
    }

    return recs;
  });

  totalResultsCount = computed(() => {
    let count = 0;
    for (const results of this.allResultsMap().values()) {
      count += results.length;
    }
    return count;
  });

  constructor(
    private recordsService: RecordsService,
    private notifications: NotificationService,
    private profileService: ProfileService,
    private diagnosticService: DiagnosticService,
  ) {}

  async ngOnInit() {
    await this.initialize();
  }

  ngOnDestroy() {
    this.stopPolling();
  }

  async initialize() {
    try {
      this.loading.set(true);
      this.initError.set(false);

      // Load records, catalog, and profile in parallel
      const [records, catalog, fullProfile] = await Promise.all([
        this.recordsService.loadRecords(),
        this.recordsService.loadTestCatalog(),
        this.profileService.loadFullProfile().catch(err => {
          console.warn('[RecordsComponent] Could not load profile:', err);
          return null;
        }),
      ]);

      this.records.set(records);
      this.testCatalog.set(catalog);
      this.profile.set(fullProfile);

      // Pre-load all results for completed records (for All Results + Trends tabs)
      await this.loadAllResults(records);

      this.loading.set(false);
    } catch (err: any) {
      if (err?.code === 'PGRST205' || err?.code === '42P01' || err?.message?.includes('Could not find the table')) {
        console.warn('[RecordsComponent] Tables not created yet');
      } else {
        console.error('[RecordsComponent] initialize error:', err);
        this.notifications.error('Failed to load medical records');
      }
      this.initError.set(true);
      this.loading.set(false);
    }
  }

  private async loadAllResults(records: MedicalRecord[]) {
    const completed = records.filter(r => r.processing_status === 'completed');
    const map = new Map<string, MedicalRecordResult[]>();

    // Load in batches for performance + manual results
    const promises = completed.map(async (record) => {
      try {
        const results = await this.recordsService.loadRecordResults(record.id!);
        map.set(record.id!, results);
      } catch (err) {
        console.warn(`[RecordsComponent] Failed to load results for ${record.id}:`, err);
      }
    });

    // Also load manual entries (no linked record)
    promises.push(
      this.recordsService.loadManualResults().then(manualResults => {
        if (manualResults.length > 0) {
          map.set('__manual__', manualResults);
        }
      }).catch(err => {
        console.warn('[RecordsComponent] Failed to load manual results:', err);
      }),
    );

    await Promise.all(promises);
    this.allResultsMap.set(map);
  }

  // ============================
  // Tab navigation
  // ============================

  switchTab(tab: Tab) {
    this.stopPolling();
    this.activeTab.set(tab);
    if (tab === 'reports') {
      this.reportsView.set('list');
    }
  }

  // ============================
  // Reports tab views
  // ============================

  showList() {
    this.stopPolling();
    this.reportsView.set('list');
  }

  showUpload() {
    this.reportsView.set('upload');
  }

  async onUploadComplete(record: MedicalRecord) {
    this.records.update(recs => [record, ...recs]);
    this.reportsView.set('list');
    this.notifications.success('Report uploaded! Processing will take a moment.');
  }

  async viewRecord(record: MedicalRecord) {
    try {
      this.selectedRecord.set(record);
      const results = await this.recordsService.loadRecordResults(record.id!);
      this.selectedResults.set(results);
      this.reportsView.set('detail');

      if (record.processing_status === 'pending' || record.processing_status === 'processing') {
        this.startPolling(record.id!);
      }
    } catch (err) {
      console.error('[RecordsComponent] viewRecord error:', err);
      this.notifications.error('Failed to load record details');
    }
  }

  viewReportFromAllResults(recordId: string) {
    const record = this.records().find(r => r.id === recordId);
    if (record) {
      this.activeTab.set('reports');
      this.viewRecord(record);
    }
  }

  async deleteRecord(record: MedicalRecord) {
    try {
      await this.recordsService.deleteRecord(record.id!);
      this.records.update(recs => recs.filter(r => r.id !== record.id));
      // Remove from allResultsMap too
      this.allResultsMap.update(map => {
        const newMap = new Map(map);
        newMap.delete(record.id!);
        return newMap;
      });
      this.notifications.success('Record deleted');
    } catch (err) {
      console.error('[RecordsComponent] deleteRecord error:', err);
      this.notifications.error('Failed to delete record');
    }
  }

  async onResultUpdated(result: MedicalRecordResult) {
    try {
      await this.recordsService.updateResult(result.id!, result);
      const recordId = this.selectedRecord()?.id;
      if (recordId) {
        const results = await this.recordsService.loadRecordResults(recordId);
        this.selectedResults.set(results);
        // Update allResultsMap
        this.allResultsMap.update(map => {
          const newMap = new Map(map);
          newMap.set(recordId, results);
          return newMap;
        });
      }
      this.notifications.success('Result updated');
    } catch (err) {
      console.error('[RecordsComponent] onResultUpdated error:', err);
      this.notifications.error('Failed to update result');
    }
  }

  async onAllVerified() {
    try {
      const recordId = this.selectedRecord()?.id;
      if (!recordId) return;
      await this.recordsService.verifyAllResults(recordId);
      const results = await this.recordsService.loadRecordResults(recordId);
      this.selectedResults.set(results);
      this.allResultsMap.update(map => {
        const newMap = new Map(map);
        newMap.set(recordId, results);
        return newMap;
      });
      this.notifications.success('All results confirmed');
    } catch (err) {
      console.error('[RecordsComponent] onAllVerified error:', err);
      this.notifications.error('Failed to verify results');
    }
  }

  async onRetryProcessing() {
    const record = this.selectedRecord();
    if (!record) return;

    try {
      // Delete any existing results from previous failed processing
      try {
        await this.recordsService.deleteRecordResults(record.id!);
      } catch {
        // Ignore — may not have any results
      }

      await this.recordsService.triggerProcessing(record);

      // Update local state immediately — the edge function runs in background
      this.selectedRecord.set({
        ...record,
        processing_status: 'processing',
        error_message: null,
      });
      this.selectedResults.set([]);

      // Start polling to pick up the result when the edge function finishes
      this.startPolling(record.id!);
      this.notifications.success('Reprocessing started — this may take up to a minute.');
    } catch (err) {
      console.error('[RecordsComponent] onRetryProcessing error:', err);
      this.notifications.error('Failed to start reprocessing');
    }
  }

  async onDateEntered(date: string) {
    const record = this.selectedRecord();
    if (!record) return;

    try {
      await this.recordsService.updateRecordDate(record.id!, date);
      const updated = await this.recordsService.loadRecord(record.id!);
      if (updated) {
        this.selectedRecord.set(updated);
        this.records.update(recs =>
          recs.map(r => (r.id === record.id ? updated : r)),
        );
      }
      this.notifications.success('Report date saved');
    } catch (err) {
      console.error('[RecordsComponent] onDateEntered error:', err);
      this.notifications.error('Failed to save date');
    }
  }

  // ============================
  // Manual Entry
  // ============================

  async onManualEntry(data: ManualEntryData) {
    try {
      await this.recordsService.addManualResult(data);
      // Refresh all results
      await this.loadAllResults(this.records());
      this.notifications.success('Test result saved');
    } catch (err) {
      console.error('[RecordsComponent] onManualEntry error:', err);
      this.notifications.error('Failed to save result');
    }
  }

  // ============================
  // Polling for processing status
  // ============================

  private startPolling(recordId: string) {
    this.stopPolling();
    this.pollTimer = setInterval(async () => {
      try {
        const updated = await this.recordsService.loadRecord(recordId);
        if (!updated) return;

        this.selectedRecord.set(updated);

        if (updated.processing_status === 'completed' || updated.processing_status === 'failed') {
          this.stopPolling();

          if (updated.processing_status === 'completed') {
            const results = await this.recordsService.loadRecordResults(recordId);
            this.selectedResults.set(results);
            this.records.update(recs =>
              recs.map(r => (r.id === recordId ? updated : r)),
            );
            // Update allResultsMap
            this.allResultsMap.update(map => {
              const newMap = new Map(map);
              newMap.set(recordId, results);
              return newMap;
            });
          }
        }
      } catch (err) {
        console.error('[RecordsComponent] polling error:', err);
      }
    }, 3000);
  }

  // ============================
  // Status Audit
  // ============================

  async runStatusAudit(): Promise<void> {
    if (this.auditRunning()) return;

    this.auditRunning.set(true);
    this.auditResult.set(null);

    try {
      const result = await this.diagnosticService.triggerStatusAudit();
      if (result.success) {
        this.auditResult.set({
          corrections_count: result.corrections_count ?? 0,
          total_results: result.total_results ?? 0,
          corrections: result.corrections ?? [],
        });

        // Reload results if corrections were made
        if ((result.corrections_count ?? 0) > 0) {
          await this.initialize();
        }
      } else {
        this.notifications.show(
          'Audit failed: ' + (result.error ?? 'Unknown error'),
          'error',
        );
      }
    } catch (err) {
      console.error('[RecordsComponent] runStatusAudit error:', err);
      this.notifications.show('Audit failed. Please try again.', 'error');
    } finally {
      this.auditRunning.set(false);
    }
  }

  private stopPolling() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }
}
