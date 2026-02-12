import { Component, input, computed } from '@angular/core';
import {
  MedicalRecord,
  MedicalRecordResult,
  TestCatalogEntry,
  CATEGORY_LABELS,
} from '../../../../core/models/medical-record.model';

interface TrendItem {
  testName: string;
  category: string;
  previousValue: number;
  currentValue: number;
  unit: string;
  changePercent: number;
  direction: 'improving' | 'declining';
  previousDate: string;
  currentDate: string;
}

@Component({
  selector: 'app-improving-declining',
  standalone: true,
  template: `
    @if (hasMultipleReports() && (improvingItems().length > 0 || decliningItems().length > 0)) {
      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
        <!-- Improving -->
        @if (improvingItems().length > 0) {
          <div class="bg-white rounded-xl border border-green-200">
            <div class="px-5 py-3 border-b border-green-100 bg-green-50/50 rounded-t-xl">
              <h3 class="text-sm font-semibold text-green-700 flex items-center gap-2">
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6" />
                </svg>
                Getting Better
              </h3>
              <p class="text-[10px] text-green-600 mt-0.5">Tests moving toward normal range</p>
            </div>
            <div class="divide-y divide-gray-50">
              @for (item of improvingItems(); track item.testName) {
                <div class="px-5 py-3">
                  <div class="flex items-center justify-between">
                    <div>
                      <span class="text-sm font-medium text-gray-800">{{ item.testName }}</span>
                      <span class="text-[10px] text-gray-400 ml-1">({{ getCategoryLabel(item.category) }})</span>
                    </div>
                    <div class="flex items-center gap-1.5">
                      <span class="text-xs text-gray-400 line-through">{{ item.previousValue }}</span>
                      <svg class="w-3 h-3 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                      </svg>
                      <span class="text-sm font-semibold text-green-600">{{ item.currentValue }}</span>
                      <span class="text-[10px] text-gray-400">{{ item.unit }}</span>
                    </div>
                  </div>
                </div>
              }
            </div>
          </div>
        }

        <!-- Declining -->
        @if (decliningItems().length > 0) {
          <div class="bg-white rounded-xl border border-amber-200">
            <div class="px-5 py-3 border-b border-amber-100 bg-amber-50/50 rounded-t-xl">
              <h3 class="text-sm font-semibold text-amber-700 flex items-center gap-2">
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6" />
                </svg>
                Watch These
              </h3>
              <p class="text-[10px] text-amber-600 mt-0.5">Tests trending away from normal</p>
            </div>
            <div class="divide-y divide-gray-50">
              @for (item of decliningItems(); track item.testName) {
                <div class="px-5 py-3">
                  <div class="flex items-center justify-between">
                    <div>
                      <span class="text-sm font-medium text-gray-800">{{ item.testName }}</span>
                      <span class="text-[10px] text-gray-400 ml-1">({{ getCategoryLabel(item.category) }})</span>
                    </div>
                    <div class="flex items-center gap-1.5">
                      <span class="text-xs text-gray-400 line-through">{{ item.previousValue }}</span>
                      <svg class="w-3 h-3 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6" />
                      </svg>
                      <span class="text-sm font-semibold text-amber-600">{{ item.currentValue }}</span>
                      <span class="text-[10px] text-gray-400">{{ item.unit }}</span>
                    </div>
                  </div>
                </div>
              }
            </div>
          </div>
        }
      </div>
    }
  `,
})
export class ImprovingDecliningComponent {
  records = input.required<MedicalRecord[]>();
  allResults = input.required<Map<string, MedicalRecordResult[]>>();
  testCatalog = input<TestCatalogEntry[]>([]);

  hasMultipleReports = computed(() => {
    return this.records().filter(r => r.processing_status === 'completed').length >= 2;
  });

  private trendItems = computed((): TrendItem[] => {
    const records = this.records();
    const allResults = this.allResults();
    const catalog = this.testCatalog();

    const completedRecords = records.filter(r => r.processing_status === 'completed');
    if (completedRecords.length < 2) return [];

    // Build catalog map
    const catalogMap = new Map<string, TestCatalogEntry>();
    for (const entry of catalog) {
      catalogMap.set(entry.id, entry);
    }

    // Get two most recent reports
    const currentRecord = completedRecords[0];
    const previousRecord = completedRecords[1];

    const currentResults = allResults.get(currentRecord.id!) ?? [];
    const previousResults = allResults.get(previousRecord.id!) ?? [];

    // Map previous results by standardized name
    const prevMap = new Map<string, MedicalRecordResult>();
    for (const r of previousResults) {
      if (r.value == null) continue;
      const name = r.test_name_standardized ?? r.test_name_original;
      prevMap.set(name, r);
    }

    const items: TrendItem[] = [];

    for (const curr of currentResults) {
      if (curr.value == null) continue;
      const name = curr.test_name_standardized ?? curr.test_name_original;
      const prev = prevMap.get(name);
      if (!prev || prev.value == null) continue;

      const catEntry = curr.test_catalog_id ? catalogMap.get(curr.test_catalog_id) : null;
      const category = catEntry?.category ?? 'Other';

      // Get reference range midpoint
      const ref = catEntry?.reference_range;
      const range = ref?.default ?? ref?.male ?? ref?.female;
      if (!range) continue;

      const rangeMid = (range.low + range.high) / 2;
      const rangeWidth = range.high - range.low;
      if (rangeWidth <= 0) continue;

      // Measure distance from midpoint
      const prevDist = Math.abs(prev.value - rangeMid);
      const currDist = Math.abs(curr.value - rangeMid);
      const changeRatio = (prevDist - currDist) / rangeWidth;

      // Only include meaningful changes (>5% of range width)
      if (Math.abs(changeRatio) < 0.05) continue;

      items.push({
        testName: name,
        category,
        previousValue: prev.value,
        currentValue: curr.value,
        unit: curr.unit ?? '',
        changePercent: Math.round(Math.abs(changeRatio) * 100),
        direction: changeRatio > 0 ? 'improving' : 'declining',
        previousDate: prev.report_date ?? '',
        currentDate: curr.report_date ?? '',
      });
    }

    // Sort by absolute change descending
    items.sort((a, b) => b.changePercent - a.changePercent);

    return items;
  });

  improvingItems = computed(() =>
    this.trendItems().filter(i => i.direction === 'improving').slice(0, 8),
  );

  decliningItems = computed(() =>
    this.trendItems().filter(i => i.direction === 'declining').slice(0, 8),
  );

  getCategoryLabel(cat: string): string {
    return CATEGORY_LABELS[cat] ?? cat;
  }
}
