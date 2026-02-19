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
    <!-- Page Header -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">Women's Health</h1>
        <p class="text-xs sm:text-sm text-gray-500 mt-1">Your cycle &amp; hormonal health tracker</p>
      </div>
    </div>

    <!-- Loading -->
    @if (loading()) {
      <div class="flex items-center justify-center py-20">
        <div class="animate-spin rounded-full h-8 w-8 border-b-2" style="border-color: #e11d48;"></div>
      </div>
    }

    <!-- Onboarding (no cycles yet) -->
    @else if (!currentCycle() && !loading()) {
      <div class="space-y-4">
        <!-- Onboarding Card -->
        <div class="rounded-2xl border p-8 text-center" style="background: linear-gradient(135deg, #fff1f2, #fce7f3); border-color: #fecdd3;">
          <div class="w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4" style="background: #ffe4e6;">
            <span class="text-3xl">🌸</span>
          </div>
          <h3 class="text-lg font-bold text-gray-900 mb-2">Start Tracking Your Cycle</h3>
          <p class="text-sm text-gray-600 max-w-md mx-auto mb-6">
            Log your last period start date to begin. We'll track phases, predict your next period, and help you understand your cycle patterns.
          </p>
          <div class="flex flex-col sm:flex-row items-center justify-center gap-3">
            <div>
              <label class="block text-[10px] text-gray-500 mb-1 uppercase font-medium">Last period started on</label>
              <input type="date" [(ngModel)]="onboardingDate"
                class="px-4 py-2.5 text-sm border rounded-xl focus:ring-2 focus:outline-none"
                style="border-color: #fecdd3; focus:ring-color: #e11d48;">
            </div>
            <button (click)="startFirstPeriod()" [disabled]="!onboardingDate || saving()"
              class="px-6 py-2.5 text-white text-sm font-semibold rounded-xl transition-all hover:shadow-lg disabled:opacity-50"
              style="background: linear-gradient(135deg, #e11d48, #be123c);">
              @if (saving()) {
                <span class="flex items-center gap-2">
                  <span class="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></span>
                  Starting...
                </span>
              } @else {
                🔴 Log Period Start
              }
            </button>
          </div>
        </div>
      </div>
    }

    <!-- Main Content -->
    @else {
      <div class="space-y-4">

        <!-- ============= STATUS CARD ============= -->
        <div class="rounded-2xl border overflow-hidden" style="border-color: #fecdd3;">
          <div class="p-5" [style.background]="phaseInfo() ? getPhaseGradient(phaseInfo()!.phase) : 'linear-gradient(135deg, #fff1f2, #fce7f3)'">
            <div class="flex items-start justify-between mb-3">
              <div>
                <div class="flex items-center gap-2 mb-1">
                  <span class="text-lg">{{ phaseInfo() ? getPhaseEmoji(phaseInfo()!.phase) : '🌸' }}</span>
                  <span class="text-sm font-bold" [style.color]="phaseInfo() ? getPhaseTextColor(phaseInfo()!.phase) : '#881337'">
                    {{ phaseInfo() ? getPhaseLabel(phaseInfo()!.phase) : 'Cycle Active' }}
                    @if (isOnPeriod()) { — Day {{ currentPeriodDay() }} }
                  </span>
                </div>
                <p class="text-xs text-gray-600">
                  Cycle Day {{ phaseInfo()?.cycleDay || '—' }} of ~{{ phaseInfo()?.totalCycleDays || '28' }}
                </p>
              </div>
              <!-- Period toggle button -->
              @if (isOnPeriod()) {
                <button (click)="endCurrentPeriod()" [disabled]="saving()"
                  class="px-3 py-1.5 text-xs font-semibold rounded-lg transition-all hover:shadow-md"
                  style="background: white; color: #e11d48; border: 1px solid #fecdd3;">
                  End Period
                </button>
              } @else {
                <button (click)="startNewPeriod()" [disabled]="saving()"
                  class="px-3 py-1.5 text-xs font-semibold rounded-lg text-white transition-all hover:shadow-md"
                  style="background: #e11d48;">
                  🔴 Log Period
                </button>
              }
            </div>

            <!-- Phase progress bar -->
            <div class="h-2 rounded-full overflow-hidden bg-white/50 mb-2">
              <div class="h-full rounded-full transition-all duration-500"
                [style.width.%]="phaseInfo() ? (phaseInfo()!.cycleDay / phaseInfo()!.totalCycleDays) * 100 : 0"
                [style.background]="phaseInfo() ? getPhaseColor(phaseInfo()!.phase) : '#e11d48'">
              </div>
            </div>

            <!-- Quick info row -->
            <div class="flex items-center gap-4 text-xs text-gray-600">
              @if (todayLog()?.flow_intensity) {
                <span>Flow: <strong>{{ todayLog()!.flow_intensity }}</strong></span>
              }
              @if (todayLog()?.symptoms?.length) {
                <span>Symptoms: <strong>{{ todayLog()!.symptoms!.length }}</strong></span>
              }
              @if (prediction()) {
                <span class="ml-auto">
                  Next period: <strong>~{{ formatDateShort(prediction()!.predicted_period_start) }}</strong>
                  <span class="text-gray-400">({{ Math.round(prediction()!.confidence * 100) }}%)</span>
                </span>
              }
            </div>
          </div>
        </div>

        <!-- ============= CALENDAR ============= -->
        <div class="bg-white rounded-2xl border border-gray-100 p-5">
          <!-- Calendar header -->
          <div class="flex items-center justify-between mb-4">
            <button (click)="prevMonth()" class="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 transition-colors">
              <svg class="w-4 h-4 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>
            </button>
            <h3 class="text-sm font-bold text-gray-800">{{ calendarTitle() }}</h3>
            <button (click)="nextMonth()" class="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-gray-100 transition-colors">
              <svg class="w-4 h-4 text-gray-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
            </button>
          </div>

          <!-- Day headers -->
          <div class="grid grid-cols-7 mb-1">
            @for (day of weekDays; track day) {
              <div class="text-center text-[10px] font-medium text-gray-400 uppercase py-1">{{ day }}</div>
            }
          </div>

          <!-- Calendar grid -->
          <div class="grid grid-cols-7 gap-px">
            @for (day of calendarDays(); track day.date) {
              <button (click)="selectDay(day)"
                class="relative aspect-square flex flex-col items-center justify-center rounded-lg text-xs transition-all hover:ring-1"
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

          <!-- Legend -->
          <div class="flex flex-wrap items-center gap-3 mt-3 pt-3 border-t border-gray-50 text-[10px] text-gray-500">
            <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full" style="background: #e11d48;"></span> Period</span>
            <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full" style="background: #d97706;"></span> Ovulation</span>
            <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full" style="background: #7c3aed;"></span> Luteal</span>
            <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full" style="background: #0284c7;"></span> Follicular</span>
            <span class="flex items-center gap-1"><span class="w-2.5 h-2.5 rounded-full border" style="background: #fda4af; border-color: #fecdd3;"></span> Predicted</span>
          </div>
        </div>

        <!-- ============= QUICK LOG + STATS ROW ============= -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">

          <!-- Quick Log (Today) -->
          <div class="bg-white rounded-2xl border border-gray-100 p-5">
            <div class="flex items-center justify-between mb-4">
              <h3 class="text-sm font-bold text-gray-800">Log Today</h3>
              <span class="text-[10px] text-gray-400">{{ formatDateShort(todayStr) }}</span>
            </div>

            <!-- Flow intensity -->
            <div class="mb-4">
              <label class="block text-[10px] text-gray-500 uppercase font-medium mb-2">Flow</label>
              <div class="flex gap-2">
                @for (f of flowOptions; track f.value) {
                  <button (click)="logFlow = logFlow === f.value ? null : f.value"
                    class="flex flex-col items-center gap-1 px-3 py-2 rounded-xl border transition-all text-[10px]"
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
              <label class="block text-[10px] text-gray-500 uppercase font-medium mb-2">Symptoms</label>
              <div class="flex flex-wrap gap-1.5">
                @for (s of symptomOptions; track s.value) {
                  <button (click)="toggleSymptom(s.value)"
                    class="px-2.5 py-1 rounded-full border text-[11px] transition-all"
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
              <label class="block text-[10px] text-gray-500 uppercase font-medium mb-2">Mood</label>
              <div class="flex gap-2">
                @for (m of moodOptions; track m.value) {
                  <button (click)="logMood = logMood === m.value ? null : m.value"
                    class="flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-xl border transition-all"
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
            <div class="mb-4">
              <label class="block text-[10px] text-gray-500 uppercase font-medium mb-2">Energy Level</label>
              <div class="flex gap-1.5">
                @for (i of [1,2,3,4,5]; track i) {
                  <button (click)="logEnergy = logEnergy === i ? null : i"
                    class="w-8 h-8 rounded-full border flex items-center justify-center text-sm transition-all"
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
              class="w-full py-2.5 text-white text-sm font-semibold rounded-xl transition-all hover:shadow-md disabled:opacity-50"
              style="background: linear-gradient(135deg, #e11d48, #be123c);">
              @if (savingLog()) {
                Saving...
              } @else {
                Save Entry
              }
            </button>
          </div>

          <!-- Cycle Stats -->
          <div class="bg-white rounded-2xl border border-gray-100 p-5">
            <h3 class="text-sm font-bold text-gray-800 mb-4">Cycle Stats</h3>

            @if (stats()) {
              <div class="space-y-3">
                <div class="flex justify-between items-center py-2 border-b border-gray-50">
                  <span class="text-xs text-gray-500">Avg cycle length</span>
                  <span class="text-sm font-bold text-gray-900">{{ stats()!.avgCycleLength }} days</span>
                </div>
                <div class="flex justify-between items-center py-2 border-b border-gray-50">
                  <span class="text-xs text-gray-500">Avg period length</span>
                  <span class="text-sm font-bold text-gray-900">{{ stats()!.avgPeriodLength }} days</span>
                </div>
                <div class="flex justify-between items-center py-2 border-b border-gray-50">
                  <span class="text-xs text-gray-500">Regularity</span>
                  <span class="text-sm font-bold" [style.color]="stats()!.regularityScore >= 80 ? '#16a34a' : stats()!.regularityScore >= 60 ? '#d97706' : '#dc2626'">
                    {{ stats()!.regularityScore }}%
                  </span>
                </div>
                <div class="flex justify-between items-center py-2 border-b border-gray-50">
                  <span class="text-xs text-gray-500">Cycles tracked</span>
                  <span class="text-sm font-bold text-gray-900">{{ stats()!.cyclesTracked }}</span>
                </div>
                @if (stats()!.longestCycle > 0) {
                  <div class="flex justify-between items-center py-2 border-b border-gray-50">
                    <span class="text-xs text-gray-500">Longest cycle</span>
                    <span class="text-sm font-medium text-gray-700">{{ stats()!.longestCycle }}d</span>
                  </div>
                  <div class="flex justify-between items-center py-2 border-b border-gray-50">
                    <span class="text-xs text-gray-500">Shortest cycle</span>
                    <span class="text-sm font-medium text-gray-700">{{ stats()!.shortestCycle }}d</span>
                  </div>
                }
              </div>
            }

            <!-- History link -->
            <a routerLink="/womens-health/history"
              class="mt-4 flex items-center justify-center gap-1.5 py-2.5 rounded-xl border text-xs font-semibold transition-all hover:bg-rose-50"
              style="border-color: #fecdd3; color: #e11d48;">
              View Full History →
            </a>

            <!-- Perimenopause section -->
            <div class="mt-4 pt-4 border-t border-gray-100">
              <button (click)="showPerimenopause = !showPerimenopause" class="flex items-center gap-2 text-xs font-semibold text-gray-700 w-full">
                <svg class="w-3 h-3 transition-transform" [class.rotate-90]="showPerimenopause" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
                Perimenopause Tracker
              </button>
              @if (showPerimenopause) {
                <div class="mt-3 p-3 rounded-xl" style="background: #fff1f2;">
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
                    class="inline-flex items-center gap-1 px-3 py-1.5 text-[11px] font-semibold rounded-lg text-white transition-all hover:shadow-md"
                    style="background: #e11d48;">
                    Take Monthly Assessment →
                  </a>
                </div>
              }
            </div>
          </div>
        </div>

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
