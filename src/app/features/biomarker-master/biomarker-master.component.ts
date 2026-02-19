import { Component, OnInit, AfterViewChecked, ElementRef, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LongitudinalService } from '../../core/services/longitudinal.service';
import { CsvExportService } from '../../core/services/csv-export.service';
import {
  BiomarkerTimeline,
  BiomarkerDataPoint,
  BiomarkerStatus,
  TrendDirection,
  NonLabResult,
  BIOMARKER_CATEGORY_LABELS,
  BIOMARKER_CATEGORY_ICONS,
  BIOMARKER_CATEGORY_ORDER,
  TREND_LABELS,
  TREND_COLORS,
  TREND_ICONS,
} from '../../core/models/longitudinal.model';

type PageState = 'loading' | 'empty' | 'ready';
type StatusFilter = 'all' | 'normal' | 'abnormal' | 'borderline';

interface CategoryGroup {
  key: string;
  label: string;
  icon: string;
  timelines: BiomarkerTimeline[];
  expanded: boolean;
}

interface NonLabGroup {
  category: string;
  results: NonLabResult[];
}

@Component({
  selector: 'app-biomarker-master',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="space-y-5 animate-fade-in">

      <!-- ============================================ -->
      <!-- Header                                        -->
      <!-- ============================================ -->
      <div class="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <h1 class="text-xl font-bold text-gray-900 flex items-center gap-2">
            <span class="text-lg">🧬</span>
            My Health Data
          </h1>
          <p class="text-xs text-gray-500 mt-0.5">
            Complete biomarker master sheet from all your medical records
          </p>
        </div>
        @if (pageState() === 'ready') {
          <div class="flex items-center gap-2 shrink-0">
            <button
              (click)="downloadCsv()"
              class="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-gray-600 bg-white border border-gray-200 rounded-lg hover:bg-gray-50 hover:text-primary-600 transition-colors"
            >
              <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17v3a2 2 0 002 2h14a2 2 0 002-2v-3"/>
              </svg>
              CSV
            </button>
            <button
              (click)="downloadPdf()"
              [disabled]="pdfGenerating()"
              class="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-primary-600 rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors"
            >
              @if (pdfGenerating()) {
                <div class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              } @else {
                <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
                </svg>
              }
              PDF
            </button>
          </div>
        }
      </div>

      <!-- ============================================ -->
      <!-- Loading                                       -->
      <!-- ============================================ -->
      @if (pageState() === 'loading') {
        <div class="space-y-4">
          @for (i of [1,2,3]; track i) {
            <div class="bg-white border border-gray-100 rounded-xl p-6 animate-pulse">
              <div class="h-4 bg-gray-100 rounded w-1/3 mb-3"></div>
              <div class="h-3 bg-gray-50 rounded w-2/3"></div>
            </div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- Empty State                                   -->
      <!-- ============================================ -->
      @if (pageState() === 'empty') {
        <div class="bg-white border border-gray-100 rounded-xl p-8 text-center">
          <div class="text-4xl mb-3">🧬</div>
          <h3 class="text-sm font-semibold text-gray-900 mb-2">No Biomarker Data Yet</h3>
          <p class="text-xs text-gray-500 max-w-md mx-auto mb-4">
            Upload your blood test reports to build your personal health database. Each report's biomarkers will be automatically extracted and organized here.
          </p>
          <a routerLink="/records"
            class="inline-flex items-center gap-1.5 px-4 py-2 bg-primary-600 text-white text-xs font-medium rounded-lg hover:bg-primary-700 transition-colors">
            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/>
            </svg>
            Upload Reports
          </a>
        </div>
      }

      <!-- ============================================ -->
      <!-- Ready State                                   -->
      <!-- ============================================ -->
      @if (pageState() === 'ready') {

        <!-- Summary Stats -->
        <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div class="bg-white border border-gray-100 rounded-xl p-3.5">
            <div class="text-xl mb-0.5">🧬</div>
            <div class="text-lg font-bold text-gray-900">{{ totalBiomarkers() }}</div>
            <div class="text-[10px] text-gray-500 font-medium">Biomarkers Tracked</div>
          </div>
          <div class="bg-white border border-gray-100 rounded-xl p-3.5">
            <div class="text-xl mb-0.5">📊</div>
            <div class="text-lg font-bold text-gray-900">{{ reportCount() }}</div>
            <div class="text-[10px] text-gray-500 font-medium">Reports Analyzed</div>
          </div>
          <div class="bg-white border border-gray-100 rounded-xl p-3.5"
            [class]="abnormalCount() > 0 ? 'border-red-100 bg-red-50/30' : ''">
            <div class="text-xl mb-0.5">{{ abnormalCount() > 0 ? '⚠️' : '✅' }}</div>
            <div class="text-lg font-bold" [class]="abnormalCount() > 0 ? 'text-red-700' : 'text-green-700'">{{ abnormalCount() }}</div>
            <div class="text-[10px] font-medium" [class]="abnormalCount() > 0 ? 'text-red-600' : 'text-green-600'">Abnormal Values</div>
          </div>
          <div class="bg-white border border-gray-100 rounded-xl p-3.5">
            <div class="text-xl mb-0.5">📅</div>
            <div class="text-sm font-bold text-gray-900 mt-1">
              @if (dateRange().start && dateRange().end) {
                {{ formatDateShort(dateRange().start!) }}
              } @else {
                —
              }
            </div>
            <div class="text-[10px] text-gray-500 font-medium">
              @if (dateRange().start && dateRange().end) {
                to {{ formatDateShort(dateRange().end!) }}
              } @else {
                No date range
              }
            </div>
          </div>
        </div>

        <!-- Search & Filter -->
        <div class="flex flex-col sm:flex-row gap-2">
          <div class="relative flex-1">
            <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
            </svg>
            <input
              type="text"
              placeholder="Search biomarkers..."
              [ngModel]="searchQuery()"
              (ngModelChange)="searchQuery.set($event)"
              class="w-full pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-lg focus:border-primary-400 focus:ring-1 focus:ring-primary-400 outline-none transition-colors"
            />
          </div>
          <select
            [ngModel]="categoryFilter()"
            (ngModelChange)="categoryFilter.set($event)"
            class="px-3 py-2 text-xs border border-gray-200 rounded-lg focus:border-primary-400 outline-none bg-white"
          >
            <option value="all">All Categories</option>
            @for (cat of categoryOptions; track cat.key) {
              <option [value]="cat.key">{{ cat.icon }} {{ cat.label }}</option>
            }
          </select>
          <select
            [ngModel]="statusFilter()"
            (ngModelChange)="statusFilter.set($event)"
            class="px-3 py-2 text-xs border border-gray-200 rounded-lg focus:border-primary-400 outline-none bg-white"
          >
            <option value="all">All Status</option>
            <option value="normal">Normal / Good</option>
            <option value="abnormal">Abnormal</option>
            <option value="borderline">Borderline</option>
          </select>
        </div>

        <!-- Category Groups -->
        <div class="space-y-3">
          @for (group of filteredGroups(); track group.key) {
            <div class="bg-white border border-gray-100 rounded-xl overflow-hidden">
              <!-- Category Header -->
              <button
                class="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors"
                (click)="toggleCategory(group.key)"
              >
                <div class="flex items-center gap-2">
                  <span class="text-base">{{ group.icon }}</span>
                  <span class="text-sm font-semibold text-gray-900">{{ group.label }}</span>
                  <span class="text-[10px] text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full">{{ group.timelines.length }}</span>
                </div>
                <svg class="w-4 h-4 text-gray-400 transition-transform"
                  [class.rotate-180]="group.expanded"
                  fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>
                </svg>
              </button>

              <!-- Category Body -->
              @if (group.expanded) {
                <div class="border-t border-gray-100">
                  <!-- Desktop table header -->
                  <div class="hidden sm:grid sm:grid-cols-[1fr_120px_80px_110px_90px_80px_70px_60px] gap-2 px-4 py-2 bg-gray-50 text-[10px] font-semibold text-gray-500 uppercase tracking-wider">
                    <span>Biomarker</span>
                    <span>Latest Value</span>
                    <span>Status</span>
                    <span>Ref Range</span>
                    <span>Last Tested</span>
                    <span>Trend</span>
                    <span>Change</span>
                    <span>History</span>
                  </div>

                  <!-- Biomarker rows -->
                  <div class="divide-y divide-gray-50">
                    @for (tl of group.timelines; track tl.biomarker_name) {
                      <!-- Main Row -->
                      <button
                        class="w-full text-left px-4 py-2.5 hover:bg-gray-50/50 transition-colors"
                        (click)="toggleExpand(tl.biomarker_name)"
                      >
                        <!-- Desktop layout -->
                        <div class="hidden sm:grid sm:grid-cols-[1fr_120px_80px_110px_90px_80px_70px_60px] gap-2 items-center">
                          <!-- Name -->
                          <span class="text-xs font-medium text-gray-800 truncate" [title]="tl.biomarker_name">
                            {{ tl.biomarker_name }}
                            @if (expandedBiomarker() === tl.biomarker_name) {
                              <svg class="inline w-3 h-3 text-gray-400 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M5 15l7-7 7 7"/></svg>
                            } @else {
                              <svg class="inline w-3 h-3 text-gray-400 ml-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                            }
                          </span>
                          <!-- Value + Original -->
                          <span class="text-xs">
                            <span class="font-semibold" [class]="getValueClass(tl.latest_status)">
                              {{ tl.latest_value }}
                            </span>
                            <span class="text-[10px] text-gray-400 font-normal"> {{ tl.unit || '' }}</span>
                            @if (hasConvertedLatest(tl)) {
                              <div class="text-[9px] text-gray-400 leading-tight mt-0.5">
                                (Orig: {{ getOriginalLatest(tl) }})
                              </div>
                            }
                          </span>
                          <!-- Status badge -->
                          <span class="text-[10px] font-medium px-1.5 py-0.5 rounded-full text-center" [class]="getStatusBadgeClass(tl.latest_status)">
                            {{ formatStatus(tl.latest_status) }}
                          </span>
                          <!-- Ref range -->
                          <span class="text-[10px] text-gray-500">
                            @if (tl.ref_min != null || tl.ref_max != null) {
                              {{ tl.ref_min ?? '—' }} – {{ tl.ref_max ?? '—' }} {{ tl.unit || '' }}
                            } @else {
                              —
                            }
                          </span>
                          <!-- Last tested -->
                          <span class="text-[10px] text-gray-600">{{ formatDate(tl.latest_date) }}</span>
                          <!-- Trend -->
                          <span class="text-[10px] font-medium px-1.5 py-0.5 rounded-full border" [class]="getTrendClass(tl.trend)">
                            {{ getTrendIcon(tl.trend) }} {{ getTrendLabel(tl.trend) }}
                          </span>
                          <!-- Change -->
                          <span class="text-[10px] font-medium text-right"
                            [class]="tl.trend === 'improving' ? 'text-green-700' : tl.trend === 'worsening' ? 'text-red-700' : 'text-gray-500'">
                            @if (tl.change_percent != null) {
                              {{ tl.change_percent >= 0 ? '+' : '' }}{{ tl.change_percent }}%
                            } @else {
                              —
                            }
                          </span>
                          <!-- History count -->
                          <span class="text-[10px] text-gray-400 text-right">{{ tl.data_points.length }} pts</span>
                        </div>

                        <!-- Mobile layout -->
                        <div class="sm:hidden">
                          <div class="flex items-center justify-between gap-2">
                            <span class="text-xs font-medium text-gray-800 truncate">{{ tl.biomarker_name }}</span>
                            <span class="text-[10px] font-medium px-1.5 py-0.5 rounded-full shrink-0" [class]="getStatusBadgeClass(tl.latest_status)">
                              {{ formatStatus(tl.latest_status) }}
                            </span>
                          </div>
                          <div class="flex items-center gap-3 mt-1 text-[10px] text-gray-500">
                            <span class="font-semibold" [class]="getValueClass(tl.latest_status)">{{ tl.latest_value }} {{ tl.unit || '' }}</span>
                            <span>{{ formatDate(tl.latest_date) }}</span>
                            @if (tl.change_percent != null) {
                              <span class="font-medium"
                                [class]="tl.trend === 'improving' ? 'text-green-700' : tl.trend === 'worsening' ? 'text-red-700' : 'text-gray-500'">
                                {{ tl.change_percent >= 0 ? '+' : '' }}{{ tl.change_percent }}%
                              </span>
                            }
                            <span>{{ tl.data_points.length }} pts</span>
                          </div>
                          @if (hasConvertedLatest(tl)) {
                            <div class="text-[9px] text-gray-400 mt-0.5">
                              (Originally: {{ getOriginalLatest(tl) }})
                            </div>
                          }
                        </div>
                      </button>

                      <!-- Expanded History with Sparkline -->
                      @if (expandedBiomarker() === tl.biomarker_name) {
                        <div class="px-4 pb-3 pt-1 bg-gray-50/50">
                          <!-- Sparkline Chart -->
                          @if (tl.data_points.length >= 2) {
                            <div class="mb-3">
                              <div class="text-[10px] font-semibold text-gray-500 uppercase tracking-wide mb-1.5">
                                Trend Chart
                              </div>
                              <div class="bg-white border border-gray-100 rounded-lg p-3">
                                <canvas
                                  [id]="getCanvasId(tl.biomarker_name)"
                                  class="w-full"
                                  style="height: 160px;"
                                ></canvas>
                              </div>
                            </div>
                          }

                          <div class="text-[10px] font-semibold text-gray-500 uppercase tracking-wide mb-2">
                            Historical Values ({{ tl.data_points.length }} readings)
                          </div>
                          @if (tl.ref_min != null || tl.ref_max != null) {
                            <div class="text-[10px] text-gray-400 mb-2">
                              Reference Range: {{ tl.ref_min ?? '—' }} – {{ tl.ref_max ?? '—' }} {{ tl.unit || '' }}
                            </div>
                          }
                          <div class="overflow-x-auto">
                            <table class="w-full text-[11px]">
                              <thead>
                                <tr class="border-b border-gray-200">
                                  <th class="text-left py-1.5 font-semibold text-gray-600 pr-4">Date</th>
                                  <th class="text-right py-1.5 font-semibold text-gray-600 pr-4">Value</th>
                                  @if (hasAnyConverted(tl)) {
                                    <th class="text-right py-1.5 font-semibold text-gray-600 pr-4">Original</th>
                                  }
                                  <th class="text-center py-1.5 font-semibold text-gray-600 pr-4">Status</th>
                                  <th class="text-left py-1.5 font-semibold text-gray-600">Report</th>
                                </tr>
                              </thead>
                              <tbody>
                                @for (dp of getReversedDataPoints(tl); track dp.date + dp.value) {
                                  <tr class="border-b border-gray-100/50">
                                    <td class="py-1.5 pr-4 text-gray-700">{{ formatDate(dp.date) }}</td>
                                    <td class="py-1.5 pr-4 text-right font-medium" [class]="getValueClass(dp.status)">
                                      {{ dp.value }} <span class="text-gray-400 font-normal">{{ dp.unit || '' }}</span>
                                    </td>
                                    @if (hasAnyConverted(tl)) {
                                      <td class="py-1.5 pr-4 text-right text-gray-400">
                                        @if (dp.was_converted && dp.original_value != null) {
                                          {{ dp.original_value }} {{ dp.original_unit || '' }}
                                        } @else {
                                          —
                                        }
                                      </td>
                                    }
                                    <td class="py-1.5 pr-4 text-center">
                                      <span class="text-[10px] px-1.5 py-0.5 rounded-full font-medium" [class]="getStatusBadgeClass(dp.status)">
                                        {{ formatStatus(dp.status) }}
                                      </span>
                                    </td>
                                    <td class="py-1.5 text-gray-500 truncate max-w-[180px]">{{ dp.report_name || '—' }}</td>
                                  </tr>
                                }
                              </tbody>
                            </table>
                          </div>
                        </div>
                      }
                    }
                  </div>
                </div>
              }
            </div>
          }

          @if (filteredGroups().length === 0 && allTimelines().length > 0) {
            <div class="bg-white border border-gray-100 rounded-xl p-6 text-center">
              <p class="text-xs text-gray-500">No biomarkers match your filters. Try adjusting your search or filters.</p>
            </div>
          }
        </div>

        <!-- Non-Lab Results Section -->
        @if (nonLabGroups().length > 0) {
          <div class="space-y-3">
            <div class="flex items-center gap-2">
              <span class="text-base">🏥</span>
              <h2 class="text-sm font-bold text-gray-900">Imaging & Procedure Results</h2>
              <span class="text-[10px] text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded-full">{{ nonLabResults().length }}</span>
            </div>

            @for (nlg of nonLabGroups(); track nlg.category) {
              <div class="bg-white border border-gray-100 rounded-xl overflow-hidden">
                <div class="px-4 py-2.5 bg-gray-50 border-b border-gray-100">
                  <span class="text-xs font-semibold text-gray-700">{{ nlg.category }}</span>
                  <span class="text-[10px] text-gray-400 ml-1.5">{{ nlg.results.length }} results</span>
                </div>
                <div class="divide-y divide-gray-50">
                  @for (nr of nlg.results; track nr.id) {
                    <div class="px-4 py-2.5">
                      <div class="flex items-start justify-between gap-3">
                        <div class="min-w-0 flex-1">
                          <div class="text-xs font-medium text-gray-800">{{ nr.test_name }}</div>
                          <div class="text-[11px] text-gray-600 mt-0.5 leading-relaxed">{{ nr.value_text }}</div>
                        </div>
                        <div class="text-right shrink-0">
                          <div class="text-[10px] text-gray-500">{{ formatDate(nr.report_date) }}</div>
                          @if (nr.status_flag && nr.status_flag !== 'unknown') {
                            <span class="text-[9px] font-medium px-1.5 py-0.5 rounded-full mt-0.5 inline-block" [class]="getStatusBadgeClass(nr.status_flag)">
                              {{ formatStatus(nr.status_flag) }}
                            </span>
                          }
                        </div>
                      </div>
                      @if (nr.report_name) {
                        <div class="text-[9px] text-gray-400 mt-1">{{ nr.report_name }}</div>
                      }
                    </div>
                  }
                </div>
              </div>
            }
          </div>
        }

        <!-- Info Card -->
        <div class="bg-white border border-gray-100 rounded-xl p-4">
          <div class="flex items-start gap-3">
            <span class="text-lg shrink-0">🩺</span>
            <div>
              <p class="text-xs font-semibold text-gray-700">Share with your doctor</p>
              <p class="text-[10px] text-gray-500 mt-0.5 leading-relaxed">
                Download your biomarker data as CSV (for spreadsheets) or PDF (for printing).
                This master sheet gives your doctor a complete picture of all your test results in one place.
              </p>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class BiomarkerMasterComponent implements OnInit, AfterViewChecked {
  pageState = signal<PageState>('loading');
  allTimelines = signal<BiomarkerTimeline[]>([]);
  nonLabResults = signal<NonLabResult[]>([]);
  reportCount = signal(0);

  // Filters
  searchQuery = signal('');
  categoryFilter = signal('all');
  statusFilter = signal<StatusFilter>('all');

  // UI state
  expandedCategories = signal<Set<string>>(new Set());
  expandedBiomarker = signal<string | null>(null);
  pdfGenerating = signal(false);
  private renderedSparklines = new Set<string>();

  // Category options for the dropdown
  categoryOptions = BIOMARKER_CATEGORY_ORDER.map(key => ({
    key,
    label: BIOMARKER_CATEGORY_LABELS[key] ?? key,
    icon: BIOMARKER_CATEGORY_ICONS[key] ?? '📊',
  }));

  // Computed values
  totalBiomarkers = computed(() => this.allTimelines().length);

  abnormalCount = computed(() => {
    const abnormalStatuses: BiomarkerStatus[] = ['low', 'high', 'critical_low', 'critical_high', 'borderline_low', 'borderline_high'];
    return this.allTimelines().filter(tl => abnormalStatuses.includes(tl.latest_status)).length;
  });

  dateRange = computed(() => {
    const tls = this.allTimelines();
    if (tls.length === 0) return { start: null as string | null, end: null as string | null };

    let start: string | null = null;
    let end: string | null = null;
    for (const tl of tls) {
      for (const dp of tl.data_points) {
        if (!start || dp.date < start) start = dp.date;
        if (!end || dp.date > end) end = dp.date;
      }
    }
    return { start, end };
  });

  nonLabGroups = computed((): NonLabGroup[] => {
    const results = this.nonLabResults();
    if (results.length === 0) return [];

    const grouped = new Map<string, NonLabResult[]>();
    for (const nr of results) {
      const list = grouped.get(nr.category) ?? [];
      list.push(nr);
      grouped.set(nr.category, list);
    }

    const categoryOrder = ['Urine Analysis', 'Kidney Function', 'Blood Typing', 'Fibroscan', 'Endoscopy', 'CT Scan', 'Ultrasound', 'MRI', 'X-Ray', 'ECG', 'Echocardiogram', 'Other'];
    const groups: NonLabGroup[] = [];
    for (const cat of categoryOrder) {
      const list = grouped.get(cat);
      if (list && list.length > 0) {
        groups.push({ category: cat, results: list });
        grouped.delete(cat);
      }
    }
    // Any remaining categories
    for (const [cat, list] of grouped) {
      groups.push({ category: cat, results: list });
    }

    return groups;
  });

  filteredGroups = computed(() => {
    const query = this.searchQuery().toLowerCase().trim();
    const catFilter = this.categoryFilter();
    const statusF = this.statusFilter();
    const expanded = this.expandedCategories();

    // Group timelines by category
    const byCategory = new Map<string, BiomarkerTimeline[]>();
    for (const tl of this.allTimelines()) {
      // Apply search filter
      if (query && !tl.biomarker_name.toLowerCase().includes(query)) continue;

      // Apply category filter
      if (catFilter !== 'all' && tl.category !== catFilter) continue;

      // Apply status filter
      if (statusF !== 'all') {
        const s = tl.latest_status;
        if (statusF === 'normal' && !['normal', 'good', 'excellent'].includes(s)) continue;
        if (statusF === 'abnormal' && !['low', 'high', 'critical_low', 'critical_high'].includes(s)) continue;
        if (statusF === 'borderline' && !['borderline_low', 'borderline_high'].includes(s)) continue;
      }

      const list = byCategory.get(tl.category) ?? [];
      list.push(tl);
      byCategory.set(tl.category, list);
    }

    // Build category groups in order
    const groups: CategoryGroup[] = [];
    for (const cat of BIOMARKER_CATEGORY_ORDER) {
      const tls = byCategory.get(cat);
      if (!tls || tls.length === 0) continue;

      groups.push({
        key: cat,
        label: BIOMARKER_CATEGORY_LABELS[cat] ?? cat,
        icon: BIOMARKER_CATEGORY_ICONS[cat] ?? '📊',
        timelines: tls,
        expanded: expanded.has(cat),
      });
    }

    // Handle uncategorized
    for (const [cat, tls] of byCategory) {
      if (!BIOMARKER_CATEGORY_ORDER.includes(cat)) {
        groups.push({
          key: cat,
          label: cat.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase()),
          icon: '📊',
          timelines: tls,
          expanded: expanded.has(cat),
        });
      }
    }

    return groups;
  });

  constructor(
    private longitudinalService: LongitudinalService,
    private csvExportService: CsvExportService,
    private elementRef: ElementRef,
  ) {}

  ngOnInit(): void {
    this.loadData();
  }

  ngAfterViewChecked(): void {
    // Render sparkline for the currently expanded biomarker
    const expanded = this.expandedBiomarker();
    if (expanded && !this.renderedSparklines.has(expanded)) {
      const tl = this.allTimelines().find(t => t.biomarker_name === expanded);
      if (tl && tl.data_points.length >= 2) {
        const canvasId = this.getCanvasId(expanded);
        const canvas = this.elementRef.nativeElement.querySelector('#' + canvasId) as HTMLCanvasElement;
        if (canvas) {
          this.renderedSparklines.add(expanded);
          this.renderSparkline(canvas, tl);
        }
      }
    }
  }

  // ============================
  // Data Loading
  // ============================

  async loadData(): Promise<void> {
    this.pageState.set('loading');

    try {
      const [timelines, count, nonLab] = await Promise.all([
        this.longitudinalService.buildTimelines(),
        this.longitudinalService.getReportCount(),
        this.longitudinalService.getNonLabResults(),
      ]);

      if (timelines.length === 0 && nonLab.length === 0) {
        this.pageState.set('empty');
        return;
      }

      this.allTimelines.set(timelines);
      this.reportCount.set(count);
      this.nonLabResults.set(nonLab);

      // Auto-expand all categories
      const allCats = new Set(timelines.map(tl => tl.category));
      this.expandedCategories.set(allCats);

      this.pageState.set('ready');
    } catch (err) {
      console.error('[BiomarkerMaster] loadData error:', err);
      this.pageState.set('empty');
    }
  }

  // ============================
  // Sparkline Rendering (Canvas 2D)
  // ============================

  private renderSparkline(canvas: HTMLCanvasElement, tl: BiomarkerTimeline): void {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Get actual display size
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    canvas.width = rect.width * dpr;
    canvas.height = rect.height * dpr;
    ctx.scale(dpr, dpr);

    const W = rect.width;
    const H = rect.height;
    const pad = { top: 15, right: 15, bottom: 25, left: 45 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const points = tl.data_points;
    const values = points.map(p => p.value);
    const refMin = tl.ref_min;
    const refMax = tl.ref_max;

    // Calculate Y range with some padding
    let yMin = Math.min(...values);
    let yMax = Math.max(...values);
    if (refMin != null) yMin = Math.min(yMin, refMin);
    if (refMax != null) yMax = Math.max(yMax, refMax);
    const yPad = (yMax - yMin) * 0.15 || 1;
    yMin -= yPad;
    yMax += yPad;

    // Date-proportional X scaling: use actual timestamps for spacing
    const timestamps = points.map(p => new Date(p.date).getTime());
    const tMin = Math.min(...timestamps);
    const tMax = Math.max(...timestamps);
    const tRange = tMax - tMin;

    // If all points are on the same date (or single point), fall back to equal spacing
    const xScale = (i: number) => {
      if (tRange === 0) {
        return pad.left + (i / Math.max(points.length - 1, 1)) * plotW;
      }
      return pad.left + ((timestamps[i] - tMin) / tRange) * plotW;
    };
    const yScale = (v: number) => pad.top + plotH - ((v - yMin) / (yMax - yMin)) * plotH;

    // Draw reference range band
    if (refMin != null && refMax != null) {
      ctx.fillStyle = 'rgba(34, 197, 94, 0.08)';
      const y1 = yScale(refMax);
      const y2 = yScale(refMin);
      ctx.fillRect(pad.left, y1, plotW, y2 - y1);

      // Reference lines (dashed)
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.35)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      // Max line
      ctx.beginPath();
      ctx.moveTo(pad.left, y1);
      ctx.lineTo(pad.left + plotW, y1);
      ctx.stroke();
      // Min line
      ctx.beginPath();
      ctx.moveTo(pad.left, y2);
      ctx.lineTo(pad.left + plotW, y2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Labels
      ctx.fillStyle = '#22c55e';
      ctx.font = '9px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(String(refMax), pad.left - 4, y1 + 3);
      ctx.fillText(String(refMin), pad.left - 4, y2 + 3);
    }

    // Draw line
    ctx.strokeStyle = '#6366f1';
    ctx.lineWidth = 2;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let i = 0; i < points.length; i++) {
      const x = xScale(i);
      const y = yScale(points[i].value);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Draw dots
    for (let i = 0; i < points.length; i++) {
      const x = xScale(i);
      const y = yScale(points[i].value);
      const status = points[i].status;

      const isAbnormal = ['low', 'high', 'critical_low', 'critical_high'].includes(status);
      const isBorderline = ['borderline_low', 'borderline_high'].includes(status);

      ctx.beginPath();
      ctx.arc(x, y, isAbnormal ? 5 : isBorderline ? 4 : 3, 0, Math.PI * 2);

      if (isAbnormal) {
        ctx.fillStyle = '#ef4444';
      } else if (isBorderline) {
        ctx.fillStyle = '#f59e0b';
      } else {
        ctx.fillStyle = '#22c55e';
      }
      ctx.fill();

      // White border
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      // Value label
      ctx.fillStyle = '#374151';
      ctx.font = 'bold 9px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(points[i].value), x, y - 9);
    }

    // X axis date labels — show at proportional positions, skip overlapping
    ctx.fillStyle = '#9ca3af';
    ctx.font = '9px system-ui, -apple-system, sans-serif';
    ctx.textAlign = 'center';
    const minLabelGap = 55; // minimum px between date labels to avoid overlap
    let lastLabelX = -Infinity;
    for (let i = 0; i < points.length; i++) {
      const x = xScale(i);
      const dateStr = this.formatDateCompact(points[i].date);
      // Always show first and last; show others only if enough gap
      if (i === 0 || i === points.length - 1 || (x - lastLabelX) >= minLabelGap) {
        ctx.fillText(dateStr, x, H - 5);
        lastLabelX = x;
      }
    }
  }

  // ============================
  // UI Interactions
  // ============================

  toggleCategory(key: string): void {
    this.expandedCategories.update(set => {
      const next = new Set(set);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }

  toggleExpand(biomarkerName: string): void {
    const current = this.expandedBiomarker();
    if (current === biomarkerName) {
      this.expandedBiomarker.set(null);
    } else {
      this.renderedSparklines.delete(biomarkerName); // Reset so it re-renders
      this.expandedBiomarker.set(biomarkerName);
    }
  }

  getReversedDataPoints(tl: BiomarkerTimeline): BiomarkerDataPoint[] {
    return [...tl.data_points].reverse();
  }

  hasConvertedLatest(tl: BiomarkerTimeline): boolean {
    if (tl.data_points.length === 0) return false;
    const latest = tl.data_points[tl.data_points.length - 1];
    return latest.was_converted && latest.original_value != null;
  }

  getOriginalLatest(tl: BiomarkerTimeline): string {
    if (tl.data_points.length === 0) return '';
    const latest = tl.data_points[tl.data_points.length - 1];
    if (!latest.was_converted || latest.original_value == null) return '';
    return `${latest.original_value} ${latest.original_unit || ''}`;
  }

  hasAnyConverted(tl: BiomarkerTimeline): boolean {
    return tl.data_points.some(dp => dp.was_converted && dp.original_value != null);
  }

  getCanvasId(biomarkerName: string): string {
    return 'sparkline-' + biomarkerName.replace(/[^a-zA-Z0-9]/g, '_');
  }

  // ============================
  // CSV Export
  // ============================

  downloadCsv(): void {
    const rows: Record<string, unknown>[] = [];

    // Lab biomarkers
    for (const tl of this.allTimelines()) {
      const latest = tl.data_points.length > 0 ? tl.data_points[tl.data_points.length - 1] : null;
      rows.push({
        category: BIOMARKER_CATEGORY_LABELS[tl.category] ?? tl.category,
        biomarker: tl.biomarker_name,
        latest_value: tl.latest_value,
        unit: tl.unit ?? '',
        original_value: latest?.was_converted ? latest.original_value : '',
        original_unit: latest?.was_converted ? latest.original_unit : '',
        status: this.formatStatus(tl.latest_status),
        ref_min: tl.ref_min ?? '',
        ref_max: tl.ref_max ?? '',
        last_tested: tl.latest_date,
        trend: TREND_LABELS[tl.trend] ?? '',
        change_pct: tl.change_percent != null ? tl.change_percent + '%' : '',
        readings: tl.data_points.length,
      });
    }

    const columns = [
      { header: 'Category', key: 'category' },
      { header: 'Biomarker', key: 'biomarker' },
      { header: 'Latest Value', key: 'latest_value' },
      { header: 'Unit', key: 'unit' },
      { header: 'Original Value', key: 'original_value' },
      { header: 'Original Unit', key: 'original_unit' },
      { header: 'Status', key: 'status' },
      { header: 'Ref Min', key: 'ref_min' },
      { header: 'Ref Max', key: 'ref_max' },
      { header: 'Last Tested', key: 'last_tested' },
      { header: 'Trend', key: 'trend' },
      { header: 'Change %', key: 'change_pct' },
      { header: '# Readings', key: 'readings' },
    ];

    // Non-lab results
    if (this.nonLabResults().length > 0) {
      rows.push({}); // Empty separator row
      rows.push({ category: '--- IMAGING & PROCEDURE RESULTS ---', biomarker: '', latest_value: '', unit: '' });
      for (const nr of this.nonLabResults()) {
        rows.push({
          category: nr.category,
          biomarker: nr.test_name,
          latest_value: nr.value_text,
          unit: nr.unit ?? '',
          original_value: '',
          original_unit: '',
          status: nr.status_flag ? this.formatStatus(nr.status_flag) : '',
          ref_min: '',
          ref_max: '',
          last_tested: nr.report_date,
          trend: '',
          change_pct: '',
          readings: '',
        });
      }
    }

    this.csvExportService.exportCsv(
      `HealthGuard_Biomarker_MasterSheet_${new Date().toISOString().substring(0, 10)}`,
      columns,
      rows,
    );
  }

  // ============================
  // PDF Export (Improved)
  // ============================

  async downloadPdf(): Promise<void> {
    this.pdfGenerating.set(true);

    try {
      const pdfMakeModule = await import('pdfmake/build/pdfmake');
      const pdfFontsModule = await import('pdfmake/build/vfs_fonts');
      const pdfMake = pdfMakeModule.default || pdfMakeModule;
      const vfs = (pdfFontsModule as any).default?.pdfMake?.vfs || (pdfFontsModule as any).pdfMake?.vfs || (pdfFontsModule as any).default?.vfs;
      if (vfs) (pdfMake as any).vfs = vfs;

      const docDef = this.buildPdfDefinition();
      const fileName = `HealthGuard_Biomarker_MasterSheet_${new Date().toISOString().substring(0, 10)}.pdf`;
      pdfMake.createPdf(docDef).download(fileName);
    } catch (err) {
      console.error('[BiomarkerMaster] PDF generation failed:', err);
    } finally {
      this.pdfGenerating.set(false);
    }
  }

  private buildPdfDefinition(): any {
    const content: any[] = [];

    // Title
    content.push({
      text: 'Personal Health Biomarker Master Sheet',
      style: 'title',
      margin: [0, 0, 0, 4],
    });
    content.push({
      text: `Generated: ${new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })}  |  ${this.totalBiomarkers()} biomarkers from ${this.reportCount()} reports`,
      style: 'subtitle',
      margin: [0, 0, 0, 12],
    });

    // Category tables — IMPROVED with larger fonts and colored abnormal values
    for (const cat of BIOMARKER_CATEGORY_ORDER) {
      const tls = this.allTimelines().filter(tl => tl.category === cat);
      if (tls.length === 0) continue;

      const label = (BIOMARKER_CATEGORY_ICONS[cat] ?? '') + ' ' + (BIOMARKER_CATEGORY_LABELS[cat] ?? cat);
      content.push({
        text: label,
        style: 'categoryHeader',
        margin: [0, 8, 0, 4],
      });

      const tableBody: any[][] = [
        [
          { text: 'Biomarker', style: 'tableHeader' },
          { text: 'Value', style: 'tableHeader' },
          { text: 'Status', style: 'tableHeader' },
          { text: 'Ref Range', style: 'tableHeader' },
          { text: 'Last Tested', style: 'tableHeader' },
          { text: 'Trend', style: 'tableHeader' },
        ],
      ];

      for (const tl of tls) {
        const statusColor = this.getPdfStatusColor(tl.latest_status);
        const isAbnormal = ['low', 'high', 'critical_low', 'critical_high', 'borderline_low', 'borderline_high'].includes(tl.latest_status);
        const isCritical = ['critical_low', 'critical_high'].includes(tl.latest_status);

        // Build value text with optional original
        const latest = tl.data_points.length > 0 ? tl.data_points[tl.data_points.length - 1] : null;
        const valueStack: any[] = [
          {
            text: `${tl.latest_value} ${tl.unit ?? ''}`,
            fontSize: 9,
            bold: isAbnormal,
            color: isAbnormal ? statusColor : '#111827',
          },
        ];
        if (latest?.was_converted && latest.original_value != null) {
          valueStack.push({
            text: `(Orig: ${latest.original_value} ${latest.original_unit || ''})`,
            fontSize: 7,
            color: '#9ca3af',
          });
        }

        tableBody.push([
          { text: tl.biomarker_name, fontSize: 9 },
          { stack: valueStack },
          {
            text: this.formatStatus(tl.latest_status),
            fontSize: 8,
            bold: isAbnormal,
            color: statusColor,
            ...(isCritical ? { decoration: 'underline' } : {}),
          },
          {
            text: tl.ref_min != null || tl.ref_max != null ? `${tl.ref_min ?? '—'} – ${tl.ref_max ?? '—'} ${tl.unit ?? ''}` : '—',
            fontSize: 8,
            color: '#6b7280',
          },
          { text: tl.latest_date, fontSize: 8, color: '#4b5563' },
          {
            text: `${TREND_LABELS[tl.trend] ?? ''}${tl.change_percent != null ? ' (' + (tl.change_percent >= 0 ? '+' : '') + tl.change_percent + '%)' : ''}`,
            fontSize: 8,
            color: tl.trend === 'improving' ? '#15803d' : tl.trend === 'worsening' ? '#b91c1c' : '#6b7280',
          },
        ]);
      }

      content.push({
        table: {
          headerRows: 1,
          widths: ['*', 'auto', 'auto', 'auto', 'auto', 'auto'],
          body: tableBody,
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0,
          hLineColor: () => '#e5e7eb',
          paddingLeft: () => 5,
          paddingRight: () => 5,
          paddingTop: () => 4,
          paddingBottom: () => 4,
        },
        margin: [0, 0, 0, 3],
      });
    }

    // Non-lab results in PDF
    const nonLab = this.nonLabResults();
    if (nonLab.length > 0) {
      content.push({
        text: '🏥 Imaging & Procedure Results',
        style: 'categoryHeader',
        margin: [0, 15, 0, 4],
      });

      const nonLabBody: any[][] = [
        [
          { text: 'Category', style: 'tableHeader' },
          { text: 'Test', style: 'tableHeader' },
          { text: 'Finding / Value', style: 'tableHeader' },
          { text: 'Date', style: 'tableHeader' },
          { text: 'Report', style: 'tableHeader' },
        ],
      ];

      for (const nr of nonLab) {
        nonLabBody.push([
          { text: nr.category, fontSize: 8, color: '#6b7280' },
          { text: nr.test_name, fontSize: 9 },
          { text: nr.value_text || '—', fontSize: 8 },
          { text: nr.report_date, fontSize: 8, color: '#4b5563' },
          { text: nr.report_name || '—', fontSize: 8, color: '#6b7280' },
        ]);
      }

      content.push({
        table: {
          headerRows: 1,
          widths: ['auto', '*', '*', 'auto', 'auto'],
          body: nonLabBody,
        },
        layout: {
          hLineWidth: () => 0.5,
          vLineWidth: () => 0,
          hLineColor: () => '#e5e7eb',
          paddingLeft: () => 5,
          paddingRight: () => 5,
          paddingTop: () => 4,
          paddingBottom: () => 4,
        },
        margin: [0, 0, 0, 3],
      });
    }

    // Footer note
    content.push({
      text: 'This report is generated from uploaded medical records. Always consult your healthcare provider for medical advice.',
      style: 'footnote',
      margin: [0, 12, 0, 0],
    });

    return {
      pageSize: 'A4',
      pageOrientation: 'landscape' as const,
      pageMargins: [30, 35, 30, 35],
      content,
      styles: {
        title: { fontSize: 18, bold: true, color: '#111827' },
        subtitle: { fontSize: 10, color: '#6b7280' },
        categoryHeader: { fontSize: 12, bold: true, color: '#1f2937' },
        tableHeader: { fontSize: 10, bold: true, color: '#374151', fillColor: '#f3f4f6' },
        footnote: { fontSize: 8, color: '#9ca3af', italics: true },
      },
    };
  }

  // ============================
  // Display Helpers
  // ============================

  formatStatus(status: BiomarkerStatus | string): string {
    switch (status) {
      case 'normal': return 'Normal';
      case 'good': return 'Good';
      case 'excellent': return 'Excellent';
      case 'borderline_low': return 'Borderline Low';
      case 'borderline_high': return 'Borderline High';
      case 'low': return 'Low';
      case 'high': return 'High';
      case 'critical_low': return 'Critical Low';
      case 'critical_high': return 'Critical High';
      case 'unknown': return 'Unknown';
      default: return status;
    }
  }

  getStatusBadgeClass(status: BiomarkerStatus | string): string {
    switch (status) {
      case 'normal':
      case 'good':
      case 'excellent':
        return 'bg-green-50 text-green-700';
      case 'borderline_low':
      case 'borderline_high':
        return 'bg-amber-50 text-amber-700';
      case 'low':
      case 'high':
        return 'bg-orange-50 text-orange-700';
      case 'critical_low':
      case 'critical_high':
        return 'bg-red-50 text-red-700';
      default:
        return 'bg-gray-50 text-gray-600';
    }
  }

  getValueClass(status: BiomarkerStatus | string): string {
    switch (status) {
      case 'normal':
      case 'good':
      case 'excellent':
        return 'text-gray-900';
      case 'borderline_low':
      case 'borderline_high':
        return 'text-amber-700 font-bold';
      case 'low':
      case 'high':
        return 'text-orange-700 font-bold';
      case 'critical_low':
      case 'critical_high':
        return 'text-red-700 font-bold';
      default:
        return 'text-gray-900';
    }
  }

  getPdfStatusColor(status: BiomarkerStatus | string): string {
    switch (status) {
      case 'normal':
      case 'good':
      case 'excellent':
        return '#15803d';
      case 'borderline_low':
      case 'borderline_high':
        return '#b45309';
      case 'low':
      case 'high':
        return '#c2410c';
      case 'critical_low':
      case 'critical_high':
        return '#b91c1c';
      default:
        return '#6b7280';
    }
  }

  getTrendClass(trend: TrendDirection): string {
    return TREND_COLORS[trend] ?? 'text-gray-500 bg-gray-50 border-gray-200';
  }

  getTrendIcon(trend: TrendDirection): string {
    return TREND_ICONS[trend] ?? '';
  }

  getTrendLabel(trend: TrendDirection): string {
    return TREND_LABELS[trend] ?? '';
  }

  formatDate(dateStr: string): string {
    try {
      const d = new Date(dateStr + 'T00:00:00');
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }

  formatDateShort(dateStr: string): string {
    try {
      const d = new Date(dateStr + 'T00:00:00');
      return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }

  formatDateCompact(dateStr: string): string {
    try {
      const d = new Date(dateStr + 'T00:00:00');
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    } catch {
      return dateStr;
    }
  }
}
