import { Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  MedicalRecord,
  SituationTag,
  SITUATION_TAG_OPTIONS,
  getSituationTagOption,
} from '../../../core/models/medical-record.model';

@Component({
  selector: 'app-records-list',
  standalone: true,
  imports: [FormsModule],
  template: `
    <!-- Header -->
    <div class="section-header mb-6">
      <div>
        <h1 class="section-header-title text-xl" style="color: var(--hg-text-primary);">Medical Records</h1>
        <p class="text-sm mt-1" style="color: var(--hg-text-secondary);">Upload and manage your lab reports and medical documents</p>
      </div>
      <button
        (click)="uploadClicked.emit()"
        class="btn-primary btn-md"
      >
        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
        </svg>
        Upload Report
      </button>
    </div>

    <!-- Filters -->
    <div class="flex flex-col sm:flex-row gap-3 mb-5">
      <div class="flex-1 input-with-icon">
        <svg class="input-icon w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
        <input
          type="text"
          placeholder="Search by file name, lab, or report type..."
          class="form-input"
          [ngModel]="searchValue"
          (ngModelChange)="onSearchChange($event)"
        />
      </div>
      <select
        class="form-select min-w-[180px]"
        [ngModel]="filterValue"
        (ngModelChange)="onFilterChange($event)"
      >
        <option value="">All Situations</option>
        @for (opt of situationOptions; track opt.value) {
          <option [value]="opt.value">{{ opt.label }}</option>
        }
      </select>
    </div>

    <!-- Records Grid -->
    @if (records().length === 0) {
      <div class="card empty-state">
        <div class="empty-state-icon" style="color: var(--hg-text-tertiary);">
          <svg class="w-8 h-8" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
          </svg>
        </div>
        <h3 class="empty-state-title">No records yet</h3>
        <p class="empty-state-desc">Upload your first lab report to get started</p>
        <button
          (click)="uploadClicked.emit()"
          class="btn-primary btn-md"
        >
          Upload Your First Report
        </button>
      </div>
    } @else {
      <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        @for (record of records(); track record.id) {
          <div
            class="card-hover card-p-md cursor-pointer group relative"
            (click)="recordSelected.emit(record)"
          >
            <!-- Delete button -->
            <button
              (click)="confirmDelete($event, record)"
              class="absolute top-3 right-3 p-1.5 rounded-lg text-danger-500 hover:bg-danger-50 opacity-0 group-hover:opacity-100 transition-all"
              style="color: var(--hg-text-tertiary);"
              title="Delete record"
            >
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
              </svg>
            </button>

            <!-- File icon + Status -->
            <div class="flex items-start gap-3 mb-3">
              <div class="icon-container" [class]="getFileIconBg(record)">
                @if (isImage(record)) {
                  <svg class="w-5 h-5" style="color: var(--hg-brand);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                } @else {
                  <svg class="w-5 h-5 text-danger-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                }
              </div>
              <div class="min-w-0 flex-1">
                <p class="text-sm font-semibold truncate group-hover:text-primary-700 transition-colors" style="color: var(--hg-text-primary);">
                  {{ record.report_type ?? record.original_file_name }}
                </p>
                @if (record.report_type) {
                  <p class="text-xs truncate" style="color: var(--hg-text-tertiary);">{{ record.original_file_name }}</p>
                }
              </div>
            </div>

            <!-- Metadata -->
            <div class="space-y-1.5 text-xs" style="color: var(--hg-text-secondary);">
              @if (record.report_date) {
                <div class="flex items-center gap-1.5">
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
                  </svg>
                  {{ formatDate(record.report_date) }}
                </div>
              }
              @if (record.lab_name) {
                <div class="flex items-center gap-1.5">
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5" />
                  </svg>
                  {{ record.lab_name }}
                </div>
              }
            </div>

            <!-- Footer: Situation tag + Status -->
            <div class="flex items-center justify-between mt-3 pt-3" style="border-top: 1px solid var(--hg-border-light);">
              @if (record.situation_tag) {
                <span class="badge badge-sm" [class]="getTagColor(record.situation_tag)">
                  {{ getTagLabel(record.situation_tag) }}
                </span>
              } @else {
                <span></span>
              }

              <span class="badge badge-sm" [class]="getStatusColor(record.processing_status)">
                @if (record.processing_status === 'pending' || record.processing_status === 'processing') {
                  <span class="inline-flex items-center gap-1">
                    <svg class="w-3 h-3 animate-spin" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                    </svg>
                    {{ record.processing_status === 'pending' ? 'Queued' : 'Processing...' }}
                  </span>
                } @else if (record.processing_status === 'completed') {
                  Completed
                } @else {
                  Failed
                }
              </span>
            </div>
          </div>
        }
      </div>
    }
  `,
})
export class RecordsListComponent {
  records = input.required<MedicalRecord[]>();

  uploadClicked = output<void>();
  recordSelected = output<MedicalRecord>();
  recordDeleted = output<MedicalRecord>();
  searchChanged = output<string>();
  filterChanged = output<SituationTag | ''>();

  situationOptions = SITUATION_TAG_OPTIONS;
  searchValue = '';
  filterValue: SituationTag | '' = '';

  onSearchChange(value: string) {
    this.searchValue = value;
    this.searchChanged.emit(value);
  }

  onFilterChange(value: SituationTag | '') {
    this.filterValue = value;
    this.filterChanged.emit(value);
  }

  isImage(record: MedicalRecord): boolean {
    const ext = record.original_file_name.toLowerCase().split('.').pop();
    return ext === 'jpg' || ext === 'jpeg' || ext === 'png';
  }

  getFileIconBg(record: MedicalRecord): string {
    return this.isImage(record) ? 'bg-primary-50' : 'bg-danger-50';
  }

  getTagColor(tag: string): string {
    return getSituationTagOption(tag)?.color ?? 'bg-gray-100 text-gray-600';
  }

  getTagLabel(tag: string): string {
    return getSituationTagOption(tag)?.label ?? tag;
  }

  getStatusColor(status: string): string {
    switch (status) {
      case 'pending': return 'badge-amber';
      case 'processing': return 'badge-blue';
      case 'completed': return 'badge-green';
      case 'failed': return 'badge-red';
      default: return 'badge-gray';
    }
  }

  formatDate(dateStr: string): string {
    try {
      const date = new Date(dateStr + 'T00:00:00');
      return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }

  confirmDelete(event: Event, record: MedicalRecord) {
    event.stopPropagation();
    if (confirm(`Delete "${record.original_file_name}"? This cannot be undone.`)) {
      this.recordDeleted.emit(record);
    }
  }
}
