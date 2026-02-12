import { Component, input, output, computed } from '@angular/core';
import { Router } from '@angular/router';
import {
  MedicalRecord,
  MedicalRecordResult,
  TestCatalogEntry,
  MatchedConditionalTarget,
} from '../../../../core/models/medical-record.model';
import { StatusEngineService } from '../../../../core/services/status-engine.service';
import { ChatNavigationService } from '../../../../core/services/chat-navigation.service';
import { FullProfile } from '../../../../core/services/profile.service';
import { PersonalizedTargetNoteComponent } from '../personalized-target-note.component';

interface AttentionItem {
  result: MedicalRecordResult;
  category: string;
  severity: number;
  percentDeviation: number;
  deviationDirection: string;
  personalizedTargets: MatchedConditionalTarget[];
  interpretationNotes: string[];
}

@Component({
  selector: 'app-needs-attention',
  standalone: true,
  imports: [PersonalizedTargetNoteComponent],
  template: `
    @if (attentionItems().length > 0) {
      <div class="bg-white rounded-xl border border-amber-200">
        <div class="px-5 py-4 border-b border-amber-100 bg-amber-50/50 rounded-t-xl">
          <h2 class="text-base font-semibold text-gray-800">Needs Attention</h2>
          <p class="text-xs text-amber-600 mt-0.5">
            {{ attentionItems().length }} value{{ attentionItems().length !== 1 ? 's' : '' }}
            outside normal range from your latest report
          </p>
        </div>

        <div class="divide-y divide-gray-100">
          @for (item of attentionItems(); track item.result.id) {
            <div class="px-5 py-4">
              <div class="flex items-start justify-between gap-4">
                <div class="flex-1 min-w-0">
                  <!-- Test name + category -->
                  <div class="flex items-center gap-2">
                    <span class="font-medium text-gray-800">
                      {{ item.result.test_name_standardized ?? item.result.test_name_original }}
                    </span>
                    <span class="text-[10px] text-gray-400">({{ item.category }})</span>
                  </div>

                  <!-- Value vs range -->
                  <div class="flex items-center gap-2 mt-1">
                    <span class="text-sm font-mono font-semibold" [class]="getValueColor(item.result.status_flag)">
                      {{ item.result.value ?? item.result.value_text ?? '-' }}
                      <span class="text-gray-400 font-normal text-xs">{{ item.result.unit ?? '' }}</span>
                    </span>
                    @if (item.result.reference_range_text) {
                      <span class="text-xs text-gray-400">vs normal: {{ item.result.reference_range_text }}</span>
                    }
                    @if (item.percentDeviation > 0) {
                      <span
                        class="text-[10px] font-medium px-1.5 py-0.5 rounded-full"
                        [class]="statusEngine.getStatusBadgeClasses(item.result.status_flag)"
                      >
                        {{ item.percentDeviation }}% {{ item.deviationDirection }}
                      </span>
                    }
                  </div>

                  <!-- Interpretation notes -->
                  @if (item.interpretationNotes.length > 0) {
                    <p class="text-xs text-gray-500 mt-1.5">
                      Common causes: {{ item.interpretationNotes.slice(0, 3).join(', ') }}
                    </p>
                  }

                  <!-- Personalized targets -->
                  @if (item.personalizedTargets.length > 0) {
                    <app-personalized-target-note [targets]="item.personalizedTargets" />
                  }
                </div>

                <!-- Discuss button -->
                <button
                  (click)="discussWithDoctor(item)"
                  class="shrink-0 flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-primary-700 bg-primary-50 hover:bg-primary-100 rounded-lg transition-colors"
                >
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                  </svg>
                  Discuss
                </button>
              </div>
            </div>
          }
        </div>
      </div>
    }
  `,
})
export class NeedsAttentionComponent {
  records = input.required<MedicalRecord[]>();
  allResults = input.required<Map<string, MedicalRecordResult[]>>();
  testCatalog = input<TestCatalogEntry[]>([]);
  profile = input<FullProfile | null>(null);

  constructor(
    public statusEngine: StatusEngineService,
    private chatNavigation: ChatNavigationService,
    private router: Router,
  ) {}

  attentionItems = computed((): AttentionItem[] => {
    const records = this.records();
    const allResults = this.allResults();
    const catalog = this.testCatalog();
    const userProfile = this.profile();

    // Get the most recent completed report
    const completedRecords = records.filter(r => r.processing_status === 'completed');
    if (completedRecords.length === 0) return [];

    const mostRecent = completedRecords[0];
    const results = allResults.get(mostRecent.id!) ?? [];

    // Build catalog map
    const catalogMap = new Map<string, TestCatalogEntry>();
    for (const entry of catalog) {
      catalogMap.set(entry.id, entry);
    }

    const items: AttentionItem[] = [];

    for (const result of results) {
      if (!this.statusEngine.isAbnormal(result.status_flag)) continue;

      const catEntry = result.test_catalog_id ? catalogMap.get(result.test_catalog_id) : null;
      const category = catEntry?.category ?? 'Other';
      const severity = this.statusEngine.getStatusSeverity(result.status_flag);

      // Calculate deviation
      let percentDeviation = 0;
      let deviationDirection = '';
      if (result.value != null && result.reference_range_low != null && result.reference_range_high != null) {
        const dev = this.statusEngine.computePercentDeviation(
          result.value, result.reference_range_low, result.reference_range_high,
        );
        percentDeviation = dev.percent;
        deviationDirection = dev.direction;
      }

      // Get interpretation notes
      const interpretationNotes: string[] = [];
      if (catEntry?.interpretation_context) {
        if ((result.status_flag === 'high' || result.status_flag === 'critical_high' || result.status_flag === 'borderline_high')
            && catEntry.interpretation_context.high) {
          interpretationNotes.push(...catEntry.interpretation_context.high);
        }
        if ((result.status_flag === 'low' || result.status_flag === 'critical_low' || result.status_flag === 'borderline_low')
            && catEntry.interpretation_context.low) {
          interpretationNotes.push(...catEntry.interpretation_context.low);
        }
      }

      // Get personalized targets
      const personalizedTargets = this.statusEngine.getPersonalizedTargets(catEntry ?? null, userProfile);

      items.push({
        result,
        category,
        severity,
        percentDeviation,
        deviationDirection,
        personalizedTargets,
        interpretationNotes,
      });
    }

    // Sort by severity descending
    items.sort((a, b) => b.severity - a.severity);

    return items;
  });

  getValueColor(status: string | null | undefined): string {
    switch (status) {
      case 'critical_high':
      case 'high': return 'text-red-600';
      case 'critical_low':
      case 'low': return 'text-blue-600';
      case 'borderline_high':
      case 'borderline_low': return 'text-yellow-600';
      default: return 'text-gray-800';
    }
  }

  discussWithDoctor(item: AttentionItem): void {
    const testName = item.result.test_name_standardized ?? item.result.test_name_original;
    const value = item.result.value ?? item.result.value_text ?? '';
    const unit = item.result.unit ?? '';
    const status = this.statusEngine.formatStatus(item.result.status_flag);

    let message = `My ${testName} is ${value} ${unit} (${status}).`;
    if (item.result.reference_range_text) {
      message += ` Normal range is ${item.result.reference_range_text}.`;
    }
    message += ` Can you explain what this means and what I should do?`;

    this.chatNavigation.setPendingContext({
      prefilledMessage: message,
      testName,
      testValue: item.result.value,
      testUnit: item.result.unit,
      reportDate: item.result.report_date,
      category: item.category,
    });

    this.router.navigate(['/chat']);
  }
}
