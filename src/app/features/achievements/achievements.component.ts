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
        <h1 class="text-xl font-bold text-gray-900">\u{1F3C6} Achievements</h1>
        <p class="text-xs text-gray-500 mt-0.5">Streaks, badges & daily health score</p>
      </div>

      <!-- ============================================ -->
      <!-- Top Stats Cards                              -->
      <!-- ============================================ -->
      <div class="grid gap-3" [class]="isMobile() ? 'grid-cols-2' : 'grid-cols-3'">

        <!-- Today's Score -->
        <div class="rounded-xl p-4 text-center"
             style="background: linear-gradient(135deg, #eff6ff, #dbeafe); border: 1px solid #93c5fd;">
          <div class="text-xs text-blue-600 mb-1">Today's Score</div>
          <div class="text-3xl font-extrabold text-blue-800">
            {{ todayScore()?.total_score || 0 }}
          </div>
          <div class="text-[11px] text-gray-500">/100</div>
        </div>

        <!-- Best Streak -->
        <div class="rounded-xl p-4 text-center"
             style="background: linear-gradient(135deg, #fff7ed, #fed7aa); border: 1px solid #fdba74;">
          <div class="text-xs text-orange-600 mb-1">Best Streak</div>
          <div class="text-3xl font-extrabold text-orange-800">
            {{ gamification.primaryStreak()?.current_streak || 0 }}
          </div>
          <div class="text-[11px] text-gray-500">
            \u{1F525} {{ gamification.primaryStreak()?.streak_type || 'none' }}
          </div>
        </div>

        <!-- Badges Earned -->
        <div class="rounded-xl p-4 text-center"
             [class]="isMobile() ? 'col-span-2' : ''"
             style="background: linear-gradient(135deg, #f5f3ff, #ddd6fe); border: 1px solid #c4b5fd;">
          <div class="text-xs text-purple-600 mb-1">Badges</div>
          <div class="text-3xl font-extrabold text-purple-800">
            {{ gamification.totalBadges() }}
          </div>
          <div class="text-[11px] text-gray-500">/ {{ totalBadgeCount }}</div>
        </div>
      </div>

      <!-- ============================================ -->
      <!-- Score Trend                                  -->
      <!-- ============================================ -->
      @if (scoreHistory().length > 1) {
        <div class="card p-4">
          <div class="text-sm font-semibold mb-3">\u{1F4C8} Score Trend (14 days)</div>
          <app-sparkline [data]="scoreSparkline()" [width]="isMobile() ? 280 : 650" [height]="48"
                         color="#3b82f6" [showFill]="true" [strokeWidth]="2" [dotRadius]="2.5"
                         [minValue]="0" [maxValue]="100" />
          <div class="flex justify-between mt-1">
            <span class="text-[10px] text-gray-400">{{ scoreHistory()[0]?.date | date:'MMM d' }}</span>
            <span class="text-[10px] text-gray-400">Today</span>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- Score Breakdown                              -->
      <!-- ============================================ -->
      @if (todayScore()) {
        <div class="card p-4">
          <div class="text-sm font-semibold mb-3">\u{1F4CA} Today's Breakdown</div>

          @for (item of scoreBreakdownItems(); track item.key) {
            <div class="flex items-center gap-2.5 mb-2.5">
              <span class="text-base w-6 text-center">{{ item.icon }}</span>
              <span class="text-xs text-gray-600 w-[80px]">{{ item.label }}</span>
              <div class="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                <div [style.width.%]="item.score / item.max * 100"
                     [style.background]="item.color"
                     class="h-full rounded-full transition-all duration-500"></div>
              </div>
              <span class="text-xs font-semibold w-[46px] text-right"
                    [style.color]="item.color">
                {{ item.score }}/{{ item.max }}
              </span>
            </div>
          }

          <!-- Detail text -->
          <div class="mt-2 pt-2 border-t border-gray-100">
            @for (item of scoreBreakdownItems(); track item.key) {
              @if (item.detail) {
                <div class="text-[11px] text-gray-400 mb-0.5">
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
        <div class="text-sm font-semibold mb-3">\u{1F525} Streaks</div>
        <div class="grid gap-2.5" [class]="isMobile() ? 'grid-cols-2' : 'grid-cols-3'">
          @for (streak of streakCards(); track streak.type) {
            <div class="card p-3.5">
              <div class="flex items-center gap-1.5 mb-1.5">
                <span class="text-lg">{{ streak.icon }}</span>
                <span class="text-xs text-gray-500">{{ streak.label }}</span>
              </div>
              <div class="flex items-baseline gap-1">
                <span class="text-2xl font-extrabold"
                      [style.color]="streak.current > 0 ? '#f59e0b' : '#cbd5e1'">
                  {{ streak.current }}
                </span>
                @if (streak.current > 0) {
                  <span class="text-sm">\u{1F525}</span>
                }
              </div>
              <div class="text-[11px] text-gray-400 mt-0.5">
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
          <span class="text-sm font-semibold">\u{1F3C5} Badges</span>
          <span class="text-xs text-gray-500">
            {{ gamification.totalBadges() }} / {{ totalBadgeCount }} earned
          </span>
        </div>

        <!-- Category filter chips -->
        <div class="flex gap-1.5 overflow-x-auto pb-2 mb-3 no-scrollbar">
          <button (click)="selectedCategory.set(null)"
                  class="px-3 py-1.5 border rounded-full cursor-pointer text-xs whitespace-nowrap shrink-0 transition-colors"
                  [class]="!selectedCategory() ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'">
            All
          </button>
          @for (cat of badgesByCategory(); track cat.category) {
            <button (click)="selectedCategory.set(cat.category)"
                    class="px-3 py-1.5 border rounded-full cursor-pointer text-xs whitespace-nowrap shrink-0 transition-colors"
                    [class]="selectedCategory() === cat.category ? 'bg-primary-600 text-white border-primary-600' : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'">
              {{ cat.config?.icon }} {{ cat.config?.label }} ({{ cat.earnedCount }}/{{ cat.totalCount }})
            </button>
          }
        </div>

        <!-- Badge cards grouped by category -->
        @for (group of filteredBadges(); track group.category) {
          <div class="mb-4">
            <div class="text-xs font-medium text-gray-500 mb-2">
              {{ group.config?.icon }} {{ group.config?.label }}
            </div>
            <div class="grid gap-2" [class]="isMobile() ? 'grid-cols-2' : 'grid-cols-3'">
              @for (badge of group.badges; track badge.id) {
                <div class="border rounded-xl p-3 text-center relative transition-all"
                     [style.opacity]="badge.earned ? '1' : '0.5'"
                     [style.background]="badge.earned ? getTierConfig(badge.tier).bgColor : '#f8fafc'"
                     [style.border-color]="badge.earned ? getTierConfig(badge.tier).borderColor : '#e2e8f0'">

                  <!-- Tier indicator -->
                  @if (badge.earned) {
                    <div class="absolute top-1.5 right-1.5 text-[8px] font-bold px-1.5 py-px rounded-md uppercase text-white"
                         [style.background]="getTierConfig(badge.tier).color">
                      {{ badge.tier }}
                    </div>
                  }

                  <div class="text-2xl mb-1.5">
                    {{ badge.earned ? badge.icon : badge.lockedIcon }}
                  </div>
                  <div class="text-xs font-semibold text-gray-900">{{ badge.name }}</div>
                  <div class="text-[11px] text-gray-500 mt-0.5">{{ badge.description }}</div>
                  @if (badge.earned && badge.earnedAt) {
                    <div class="text-[10px] text-gray-400 mt-1">
                      Earned {{ badge.earnedAt | date:'MMM d, yyyy' }}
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
