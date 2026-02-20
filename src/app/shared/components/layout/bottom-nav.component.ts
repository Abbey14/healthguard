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

// React bottom nav: 5 tabs — Home, Records, Chat, Diary, Me
// "Me" opens a sub-menu for profile/settings/achievements etc.
const TABS: BottomTab[] = [
  {
    id: 'home',
    label: 'Home',
    emoji: '🏠',
    route: '/dashboard',
  },
  {
    id: 'records',
    label: 'Records',
    emoji: '📋',
    route: '/records',
  },
  {
    id: 'chat',
    label: 'Chat',
    emoji: '💬',
    route: '/chat',
  },
  {
    id: 'diary',
    label: 'Diary',
    emoji: '📖',
    route: '/diary',
  },
  {
    id: 'me',
    label: 'Me',
    emoji: '👤',
    subItems: [
      { label: 'Health Profile', emoji: '👤', route: '/profile' },
      { label: 'AI Insights', emoji: '🧠', route: '/insights' },
      { label: 'Medications', emoji: '💊', route: '/medications' },
      { label: 'Diagnosis', emoji: '🩺', route: '/diagnosis' },
      { label: 'Treatment', emoji: '🏥', route: '/treatment' },
      { label: 'Daily Checklist', emoji: '✅', route: '/checklist' },
      { label: 'My Routine', emoji: '🔄', route: '/my-routine' },
      { label: 'Achievements', emoji: '🏆', route: '/achievements' },
      { label: 'Family Profiles', emoji: '👨‍👩‍👧', route: '/profiles' },
      { label: "Women's Health", emoji: '🌸', route: '/womens-health', visibleWhen: 'cycle_tracking_enabled' },
      { label: 'Settings', emoji: '⚙️', route: '/settings' },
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
      <div class="fixed inset-0 z-[880] bg-black/20 backdrop-blur-sm" (click)="openSubMenu.set(null)"></div>

      <!-- Sub-menu sheet (glass style) -->
      <div class="fixed bottom-16 left-0 right-0 z-[890] glass rounded-t-2xl shadow-lg safe-bottom animate-slide-in">
        <div class="px-4 pt-4 pb-3">
          <div class="text-[13px] font-semibold mb-3 text-gray-900">
            {{ getTabLabel(openSubMenu()!) }}
          </div>
          <div class="grid grid-cols-3 gap-2">
            @for (item of getSubItems(openSubMenu()!); track item.route) {
              <a
                [routerLink]="item.route"
                class="flex flex-col items-center gap-1.5 p-3 rounded-xl hover:bg-white/60 active:bg-white/80 transition-colors no-underline"
                (click)="openSubMenu.set(null)"
              >
                <span class="text-[20px]">{{ item.emoji }}</span>
                <span class="text-[11px] font-medium text-center leading-tight text-gray-600">{{ item.label }}</span>
              </a>
            }
          </div>
        </div>
      </div>
    }

    <!-- Tab Bar (React: glass, h-16, lg:hidden) -->
    <nav class="fixed bottom-0 left-0 right-0 z-[900] lg:hidden">
      <div class="glass safe-bottom">
        <div class="flex items-center justify-around h-16">
          @for (tab of tabs(); track tab.id) {
            @if (tab.route) {
              <!-- Direct nav tab (Home, Records, Chat, Diary) -->
              <a
                [routerLink]="tab.route"
                class="relative flex flex-col items-center justify-center gap-0.5 w-16 py-2 transition-colors duration-200 no-underline"
                [class]="isTabActive(tab) ? 'text-primary-600' : 'text-gray-400'"
                (click)="openSubMenu.set(null)"
              >
                @if (isTabActive(tab)) {
                  <div class="absolute -top-0.5 w-8 h-1 rounded-full gradient-primary"></div>
                }
                <span class="text-[18px] w-5 h-5 flex items-center justify-center">{{ tab.emoji }}</span>
                <span class="text-[10px] font-medium">{{ tab.label }}</span>
              </a>
            } @else {
              <!-- Sub-menu tab (Me) -->
              <button
                class="relative flex flex-col items-center justify-center gap-0.5 w-16 py-2 transition-colors duration-200 bg-transparent border-none cursor-pointer"
                [class]="(isTabActive(tab) || openSubMenu() === tab.id) ? 'text-primary-600' : 'text-gray-400'"
                (click)="toggleSubMenu(tab.id)"
              >
                @if (isTabActive(tab) && !openSubMenu()) {
                  <div class="absolute -top-0.5 w-8 h-1 rounded-full gradient-primary"></div>
                }
                <span class="text-[18px] w-5 h-5 flex items-center justify-center">{{ tab.emoji }}</span>
                <span class="text-[10px] font-medium">{{ tab.label }}</span>
              </button>
            }
          }
        </div>
      </div>
    </nav>
  `,
  styles: [`
    :host { display: block; }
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
