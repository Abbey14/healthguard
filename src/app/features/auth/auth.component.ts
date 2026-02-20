import { Component, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { SupabaseService } from '../../core/services/supabase.service';

@Component({
  selector: 'app-auth',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="min-h-screen flex items-center justify-center px-4 py-8 relative overflow-hidden"
         style="background: linear-gradient(135deg, #0f172a 0%, #1e3a5f 25%, #0ea5e9 50%, #6366f1 75%, #0f172a 100%);">
      <!-- Gradient mesh background blobs -->
      <div class="absolute inset-0 overflow-hidden pointer-events-none">
        <div class="absolute -top-32 -left-32 w-96 h-96 rounded-full opacity-30"
             style="background: radial-gradient(circle, #06b6d4, transparent 70%); filter: blur(80px);"></div>
        <div class="absolute top-1/3 -right-24 w-80 h-80 rounded-full opacity-25"
             style="background: radial-gradient(circle, #8b5cf6, transparent 70%); filter: blur(80px);"></div>
        <div class="absolute -bottom-32 left-1/4 w-96 h-96 rounded-full opacity-20"
             style="background: radial-gradient(circle, #0ea5e9, transparent 70%); filter: blur(80px);"></div>
      </div>

      <div class="w-full max-w-md relative z-10">
        <!-- Hero: Shield Logo + Brand -->
        <div class="text-center mb-8">
          <div class="inline-flex items-center justify-center w-20 h-20 rounded-3xl mb-5 shadow-lg"
               style="background: linear-gradient(135deg, #06b6d4, #6366f1);">
            <span class="text-4xl">🛡️</span>
          </div>
          <h1 class="text-3xl font-bold text-white tracking-tight font-display">HealthGuard</h1>
          <p class="text-blue-200/80 mt-2 text-sm">AI-Powered Health Intelligence</p>
        </div>

        <!-- Auth Card (glass effect) -->
        <div class="backdrop-blur-xl rounded-3xl shadow-2xl p-7 border border-white/20"
             style="background: rgba(255,255,255,0.95);">

          <!-- Tab Switcher (Segmented Control) -->
          <div class="flex p-1 bg-gray-100 rounded-2xl mb-6">
            <button (click)="activeTab.set('login')"
                    class="flex-1 py-3 text-sm font-semibold rounded-xl text-center transition-all"
                    [class]="activeTab() === 'login'
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-500 hover:text-gray-700'">
              Sign In
            </button>
            <button (click)="activeTab.set('signup')"
                    class="flex-1 py-3 text-sm font-semibold rounded-xl text-center transition-all"
                    [class]="activeTab() === 'signup'
                      ? 'bg-white text-gray-900 shadow-sm'
                      : 'text-gray-500 hover:text-gray-700'">
              Sign Up
            </button>
          </div>

          <!-- Error Message -->
          @if (errorMessage()) {
            <div class="mb-5 p-3.5 bg-red-50 border border-red-200 rounded-2xl text-red-600 text-sm font-medium flex items-center gap-2.5">
              <svg class="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              {{ errorMessage() }}
            </div>
          }

          <!-- Success Message -->
          @if (successMessage()) {
            <div class="mb-5 p-3.5 bg-green-50 border border-green-200 rounded-2xl text-green-700 text-sm font-medium flex items-center gap-2.5">
              <svg class="w-5 h-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              {{ successMessage() }}
            </div>
          }

          <!-- ===== EMAIL / PASSWORD FORM ===== -->
          <form (ngSubmit)="onSubmit()">
            <div class="space-y-4">
              <!-- Email with icon -->
              <div>
                <label for="email" class="block text-xs font-semibold text-gray-500 mb-1.5 tracking-wide uppercase">Email</label>
                <div class="relative">
                  <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <svg class="w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75"/>
                    </svg>
                  </div>
                  <input
                    id="email"
                    type="email"
                    [(ngModel)]="email"
                    name="email"
                    required
                    class="w-full pl-12 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition-all"
                    placeholder="you&#64;example.com"
                  />
                </div>
              </div>

              <!-- Password with icon -->
              <div>
                <label for="password" class="block text-xs font-semibold text-gray-500 mb-1.5 tracking-wide uppercase">Password</label>
                <div class="relative">
                  <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                    <svg class="w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z"/>
                    </svg>
                  </div>
                  <input
                    id="password"
                    type="password"
                    [(ngModel)]="password"
                    name="password"
                    required
                    [minlength]="6"
                    class="w-full pl-12 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition-all"
                    placeholder="Enter your password"
                  />
                </div>
              </div>

              <!-- Confirm Password (signup only) with icon -->
              @if (activeTab() === 'signup') {
                <div>
                  <label for="confirmPassword" class="block text-xs font-semibold text-gray-500 mb-1.5 tracking-wide uppercase">Confirm Password</label>
                  <div class="relative">
                    <div class="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <svg class="w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z"/>
                      </svg>
                    </div>
                    <input
                      id="confirmPassword"
                      type="password"
                      [(ngModel)]="confirmPassword"
                      name="confirmPassword"
                      required
                      [minlength]="6"
                      class="w-full pl-12 pr-4 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl text-sm text-gray-900 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-primary-400 focus:border-transparent transition-all"
                      placeholder="Confirm your password"
                    />
                  </div>
                </div>
              }

              <!-- Submit Button (gradient) -->
              <button
                type="submit"
                [disabled]="isEmailLoading()"
                class="w-full py-4 text-white rounded-2xl text-sm font-bold hover:opacity-90 transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg min-h-[48px]"
                style="background: linear-gradient(135deg, #06b6d4, #6366f1);">
                @if (isEmailLoading()) {
                  <svg class="animate-spin h-5 w-5" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                  </svg>
                }
                {{ activeTab() === 'login' ? 'Sign In' : 'Create Account' }}
              </button>
            </div>
          </form>

          <!-- ===== Divider ===== -->
          <div class="flex items-center gap-4 my-6">
            <div class="flex-1 h-px bg-gray-200"></div>
            <span class="text-xs text-gray-400 font-medium">or</span>
            <div class="flex-1 h-px bg-gray-200"></div>
          </div>

          <!-- ===== GOOGLE SIGN IN ===== -->
          <button
            (click)="signInWithGoogle()"
            [disabled]="isGoogleLoading()"
            class="w-full flex items-center justify-center gap-3 px-6 py-3.5 bg-white border border-gray-200 rounded-2xl text-sm font-semibold text-gray-700 hover:bg-gray-50 hover:shadow-sm transition-all disabled:opacity-60 disabled:cursor-not-allowed min-h-[48px]"
          >
            @if (isGoogleLoading()) {
              <svg class="animate-spin h-5 w-5 text-gray-400" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
              </svg>
              Signing in...
            } @else {
              <svg width="20" height="20" viewBox="0 0 24 24">
                <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/>
                <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/>
                <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/>
                <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/>
              </svg>
              {{ activeTab() === 'signup' ? 'Sign up with Google' : 'Continue with Google' }}
            }
          </button>

          <p class="text-[11px] text-gray-400 text-center mt-2.5">
            Use the same email as your existing account to keep your data
          </p>

          <!-- ===== Toggle & Forgot Password ===== -->
          <div class="mt-6 space-y-2 text-center">
            @if (activeTab() === 'login') {
              <button (click)="resetPassword()" class="text-xs text-gray-400 hover:text-gray-600 transition-colors">
                Forgot password?
              </button>
            }
          </div>
        </div>

        <!-- Footer -->
        <p class="text-center text-blue-200/60 text-xs mt-8 font-medium">
          By continuing, you agree to HealthGuard's Terms &amp; Privacy Policy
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
