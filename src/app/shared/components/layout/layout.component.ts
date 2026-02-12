import { Component, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { SidebarComponent } from './sidebar.component';
import { HeaderComponent } from './header.component';
import { ToastComponent } from '../ui/toast.component';
import { DiaryFabComponent } from '../diary-fab/diary-fab.component';

@Component({
  selector: 'app-layout',
  standalone: true,
  imports: [RouterOutlet, SidebarComponent, HeaderComponent, ToastComponent, DiaryFabComponent],
  template: `
    <div class="h-screen flex overflow-hidden bg-gray-50">
      <!-- Sidebar -->
      <app-sidebar
        [mobileOpen]="sidebarOpen()"
        (closeMobile)="sidebarOpen.set(false)"
      />

      <!-- Main content area -->
      <div class="flex-1 flex flex-col min-w-0 overflow-hidden">
        <!-- Header -->
        <app-header (toggleSidebar)="sidebarOpen.set(!sidebarOpen())" />

        <!-- Page content -->
        <main class="flex-1 overflow-y-auto p-4 lg:p-6">
          <router-outlet />
        </main>
      </div>
    </div>

    <!-- Floating Diary Button (all authenticated pages) -->
    <app-diary-fab />

    <!-- Toast notifications -->
    <app-toast />
  `,
})
export class LayoutComponent {
  sidebarOpen = signal(false);
}
