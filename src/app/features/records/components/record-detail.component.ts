import { Component, input, output, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RecordsService } from '../../../core/services/records.service';
import {
  MedicalRecord,
  MedicalRecordResult,
  TestCatalogEntry,
  ResultGroup,
  CATEGORY_ORDER,
  CATEGORY_LABELS,
  getSituationTagOption,
} from '../../../core/models/medical-record.model';
import { RecordResultsTableComponent } from './record-results-table.component';

@Component({
  selector: 'app-record-detail',
  standalone: true,
  imports: [RecordResultsTableComponent, FormsModule],
  template: `
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex items-start gap-3">
        <button
          (click)="backClicked.emit()"
          class="btn-ghost btn-sm mt-0.5"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div class="flex-1 min-w-0">
          <h1 class="text-2xl font-bold font-display truncate" style="color: var(--hg-text-primary);">
            {{ record().report_type ?? record().original_file_name }}
          </h1>
          <div class="flex flex-wrap items-center gap-2 mt-1">
            @if (record().lab_name) {
              <span class="text-sm" style="color: var(--hg-text-secondary);">{{ record().lab_name }}</span>
              <span style="color: var(--hg-border-light);">|</span>
            }
            @if (record().report_date) {
              <span class="text-sm" style="color: var(--hg-text-secondary);">{{ formatDate(record().report_date!) }}</span>
            }
            @if (patientName()) {
              <span style="color: var(--hg-border-light);">|</span>
              <span class="text-sm" style="color: var(--hg-text-tertiary);">Patient: {{ patientName() }}</span>
            }
            @if (record().situation_tag) {
              <span
                class="badge badge-sm"
                [class]="getTagColor(record().situation_tag!)"
              >
                {{ getTagLabel(record().situation_tag!) }}
                @if (record().situation_detail) {
                  : {{ record().situation_detail }}
                }
              </span>
            }
          </div>
        </div>

        <!-- View Original -->
        <button
          (click)="viewOriginal()"
          class="btn-secondary btn-sm shrink-0"
        >
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            <path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" />
          </svg>
          View Original
        </button>
      </div>

      <!-- Missing date prompt -->
      @if (!record().report_date && record().processing_status === 'completed') {
        <div class="card card-p-md flex items-center gap-3 border-warning-200">
          <svg class="w-5 h-5 text-warning-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
          </svg>
          <div class="flex-1">
            <p class="text-sm font-medium text-warning-700">Report date could not be detected</p>
            <p class="text-xs text-warning-600 mt-0.5">Please enter the report date manually for accurate tracking.</p>
          </div>
          <div class="flex items-center gap-2">
            <input
              type="date"
              [(ngModel)]="manualDate"
              class="form-input !py-1.5 !text-sm !rounded-lg"
              style="border-color: var(--color-warning-200);"
              [max]="todayDate"
            />
            <button
              (click)="saveManualDate()"
              [disabled]="!manualDate"
              class="btn-primary btn-sm !bg-warning-600 hover:!bg-warning-700"
              style="background: var(--color-warning-600); box-shadow: none;"
            >
              Save
            </button>
          </div>
        </div>
      }

      <!-- Processing State -->
      @if (record().processing_status === 'pending' || record().processing_status === 'processing') {
        <div class="card card-p-xl text-center">
          <div class="icon-container-lg bg-[var(--hg-brand-bg)] rounded-full mx-auto mb-4">
            <svg class="w-7 h-7 animate-spin" style="color: var(--hg-brand);" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
            </svg>
          </div>
          <h3 class="text-lg font-semibold font-display mb-1" style="color: var(--hg-text-primary);">
            {{ record().processing_status === 'pending' ? 'Queued for Processing' : 'Extracting Test Results...' }}
          </h3>
          <p class="text-sm" style="color: var(--hg-text-secondary);">
            Our AI is reading your report and extracting test values. This usually takes 15-30 seconds.
          </p>
          <button
            (click)="retryClicked.emit()"
            class="btn-secondary btn-sm mt-4"
          >
            Retry Processing
          </button>
        </div>
      }

      <!-- Failed State -->
      @if (record().processing_status === 'failed') {
        <div class="card card-p-xl text-center border-danger-200">
          <div class="icon-container-lg bg-danger-50 rounded-full mx-auto mb-4">
            <svg class="w-7 h-7 text-danger-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
            </svg>
          </div>
          <h3 class="text-lg font-semibold font-display mb-1" style="color: var(--hg-text-primary);">Processing Failed</h3>
          <p class="text-sm mb-1" style="color: var(--hg-text-secondary);">
            {{ record().error_message ?? 'The AI could not read this document. The image may be blurry or the format unsupported.' }}
          </p>
          <button
            (click)="retryClicked.emit()"
            class="btn-primary btn-md mt-4"
          >
            Retry Processing
          </button>
        </div>
      }

      <!-- Completed: Results grouped by category -->
      @if (record().processing_status === 'completed') {
        <!-- Summary header -->
        <div class="card">
          <div class="section-header px-5 py-4 mb-0" style="border-bottom: 1px solid var(--hg-border-light);">
            <div>
              <h2 class="section-header-title" style="color: var(--hg-text-primary);">Extracted Results</h2>
              <p class="text-xs mt-0.5" style="color: var(--hg-text-tertiary);">
                {{ results().length }} test{{ results().length !== 1 ? 's' : '' }} found
                @if (groupedResults().length > 1) {
                  in {{ groupedResults().length }} categories
                }
                @if (unverifiedCount() > 0) {
                  &middot; {{ unverifiedCount() }} unverified
                }
              </p>
            </div>

            @if (unverifiedCount() > 0) {
              <button
                (click)="allVerified.emit()"
                class="btn-secondary btn-sm"
              >
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
                Confirm All Results
              </button>
            }
          </div>

          <!-- Abnormal summary -->
          @if (abnormalCount() > 0) {
            <div class="px-5 py-3 bg-warning-50" style="border-bottom: 1px solid var(--color-warning-100);">
              <p class="text-sm text-warning-700">
                <span class="font-semibold">{{ abnormalCount() }}</span> value{{ abnormalCount() !== 1 ? 's' : '' }} outside normal range
              </p>
            </div>
          }
        </div>

        <!-- Category-grouped results -->
        @for (group of groupedResults(); track group.category) {
          <div class="card">
            <!-- Category header -->
            <div class="px-5 py-3 rounded-t-2xl" style="border-bottom: 1px solid var(--hg-border-light); background: var(--hg-bg-tertiary);">
              <h3 class="text-sm font-semibold font-display" style="color: var(--hg-text-primary);">{{ group.label }}</h3>
              <p class="text-[10px] mt-0.5" style="color: var(--hg-text-tertiary);">{{ group.results.length }} test{{ group.results.length !== 1 ? 's' : '' }}</p>
            </div>
            <!-- Results table for this category -->
            <div class="px-2 py-1">
              <app-record-results-table
                [results]="group.results"
                [editable]="true"
                (resultVerified)="onResultVerified($event)"
                (resultEdited)="resultUpdated.emit($event)"
              />
            </div>
          </div>
        }
      }

      <!-- Notes -->
      @if (record().user_notes) {
        <div class="card card-p-lg">
          <h3 class="text-sm font-semibold font-display mb-1" style="color: var(--hg-text-primary);">Notes</h3>
          <p class="text-sm" style="color: var(--hg-text-secondary);">{{ record().user_notes }}</p>
        </div>
      }
    </div>
  `,
})
export class RecordDetailComponent {
  record = input.required<MedicalRecord>();
  results = input.required<MedicalRecordResult[]>();
  testCatalog = input<TestCatalogEntry[]>([]);

  backClicked = output<void>();
  resultUpdated = output<MedicalRecordResult>();
  allVerified = output<void>();
  retryClicked = output<void>();
  dateEntered = output<string>();

  manualDate = '';
  todayDate = new Date().toISOString().substring(0, 10);

  unverifiedCount = computed(
    () => this.results().filter(r => !r.user_verified).length,
  );

  abnormalCount = computed(
    () => this.results().filter(r => r.status_flag && r.status_flag !== 'normal' && r.status_flag !== 'unknown' && r.status_flag !== 'good' && r.status_flag !== 'excellent').length,
  );

  patientName = computed(() => {
    const raw = this.record().raw_extraction;
    return raw?.patient_name ?? null;
  });

  groupedResults = computed((): ResultGroup[] => {
    const allResults = this.results();
    const catalog = this.testCatalog();

    // Build catalog ID → category map
    const catalogMap = new Map<string, string>();
    for (const entry of catalog) {
      catalogMap.set(entry.id, entry.category);
    }

    // Group results by category
    const groups = new Map<string, MedicalRecordResult[]>();
    for (const result of allResults) {
      const category = (result.test_catalog_id ? catalogMap.get(result.test_catalog_id) : null) ?? 'Other';
      if (!groups.has(category)) groups.set(category, []);
      groups.get(category)!.push(result);
    }

    // Sort groups by CATEGORY_ORDER
    const sortedCategories = [...groups.keys()].sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a);
      const ib = CATEGORY_ORDER.indexOf(b);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });

    return sortedCategories.map(cat => ({
      category: cat,
      label: CATEGORY_LABELS[cat] ?? cat,
      results: groups.get(cat)!,
    }));
  });

  constructor(private recordsService: RecordsService) {}

  formatDate(dateStr: string): string {
    try {
      const date = new Date(dateStr + 'T00:00:00');
      return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }

  getTagColor(tag: string): string {
    return getSituationTagOption(tag)?.color ?? 'bg-gray-100 text-gray-600';
  }

  getTagLabel(tag: string): string {
    return getSituationTagOption(tag)?.label ?? tag;
  }

  async viewOriginal() {
    try {
      const url = await this.recordsService.getRecordFileUrl(this.record().storage_path);
      if (url) {
        window.open(url, '_blank');
      }
    } catch (err) {
      console.error('[RecordDetail] viewOriginal error:', err);
    }
  }

  saveManualDate() {
    if (this.manualDate) {
      this.dateEntered.emit(this.manualDate);
    }
  }

  onResultVerified(resultId: string) {
    // Find the result and emit it with user_verified = true
    const result = this.results().find(r => r.id === resultId);
    if (result) {
      this.resultUpdated.emit({ ...result, user_verified: true });
    }
  }
}
