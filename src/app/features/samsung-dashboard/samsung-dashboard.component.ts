import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { Router } from '@angular/router';
import { SamsungHealthDataService } from '../../core/services/samsung-health-data.service';
import { ScreenService } from '../../core/services/screen.service';
import { MiniChartComponent } from '../../shared/components/mini-chart/mini-chart.component';

@Component({
  selector: 'app-samsung-dashboard',
  standalone: true,
  imports: [DecimalPipe, MiniChartComponent],
  template: `
    <div class="space-y-4 animate-fade-in pb-20">

      <!-- Header -->
      <div class="flex items-center justify-between">
        <div>
          <h1 class="font-display text-2xl font-bold text-gray-900">Samsung Health</h1>
          <p class="text-sm text-gray-500 mt-1">
            @if (dataService.dailyActivity().length > 0) {
              {{ dataService.dailyActivity().length }} days of data
            } @else {
              Loading health data...
            }
          </p>
        </div>
        <!-- Time range selector -->
        <div class="flex gap-0.5 bg-gray-100 rounded-lg p-0.5">
          @for (range of timeRanges; track range.days) {
            <button (click)="setTimeRange(range.days)"
              class="px-2.5 py-1 rounded-md text-[11px] font-medium transition-all"
              [class.bg-white]="selectedRange() === range.days"
              [class.text-gray-800]="selectedRange() === range.days"
              [class.shadow-sm]="selectedRange() === range.days"
              [class.text-gray-400]="selectedRange() !== range.days">
              {{ range.label }}
            </button>
          }
        </div>
      </div>

      <!-- Loading -->
      @if (dataService.loading()) {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-10 text-center">
          <div class="text-3xl mb-2 animate-pulse">&#x23F3;</div>
          <p class="text-sm text-gray-400">Loading health data...</p>
        </div>
      } @else if (hasNoData()) {
        <!-- Empty State -->
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center space-y-3">
          <div class="text-4xl">&#x1F4F1;</div>
          <p class="text-sm font-semibold text-gray-700">No Samsung Health Data Found</p>
          <p class="text-xs text-gray-400">Import your Samsung Health data to see your health dashboard with charts and trends.</p>
          <button (click)="navigateToImport()"
            class="px-5 py-2 bg-primary-600 text-white rounded-lg text-sm font-bold hover:bg-primary-700 transition-colors">
            &#x1F4E5; Import Samsung Health Data
          </button>
        </div>
      } @else {

        <!-- ===== METRIC CARDS GRID ===== -->
        <div class="grid gap-3" [class]="screen.isMobile() ? 'grid-cols-2' : 'grid-cols-3'">

          <!-- Steps Card -->
          @if (stepsData().length > 0) {
            <div class="bg-white rounded-xl p-3 border border-gray-100 overflow-hidden transition-all active:scale-[0.98] active:border-gray-200">
              <div class="flex items-center gap-1 mb-0.5">
                <span class="text-[13px]">&#x1F3C3;</span>
                <span class="text-[10px] text-gray-400 font-semibold tracking-wide">STEPS</span>
                <span class="text-[9px] text-gray-400 bg-gray-100 px-1 py-px rounded-[3px] ml-0.5 font-medium">avg</span>
              </div>
              <div class="text-[22px] font-bold text-gray-800 leading-tight mb-1.5">{{ formatNumber(stepsHeadline()) }}</div>
              <app-mini-chart [data]="stepsData()" [height]="56" color="#3b82f6" chartType="bar"/>
              <div class="text-[10px] text-gray-400 mt-1">
                latest: {{ formatNumber(latestStepsValue()) }}
                @if (stepsTrend() !== 0) {
                  <span [class.text-green-600]="stepsTrend() >= 0" [class.text-red-500]="stepsTrend() < 0">
                    {{ stepsTrend() >= 0 ? '&#x2191;' : '&#x2193;' }}{{ absVal(stepsTrend()) }}%
                  </span>
                }
              </div>
            </div>
          }

          <!-- Sleep Card -->
          @if (sleepData().length > 0) {
            <div class="bg-white rounded-xl p-3 border border-gray-100 overflow-hidden transition-all active:scale-[0.98] active:border-gray-200">
              <div class="flex items-center gap-1 mb-0.5">
                <span class="text-[13px]">&#x1F634;</span>
                <span class="text-[10px] text-gray-400 font-semibold tracking-wide">SLEEP</span>
                <span class="text-[9px] text-gray-400 bg-gray-100 px-1 py-px rounded-[3px] ml-0.5 font-medium">avg</span>
              </div>
              <div class="text-[22px] font-bold text-gray-800 leading-tight mb-1.5">{{ formatDuration(sleepHeadline()) }}</div>
              <app-mini-chart [data]="sleepData()" [height]="56" color="#8b5cf6"/>
              <div class="text-[10px] text-gray-400 mt-1">
                Avg score: {{ avgSleepScore() ?? '&#x2014;' }}
              </div>
            </div>
          }

          <!-- Stress Card -->
          @if (stressData().length > 0) {
            <div class="bg-white rounded-xl p-3 border border-gray-100 overflow-hidden transition-all active:scale-[0.98] active:border-gray-200">
              <div class="flex items-center gap-1 mb-0.5">
                <span class="text-[13px]">&#x1F630;</span>
                <span class="text-[10px] text-gray-400 font-semibold tracking-wide">STRESS</span>
                <span class="text-[9px] text-gray-400 bg-gray-100 px-1 py-px rounded-[3px] ml-0.5 font-medium">avg</span>
              </div>
              <div class="text-[22px] font-bold text-gray-800 leading-tight mb-1.5">{{ stressHeadline() }}</div>
              <app-mini-chart [data]="stressData()" [height]="56" color="#f59e0b"/>
              <div class="text-[10px] text-gray-400 mt-1">{{ stressLevel(stressHeadline()) }}</div>
            </div>
          }

          <!-- HRV Card -->
          @if (hrvData().length > 0) {
            <div class="bg-white rounded-xl p-3 border border-gray-100 overflow-hidden transition-all active:scale-[0.98] active:border-gray-200">
              <div class="flex items-center gap-1 mb-0.5">
                <span class="text-[13px]">&#x1F493;</span>
                <span class="text-[10px] text-gray-400 font-semibold tracking-wide">HRV</span>
                <span class="text-[9px] text-gray-400 bg-gray-100 px-1 py-px rounded-[3px] ml-0.5 font-medium">avg</span>
              </div>
              <div class="text-[22px] font-bold text-gray-800 leading-tight mb-1.5">{{ hrvHeadline() ?? '&#x2014;' }}<span class="text-xs font-normal text-gray-400 ml-0.5">ms</span></div>
              <app-mini-chart [data]="hrvData()" [height]="56" color="#ec4899"/>
              <div class="text-[10px] text-gray-400 mt-1">Avg over {{ hrvCount() }} readings</div>
            </div>
          }

          <!-- SpO2 Card -->
          @if (spo2Data().length > 0) {
            <div class="bg-white rounded-xl p-3 border border-gray-100 overflow-hidden transition-all active:scale-[0.98] active:border-gray-200">
              <div class="flex items-center gap-1 mb-0.5">
                <span class="text-[13px]">&#x1FAC1;</span>
                <span class="text-[10px] text-gray-400 font-semibold tracking-wide">SPO2</span>
                <span class="text-[9px] text-gray-400 bg-gray-100 px-1 py-px rounded-[3px] ml-0.5 font-medium">avg</span>
              </div>
              <div class="text-[22px] font-bold text-gray-800 leading-tight mb-1.5">{{ spo2Headline() }}<span class="text-xs font-normal text-gray-400 ml-0.5">%</span></div>
              <app-mini-chart [data]="spo2Data()" [height]="56" color="#06b6d4"/>
              <div class="text-[10px] text-gray-400 mt-1">{{ spo2Count() }} readings</div>
            </div>
          }

          <!-- Weight Card (latest, not average) -->
          @if (weightData().length > 0) {
            <div class="bg-white rounded-xl p-3 border border-gray-100 overflow-hidden transition-all active:scale-[0.98] active:border-gray-200">
              <div class="flex items-center gap-1 mb-0.5">
                <span class="text-[13px]">&#x2696;&#xFE0F;</span>
                <span class="text-[10px] text-gray-400 font-semibold tracking-wide">WEIGHT</span>
              </div>
              <div class="text-[22px] font-bold text-gray-800 leading-tight mb-1.5">{{ weightHeadline()?.toFixed(1) || '&#x2014;' }}<span class="text-xs font-normal text-gray-400 ml-0.5">kg</span></div>
              <app-mini-chart [data]="weightData()" [height]="56" color="#10b981"/>
              <div class="text-[10px] text-gray-400 mt-1">
                BMI: {{ latestBmi() ?? '&#x2014;' }}
                @if (weightChange() !== null) {
                  <span [style.color]="weightChange()! > 0 ? '#dc2626' : '#16a34a'">
                    {{ weightChange()! > 0 ? '+' : '' }}{{ weightChange() }}kg
                  </span>
                }
              </div>
            </div>
          }

          <!-- Blood Pressure Card -->
          @if (bpSystolicData().length > 0) {
            <div class="bg-white rounded-xl p-3 border border-gray-100 overflow-hidden transition-all active:scale-[0.98] active:border-gray-200">
              <div class="flex items-center gap-1 mb-0.5">
                <span class="text-[13px]">&#x1FA78;</span>
                <span class="text-[10px] text-gray-400 font-semibold tracking-wide">BLOOD PRESSURE</span>
                <span class="text-[9px] text-gray-400 bg-gray-100 px-1 py-px rounded-[3px] ml-0.5 font-medium">avg</span>
              </div>
              <div class="text-[22px] font-bold text-gray-800 leading-tight mb-1.5">{{ bpHeadline().sys }}/{{ bpHeadline().dia }}</div>
              <app-mini-chart [data]="bpSystolicData()" [height]="56" color="#ef4444"/>
              <div class="text-[10px] text-gray-400 mt-1">{{ bpCategory(bpHeadline().sys, bpHeadline().dia) }}</div>
            </div>
          }

          <!-- Exercise Card -->
          @if (exerciseCalData().length > 0) {
            <div class="bg-white rounded-xl p-3 border border-gray-100 overflow-hidden transition-all active:scale-[0.98] active:border-gray-200">
              <div class="flex items-center gap-1 mb-0.5">
                <span class="text-[13px]">&#x1F3CB;&#xFE0F;</span>
                <span class="text-[10px] text-gray-400 font-semibold tracking-wide">EXERCISE</span>
              </div>
              <div class="text-[22px] font-bold text-gray-800 leading-tight mb-1.5">{{ dataService.exercises().length }}</div>
              <app-mini-chart [data]="exerciseCalData()" [height]="56" color="#f97316" chartType="bar"/>
              <div class="text-[10px] text-gray-400 mt-1">sessions in period</div>
            </div>
          }

          <!-- Skin Temperature Card -->
          @if (skinTempData().length > 0) {
            <div class="bg-white rounded-xl p-3 border border-gray-100 overflow-hidden transition-all active:scale-[0.98] active:border-gray-200">
              <div class="flex items-center gap-1 mb-0.5">
                <span class="text-[13px]">&#x1F321;&#xFE0F;</span>
                <span class="text-[10px] text-gray-400 font-semibold tracking-wide">SKIN TEMP</span>
                <span class="text-[9px] text-gray-400 bg-gray-100 px-1 py-px rounded-[3px] ml-0.5 font-medium">avg</span>
              </div>
              <div class="text-[22px] font-bold text-gray-800 leading-tight mb-1.5">{{ skinTempHeadline() ?? '&#x2014;' }}<span class="text-xs font-normal text-gray-400 ml-0.5">&#xB0;C</span></div>
              <app-mini-chart [data]="skinTempData()" [height]="56" color="#f43f5e"/>
              <div class="text-[10px] text-gray-400 mt-1">Avg wrist temperature</div>
            </div>
          }

          <!-- Respiratory Rate Card -->
          @if (respRateData().length > 0) {
            <div class="bg-white rounded-xl p-3 border border-gray-100 overflow-hidden transition-all active:scale-[0.98] active:border-gray-200">
              <div class="flex items-center gap-1 mb-0.5">
                <span class="text-[13px]">&#x1FAC0;</span>
                <span class="text-[10px] text-gray-400 font-semibold tracking-wide">RESP RATE</span>
                <span class="text-[9px] text-gray-400 bg-gray-100 px-1 py-px rounded-[3px] ml-0.5 font-medium">avg</span>
              </div>
              <div class="text-[22px] font-bold text-gray-800 leading-tight mb-1.5">{{ respRateHeadline() ?? '&#x2014;' }}<span class="text-xs font-normal text-gray-400 ml-0.5">bpm</span></div>
              <app-mini-chart [data]="respRateData()" [height]="56" color="#14b8a6"/>
              <div class="text-[10px] text-gray-400 mt-1">Avg breaths/min</div>
            </div>
          }

          <!-- Vitality Score Card -->
          @if (vitalityData().length > 0) {
            <div class="bg-white rounded-xl p-3 border border-gray-100 overflow-hidden transition-all active:scale-[0.98] active:border-gray-200">
              <div class="flex items-center gap-1 mb-0.5">
                <span class="text-[13px]">&#x26A1;</span>
                <span class="text-[10px] text-gray-400 font-semibold tracking-wide">VITALITY</span>
                <span class="text-[9px] text-gray-400 bg-gray-100 px-1 py-px rounded-[3px] ml-0.5 font-medium">avg</span>
              </div>
              <div class="text-[22px] font-bold text-gray-800 leading-tight mb-1.5">{{ vitalityHeadline() ?? '&#x2014;' }}</div>
              <app-mini-chart [data]="vitalityData()" [height]="56" color="#a855f7"/>
              <div class="text-[10px] text-gray-400 mt-1">Avg energy score</div>
            </div>
          }

          <!-- AGE Index Card -->
          @if (ageData().length > 0) {
            <div class="bg-white rounded-xl p-3 border border-gray-100 overflow-hidden transition-all active:scale-[0.98] active:border-gray-200">
              <div class="flex items-center gap-1 mb-0.5">
                <span class="text-[13px]">&#x1F9EC;</span>
                <span class="text-[10px] text-gray-400 font-semibold tracking-wide">AGE INDEX</span>
                <span class="text-[9px] text-gray-400 bg-gray-100 px-1 py-px rounded-[3px] ml-0.5 font-medium">avg</span>
              </div>
              <div class="text-[22px] font-bold text-gray-800 leading-tight mb-1.5">{{ ageHeadline() ?? '&#x2014;' }}</div>
              <app-mini-chart [data]="ageData()" [height]="56" color="#6366f1"/>
              <div class="text-[10px] text-gray-400 mt-1">Avg over {{ ageCount() }} readings</div>
            </div>
          }

        </div>

        <!-- ===== RECENT EXERCISES ===== -->
        @if (recentExercises().length > 0) {
          <div>
            <h3 class="text-sm font-bold text-gray-800 mb-2">&#x1F3CB;&#xFE0F; Recent Exercises</h3>
            @for (ex of recentExercises(); track ex.id) {
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm mb-1.5 p-3 flex items-center gap-3">
                <span class="text-lg">{{ getExerciseIcon(ex.exercise_type_name) }}</span>
                <div class="flex-1 min-w-0">
                  <p class="text-xs font-semibold text-gray-800 truncate">{{ ex.exercise_type_name || 'Exercise' }}</p>
                  <p class="text-[10px] text-gray-400">{{ formatDate(ex.start_time) }}</p>
                </div>
                <div class="text-right flex-shrink-0">
                  @if (ex.duration_minutes) {
                    <p class="text-xs font-medium text-gray-700">{{ ex.duration_minutes }}m</p>
                  }
                  @if (ex.calorie) {
                    <p class="text-[10px] text-amber-600">{{ roundVal(ex.calorie) }} cal</p>
                  }
                </div>
              </div>
            }
          </div>
        }

        <!-- ===== DATA SUMMARY FOOTER ===== -->
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 bg-gray-50/60 text-center space-y-1">
          <p class="text-[10px] text-gray-400">
            {{ getTotalRecords() | number }} health records &#x2022;
            {{ getEarliestDate() }} to {{ getLatestDate() }}
          </p>
          <button (click)="navigateToImport()"
            class="text-[11px] text-primary-600 hover:underline font-medium">
            &#x1F4F1; Import new Samsung Health data
          </button>
        </div>

      }
    </div>
  `,
  styles: [],
})
export class SamsungDashboardComponent implements OnInit {
  dataService = inject(SamsungHealthDataService);
  screen = inject(ScreenService);
  private router = inject(Router);

  selectedRange = signal(90);

  timeRanges = [
    { label: '30d', days: 30 },
    { label: '90d', days: 90 },
    { label: '1yr', days: 365 },
    { label: 'All', days: 3650 },
  ];

  ngOnInit(): void {
    this.dataService.loadDashboardData(this.selectedRange());
  }

  setTimeRange(days: number): void {
    this.selectedRange.set(days);
    this.dataService.loadDashboardData(days);
  }

  // ========== CHART DATA (reversed to chronological for display) ==========

  stepsData = computed(() =>
    this.dataService.dailyActivity()
      .filter(a => a.step_count != null)
      .map(a => a.step_count!)
      .reverse()
      .slice(-60)
  );

  sleepData = computed(() =>
    this.dataService.sleepSessions()
      .filter(s => s.duration_minutes != null)
      .map(s => s.duration_minutes! / 60)
      .reverse()
      .slice(-30)
  );

  stressData = computed(() =>
    this.dataService.stressReadings()
      .filter(r => r.score != null)
      .map(r => r.score!)
      .reverse()
      .slice(-60)
  );

  hrvData = computed(() =>
    this.dataService.hrvReadings()
      .filter(r => r.hrv_value != null || r.rmssd != null)
      .map(r => r.hrv_value || r.rmssd || 0)
      .reverse()
      .slice(-60)
  );

  spo2Data = computed(() =>
    this.dataService.spo2Readings()
      .filter(r => r.spo2_percent != null)
      .map(r => r.spo2_percent!)
      .reverse()
      .slice(-30)
  );

  weightData = computed(() =>
    this.dataService.bodyMetrics()
      .filter(m => m.weight_kg != null)
      .map(m => m.weight_kg!)
      .reverse()
  );

  bpSystolicData = computed(() =>
    this.dataService.bloodPressure()
      .filter(r => r.systolic != null)
      .map(r => r.systolic!)
      .reverse()
  );

  exerciseCalData = computed(() =>
    this.dataService.exercises()
      .filter(e => e.calorie != null)
      .map(e => e.calorie!)
      .reverse()
      .slice(-30)
  );

  skinTempData = computed(() =>
    this.dataService.skinTemperature()
      .filter(r => r.temperature != null)
      .map(r => r.temperature!)
      .reverse()
      .slice(-30)
  );

  respRateData = computed(() =>
    this.dataService.respiratoryRate()
      .filter(r => r.rate_avg != null)
      .map(r => r.rate_avg!)
      .reverse()
      .slice(-30)
  );

  vitalityData = computed(() =>
    this.dataService.vitalityScores()
      .filter(v => v.vitality_score != null)
      .map(v => v.vitality_score!)
      .reverse()
      .slice(-30)
  );

  ageData = computed(() =>
    this.dataService.ageIndex()
      .filter(a => a.score != null)
      .map(a => a.score!)
      .reverse()
      .slice(-30)
  );

  recentExercises = computed(() =>
    this.dataService.exercises().slice(0, 10)
  );

  // ========== HEADLINE VALUES (period averages) ==========

  // Steps: avg daily steps over period
  stepsHeadline = computed(() => {
    const d = this.dataService.dailyActivity().filter(a => a.step_count && a.step_count > 0);
    if (d.length === 0) return 0;
    return Math.round(d.reduce((s, a) => s + (a.step_count || 0), 0) / d.length);
  });

  latestStepsValue = computed(() => {
    const d = this.dataService.dailyActivity();
    return d.length > 0 ? (d[0].step_count || 0) : 0;
  });

  stepsTrend = computed(() => {
    const d = this.dataService.dailyActivity().filter(a => a.step_count);
    if (d.length < 14) return 0;
    const recent = d.slice(0, 7).reduce((s, a) => s + (a.step_count || 0), 0) / 7;
    const prev = d.slice(7, 14).reduce((s, a) => s + (a.step_count || 0), 0) / 7;
    return prev > 0 ? Math.round(((recent - prev) / prev) * 100) : 0;
  });

  // Sleep: avg sleep duration over period
  sleepHeadline = computed(() => {
    const s = this.dataService.sleepSessions().filter(s => s.duration_minutes && s.duration_minutes > 0);
    if (s.length === 0) return 0;
    return Math.round(s.reduce((sum, s) => sum + (s.duration_minutes || 0), 0) / s.length);
  });

  avgSleepScore = computed(() => {
    const s = this.dataService.sleepSessions().filter(s => s.sleep_score && s.sleep_score > 0);
    if (s.length === 0) return null;
    return Math.round(s.reduce((sum, s) => sum + (s.sleep_score || 0), 0) / s.length);
  });

  // Stress: avg stress score
  stressHeadline = computed(() => {
    const r = this.dataService.stressReadings().filter(r => r.score && r.score > 0);
    if (r.length === 0) return 0;
    return Math.round(r.reduce((s, r) => s + (r.score || 0), 0) / r.length);
  });

  // HRV: avg HRV over period
  hrvHeadline = computed(() => {
    const r = this.dataService.hrvReadings().filter(r => (r.hrv_value || r.rmssd) && (r.hrv_value || r.rmssd || 0) > 0);
    if (r.length === 0) return null;
    return Math.round(r.reduce((s, r) => s + (r.hrv_value || r.rmssd || 0), 0) / r.length);
  });

  hrvCount = computed(() =>
    this.dataService.hrvReadings().filter(r => r.hrv_value != null || r.rmssd != null).length
  );

  // SpO2: avg SpO2 %
  spo2Headline = computed(() => {
    const r = this.dataService.spo2Readings().filter(r => r.spo2_percent && r.spo2_percent > 0);
    if (r.length === 0) return 0;
    return Math.round(r.reduce((s, r) => s + (r.spo2_percent || 0), 0) / r.length * 10) / 10;
  });

  spo2Count = computed(() =>
    this.dataService.spo2Readings().filter(r => r.spo2_percent != null).length
  );

  // Weight: LATEST (not average — weight should show current)
  weightHeadline = computed(() => {
    const m = this.dataService.bodyMetrics().find(m => m.weight_kg);
    return m ? m.weight_kg! : null;
  });

  weightChange = computed(() => {
    const m = this.dataService.bodyMetrics().filter(m => m.weight_kg);
    if (m.length < 2) return null;
    const latest = m[0].weight_kg!;
    const earliest = m[m.length - 1].weight_kg!;
    return Math.round((latest - earliest) * 10) / 10;
  });

  latestBmi = computed(() => {
    const m = this.dataService.bodyMetrics().find(m => m.bmi);
    return m ? Number(m.bmi).toFixed(1) : null;
  });

  // Blood Pressure: avg systolic/diastolic
  bpHeadline = computed(() => {
    const r = this.dataService.bloodPressure().filter(r => r.systolic && r.diastolic);
    if (r.length === 0) return { sys: 0, dia: 0 };
    return {
      sys: Math.round(r.reduce((s, r) => s + (r.systolic || 0), 0) / r.length),
      dia: Math.round(r.reduce((s, r) => s + (r.diastolic || 0), 0) / r.length),
    };
  });

  // Skin Temperature: avg temp
  skinTempHeadline = computed(() => {
    const r = this.dataService.skinTemperature().filter(r => r.temperature && r.temperature > 0);
    if (r.length === 0) return null;
    return Math.round(r.reduce((s, r) => s + (r.temperature || 0), 0) / r.length * 10) / 10;
  });

  // Respiratory Rate: avg resp rate
  respRateHeadline = computed(() => {
    const r = this.dataService.respiratoryRate().filter(r => r.rate_avg && r.rate_avg > 0);
    if (r.length === 0) return null;
    return Math.round(r.reduce((s, r) => s + (r.rate_avg || 0), 0) / r.length * 10) / 10;
  });

  // Vitality Score: avg vitality score
  vitalityHeadline = computed(() => {
    const v = this.dataService.vitalityScores().filter(v => v.vitality_score && v.vitality_score > 0);
    if (v.length === 0) return null;
    return Math.round(v.reduce((s, v) => s + (v.vitality_score || 0), 0) / v.length);
  });

  // AGE Index: avg AGE score
  ageHeadline = computed(() => {
    const a = this.dataService.ageIndex().filter(a => a.score && a.score > 0);
    if (a.length === 0) return null;
    return Math.round(a.reduce((s, a) => s + (a.score || 0), 0) / a.length);
  });

  ageCount = computed(() =>
    this.dataService.ageIndex().filter(a => a.score != null).length
  );

  hasNoData = computed(() =>
    this.dataService.dailyActivity().length === 0 &&
    this.dataService.sleepSessions().length === 0 &&
    this.dataService.stressReadings().length === 0 &&
    this.dataService.exercises().length === 0 &&
    this.dataService.bodyMetrics().length === 0 &&
    !this.dataService.loading()
  );

  // ========== HELPERS ==========

  formatNumber(n: number): string {
    if (n >= 10000) return (n / 1000).toFixed(1) + 'k';
    if (n >= 1000) return n.toLocaleString();
    return n.toString();
  }

  formatDuration(minutes: number): string {
    if (!minutes) return '\u2014';
    const h = Math.floor(minutes / 60);
    const m = Math.round(minutes % 60);
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
  }

  formatDate(iso: string): string {
    if (!iso) return '';
    const d = new Date(iso);
    return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  absVal(n: number): number { return Math.abs(n); }
  roundVal(n: number): number { return Math.round(n); }

  stressLevel(score: number): string {
    if (score < 25) return 'Relaxed';
    if (score < 50) return 'Normal';
    if (score < 75) return 'Moderate';
    return 'High';
  }

  bpCategory(sys: number, dia: number): string {
    if (!sys || !dia) return '';
    if (sys < 120 && dia < 80) return 'Normal';
    if (sys < 130 && dia < 80) return 'Elevated';
    if (sys < 140 || dia < 90) return 'High (Stage 1)';
    return 'High (Stage 2)';
  }

  getExerciseIcon(name: string | null): string {
    if (!name) return '\uD83C\uDFC3';
    const lower = name.toLowerCase();
    if (lower.includes('walk')) return '\uD83D\uDEB6';
    if (lower.includes('run')) return '\uD83C\uDFC3';
    if (lower.includes('cycl') || lower.includes('bike')) return '\uD83D\uDEB4';
    if (lower.includes('swim')) return '\uD83C\uDFCA';
    if (lower.includes('yoga')) return '\uD83E\uDDD8';
    if (lower.includes('weight') || lower.includes('train') || lower.includes('functional')) return '\uD83C\uDFCB\uFE0F';
    if (lower.includes('hike')) return '\uD83E\uDD7E';
    if (lower.includes('dance')) return '\uD83D\uDC83';
    if (lower.includes('cool')) return '\u2744\uFE0F';
    if (lower.includes('circuit')) return '\uD83D\uDD04';
    return '\uD83C\uDFC3';
  }

  getTotalRecords(): number {
    return this.dataService.dailyActivity().length +
      this.dataService.sleepSessions().length +
      this.dataService.stressReadings().length +
      this.dataService.hrvReadings().length +
      this.dataService.spo2Readings().length +
      this.dataService.bloodPressure().length +
      this.dataService.bodyMetrics().length +
      this.dataService.exercises().length +
      this.dataService.vitalityScores().length +
      this.dataService.skinTemperature().length +
      this.dataService.respiratoryRate().length +
      this.dataService.ageIndex().length;
  }

  getEarliestDate(): string {
    const dates: string[] = [];
    const da = this.dataService.dailyActivity();
    if (da.length) dates.push(da[da.length - 1].day_date);
    const sleep = this.dataService.sleepSessions();
    if (sleep.length) dates.push(sleep[sleep.length - 1].start_time.split('T')[0]);
    const stress = this.dataService.stressReadings();
    if (stress.length) dates.push(stress[stress.length - 1].recorded_at.split('T')[0]);
    return dates.length > 0 ? dates.sort()[0] : '\u2014';
  }

  getLatestDate(): string {
    const da = this.dataService.dailyActivity();
    return da.length > 0 ? da[0].day_date : 'today';
  }

  navigateToImport(): void {
    this.router.navigate(['/samsung-import']);
  }
}
