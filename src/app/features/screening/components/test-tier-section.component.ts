import { Component, input, output, signal, OnInit } from '@angular/core';
import { ScreeningPlanTest } from '../../../core/models/screening.model';
import { TestCardComponent } from './test-card.component';

@Component({
  selector: 'app-test-tier-section',
  standalone: true,
  imports: [TestCardComponent],
  template: `
    <div class="rounded-xl border p-5"
      [class]="sectionClasses()"
    >
      <!-- Header -->
      <div class="flex items-center justify-between mb-1">
        <div class="flex items-center gap-2">
          <div
            class="w-2.5 h-2.5 rounded-full"
            [class]="dotClass()"
          ></div>
          <h3 class="text-sm font-bold"
            [class]="titleClass()"
          >
            {{ title() }}
          </h3>
          <span class="text-xs text-gray-400">({{ tests().length }})</span>
        </div>
        <button
          (click)="collapsed.set(!collapsed())"
          class="text-xs text-gray-500 hover:text-gray-700 transition-colors"
        >
          {{ collapsed() ? 'Show' : 'Hide' }}
        </button>
      </div>

      @if (subtitle()) {
        <p class="text-xs text-gray-500 mb-3 ml-4.5">{{ subtitle() }}</p>
      }

      <!-- AI Tier Note -->
      @if (tierNote()) {
        <div class="text-xs text-gray-600 italic bg-white/50 rounded-lg px-3 py-2 mb-3">
          {{ tierNote() }}
        </div>
      }

      <!-- Tests -->
      @if (!collapsed()) {
        <div class="space-y-2">
          @for (test of tests(); track test.id) {
            <app-test-card
              [test]="test"
              [expanded]="expandedTestId() === test.id"
              [readonly]="readonly()"
              (toggled)="testToggled.emit({ testId: test.id!, isSelected: $event })"
              (expandToggled)="toggleExpand(test.id!)"
              (statusChanged)="testStatusChanged.emit({ testId: test.id!, status: $event })"
            />
          }
        </div>
      }

      <!-- Selection count -->
      @if (!readonly() && !collapsed()) {
        <div class="mt-3 flex items-center justify-between text-xs text-gray-500">
          <span>{{ selectedCount }} of {{ tests().length }} selected</span>
          @if (tier() !== 'essential') {
            <button
              (click)="toggleAllClicked.emit()"
              class="text-primary-600 hover:text-primary-800 font-medium transition-colors"
            >
              {{ allSelected ? 'Deselect All' : 'Select All' }}
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class TestTierSectionComponent implements OnInit {
  tier = input.required<'essential' | 'recommended' | 'optional' | 'covered'>();
  title = input.required<string>();
  subtitle = input<string>('');
  tierNote = input<string>('');
  tests = input.required<ScreeningPlanTest[]>();
  readonly = input(false);
  collapsedByDefault = input(false);

  testToggled = output<{ testId: string; isSelected: boolean }>();
  testStatusChanged = output<{ testId: string; status: 'pending' | 'scheduled' | 'completed' | 'skipped' }>();
  toggleAllClicked = output<void>();

  collapsed = signal(false);
  expandedTestId = signal<string | null>(null);

  ngOnInit() {
    if (this.collapsedByDefault()) {
      this.collapsed.set(true);
    }
  }

  get selectedCount(): number {
    return this.tests().filter(t => t.is_selected).length;
  }

  get allSelected(): boolean {
    return this.tests().every(t => t.is_selected);
  }

  sectionClasses(): string {
    switch (this.tier()) {
      case 'essential':
        return 'border-primary-200 bg-primary-50/20';
      case 'recommended':
        return 'border-amber-200 bg-amber-50/20';
      case 'covered':
        return 'border-green-200 bg-green-50/20';
      case 'optional':
      default:
        return 'border-gray-200 bg-gray-50/20';
    }
  }

  dotClass(): string {
    switch (this.tier()) {
      case 'essential':
        return 'bg-primary-500';
      case 'recommended':
        return 'bg-amber-500';
      case 'covered':
        return 'bg-green-500';
      case 'optional':
      default:
        return 'bg-gray-400';
    }
  }

  titleClass(): string {
    switch (this.tier()) {
      case 'essential':
        return 'text-primary-800';
      case 'recommended':
        return 'text-amber-800';
      case 'covered':
        return 'text-green-800';
      case 'optional':
      default:
        return 'text-gray-700';
    }
  }

  toggleExpand(testId: string) {
    this.expandedTestId.set(this.expandedTestId() === testId ? null : testId);
  }
}
