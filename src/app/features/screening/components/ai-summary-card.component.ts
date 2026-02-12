import { Component, input } from '@angular/core';
import { AiTierNotes } from '../../../core/models/screening.model';

@Component({
  selector: 'app-ai-summary-card',
  standalone: true,
  template: `
    @if (loading()) {
      <div class="bg-gradient-to-r from-indigo-50 to-purple-50 rounded-xl border border-indigo-100 p-5">
        <div class="flex items-center gap-3 mb-3">
          <div class="w-8 h-8 bg-indigo-100 rounded-lg flex items-center justify-center">
            <svg class="animate-spin h-4 w-4 text-indigo-600" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
            </svg>
          </div>
          <div>
            <h3 class="text-sm font-semibold text-indigo-900">AI Health Insights</h3>
            <p class="text-xs text-indigo-500">Analyzing your profile...</p>
          </div>
        </div>
        <div class="space-y-2">
          <div class="h-3 bg-indigo-100 rounded animate-pulse w-full"></div>
          <div class="h-3 bg-indigo-100 rounded animate-pulse w-4/5"></div>
          <div class="h-3 bg-indigo-100 rounded animate-pulse w-3/5"></div>
        </div>
      </div>
    } @else if (summary()) {
      <div class="bg-gradient-to-r from-indigo-50 to-purple-50 rounded-xl border border-indigo-100 p-5">
        <div class="flex items-center gap-3 mb-3">
          <div class="w-8 h-8 bg-indigo-100 rounded-lg flex items-center justify-center">
            <svg class="w-4 h-4 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456z" />
            </svg>
          </div>
          <div>
            <h3 class="text-sm font-semibold text-indigo-900">AI Health Insights</h3>
            <p class="text-xs text-indigo-500">Powered by Claude</p>
          </div>
        </div>

        <p class="text-sm text-indigo-800 leading-relaxed mb-4">{{ summary() }}</p>

        @if (tierNotes()) {
          <div class="space-y-2">
            @if (tierNotes()!.essential) {
              <div class="flex items-start gap-2">
                <span class="shrink-0 w-2 h-2 mt-1.5 rounded-full bg-primary-500"></span>
                <p class="text-xs text-indigo-700">{{ tierNotes()!.essential }}</p>
              </div>
            }
            @if (tierNotes()!.recommended) {
              <div class="flex items-start gap-2">
                <span class="shrink-0 w-2 h-2 mt-1.5 rounded-full bg-amber-500"></span>
                <p class="text-xs text-indigo-700">{{ tierNotes()!.recommended }}</p>
              </div>
            }
            @if (tierNotes()!.optional) {
              <div class="flex items-start gap-2">
                <span class="shrink-0 w-2 h-2 mt-1.5 rounded-full bg-gray-400"></span>
                <p class="text-xs text-indigo-700">{{ tierNotes()!.optional }}</p>
              </div>
            }
          </div>
        }

        @if (observations()) {
          <div class="mt-3 pt-3 border-t border-indigo-100">
            <p class="text-xs text-indigo-600 italic">{{ observations() }}</p>
          </div>
        }
      </div>
    }
  `,
})
export class AISummaryCardComponent {
  loading = input(false);
  summary = input<string | null>(null);
  tierNotes = input<AiTierNotes | null>(null);
  observations = input<string | null>(null);
}
