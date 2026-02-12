import { Component, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../core/services/supabase.service';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="min-h-screen bg-gradient-to-br from-primary-800 via-primary-700 to-primary-900 flex items-center justify-center px-4">
      <!-- Background pattern -->
      <div class="absolute inset-0 opacity-5">
        <svg class="w-full h-full" viewBox="0 0 400 400" fill="none">
          <circle cx="200" cy="200" r="150" stroke="white" stroke-width="0.5"/>
          <circle cx="200" cy="200" r="100" stroke="white" stroke-width="0.5"/>
          <circle cx="200" cy="200" r="50" stroke="white" stroke-width="0.5"/>
        </svg>
      </div>

      <div class="w-full max-w-md relative z-10">
        <!-- Logo / Brand -->
        <div class="text-center mb-8">
          <div class="inline-flex items-center justify-center w-16 h-16 bg-white/10 backdrop-blur-sm rounded-2xl mb-4 border border-white/10 shadow-lg">
            <svg class="w-8 h-8 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
            </svg>
          </div>
          <h1 class="text-3xl font-bold text-white tracking-tight">HealthGuard</h1>
          <p class="text-primary-200 mt-2 text-sm">Your Personal Health Intelligence</p>
        </div>

        <!-- Auth Card -->
        <div class="bg-white rounded-2xl shadow-2xl p-8">
          <!-- Tab Switcher -->
          <div class="flex bg-gray-100 rounded-xl p-1 mb-6">
            <button
              (click)="activeTab.set('login')"
              [class]="activeTab() === 'login'
                ? 'flex-1 py-2.5 text-sm font-semibold rounded-lg bg-white text-primary-700 shadow-sm transition-all'
                : 'flex-1 py-2.5 text-sm font-medium rounded-lg text-gray-500 hover:text-gray-700 transition-colors'"
            >
              Sign In
            </button>
            <button
              (click)="activeTab.set('signup')"
              [class]="activeTab() === 'signup'
                ? 'flex-1 py-2.5 text-sm font-semibold rounded-lg bg-white text-primary-700 shadow-sm transition-all'
                : 'flex-1 py-2.5 text-sm font-medium rounded-lg text-gray-500 hover:text-gray-700 transition-colors'"
            >
              Sign Up
            </button>
          </div>

          <!-- Error Message -->
          @if (errorMessage()) {
            <div class="mb-4 p-3 bg-danger-50 border border-danger-200 rounded-xl text-danger-600 text-sm font-medium flex items-center gap-2">
              <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              {{ errorMessage() }}
            </div>
          }

          <!-- Success Message -->
          @if (successMessage()) {
            <div class="mb-4 p-3 bg-accent-50 border border-accent-200 rounded-xl text-accent-700 text-sm font-medium flex items-center gap-2">
              <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              {{ successMessage() }}
            </div>
          }

          <!-- Form -->
          <form (ngSubmit)="onSubmit()">
            <div class="space-y-4">
              <div>
                <label for="email" class="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
                <input
                  id="email"
                  type="email"
                  [(ngModel)]="email"
                  name="email"
                  required
                  class="form-input"
                  placeholder="you@example.com"
                />
              </div>

              <div>
                <label for="password" class="block text-sm font-medium text-gray-700 mb-1.5">Password</label>
                <input
                  id="password"
                  type="password"
                  [(ngModel)]="password"
                  name="password"
                  required
                  [minlength]="6"
                  class="form-input"
                  placeholder="Enter your password"
                />
              </div>

              <button
                type="submit"
                [disabled]="loading()"
                class="btn-primary w-full !py-2.5"
              >
                @if (loading()) {
                  <svg class="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                  </svg>
                }
                {{ activeTab() === 'login' ? 'Sign In' : 'Create Account' }}
              </button>
            </div>
          </form>
        </div>

        <p class="text-center text-primary-300 text-xs mt-6 font-medium">
          Secure health data management &middot; v0.2.0
        </p>
      </div>
    </div>
  `,
})
export class AuthComponent {
  activeTab = signal<'login' | 'signup'>('login');
  loading = signal(false);
  errorMessage = signal('');
  successMessage = signal('');

  email = '';
  password = '';

  constructor(
    private supabase: SupabaseService,
    private router: Router,
  ) {}

  async onSubmit() {
    this.loading.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    if (this.activeTab() === 'login') {
      const { error } = await this.supabase.signIn(this.email, this.password);
      if (error) {
        this.errorMessage.set(error.message);
      } else {
        this.router.navigate(['/dashboard']);
      }
    } else {
      const { error } = await this.supabase.signUp(this.email, this.password);
      if (error) {
        this.errorMessage.set(error.message);
      } else {
        this.successMessage.set('Account created! Check your email for a confirmation link.');
      }
    }

    this.loading.set(false);
  }
}
