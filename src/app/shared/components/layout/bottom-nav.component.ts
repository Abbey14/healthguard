import { Component, signal, computed, output, inject } from '@angular/core';
import { Router, RouterLink, RouterLinkActive, NavigationEnd } from '@angular/router';
import { HealthProfileService } from '../../../core/services/health-profile.service';
import { FeatureModulesService, ROUTE_TO_MODULE } from '../../../core/services/feature-modules.service';
import { filter } from 'rxjs/operators';

interface BottomTab {
  id: string;
  label: string;
  emoji: string;
  route?: string;        // Direct navigation (Home)
  subItems?: SubItem[];  // Sub-menu items
}

interface SubItem {
  label: string;
  emoji: string;
  route: string;
  visibleWhen?: 'cycle_tracking_enabled';
}

const TABS: BottomTab[] = [
  {
    id: 'home',
    label: 'Home',
    emoji: '\uD83C\uDFE0',
    route: '/dashboard',
  },
  {
    id: 'data',
    label: 'Data',
    emoji: '\uD83D\uDCCA',
    subItems: [
      { label: 'Samsung Health', emoji: '\u231A', route: '/samsung-health' },
      { label: 'Glucose / CGM', emoji: '\uD83E\uDE78', route: '/glucose' },
      { label: 'Medical Records', emoji: '\uD83D\uDD2C', route: '/records' },
      { label: 'Lifestyle Diary', emoji: '\uD83D\uDCDD', route: '/diary' },
      { label: 'Body Composition', emoji: '\uD83D\uDCCF', route: '/body-composition' },
      { label: 'Screening Tests', emoji: '\uD83D\uDD0D', route: '/screening' },
    ],
  },
  {
    id: 'ai',
    label: 'AI',
    emoji: '\uD83E\uDDE0',
    subItems: [
      { label: 'AI Insights', emoji: '\uD83E\uDDE0', route: '/insights' },
      { label: 'Diagnosis', emoji: '\uD83E\uDE7A', route: '/diagnosis' },
      { label: 'Chat with Doctor', emoji: '\uD83D\uDCAC', route: '/chat' },
      { label: 'Research Radar', emoji: '\uD83D\uDCDA', route: '/research' },
    ],
  },
  {
    id: 'care',
    label: 'Care',
    emoji: '\uD83D\uDC8A',
    subItems: [
      { label: 'Medications', emoji: '\uD83D\uDC8A', route: '/medications' },
      { label: "Women's Health", emoji: '\uD83C\uDF38', route: '/womens-health', visibleWhen: 'cycle_tracking_enabled' },
      { label: 'Medicine Database', emoji: '\uD83D\uDC89', route: '/medicine-database' },
      { label: 'My Routine', emoji: '\uD83D\uDD04', route: '/my-routine' },
      { label: 'Daily Checklist', emoji: '\u2705', route: '/checklist' },
      { label: 'Treatment', emoji: '\uD83C\uDFE5', route: '/treatment' },
    ],
  },
  {
    id: 'me',
    label: 'Me',
    emoji: '\uD83D\uDC64',
    subItems: [
      { label: 'Health Profile', emoji: '\uD83D\uDC64', route: '/profile' },
      { label: 'Achievements', emoji: '\uD83C\uDFC6', route: '/achievements' },
      { label: 'Export Report', emoji: '\uD83D\uDCE4', route: '/export' },
      { label: 'Family Profiles', emoji: '\uD83D\uDC68\u200D\uD83D\uDC69\u200D\uD83D\uDC67', route: '/profiles' },
      { label: 'Settings', emoji: '\u2699\uFE0F', route: '/settings' },
    ],
  },
];

@Component({
  selector: 'app-bottom-nav',
  standalone: true,
  imports: [RouterLink, RouterLinkActive],
  template: `
    <!-- Sub-menu overlay -->
    @if (openSubMenu()) {
      <div class="fixed inset-0 z-[880] bg-black/20" (click)="openSubMenu.set(null)"></div>

      <!-- Sub-menu sheet -->
      <div class="fixed bottom-[56px] left-0 right-0 z-[890] bg-white border-t border-gray-200 rounded-t-2xl shadow-lg pb-[env(safe-area-inset-bottom)] animate-slide-in">
        <div class="px-4 pt-4 pb-3">
          <div class="text-[13px] font-semibold mb-3" style="color: var(--hg-text-primary);">
            {{ getTabLabel(openSubMenu()!) }}
          </div>
          <div class="grid grid-cols-3 gap-2">
            @for (item of getSubItems(openSubMenu()!); track item.route) {
              <a
                [routerLink]="item.route"
                class="flex flex-col items-center gap-1.5 p-3 rounded-xl hover:bg-gray-50 active:bg-gray-100 transition-colors no-underline"
                (click)="openSubMenu.set(null)"
              >
                <span class="text-[20px]">{{ item.emoji }}</span>
                <span class="text-[11px] font-medium text-center leading-tight" style="color: var(--hg-text-secondary);">{{ item.label }}</span>
              </a>
            }
          </div>
        </div>
      </div>
    }

    <!-- Tab Bar -->
    <nav class="fixed bottom-0 left-0 right-0 z-[900] bg-white border-t pb-[env(safe-area-inset-bottom)] lg:hidden"
         style="border-color: var(--hg-border-light);">
      <div class="flex items-stretch justify-around h-[56px]">
        @for (tab of tabs(); track tab.id) {
          @if (tab.route) {
            <!-- Direct nav tab (Home) -->
            <a
              [routerLink]="tab.route"
              class="bottom-tab"
              [class.bottom-tab-active]="isTabActive(tab)"
              (click)="openSubMenu.set(null)"
            >
              <span class="text-[18px]">{{ tab.emoji }}</span>
              <span class="bottom-tab-label" [class.bottom-tab-label-active]="isTabActive(tab)">{{ tab.label }}</span>
            </a>
          } @else {
            <!-- Sub-menu tab -->
            <button
              class="bottom-tab"
              [class.bottom-tab-active]="isTabActive(tab) || openSubMenu() === tab.id"
              (click)="toggleSubMenu(tab.id)"
            >
              <span class="text-[18px]">{{ tab.emoji }}</span>
              <span class="bottom-tab-label" [class.bottom-tab-label-active]="isTabActive(tab) || openSubMenu() === tab.id">{{ tab.label }}</span>
            </button>
          }
        }
      </div>
    </nav>
  `,
  styles: [`
    :host { display: block; }
    .bottom-tab {
      flex: 1;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 2px;
      cursor: pointer;
      color: var(--hg-text-tertiary);
      transition: color 0.15s;
      background: none;
      border: none;
      text-decoration: none;
    }
    .bottom-tab:active {
      background: #f8fafc;
    }
    .bottom-tab-active {
      color: var(--hg-brand) !important;
    }
    .bottom-tab-label {
      font-size: 10px;
      font-weight: 500;
    }
    .bottom-tab-label-active {
      font-weight: 600;
      color: var(--hg-brand);
    }
  `],
})
export class BottomNavComponent {
  moreClicked = output();
  private router = inject(Router);
  private profileService = inject(HealthProfileService);
  private featureModules = inject(FeatureModulesService);

  currentUrl = signal('');
  openSubMenu = signal<string | null>(null);

  /** Dynamically filter sub-items based on feature module states */
  tabs = computed(() => {
    const modules = this.featureModules.modules();
    return TABS.map(tab => {
      if (!tab.subItems) return tab;
      const filtered = tab.subItems.filter(item => {
        const moduleKey = ROUTE_TO_MODULE[item.route];
        if (moduleKey) {
          return modules[moduleKey] ?? true;
        }
        return true;
      });
      return { ...tab, subItems: filtered };
    }).filter(tab => tab.route || (tab.subItems && tab.subItems.length > 0)); // hide empty tabs
  });

  constructor() {
    this.currentUrl.set(this.router.url);
    this.router.events.pipe(
      filter(event => event instanceof NavigationEnd)
    ).subscribe((event: NavigationEnd) => {
      this.currentUrl.set(event.urlAfterRedirects || event.url);
    });
  }

  isTabActive(tab: BottomTab): boolean {
    const url = this.currentUrl();
    if (tab.route) {
      return url.startsWith(tab.route);
    }
    return tab.subItems?.some(item => url.startsWith(item.route)) ?? false;
  }

  toggleSubMenu(tabId: string): void {
    if (this.openSubMenu() === tabId) {
      this.openSubMenu.set(null);
    } else {
      this.openSubMenu.set(tabId);
    }
  }

  getTabLabel(tabId: string): string {
    return this.tabs().find(t => t.id === tabId)?.label ?? '';
  }

  getSubItems(tabId: string): SubItem[] {
    return this.tabs().find(t => t.id === tabId)?.subItems ?? [];
  }
}
