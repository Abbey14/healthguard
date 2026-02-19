import { Component, OnInit, output, signal, computed } from '@angular/core';
import { Router, NavigationEnd } from '@angular/router';
import { SupabaseService } from '../../../core/services/supabase.service';
import { HealthProfileService } from '../../../core/services/health-profile.service';
import { InAppNotificationService, GroupedNotification, NotificationType, NOTIFICATION_TYPE_CONFIG } from '../../../core/services/in-app-notification.service';
import { ScreenService } from '../../../core/services/screen.service';
import { RELATIONSHIP_LABELS, ProfileRelationship } from '../../../core/models/health-profile.model';
import { filter } from 'rxjs/operators';

@Component({
  selector: 'app-header',
  standalone: true,
  template: `
    <!-- ============================
         DESKTOP TOP BAR
         ============================ -->
    @if (!screen.isMobile()) {
      <header class="sticky top-0 z-10 bg-white border-b px-7 py-4 flex justify-between items-center"
              style="border-color: var(--hg-border-subtle);">
        <div>
          <div class="text-[11px] font-medium tracking-wider uppercase" style="color: var(--hg-text-tertiary); letter-spacing: 0.03em;">
            {{ todayDateUpper() }}
          </div>
          <div class="font-display text-[22px] font-bold mt-0.5" style="color: var(--hg-text-primary);">
            {{ greeting() }}, {{ firstName() }}
          </div>
        </div>

        <div class="flex items-center gap-3">
          <!-- Notification Bell -->
          <button
            (click)="toggleNotifPanel()"
            class="relative w-9 h-9 rounded-[10px] flex items-center justify-center text-[15px] cursor-pointer transition-colors hover:bg-gray-100"
            style="background: var(--hg-bg-primary); border: 1px solid var(--hg-border-light);"
            title="Notifications"
          >
            🔔
            @if (notifService.unreadCount() > 0) {
              <div class="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] rounded-full bg-red-500 border-2 border-white text-[8px] font-bold text-white flex items-center justify-center px-0.5 leading-none">
                {{ notifService.unreadCount() > 9 ? '9+' : notifService.unreadCount() }}
              </div>
            }
          </button>

          <!-- User avatar + sign out -->
          @if (userAvatarUrl()) {
            <img
              [src]="userAvatarUrl()"
              [alt]="userName() || 'User'"
              class="w-9 h-9 rounded-full object-cover border border-gray-200 cursor-pointer"
              referrerpolicy="no-referrer"
              (click)="onSignOut()"
              title="Sign out"
            >
          } @else {
            <div
              class="w-9 h-9 rounded-full flex items-center justify-center text-xs font-semibold cursor-pointer"
              style="background: var(--hg-bg-tertiary); color: var(--hg-text-secondary);"
              (click)="onSignOut()"
              title="Sign out"
            >
              {{ userInitial() }}
            </div>
          }
        </div>
      </header>
    }

    <!-- ============================
         MOBILE HEADER
         ============================ -->
    @if (screen.isMobile()) {
      <header class="bg-white border-b px-4 py-3 flex justify-between items-center"
              style="border-color: var(--hg-border-subtle);">
        <!-- Left: Logo -->
        <div class="flex items-center gap-2">
          <div class="w-[30px] h-[30px] rounded-lg flex items-center justify-center text-white text-xs font-bold"
               style="background: linear-gradient(135deg, #22c55e, #16a34a);">
            ♥
          </div>
          <span class="font-bold text-[15px]" style="color: var(--hg-text-primary);">HealthGuard</span>
        </div>

        <!-- Right: Bell + Avatar -->
        <div class="flex items-center gap-2">
          <!-- Notification Bell -->
          <button
            (click)="toggleNotifPanel()"
            class="relative w-8 h-8 rounded-lg flex items-center justify-center text-[14px]"
            style="background: var(--hg-bg-primary);"
          >
            🔔
            @if (notifService.unreadCount() > 0) {
              <div class="absolute -top-0.5 -right-0.5 min-w-[12px] h-[12px] rounded-full bg-red-500 border-[1.5px] border-white text-[7px] font-bold text-white flex items-center justify-center leading-none">
                {{ notifService.unreadCount() > 9 ? '9+' : notifService.unreadCount() }}
              </div>
            }
          </button>

          <!-- Profile avatar -->
          @if (userAvatarUrl()) {
            <img
              [src]="userAvatarUrl()"
              [alt]="userName() || 'User'"
              class="w-8 h-8 rounded-full object-cover border border-gray-200"
              referrerpolicy="no-referrer"
            >
          } @else {
            <div class="w-8 h-8 rounded-full flex items-center justify-center text-[10px] font-semibold"
                 style="background: var(--hg-bg-tertiary); color: var(--hg-text-secondary);">
              {{ userInitial() }}
            </div>
          }
        </div>
      </header>
    }

    <!-- ============================================ -->
    <!-- NOTIFICATION PANEL                            -->
    <!-- ============================================ -->

    <!-- Backdrop -->
    @if (notifService.panelOpen()) {
      <div (click)="notifService.panelOpen.set(false)" class="fixed inset-0 z-[60] bg-black/10"></div>
    }

    <!-- Panel -->
    @if (notifService.panelOpen()) {
      <div class="fixed z-[70] bg-white border border-gray-200 shadow-2xl flex flex-col animate-fade-in overflow-hidden"
           [class]="screen.isMobile() ? 'inset-0' : 'top-[63px] right-4 w-[400px] max-h-[70vh] rounded-xl'">

        <!-- Panel Header -->
        <div class="px-4 py-3 border-b border-gray-100 flex justify-between items-center shrink-0">
          <div class="flex items-center gap-2">
            @if (screen.isMobile()) {
              <button (click)="notifService.panelOpen.set(false)"
                      class="p-1 -ml-1 text-gray-400 hover:text-gray-600 transition-colors">
                <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/>
                </svg>
              </button>
            }
            <span class="font-semibold text-[15px] text-gray-800">Notifications</span>
            @if (notifService.unreadCount() > 0) {
              <span class="bg-red-500 text-white px-2 py-0.5 rounded-full text-[11px] font-semibold">
                {{ notifService.unreadCount() }}
              </span>
            }
          </div>
          <div class="flex gap-2">
            @if (notifService.unreadCount() > 0) {
              <button (click)="notifService.markAllRead()"
                      class="text-[12px] text-blue-500 hover:text-blue-700 font-medium transition-colors">
                Mark all read
              </button>
            }
            @if (notifService.notifications().length > 0) {
              <button (click)="notifService.dismissAll()"
                      class="text-[12px] text-gray-400 hover:text-gray-600 font-medium transition-colors">
                Clear all
              </button>
            }
          </div>
        </div>

        <!-- Browser notification prompt -->
        @if (notifService.browserPermission() === 'default' && !dismissedBrowserPrompt()) {
          <div class="px-4 py-2.5 bg-blue-50 border-b border-blue-100 flex items-center gap-2 shrink-0">
            <span class="text-sm">🔔</span>
            <span class="text-[12px] text-blue-800 flex-1">Enable browser notifications?</span>
            <button (click)="notifService.requestBrowserPermission()"
                    class="px-3 py-1 bg-blue-600 text-white rounded-md text-[11px] font-medium hover:bg-blue-700 transition-colors">
              Enable
            </button>
            <button (click)="dismissedBrowserPrompt.set(true)"
                    class="text-blue-400 hover:text-blue-600 text-sm transition-colors px-1">
              ✕
            </button>
          </div>
        }

        <!-- Notification list -->
        <div class="flex-1 overflow-y-auto p-2">
          @if (notifService.loading()) {
            <div class="text-center py-12 text-gray-400 text-sm">Loading...</div>
          } @else if (notifService.notifications().length === 0) {
            <div class="text-center py-12">
              <div class="text-3xl mb-2">🎉</div>
              <div class="text-gray-500 text-sm font-medium">All caught up!</div>
              <div class="text-gray-400 text-xs mt-1">No pending notifications</div>
            </div>
          } @else {
            <!-- Group by day -->
            @for (dateGroup of getDateGroups(); track dateGroup.date) {
              <div class="mb-1">
                <div class="text-[11px] font-semibold text-gray-400 px-2 py-1.5 uppercase tracking-wide">
                  {{ dateGroup.label }}
                </div>

                @for (group of dateGroup.notifications; track group.group_key) {
                  <!-- NOTIFICATION CARD -->
                  <div class="border rounded-xl mb-2 overflow-hidden transition-colors"
                       [style.background]="group.unreadCount > 0 ? getTypeConfig(group.type).bgColor : 'white'"
                       [style.border-color]="group.unreadCount > 0 ? getTypeConfig(group.type).borderColor : '#f1f5f9'">

                    <!-- Card header -->
                    <div class="px-3 py-2.5 flex items-start gap-2.5 cursor-pointer"
                         (click)="notifService.markGroupRead(group.group_key)">
                      <span class="text-lg leading-none mt-0.5 shrink-0">{{ group.icon }}</span>
                      <div class="flex-1 min-w-0">
                        <div class="flex justify-between items-start">
                          <span class="font-semibold text-[13px]"
                                [style.color]="getTypeConfig(group.type).color">
                            {{ group.title }}
                          </span>
                          <button (click)="$event.stopPropagation(); notifService.dismissGroup(group.group_key)"
                                  class="text-gray-300 hover:text-gray-500 text-sm p-0.5 transition-colors shrink-0 ml-1"
                                  title="Dismiss">
                            ✕
                          </button>
                        </div>
                        <div class="text-[12px] text-gray-600 mt-0.5 leading-snug">
                          {{ group.itemSummary }}
                        </div>

                        <!-- Medication names chips -->
                        @if ((group.type === 'medication_reminder' || group.type === 'medication_missed') && group.action_data?.medication_names?.length > 0) {
                          <div class="mt-1.5 flex flex-wrap gap-1">
                            @for (name of group.action_data.medication_names.slice(0, 5); track name) {
                              <span class="px-2 py-0.5 bg-white/70 rounded-full text-[10px] text-gray-600 border border-gray-100">
                                {{ name }}
                              </span>
                            }
                            @if (group.action_data.medication_names.length > 5) {
                              <span class="px-2 py-0.5 text-[10px] text-gray-400">
                                +{{ group.action_data.medication_names.length - 5 }} more
                              </span>
                            }
                          </div>
                        }
                      </div>
                    </div>

                    <!-- Action buttons -->
                    @if (!group.items[0]?.acted_on) {
                      <div class="px-3 pb-2.5 flex gap-1.5 flex-wrap">
                        @if (group.action_type === 'batch_log_meds') {
                          <button (click)="notifService.batchLogMedicationsTaken(group.action_data.medication_ids, group.action_data.date)"
                                  class="px-3 py-1.5 bg-green-600 text-white rounded-full text-[11px] font-medium hover:bg-green-700 transition-colors">
                            ✅ All Taken
                          </button>
                          <button (click)="notifService.batchLogMedicationsSkipped(group.action_data.medication_ids, group.action_data.date)"
                                  class="px-3 py-1.5 bg-amber-500 text-white rounded-full text-[11px] font-medium hover:bg-amber-600 transition-colors">
                            ⏭️ Skipped
                          </button>
                          <button (click)="navigateTo(group.action_data.route)"
                                  class="px-3 py-1.5 bg-gray-100 text-gray-600 rounded-full text-[11px] font-medium hover:bg-gray-200 transition-colors">
                            Log individually →
                          </button>
                        }

                        @if (group.action_type === 'navigate') {
                          <button (click)="navigateTo(group.action_data?.route); notifService.markGroupRead(group.group_key)"
                                  class="px-3 py-1.5 bg-blue-600 text-white rounded-full text-[11px] font-medium hover:bg-blue-700 transition-colors">
                            {{ getActionLabel(group.type) }}
                          </button>
                        }
                      </div>
                    } @else {
                      <div class="px-3 pb-2 text-[11px] text-green-600 font-medium flex items-center gap-1">
                        ✅ Done
                      </div>
                    }
                  </div>
                }
              </div>
            }
          }
        </div>
      </div>
    }
  `,
})
export class HeaderComponent implements OnInit {
  toggleSidebar = output();
  userEmail = signal('');
  userName = signal('');
  userInitial = signal('');
  userAvatarUrl = signal('');
  pageTitle = signal('Dashboard');
  showProfileDropdown = signal(false);
  dismissedBrowserPrompt = signal(false);

  private routeTitles: Record<string, string> = {
    '/dashboard': 'Dashboard',
    '/chat': 'Chat with Doctor',
    '/profile': 'Health Profile',
    '/profiles': 'Family Profiles',
    '/timeline': 'Health Timeline',
    '/records': 'Medical Records',
    '/medications': 'Medications & Supplements',
    '/screening': 'Screening Tests',
    '/diagnosis': 'Diagnosis',
    '/treatment': 'Treatment Plans',
    '/research': 'Research Radar',
    '/settings': 'Settings',
    '/body-composition': 'Body Composition',
    '/wearable-data': 'Wearable Data',
    '/diary': 'Diary',
    '/longitudinal': 'Health Trends',
    '/insights': 'Lifestyle Insights',
    '/achievements': 'Achievements',
    '/samsung-health': 'Samsung Health',
    '/samsung-import': 'Samsung Health Import',
  };

  constructor(
    private supabase: SupabaseService,
    private router: Router,
    public profileService: HealthProfileService,
    public notifService: InAppNotificationService,
    public screen: ScreenService,
  ) {}

  // Time-aware greeting
  greeting = computed(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  });

  // First name from user full name
  firstName = computed(() => {
    const name = this.userName();
    if (!name) return 'there';
    return name.split(' ')[0] || 'there';
  });

  // Today's date in uppercase
  todayDateUpper = computed(() => {
    return new Date().toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }).toUpperCase();
  });

  async ngOnInit() {
    // Load user info — supports both email and Google OAuth users
    const { data: { user } } = await this.supabase.getUser();
    if (user) {
      const email = user.email ?? '';
      const fullName = user.user_metadata?.['full_name'] || user.user_metadata?.['name'] || '';
      const avatarUrl = user.user_metadata?.['avatar_url'] || user.user_metadata?.['picture'] || '';

      this.userEmail.set(email);
      this.userName.set(fullName);
      this.userAvatarUrl.set(avatarUrl);
      this.userInitial.set(
        fullName ? fullName.charAt(0).toUpperCase() : (email ? email.charAt(0).toUpperCase() : '?')
      );
    }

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

    // Initialize notification service
    this.notifService.initialize();
  }

  // ============================
  // Profile management
  // ============================

  toggleProfileDropdown(): void {
    this.showProfileDropdown.update(v => !v);
  }

  selectProfile(profileId: string): void {
    this.profileService.switchProfile(profileId);
    this.showProfileDropdown.set(false);
    this.router.navigateByUrl('/dashboard');
  }

  addFamilyMember(): void {
    this.showProfileDropdown.set(false);
    this.router.navigate(['/profiles'], { queryParams: { action: 'add' } });
  }

  navigateToProfiles(): void {
    this.showProfileDropdown.set(false);
    this.router.navigate(['/profiles']);
  }

  getRelationshipLabel(rel: string): string {
    return RELATIONSHIP_LABELS[rel as ProfileRelationship] || rel;
  }

  async onSignOut() {
    this.notifService.destroy();
    this.profileService.clear();
    localStorage.removeItem('activeProfileId');
    await this.supabase.signOut();
    this.router.navigate(['/auth']);
  }

  toggleNotifPanel(): void {
    this.notifService.panelOpen.update(v => !v);
  }

  // ============================
  // Notification panel helpers
  // ============================

  getDateGroups(): Array<{ date: string; label: string; notifications: GroupedNotification[] }> {
    const groups = new Map<string, GroupedNotification[]>();

    for (const notif of this.notifService.notifications()) {
      const date = notif.group_date;
      if (!groups.has(date)) groups.set(date, []);
      groups.get(date)!.push(notif);
    }

    return [...groups.entries()]
      .map(([date, notifications]) => ({
        date,
        label: this.notifService.getDayLabel(date),
        notifications,
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  getTypeConfig(type: NotificationType) {
    return NOTIFICATION_TYPE_CONFIG[type] || { icon: '🔔', color: '#64748b', bgColor: '#f8fafc', borderColor: '#e2e8f0' };
  }

  getActionLabel(type: NotificationType): string {
    switch (type) {
      case 'diary_reminder': return '📝 Open Diary';
      case 'checklist_reminder': return '☑️ Open Checklist';
      case 'report_processed': return '📊 View Report';
      case 'review_needed': return '🧪 Run Review';
      case 'adherence_warning': return '💊 View Adherence';
      case 'treatment_stale': return '🔄 View Treatment';
      default: return 'View →';
    }
  }

  navigateTo(route: string): void {
    if (route) {
      this.notifService.panelOpen.set(false);
      this.router.navigate([route]);
    }
  }
}
