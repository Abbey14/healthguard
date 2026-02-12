import { Component, output } from '@angular/core';

@Component({
  selector: 'app-profile-incomplete',
  standalone: true,
  template: `
    <div class="flex flex-col items-center justify-center py-16 px-6 text-center">
      <div class="w-16 h-16 bg-amber-100 rounded-2xl flex items-center justify-center mb-4">
        <svg class="w-8 h-8 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z" />
        </svg>
      </div>
      <h2 class="text-xl font-bold text-gray-800 mb-2">Complete Your Health Profile First</h2>
      <p class="text-gray-500 max-w-md mb-6">
        We need your health information to generate personalized screening recommendations. Please complete your health profile to continue.
      </p>
      <button
        (click)="goToProfile.emit()"
        class="px-6 py-2.5 bg-primary-700 text-white font-medium rounded-lg hover:bg-primary-800 transition-colors"
      >
        Complete Health Profile
      </button>
    </div>
  `,
})
export class ProfileIncompleteComponent {
  goToProfile = output();
}
