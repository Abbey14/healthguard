import { Component, input, computed, signal } from '@angular/core';
import {
  MedicalRecord,
  MedicalRecordResult,
  TestCatalogEntry,
  CATEGORY_ORDER,
  CATEGORY_LABELS,
} from '../../../../core/models/medical-record.model';

interface HealthCard {
  category: string;
  label: string;
  emoji: string;
  totalTests: number;
  normalTests: number;
  abnormalTests: number;
  excellentCount: number;
  goodCount: number;
  status: 'good' | 'attention' | 'concerning';
  results: MedicalRecordResult[];
}

@Component({
  selector: 'app-health-overview',
  standalone: true,
  template: `
    <div class="bg-white rounded-xl border border-gray-100">
      <div class="px-5 py-4 border-b border-gray-100">
        <h2 class="text-base font-semibold text-gray-800">Health Overview</h2>
        <p class="text-xs text-gray-400 mt-0.5">Based on your most recent report</p>
      </div>

      @if (healthCards().length === 0) {
        <div class="p-8 text-center text-sm text-gray-400">
          No completed reports to analyze
        </div>
      } @else {
        <div class="p-4 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
          @for (card of healthCards(); track card.category) {
            <button
              (click)="toggleExpanded(card.category)"
              class="text-left p-3 rounded-xl border transition-all hover:shadow-sm"
              [class]="getCardClasses(card)"
            >
              <div class="flex items-center gap-2 mb-2">
                <span class="text-lg">{{ card.emoji }}</span>
                <span class="text-xs font-semibold text-gray-700 truncate">{{ card.label }}</span>
              </div>
              <div class="flex items-center gap-1.5">
                <span
                  class="text-[10px] font-medium px-1.5 py-0.5 rounded-full"
                  [class]="getStatusBadge(card.status)"
                >
                  {{ getStatusLabel(card.status) }}
                </span>
              </div>
              <p class="text-[10px] text-gray-400 mt-1">
                @if (card.excellentCount > 0) {
                  <span class="text-emerald-600">{{ card.excellentCount }} excellent</span>{{ card.goodCount > 0 || (card.normalTests - card.excellentCount - card.goodCount) > 0 ? ', ' : '' }}
                }
                @if (card.goodCount > 0) {
                  <span class="text-green-600">{{ card.goodCount }} good</span>{{ (card.normalTests - card.excellentCount - card.goodCount) > 0 ? ', ' : '' }}
                }
                @if (card.normalTests - card.excellentCount - card.goodCount > 0) {
                  {{ card.normalTests - card.excellentCount - card.goodCount }} normal
                }
                @if (card.abnormalTests > 0) {
                  , <span class="text-amber-600">{{ card.abnormalTests }} flagged</span>
                }
              </p>
            </button>
          }
        </div>

        <!-- Expanded category details -->
        @if (expandedCategory()) {
          <div class="px-5 py-4 border-t border-gray-100">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold text-gray-700">
                {{ getExpandedCard()?.label }} — Details
              </h3>
              <button
                (click)="toggleExpanded('')"
                class="text-xs text-gray-400 hover:text-gray-600"
              >
                Close
              </button>
            </div>
            <div class="space-y-1">
              @for (result of getExpandedCard()?.results ?? []; track result.id) {
                <div class="flex items-center justify-between py-1.5 px-2 rounded hover:bg-gray-50 text-sm">
                  <span class="text-gray-700">{{ result.test_name_standardized ?? result.test_name_original }}</span>
                  <div class="flex items-center gap-2">
                    <span class="font-mono text-gray-800">
                      {{ result.value ?? result.value_text ?? '-' }}
                      <span class="text-gray-400 text-xs">{{ result.unit ?? '' }}</span>
                    </span>
                    @if (result.status_flag) {
                      <span
                        class="text-[10px] font-semibold px-1.5 py-0.5 rounded-full"
                        [class]="getStatusClasses(result.status_flag)"
                      >
                        {{ formatStatus(result.status_flag) }}
                      </span>
                    }
                  </div>
                </div>
              }
            </div>
          </div>
        }
      }
    </div>
  `,
})
export class HealthOverviewComponent {
  records = input.required<MedicalRecord[]>();
  allResults = input.required<Map<string, MedicalRecordResult[]>>();
  testCatalog = input<TestCatalogEntry[]>([]);

  expandedCategory = signal<string>('');

  private readonly categoryEmojis: Record<string, string> = {
    'Complete Blood Count': '🩸',
    'Liver Function': '🫘',
    'Kidney Function': '🫧',
    'Lipid Profile': '💛',
    'Blood Sugar': '🍬',
    'Thyroid': '🦋',
    'Vitamins': '💊',
    'Cardiac Markers': '❤️',
    'Hormones': '⚡',
    'Inflammatory Markers': '🔥',
    'Infectious Disease': '🦠',
    'Urine Analysis': '🧪',
    'Other': '📋',
  };

  healthCards = computed((): HealthCard[] => {
    const records = this.records();
    const allResults = this.allResults();
    const catalog = this.testCatalog();

    // Get the most recent completed report
    const completedRecords = records.filter(r => r.processing_status === 'completed');
    if (completedRecords.length === 0) return [];

    const mostRecent = completedRecords[0]; // Already sorted desc
    const results = allResults.get(mostRecent.id!) ?? [];

    // Build catalog map
    const catalogMap = new Map<string, TestCatalogEntry>();
    for (const entry of catalog) {
      catalogMap.set(entry.id, entry);
    }

    // Group by category
    const groups = new Map<string, MedicalRecordResult[]>();
    for (const result of results) {
      const catEntry = result.test_catalog_id ? catalogMap.get(result.test_catalog_id) : null;
      const category = catEntry?.category ?? 'Other';
      if (!groups.has(category)) groups.set(category, []);
      groups.get(category)!.push(result);
    }

    // Build cards
    const cards: HealthCard[] = [];
    for (const [category, categoryResults] of groups.entries()) {
      const excellentCount = categoryResults.filter(r => r.status_flag === 'excellent').length;
      const goodCount = categoryResults.filter(r => r.status_flag === 'good').length;
      const normalTests = categoryResults.filter(
        r => r.status_flag === 'normal' || r.status_flag === 'good' || r.status_flag === 'excellent'
             || r.status_flag === 'borderline_low' || r.status_flag === 'borderline_high',
      ).length;
      const abnormalTests = categoryResults.filter(
        r => r.status_flag && r.status_flag !== 'normal' && r.status_flag !== 'unknown'
             && r.status_flag !== 'good' && r.status_flag !== 'excellent'
             && r.status_flag !== 'borderline_low' && r.status_flag !== 'borderline_high',
      ).length;
      const criticalTests = categoryResults.filter(
        r => r.status_flag === 'critical_low' || r.status_flag === 'critical_high',
      ).length;

      let status: HealthCard['status'] = 'good';
      if (criticalTests > 0) status = 'concerning';
      else if (abnormalTests > 0) status = 'attention';

      cards.push({
        category,
        label: CATEGORY_LABELS[category] ?? category,
        emoji: this.categoryEmojis[category] ?? '📋',
        totalTests: categoryResults.length,
        normalTests,
        abnormalTests,
        excellentCount,
        goodCount,
        status,
        results: categoryResults,
      });
    }

    // Sort by CATEGORY_ORDER
    cards.sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a.category);
      const ib = CATEGORY_ORDER.indexOf(b.category);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });

    return cards;
  });

  toggleExpanded(category: string): void {
    this.expandedCategory.set(
      this.expandedCategory() === category ? '' : category,
    );
  }

  getExpandedCard(): HealthCard | undefined {
    return this.healthCards().find(c => c.category === this.expandedCategory());
  }

  getCardClasses(card: HealthCard): string {
    const isExpanded = this.expandedCategory() === card.category;
    const base = isExpanded ? 'ring-2 ring-primary-300 ' : '';
    switch (card.status) {
      case 'good': return base + 'border-green-200 bg-green-50/30';
      case 'attention': return base + 'border-amber-200 bg-amber-50/30';
      case 'concerning': return base + 'border-red-200 bg-red-50/30';
    }
  }

  getStatusBadge(status: string): string {
    switch (status) {
      case 'good': return 'bg-green-100 text-green-700';
      case 'attention': return 'bg-amber-100 text-amber-700';
      case 'concerning': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-600';
    }
  }

  getStatusLabel(status: string): string {
    switch (status) {
      case 'good': return 'All Normal';
      case 'attention': return 'Needs Attention';
      case 'concerning': return 'Concerning';
      default: return status;
    }
  }

  getStatusClasses(status: string): string {
    switch (status) {
      case 'excellent': return 'bg-emerald-100 text-emerald-800';
      case 'good': return 'bg-green-50 text-green-700';
      case 'normal': return 'bg-gray-100 text-gray-600';
      case 'low': return 'bg-blue-50 text-blue-700';
      case 'high': return 'bg-red-50 text-red-700';
      case 'critical_low': return 'bg-blue-100 text-blue-800';
      case 'critical_high': return 'bg-red-100 text-red-800';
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
}
