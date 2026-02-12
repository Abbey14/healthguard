import { Component } from '@angular/core';

@Component({
  selector: 'app-results',
  standalone: true,
  template: `
    <div class="flex flex-col items-center justify-center py-20">
      <div class="w-16 h-16 bg-green-100 rounded-2xl flex items-center justify-center mb-4">
        <svg class="w-8 h-8 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
        </svg>
      </div>
      <h2 class="text-2xl font-bold text-gray-800">Lab Results</h2>
      <p class="text-gray-500 mt-2">Coming Soon</p>
      <p class="text-sm text-gray-400 mt-1 max-w-md text-center">
        Enter and track your lab results with AI-powered interpretation.
      </p>
    </div>
  `,
})
export class ResultsComponent {}
