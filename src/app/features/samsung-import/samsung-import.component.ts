import { Component, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { SamsungHealthImportService, DiscoveredFile, ImportResult } from '../../core/services/samsung-health-import.service';
import { ScreenService } from '../../core/services/screen.service';
import { NotificationService } from '../../core/services/notification.service';
import { HealthProfileService } from '../../core/services/health-profile.service';

@Component({
  selector: 'app-samsung-import',
  standalone: true,
  imports: [DecimalPipe],
  template: `
    <div class="space-y-5 animate-fade-in pb-20">

      <!-- Header -->
      <div>
        <h1 class="font-display text-2xl font-bold text-gray-900">\uD83D\uDCF1 Import Samsung Health Data</h1>
        <p class="text-sm text-gray-500 mt-1">
          Upload your Samsung Health export ZIP file. Data is processed entirely in your browser \u2014 nothing is uploaded to the cloud.
        </p>
      </div>

      <!-- Instructions (before file is loaded) -->
      @if (importService.discoveredFiles().length === 0 && !importService.loading()) {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 bg-blue-50/60 border-blue-200">
          <h3 class="text-xs font-bold text-blue-800 mb-2">How to export from Samsung Health:</h3>
          <ol class="text-xs text-blue-700 space-y-1 list-decimal list-inside">
            <li>Open <strong>Samsung Health</strong> app on your phone</li>
            <li>Tap <strong>\u22EE Menu \u2192 Settings</strong></li>
            <li>Scroll down, tap <strong>"Download personal data"</strong></li>
            <li>Confirm and wait for download to complete</li>
            <li>Find the ZIP file in your Downloads folder</li>
            <li>Transfer to this device and upload below</li>
          </ol>
        </div>

        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 bg-gray-50">
          <p class="text-[11px] text-gray-500">
            \uD83D\uDCA1 <strong>Tip:</strong> The ZIP file may be large (100MB+) but we only read the small summary files inside it. Processing happens in your browser \u2014 no data is sent to any server until you choose to import.
          </p>
        </div>
      }

      <!-- File Upload Zone -->
      <div class="bg-white rounded-2xl border-2 border-dashed border-gray-200 p-8 text-center cursor-pointer transition-all hover:border-primary-300 hover:bg-primary-50/20"
        [class.border-primary-400]="isDragOver"
        [class.bg-primary-50]="isDragOver"
        [class.border-gray-200]="!isDragOver"
        (click)="fileInput.click()"
        (dragover)="onDragOver($event)"
        (dragleave)="isDragOver = false"
        (drop)="onDrop($event)">

        @if (importService.loading()) {
          <div>
            <div class="text-3xl mb-2">\u23F3</div>
            <p class="text-sm font-medium text-primary-600">{{ importService.progressMessage() }}</p>
            <div class="w-4/5 mx-auto mt-3 h-1.5 bg-gray-200 rounded-full overflow-hidden">
              <div [style.width.%]="importService.progress()"
                class="h-full bg-primary-500 rounded-full transition-all duration-300"></div>
            </div>
            <p class="text-[11px] text-gray-400 mt-1.5">{{ importService.progress() }}%</p>
          </div>
        } @else if (selectedFileName) {
          <div>
            <div class="text-3xl mb-2">\uD83D\uDCE6</div>
            <p class="text-sm font-medium text-gray-800">{{ selectedFileName }}</p>
            <p class="text-xs text-gray-500">{{ selectedFileSize }}</p>
            <button (click)="$event.stopPropagation(); clearFile()"
              class="mt-2 px-3 py-1 text-xs font-medium bg-gray-100 border border-gray-200 rounded-lg hover:bg-gray-200">
              Choose different file
            </button>
          </div>
        } @else {
          <div>
            <div class="text-4xl mb-2">\uD83D\uDCC2</div>
            <p class="text-sm font-medium text-gray-600">Drop Samsung Health ZIP file here</p>
            <p class="text-[11px] text-gray-400 mt-1">or click to browse \u2022 Accepts .zip files</p>
          </div>
        }

        <input #fileInput type="file" accept=".zip" (change)="onFileSelected($event)" class="hidden">
      </div>

      <!-- Errors -->
      @if (importService.errors().length > 0) {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 bg-red-50 border-red-200">
          <p class="text-xs font-bold text-red-700 mb-1">\u274C Errors</p>
          @for (err of importService.errors(); track $index) {
            <p class="text-[11px] text-red-600">{{ err }}</p>
          }
        </div>
      }

      <!-- Warnings -->
      @if (importService.warnings().length > 0) {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 bg-amber-50 border-amber-200">
          <p class="text-xs font-bold text-amber-700 mb-1">\u26A0\uFE0F Warnings</p>
          @for (warn of importService.warnings().slice(0, 5); track $index) {
            <p class="text-[11px] text-amber-700">{{ warn }}</p>
          }
          @if (importService.warnings().length > 5) {
            <p class="text-[10px] text-amber-600 mt-1">+ {{ importService.warnings().length - 5 }} more warnings</p>
          }
        </div>
      }

      <!-- Discovery Results -->
      @if (importService.discoveredFiles().length > 0) {

        <!-- Summary Cards -->
        <div class="grid gap-2" [class]="screen.isMobile() ? 'grid-cols-2' : 'grid-cols-4'">
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 text-center bg-green-50/60">
            <p class="text-[10px] text-green-600 font-medium">Total Files</p>
            <p class="text-xl font-bold text-gray-900">{{ importService.discoveredFiles().length }}</p>
          </div>
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 text-center bg-blue-50/60">
            <p class="text-[10px] text-blue-600 font-medium">Useful Files</p>
            <p class="text-xl font-bold text-gray-900">{{ usefulFilesCount() }}</p>
          </div>
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 text-center bg-yellow-50/60">
            <p class="text-[10px] text-yellow-600 font-medium">Date Range</p>
            <p class="text-xs font-semibold text-gray-800 mt-0.5">
              {{ getDateStr(importService.dateRange()?.earliest) }}
              <br>to {{ getDateStr(importService.dateRange()?.latest) }}
            </p>
          </div>
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 text-center bg-purple-50/60" [class.col-span-2]="screen.isMobile()">
            <p class="text-[10px] text-purple-600 font-medium">Total Data Points</p>
            <p class="text-xl font-bold text-gray-900">{{ totalDataPoints() | number }}</p>
          </div>
        </div>

        <!-- ===== IMPORT CONTROLS ===== -->
        @if (!importing() && !importResult()) {
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-4">
            <h2 class="text-sm font-bold text-gray-800">\u2699\uFE0F Import Settings</h2>

            <!-- Date Range Filter -->
            <div>
              <div class="flex items-center gap-2 mb-2">
                <input type="checkbox" id="useDateRange" [checked]="useDateRange()"
                  (change)="useDateRange.set(!useDateRange())"
                  class="w-3.5 h-3.5 rounded border-gray-300 text-primary-600 focus:ring-primary-500">
                <label for="useDateRange" class="text-xs font-medium text-gray-700">Filter by date range</label>
              </div>
              @if (useDateRange()) {
                <div class="flex gap-3 ml-5">
                  <div>
                    <label class="text-[10px] text-gray-500 block mb-0.5">From</label>
                    <input type="date" [value]="dateFrom()"
                      (change)="dateFrom.set(getInputValue($event))"
                      class="text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:ring-1 focus:ring-primary-400 focus:border-primary-400">
                  </div>
                  <div>
                    <label class="text-[10px] text-gray-500 block mb-0.5">To</label>
                    <input type="date" [value]="dateTo()"
                      (change)="dateTo.set(getInputValue($event))"
                      class="text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:ring-1 focus:ring-primary-400 focus:border-primary-400">
                  </div>
                </div>
              }
            </div>

            <!-- File Selection by Category -->
            <div>
              <div class="flex items-center justify-between mb-2">
                <p class="text-xs font-medium text-gray-700">Select data to import:</p>
                <div class="flex gap-2">
                  <button (click)="selectAll()" class="text-[10px] text-primary-600 hover:underline">Select all</button>
                  <span class="text-gray-300">|</span>
                  <button (click)="deselectAll()" class="text-[10px] text-gray-500 hover:underline">Deselect all</button>
                </div>
              </div>

              @for (cat of groupedCategories(); track cat.name) {
                <div class="mb-2">
                  <div class="flex items-center gap-2 mb-1">
                    <span class="text-sm">{{ getCategoryIcon(cat.name) }}</span>
                    <button (click)="toggleCategory(cat.name)"
                      class="text-[11px] font-semibold text-gray-600 hover:text-gray-900">
                      {{ getCategoryLabel(cat.name) }}
                    </button>
                    <span class="text-[9px] text-gray-400">({{ getSelectedCountForCategory(cat.name) }}/{{ cat.files.length }})</span>
                  </div>
                  <div class="ml-7 space-y-0.5">
                    @for (file of cat.files; track file.filename) {
                      <label class="flex items-center gap-2 py-0.5 cursor-pointer group">
                        <input type="checkbox" [checked]="isFileSelected(file.filename)"
                          (change)="toggleFileSelection(file.filename)"
                          class="w-3 h-3 rounded border-gray-300 text-primary-600 focus:ring-primary-500">
                        <span class="text-[11px] text-gray-700 group-hover:text-gray-900">{{ file.shortName }}</span>
                        <span class="text-[9px] text-gray-400">{{ file.rowCount | number }} rows</span>
                      </label>
                    }
                  </div>
                </div>
              }
            </div>

            <!-- Import Profile -->
            <div class="flex items-center gap-2">
              <span class="text-xs text-gray-500">Import to profile:</span>
              <span class="text-xs font-semibold text-gray-800">
                {{ healthProfile.activeProfile()?.avatar_emoji || '\uD83D\uDC64' }}
                {{ healthProfile.activeProfile()?.name || 'Default' }}
              </span>
            </div>

            <!-- Import Button -->
            <div class="flex gap-3">
              <button (click)="startImport()"
                [disabled]="selectedFilesCount() === 0"
                class="flex-1 px-5 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-bold hover:bg-primary-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed">
                \uD83D\uDCE5 Import {{ selectedFilesCount() }} {{ selectedFilesCount() === 1 ? 'file' : 'files' }}
                ({{ selectedRowsCount() | number }} rows)
              </button>
              <button (click)="copyDiscoveryReport()"
                class="px-4 py-2.5 bg-gray-100 border border-gray-200 rounded-lg text-xs font-medium text-gray-600 hover:bg-gray-200 transition-colors">
                \uD83D\uDCCB Report
              </button>
              <button (click)="copyColumnDiagnostic()"
                class="px-4 py-2.5 bg-gray-100 border border-gray-200 rounded-lg text-xs font-medium text-gray-600 hover:bg-gray-200 transition-colors"
                title="Copy column names diagnostic for debugging">
                \uD83D\uDD0D Columns
              </button>
            </div>
          </div>
        }

        <!-- ===== IMPORT PROGRESS ===== -->
        @if (importing()) {
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 text-center space-y-3">
            <div class="text-3xl">\u23F3</div>
            <p class="text-sm font-bold text-gray-800">Importing Data to Database...</p>
            <p class="text-xs text-primary-600">{{ importService.importMessage() }}</p>
            <div class="w-4/5 mx-auto h-2 bg-gray-200 rounded-full overflow-hidden">
              <div [style.width.%]="importService.importProgress()"
                class="h-full bg-primary-500 rounded-full transition-all duration-300"></div>
            </div>
            <p class="text-[11px] text-gray-400">{{ importService.importProgress() }}%</p>
          </div>
        }

        <!-- ===== IMPORT RESULTS ===== -->
        @if (importResult()) {
          <div
            [class]="importResult()!.errors.length === 0 ? 'bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-4 bg-green-50 border-green-200' : 'bg-white rounded-2xl border border-gray-100 shadow-sm p-4 space-y-4 bg-amber-50 border-amber-200'">
            <div class="text-center">
              <div class="text-3xl mb-1">{{ importResult()!.errors.length === 0 ? '\u2705' : '\u26A0\uFE0F' }}</div>
              <p class="text-sm font-bold text-gray-800">
                Import {{ importResult()!.errors.length === 0 ? 'Complete!' : 'Finished with Errors' }}
              </p>
            </div>

            <!-- Result Stats -->
            <div class="grid grid-cols-3 gap-2">
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-2 text-center">
                <p class="text-[10px] text-green-600 font-medium">Imported</p>
                <p class="text-lg font-bold text-green-700">{{ importResult()!.totalImported | number }}</p>
              </div>
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-2 text-center">
                <p class="text-[10px] text-gray-500 font-medium">Skipped</p>
                <p class="text-lg font-bold text-gray-600">{{ importResult()!.totalSkipped | number }}</p>
              </div>
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-2 text-center">
                <p class="text-[10px] text-blue-600 font-medium">Updated</p>
                <p class="text-lg font-bold text-blue-700">{{ importResult()!.totalUpdated | number }}</p>
              </div>
            </div>

            <!-- Per-Table Breakdown -->
            @if (getResultTables().length > 0) {
              <div>
                <p class="text-[10px] font-bold text-gray-500 mb-1.5">Breakdown by data type:</p>
                @for (entry of getResultTables(); track entry.key) {
                  <div class="flex items-center justify-between py-1 border-b border-gray-100 last:border-b-0">
                    <span class="text-[11px] text-gray-700">{{ getTableDisplayName(entry.key) }}</span>
                    <div class="flex gap-3">
                      <span class="text-[10px] text-green-600">{{ entry.value.imported | number }} imported</span>
                      @if (entry.value.skipped > 0) {
                        <span class="text-[10px] text-gray-400">{{ entry.value.skipped | number }} skipped</span>
                      }
                    </div>
                  </div>
                }
              </div>
            }

            <!-- Import Errors -->
            @if (importResult()!.errors.length > 0) {
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-2 bg-red-50 border-red-200">
                <p class="text-[10px] font-bold text-red-700 mb-1">Import Errors:</p>
                @for (err of importResult()!.errors; track $index) {
                  <p class="text-[10px] text-red-600">{{ err }}</p>
                }
              </div>
            }

            <!-- Detailed Upsert Errors (from importErrors signal) -->
            @if (importService.importErrors().length > 0) {
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-2 bg-orange-50 border-orange-200">
                <p class="text-[10px] font-bold text-orange-700 mb-1">Database Errors ({{ importService.importErrors().length }}):</p>
                @for (err of importService.importErrors().slice(0, 10); track $index) {
                  <p class="text-[10px] text-orange-600 font-mono break-all">{{ err }}</p>
                }
                @if (importService.importErrors().length > 10) {
                  <p class="text-[9px] text-orange-500 mt-1">+ {{ importService.importErrors().length - 10 }} more errors</p>
                }
              </div>
            }

            <!-- Action Buttons -->
            <div class="flex gap-3">
              <button (click)="resetImport()"
                class="flex-1 px-4 py-2 bg-primary-600 text-white rounded-lg text-xs font-bold hover:bg-primary-700 transition-colors">
                \uD83D\uDD04 Import Again
              </button>
              <button (click)="clearFile()"
                class="px-4 py-2 bg-gray-100 border border-gray-200 rounded-lg text-xs font-medium text-gray-600 hover:bg-gray-200 transition-colors">
                New File
              </button>
            </div>
          </div>
        }

        <!-- Discovered Files List -->
        @if (!importing()) {
          <div>
            <div class="flex items-center justify-between mb-3">
              <h2 class="text-sm font-bold text-gray-800">\uD83D\uDCCA Discovered Data</h2>
              <div class="flex gap-3">
                <button (click)="showAll = !showAll"
                  class="text-[11px] text-primary-600 hover:underline">
                  {{ showAll ? 'Show useful only' : 'Show all files' }}
                </button>
                <button (click)="copyDiscoveryReport()"
                  class="text-[11px] text-gray-500 hover:underline">
                  \uD83D\uDCCB Copy report
                </button>
              </div>
            </div>

            @for (file of displayedFiles(); track file.filename) {
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm mb-2 overflow-hidden transition-opacity"
                [class.opacity-50]="!file.useful">

                <!-- File header (click to expand) -->
                <div (click)="toggleExpanded(file.filename)"
                  class="p-3 flex items-center gap-3 cursor-pointer hover:bg-gray-50/60 transition-colors"
                  [class.bg-white]="file.useful"
                  [class.bg-gray-50]="!file.useful">

                  <span class="text-lg flex-shrink-0">{{ getCategoryIcon(file.category) }}</span>

                  <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-1.5">
                      <p class="text-xs font-semibold text-gray-800 truncate">{{ file.shortName }}</p>
                      @if (file.useful) {
                        <span class="text-[8px] px-1.5 py-0.5 bg-green-100 text-green-700 rounded-full font-bold">USEFUL</span>
                      } @else {
                        <span class="text-[8px] px-1.5 py-0.5 bg-gray-100 text-gray-400 rounded-full font-bold">SKIP</span>
                      }
                    </div>
                    <p class="text-[10px] text-gray-400 truncate">{{ file.description }}</p>
                  </div>

                  <div class="text-right flex-shrink-0">
                    <p class="text-xs font-medium text-gray-700">{{ file.rowCount | number }} rows</p>
                    <p class="text-[10px] text-gray-400">{{ file.fileSizeKB }}KB</p>
                  </div>

                  <span class="text-[11px] text-gray-400 transition-transform duration-200"
                    [class.rotate-90]="isExpanded(file.filename)">
                    \u25B6
                  </span>
                </div>

                <!-- Expanded details -->
                @if (isExpanded(file.filename)) {
                  <div class="px-3 pb-3 border-t border-gray-100 space-y-2">

                    <!-- Date range -->
                    @if (file.dateRange) {
                      <p class="text-[11px] text-gray-500 mt-2">
                        \uD83D\uDCC5 {{ file.dateRange.earliest }} \u2192 {{ file.dateRange.latest }}
                      </p>
                    }

                    <!-- Columns -->
                    <div>
                      <p class="text-[10px] font-bold text-gray-500 mb-1">Columns ({{ file.columns.length }}):</p>
                      <div class="flex flex-wrap gap-1">
                        @for (col of file.columns; track col) {
                          <span class="text-[9px] px-1.5 py-0.5 bg-gray-100 rounded font-mono text-gray-600">
                            {{ shortenColumn(col) }}
                          </span>
                        }
                      </div>
                    </div>

                    <!-- Sample data -->
                    @if (file.sampleRows.length > 0) {
                      <div>
                        <p class="text-[10px] font-bold text-gray-500 mb-1">Sample row:</p>
                        <div class="bg-gray-50 rounded-lg p-2 overflow-x-auto max-h-48 overflow-y-auto">
                          @for (entry of getDisplayableEntries(file.sampleRows[0]); track entry.key) {
                            <div class="text-[10px] font-mono flex py-0.5">
                              <span class="text-indigo-500 min-w-[160px] flex-shrink-0">{{ entry.key }}:</span>
                              <span class="text-gray-600 break-all">{{ entry.value }}</span>
                            </div>
                          }
                        </div>
                      </div>
                    }
                  </div>
                }
              </div>
            }
          </div>
        }
      }
    </div>
  `,
})
export class SamsungImportComponent {
  importService = inject(SamsungHealthImportService);
  screen = inject(ScreenService);
  healthProfile = inject(HealthProfileService);
  private toast = inject(NotificationService);

  selectedFileName = '';
  selectedFileSize = '';
  isDragOver = false;
  showAll = false;
  private expandedFiles = new Set<string>();

  // Import controls
  private selectedFiles = signal(new Set<string>());
  importing = signal(false);
  importResult = signal<ImportResult | null>(null);

  // Date range filter
  useDateRange = signal(false);
  dateFrom = signal('');
  dateTo = signal('');

  usefulFilesCount = computed(() =>
    this.importService.discoveredFiles().filter((f) => f.useful).length
  );

  totalDataPoints = computed(() =>
    this.importService
      .discoveredFiles()
      .filter((f) => f.useful)
      .reduce((sum, f) => sum + f.rowCount, 0)
  );

  displayedFiles = computed(() => {
    const files = this.importService.discoveredFiles();
    return this.showAll ? files : files.filter((f) => f.useful);
  });

  // Group useful files by category
  groupedCategories = computed(() => {
    const files = this.importService.discoveredFiles().filter(f => f.useful);
    const groups: Record<string, DiscoveredFile[]> = {};
    for (const f of files) {
      if (!groups[f.category]) groups[f.category] = [];
      groups[f.category].push(f);
    }
    // Sort categories: activity, sleep, vitals, exercise, body, nutrition, other
    const order = ['activity', 'sleep', 'vitals', 'exercise', 'body', 'nutrition', 'other'];
    return order
      .filter(c => groups[c])
      .map(c => ({ name: c, files: groups[c] }));
  });

  selectedFilesCount = computed(() => this.selectedFiles().size);

  selectedRowsCount = computed(() => {
    const files = this.importService.discoveredFiles();
    const sel = this.selectedFiles();
    return files.filter(f => sel.has(this.importService.extractBaseName(f.filename))).reduce((sum, f) => sum + f.rowCount, 0);
  });

  // Auto-select all useful files on discovery
  private discoveryAutoSelected = false;

  getDateStr(date: Date | undefined | null): string {
    if (!date) return '\u2014';
    return date.toISOString().split('T')[0];
  }

  getCategoryIcon(category: string): string {
    const icons: Record<string, string> = {
      activity: '\uD83C\uDFC3',
      sleep: '\uD83D\uDE34',
      vitals: '\u2764\uFE0F',
      body: '\u2696\uFE0F',
      nutrition: '\uD83C\uDF7D\uFE0F',
      exercise: '\uD83C\uDFCB\uFE0F',
      other: '\uD83D\uDCC4',
    };
    return icons[category] || '\uD83D\uDCC4';
  }

  getCategoryLabel(category: string): string {
    const labels: Record<string, string> = {
      activity: 'Activity & Steps',
      sleep: 'Sleep',
      vitals: 'Vitals & Heart',
      exercise: 'Exercise & Workouts',
      body: 'Body Metrics',
      nutrition: 'Nutrition & Water',
      other: 'Other',
    };
    return labels[category] || category;
  }

  shortenColumn(col: string): string {
    return col
      .replace('com.samsung.health.', '')
      .replace('com.samsung.shealth.', '');
  }

  getDisplayableEntries(row: any): { key: string; value: string }[] {
    if (!row) return [];
    return Object.entries(row)
      .filter(([_, v]) => v != null && String(v).trim() !== '')
      .map(([k, v]) => ({
        key: k.replace('com.samsung.health.', '').replace('com.samsung.shealth.', ''),
        value: String(v).substring(0, 200),
      }));
  }

  // File selection helpers
  isFileSelected(filename: string): boolean {
    return this.selectedFiles().has(this.importService.extractBaseName(filename));
  }

  toggleFileSelection(filename: string): void {
    const baseName = this.importService.extractBaseName(filename);
    const current = new Set(this.selectedFiles());
    if (current.has(baseName)) {
      current.delete(baseName);
    } else {
      current.add(baseName);
    }
    this.selectedFiles.set(current);
  }

  selectAll(): void {
    const all = new Set<string>();
    for (const f of this.importService.discoveredFiles()) {
      if (f.useful) all.add(this.importService.extractBaseName(f.filename));
    }
    this.selectedFiles.set(all);
  }

  deselectAll(): void {
    this.selectedFiles.set(new Set());
  }

  toggleCategory(category: string): void {
    const files = this.importService.discoveredFiles().filter(f => f.useful && f.category === category);
    const current = new Set(this.selectedFiles());
    const allSelected = files.every(f => current.has(this.importService.extractBaseName(f.filename)));
    for (const f of files) {
      const base = this.importService.extractBaseName(f.filename);
      if (allSelected) {
        current.delete(base);
      } else {
        current.add(base);
      }
    }
    this.selectedFiles.set(current);
  }

  getSelectedCountForCategory(category: string): number {
    const files = this.importService.discoveredFiles().filter(f => f.useful && f.category === category);
    return files.filter(f => this.selectedFiles().has(this.importService.extractBaseName(f.filename))).length;
  }

  getInputValue(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  // Import result helpers
  getResultTables(): { key: string; value: { imported: number; skipped: number; updated: number } }[] {
    const result = this.importResult();
    if (!result) return [];
    return Object.entries(result.byTable).map(([key, value]) => ({ key, value }));
  }

  getTableDisplayName(baseName: string): string {
    const nameMap: Record<string, string> = {
      'com.samsung.shealth.step_daily_trend': 'Daily Steps',
      'com.samsung.shealth.activity.day_summary': 'Daily Activity',
      'com.samsung.shealth.tracker.pedometer_day_summary': 'Pedometer Summary',
      'com.samsung.shealth.stand_day_summary': 'Standing Time',
      'com.samsung.shealth.calories_burned.details': 'Calories Burned',
      'com.samsung.shealth.sleep': 'Sleep Sessions',
      'com.samsung.health.sleep_stage': 'Sleep Stages',
      'com.samsung.shealth.exercise': 'Exercises',
      'com.samsung.health.weight': 'Weight',
      'com.samsung.health.height': 'Height',
      'com.samsung.health.body_fat': 'Body Fat',
      'com.samsung.shealth.blood_pressure': 'Blood Pressure',
      'com.samsung.health.blood_pressure': 'Blood Pressure',
      'com.samsung.shealth.stress': 'Stress',
      'com.samsung.shealth.tracker.oxygen_saturation': 'SpO2',
      'com.samsung.health.oxygen_saturation': 'SpO2',
      'com.samsung.health.hrv': 'HRV',
      'com.samsung.health.respiratory_rate': 'Respiratory Rate',
      'com.samsung.health.skin_temperature': 'Skin Temperature',
      'com.samsung.health.ecg': 'ECG',
      'com.samsung.health.advanced_glycation_endproduct': 'AGE Index',
      'com.samsung.shealth.vitality_score': 'Vitality Score',
      'com.samsung.health.food_intake': 'Food Intake',
      'com.samsung.health.water_intake': 'Water Intake',
      'com.samsung.health.caffeine_intake': 'Caffeine Intake',
      'com.samsung.health.antioxidant': 'Antioxidant',
      'com.samsung.shealth.alerted_heart_rate': 'HR Alerts',
      'com.samsung.shealth.alerted_stress': 'Stress Alerts',
      'com.samsung.health.floors_climbed': 'Floors Climbed',
      'com.samsung.shealth.sleep_snoring': 'Sleep Snoring',
      'com.samsung.shealth.exercise.weather': 'Exercise Weather',
      'com.samsung.shealth.mean_arterial_pressure': 'Mean Arterial Pressure',
      'com.samsung.health.blood_glucose': 'Blood Glucose',
      'com.samsung.shealth.blood_glucose': 'Blood Glucose',
      'com.samsung.health.nutrition': 'Nutrition',
    };
    return nameMap[baseName] || baseName.replace('com.samsung.shealth.', '').replace('com.samsung.health.', '');
  }

  toggleExpanded(filename: string): void {
    if (this.expandedFiles.has(filename)) {
      this.expandedFiles.delete(filename);
    } else {
      this.expandedFiles.add(filename);
    }
  }

  isExpanded(filename: string): boolean {
    return this.expandedFiles.has(filename);
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.processFile(file);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver = true;
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.isDragOver = false;
    const file = event.dataTransfer?.files?.[0];
    if (file && file.name.endsWith('.zip')) {
      this.processFile(file);
    } else {
      this.toast.error('Please drop a .zip file');
    }
  }

  async processFile(file: File): Promise<void> {
    if (!file.name.endsWith('.zip')) {
      this.toast.error('Please select a .zip file');
      return;
    }

    this.selectedFileName = file.name;
    this.selectedFileSize = `${(file.size / (1024 * 1024)).toFixed(1)} MB`;
    this.importResult.set(null);
    this.discoveryAutoSelected = false;

    await this.importService.processZipFile(file);

    if (this.importService.discoveredFiles().length > 0) {
      this.toast.success(
        `Found ${this.importService.discoveredFiles().length} data files`
      );
      // Auto-select all useful files
      if (!this.discoveryAutoSelected) {
        this.selectAll();
        this.discoveryAutoSelected = true;
        // Auto-set date range from discovered data
        const range = this.importService.dateRange();
        if (range) {
          this.dateFrom.set(range.earliest.toISOString().split('T')[0]);
          this.dateTo.set(range.latest.toISOString().split('T')[0]);
        }
      }
    }
  }

  async startImport(): Promise<void> {
    const profileId = this.healthProfile.activeProfileId();
    if (!profileId) {
      this.toast.error('No active profile selected. Please set up your profile first.');
      return;
    }

    if (this.selectedFiles().size === 0) {
      this.toast.error('Please select at least one file to import.');
      return;
    }

    this.importing.set(true);
    this.importResult.set(null);

    try {
      let dateRange: { from: Date; to: Date } | null = null;
      if (this.useDateRange() && this.dateFrom() && this.dateTo()) {
        dateRange = {
          from: new Date(this.dateFrom()),
          to: new Date(this.dateTo() + 'T23:59:59.999Z'),
        };
      }

      const result = await this.importService.importData(
        profileId,
        dateRange,
        this.selectedFiles(),
      );

      this.importResult.set(result);

      if (result.errors.length === 0) {
        this.toast.success(`Successfully imported ${result.totalImported.toLocaleString()} records!`);
      } else {
        this.toast.warning(`Import finished with ${result.errors.length} error(s). ${result.totalImported.toLocaleString()} records imported.`);
      }
    } catch (err: any) {
      this.toast.error(`Import failed: ${err.message}`);
    } finally {
      this.importing.set(false);
    }
  }

  resetImport(): void {
    this.importResult.set(null);
    this.importService.importProgress.set(0);
    this.importService.importMessage.set('');
  }

  clearFile(): void {
    this.selectedFileName = '';
    this.selectedFileSize = '';
    this.importResult.set(null);
    this.discoveryAutoSelected = false;
    this.selectedFiles.set(new Set());
    this.importService.resetState();
  }

  async copyDiscoveryReport(): Promise<void> {
    const report = this.importService.getDiscoveryReport();
    try {
      await navigator.clipboard.writeText(report);
      this.toast.success('Discovery report copied to clipboard');
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = report;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      this.toast.success('Discovery report copied');
    }
  }

  async copyColumnDiagnostic(): Promise<void> {
    const diag = this.importService.getColumnDiagnostic();
    try {
      await navigator.clipboard.writeText(diag);
      this.toast.success('Column diagnostic copied');
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = diag;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      this.toast.success('Column diagnostic copied');
    }
    console.log(diag); // Also log to console for easy viewing
  }
}
