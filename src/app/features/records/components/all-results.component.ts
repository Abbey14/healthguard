import { Component, input, output, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  MedicalRecord,
  MedicalRecordResult,
  TestCatalogEntry,
  CATEGORY_ORDER,
  CATEGORY_LABELS,
  StatusFlag,
} from '../../../core/models/medical-record.model';

interface FlatResult {
  result: MedicalRecordResult;
  recordFileName: string;
  recordId: string;
  category: string;
  categoryLabel: string;
}

@Component({
  selector: 'app-all-results',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-4">
      <!-- Filters bar -->
      <div class="bg-white rounded-xl border border-gray-100 p-4">
        <div class="flex flex-wrap items-center gap-3">
          <!-- Category filter -->
          <select
            [(ngModel)]="filterCategory"
            class="px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400 bg-white"
          >
            <option value="">All Categories</option>
            @for (cat of availableCategories(); track cat) {
              <option [value]="cat">{{ getCategoryLabel(cat) }}</option>
            }
          </select>

          <!-- Status filter -->
          <select
            [(ngModel)]="filterStatus"
            class="px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400 bg-white"
          >
            <option value="">All Status</option>
            <option value="abnormal">Abnormal Only</option>
            <option value="excellent">Excellent</option>
            <option value="good">Good</option>
            <option value="normal">Normal Only</option>
            <option value="high">High</option>
            <option value="low">Low</option>
            <option value="critical_high">Critical High</option>
            <option value="critical_low">Critical Low</option>
            <option value="borderline_high">Borderline High</option>
            <option value="borderline_low">Borderline Low</option>
            <option value="unknown">Unknown</option>
          </select>

          <!-- Date range -->
          <div class="flex items-center gap-2">
            <input
              type="date"
              [(ngModel)]="dateFrom"
              class="px-2 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400 bg-white"
              placeholder="From"
            />
            <span class="text-gray-400 text-xs">to</span>
            <input
              type="date"
              [(ngModel)]="dateTo"
              class="px-2 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400 bg-white"
              placeholder="To"
            />
          </div>

          <!-- Search -->
          <div class="flex-1 min-w-[200px]">
            <input
              type="text"
              [(ngModel)]="searchQuery"
              placeholder="Search test name..."
              class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400"
            />
          </div>

          <!-- Clear filters -->
          @if (hasActiveFilters()) {
            <button
              (click)="clearFilters()"
              class="px-3 py-2 text-xs font-medium text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-colors"
            >
              Clear All
            </button>
          }
        </div>

        <!-- Summary -->
        <div class="flex items-center gap-4 mt-3 pt-3 border-t border-gray-50">
          <span class="text-xs text-gray-500">
            {{ filteredResults().length }} result{{ filteredResults().length !== 1 ? 's' : '' }}
          </span>
          @if (abnormalFiltered() > 0) {
            <span class="text-xs text-amber-600 font-medium">
              {{ abnormalFiltered() }} abnormal
            </span>
          }
        </div>
      </div>

      <!-- Grouped results -->
      @if (filteredResults().length === 0) {
        <div class="bg-white rounded-xl border border-gray-100 p-12 text-center">
          <div class="w-14 h-14 bg-gray-100 rounded-full flex items-center justify-center mx-auto mb-3">
            <svg class="w-7 h-7 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          </div>
          <p class="text-sm text-gray-500">No results found matching your filters</p>
        </div>
      } @else {
        @for (group of groupedFilteredResults(); track group.category) {
          <div class="bg-white rounded-xl border border-gray-100 overflow-hidden">
            <!-- Category header -->
            <div class="px-5 py-3 bg-gray-50/70 border-b border-gray-100">
              <h3 class="text-sm font-semibold text-gray-700">{{ group.label }}</h3>
              <p class="text-[10px] text-gray-400 mt-0.5">{{ group.items.length }} result{{ group.items.length !== 1 ? 's' : '' }}</p>
            </div>

            <!-- Results table -->
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="border-b border-gray-100">
                    <th class="text-left py-2.5 px-4 font-semibold text-gray-600 text-xs">Test Name</th>
                    <th class="text-right py-2.5 px-4 font-semibold text-gray-600 text-xs">Value</th>
                    <th class="text-left py-2.5 px-3 font-semibold text-gray-600 text-xs">Unit</th>
                    <th class="text-center py-2.5 px-3 font-semibold text-gray-600 text-xs">Status</th>
                    <th class="text-left py-2.5 px-3 font-semibold text-gray-600 text-xs">Ref. Range</th>
                    <th class="text-left py-2.5 px-4 font-semibold text-gray-600 text-xs">Report Date</th>
                    <th class="text-left py-2.5 px-4 font-semibold text-gray-600 text-xs">Source</th>
                  </tr>
                </thead>
                <tbody>
                  @for (item of group.items; track item.result.id) {
                    <tr class="border-b border-gray-50 hover:bg-gray-50/50 transition-colors">
                      <td class="py-2.5 px-4">
                        <span class="font-medium text-gray-800">{{ item.result.test_name_standardized ?? item.result.test_name_original }}</span>
                      </td>
                      <td class="py-2.5 px-4 text-right font-mono text-gray-800">
                        {{ item.result.value ?? item.result.value_text ?? '-' }}
                      </td>
                      <td class="py-2.5 px-3 text-gray-500">{{ item.result.unit ?? '' }}</td>
                      <td class="py-2.5 px-3 text-center">
                        @if (item.result.status_flag) {
                          <span
                            class="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full"
                            [class]="getStatusClasses(item.result.status_flag)"
                          >
                            {{ formatStatus(item.result.status_flag) }}
                          </span>
                        }
                      </td>
                      <td class="py-2.5 px-3 text-xs text-gray-500">
                        {{ item.result.reference_range_text ?? '-' }}
                      </td>
                      <td class="py-2.5 px-4 text-xs text-gray-500">
                        {{ formatDate(item.result.report_date) }}
                      </td>
                      <td class="py-2.5 px-4">
                        @if (item.recordId) {
                          <button
                            (click)="viewReport.emit(item.recordId)"
                            class="text-xs text-primary-600 hover:text-primary-700 hover:underline truncate max-w-[120px] block"
                            [title]="item.recordFileName"
                          >
                            {{ item.recordFileName }}
                          </button>
                        } @else {
                          <span class="text-xs text-gray-400 italic">{{ item.recordFileName }}</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }
      }
    </div>
  `,
})
export class AllResultsComponent {
  records = input.required<MedicalRecord[]>();
  allResults = input.required<Map<string, MedicalRecordResult[]>>();
  testCatalog = input<TestCatalogEntry[]>([]);

  viewReport = output<string>();

  filterCategory = '';
  filterStatus = '';
  dateFrom = '';
  dateTo = '';
  searchQuery = '';

  private flatResults = computed((): FlatResult[] => {
    const records = this.records();
    const allResults = this.allResults();
    const catalog = this.testCatalog();
    const catalogMap = new Map<string, TestCatalogEntry>();
    for (const entry of catalog) {
      catalogMap.set(entry.id, entry);
    }

    const flat: FlatResult[] = [];

    // Add results from uploaded records
    for (const record of records) {
      if (record.processing_status !== 'completed') continue;
      const results = allResults.get(record.id!) ?? [];
      for (const result of results) {
        const catEntry = result.test_catalog_id ? catalogMap.get(result.test_catalog_id) : null;
        const category = catEntry?.category ?? 'Other';
        flat.push({
          result,
          recordFileName: record.original_file_name,
          recordId: record.id!,
          category,
          categoryLabel: CATEGORY_LABELS[category] ?? category,
        });
      }
    }

    // Add manual entries (no linked record)
    const manualResults = allResults.get('__manual__') ?? [];
    for (const result of manualResults) {
      const catEntry = result.test_catalog_id ? catalogMap.get(result.test_catalog_id) : null;
      const category = catEntry?.category ?? 'Other';
      flat.push({
        result,
        recordFileName: 'Manual Entry',
        recordId: '',
        category,
        categoryLabel: CATEGORY_LABELS[category] ?? category,
      });
    }

    // Sort by date descending, then test name
    flat.sort((a, b) => {
      const da = a.result.report_date ?? '';
      const db = b.result.report_date ?? '';
      if (da !== db) return db.localeCompare(da);
      return (a.result.test_name_standardized ?? '').localeCompare(b.result.test_name_standardized ?? '');
    });

    return flat;
  });

  filteredResults = computed((): FlatResult[] => {
    let results = this.flatResults();
    const cat = this.filterCategory;
    const status = this.filterStatus;
    const from = this.dateFrom;
    const to = this.dateTo;
    const query = this.searchQuery.toLowerCase();

    if (cat) {
      results = results.filter(r => r.category === cat);
    }

    if (status) {
      if (status === 'abnormal') {
        results = results.filter(r => r.result.status_flag && r.result.status_flag !== 'normal' && r.result.status_flag !== 'unknown' && r.result.status_flag !== 'good' && r.result.status_flag !== 'excellent');
      } else {
        results = results.filter(r => r.result.status_flag === status);
      }
    }

    if (from) {
      results = results.filter(r => (r.result.report_date ?? '') >= from);
    }
    if (to) {
      results = results.filter(r => (r.result.report_date ?? '') <= to);
    }

    if (query) {
      results = results.filter(r =>
        (r.result.test_name_standardized?.toLowerCase().includes(query)) ||
        (r.result.test_name_original?.toLowerCase().includes(query)),
      );
    }

    return results;
  });

  abnormalFiltered = computed(() =>
    this.filteredResults().filter(r => r.result.status_flag && r.result.status_flag !== 'normal' && r.result.status_flag !== 'unknown' && r.result.status_flag !== 'good' && r.result.status_flag !== 'excellent').length,
  );

  availableCategories = computed(() => {
    const cats = new Set<string>();
    for (const item of this.flatResults()) {
      cats.add(item.category);
    }
    return [...cats].sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a);
      const ib = CATEGORY_ORDER.indexOf(b);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });
  });

  groupedFilteredResults = computed(() => {
    const results = this.filteredResults();
    const groups = new Map<string, FlatResult[]>();
    for (const item of results) {
      if (!groups.has(item.category)) groups.set(item.category, []);
      groups.get(item.category)!.push(item);
    }

    const sorted = [...groups.entries()].sort(([a], [b]) => {
      const ia = CATEGORY_ORDER.indexOf(a);
      const ib = CATEGORY_ORDER.indexOf(b);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });

    return sorted.map(([category, items]) => ({
      category,
      label: CATEGORY_LABELS[category] ?? category,
      items,
    }));
  });

  hasActiveFilters = () =>
    this.filterCategory || this.filterStatus || this.dateFrom || this.dateTo || this.searchQuery;

  clearFilters() {
    this.filterCategory = '';
    this.filterStatus = '';
    this.dateFrom = '';
    this.dateTo = '';
    this.searchQuery = '';
  }

  getCategoryLabel(cat: string): string {
    return CATEGORY_LABELS[cat] ?? cat;
  }

  getStatusClasses(status: string): string {
    switch (status) {
      case 'excellent': return 'bg-emerald-100 text-emerald-800 font-semibold';
      case 'good': return 'bg-green-50 text-green-700';
      case 'normal': return 'bg-gray-100 text-gray-600';
      case 'low': return 'bg-blue-50 text-blue-700';
      case 'high': return 'bg-red-50 text-red-700';
      case 'critical_low': return 'bg-blue-100 text-blue-800 font-semibold';
      case 'critical_high': return 'bg-red-100 text-red-800 font-semibold';
      case 'borderline_low': return 'bg-yellow-50 text-yellow-700';
      case 'borderline_high': return 'bg-yellow-50 text-yellow-700';
      case 'unknown': return 'bg-gray-50 text-gray-500';
      default: return 'bg-gray-50 text-gray-600';
    }
  }

  formatStatus(status: string): string {
    switch (status) {
      case 'excellent': return 'Excellent';
      case 'good': return 'Good';
      case 'normal': return 'Normal';
      case 'low': return 'Low';
      case 'high': return 'High';
      case 'critical_low': return 'Critical Low';
      case 'critical_high': return 'Critical High';
      case 'borderline_low': return 'Borderline Low';
      case 'borderline_high': return 'Borderline High';
      case 'unknown': return 'Unknown';
      default: return status;
    }
  }

  formatDate(dateStr?: string | null): string {
    if (!dateStr) return '-';
    try {
      const date = new Date(dateStr + 'T00:00:00');
      return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }
}
