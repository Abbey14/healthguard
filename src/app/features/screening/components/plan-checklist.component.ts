import { Component, input, output, computed } from '@angular/core';
import { ScreeningPlanTest } from '../../../core/models/screening.model';
import { TestCardComponent } from './test-card.component';

@Component({
  selector: 'app-plan-checklist',
  standalone: true,
  imports: [TestCardComponent],
  template: `
    <div>
      <!-- Progress Bar -->
      <div class="bg-white rounded-xl border border-gray-200 p-5 mb-4">
        <div class="flex items-center justify-between mb-2">
          <h3 class="text-sm font-semibold text-gray-800">Your Screening Checklist</h3>
          <span class="text-xs font-medium"
            [class]="completionPercent() === 100 ? 'text-accent-600' : 'text-gray-500'"
          >
            {{ completedCount() }}/{{ selectedTests().length }} completed
          </span>
        </div>
        <div class="w-full bg-gray-200 rounded-full h-2">
          <div
            class="h-2 rounded-full transition-all duration-500"
            [class]="completionPercent() === 100 ? 'bg-accent-500' : 'bg-primary-600'"
            [style.width.%]="completionPercent()"
          ></div>
        </div>
        @if (completionPercent() === 100) {
          <p class="text-xs text-accent-600 font-medium mt-2">
            All selected tests are complete! Great job staying on top of your health.
          </p>
        }
      </div>

      <!-- Tests grouped by category -->
      @for (group of groupedTests(); track group.category) {
        <div class="mb-4">
          <h4 class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 px-1">
            {{ group.label }}
          </h4>
          <div class="space-y-2">
            @for (test of group.tests; track test.id) {
              <app-test-card
                [test]="test"
                [expanded]="expandedTestId === test.id"
                [readonly]="true"
                (expandToggled)="toggleExpand(test.id!)"
                (statusChanged)="statusChanged.emit({ testId: test.id!, status: $event })"
              />
            }
          </div>
        </div>
      }

      <!-- Actions -->
      <div class="flex items-center justify-between mt-6 pt-4 border-t border-gray-200">
        <button
          (click)="regenerate.emit()"
          class="text-sm text-gray-500 hover:text-gray-700 font-medium transition-colors"
        >
          Regenerate Plan
        </button>
      </div>
    </div>
  `,
})
export class PlanChecklistComponent {
  tests = input.required<ScreeningPlanTest[]>();

  statusChanged = output<{ testId: string; status: 'pending' | 'scheduled' | 'completed' | 'skipped' }>();
  regenerate = output<void>();

  expandedTestId: string | null = null;

  selectedTests = computed(() => this.tests().filter(t => t.is_selected));

  completedCount = computed(() =>
    this.selectedTests().filter(t => t.completion_status === 'completed').length,
  );

  completionPercent = computed(() => {
    const total = this.selectedTests().length;
    if (total === 0) return 0;
    return Math.round((this.completedCount() / total) * 100);
  });

  groupedTests = computed(() => {
    const selected = this.selectedTests();
    const categories: { category: string; label: string; tests: ScreeningPlanTest[] }[] = [];

    const catMap = new Map<string, ScreeningPlanTest[]>();
    for (const test of selected) {
      const cat = test.test_category;
      if (!catMap.has(cat)) catMap.set(cat, []);
      catMap.get(cat)!.push(test);
    }

    const labelMap: Record<string, string> = {
      blood_test: 'Blood Tests',
      urine_test: 'Urine Tests',
      imaging: 'Imaging',
      other: 'Other',
    };

    for (const [cat, tests] of catMap) {
      categories.push({ category: cat, label: labelMap[cat] ?? cat, tests });
    }

    return categories;
  });

  toggleExpand(testId: string) {
    this.expandedTestId = this.expandedTestId === testId ? null : testId;
  }
}
