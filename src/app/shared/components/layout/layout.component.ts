import { Component, OnInit, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SidebarComponent } from './sidebar.component';
import { HeaderComponent } from './header.component';
import { BottomNavComponent } from './bottom-nav.component';
import { ToastComponent } from '../ui/toast.component';
import { DiaryFabComponent } from '../diary-fab/diary-fab.component';
import { HealthProfileService } from '../../../core/services/health-profile.service';
import { ScreenService } from '../../../core/services/screen.service';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [RouterOutlet, SidebarComponent, HeaderComponent, BottomNavComponent, ToastComponent, DiaryFabComponent],
  template: `
    <!-- Profile color indicator bar (top of page) -->
    <div
      [style.background]="healthProfileService.activeProfile()?.color || '#16a34a'"
      class="h-[3px] w-full fixed top-0 left-0 z-[1000] transition-colors duration-300"
    ></div>

    <div class="h-screen flex overflow-hidden pt-[3px]" style="background: var(--hg-bg-primary);">
      <!-- Sidebar (hidden on mobile — use bottom nav instead) -->
      <app-sidebar
        [mobileOpen]="sidebarOpen()"
        (closeMobile)="sidebarOpen.set(false)"
      />

      <!-- Main content area -->
      <div class="flex-1 flex flex-col min-w-0 overflow-hidden">
        <!-- Header / Top Bar -->
        <app-header (toggleSidebar)="sidebarOpen.set(!sidebarOpen())" />

        <!-- Page content — extra bottom padding on mobile for bottom nav -->
        <main
          class="flex-1 overflow-y-auto"
          [class]="screen.isMobile() ? 'p-4 pb-24' : 'p-6 lg:px-7'"
        >
          <router-outlet />
        </main>
      </div>
    </div>

    <!-- Bottom Navigation (mobile only) -->
    @if (screen.isMobile()) {
      <app-bottom-nav />
    }

    <!-- Floating Diary Button (all authenticated pages) -->
    <app-diary-fab />

    <!-- Toast notifications -->
    <app-toast />
  `,
})
export class LayoutComponent implements OnInit {
  sidebarOpen = signal(false);

  constructor(
    public healthProfileService: HealthProfileService,
    public screen: ScreenService,
  ) {}

  ngOnInit(): void {
    // Profile initialization is now handled by authGuard before this component loads.
    // No need to call initialize() here — it's already done by the time we render.
  }
}
