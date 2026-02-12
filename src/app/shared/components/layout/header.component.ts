import { Component, OnInit, output, signal } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { SupabaseService } from '../../../core/services/supabase.service';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-header',
  standalone: true,
  template: `
    <header class="h-[60px] bg-white border-b border-gray-100 flex items-center justify-between px-4 lg:px-6 shrink-0">
      <!-- Left: Mobile menu + Page title -->
      <div class="flex items-center gap-3">
        <button
          (click)="toggleSidebar.emit()"
          class="lg:hidden p-2 -ml-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div class="hidden lg:flex items-center gap-2">
          <h1 class="text-[15px] font-semibold text-gray-800">{{ pageTitle() }}</h1>
        </div>
      </div>

      <!-- Right: User info + Logout -->
      <div class="flex items-center gap-2">
        <div class="hidden sm:flex items-center gap-2.5 mr-1">
          <span class="text-[13px] text-gray-500 font-medium">{{ userEmail() }}</span>
        </div>
        <div class="w-8 h-8 bg-gradient-to-br from-primary-500 to-primary-600 text-white rounded-full flex items-center justify-center text-xs font-semibold shadow-sm">
          {{ userInitial() }}
        </div>
        <button
          (click)="onSignOut()"
          class="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition-colors"
          title="Sign out"
        >
          <svg class="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
          </svg>
        </button>
      </div>
    </header>
  `,
})
export class HeaderComponent implements OnInit {
  toggleSidebar = output();
  userEmail = signal('');
  userInitial = signal('');
  pageTitle = signal('Dashboard');

  private routeTitles: Record<string, string> = {
    '/dashboard': 'Dashboard',
    '/chat': 'Chat with Doctor',
    '/profile': 'Health Profile',
    '/timeline': 'Health Timeline',
    '/records': 'Medical Records',
    '/medications': 'Medications & Supplements',
    '/screening': 'Screening Tests',
    '/diagnosis': 'Diagnosis',
    '/treatment': 'Treatment Plans',
    '/research': 'Research Radar',
    '/settings': 'Settings',
  };

  constructor(
    private supabase: SupabaseService,
    private router: Router,
  ) {}

  async ngOnInit() {
    const { data } = await this.supabase.getSession();
    const email = data.session?.user?.email ?? '';
    this.userEmail.set(email);
    this.userInitial.set(email ? email[0].toUpperCase() : '?');

    // Update page title on route change
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: NavigationEnd) => {
      const url = event.urlAfterRedirects || event.url;
      const matchedRoute = Object.keys(this.routeTitles).find(r => url.startsWith(r));
      this.pageTitle.set(matchedRoute ? this.routeTitles[matchedRoute] : 'HealthGuard');
    });

    // Set initial title
    const currentUrl = this.router.url;
    const matchedRoute = Object.keys(this.routeTitles).find(r => currentUrl.startsWith(r));
    this.pageTitle.set(matchedRoute ? this.routeTitles[matchedRoute] : 'Dashboard');
  }

  async onSignOut() {
    await this.supabase.signOut();
    this.router.navigate(['/auth']);
  }
}
