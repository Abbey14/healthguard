import { Component, input, output, signal, computed, OnInit, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, NavigationEnd } from '@angular/router';
import { HealthProfileService } from '../../../core/services/health-profile.service';
import { RELATIONSHIP_LABELS, ProfileRelationship } from '../../../core/models/health-profile.model';
import { FeatureModulesService, ROUTE_TO_MODULE } from '../../../core/services/feature-modules.service';
import { filter } from 'rxjs/operators';

// ============================
// Navigation Types
// ============================

interface NavGroupItem {
  id: string;
  label: string;
  icon: string;   // emoji
  route: string;
  badge?: string;
  /** If set, item is only shown when this profile flag is true */
  visibleWhen?: 'cycle_tracking_enabled';
}

interface NavGroup {
  id: string;
  label: string;
  icon: string;   // small geometric icon
  defaultExpanded?: boolean;
  items: NavGroupItem[];
}

// ============================
// Navigation Configuration
// ============================

const NAV_GROUPS: NavGroup[] = [
  {
    id: 'overview',
    label: 'Overview',
    icon: '\u25C9',
    defaultExpanded: true,
    items: [
      { id: 'dashboard', label: 'Dashboard', icon: '\uD83D\uDCCA', route: '/dashboard' },
      { id: 'timeline', label: 'Health Timeline', icon: '\uD83D\uDCC5', route: '/timeline' },
      { id: 'insights', label: 'AI Insights', icon: '\uD83E\uDDE0', route: '/insights', badge: 'NEW' },
      { id: 'trends', label: 'Health Trends', icon: '\uD83D\uDCC8', route: '/longitudinal' },
    ],
  },
  {
    id: 'data',
    label: 'Health Data',
    icon: '\u25CE',
    items: [
      { id: 'health-data', label: 'My Health Data', icon: '\uD83E\uDDEC', route: '/my-health-data' },
      { id: 'samsung', label: 'Samsung Health', icon: '\u231A', route: '/samsung-health' },
      { id: 'glucose', label: 'Glucose / CGM', icon: '\uD83E\uDE78', route: '/glucose' },
      { id: 'records', label: 'Medical Records', icon: '\uD83D\uDD2C', route: '/records' },
      { id: 'diary', label: 'Lifestyle Diary', icon: '\uD83D\uDCDD', route: '/diary' },
      { id: 'body', label: 'Body Composition', icon: '\uD83D\uDCCF', route: '/body-composition' },
      { id: 'screening', label: 'Screening Tests', icon: '\uD83D\uDD0D', route: '/screening' },
    ],
  },
  {
    id: 'ai',
    label: 'AI Analysis',
    icon: '\u25C8',
    items: [
      { id: 'chat', label: 'Chat with Doctor', icon: '\uD83D\uDCAC', route: '/chat' },
      { id: 'diagnosis', label: 'Diagnosis', icon: '\uD83E\uDE7A', route: '/diagnosis' },
      { id: 'research', label: 'Research Radar', icon: '\uD83D\uDCDA', route: '/research' },
    ],
  },
  {
    id: 'care',
    label: 'Daily Care',
    icon: '\u25C7',
    items: [
      { id: 'meds', label: 'Medications', icon: '\uD83D\uDC8A', route: '/medications' },
      { id: 'womens-health', label: "Women's Health", icon: '\uD83C\uDF38', route: '/womens-health', visibleWhen: 'cycle_tracking_enabled' },
      { id: 'routine', label: 'My Routine', icon: '\uD83D\uDD04', route: '/my-routine' },
      { id: 'checklist', label: 'Daily Checklist', icon: '\u2705', route: '/checklist' },
      { id: 'treatment', label: 'Treatment', icon: '\uD83C\uDFE5', route: '/treatment' },
    ],
  },
  {
    id: 'more',
    label: 'More',
    icon: '\u25C6',
    items: [
      { id: 'achievements', label: 'Achievements', icon: '\uD83C\uDFC6', route: '/achievements' },
      { id: 'export', label: 'Export Report', icon: '\uD83D\uDCE4', route: '/export' },
      { id: 'medicine-db', label: 'Medicine Database', icon: '\uD83D\uDC89', route: '/medicine-database' },
      { id: 'family', label: 'Family Profiles', icon: '\uD83D\uDC68\u200D\uD83D\uDC69\u200D\uD83D\uDC67', route: '/profiles' },
      { id: 'profile', label: 'Health Profile', icon: '\uD83D\uDC64', route: '/profile' },
    ],
  },
];

@Component({
  selector: 'app-sidebar',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <!-- Mobile overlay -->
    @if (mobileOpen()) {
      <div
        class="fixed inset-0 bg-black/40 backdrop-blur-sm z-40 lg:hidden"
        (click)="closeMobile.emit()"
      ></div>
    }

    <!-- Sidebar (React: fixed left, hidden on mobile, flex col) -->
    <aside
      class="fixed left-0 top-0 bottom-0 w-64 bg-white border-r border-gray-100 flex-col z-40"
      [class]="mobileOpen() ? 'flex' : 'hidden lg:flex'"
    >
      <!-- Logo -->
      <div class="flex items-center gap-3 px-5 py-4 border-b border-gray-100">
        <div class="w-10 h-10 rounded-xl gradient-primary flex items-center justify-center">
          <span class="text-white text-lg">🛡️</span>
        </div>
        <div>
          <h1 class="font-display font-bold text-gray-900">HealthGuard</h1>
          <p class="text-xs text-gray-400">Your health companion</p>
        </div>
      </div>

      <!-- Profile Switcher (Angular-only: multi-profile support) -->
      @if (profileService.activeProfile(); as ap) {
        <div class="flex items-center gap-3 px-5 py-2.5 border-b border-gray-100 cursor-pointer hover:bg-gray-50 transition-colors"
             (click)="closeMobile.emit()">
          <div
            class="w-9 h-9 rounded-full flex items-center justify-center text-sm shrink-0"
            [style.background]="ap.color + '15'"
          >
            {{ ap.avatar_emoji }}
          </div>
          <div class="flex-1 min-w-0">
            <p class="text-sm font-medium text-gray-900 truncate">{{ ap.name }}</p>
            <p class="text-xs text-gray-400 truncate">{{ getRelationshipLabel(ap.relationship) }}</p>
          </div>
          <svg class="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>
          </svg>
        </div>
      }

      <!-- Grouped Navigation (React flat style — all groups always open) -->
      <nav class="flex-1 p-3 overflow-y-auto">
        @for (group of navGroups(); track group.id) {
          <div class="mb-4">
            <h3 class="text-[10px] font-semibold text-gray-400 uppercase tracking-wider px-4 mb-1">
              {{ group.label }}
            </h3>
            <div class="space-y-0.5">
              @for (item of group.items; track item.id) {
                <a
                  [routerLink]="item.route"
                  routerLinkActive="bg-primary-50 text-primary-600 font-medium"
                  [routerLinkActiveOptions]="{ exact: item.route === '/dashboard' }"
                  class="flex items-center gap-3 px-4 py-2.5 rounded-xl text-gray-600 hover:bg-gray-50 hover:text-gray-900 transition-all duration-200 no-underline"
                  (click)="closeMobile.emit()"
                >
                  <span class="w-5 h-5 flex items-center justify-center text-[14px] shrink-0">{{ item.icon }}</span>
                  <span class="flex-1">{{ item.label }}</span>
                  @if (item.badge) {
                    <span class="px-1.5 py-0.5 rounded text-[9px] font-semibold bg-primary-100 text-primary-600">
                      {{ item.badge }}
                    </span>
                  }
                </a>
              }
            </div>
          </div>
        }
      </nav>

      <!-- User section (bottom) -->
      <div class="p-3 border-t border-gray-100">
        <a
          routerLink="/settings"
          routerLinkActive="bg-primary-50 text-primary-600 font-medium"
          class="flex items-center gap-3 px-3 py-2 rounded-xl text-gray-600 hover:bg-gray-50 cursor-pointer transition-colors no-underline"
          (click)="closeMobile.emit()"
        >
          <span class="w-5 h-5 flex items-center justify-center text-[14px]">⚙️</span>
          <span class="flex-1">Settings</span>
        </a>
        <div class="px-3 mt-2 text-[10px] text-gray-300">
          HealthGuard v0.3.0
        </div>
      </div>
    </aside>
  `,
  styles: [``],
})
export class SidebarComponent implements OnInit {
  mobileOpen = input(false);
  closeMobile = output();

  profileService = inject(HealthProfileService);
  private featureModules = inject(FeatureModulesService);
  private router = inject(Router);

  /** Dynamically filter nav items based on feature module states */
  navGroups = computed(() => {
    const modules = this.featureModules.modules();
    return NAV_GROUPS.map(group => {
      const filteredItems = group.items.filter(item => {
        // Check feature module toggle via route mapping
        const moduleKey = ROUTE_TO_MODULE[item.route];
        if (moduleKey) {
          return modules[moduleKey] ?? true;
        }
        return true;
      });
      return { ...group, items: filteredItems };
    }).filter(group => group.items.length > 0); // hide empty groups
  });

  expandedGroups = signal<Set<string>>(new Set(['overview']));

  ngOnInit(): void {
    // Auto-expand group containing current route
    this.expandGroupForRoute(this.router.url);
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: NavigationEnd) => {
      this.expandGroupForRoute(event.urlAfterRedirects || event.url);
    });
  }

  getRelationshipLabel(rel: string): string {
    return RELATIONSHIP_LABELS[rel as ProfileRelationship] || rel;
  }

  isGroupExpanded(groupId: string): boolean {
    return this.expandedGroups().has(groupId);
  }

  toggleGroup(groupId: string): void {
    this.expandedGroups.update(set => {
      const next = new Set(set);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  }

  private expandGroupForRoute(url: string): void {
    for (const group of this.navGroups()) {
      if (group.items.some(item => url.startsWith(item.route))) {
        this.expandedGroups.update(set => {
          const next = new Set(set);
          next.add(group.id);
          return next;
        });
        break;
      }
    }
  }
}
