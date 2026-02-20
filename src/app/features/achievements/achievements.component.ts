import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { GamificationService, DailyHealthScore, StreakData, EarnedBadge } from '../../core/services/gamification.service';
import { ScreenService } from '../../core/services/screen.service';
import { SparklineComponent } from '../../shared/components/sparkline/sparkline.component';
import { BADGE_DEFINITIONS, BadgeDefinition, TIER_CONFIG, CATEGORY_CONFIG } from '../../core/data/badge-definitions';

@Component({
  selector: 'app-achievements',
  standalone: true,
  imports: [SparklineComponent, DatePipe],
  template: `
    <div class="space-y-5 animate-fade-in">

      <!-- ============================================ -->
      <!-- Header                                       -->
      <!-- ============================================ -->
      <div>
        <h1 class="font-display text-2xl font-bold text-gray-900 flex items-center gap-2.5">
          <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-md">
            <svg class="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"/>
            </svg>
          </div>
          Achievements
        </h1>
        <p class="text-sm text-gray-500 mt-1 ml-[52px]">Track your streaks, badges & daily health score</p>
      </div>

      <!-- ============================================ -->
      <!-- Top Stats Cards                              -->
      <!-- ============================================ -->
      <div class="grid grid-cols-3 gap-3">

        <!-- Earned -->
        <div class="rounded-2xl p-4 text-center"
             style="background: linear-gradient(135deg, #fef3c7, #fde68a); border: 1px solid #fcd34d;">
          <div class="w-10 h-10 rounded-xl bg-white/70 flex items-center justify-center mx-auto mb-2 shadow-sm">
            <svg class="w-5 h-5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M5 3v4M3 5h4M6 17v4m-2-2h4m5-16l2.286 6.857L21 12l-5.714 2.143L13 21l-2.286-6.857L5 12l5.714-2.143L13 3z"/>
            </svg>
          </div>
          <div class="text-2xl font-extrabold text-amber-800">
            {{ gamification.totalBadges() }}
          </div>
          <div class="text-xs text-amber-700 font-medium mt-0.5">Earned</div>
        </div>

        <!-- Points -->
        <div class="rounded-2xl p-4 text-center"
             style="background: linear-gradient(135deg, #eff6ff, #dbeafe); border: 1px solid #93c5fd;">
          <div class="w-10 h-10 rounded-xl bg-white/70 flex items-center justify-center mx-auto mb-2 shadow-sm">
            <svg class="w-5 h-5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z"/>
            </svg>
          </div>
          <div class="text-2xl font-extrabold text-blue-800">
            {{ todayScore()?.total_score || 0 }}
          </div>
          <div class="text-xs text-blue-700 font-medium mt-0.5">Points</div>
        </div>

        <!-- Locked -->
        <div class="rounded-2xl p-4 text-center"
             style="background: linear-gradient(135deg, #f1f5f9, #e2e8f0); border: 1px solid #cbd5e1;">
          <div class="w-10 h-10 rounded-xl bg-white/70 flex items-center justify-center mx-auto mb-2 shadow-sm">
            <svg class="w-5 h-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
              <path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
            </svg>
          </div>
          <div class="text-2xl font-extrabold text-gray-600">
            {{ totalBadgeCount - gamification.totalBadges() }}
          </div>
          <div class="text-xs text-gray-500 font-medium mt-0.5">Locked</div>
        </div>
      </div>

      <!-- ============================================ -->
      <!-- Level Progress Card                          -->
      <!-- ============================================ -->
      <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
        <div class="flex items-center gap-4">
          <!-- Progress Ring -->
          <div class="relative w-20 h-20 shrink-0">
            <svg class="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
              <circle cx="40" cy="40" r="34" fill="none" stroke="#f1f5f9" stroke-width="6"/>
              <circle cx="40" cy="40" r="34" fill="none" stroke="url(#levelGradient)" stroke-width="6"
                stroke-linecap="round"
                [attr.stroke-dasharray]="2 * 3.14159 * 34"
                [attr.stroke-dashoffset]="2 * 3.14159 * 34 * (1 - (gamification.totalBadges() / totalBadgeCount))"/>
              <defs>
                <linearGradient id="levelGradient" x1="0%" y1="0%" x2="100%" y2="0%">
                  <stop offset="0%" stop-color="#f59e0b"/>
                  <stop offset="100%" stop-color="#ef4444"/>
                </linearGradient>
              </defs>
            </svg>
            <div class="absolute inset-0 flex flex-col items-center justify-center">
              <span class="text-xl font-extrabold text-gray-900">{{ gamification.totalBadges() > 20 ? 5 : gamification.totalBadges() > 12 ? 4 : gamification.totalBadges() > 6 ? 3 : gamification.totalBadges() > 2 ? 2 : 1 }}</span>
              <span class="text-[9px] text-gray-400 font-medium uppercase tracking-wide">Level</span>
            </div>
          </div>
          <!-- Level Info -->
          <div class="flex-1 min-w-0">
            <div class="flex items-center gap-2 mb-1">
              <span class="text-base font-bold text-gray-900">
                {{ gamification.totalBadges() > 20 ? 'Champion' : gamification.totalBadges() > 12 ? 'Expert' : gamification.totalBadges() > 6 ? 'Dedicated' : gamification.totalBadges() > 2 ? 'Beginner' : 'Novice' }}
              </span>
              <span class="text-xs font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-700">
                Lv. {{ gamification.totalBadges() > 20 ? 5 : gamification.totalBadges() > 12 ? 4 : gamification.totalBadges() > 6 ? 3 : gamification.totalBadges() > 2 ? 2 : 1 }}
              </span>
            </div>
            <div class="text-xs text-gray-500 mb-2">
              {{ gamification.totalBadges() }} / {{ totalBadgeCount }} badges earned
            </div>
            <!-- XP Bar -->
            <div class="h-2.5 bg-gray-100 rounded-full overflow-hidden">
              <div class="h-full rounded-full transition-all duration-700"
                style="background: linear-gradient(90deg, #f59e0b, #ef4444);"
                [style.width.%]="(gamification.totalBadges() / totalBadgeCount) * 100">
              </div>
            </div>
            <div class="flex justify-between mt-1">
              <span class="text-[10px] text-gray-400">{{ gamification.totalBadges() }} XP</span>
              <span class="text-[10px] text-gray-400">{{ totalBadgeCount }} XP</span>
            </div>
          </div>
        </div>
      </div>

      <!-- ============================================ -->
      <!-- Score Trend                                  -->
      <!-- ============================================ -->
      @if (scoreHistory().length > 1) {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <div class="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
            <div class="w-8 h-8 rounded-lg bg-blue-50 flex items-center justify-center">
              <svg class="w-4 h-4 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"/>
              </svg>
            </div>
            Score Trend (14 days)
          </div>
          <app-sparkline [data]="scoreSparkline()" [width]="isMobile() ? 280 : 650" [height]="48"
                         color="#3b82f6" [showFill]="true" [strokeWidth]="2" [dotRadius]="2.5"
                         [minValue]="0" [maxValue]="100" />
          <div class="flex justify-between mt-1.5">
            <span class="text-[10px] text-gray-400">{{ scoreHistory()[0]?.date | date:'MMM d' }}</span>
            <span class="text-[10px] text-gray-400">Today</span>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- Score Breakdown                              -->
      <!-- ============================================ -->
      @if (todayScore()) {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <div class="text-sm font-bold text-gray-900 mb-4 flex items-center gap-2">
            <div class="w-8 h-8 rounded-lg bg-purple-50 flex items-center justify-center">
              <svg class="w-4 h-4 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
              </svg>
            </div>
            Today's Breakdown
          </div>

          @for (item of scoreBreakdownItems(); track item.key) {
            <div class="flex items-center gap-3 mb-3">
              <div class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0" style="background-color: color-mix(in srgb, currentColor 10%, transparent);"
                   [style.color]="item.color">
                <span class="text-base">{{ item.icon }}</span>
              </div>
              <span class="text-xs font-medium text-gray-700 w-[80px]">{{ item.label }}</span>
              <div class="flex-1 h-2.5 bg-gray-100 rounded-full overflow-hidden">
                <div [style.width.%]="item.score / item.max * 100"
                     [style.background]="item.color"
                     class="h-full rounded-full transition-all duration-500"></div>
              </div>
              <span class="text-xs font-bold w-[46px] text-right"
                    [style.color]="item.color">
                {{ item.score }}/{{ item.max }}
              </span>
            </div>
          }

          <!-- Detail text -->
          <div class="mt-3 pt-3 border-t border-gray-100">
            @for (item of scoreBreakdownItems(); track item.key) {
              @if (item.detail) {
                <div class="text-[11px] text-gray-400 mb-1">
                  {{ item.icon }} {{ item.detail }}
                </div>
              }
            }
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- Streaks                                      -->
      <!-- ============================================ -->
      <div>
        <div class="text-sm font-bold text-gray-900 mb-3 flex items-center gap-2">
          <div class="w-8 h-8 rounded-lg bg-orange-50 flex items-center justify-center">
            <svg class="w-4 h-4 text-orange-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M17.657 18.657A8 8 0 016.343 7.343S7 9 9 10c0-2 .5-5 2.986-7C14 5 16.09 5.777 17.656 7.343A7.975 7.975 0 0120 13a7.975 7.975 0 01-2.343 5.657z"/>
              <path stroke-linecap="round" stroke-linejoin="round" d="M9.879 16.121A3 3 0 1012.015 11L11 14H9c0 .768.293 1.536.879 2.121z"/>
            </svg>
          </div>
          Streaks
        </div>
        <div class="grid gap-3" [class]="isMobile() ? 'grid-cols-2' : 'grid-cols-3'">
          @for (streak of streakCards(); track streak.type) {
            <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
              <div class="flex items-center gap-2 mb-2">
                <div class="w-9 h-9 rounded-xl flex items-center justify-center"
                     [style.background]="streak.current > 0 ? '#fff7ed' : '#f8fafc'">
                  <span class="text-lg">{{ streak.icon }}</span>
                </div>
                <span class="text-xs font-medium text-gray-600">{{ streak.label }}</span>
              </div>
              <div class="flex items-baseline gap-1.5">
                <span class="text-2xl font-extrabold"
                      [style.color]="streak.current > 0 ? '#f59e0b' : '#cbd5e1'">
                  {{ streak.current }}
                </span>
                <span class="text-xs text-gray-400">days</span>
              </div>
              <div class="text-[11px] text-gray-400 mt-1">
                Best: {{ streak.longest }} days
              </div>
            </div>
          }
        </div>
      </div>

      <!-- ============================================ -->
      <!-- Badge Gallery                                -->
      <!-- ============================================ -->
      <div>
        <div class="flex justify-between items-center mb-3">
          <div class="text-sm font-bold text-gray-900 flex items-center gap-2">
            <div class="w-8 h-8 rounded-lg bg-indigo-50 flex items-center justify-center">
              <svg class="w-4 h-4 text-indigo-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z"/>
              </svg>
            </div>
            Badges
          </div>
          <span class="text-xs font-medium text-gray-400">
            {{ gamification.totalBadges() }} / {{ totalBadgeCount }}
          </span>
        </div>

        <!-- Filter pills -->
        <div class="flex gap-2 overflow-x-auto pb-2 mb-4 no-scrollbar">
          <button (click)="selectedCategory.set(null)"
                  class="px-4 py-2 border-2 rounded-full cursor-pointer text-sm font-medium whitespace-nowrap shrink-0 transition-all"
                  [class]="!selectedCategory() ? 'bg-primary-600 text-white border-primary-600 shadow-sm' : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'"
                  style="min-height: 40px;">
            All ({{ totalBadgeCount }})
          </button>
          @for (cat of badgesByCategory(); track cat.category) {
            <button (click)="selectedCategory.set(cat.category)"
                    class="px-4 py-2 border-2 rounded-full cursor-pointer text-sm font-medium whitespace-nowrap shrink-0 transition-all"
                    [class]="selectedCategory() === cat.category ? 'bg-primary-600 text-white border-primary-600 shadow-sm' : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'"
                    style="min-height: 40px;">
              {{ cat.config?.icon }} {{ cat.config?.label }} ({{ cat.earnedCount }})
            </button>
          }
        </div>

        <!-- Badge cards grouped by category -->
        @for (group of filteredBadges(); track group.category) {
          <div class="mb-5">
            <div class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2.5">
              {{ group.config?.icon }} {{ group.config?.label }}
            </div>
            <div class="grid gap-3" [class]="isMobile() ? 'grid-cols-2' : 'grid-cols-3'">
              @for (badge of group.badges; track badge.id) {
                <div class="rounded-2xl p-4 text-center relative transition-all border-2"
                     [style.opacity]="badge.earned ? '1' : '0.55'"
                     [style.background]="badge.earned ? getTierConfig(badge.tier).bgColor : '#f8fafc'"
                     [style.border-color]="badge.earned ? getTierConfig(badge.tier).borderColor : '#e2e8f0'">

                  <!-- Rarity badge -->
                  @if (badge.earned) {
                    <div class="absolute top-2 right-2 text-[9px] font-bold px-2 py-0.5 rounded-lg uppercase text-white shadow-sm"
                         [style.background]="getTierConfig(badge.tier).color">
                      {{ badge.tier }}
                    </div>
                  }

                  <!-- Icon container -->
                  <div class="w-14 h-14 rounded-2xl flex items-center justify-center mx-auto mb-2.5"
                       [style.background]="badge.earned ? 'rgba(255,255,255,0.7)' : '#f1f5f9'">
                    <span class="text-2xl">
                      {{ badge.earned ? badge.icon : badge.lockedIcon }}
                    </span>
                  </div>
                  <div class="text-sm font-bold text-gray-900">{{ badge.name }}</div>
                  <div class="text-xs text-gray-500 mt-1 leading-relaxed line-clamp-2">{{ badge.description }}</div>
                  @if (badge.earned && badge.earnedAt) {
                    <div class="text-[10px] text-gray-400 mt-2 font-medium">
                      Earned {{ badge.earnedAt | date:'MMM d, yyyy' }}
                    </div>
                  }
                  @if (!badge.earned) {
                    <div class="mt-2.5">
                      <div class="h-1.5 bg-gray-200 rounded-full overflow-hidden">
                        <div class="h-full bg-gray-300 rounded-full" style="width: 0%"></div>
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        }
      </div>

    </div>
  `,
})
export class AchievementsComponent implements OnInit {
  gamification = inject(GamificationService);
  private screen = inject(ScreenService);

  isMobile = this.screen.isMobile;
  todayScore = this.gamification.todayScore;
  scoreHistory = this.gamification.scoreHistory;
  loading = this.gamification.loading;

  totalBadgeCount = BADGE_DEFINITIONS.length;

  selectedCategory = signal<string | null>(null);

  // Badge gallery grouping
  badgesByCategory = computed(() => {
    const earnedIds = new Set(this.gamification.earnedBadges().map(b => b.badge_id));

    const categories = new Map<string, Array<BadgeDefinition & { earned: boolean; earnedAt?: string }>>();

    for (const badge of BADGE_DEFINITIONS) {
      const cat = badge.category;
      if (!categories.has(cat)) categories.set(cat, []);

      const earnedBadge = this.gamification.earnedBadges().find(b => b.badge_id === badge.id);
      categories.get(cat)!.push({
        ...badge,
        earned: earnedIds.has(badge.id),
        earnedAt: earnedBadge?.earned_at,
      });
    }

    return [...categories.entries()].map(([category, badges]) => ({
      category,
      config: CATEGORY_CONFIG[category],
      badges,
      earnedCount: badges.filter(b => b.earned).length,
      totalCount: badges.length,
    }));
  });

  filteredBadges = computed(() => {
    const cat = this.selectedCategory();
    if (!cat) return this.badgesByCategory();
    return this.badgesByCategory().filter(g => g.category === cat);
  });

  scoreSparkline = computed(() => {
    return this.gamification.scoreHistory().map(s => s.total_score);
  });

  streakCards = computed(() => {
    const s = this.gamification.streaks();
    return [
      { type: 'medication', icon: '\u{1F48A}', label: 'Medication', current: s.find(x => x.streak_type === 'medication')?.current_streak || 0, longest: s.find(x => x.streak_type === 'medication')?.longest_streak || 0 },
      { type: 'diary', icon: '\u{1F4DD}', label: 'Diary', current: s.find(x => x.streak_type === 'diary')?.current_streak || 0, longest: s.find(x => x.streak_type === 'diary')?.longest_streak || 0 },
      { type: 'activity', icon: '\u{1F3C3}', label: 'Activity', current: s.find(x => x.streak_type === 'activity')?.current_streak || 0, longest: s.find(x => x.streak_type === 'activity')?.longest_streak || 0 },
      { type: 'checklist', icon: '\u{2611}\u{FE0F}', label: 'Checklist', current: s.find(x => x.streak_type === 'checklist')?.current_streak || 0, longest: s.find(x => x.streak_type === 'checklist')?.longest_streak || 0 },
      { type: 'overall', icon: '\u{26A1}', label: 'Overall', current: s.find(x => x.streak_type === 'overall')?.current_streak || 0, longest: s.find(x => x.streak_type === 'overall')?.longest_streak || 0 },
    ];
  });

  scoreBreakdownItems = computed(() => {
    const s = this.todayScore();
    if (!s) return [];

    return [
      {
        key: 'medication', icon: '\u{1F48A}', label: 'Medication', score: s.medication_score, max: 25, color: '#3b82f6',
        detail: s.details.medication ? `${s.details.medication.taken}/${s.details.medication.total} taken (${s.details.medication.rate}%)` : null,
      },
      {
        key: 'activity', icon: '\u{1F3C3}', label: 'Activity', score: s.activity_score, max: 20, color: '#059669',
        detail: s.details.activity ? `${s.details.activity.steps.toLocaleString()} steps (goal: ${s.details.activity.goal.toLocaleString()})` : null,
      },
      {
        key: 'sleep', icon: '\u{1F634}', label: 'Sleep', score: s.sleep_score, max: 20, color: '#8b5cf6',
        detail: s.details.sleep?.hours ? `${s.details.sleep.hours} hrs (goal: ${s.details.sleep.goal})` : 'No data',
      },
      {
        key: 'diary', icon: '\u{1F4DD}', label: 'Diary', score: s.diary_score, max: 15, color: '#7c3aed',
        detail: s.details.diary ? `${s.details.diary.entries} entries` : null,
      },
      {
        key: 'checklist', icon: '\u{2611}\u{FE0F}', label: 'Checklist', score: s.checklist_score, max: 15, color: '#f59e0b',
        detail: s.details.checklist ? `${s.details.checklist.completed}/${s.details.checklist.total} completed` : null,
      },
      {
        key: 'weight', icon: '\u{2696}\u{FE0F}', label: 'Weight', score: s.weight_score, max: 5, color: '#64748b',
        detail: s.details.weight?.logged_this_week ? 'Logged this week \u{2713}' : 'Not logged this week',
      },
    ];
  });

  getTierConfig(tier: string) {
    return TIER_CONFIG[tier] || TIER_CONFIG['bronze'];
  }

  async ngOnInit(): Promise<void> {
    // Gamification data is already loaded by dashboard/layout init
    // But reload in case user navigated directly
    if (!this.gamification.todayScore()) {
      await this.gamification.initialize();
    }
  }
}
