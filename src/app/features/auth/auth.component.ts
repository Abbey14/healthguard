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
          <p class="text-primary-200 mt-2 text-sm">AI-Powered Health Intelligence</p>
        </div>

        <!-- Auth Card -->
        <div class="bg-white rounded-2xl shadow-2xl p-8">

          <!-- Error Message -->
          @if (errorMessage()) {
            <div class="mb-5 p-3 bg-danger-50 border border-danger-200 rounded-xl text-danger-600 text-sm font-medium flex items-center gap-2">
              <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              {{ errorMessage() }}
            </div>
          }

          <!-- Success Message -->
          @if (successMessage()) {
            <div class="mb-5 p-3 bg-accent-50 border border-accent-200 rounded-xl text-accent-700 text-sm font-medium flex items-center gap-2">
              <svg class="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              {{ successMessage() }}
            </div>
          }

          <!-- ===== GOOGLE SIGN IN (Primary) ===== -->
          <button
            (click)="signInWithGoogle()"
            [disabled]="isGoogleLoading()"
            class="w-full flex items-center justify-center gap-3 px-6 py-3 bg-white border border-gray-300 rounded-xl text-[15px] font-medium text-gray-700 hover:bg-gray-50 hover:shadow-sm transition-all disabled:opacity-60 disabled:cursor-not-allowed"
          >
            @if (isGoogleLoading()) {
              <svg class="animate-spin h-5 w-5 text-gray-400" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
              </svg>
              Signing in...
            } @else {
              <!-- Google "G" Logo SVG -->
              <svg width="20" height="20" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              {{ activeTab() === 'signup' ? 'Sign up with Google' : 'Continue with Google' }}
            }
          </button>

          <p class="text-[11px] text-gray-400 text-center mt-2">
            Use the same email as your existing account to keep your data
          </p>

          <!-- ===== Divider ===== -->
          <div class="flex items-center gap-4 my-6">
            <div class="flex-1 h-px bg-gray-200"></div>
            <span class="text-[13px] text-gray-400 font-medium">or {{ activeTab() === 'signup' ? 'sign up' : 'sign in' }} with email</span>
            <div class="flex-1 h-px bg-gray-200"></div>
          </div>

          <!-- ===== EMAIL / PASSWORD FORM (Secondary) ===== -->
          <form (ngSubmit)="onSubmit()">
            <div class="space-y-3.5">
              <div>
                <label for="email" class="block text-xs font-medium text-gray-500 mb-1">Email</label>
                <input
                  id="email"
                  type="email"
                  [(ngModel)]="email"
                  name="email"
                  required
                  class="form-input !py-2.5 text-sm"
                  placeholder="you&#64;example.com"
                />
              </div>

              <div>
                <label for="password" class="block text-xs font-medium text-gray-500 mb-1">Password</label>
                <input
                  id="password"
                  type="password"
                  [(ngModel)]="password"
                  name="password"
                  required
                  [minlength]="6"
                  class="form-input !py-2.5 text-sm"
                  placeholder="Enter your password"
                />
              </div>

              @if (activeTab() === 'signup') {
                <div>
                  <label for="confirmPassword" class="block text-xs font-medium text-gray-500 mb-1">Confirm Password</label>
                  <input
                    id="confirmPassword"
                    type="password"
                    [(ngModel)]="confirmPassword"
                    name="confirmPassword"
                    required
                    [minlength]="6"
                    class="form-input !py-2.5 text-sm"
                    placeholder="Confirm your password"
                  />
                </div>
              }

              <button
                type="submit"
                [disabled]="isEmailLoading()"
                class="w-full py-2.5 bg-primary-600 text-white rounded-lg text-sm font-semibold hover:bg-primary-700 transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
              >
                @if (isEmailLoading()) {
                  <svg class="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                  </svg>
                }
                {{ activeTab() === 'login' ? 'Sign In' : 'Create Account' }}
              </button>
            </div>
          </form>

          <!-- ===== Toggle & Forgot Password ===== -->
          <div class="mt-5 space-y-2 text-center">
            @if (activeTab() === 'login') {
              <p class="text-sm text-gray-500">
                Don't have an account?
                <button (click)="activeTab.set('signup')" class="text-primary-600 font-semibold hover:text-primary-700 ml-1">Sign Up</button>
              </p>
              <button (click)="resetPassword()" class="text-xs text-gray-400 hover:text-gray-600 transition-colors">
                Forgot password?
              </button>
            } @else {
              <p class="text-sm text-gray-500">
                Already have an account?
                <button (click)="activeTab.set('login')" class="text-primary-600 font-semibold hover:text-primary-700 ml-1">Sign In</button>
              </p>
            }
          </div>
        </div>

        <p class="text-center text-primary-300 text-xs mt-6 font-medium">
          Secure health data management &middot; v0.3.0
        </p>
      </div>
    </div>
  `,
})
export class AuthComponent {
  activeTab = signal<'login' | 'signup'>('login');
  isGoogleLoading = signal(false);
  isEmailLoading = signal(false);
  errorMessage = signal('');
  successMessage = signal('');

  email = '';
  password = '';
  confirmPassword = '';

  constructor(
    private supabase: SupabaseService,
    private router: Router,
  ) {}

  // ============================
  // Google OAuth
  // ============================

  async signInWithGoogle() {
    this.isGoogleLoading.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    try {
      const { error } = await this.supabase.signInWithGoogle();
      if (error) throw error;
      // Supabase redirects to Google — no further code runs here
    } catch (err: any) {
      this.errorMessage.set(err?.message || 'Google sign-in failed. Please try again.');
      this.isGoogleLoading.set(false);
    }
  }

  // ============================
  // Email / Password
  // ============================

  async onSubmit() {
    this.isEmailLoading.set(true);
    this.errorMessage.set('');
    this.successMessage.set('');

    try {
      if (this.activeTab() === 'login') {
        const { error } = await this.supabase.signIn(this.email, this.password);
        if (error) throw error;
        this.router.navigate(['/dashboard']);
      } else {
        // Sign up — validate confirm password
        if (this.password !== this.confirmPassword) {
          this.errorMessage.set('Passwords do not match');
          this.isEmailLoading.set(false);
          return;
        }

        const { error } = await this.supabase.signUp(this.email, this.password);
        if (error) throw error;
        this.successMessage.set('Account created! Check your email for a confirmation link.');
      }
    } catch (err: any) {
      this.errorMessage.set(err?.message || 'Authentication failed');
    } finally {
      this.isEmailLoading.set(false);
    }
  }

  // ============================
  // Password Reset
  // ============================

  async resetPassword() {
    if (!this.email) {
      this.errorMessage.set('Enter your email address first');
      return;
    }

    this.errorMessage.set('');
    this.successMessage.set('');

    try {
      const { error } = await this.supabase.resetPasswordForEmail(this.email);
      if (error) throw error;
      this.successMessage.set('Password reset link sent to your email');
    } catch (err: any) {
      this.errorMessage.set(err?.message || 'Failed to send reset link');
    }
  }
}
