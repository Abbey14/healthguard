import { Component, input, output } from '@angular/core';
import { ScreeningPlanTest } from '../../../core/models/screening.model';

@Component({
  selector: 'app-test-card',
  standalone: true,
  template: `
    <div
      class="border rounded-lg p-4 transition-all"
      [class]="cardClasses()"
    >
      <div class="flex items-start gap-3">
        <!-- Selection Toggle -->
        @if (!readonly()) {
          <button
            (click)="toggled.emit(!test().is_selected)"
            class="shrink-0 mt-0.5"
          >
            @if (test().is_selected) {
              <div class="w-5 h-5 rounded bg-primary-600 flex items-center justify-center">
                <svg class="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
            } @else {
              <div class="w-5 h-5 rounded border-2 border-gray-300 hover:border-primary-400 transition-colors"></div>
            }
          </button>
        }

        <!-- Status Icon (checklist mode) -->
        @if (readonly() && test().tier !== 'covered') {
          <div class="shrink-0 mt-0.5">
            @if (test().completion_status === 'completed') {
              <div class="w-5 h-5 rounded-full bg-accent-500 flex items-center justify-center">
                <svg class="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
            } @else if (test().completion_status === 'scheduled') {
              <div class="w-5 h-5 rounded-full bg-blue-500 flex items-center justify-center">
                <svg class="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6l4 2" />
                </svg>
              </div>
            } @else if (test().completion_status === 'skipped') {
              <div class="w-5 h-5 rounded-full bg-gray-300 flex items-center justify-center">
                <svg class="w-3 h-3 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M20 12H4" />
                </svg>
              </div>
            } @else {
              <div class="w-5 h-5 rounded-full border-2 border-gray-300"></div>
            }
          </div>
        }

        <!-- Covered checkmark icon -->
        @if (test().tier === 'covered') {
          <div class="shrink-0 mt-0.5">
            <div class="w-5 h-5 rounded-full bg-green-500 flex items-center justify-center">
              <svg class="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
          </div>
        }

        <!-- Content -->
        <div class="flex-1 min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <h4 class="text-sm font-semibold text-gray-800">{{ test().test_name }}</h4>

            <!-- Category Badge -->
            <span
              class="text-[10px] font-medium px-1.5 py-0.5 rounded"
              [class]="categoryBadgeClass()"
            >
              {{ formatCategory(test().test_category) }}
            </span>

            <!-- Urgency Badge -->
            @if (test().urgency === 'high') {
              <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-red-100 text-red-700 uppercase tracking-wide">
                Urgent
              </span>
            } @else if (test().urgency === 'medium' || test().is_overdue) {
              <span class="text-[10px] font-bold px-1.5 py-0.5 rounded bg-amber-100 text-amber-700 uppercase tracking-wide">
                Overdue
              </span>
            }
          </div>

          <!-- Last Tested Info -->
          @if (test().last_tested_date) {
            <div class="flex items-center gap-2 mt-1.5">
              <span class="text-[10px] text-gray-400">Last tested:</span>
              <span class="text-[10px] font-medium text-gray-600">{{ formatDate(test().last_tested_date!) }}</span>
              @if (test().last_tested_value) {
                <span class="text-[10px] px-1.5 py-0.5 rounded"
                  [class]="lastTestedStatusClass()"
                >
                  {{ test().last_tested_value }}
                  @if (test().last_tested_status && test().last_tested_status !== 'normal') {
                    · {{ test().last_tested_status }}
                  }
                </span>
              }
            </div>
          }

          @if (expanded()) {
            <p class="text-xs text-gray-500 mt-1.5 leading-relaxed">{{ test().description }}</p>
          }

          <!-- Trigger reasons -->
          @if (test().trigger_reasons && test().trigger_reasons!.length > 0) {
            <div class="mt-2 flex flex-wrap gap-1">
              @for (reason of test().trigger_reasons; track reason) {
                <span class="text-[10px] px-2 py-0.5 rounded-full"
                  [class]="reasonBadgeClass(reason)"
                >
                  {{ reason }}
                </span>
              }
            </div>
          }

          <!-- Frequency -->
          @if (expanded() && test().frequency_suggestion) {
            <p class="text-xs text-gray-400 mt-1.5">
              <span class="font-medium">Frequency:</span> {{ test().frequency_suggestion }}
            </p>
          }

          <!-- Status actions (checklist mode) -->
          @if (readonly() && test().is_selected && test().tier !== 'covered') {
            <div class="flex items-center gap-2 mt-2">
              @for (s of statusOptions; track s.value) {
                <button
                  (click)="statusChanged.emit(s.value)"
                  class="text-[10px] font-medium px-2 py-1 rounded-full transition-colors"
                  [class]="test().completion_status === s.value
                    ? s.activeClass
                    : 'bg-gray-100 text-gray-500 hover:bg-gray-200'"
                >
                  {{ s.label }}
                </button>
              }
            </div>
          }
        </div>

        <!-- Expand toggle -->
        <button
          (click)="expandToggled.emit()"
          class="shrink-0 text-gray-400 hover:text-gray-600 transition-colors"
        >
          <svg
            class="w-4 h-4 transition-transform"
            [class.rotate-180]="expanded()"
            fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"
          >
            <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7" />
          </svg>
        </button>
      </div>
    </div>
  `,
})
export class TestCardComponent {
  test = input.required<ScreeningPlanTest>();
  expanded = input(false);
  readonly = input(false);

  toggled = output<boolean>();
  expandToggled = output<void>();
  statusChanged = output<'pending' | 'scheduled' | 'completed' | 'skipped'>();

  statusOptions = [
    { value: 'pending' as const, label: 'Pending', activeClass: 'bg-gray-200 text-gray-700' },
    { value: 'scheduled' as const, label: 'Scheduled', activeClass: 'bg-blue-100 text-blue-700' },
    { value: 'completed' as const, label: 'Done', activeClass: 'bg-accent-100 text-accent-700' },
    { value: 'skipped' as const, label: 'Skip', activeClass: 'bg-gray-200 text-gray-600' },
  ];

  cardClasses(): string {
    const t = this.test();
    if (t.tier === 'covered') {
      return 'border-green-200 bg-green-50/30';
    }
    return t.is_selected
      ? 'border-primary-200 bg-primary-50/30'
      : 'border-gray-200 bg-white opacity-60';
  }

  categoryBadgeClass(): string {
    switch (this.test().test_category) {
      case 'blood_test':
        return 'bg-red-50 text-red-600';
      case 'urine_test':
        return 'bg-yellow-50 text-yellow-600';
      case 'imaging':
        return 'bg-blue-50 text-blue-600';
      case 'procedure':
        return 'bg-purple-50 text-purple-600';
      default:
        return 'bg-gray-50 text-gray-600';
    }
  }

  lastTestedStatusClass(): string {
    const status = this.test().last_tested_status;
    switch (status) {
      case 'normal':
      case 'good':
      case 'excellent':
        return 'bg-green-50 text-green-700';
      case 'borderline_low':
      case 'borderline_high':
        return 'bg-amber-50 text-amber-700';
      case 'high':
      case 'low':
        return 'bg-orange-50 text-orange-700';
      case 'critical_high':
      case 'critical_low':
        return 'bg-red-50 text-red-700';
      default:
        return 'bg-gray-50 text-gray-600';
    }
  }

  formatCategory(cat: string): string {
    return cat.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
  }

  formatDate(dateStr: string): string {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }

  reasonBadgeClass(reason: string): string {
    const r = reason.toLowerCase();

    // 🔴 Red — abnormal / critical / retest recommended
    if (r.includes('urgent retest') || r.includes('retest recommended') || r.includes('(critical')) {
      return 'bg-red-50 text-red-700';
    }
    // 🟡 Amber — overdue or borderline
    if (r.includes('overdue') || r.includes('borderline')) {
      return 'bg-amber-50 text-amber-700';
    }
    // 🟢 Green — covered / normal / good / excellent
    if (r.includes('next check') || r.includes('one-time test completed') || r.includes('normal for') || r.includes('(good)') || r.includes('(excellent)') || r.includes('(normal)')) {
      return 'bg-green-50 text-green-700';
    }
    // 🟣 Purple — family history
    if (r.includes('family history')) {
      return 'bg-purple-50 text-purple-700';
    }
    // 🟠 Orange — medication monitoring
    if (r.startsWith('on ') || r.includes('monitoring')) {
      return 'bg-orange-50 text-orange-700';
    }
    // 🩷 Pink — treatment target
    if (r.includes('treatment target')) {
      return 'bg-pink-50 text-pink-700';
    }
    // 🟡 Yellow — health score
    if (r.includes('health score')) {
      return 'bg-yellow-50 text-yellow-700';
    }
    // 🔵 Blue — informational (annual screening, personal history, lifestyle)
    if (r.includes('annual screening') || r.includes('personal history') || r.includes('bmi') || r.includes('smoker') || r.includes('age over') || r.includes('vegetarian') || r.includes('vegan') || r.includes('alcohol') || r.includes('stress') || r.includes('sleep')) {
      return 'bg-blue-50 text-blue-700';
    }
    // Default — neutral amber
    return 'bg-amber-50 text-amber-700';
  }
}
