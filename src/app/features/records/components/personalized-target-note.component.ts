import { Component, input, signal } from '@angular/core';
import { MatchedConditionalTarget } from '../../../core/models/medical-record.model';

@Component({
  selector: 'app-personalized-target-note',
  standalone: true,
  template: `
    @for (match of targets(); track match.target.condition_trigger) {
      <div
        class="mt-2 rounded-lg border p-3 text-xs"
        [class]="getSeverityClasses(match.target.severity)"
      >
        <div class="flex items-start gap-2">
          <!-- Icon -->
          <svg class="w-4 h-4 shrink-0 mt-0.5" [class]="getIconColor(match.target.severity)" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            @if (match.target.severity === 'critical') {
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z" />
            } @else {
              <path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
            }
          </svg>

          <div class="flex-1 min-w-0">
            <!-- Main message -->
            <p class="font-medium">
              Based on {{ match.matchedFrom.toLowerCase() }}, your optimal target is
              <span class="font-semibold">
                {{ formatTargetRange(match.target.target_low, match.target.target_high) }}
              </span>
            </p>

            <!-- Matched from source -->
            <p class="text-[10px] opacity-70 mt-0.5">{{ match.matchedFrom }}</p>

            <!-- Expandable reasoning -->
            @if (!expandedMap()[match.target.condition_trigger]) {
              <button
                (click)="toggleExpanded(match.target.condition_trigger)"
                class="mt-1 text-[10px] font-medium underline underline-offset-2 opacity-70 hover:opacity-100 transition-opacity"
              >
                Why this target?
              </button>
            } @else {
              <div class="mt-2 space-y-1.5 text-[11px] opacity-80">
                <p>{{ match.target.reasoning }}</p>
                @if (match.target.evidence_summary) {
                  <p class="italic">{{ match.target.evidence_summary }}</p>
                }
                <button
                  (click)="toggleExpanded(match.target.condition_trigger)"
                  class="text-[10px] font-medium underline underline-offset-2 opacity-70 hover:opacity-100"
                >
                  Hide details
                </button>
              </div>
            }
          </div>
        </div>
      </div>
    }
  `,
})
export class PersonalizedTargetNoteComponent {
  targets = input.required<MatchedConditionalTarget[]>();

  expandedMap = signal<Record<string, boolean>>({});

  toggleExpanded(key: string): void {
    const current = this.expandedMap();
    this.expandedMap.set({ ...current, [key]: !current[key] });
  }

  getSeverityClasses(severity: string): string {
    switch (severity) {
      case 'critical': return 'bg-red-50 border-red-200 text-red-800';
      case 'important': return 'bg-amber-50 border-amber-200 text-amber-800';
      case 'info':
      default: return 'bg-blue-50 border-blue-200 text-blue-800';
    }
  }

  getIconColor(severity: string): string {
    switch (severity) {
      case 'critical': return 'text-red-500';
      case 'important': return 'text-amber-500';
      case 'info':
      default: return 'text-blue-500';
    }
  }

  formatTargetRange(low: number, high: number): string {
    if (low === 0) return `< ${high}`;
    return `${low} - ${high}`;
  }
}
