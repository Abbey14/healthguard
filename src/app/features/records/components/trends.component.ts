import {
  Component, input, signal, computed, ElementRef, ViewChild,
  AfterViewInit, OnDestroy, effect,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Chart, registerables } from 'chart.js';
import {
  MedicalRecord,
  MedicalRecordResult,
  TestCatalogEntry,
  CATEGORY_ORDER,
  CATEGORY_LABELS,
  getSituationTagOption,
} from '../../../core/models/medical-record.model';

Chart.register(...registerables);

interface TrendPoint {
  date: string;
  value: number;
  recordId: string;
  recordName: string;
  situationTag?: string | null;
  situationDetail?: string | null;
}

interface TestOption {
  name: string;
  catalogId?: string;
  category: string;
  count: number;
}

@Component({
  selector: 'app-trends',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-4">
      <!-- Test selector -->
      <div class="bg-white rounded-xl border border-gray-100 p-5">
        <label class="block text-sm font-medium text-gray-700 mb-2">Select a test to see trends</label>
        <div class="flex items-center gap-3">
          <!-- Category filter for test list -->
          <select
            [(ngModel)]="selectedCategory"
            class="px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400 bg-white"
          >
            <option value="">All Categories</option>
            @for (cat of availableCategories(); track cat) {
              <option [value]="cat">{{ getCategoryLabel(cat) }}</option>
            }
          </select>

          <!-- Test selector -->
          <select
            [(ngModel)]="selectedTestName"
            (ngModelChange)="onTestSelected()"
            class="flex-1 px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400 bg-white"
          >
            <option value="">Choose a test...</option>
            @for (test of filteredTestOptions(); track test.name) {
              <option [value]="test.name">
                {{ test.name }} ({{ test.count }} result{{ test.count !== 1 ? 's' : '' }})
              </option>
            }
          </select>
        </div>
      </div>

      @if (!selectedTestName) {
        <!-- Empty state -->
        <div class="bg-white rounded-xl border border-gray-100 p-12 text-center">
          <div class="w-16 h-16 bg-primary-50 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg class="w-8 h-8 text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z" />
            </svg>
          </div>
          <h3 class="text-lg font-semibold text-gray-800 mb-1">Track Test Trends</h3>
          <p class="text-sm text-gray-500 max-w-md mx-auto">
            Select a test from the dropdown to see how your values have changed over time across all your reports.
          </p>
        </div>
      } @else {
        <!-- Chart area -->
        <div class="bg-white rounded-xl border border-gray-100 p-5">
          <div class="flex items-center justify-between mb-4">
            <div>
              <h3 class="text-base font-semibold text-gray-800">{{ selectedTestName }}</h3>
              <p class="text-xs text-gray-400 mt-0.5">
                {{ trendData().length }} data point{{ trendData().length !== 1 ? 's' : '' }}
                @if (selectedCatalogEntry()) {
                  &middot; {{ selectedCatalogEntry()!.unit }}
                }
              </p>
            </div>
            @if (selectedCatalogEntry()?.reference_range) {
              <div class="text-right">
                <p class="text-[10px] text-gray-400 uppercase tracking-wide">Normal Range</p>
                <p class="text-sm font-medium text-green-600">
                  {{ formatRefRange(selectedCatalogEntry()!.reference_range) }}
                </p>
              </div>
            }
          </div>

          <!-- Chart canvas -->
          <div class="relative h-[320px]">
            <canvas #chartCanvas></canvas>
          </div>
        </div>

        <!-- Data points table -->
        <div class="bg-white rounded-xl border border-gray-100 overflow-hidden">
          <div class="px-5 py-3 bg-gray-50/50 border-b border-gray-100">
            <h3 class="text-sm font-semibold text-gray-700">History</h3>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-sm">
              <thead>
                <tr class="border-b border-gray-100">
                  <th class="text-left py-2.5 px-4 font-semibold text-gray-600 text-xs">Date</th>
                  <th class="text-right py-2.5 px-4 font-semibold text-gray-600 text-xs">Value</th>
                  <th class="text-left py-2.5 px-3 font-semibold text-gray-600 text-xs">Context</th>
                  <th class="text-left py-2.5 px-4 font-semibold text-gray-600 text-xs">Source</th>
                </tr>
              </thead>
              <tbody>
                @for (point of trendData(); track point.date + point.recordId) {
                  <tr class="border-b border-gray-50 hover:bg-gray-50/50">
                    <td class="py-2.5 px-4 text-gray-700">{{ formatDate(point.date) }}</td>
                    <td class="py-2.5 px-4 text-right font-mono text-gray-800 font-medium">
                      {{ point.value }}
                      @if (selectedCatalogEntry()?.unit) {
                        <span class="text-gray-400 text-xs ml-1">{{ selectedCatalogEntry()!.unit }}</span>
                      }
                    </td>
                    <td class="py-2.5 px-3">
                      @if (point.situationTag) {
                        <span
                          class="text-[10px] font-medium px-2 py-0.5 rounded-full"
                          [class]="getTagColor(point.situationTag)"
                        >
                          {{ getTagLabel(point.situationTag) }}
                          @if (point.situationDetail) { : {{ point.situationDetail }} }
                        </span>
                      } @else {
                        <span class="text-xs text-gray-300">-</span>
                      }
                    </td>
                    <td class="py-2.5 px-4 text-xs text-gray-500 truncate max-w-[140px]">
                      {{ point.recordName }}
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    </div>
  `,
})
export class TrendsComponent implements AfterViewInit, OnDestroy {
  records = input.required<MedicalRecord[]>();
  allResults = input.required<Map<string, MedicalRecordResult[]>>();
  testCatalog = input<TestCatalogEntry[]>([]);

  selectedTestName = '';
  selectedCategory = '';

  @ViewChild('chartCanvas') chartCanvas!: ElementRef<HTMLCanvasElement>;
  private chart: Chart | null = null;

  // Build test options from all results
  testOptions = computed((): TestOption[] => {
    const records = this.records();
    const allResults = this.allResults();
    const catalog = this.testCatalog();
    const catalogMap = new Map<string, TestCatalogEntry>();
    for (const entry of catalog) {
      catalogMap.set(entry.id, entry);
    }

    const testMap = new Map<string, TestOption>();

    for (const record of records) {
      if (record.processing_status !== 'completed') continue;
      const results = allResults.get(record.id!) ?? [];
      for (const result of results) {
        if (result.value == null) continue; // Only numeric values can be charted
        const name = result.test_name_standardized ?? result.test_name_original;
        const catEntry = result.test_catalog_id ? catalogMap.get(result.test_catalog_id) : null;
        const category = catEntry?.category ?? 'Other';

        if (testMap.has(name)) {
          testMap.get(name)!.count++;
        } else {
          testMap.set(name, {
            name,
            catalogId: result.test_catalog_id ?? undefined,
            category,
            count: 1,
          });
        }
      }
    }

    // Sort by category order, then name
    return [...testMap.values()].sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a.category);
      const ib = CATEGORY_ORDER.indexOf(b.category);
      const catCompare = (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
      if (catCompare !== 0) return catCompare;
      return a.name.localeCompare(b.name);
    });
  });

  filteredTestOptions = computed(() => {
    const options = this.testOptions();
    if (!this.selectedCategory) return options;
    return options.filter(o => o.category === this.selectedCategory);
  });

  availableCategories = computed(() => {
    const cats = new Set<string>();
    for (const opt of this.testOptions()) {
      cats.add(opt.category);
    }
    return [...cats].sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a);
      const ib = CATEGORY_ORDER.indexOf(b);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });
  });

  selectedCatalogEntry = computed((): TestCatalogEntry | null => {
    if (!this.selectedTestName) return null;
    const catalog = this.testCatalog();
    return catalog.find(c => c.standardized_name === this.selectedTestName) ?? null;
  });

  trendData = signal<TrendPoint[]>([]);

  constructor() {
    // Re-render chart when trendData changes
    effect(() => {
      const data = this.trendData();
      if (data.length > 0 && this.chartCanvas) {
        // Use setTimeout so canvas is available
        setTimeout(() => this.renderChart(), 0);
      }
    });
  }

  ngAfterViewInit() {
    if (this.trendData().length > 0) {
      this.renderChart();
    }
  }

  ngOnDestroy() {
    this.destroyChart();
  }

  onTestSelected() {
    this.buildTrendData();
  }

  private buildTrendData() {
    if (!this.selectedTestName) {
      this.trendData.set([]);
      return;
    }

    const records = this.records();
    const allResults = this.allResults();
    const points: TrendPoint[] = [];

    for (const record of records) {
      if (record.processing_status !== 'completed') continue;
      const results = allResults.get(record.id!) ?? [];
      for (const result of results) {
        const name = result.test_name_standardized ?? result.test_name_original;
        if (name === this.selectedTestName && result.value != null) {
          points.push({
            date: result.report_date ?? record.report_date ?? record.created_at?.substring(0, 10) ?? '',
            value: result.value,
            recordId: record.id!,
            recordName: record.original_file_name,
            situationTag: result.situation_tag,
            situationDetail: result.situation_detail,
          });
        }
      }
    }

    // Sort by date ascending
    points.sort((a, b) => a.date.localeCompare(b.date));
    this.trendData.set(points);
  }

  private renderChart() {
    this.destroyChart();

    const canvas = this.chartCanvas?.nativeElement;
    if (!canvas) return;

    const data = this.trendData();
    if (data.length === 0) return;

    const catalogEntry = this.selectedCatalogEntry();
    const refRange = catalogEntry?.reference_range;
    const refLow = refRange?.default?.low ?? refRange?.male?.low ?? null;
    const refHigh = refRange?.default?.high ?? refRange?.male?.high ?? null;

    const labels = data.map(p => this.formatDate(p.date));
    const values = data.map(p => p.value);

    // Determine colors for dots based on situation tags
    const pointColors = data.map(p => {
      if (p.situationTag) return '#f59e0b'; // amber for tagged
      // Check if out of range
      if (refLow != null && p.value < refLow) return '#ef4444';
      if (refHigh != null && p.value > refHigh) return '#ef4444';
      return '#0d6efd';
    });

    const pointBorderColors = data.map(p => {
      if (p.situationTag) return '#d97706';
      if (refLow != null && p.value < refLow) return '#dc2626';
      if (refHigh != null && p.value > refHigh) return '#dc2626';
      return '#0b5ed7';
    });

    // Calculate Y axis bounds
    const allVals = [...values];
    if (refLow != null) allVals.push(refLow);
    if (refHigh != null) allVals.push(refHigh);
    const minVal = Math.min(...allVals);
    const maxVal = Math.max(...allVals);
    const padding = (maxVal - minVal) * 0.15 || 5;

    const datasets: any[] = [
      {
        label: this.selectedTestName,
        data: values,
        borderColor: '#0d6efd',
        backgroundColor: 'rgba(13, 110, 253, 0.1)',
        fill: false,
        tension: 0.3,
        pointRadius: 6,
        pointHoverRadius: 8,
        pointBackgroundColor: pointColors,
        pointBorderColor: pointBorderColors,
        pointBorderWidth: 2,
      },
    ];

    // Add reference range as a filled band
    if (refLow != null && refHigh != null) {
      datasets.push({
        label: 'Normal Range (High)',
        data: new Array(values.length).fill(refHigh),
        borderColor: 'rgba(34, 197, 94, 0.3)',
        borderDash: [5, 5],
        fill: '+1',
        backgroundColor: 'rgba(34, 197, 94, 0.08)',
        pointRadius: 0,
        pointHoverRadius: 0,
      });
      datasets.push({
        label: 'Normal Range (Low)',
        data: new Array(values.length).fill(refLow),
        borderColor: 'rgba(34, 197, 94, 0.3)',
        borderDash: [5, 5],
        fill: false,
        pointRadius: 0,
        pointHoverRadius: 0,
      });
    }

    this.chart = new Chart(canvas, {
      type: 'line',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: {
          intersect: false,
          mode: 'index',
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items) => items[0]?.label ?? '',
              label: (ctx) => {
                if (ctx.datasetIndex === 0) {
                  const point = data[ctx.dataIndex];
                  let label = `${this.selectedTestName}: ${point.value}`;
                  if (catalogEntry?.unit) label += ` ${catalogEntry.unit}`;
                  if (point.situationTag) {
                    label += ` (${this.getTagLabel(point.situationTag)})`;
                  }
                  return label;
                }
                return '';
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { font: { size: 11 } },
          },
          y: {
            min: minVal - padding,
            max: maxVal + padding,
            grid: { color: 'rgba(0,0,0,0.04)' },
            ticks: { font: { size: 11 } },
          },
        },
      },
    });
  }

  private destroyChart() {
    if (this.chart) {
      this.chart.destroy();
      this.chart = null;
    }
  }

  getCategoryLabel(cat: string): string {
    return CATEGORY_LABELS[cat] ?? cat;
  }

  formatRefRange(ref: any): string {
    const r = ref?.default ?? ref?.male ?? ref?.female;
    if (!r) return '-';
    return `${r.low} - ${r.high}`;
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

  getTagColor(tag: string): string {
    return getSituationTagOption(tag)?.color ?? 'bg-gray-100 text-gray-600';
  }

  getTagLabel(tag: string): string {
    return getSituationTagOption(tag)?.label ?? tag;
  }
}
