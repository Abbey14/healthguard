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

    <!-- Sidebar -->
    <aside
      class="sidebar-shell"
      [class.sidebar-open]="mobileOpen()"
      [class.sidebar-closed]="!mobileOpen()"
    >
      <!-- Logo Area -->
      <div class="sidebar-logo">
        <div class="sidebar-logo-icon">
          <span style="font-size: 14px; line-height: 1;">&#9829;</span>
        </div>
        <div class="flex flex-col">
          <span class="text-[15px] font-bold" style="color: var(--hg-text-primary);">HealthGuard</span>
          <span class="text-[10px] font-medium" style="color: var(--hg-text-tertiary); letter-spacing: 0.06em;">Personal Health Intelligence</span>
        </div>
      </div>

      <!-- Profile Switcher -->
      @if (profileService.activeProfile(); as ap) {
        <div class="sidebar-profile" (click)="closeMobile.emit()">
          <div
            class="w-7 h-7 rounded-full flex items-center justify-center text-[14px] shrink-0"
            [style.background]="ap.color + '20'"
          >
            {{ ap.avatar_emoji }}
          </div>
          <div class="min-w-0 flex-1">
            <div class="text-[12px] font-semibold truncate" style="color: #334155;">{{ ap.name }}</div>
            <div class="text-[10px]" style="color: var(--hg-text-tertiary);">{{ getRelationshipLabel(ap.relationship) }}</div>
          </div>
          <span class="text-[10px]" style="color: var(--hg-text-tertiary);">\u25BE</span>
        </div>
      }

      <!-- Nav Groups -->
      <div class="sidebar-nav">
        @for (group of navGroups(); track group.id) {
          <div class="sidebar-group">
            <!-- Group Header -->
            <button
              class="sidebar-group-header"
              [class.sidebar-group-active]="isGroupExpanded(group.id)"
              (click)="toggleGroup(group.id)"
            >
              <span class="sidebar-group-header-left">
                <span class="sidebar-group-icon">{{ group.icon }}</span>
                {{ group.label }}
              </span>
              <span
                class="sidebar-group-arrow"
                [class.sidebar-group-arrow-open]="isGroupExpanded(group.id)"
              >\u25BE</span>
            </button>

            <!-- Group Items -->
            @if (isGroupExpanded(group.id)) {
              <div class="sidebar-group-items">
                @for (item of group.items; track item.id) {
                  <a
                    [routerLink]="item.route"
                    routerLinkActive="sidebar-item-active"
                    [routerLinkActiveOptions]="{ exact: item.route === '/dashboard' }"
                    class="sidebar-item"
                    (click)="closeMobile.emit()"
                  >
                    <span class="sidebar-item-icon">{{ item.icon }}</span>
                    <span class="sidebar-item-label">{{ item.label }}</span>
                    @if (item.badge) {
                      <span class="sidebar-badge">{{ item.badge }}</span>
                    }
                  </a>
                }
              </div>
            }
          </div>
        }
      </div>

      <!-- Settings (pinned bottom) -->
      <div class="sidebar-bottom">
        <a
          routerLink="/settings"
          routerLinkActive="sidebar-item-active"
          class="sidebar-item"
          (click)="closeMobile.emit()"
        >
          <span class="sidebar-item-icon">\u2699\uFE0F</span>
          <span class="sidebar-item-label">Settings</span>
        </a>
      </div>

      <!-- Version -->
      <div class="sidebar-version">
        HealthGuard v0.3.0
      </div>
    </aside>
  `,
  styles: [`
    /* ============================
       Sidebar Shell
       ============================ */
    .sidebar-shell {
      width: var(--hg-sidebar-width);
      background: var(--hg-bg-secondary);
      border-right: 1px solid var(--hg-border-light);
      display: flex;
      flex-direction: column;
      flex-shrink: 0;
      height: 100%;
      overflow: hidden;
    }

    /* Mobile positioning */
    @media (max-width: 1023px) {
      .sidebar-shell {
        position: fixed;
        inset: 0;
        right: auto;
        z-index: 50;
        width: 260px;
        transition: transform 0.3s ease;
        box-shadow: 4px 0 24px rgba(0,0,0,0.08);
      }
      .sidebar-shell.sidebar-closed {
        transform: translateX(-100%);
      }
      .sidebar-shell.sidebar-open {
        transform: translateX(0);
      }
    }

    @media (min-width: 1024px) {
      .sidebar-shell {
        position: static;
      }
    }

    /* ============================
       Logo
       ============================ */
    .sidebar-logo {
      padding: 18px 16px;
      border-bottom: 1px solid var(--hg-border-subtle);
      display: flex;
      align-items: center;
      gap: 10px;
      flex-shrink: 0;
    }
    .sidebar-logo-icon {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      background: linear-gradient(135deg, #22c55e, #16a34a);
      display: flex;
      align-items: center;
      justify-content: center;
      color: white;
      flex-shrink: 0;
    }

    /* ============================
       Profile
       ============================ */
    .sidebar-profile {
      padding: 10px 16px;
      border-bottom: 1px solid var(--hg-border-subtle);
      display: flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      flex-shrink: 0;
    }
    .sidebar-profile:hover {
      background: var(--hg-bg-primary);
    }

    /* ============================
       Nav Groups
       ============================ */
    .sidebar-nav {
      flex: 1;
      overflow-y: auto;
      padding: 6px 8px;
    }
    .sidebar-group {
      margin-bottom: 2px;
    }
    .sidebar-group-header {
      width: 100%;
      padding: 7px 8px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      cursor: pointer;
      border-radius: 8px;
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--hg-text-tertiary);
      background: transparent;
      border: none;
      transition: all 0.15s;
    }
    .sidebar-group-header:hover {
      color: var(--hg-text-secondary);
    }
    .sidebar-group-header.sidebar-group-active {
      color: var(--hg-brand);
    }
    .sidebar-group-header-left {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .sidebar-group-icon {
      font-size: 9px;
      opacity: 0.7;
    }
    .sidebar-group-arrow {
      font-size: 9px;
      transition: transform 0.2s;
      transform: rotate(-90deg);
    }
    .sidebar-group-arrow-open {
      transform: rotate(0deg);
    }
    .sidebar-group-items {
      padding-bottom: 2px;
    }

    /* ============================
       Nav Items
       ============================ */
    .sidebar-item {
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 7px 8px 7px 28px;
      border-radius: 8px;
      font-size: 13px;
      color: #64748b;
      cursor: pointer;
      text-decoration: none;
      transition: all 0.1s;
      font-weight: 400;
    }
    .sidebar-item:hover {
      background: var(--hg-bg-primary);
      color: var(--hg-text-primary);
    }
    .sidebar-item-active {
      background: var(--hg-brand-bg) !important;
      color: var(--hg-text-primary) !important;
      font-weight: 600 !important;
    }
    .sidebar-item-icon {
      font-size: 14px;
      width: 20px;
      text-align: center;
      flex-shrink: 0;
    }
    .sidebar-item-label {
      flex: 1;
      white-space: nowrap;
    }
    .sidebar-badge {
      font-size: 9px;
      padding: 1px 5px;
      border-radius: 4px;
      background: var(--hg-brand-light);
      color: var(--hg-brand);
      font-weight: 700;
    }

    /* ============================
       Bottom / Version
       ============================ */
    .sidebar-bottom {
      padding: 8px;
      border-top: 1px solid var(--hg-border-subtle);
      flex-shrink: 0;
    }
    .sidebar-bottom .sidebar-item {
      padding-left: 8px;
    }
    .sidebar-version {
      padding: 8px 16px 12px;
      font-size: 10px;
      color: var(--hg-text-muted);
      flex-shrink: 0;
    }
  `],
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
