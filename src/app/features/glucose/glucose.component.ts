import { Component, OnInit, OnDestroy, inject, signal, computed, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DecimalPipe, TitleCasePipe, DatePipe } from '@angular/common';
import { CgmService, CGMReading, DailySummary, MealCorrelation, FoodScore, GlucoseInsight, ParseResult } from '../../core/services/cgm.service';
import { HealthProfileService } from '../../core/services/health-profile.service';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

@Component({
  selector: 'app-glucose',
  standalone: true,
  imports: [FormsModule, RouterLink, DecimalPipe, TitleCasePipe, DatePipe],
  template: `
    <div class="space-y-5 pb-20">

      <!-- Header -->
      <header class="flex items-start justify-between">
        <div>
          <h1 class="font-display text-2xl font-bold text-gray-900">Glucose Tracker</h1>
          <p class="text-sm text-gray-500 mt-1">Monitor your blood sugar levels</p>
        </div>
        <div class="flex gap-2">
          <button (click)="showImportModal.set(true)" class="flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-gray-100 text-sm font-medium text-gray-700">
            📂 Import
          </button>
          <button (click)="showManualModal.set(true)" class="flex items-center gap-2 px-3 py-2 rounded-xl bg-gradient-to-r from-primary-400 to-primary-500 text-sm font-medium text-white shadow-lg shadow-primary-300">
            + Manual
          </button>
        </div>
      </header>

      @if (loading()) {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
          <div class="text-3xl mb-2">⏳</div>
          <p class="text-sm text-gray-500">Loading glucose data...</p>
        </div>
      } @else if (!hasData()) {
        <!-- Empty State -->
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-8 text-center">
          <div class="text-5xl mb-3">🩸</div>
          <h2 class="text-lg font-bold text-gray-800 mb-1">No Glucose Data Yet</h2>
          <p class="text-sm text-gray-500 mb-4">Import CGM data from your Freestyle Libre, Dexcom, or other glucose monitor.</p>
          <div class="flex gap-3 justify-center">
            <button (click)="showImportModal.set(true)" class="px-4 py-2 text-sm font-semibold bg-gradient-to-r from-primary-400 to-primary-500 text-white rounded-xl shadow-lg shadow-primary-300">
              📂 Import CSV / PDF
            </button>
            <button (click)="showManualModal.set(true)" class="px-4 py-2 text-sm font-semibold bg-white border border-gray-100 rounded-xl text-gray-700">
              ✏️ Enter Manually
            </button>
          </div>
        </div>
      } @else {

        <!-- ═══════ LATEST READING + STATS ═══════ -->
        <div class="bg-gradient-to-br from-primary-50 to-blue-50 rounded-2xl border border-gray-100 shadow-sm p-4">
          <div class="flex items-center gap-4">
            <div class="w-20 h-20 rounded-2xl bg-gradient-to-r from-primary-400 to-primary-500 flex items-center justify-center">
              <span class="text-3xl">🩸</span>
            </div>
            <div>
              <div class="flex items-baseline gap-2">
                <span class="text-5xl font-bold text-gray-900">{{ latestGlucose() || '—' }}</span>
                <span class="text-lg text-gray-400">mg/dL</span>
              </div>
              <div class="text-sm font-semibold mt-1" [style.color]="getGlucoseColor(latestGlucose())">{{ getGlucoseLabel(latestGlucose()) }}</div>
            </div>
          </div>
        </div>

        <!-- Stats Grid -->
        <div class="grid grid-cols-3 gap-3">
          <!-- Avg Today -->
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 text-center">
            <p class="text-xs text-gray-500 mb-1">Avg Today</p>
            <p class="text-2xl font-bold text-gray-900">{{ todaySummary()?.avg_glucose || '—' }}</p>
            <p class="text-[10px] text-gray-400">mg/dL</p>
          </div>
          <!-- Time in Range -->
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 text-center">
            <p class="text-xs text-gray-500 mb-1">In Range</p>
            <p class="text-2xl font-bold" [style.color]="getTIRColor(periodStats().avgTIR)">
              {{ periodStats().avgTIR | number:'1.0-0' }}%
            </p>
            <div class="w-full h-2 bg-gray-100 rounded-full mt-1 overflow-hidden">
              <div class="h-full rounded-full transition-all" [style.width.%]="periodStats().avgTIR" [style.background]="getTIRColor(periodStats().avgTIR)"></div>
            </div>
          </div>
          <!-- Variability -->
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 text-center">
            <p class="text-xs text-gray-500 mb-1">Variability</p>
            <p class="text-2xl font-bold" [style.color]="getCVColor(periodStats().avgCV)">
              {{ periodStats().avgCV | number:'1.0-0' }}%
            </p>
            <p class="text-[10px] font-semibold" [style.color]="getCVColor(periodStats().avgCV)">
              {{ periodStats().avgCV < 36 ? '✅ Stable' : periodStats().avgCV < 50 ? '⚠️ Unstable' : '🔴 High' }}
            </p>
          </div>
        </div>

        <!-- ═══════ GLUCOSE TRACE CHART ═══════ -->
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-bold text-gray-800">Glucose Trace</h2>
            <div class="flex gap-1">
              @for (range of timeRanges; track range.value) {
                <button (click)="setTimeRange(range.value)"
                  class="px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                  [class.bg-primary-500]="selectedRange() === range.value"
                  [class.text-white]="selectedRange() === range.value"
                  [class.bg-gray-100]="selectedRange() !== range.value"
                  [class.text-gray-600]="selectedRange() !== range.value">
                  {{ range.label }}
                </button>
              }
            </div>
          </div>
          <div class="relative" style="height: 280px;">
            <canvas #glucoseChart></canvas>
          </div>
        </div>

        <!-- ═══════ TIME IN RANGE BAR ═══════ -->
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <div class="flex items-center justify-between mb-2">
            <h2 class="text-sm font-bold text-gray-800">Time in Range ({{ periodStats().daysWithData }} days)</h2>
            <div class="text-[10px] text-gray-400">GMI: {{ periodStats().avgGMI | number:'1.1-1' }}%</div>
          </div>
          <!-- Stacked bar -->
          <div class="flex h-6 rounded-lg overflow-hidden mb-3">
            @if (periodStats().avgTIR > 0 || periodTIR().veryLow > 0) {
              <div class="transition-all" [style.width.%]="periodTIR().veryLow" style="background: #dc2626;" [title]="'Very Low: ' + (periodTIR().veryLow | number:'1.0-0') + '%'"></div>
              <div class="transition-all" [style.width.%]="periodTIR().low" style="background: #f59e0b;" [title]="'Low: ' + (periodTIR().low | number:'1.0-0') + '%'"></div>
              <div class="transition-all" [style.width.%]="periodTIR().inRange" style="background: #16a34a;" [title]="'In Range: ' + (periodTIR().inRange | number:'1.0-0') + '%'"></div>
              <div class="transition-all" [style.width.%]="periodTIR().high" style="background: #f97316;" [title]="'High: ' + (periodTIR().high | number:'1.0-0') + '%'"></div>
              <div class="transition-all" [style.width.%]="periodTIR().veryHigh" style="background: #dc2626;" [title]="'Very High: ' + (periodTIR().veryHigh | number:'1.0-0') + '%'"></div>
            }
          </div>
          <!-- Individual range bars -->
          <div class="space-y-2">
            <div>
              <div class="flex items-center justify-between mb-1">
                <span class="text-sm text-gray-600">Very Low</span>
                <span class="text-sm font-semibold text-red-500">{{ periodTIR().veryLow | number:'1.0-0' }}%</span>
              </div>
              <div class="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                <div class="h-full bg-red-400 rounded-full" [style.width]="(periodTIR().veryLow | number:'1.0-0') + '%'"></div>
              </div>
            </div>
            <div>
              <div class="flex items-center justify-between mb-1">
                <span class="text-sm text-gray-600">Low</span>
                <span class="text-sm font-semibold text-amber-500">{{ periodTIR().low | number:'1.0-0' }}%</span>
              </div>
              <div class="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                <div class="h-full bg-amber-400 rounded-full" [style.width]="(periodTIR().low | number:'1.0-0') + '%'"></div>
              </div>
            </div>
            <div>
              <div class="flex items-center justify-between mb-1">
                <span class="text-sm text-gray-600">In Range</span>
                <span class="text-sm font-semibold text-green-500">{{ periodTIR().inRange | number:'1.0-0' }}%</span>
              </div>
              <div class="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                <div class="h-full bg-green-400 rounded-full" [style.width]="(periodTIR().inRange | number:'1.0-0') + '%'"></div>
              </div>
            </div>
            <div>
              <div class="flex items-center justify-between mb-1">
                <span class="text-sm text-gray-600">High</span>
                <span class="text-sm font-semibold text-orange-500">{{ periodTIR().high | number:'1.0-0' }}%</span>
              </div>
              <div class="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                <div class="h-full bg-orange-400 rounded-full" [style.width]="(periodTIR().high | number:'1.0-0') + '%'"></div>
              </div>
            </div>
            <div>
              <div class="flex items-center justify-between mb-1">
                <span class="text-sm text-gray-600">Very High</span>
                <span class="text-sm font-semibold text-red-500">{{ periodTIR().veryHigh | number:'1.0-0' }}%</span>
              </div>
              <div class="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                <div class="h-full bg-red-400 rounded-full" [style.width]="(periodTIR().veryHigh | number:'1.0-0') + '%'"></div>
              </div>
            </div>
          </div>
          <div class="flex gap-4 mt-3 text-[11px] text-gray-600">
            <span>Avg Glucose: <strong>{{ periodStats().avgGlucose | number:'1.0-0' }} mg/dL</strong></span>
            <span>Std Dev: <strong>{{ dailySummaries().length > 0 ? (dailySummaries()[dailySummaries().length-1].std_deviation | number:'1.0-0') : '—' }}</strong></span>
            @if (periodStats().avgFasting) {
              <span>Fasting: <strong>{{ periodStats().avgFasting | number:'1.0-0' }} mg/dL</strong></span>
            }
          </div>
        </div>

        <!-- ═══════ MEAL IMPACT SCOREBOARD ═══════ -->
        @if (mealCorrelations().length > 0) {
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
            <h2 class="text-sm font-bold text-gray-800 mb-3">🍽️ Meal Impact Scoreboard</h2>
            <div class="space-y-2">
              @for (corr of mealCorrelations().slice(0, 8); track corr.id) {
                <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3">
                  <div class="flex items-center gap-3">
                    <div class="w-12 h-12 rounded-xl flex items-center justify-center text-2xl"
                      [style.background]="getScoreBg(corr.glucose_response_score)">
                      {{ getMealEmoji(corr.meal_slot) }}
                    </div>
                    <div class="flex-1 min-w-0">
                      <div class="flex items-center justify-between">
                        <h4 class="font-semibold text-gray-900 truncate">{{ corr.meal_description }}</h4>
                        <div class="flex items-baseline gap-1">
                          <span class="text-xl font-bold" [style.color]="getSpikeColor(corr.glucose_rise)">+{{ corr.glucose_rise | number:'1.0-0' }}</span>
                          <span class="text-xs text-gray-400">mg/dL</span>
                        </div>
                      </div>
                      <div class="flex items-center justify-between mt-0.5">
                        <div class="text-[10px] text-gray-400">{{ corr.meal_date }} · {{ corr.meal_slot }}</div>
                        <div class="flex items-center gap-2">
                          <span class="text-[10px] text-gray-400">{{ corr.recovery_time_minutes ? (corr.recovery_time_minutes + ' min') : '—' }}</span>
                          <span class="text-xs font-bold" [style.color]="getScoreColor(corr.glucose_response_score)">{{ corr.glucose_response_score }}<span class="text-[8px] text-gray-400">/100</span></span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              }
            </div>
          </div>
        }

        <!-- ═══════ FOOD SCORES ═══════ -->
        @if (foodScores().length > 0) {
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
            <h2 class="text-sm font-bold text-gray-800 mb-3">🥗 Your Personal Food Scores</h2>
            @for (group of foodScoreGroups(); track group.label) {
              @if (group.items.length > 0) {
                <div class="mb-3">
                  <div class="text-[10px] font-bold uppercase mb-1.5" [style.color]="group.color">{{ group.emoji }} {{ group.label }} ({{ group.description }})</div>
                  <div class="flex flex-wrap gap-1.5">
                    @for (food of group.items; track food.food_name) {
                      <span class="px-2 py-1 text-[11px] font-medium rounded-lg" [style.background]="group.bg" [style.color]="group.color">
                        {{ food.food_name }} <span class="opacity-60">({{ food.times_eaten }}x)</span>
                      </span>
                    }
                  </div>
                </div>
              }
            }
          </div>
        }

        <!-- ═══════ AI GLUCOSE COACH ═══════ -->
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-bold text-gray-800">🧠 AI Glucose Coach</h2>
            <button (click)="generateInsight()" [disabled]="generatingInsight() || !canGenerate()"
              class="px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
              [class.bg-primary-500]="canGenerate() && !generatingInsight()"
              [class.text-white]="canGenerate() && !generatingInsight()"
              [class.bg-gray-100]="!canGenerate() || generatingInsight()"
              [class.text-gray-600]="!canGenerate() || generatingInsight()">
              {{ generatingInsight() ? '⏳ Analyzing...' : canGenerate() ? '✨ Generate Analysis' : '⏱️ Available in ' + cooldownDays() + 'd' }}
            </button>
          </div>

          @if (latestInsight(); as insight) {
            <div class="space-y-3">
              <!-- Summary + Grade -->
              <div class="flex gap-3 items-start">
                <div class="w-14 h-14 rounded-xl flex items-center justify-center text-2xl font-black shrink-0"
                  [style.background]="getGradeBg(insight.analysis.glucose_grade)"
                  [style.color]="getGradeColor(insight.analysis.glucose_grade)">
                  {{ insight.analysis.glucose_grade }}
                </div>
                <div>
                  <p class="text-xs text-gray-700 leading-relaxed">{{ insight.analysis.summary }}</p>
                  <div class="text-[10px] text-gray-400 mt-1">{{ insight.insight_date }} · {{ insight.analysis_type }}</div>
                </div>
              </div>

              <!-- Food Swaps -->
              @if (insight.analysis.food_swaps?.length > 0) {
                <div>
                  <div class="text-[10px] font-bold text-gray-500 uppercase mb-1.5">🔄 Food Swap Suggestions</div>
                  @for (swap of insight.analysis.food_swaps.slice(0, 4); track $index) {
                    <div class="p-2 rounded-lg bg-amber-50 mb-1.5">
                      <div class="flex items-center gap-2 text-xs">
                        <span class="text-red-500 font-semibold">{{ swap.current_food }}</span>
                        <span class="text-gray-400">→</span>
                        <span class="text-green-600 font-semibold">{{ swap.suggested_food }}</span>
                      </div>
                      <div class="text-[10px] text-gray-500 mt-0.5">{{ swap.reasoning }}</div>
                      <div class="flex gap-2 mt-0.5 text-[9px]">
                        <span class="px-1.5 py-0.5 bg-white rounded" style="color: #d97706;">+{{ swap.current_avg_spike }} → +{{ swap.expected_spike }} mg/dL</span>
                        <span class="px-1.5 py-0.5 bg-white rounded text-gray-500">{{ swap.effort }} effort</span>
                      </div>
                    </div>
                  }
                </div>
              }

              <!-- Weekly Goals -->
              @if (insight.analysis.weekly_goals?.length > 0) {
                <div>
                  <div class="text-[10px] font-bold text-gray-500 uppercase mb-1.5">🎯 Weekly Goals</div>
                  @for (goal of insight.analysis.weekly_goals; track $index) {
                    <div class="flex items-center gap-2 text-xs py-1">
                      <span class="w-1.5 h-1.5 rounded-full shrink-0"
                        [style.background]="goal.impact === 'high' ? '#dc2626' : goal.impact === 'moderate' ? '#f59e0b' : '#16a34a'"></span>
                      <span class="text-gray-700">{{ goal.goal }}</span>
                    </div>
                  }
                </div>
              }

              <!-- Progress -->
              @if (insight.analysis.progress) {
                <div class="p-2 rounded-lg bg-green-50">
                  <div class="text-[10px] font-bold text-green-700 mb-1">🎉 {{ insight.analysis.progress.celebrating }}</div>
                  @if (insight.analysis.progress.improved?.length > 0) {
                    <div class="text-[10px] text-green-600">
                      @for (item of insight.analysis.progress.improved; track $index) {
                        <span>✅ {{ item }} </span>
                      }
                    </div>
                  }
                </div>
              }

              <!-- Patterns & Alerts (collapsible) -->
              @if (showFullInsight()) {
                @if (insight.analysis.patterns?.length > 0) {
                  <div>
                    <div class="text-[10px] font-bold text-gray-500 uppercase mb-1.5">🔍 Patterns Detected</div>
                    @for (p of insight.analysis.patterns; track $index) {
                      <div class="p-2 rounded-lg bg-blue-50 mb-1.5">
                        <div class="text-xs font-semibold text-blue-800">{{ p.pattern }}</div>
                        <div class="text-[10px] text-blue-600">{{ p.evidence }}</div>
                        <div class="text-[10px] text-blue-700 font-medium mt-0.5">💡 {{ p.suggestion }}</div>
                      </div>
                    }
                  </div>
                }

                @if (insight.analysis.predictive_alerts?.length > 0) {
                  <div>
                    <div class="text-[10px] font-bold text-gray-500 uppercase mb-1.5">⚠️ Predictive Alerts</div>
                    @for (a of insight.analysis.predictive_alerts; track $index) {
                      <div class="p-2 rounded-lg mb-1.5"
                        [style.background]="a.severity === 'high' ? '#fef2f2' : a.severity === 'moderate' ? '#fffbeb' : '#f0fdf4'">
                        <div class="text-xs font-semibold">{{ a.alert }}</div>
                        <div class="text-[10px] text-gray-600">{{ a.action }}</div>
                      </div>
                    }
                  </div>
                }

                @if (insight.analysis.timing_insights?.length > 0) {
                  <div>
                    <div class="text-[10px] font-bold text-gray-500 uppercase mb-1.5">⏰ Timing Insights</div>
                    @for (t of insight.analysis.timing_insights; track $index) {
                      <div class="p-2 rounded-lg bg-purple-50 mb-1.5">
                        <div class="text-xs font-semibold text-purple-800">{{ t.observation }}</div>
                        <div class="text-[10px] text-purple-600">{{ t.likely_cause }}</div>
                        <div class="text-[10px] text-purple-700 font-medium mt-0.5">💡 {{ t.suggestion }}</div>
                      </div>
                    }
                  </div>
                }
              }

              <button (click)="showFullInsight.set(!showFullInsight())" class="text-[10px] text-primary-500 font-semibold">
                {{ showFullInsight() ? '▲ Show Less' : '▼ Show Full Analysis' }}
              </button>
            </div>
          } @else {
            <div class="text-center py-4">
              <p class="text-sm text-gray-400">No analysis yet. Generate your first AI glucose analysis.</p>
            </div>
          }
        </div>

        <!-- ═══════ IMPORT HISTORY ═══════ -->
        @if (importHistory().length > 0) {
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
            <h2 class="text-sm font-bold text-gray-800 mb-2">📦 Import History</h2>
            @for (imp of importHistory(); track imp.id) {
              <div class="flex items-center justify-between py-1.5 border-b border-gray-50 last:border-0">
                <div>
                  <div class="text-xs font-medium text-gray-700">{{ imp.file_name || imp.source }}</div>
                  <div class="text-[10px] text-gray-400">{{ imp.import_date | date:'mediumDate' }}</div>
                </div>
                <div class="text-right">
                  <div class="text-xs font-semibold text-gray-600">{{ imp.new_readings | number }} readings</div>
                  <div class="text-[10px] text-gray-400">{{ imp.date_range_start }} → {{ imp.date_range_end }}</div>
                </div>
              </div>
            }
          </div>
        }
      }

      <!-- ═══════ IMPORT MODAL ═══════ -->
      @if (showImportModal()) {
        <div class="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" (click)="showImportModal.set(false)">
          <div class="bg-white rounded-2xl shadow-xl max-w-lg w-full max-h-[85vh] overflow-y-auto" (click)="$event.stopPropagation()">
            <div class="p-5">
              <h2 class="text-base font-bold text-gray-800 mb-3">📂 Import CGM Data</h2>

              @if (!parseResult()) {
                <!-- Upload area -->
                <div class="grid grid-cols-2 gap-3 mb-4">
                  <div class="border-2 border-dashed border-gray-200 rounded-xl p-4 text-center cursor-pointer hover:border-primary-300 hover:bg-primary-50/30 transition-all"
                    (click)="csvInput.click()">
                    <div class="text-2xl mb-1">📄</div>
                    <div class="text-xs font-semibold text-gray-700">Upload CSV</div>
                    <div class="text-[10px] text-gray-400">.csv from CGM app</div>
                  </div>
                  <div class="border-2 border-dashed border-gray-200 rounded-xl p-4 text-center cursor-pointer hover:border-primary-300 hover:bg-primary-50/30 transition-all"
                    (click)="pdfInput.click()">
                    <div class="text-2xl mb-1">📑</div>
                    <div class="text-xs font-semibold text-gray-700">Upload PDF Report</div>
                    <div class="text-[10px] text-gray-400">AGP / Clarity report</div>
                  </div>
                </div>
                <input #csvInput type="file" accept=".csv,.txt" (change)="onCSVSelected($event)" class="hidden">
                <input #pdfInput type="file" accept=".pdf" (change)="onPDFSelected($event)" class="hidden">
                <p class="text-[10px] text-gray-400 text-center">Supports Freestyle Libre, Dexcom, or any CSV with timestamp + glucose columns</p>

                @if (importError()) {
                  <div class="mt-3 p-2 bg-red-50 rounded-lg text-xs text-red-600">❌ {{ importError() }}</div>
                }
              } @else {
                <!-- Parse results -->
                <div class="space-y-2 mb-4">
                  <div class="flex items-center gap-2 text-xs text-green-700">
                    <span>✅</span> Format: <strong>{{ parseResult()!.format | titlecase }}</strong>
                  </div>
                  <div class="flex items-center gap-2 text-xs text-green-700">
                    <span>✅</span> Unit: <strong>{{ parseResult()!.unit }}</strong>
                  </div>
                  <div class="flex items-center gap-2 text-xs text-green-700">
                    <span>✅</span> Date range: <strong>{{ parseResult()!.dateRange.start }} → {{ parseResult()!.dateRange.end }}</strong>
                  </div>
                  <div class="flex items-center gap-2 text-xs text-green-700">
                    <span>✅</span> Readings: <strong>{{ parseResult()!.readings.length | number }}</strong>
                  </div>
                  @if (parseResult()!.duplicatesRemoved > 0) {
                    <div class="flex items-center gap-2 text-xs text-amber-600">
                      <span>⚠️</span> {{ parseResult()!.duplicatesRemoved }} duplicate readings will be skipped
                    </div>
                  }
                </div>

                @if (cgmService.importing()) {
                  <div class="mb-3">
                    <p class="text-xs text-green-600 font-medium mb-1">{{ cgmService.importMessage() }}</p>
                    <div class="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                      <div class="h-full bg-green-500 rounded-full transition-all" [style.width.%]="cgmService.importProgress()"></div>
                    </div>
                  </div>
                }

                <div class="flex gap-2">
                  <button (click)="importData()" [disabled]="cgmService.importing()"
                    class="flex-1 py-2 text-sm font-semibold bg-gradient-to-r from-primary-400 to-primary-500 text-white rounded-xl shadow-lg shadow-primary-300 disabled:opacity-50">
                    🚀 Import {{ parseResult()!.readings.length | number }} Readings
                  </button>
                  <button (click)="parseResult.set(null)" class="px-4 py-2 text-sm font-medium bg-gray-100 rounded-xl hover:bg-gray-200">
                    Cancel
                  </button>
                </div>
              }
            </div>
          </div>
        </div>
      }

      <!-- ═══════ MANUAL ENTRY MODAL ═══════ -->
      @if (showManualModal()) {
        <div class="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" (click)="showManualModal.set(false)">
          <div class="bg-white rounded-2xl shadow-xl max-w-md w-full" (click)="$event.stopPropagation()">
            <div class="p-5">
              <h2 class="text-base font-bold text-gray-800 mb-4">✏️ Enter Glucose Reading</h2>

              <div class="space-y-3">
                <!-- Glucose value + unit -->
                <div class="flex gap-2">
                  <div class="flex-1">
                    <label class="text-[10px] font-medium text-gray-500 uppercase">Glucose</label>
                    <input type="number" [(ngModel)]="manualGlucose" placeholder="120" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500">
                  </div>
                  <div class="w-24">
                    <label class="text-[10px] font-medium text-gray-500 uppercase">Unit</label>
                    <select [(ngModel)]="manualUnit" class="w-full px-2 py-2 text-sm border border-gray-200 rounded-lg">
                      <option value="mg/dL">mg/dL</option>
                      <option value="mmol/L">mmol/L</option>
                    </select>
                  </div>
                </div>

                <!-- Date + Time -->
                <div class="flex gap-2">
                  <div class="flex-1">
                    <label class="text-[10px] font-medium text-gray-500 uppercase">Date</label>
                    <input type="date" [(ngModel)]="manualDate" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg">
                  </div>
                  <div class="flex-1">
                    <label class="text-[10px] font-medium text-gray-500 uppercase">Time</label>
                    <input type="time" [(ngModel)]="manualTime" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg">
                  </div>
                </div>

                <!-- Context -->
                <div>
                  <label class="text-[10px] font-medium text-gray-500 uppercase mb-1 block">Context</label>
                  <div class="flex flex-wrap gap-1.5">
                    @for (ctx of mealContexts; track ctx.value) {
                      <button (click)="manualContext = ctx.value"
                        class="px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                        [class.bg-primary-500]="manualContext === ctx.value"
                        [class.text-white]="manualContext === ctx.value"
                        [class.bg-gray-100]="manualContext !== ctx.value"
                        [class.text-gray-600]="manualContext !== ctx.value">
                        {{ ctx.label }}
                      </button>
                    }
                  </div>
                </div>

                <!-- Notes -->
                <div>
                  <label class="text-[10px] font-medium text-gray-500 uppercase">Notes (optional)</label>
                  <input type="text" [(ngModel)]="manualNotes" placeholder="After morning walk..." class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg">
                </div>

                <button (click)="saveManualReading()" [disabled]="!manualGlucose || savingManual()"
                  class="w-full py-2.5 text-sm font-semibold bg-gradient-to-r from-primary-400 to-primary-500 text-white rounded-xl shadow-lg shadow-primary-300 disabled:opacity-50">
                  {{ savingManual() ? '⏳ Saving...' : '💾 Save Reading' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      }

      <!-- FAB Button -->
      <button (click)="showManualModal.set(true)" class="fixed bottom-24 right-4 w-14 h-14 rounded-2xl bg-gradient-to-r from-primary-400 to-primary-500 flex items-center justify-center text-white shadow-lg shadow-primary-300 lg:bottom-8">
        <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
      </button>

    </div>
  `,
  styles: [],
})
export class GlucoseComponent implements OnInit, AfterViewInit, OnDestroy {
  cgmService = inject(CgmService);
  private healthProfileService = inject(HealthProfileService);

  @ViewChild('glucoseChart') chartCanvas!: ElementRef<HTMLCanvasElement>;
  private chart: Chart | null = null;

  // State
  loading = signal(true);
  hasData = signal(false);
  latestGlucose = signal<number | null>(null);
  todaySummary = signal<DailySummary | null>(null);
  dailySummaries = signal<DailySummary[]>([]);
  mealCorrelations = signal<MealCorrelation[]>([]);
  foodScores = signal<FoodScore[]>([]);
  latestInsight = signal<GlucoseInsight | null>(null);
  importHistory = signal<any[]>([]);
  chartReadings = signal<CGMReading[]>([]);

  // UI state
  selectedRange = signal<number>(1);
  showImportModal = signal(false);
  showManualModal = signal(false);
  showFullInsight = signal(false);
  generatingInsight = signal(false);
  canGenerate = signal(true);
  cooldownDays = signal(0);
  parseResult = signal<ParseResult | null>(null);
  importError = signal('');
  savingManual = signal(false);

  // Manual entry form
  manualGlucose: number | null = null;
  manualUnit: 'mg/dL' | 'mmol/L' = 'mg/dL';
  manualDate = new Date().toISOString().split('T')[0];
  manualTime = new Date().toTimeString().slice(0, 5);
  manualContext = 'random';
  manualNotes = '';

  timeRanges = [
    { label: '1D', value: 1 },
    { label: '7D', value: 7 },
    { label: '14D', value: 14 },
    { label: '30D', value: 30 },
  ];

  mealContexts = [
    { value: 'fasting', label: 'Fasting' },
    { value: 'pre_meal', label: 'Pre-meal' },
    { value: 'post_meal_1h', label: '1h Post-meal' },
    { value: 'post_meal_2h', label: '2h Post-meal' },
    { value: 'random', label: 'Random' },
  ];

  // Computed
  periodStats = computed(() => {
    return this.cgmService.computePeriodStats(this.dailySummaries());
  });

  periodTIR = computed(() => {
    const summaries = this.dailySummaries();
    if (summaries.length === 0) return { veryLow: 0, low: 0, inRange: 0, high: 0, veryHigh: 0 };
    const avg = (arr: number[]) => arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0;
    return {
      veryLow: Math.round(avg(summaries.map(s => s.time_very_low)) * 10) / 10,
      low: Math.round(avg(summaries.map(s => s.time_low)) * 10) / 10,
      inRange: Math.round(avg(summaries.map(s => s.time_in_range)) * 10) / 10,
      high: Math.round(avg(summaries.map(s => s.time_high)) * 10) / 10,
      veryHigh: Math.round(avg(summaries.map(s => s.time_very_high)) * 10) / 10,
    };
  });

  foodScoreGroups = computed(() => {
    const scores = this.foodScores();
    return [
      { label: 'Excellent', description: '<30 spike', emoji: '✅', color: '#16a34a', bg: '#f0fdf4', items: scores.filter(s => s.glucose_impact === 'excellent') },
      { label: 'Good', description: '30-50 spike', emoji: '🟢', color: '#2563eb', bg: '#eff6ff', items: scores.filter(s => s.glucose_impact === 'good') },
      { label: 'Moderate', description: '50-80 spike', emoji: '🟡', color: '#d97706', bg: '#fffbeb', items: scores.filter(s => s.glucose_impact === 'moderate') },
      { label: 'High', description: '80+ spike', emoji: '🔴', color: '#dc2626', bg: '#fef2f2', items: scores.filter(s => s.glucose_impact === 'high' || s.glucose_impact === 'very_high') },
    ];
  });

  async ngOnInit() {
    await this.loadData();
  }

  ngAfterViewInit() {
    // Chart will be rendered after data loads
  }

  ngOnDestroy() {
    this.chart?.destroy();
  }

  async loadData() {
    this.loading.set(true);
    try {
      const has = await this.cgmService.hasCGMData();
      this.hasData.set(has);
      if (!has) { this.loading.set(false); return; }

      const today = new Date().toISOString().split('T')[0];
      const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString().split('T')[0];

      const [latest, todaySum, summaries, correlations, scores, insight, history, readings] = await Promise.all([
        this.cgmService.getLatestReading(),
        this.cgmService.getDailySummary(today),
        this.cgmService.getDailySummaries(daysAgo(14), today),
        this.cgmService.getMealCorrelations(daysAgo(14), today),
        this.cgmService.getFoodScores(),
        this.cgmService.getLatestInsight(),
        this.cgmService.getImportHistory(),
        this.cgmService.getReadings(daysAgo(1), today),
      ]);

      this.latestGlucose.set(latest?.glucose_mg_dl ?? null);
      this.todaySummary.set(todaySum);
      this.dailySummaries.set(summaries);
      this.mealCorrelations.set(correlations);
      this.foodScores.set(scores);
      this.latestInsight.set(insight);
      this.importHistory.set(history);
      this.chartReadings.set(readings);

      const canGen = await this.cgmService.canGenerateInsight();
      this.canGenerate.set(canGen);
      if (!canGen && insight?.created_at) {
        const daysSince = Math.floor((Date.now() - new Date(insight.created_at).getTime()) / 86400000);
        this.cooldownDays.set(Math.max(0, 6 - daysSince));
      }

      // Render chart after data is loaded
      setTimeout(() => this.renderChart(), 100);
    } catch (err) {
      console.error('Error loading CGM data:', err);
    }
    this.loading.set(false);
  }

  async setTimeRange(days: number) {
    this.selectedRange.set(days);
    const today = new Date().toISOString().split('T')[0];
    const start = new Date(Date.now() - days * 86400000).toISOString().split('T')[0];

    const [readings, summaries] = await Promise.all([
      this.cgmService.getReadings(start, today),
      this.cgmService.getDailySummaries(start, today),
    ]);

    this.chartReadings.set(readings);
    this.dailySummaries.set(summaries);
    this.renderChart();
  }

  // ============================
  // CHART
  // ============================

  renderChart() {
    if (!this.chartCanvas?.nativeElement) return;
    this.chart?.destroy();

    const readings = this.chartReadings();
    if (readings.length === 0) return;

    // Downsample for 14D+ views
    let displayReadings = readings;
    if (readings.length > 500) {
      const step = Math.ceil(readings.length / 500);
      displayReadings = readings.filter((_, i) => i % step === 0);
    }

    const labels = displayReadings.map(r => new Date(r.reading_time));
    const values = displayReadings.map(r => r.glucose_mg_dl);

    const ctx = this.chartCanvas.nativeElement.getContext('2d')!;

    this.chart = new Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          data: values,
          borderColor: '#16a34a',
          backgroundColor: 'rgba(22, 163, 74, 0.08)',
          borderWidth: 1.5,
          pointRadius: 0,
          fill: true,
          tension: 0.3,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'nearest', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              title: (items) => {
                const val = items[0]?.parsed?.x;
                if (val == null) return '';
                const d = new Date(val);
                return d.toLocaleString();
              },
              label: (item) => `${item.parsed.y} mg/dL`,
            },
          },
        },
        scales: {
          x: {
            type: 'time',
            time: { unit: this.selectedRange() <= 1 ? 'hour' : 'day' },
            grid: { display: false },
            ticks: { font: { size: 10 }, maxTicksLimit: 8 },
          },
          y: {
            min: 40,
            max: 300,
            grid: { color: (ctx) => {
              const v = ctx.tick.value;
              if (v === 70 || v === 180) return '#16a34a40';
              if (v === 54 || v === 250) return '#dc262640';
              return '#e5e7eb30';
            }},
            ticks: {
              font: { size: 10 },
              callback: (v: any) => {
                if (v === 54) return '54 🔴';
                if (v === 70) return '70';
                if (v === 180) return '180';
                if (v === 250) return '250 🔴';
                return v;
              },
            },
          },
        },
      },
    });
  }

  // ============================
  // IMPORT HANDLERS
  // ============================

  async onCSVSelected(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.importError.set('');

    try {
      const content = await file.text();
      const result = await this.cgmService.parseCSV(content, file.name);
      if (result.readings.length === 0) {
        this.importError.set('No valid glucose readings found in this file');
        return;
      }
      this.parseResult.set(result);
    } catch (err: any) {
      this.importError.set(err.message || 'Failed to parse CSV file');
    }
  }

  async onPDFSelected(event: Event) {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    this.importError.set('');

    try {
      const buffer = await file.arrayBuffer();
      const base64 = btoa(String.fromCharCode(...new Uint8Array(buffer)));
      const result = await this.cgmService.extractFromPDF(base64, file.name);
      if (!result || result.readings.length === 0) {
        this.importError.set('Could not extract glucose data from this PDF');
        return;
      }
      this.parseResult.set(result);
    } catch (err: any) {
      this.importError.set(err.message || 'Failed to extract PDF data');
    }
  }

  async importData() {
    const result = this.parseResult();
    if (!result) return;

    const importResult = await this.cgmService.importReadings(
      result.readings,
      result.readings[0]?.source || 'generic_csv',
      'CGM Import'
    );

    if (importResult.success) {
      this.showImportModal.set(false);
      this.parseResult.set(null);
      await this.loadData();
    } else {
      this.importError.set(importResult.error || 'Import failed');
    }
  }

  // ============================
  // MANUAL ENTRY
  // ============================

  async saveManualReading() {
    if (!this.manualGlucose) return;
    this.savingManual.set(true);

    try {
      await this.cgmService.addManualReading({
        glucose: this.manualGlucose,
        unit: this.manualUnit,
        date: this.manualDate,
        time: this.manualTime,
        meal_context: this.manualContext,
        notes: this.manualNotes,
      });

      this.showManualModal.set(false);
      this.manualGlucose = null;
      this.manualNotes = '';
      await this.loadData();
    } catch (err) {
      console.error('Error saving manual reading:', err);
    }
    this.savingManual.set(false);
  }

  // ============================
  // AI INSIGHT
  // ============================

  async generateInsight() {
    this.generatingInsight.set(true);
    try {
      const result = await this.cgmService.generateGlucoseInsight('weekly');
      if (result) {
        this.latestInsight.set(result);
        this.canGenerate.set(false);
        this.cooldownDays.set(6);
      }
    } catch (err) {
      console.error('Error generating insight:', err);
    }
    this.generatingInsight.set(false);
  }

  // ============================
  // HELPERS
  // ============================

  getGlucoseColor(value: number | null): string {
    if (!value) return '#94a3b8';
    if (value < 54) return '#dc2626';
    if (value < 70) return '#f59e0b';
    if (value <= 180) return '#16a34a';
    if (value <= 250) return '#f97316';
    return '#dc2626';
  }

  getGlucoseLabel(value: number | null): string {
    if (!value) return '';
    if (value < 54) return '🔴 Very Low';
    if (value < 70) return '⚠️ Low';
    if (value <= 140) return '✅ Good';
    if (value <= 180) return '🟡 Elevated';
    if (value <= 250) return '🟠 High';
    return '🔴 Very High';
  }

  getTIRColor(tir: number): string {
    if (tir >= 80) return '#16a34a';
    if (tir >= 60) return '#f59e0b';
    return '#dc2626';
  }

  getCVColor(cv: number): string {
    if (cv < 36) return '#16a34a';
    if (cv < 50) return '#f59e0b';
    return '#dc2626';
  }

  getSpikeColor(rise: number): string {
    if (rise < 30) return '#16a34a';
    if (rise < 50) return '#2563eb';
    if (rise < 80) return '#d97706';
    return '#dc2626';
  }

  getScoreColor(score: number): string {
    if (score >= 80) return '#16a34a';
    if (score >= 60) return '#2563eb';
    if (score >= 40) return '#d97706';
    return '#dc2626';
  }

  getScoreBg(score: number): string {
    if (score >= 80) return '#f0fdf4';
    if (score >= 60) return '#eff6ff';
    if (score >= 40) return '#fffbeb';
    return '#fef2f2';
  }

  getMealEmoji(slot: string): string {
    const map: Record<string, string> = {
      breakfast: '🥤', morning_snack: '🍎', lunch: '🍛',
      afternoon_snack: '☕', dinner: '🍽️', evening_snack: '🥟',
    };
    return map[slot] || '🍴';
  }

  getGradeBg(grade: string): string {
    const map: Record<string, string> = { A: '#dcfce7', B: '#dbeafe', C: '#fef3c7', D: '#fed7aa', F: '#fecaca' };
    return map[grade] || '#f3f4f6';
  }

  getGradeColor(grade: string): string {
    const map: Record<string, string> = { A: '#16a34a', B: '#2563eb', C: '#d97706', D: '#ea580c', F: '#dc2626' };
    return map[grade] || '#6b7280';
  }
}
