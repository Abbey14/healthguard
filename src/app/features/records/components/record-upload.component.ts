import { Component, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RecordsService } from '../../../core/services/records.service';
import { NotificationService } from '../../../core/services/notification.service';
import {
  MedicalRecord,
  SituationTag,
  SITUATION_TAG_OPTIONS,
} from '../../../core/models/medical-record.model';

const ALLOWED_TYPES = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
const MAX_SIZE = 10 * 1024 * 1024; // 10MB

@Component({
  selector: 'app-record-upload',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-6">
      <!-- Header -->
      <div class="flex items-center gap-3">
        <button
          (click)="cancelled.emit()"
          class="p-2 rounded-lg hover:bg-gray-100 text-gray-500 transition-colors"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7" />
          </svg>
        </button>
        <div>
          <h1 class="text-2xl font-bold text-gray-800">Upload Report</h1>
          <p class="text-sm text-gray-500">Upload a lab report or medical document for AI extraction</p>
        </div>
      </div>

      <div class="bg-white rounded-xl border border-gray-100 p-6">
        @if (!selectedFile()) {
          <!-- Drag & Drop Zone -->
          <div
            class="border-2 border-dashed rounded-xl p-12 text-center transition-colors"
            [class]="isDragOver() ? 'border-primary-400 bg-primary-50' : 'border-gray-200 hover:border-gray-300'"
            (dragover)="onDragOver($event)"
            (dragleave)="onDragLeave($event)"
            (drop)="onDrop($event)"
            (click)="fileInput.click()"
          >
            <input
              #fileInput
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              class="hidden"
              (change)="onFileSelected($event)"
            />
            <div class="w-14 h-14 bg-primary-100 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg class="w-7 h-7 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
            </div>
            <p class="text-sm font-medium text-gray-700 mb-1">
              Drop your file here, or <span class="text-primary-600">click to browse</span>
            </p>
            <p class="text-xs text-gray-400">Supported: PDF, JPG, PNG (max 10MB)</p>
          </div>
        } @else {
          <!-- File Preview + Context Form -->
          <div class="space-y-6">
            <!-- File Preview -->
            <div class="flex items-center gap-4 p-4 bg-gray-50 rounded-lg">
              @if (previewUrl()) {
                <img [src]="previewUrl()" alt="Preview" class="w-16 h-16 rounded-lg object-cover border border-gray-200" />
              } @else {
                <div class="w-16 h-16 rounded-lg bg-red-50 flex items-center justify-center border border-red-100">
                  <svg class="w-8 h-8 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                  </svg>
                </div>
              }
              <div class="flex-1 min-w-0">
                <p class="text-sm font-medium text-gray-800 truncate">{{ selectedFile()!.name }}</p>
                <p class="text-xs text-gray-400">{{ formatFileSize(selectedFile()!.size) }}</p>
              </div>
              <button
                (click)="clearFile()"
                class="p-1.5 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors"
              >
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <!-- AI auto-extract notice -->
            <div class="flex items-start gap-3 p-3 bg-blue-50 rounded-lg border border-blue-100">
              <svg class="w-5 h-5 text-blue-500 mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              <p class="text-xs text-blue-700">
                Report date, lab name, and test results will be <span class="font-semibold">automatically extracted</span> by AI from the document. You only need to provide the context below if applicable.
              </p>
            </div>

            <!-- Context Form -->
            <div class="space-y-4">
              <!-- Situation Tag -->
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Situation</label>
                <select
                  [(ngModel)]="situationTag"
                  class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400 bg-white"
                >
                  <option value="">Select situation (optional)</option>
                  @for (opt of situationOptions; track opt.value) {
                    <option [value]="opt.value">{{ opt.label }}</option>
                  }
                </select>
              </div>

              <!-- Situation Detail (conditional) -->
              @if (showSituationDetail()) {
                <div>
                  <label class="block text-sm font-medium text-gray-700 mb-1">Situation Detail</label>
                  <input
                    type="text"
                    [(ngModel)]="situationDetail"
                    [placeholder]="situationDetailPlaceholder()"
                    class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400 focus:ring-1 focus:ring-primary-400"
                  />
                </div>
              }

              <!-- Notes -->
              <div>
                <label class="block text-sm font-medium text-gray-700 mb-1">Notes (optional)</label>
                <textarea
                  [(ngModel)]="userNotes"
                  placeholder="Any additional context about this report..."
                  rows="2"
                  class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400 focus:ring-1 focus:ring-primary-400 resize-none"
                ></textarea>
              </div>
            </div>

            <!-- Actions -->
            <div class="flex items-center justify-end gap-3 pt-2">
              <button
                (click)="cancelled.emit()"
                class="px-4 py-2 text-sm font-medium text-gray-600 hover:text-gray-800 transition-colors"
              >
                Cancel
              </button>
              <button
                (click)="uploadAndProcess()"
                [disabled]="!canUpload() || uploading()"
                class="flex items-center gap-2 px-5 py-2.5 bg-primary-700 text-white rounded-lg text-sm font-medium hover:bg-primary-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                @if (uploading()) {
                  <svg class="w-4 h-4 animate-spin" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                  </svg>
                  Uploading...
                } @else {
                  <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
                  </svg>
                  Upload & Process
                }
              </button>
            </div>
          </div>
        }
      </div>
    </div>
  `,
})
export class RecordUploadComponent {
  uploadComplete = output<MedicalRecord>();
  cancelled = output<void>();

  selectedFile = signal<File | null>(null);
  previewUrl = signal<string | null>(null);
  isDragOver = signal(false);
  uploading = signal(false);

  situationTag: SituationTag | '' = '';
  situationDetail = '';
  userNotes = '';

  situationOptions = SITUATION_TAG_OPTIONS;

  constructor(
    private recordsService: RecordsService,
    private notifications: NotificationService,
  ) {}

  showSituationDetail = () => {
    return this.situationTag === 'specific_illness' ||
           this.situationTag === 'follow_up' ||
           this.situationTag === 'other';
  };

  situationDetailPlaceholder = () => {
    switch (this.situationTag) {
      case 'specific_illness': return 'e.g., dengue, typhoid, COVID';
      case 'follow_up': return 'e.g., thyroid follow-up, diabetes monitoring';
      case 'other': return 'e.g., insurance requirement, annual wellness';
      default: return '';
    }
  };

  canUpload = () => !!this.selectedFile();

  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(true);
  }

  onDragLeave(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragOver.set(false);

    const files = event.dataTransfer?.files;
    if (files && files.length > 0) {
      this.handleFile(files[0]);
    }
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      this.handleFile(input.files[0]);
    }
  }

  private handleFile(file: File) {
    // Validate type
    if (!ALLOWED_TYPES.includes(file.type)) {
      this.notifications.error('Unsupported file type. Please use PDF, JPG, or PNG.');
      return;
    }

    // Validate size
    if (file.size > MAX_SIZE) {
      this.notifications.error('File too large. Maximum size is 10MB.');
      return;
    }

    this.selectedFile.set(file);

    // Generate preview for images
    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => this.previewUrl.set(reader.result as string);
      reader.readAsDataURL(file);
    } else {
      this.previewUrl.set(null);
    }
  }

  clearFile() {
    this.selectedFile.set(null);
    this.previewUrl.set(null);
  }

  formatFileSize(bytes: number): string {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  async uploadAndProcess() {
    const file = this.selectedFile();
    if (!file) return;

    this.uploading.set(true);

    try {
      // 1. Upload file to storage
      const storagePath = await this.recordsService.uploadFile(file);

      // 2. Create DB record (no report_date or lab_name — AI will extract them)
      const record = await this.recordsService.createRecord({
        original_file_name: file.name,
        storage_path: storagePath,
        situation_tag: (this.situationTag as SituationTag) || undefined,
        situation_detail: this.situationDetail || undefined,
        user_notes: this.userNotes || undefined,
      });

      // 3. Trigger AI processing (fire and forget — polling handles status)
      this.recordsService.triggerProcessing(record).catch(err => {
        console.error('[RecordUpload] triggerProcessing error:', err);
      });

      // 4. Emit complete
      this.uploadComplete.emit(record);
    } catch (err: any) {
      console.error('[RecordUpload] uploadAndProcess error:', err);
      this.notifications.error(err?.message ?? 'Upload failed. Please try again.');
    } finally {
      this.uploading.set(false);
    }
  }
}
