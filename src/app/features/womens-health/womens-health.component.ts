import { Component, signal, computed, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { CycleTrackingService } from '../../core/services/cycle-tracking.service';
import { HealthProfileService } from '../../core/services/health-profile.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  MenstrualCycle, CycleDailyLog, CyclePrediction, CycleStats,
  CalendarDay, CyclePhaseInfo, CyclePhase, FlowIntensity, MoodLevel,
  CYCLE_PHASE_LABELS, CYCLE_PHASE_COLORS, CYCLE_PHASE_EMOJIS,
  FLOW_DISPLAY, MOOD_OPTIONS, SYMPTOM_OPTIONS,
} from '../../core/models/cycle-tracking.model';

@Component({
  selector: 'app-womens-health',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <!-- Page Header with gradient add button -->
    <div class="flex items-center justify-between mb-6 px-1">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">Women's Health</h1>
        <p class="text-sm text-gray-500 mt-1">Your cycle &amp; hormonal health tracker</p>
      </div>
      @if (currentCycle() && !loading()) {
        <button (click)="startNewPeriod()" [disabled]="saving() || isOnPeriod()"
          class="w-11 h-11 rounded-xl flex items-center justify-center text-white shadow-lg transition-all hover:shadow-xl hover:scale-105 active:scale-95 disabled:opacity-40"
          style="background: linear-gradient(135deg, #e11d48, #be123c);">
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
        </button>
      }
    </div>

    <!-- Loading -->
    @if (loading()) {
      <div class="flex flex-col items-center justify-center py-20">
        <div class="w-14 h-14 rounded-2xl flex items-center justify-center mb-4" style="background: linear-gradient(135deg, #fff1f2, #fce7f3);">
          <div class="animate-spin rounded-full h-7 w-7 border-b-2" style="border-color: #e11d48;"></div>
        </div>
        <p class="text-sm text-gray-500 font-medium">Loading your cycle data...</p>
      </div>
    }

    <!-- Onboarding (no cycles yet) -->
    @else if (!currentCycle() && !loading()) {
      <div class="space-y-4 px-1">
        <!-- Onboarding Card -->
        <div class="rounded-2xl border p-8 text-center" style="background: linear-gradient(135deg, #fff1f2, #fce7f3); border-color: #fecdd3;">
          <div class="w-20 h-20 rounded-2xl flex items-center justify-center mx-auto mb-5" style="background: linear-gradient(135deg, #ffe4e6, #fecdd3);">
            <span class="text-4xl">🌸</span>
          </div>
          <h3 class="text-xl font-bold text-gray-900 mb-2">Start Tracking Your Cycle</h3>
          <p class="text-sm text-gray-600 max-w-md mx-auto mb-6 leading-relaxed">
            Log your last period start date to begin. We'll track phases, predict your next period, and help you understand your cycle patterns.
          </p>
          <div class="flex flex-col sm:flex-row items-center justify-center gap-4">
            <div>
              <label class="block text-[10px] text-gray-500 mb-1.5 uppercase font-semibold tracking-wide">Last period started on</label>
              <input type="date" [(ngModel)]="onboardingDate"
                class="px-4 py-3 text-sm border rounded-xl focus:ring-2 focus:outline-none min-h-[44px]"
                style="border-color: #fecdd3; focus:ring-color: #e11d48;">
            </div>
            <button (click)="startFirstPeriod()" [disabled]="!onboardingDate || saving()"
              class="px-6 py-3 text-white text-sm font-semibold rounded-xl transition-all hover:shadow-lg disabled:opacity-50 min-h-[44px]"
              style="background: linear-gradient(135deg, #e11d48, #be123c);">
              @if (saving()) {
                <span class="flex items-center gap-2">
                  <span class="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></span>
                  Starting...
                </span>
              } @else {
                Log Period Start
              }
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Main Content -->
    @else {
      <div class="space-y-4 px-1">

        <!-- ============= STATUS CARD (React-style gradient hero) ============= -->
        <div class="rounded-2xl overflow-hidden shadow-sm" style="border: 1px solid rgba(254,205,211,0.5);">
          <div class="p-6" [style.background]="phaseInfo() ? getPhaseGradient(phaseInfo()!.phase) : 'linear-gradient(135deg, #fff1f2, #fce7f3)'">
            <div class="flex items-start justify-between mb-4">
              <div class="flex items-center gap-3">
                <div class="w-14 h-14 rounded-2xl flex items-center justify-center shadow-sm" style="background: rgba(255,255,255,0.7); backdrop-filter: blur(8px);">
                  <span class="text-2xl">{{ phaseInfo() ? getPhaseEmoji(phaseInfo()!.phase) : '🌸' }}</span>
                </div>
                <div>
                  <h2 class="text-lg font-bold" [style.color]="phaseInfo() ? getPhaseTextColor(phaseInfo()!.phase) : '#881337'">
                    {{ phaseInfo() ? getPhaseLabel(phaseInfo()!.phase) : 'Cycle Active' }}
                  </h2>
                  <p class="text-sm text-gray-600 mt-0.5">
                    Cycle Day {{ phaseInfo()?.cycleDay || '—' }} of ~{{ phaseInfo()?.totalCycleDays || '28' }}
                    @if (isOnPeriod()) { <span class="font-semibold" style="color: #e11d48;"> &middot; Period Day {{ currentPeriodDay() }}</span> }
                  </p>
                </div>
              </div>
              <!-- Period toggle button -->
              @if (isOnPeriod()) {
                <button (click)="endCurrentPeriod()" [disabled]="saving()"
                  class="px-4 py-2 text-xs font-bold rounded-xl transition-all hover:shadow-md min-h-[44px]"
                  style="background: rgba(255,255,255,0.85); color: #e11d48; border: 1px solid #fecdd3; backdrop-filter: blur(4px);">
                  End Period
                </button>
              } @else {
                <button (click)="startNewPeriod()" [disabled]="saving()"
                  class="px-4 py-2 text-xs font-bold rounded-xl text-white transition-all hover:shadow-md min-h-[44px] shadow-sm"
                  style="background: #e11d48;">
                  Log Period
                </button>
              }
            </div>

            <!-- Phase progress bar -->
            <div class="h-2.5 rounded-full overflow-hidden mb-3" style="background: rgba(255,255,255,0.5);">
              <div class="h-full rounded-full transition-all duration-500"
                [style.width.%]="phaseInfo() ? (phaseInfo()!.cycleDay / phaseInfo()!.totalCycleDays) * 100 : 0"
                [style.background]="phaseInfo() ? getPhaseColor(phaseInfo()!.phase) : '#e11d48'">
              </div>
            </div>

            <!-- Quick info row -->
            <div class="flex items-center gap-4 text-xs text-gray-600">
              @if (todayLog()?.flow_intensity) {
                <span class="flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full" style="background: #e11d48;"></span>
                  Flow: <strong>{{ todayLog()!.flow_intensity }}</strong>
                </span>
              }
              @if (todayLog()?.symptoms?.length) {
                <span class="flex items-center gap-1.5">
                  <span class="w-2 h-2 rounded-full" style="background: #f59e0b;"></span>
                  Symptoms: <strong>{{ todayLog()!.symptoms!.length }}</strong>
                </span>
              }
              @if (prediction()) {
                <span class="ml-auto font-medium">
                  Next period: <strong>~{{ formatDateShort(prediction()!.predicted_period_start) }}</strong>
                  <span class="text-gray-400 ml-0.5">({{ Math.round(prediction()!.confidence * 100) }}%)</span>
                </span>
              }
            </div>
          </div>
        </div>

        <!-- ============= KEY DATES (React-style 2-col grid) ============= -->
        <div class="grid grid-cols-2 gap-3">
          <!-- Next Period -->
          <div class="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
            <div class="flex items-center gap-2 mb-2">
              <div class="w-8 h-8 rounded-lg flex items-center justify-center" style="background: #fff1f2;">
                <span class="text-sm">📅</span>
              </div>
              <span class="text-[11px] text-gray-500 font-medium uppercase tracking-wide">Next Period</span>
            </div>
            @if (prediction()) {
              <p class="text-xl font-bold text-gray-900">{{ formatDateShort(prediction()!.predicted_period_start) }}</p>
              <p class="text-[11px] text-gray-400 mt-0.5">{{ Math.round(prediction()!.confidence * 100) }}% confidence</p>
            } @else {
              <p class="text-lg font-bold text-gray-400">--</p>
              <p class="text-[11px] text-gray-400 mt-0.5">Tracking needed</p>
            }
          </div>
          <!-- Cycle Length -->
          <div class="bg-white rounded-2xl border border-gray-100 p-4 shadow-sm">
            <div class="flex items-center gap-2 mb-2">
              <div class="w-8 h-8 rounded-lg flex items-center justify-center" style="background: #f5f3ff;">
                <span class="text-sm">🔄</span>
              </div>
              <span class="text-[11px] text-gray-500 font-medium uppercase tracking-wide">Cycle Length</span>
            </div>
            @if (stats()) {
              <p class="text-xl font-bold" style="color: #7c3aed;">{{ stats()!.avgCycleLength }} days</p>
              <p class="text-[11px] text-gray-400 mt-0.5">Average over {{ stats()!.cyclesTracked }} cycles</p>
            } @else {
              <p class="text-lg font-bold text-gray-400">--</p>
              <p class="text-[11px] text-gray-400 mt-0.5">Tracking needed</p>
            }
          </div>
        </div>

        <!-- ============= CALENDAR ============= -->
        <div class="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
          <!-- Calendar header -->
          <div class="flex items-center justify-between mb-4">
            <button (click)="prevMonth()" class="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-gray-100 transition-colors active:scale-95">
              <svg class="w-4 h-4 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>
            </button>
            <h3 class="text-sm font-bold text-gray-800">{{ calendarTitle() }}</h3>
            <button (click)="nextMonth()" class="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-gray-100 transition-colors active:scale-95">
              <svg class="w-4 h-4 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
            </button>
          </div>

          <!-- Day headers -->
          <div class="grid grid-cols-7 mb-1">
            @for (day of weekDays; track day) {
              <div class="text-center text-[10px] font-semibold text-gray-400 uppercase py-1.5">{{ day }}</div>
            }
          </div>

          <!-- Calendar grid -->
          <div class="grid grid-cols-7 gap-0.5">
            @for (day of calendarDays(); track day.date) {
              <button (click)="selectDay(day)"
                class="relative aspect-square flex flex-col items-center justify-center rounded-xl text-xs transition-all hover:ring-1 min-h-[40px]"
                [class.opacity-30]="!day.isCurrentMonth"
                [class.font-bold]="day.isToday"
                [style.background]="getDayBackground(day)"
                [style.color]="day.isPeriodDay ? 'white' : day.isToday ? '#e11d48' : ''"
                style="hover:ring-color: #fecdd3;">
                <span>{{ day.dayOfMonth }}</span>
                <!-- Dot indicators -->
                @if (day.hasLog || day.isPredictedPeriod) {
                  <div class="flex gap-0.5 mt-0.5">
                    @if (day.isPredictedPeriod && !day.isPeriodDay) {
                      <span class="w-1 h-1 rounded-full" style="background: #fda4af;"></span>
                    }
                    @if (day.symptoms.length > 0) {
                      <span class="w-1 h-1 rounded-full" style="background: #f59e0b;"></span>
                    }
                    @if (day.mood) {
                      <span class="w-1 h-1 rounded-full" style="background: #8b5cf6;"></span>
                    }
                  </div>
                }
              </button>
            }
          </div>

          <!-- Legend (centered, React-style inline flex) -->
          <div class="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 mt-4 pt-3 border-t border-gray-100 text-[11px] text-gray-500">
            <span class="flex items-center gap-1.5"><span class="w-3 h-3 rounded-full" style="background: #e11d48;"></span> Period</span>
            <span class="flex items-center gap-1.5"><span class="w-3 h-3 rounded-full" style="background: #d97706;"></span> Ovulation</span>
            <span class="flex items-center gap-1.5"><span class="w-3 h-3 rounded-full" style="background: #7c3aed;"></span> Luteal</span>
            <span class="flex items-center gap-1.5"><span class="w-3 h-3 rounded-full" style="background: #0284c7;"></span> Follicular</span>
            <span class="flex items-center gap-1.5"><span class="w-3 h-3 rounded-full border" style="background: #fda4af; border-color: #fecdd3;"></span> Predicted</span>
          </div>
        </div>

        <!-- ============= QUICK LOG + STATS ROW ============= -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">

          <!-- Quick Log (Today) -->
          <div class="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
            <div class="flex items-center justify-between mb-4">
              <div class="flex items-center gap-2">
                <div class="w-8 h-8 rounded-lg flex items-center justify-center" style="background: #fff1f2;">
                  <span class="text-sm">📝</span>
                </div>
                <h3 class="text-sm font-bold text-gray-800">Log Today</h3>
              </div>
              <span class="text-[11px] text-gray-400 font-medium">{{ formatDateShort(todayStr) }}</span>
            </div>

            <!-- Flow intensity -->
            <div class="mb-4">
              <label class="block text-[10px] text-gray-500 uppercase font-semibold tracking-wide mb-2">Flow</label>
              <div class="flex gap-2">
                @for (f of flowOptions; track f.value) {
                  <button (click)="logFlow = logFlow === f.value ? null : f.value"
                    class="flex flex-col items-center gap-1 px-3 py-2.5 rounded-xl border transition-all text-[10px] min-h-[44px]"
                    [class]="logFlow === f.value
                      ? 'border-rose-300 bg-rose-50 text-rose-700 font-semibold'
                      : 'border-gray-200 text-gray-500 hover:border-gray-300'">
                    <div class="flex gap-0.5">
                      @for (i of getCircles(f.circles); track i) {
                        <span class="w-2 h-2 rounded-full" [style.background]="logFlow === f.value ? '#e11d48' : '#d1d5db'"></span>
                      }
                    </div>
                    {{ f.label }}
                  </button>
                }
              </div>
            </div>

            <!-- Symptoms -->
            <div class="mb-4">
              <label class="block text-[10px] text-gray-500 uppercase font-semibold tracking-wide mb-2">Symptoms</label>
              <div class="flex flex-wrap gap-2">
                @for (s of symptomOptions; track s.value) {
                  <button (click)="toggleSymptom(s.value)"
                    class="px-3 py-1.5 rounded-full border text-[11px] transition-all min-h-[32px]"
                    [class]="logSymptoms.includes(s.value)
                      ? 'border-rose-300 bg-rose-50 text-rose-700 font-medium'
                      : 'border-gray-200 text-gray-500 hover:border-gray-300'">
                    {{ s.label }}
                  </button>
                }
              </div>
            </div>

            <!-- Mood -->
            <div class="mb-4">
              <label class="block text-[10px] text-gray-500 uppercase font-semibold tracking-wide mb-2">Mood</label>
              <div class="flex gap-2">
                @for (m of moodOptions; track m.value) {
                  <button (click)="logMood = logMood === m.value ? null : m.value"
                    class="flex flex-col items-center gap-0.5 px-3 py-2 rounded-xl border transition-all min-h-[44px]"
                    [class]="logMood === m.value
                      ? 'border-rose-300 bg-rose-50 scale-110 shadow-sm'
                      : 'border-gray-200 hover:border-gray-300'">
                    <span class="text-lg">{{ m.emoji }}</span>
                    <span class="text-[9px] text-gray-500">{{ m.label }}</span>
                  </button>
                }
              </div>
            </div>

            <!-- Energy -->
            <div class="mb-5">
              <label class="block text-[10px] text-gray-500 uppercase font-semibold tracking-wide mb-2">Energy Level</label>
              <div class="flex gap-2">
                @for (i of [1,2,3,4,5]; track i) {
                  <button (click)="logEnergy = logEnergy === i ? null : i"
                    class="w-10 h-10 rounded-full border flex items-center justify-center text-sm transition-all"
                    [class]="logEnergy && i <= logEnergy
                      ? 'border-amber-300 bg-amber-50 text-amber-600 font-bold'
                      : 'border-gray-200 text-gray-400 hover:border-gray-300'">
                    {{ i }}
                  </button>
                }
              </div>
            </div>

            <!-- Save -->
            <button (click)="saveLog()" [disabled]="savingLog()"
              class="w-full py-3 text-white text-sm font-bold rounded-xl transition-all hover:shadow-lg disabled:opacity-50 min-h-[48px]"
              style="background: linear-gradient(135deg, #e11d48, #be123c);">
              @if (savingLog()) {
                <span class="flex items-center justify-center gap-2">
                  <span class="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></span>
                  Saving...
                </span>
              } @else {
                Save Entry
              }
            </button>
          </div>

          <!-- Cycle Stats -->
          <div class="bg-white rounded-2xl border border-gray-100 p-5 shadow-sm">
            <div class="flex items-center gap-2 mb-4">
              <div class="w-8 h-8 rounded-lg flex items-center justify-center" style="background: #f0f9ff;">
                <span class="text-sm">📊</span>
              </div>
              <h3 class="text-sm font-bold text-gray-800">Cycle Stats</h3>
            </div>

            @if (stats()) {
              <div class="space-y-3">
                <div class="flex justify-between items-center py-2.5 border-b border-gray-50">
                  <span class="text-xs text-gray-500">Avg cycle length</span>
                  <span class="text-sm font-bold text-gray-900">{{ stats()!.avgCycleLength }} days</span>
                </div>
                <div class="flex justify-between items-center py-2.5 border-b border-gray-50">
                  <span class="text-xs text-gray-500">Avg period length</span>
                  <span class="text-sm font-bold text-gray-900">{{ stats()!.avgPeriodLength }} days</span>
                </div>
                <div class="flex justify-between items-center py-2.5 border-b border-gray-50">
                  <span class="text-xs text-gray-500">Regularity</span>
                  <span class="text-sm font-bold" [style.color]="stats()!.regularityScore >= 80 ? '#16a34a' : stats()!.regularityScore >= 60 ? '#d97706' : '#dc2626'">
                    {{ stats()!.regularityScore }}%
                  </span>
                </div>
                <div class="flex justify-between items-center py-2.5 border-b border-gray-50">
                  <span class="text-xs text-gray-500">Cycles tracked</span>
                  <span class="text-sm font-bold text-gray-900">{{ stats()!.cyclesTracked }}</span>
                </div>
                @if (stats()!.longestCycle > 0) {
                  <div class="flex justify-between items-center py-2.5 border-b border-gray-50">
                    <span class="text-xs text-gray-500">Longest cycle</span>
                    <span class="text-sm font-medium text-gray-700">{{ stats()!.longestCycle }}d</span>
                  </div>
                  <div class="flex justify-between items-center py-2.5 border-b border-gray-50">
                    <span class="text-xs text-gray-500">Shortest cycle</span>
                    <span class="text-sm font-medium text-gray-700">{{ stats()!.shortestCycle }}d</span>
                  </div>
                }
              </div>
            }

            <!-- History link -->
            <a routerLink="/womens-health/history"
              class="mt-4 flex items-center justify-center gap-1.5 py-3 rounded-xl border text-xs font-bold transition-all hover:bg-rose-50 min-h-[44px]"
              style="border-color: #fecdd3; color: #e11d48;">
              View Full History →
            </a>

            <!-- Perimenopause section -->
            <div class="mt-4 pt-4 border-t border-gray-100">
              <button (click)="showPerimenopause = !showPerimenopause" class="flex items-center gap-2 text-xs font-bold text-gray-700 w-full min-h-[44px]">
                <svg class="w-3.5 h-3.5 transition-transform" [class.rotate-90]="showPerimenopause" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
                Perimenopause Tracker
              </button>
              @if (showPerimenopause) {
                <div class="mt-3 p-4 rounded-xl" style="background: #fff1f2;">
                  @if (latestAssessment()) {
                    <p class="text-xs text-gray-600 mb-1">
                      Last assessment: <strong>{{ formatDateShort(latestAssessment()!.assessment_date) }}</strong>
                    </p>
                    <p class="text-xs text-gray-600 mb-3">
                      Stage: <strong>{{ latestAssessment()!.estimated_stage || 'Not assessed' }}</strong>
                    </p>
                  } @else {
                    <p class="text-xs text-gray-500 mb-3">No assessments yet.</p>
                  }
                  <a routerLink="/womens-health/perimenopause"
                    class="inline-flex items-center gap-1 px-4 py-2 text-[11px] font-bold rounded-xl text-white transition-all hover:shadow-md min-h-[40px]"
                    style="background: linear-gradient(135deg, #e11d48, #be123c);">
                    Take Monthly Assessment →
                  </a>
                </div>
              }
            </div>
          </div>
        </div>

        <!-- ============= CYCLE INSIGHT CARD (React-style gradient) ============= -->
        @if (stats() && phaseInfo()) {
          <div class="rounded-2xl overflow-hidden shadow-sm" style="background: linear-gradient(135deg, #fdf2f8, #fce7f3, #fff1f2);">
            <div class="p-5">
              <div class="flex items-center gap-2 mb-3">
                <div class="w-8 h-8 rounded-lg flex items-center justify-center" style="background: rgba(255,255,255,0.7);">
                  <span class="text-sm">💡</span>
                </div>
                <h3 class="text-sm font-bold" style="color: #881337;">Cycle Insight</h3>
              </div>
              <p class="text-sm leading-relaxed" style="color: #4a0519;">
                @if (phaseInfo()!.phase === 'menstrual') {
                  You're in your menstrual phase. Focus on rest and recovery. Iron-rich foods can help replenish what's lost during your period. Listen to your body and prioritize gentle movement.
                } @else if (phaseInfo()!.phase === 'follicular') {
                  Your follicular phase is a great time for new starts. Rising estrogen boosts energy and creativity. This is an ideal window for challenging workouts and strategic planning.
                } @else if (phaseInfo()!.phase === 'ovulation') {
                  You're in your ovulation phase with peak energy levels. Communication skills are heightened. Great time for important meetings, social events, and high-intensity exercise.
                } @else {
                  You're in your luteal phase. Progesterone is rising, which may affect mood and energy. Focus on nutrient-dense meals, stress management, and allow extra time for sleep.
                }
              </p>
              @if (stats()!.regularityScore >= 70) {
                <div class="flex items-center gap-2 mt-3 px-3 py-2 rounded-lg" style="background: rgba(255,255,255,0.5);">
                  <span class="text-xs">&#10003;</span>
                  <span class="text-xs font-medium" style="color: #881337;">Your cycle regularity is {{ stats()!.regularityScore }}% &mdash; that's {{ stats()!.regularityScore >= 85 ? 'excellent' : 'good' }}!</span>
                </div>
              }
            </div>
          </div>
        }

      </div>
    }
  `,
  styles: [`
    :host { display: block; padding: 24px; max-width: 900px; margin: 0 auto; }
  `],
})
export class WomensHealthComponent implements OnInit {
  // State
  loading = signal(true);
  saving = signal(false);
  savingLog = signal(false);

  // Data
  currentCycle = signal<MenstrualCycle | null>(null);
  phaseInfo = signal<CyclePhaseInfo | null>(null);
  prediction = signal<CyclePrediction | null>(null);
  stats = signal<CycleStats | null>(null);
  todayLog = signal<CycleDailyLog | null>(null);
  calendarDays = signal<CalendarDay[]>([]);
  latestAssessment = signal<any>(null);

  // Calendar
  calendarYear = signal(new Date().getFullYear());
  calendarMonth = signal(new Date().getMonth() + 1);
  calendarTitle = computed(() => {
    const d = new Date(this.calendarYear(), this.calendarMonth() - 1, 1);
    return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  });

  // Log form state
  logFlow: FlowIntensity | null = null;
  logSymptoms: string[] = [];
  logMood: MoodLevel | null = null;
  logEnergy: number | null = null;

  // Onboarding
  onboardingDate = '';

  // UI toggles
  showPerimenopause = false;

  // Constants
  Math = Math;
  weekDays = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  flowOptions = FLOW_DISPLAY;
  moodOptions = MOOD_OPTIONS;
  symptomOptions = SYMPTOM_OPTIONS;
  todayStr = new Date().toISOString().split('T')[0];

  constructor(
    private cycleService: CycleTrackingService,
    private healthProfileService: HealthProfileService,
    private notifications: NotificationService,
  ) {}

  async ngOnInit(): Promise<void> {
    await this.loadData();
  }

  async loadData(): Promise<void> {
    this.loading.set(true);
    try {
      const [cycle, statsData, predData, todayData, assessData] = await Promise.all([
        this.cycleService.getCurrentCycle(),
        this.cycleService.getCycleStats(),
        this.cycleService.predictNextPeriod(),
        this.cycleService.getDailyLog(this.todayStr),
        this.cycleService.getLatestAssessment(),
      ]);

      this.currentCycle.set(cycle);
      this.stats.set(statsData);
      this.prediction.set(predData);
      this.todayLog.set(todayData);
      this.latestAssessment.set(assessData);

      // Calculate current phase
      if (cycle) {
        const info = await this.cycleService.calculateCyclePhase(this.todayStr);
        this.phaseInfo.set(info);
      }

      // Pre-fill log form from existing entry
      if (todayData) {
        this.logFlow = todayData.flow_intensity as FlowIntensity || null;
        this.logSymptoms = (todayData.symptoms as string[]) || [];
        this.logMood = todayData.mood as MoodLevel || null;
        this.logEnergy = todayData.energy_level ?? null;
      }

      // Load calendar
      await this.loadCalendar();
    } catch (err) {
      console.error('[WomensHealth] loadData error:', err);
    } finally {
      this.loading.set(false);
    }
  }

  async loadCalendar(): Promise<void> {
    try {
      const days = await this.cycleService.getMonthData(this.calendarYear(), this.calendarMonth());
      this.calendarDays.set(days);
    } catch (err) {
      console.error('[WomensHealth] loadCalendar error:', err);
    }
  }

  // ============================
  // Period Actions
  // ============================

  async startFirstPeriod(): Promise<void> {
    if (!this.onboardingDate) return;
    this.saving.set(true);
    try {
      await this.cycleService.startPeriod(this.onboardingDate);
      this.notifications.success('Period logged! Your cycle tracking has started.');
      await this.loadData();
    } catch (err) {
      console.error('[WomensHealth] startFirstPeriod error:', err);
      this.notifications.error('Failed to log period');
    } finally {
      this.saving.set(false);
    }
  }

  async startNewPeriod(): Promise<void> {
    this.saving.set(true);
    try {
      await this.cycleService.startPeriod(this.todayStr);
      this.notifications.success('Period started');
      await this.loadData();
    } catch (err) {
      console.error('[WomensHealth] startNewPeriod error:', err);
      this.notifications.error('Failed to start period');
    } finally {
      this.saving.set(false);
    }
  }

  async endCurrentPeriod(): Promise<void> {
    this.saving.set(true);
    try {
      await this.cycleService.endPeriod(this.todayStr);
      this.notifications.success('Period ended');
      await this.loadData();
    } catch (err) {
      console.error('[WomensHealth] endCurrentPeriod error:', err);
      this.notifications.error('Failed to end period');
    } finally {
      this.saving.set(false);
    }
  }

  // ============================
  // Daily Log
  // ============================

  async saveLog(): Promise<void> {
    this.savingLog.set(true);
    try {
      await this.cycleService.logDailyEntry(this.todayStr, {
        is_period_day: this.isOnPeriod(),
        flow_intensity: this.logFlow,
        symptoms: this.logSymptoms,
        mood: this.logMood,
        energy_level: this.logEnergy,
      });
      this.notifications.success('Entry saved');
      const updated = await this.cycleService.getDailyLog(this.todayStr);
      this.todayLog.set(updated);
    } catch (err) {
      console.error('[WomensHealth] saveLog error:', err);
      this.notifications.error('Failed to save entry');
    } finally {
      this.savingLog.set(false);
    }
  }

  toggleSymptom(symptom: string): void {
    const idx = this.logSymptoms.indexOf(symptom);
    if (idx >= 0) {
      this.logSymptoms = this.logSymptoms.filter(s => s !== symptom);
    } else {
      this.logSymptoms = [...this.logSymptoms, symptom];
    }
  }

  // ============================
  // Calendar Navigation
  // ============================

  prevMonth(): void {
    let m = this.calendarMonth() - 1;
    let y = this.calendarYear();
    if (m < 1) { m = 12; y--; }
    this.calendarMonth.set(m);
    this.calendarYear.set(y);
    this.loadCalendar();
  }

  nextMonth(): void {
    let m = this.calendarMonth() + 1;
    let y = this.calendarYear();
    if (m > 12) { m = 1; y++; }
    this.calendarMonth.set(m);
    this.calendarYear.set(y);
    this.loadCalendar();
  }

  selectDay(day: CalendarDay): void {
    // Could open a detail view — for now just load the log for that day
    // TODO: implement day detail modal
  }

  // ============================
  // Helper / Display
  // ============================

  isOnPeriod(): boolean {
    const cycle = this.currentCycle();
    if (!cycle || cycle.period_end) return false;
    // Period is ongoing if no end date set
    return true;
  }

  currentPeriodDay(): number {
    const cycle = this.currentCycle();
    if (!cycle) return 0;
    return this.cycleService.daysBetween(cycle.period_start, this.todayStr) + 1;
  }

  getPhaseLabel(phase: CyclePhase): string { return CYCLE_PHASE_LABELS[phase]; }
  getPhaseEmoji(phase: CyclePhase): string { return CYCLE_PHASE_EMOJIS[phase]; }
  getPhaseColor(phase: CyclePhase): string { return CYCLE_PHASE_COLORS[phase].dot; }
  getPhaseTextColor(phase: CyclePhase): string {
    const colors: Record<CyclePhase, string> = { menstrual: '#881337', follicular: '#075985', ovulation: '#92400e', luteal: '#4c1d95' };
    return colors[phase];
  }
  getPhaseGradient(phase: CyclePhase): string {
    const grads: Record<CyclePhase, string> = {
      menstrual:  'linear-gradient(135deg, #fff1f2, #fce7f3)',
      follicular: 'linear-gradient(135deg, #f0f9ff, #e0f2fe)',
      ovulation:  'linear-gradient(135deg, #fffbeb, #fef3c7)',
      luteal:     'linear-gradient(135deg, #f5f3ff, #ede9fe)',
    };
    return grads[phase];
  }

  getDayBackground(day: CalendarDay): string {
    if (day.isPeriodDay) return '#e11d48';
    if (day.isPredictedPeriod) return '#fecdd3';
    if (day.cyclePhase === 'ovulation') return '#fef3c7';
    if (day.cyclePhase === 'luteal') return '#f5f3ff';
    if (day.cyclePhase === 'follicular') return '#f0f9ff';
    if (day.isToday) return '#fff1f2';
    return 'transparent';
  }

  formatDateShort(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }

  getCircles(count: number): number[] {
    return Array.from({ length: count }, (_, i) => i);
  }
}
