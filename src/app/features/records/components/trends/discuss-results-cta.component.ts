import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { ChatNavigationService } from '../../../../core/services/chat-navigation.service';

@Component({
  selector: 'app-discuss-results-cta',
  standalone: true,
  template: `
    <div class="bg-gradient-to-r from-primary-50 to-blue-50 rounded-xl border border-primary-100 p-6">
      <div class="flex items-center gap-4">
        <div class="w-12 h-12 bg-white rounded-full flex items-center justify-center shadow-sm shrink-0">
          <svg class="w-6 h-6 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
          </svg>
        </div>
        <div class="flex-1 min-w-0">
          <h3 class="text-base font-semibold text-gray-800">Have questions about your results?</h3>
          <p class="text-sm text-gray-500 mt-0.5">
            Dr. Arjun can help you understand your lab reports and suggest next steps.
          </p>
        </div>
        <button
          (click)="openChat()"
          class="shrink-0 px-5 py-2.5 bg-primary-700 text-white rounded-lg text-sm font-medium hover:bg-primary-800 transition-colors"
        >
          Chat with Dr. Arjun
        </button>
      </div>
    </div>
  `,
})
export class DiscussResultsCtaComponent {
  constructor(
    private chatNavigation: ChatNavigationService,
    private router: Router,
  ) {}

  openChat(): void {
    this.chatNavigation.setPendingContext({
      prefilledMessage: 'Can you review my latest lab results and let me know if there is anything I should be concerned about?',
    });
    this.router.navigate(['/chat']);
  }
}
