import { Component, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { SupabaseService } from '../../core/services/supabase.service';
import { SettingsService } from '../../core/services/settings.service';

@Component({
  selector: 'app-auth-callback',
  standalone: true,
  template: `
    <div class="min-h-screen bg-gradient-to-br from-primary-800 via-primary-700 to-primary-900 flex items-center justify-center px-4">
      <div class="text-center">
        @if (!hasError()) {
          <div class="inline-flex items-center justify-center w-16 h-16 bg-white/10 backdrop-blur-sm rounded-2xl mb-6 border border-white/10 shadow-lg">
            <svg class="w-8 h-8 text-white animate-spin" fill="none" viewBox="0 0 24 24">
              <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
              <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
            </svg>
          </div>
          <h2 class="text-xl font-bold text-white mb-2">Completing sign in...</h2>
          <p class="text-primary-200 text-sm">Please wait while we set up your session</p>
        } @else {
          <div class="inline-flex items-center justify-center w-16 h-16 bg-red-500/20 backdrop-blur-sm rounded-2xl mb-6 border border-red-400/20 shadow-lg">
            <svg class="w-8 h-8 text-red-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
          </div>
          <h2 class="text-xl font-bold text-white mb-2">Sign in failed</h2>
          <p class="text-primary-200 text-sm mb-6">{{ errorMessage() }}</p>
          <button (click)="goToLogin()" class="px-6 py-2.5 bg-white text-primary-700 rounded-lg text-sm font-semibold hover:bg-gray-100 transition-colors">
            Back to Sign In
          </button>
        }
      </div>
    </div>
  `,
})
export class AuthCallbackComponent implements OnInit {
  hasError = signal(false);
  errorMessage = signal('');

  constructor(
    private supabase: SupabaseService,
    private router: Router,
    private settingsService: SettingsService,
  ) {}

  async ngOnInit() {
    try {
      // Supabase client automatically picks up the tokens from the URL hash/query
      const { data: { session } } = await this.supabase.getSession();

      if (session) {
        // Session already established — check onboarding status
        await this.redirectAfterAuth();
        return;
      }

      // Session might not be ready yet — listen for auth state change
      const { data: { subscription } } = this.supabase.onAuthStateChange((event, session) => {
        if (event === 'SIGNED_IN' && session) {
          subscription.unsubscribe();
          this.redirectAfterAuth();
        }
      });

      // Timeout fallback — if no auth after 8 seconds, show error
      setTimeout(() => {
        subscription.unsubscribe();
        this.hasError.set(true);
        this.errorMessage.set('Authentication timed out. Please try again.');
      }, 8000);
    } catch (err: any) {
      this.hasError.set(true);
      this.errorMessage.set(err?.message || 'An unexpected error occurred');
    }
  }

  private async redirectAfterAuth(): Promise<void> {
    try {
      const settings = await this.settingsService.getSettings() as any;
      if (!settings?.onboarding_completed) {
        // New user or onboarding not completed — go to onboarding
        this.router.navigate(['/onboarding']);
        return;
      }
    } catch {
      // If settings check fails, just go to dashboard
    }
    this.router.navigate(['/dashboard']);
  }

  goToLogin(): void {
    this.router.navigate(['/auth']);
  }
}
