import { Component, OnInit, signal, computed, ElementRef, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LongitudinalService } from '../../core/services/longitudinal.service';
import {
  LongitudinalSummary,
  BiomarkerTimeline,
  TreatmentTarget,
  TrendDirection,
  TargetStatus,
  BIOMARKER_CATEGORY_LABELS,
  BIOMARKER_CATEGORY_ICONS,
  BIOMARKER_CATEGORY_ORDER,
  TREND_LABELS,
  TREND_COLORS,
  TREND_ICONS,
  TARGET_STATUS_LABELS,
  TARGET_STATUS_COLORS,
} from '../../core/models/longitudinal.model';
import { Chart, registerables } from 'chart.js';

Chart.register(...registerables);

type PageState = 'loading' | 'empty' | 'needs_init' | 'initializing' | 'ready';

interface CategoryGroup {
  key: string;
  label: string;
  icon: string;
  timelines: BiomarkerTimeline[];
  overallTrend: TrendDirection;
  expanded: boolean;
}

@Component({
  selector: 'app-longitudinal',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="space-y-6 animate-fade-in">

      <!-- ============================================ -->
      <!-- Header                                        -->
      <!-- ============================================ -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-4 sm:px-0">
        <div>
          <h1 class="font-display text-2xl font-bold text-gray-900">Biomarker Trends</h1>
          <p class="text-sm text-gray-500 mt-1">
            @if (pageState() === 'ready') {
              Track your biomarker changes across reports
            } @else if (pageState() === 'loading' || pageState() === 'initializing') {
              Loading your biomarker data...
            } @else {
              Upload blood reports to start tracking health trends
            }
          </p>
        </div>
        @if (pageState() === 'ready') {
          <a
            routerLink="/export"
            class="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 text-xs text-gray-500 hover:text-primary-600 font-medium bg-white border border-gray-200 rounded-xl hover:border-primary-200 hover:bg-primary-50 transition-all min-h-[44px]"
          >
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
            </svg>
            Export PDF
          </a>
        }
      </div>

      <!-- ============================================ -->
      <!-- LOADING STATE                                 -->
      <!-- ============================================ -->
      @if (pageState() === 'loading') {
        <div class="space-y-4">
          @for (i of [1,2,3]; track i) {
            <div class="bg-white border border-gray-100 rounded-xl p-6 animate-pulse">
              <div class="h-4 bg-gray-100 rounded w-1/3 mb-3"></div>
              <div class="h-3 bg-gray-50 rounded w-2/3"></div>
            </div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- EMPTY STATE — No reports at all               -->
      <!-- ============================================ -->
      @if (pageState() === 'empty') {
        <div class="bg-white border border-gray-100 rounded-xl p-8 text-center">
          <div class="text-4xl mb-3">📊</div>
          <h3 class="text-sm font-semibold text-gray-900 mb-2">No Biomarker Data Yet</h3>
          <p class="text-xs text-gray-500 max-w-md mx-auto">
            Upload at least 2 blood reports to see trends. Your first report establishes a baseline,
            and subsequent reports reveal how your health is changing over time.
          </p>
        </div>
      }

      <!-- ============================================ -->
      <!-- NEEDS INIT — Has reports but no backfill      -->
      <!-- ============================================ -->
      @if (pageState() === 'needs_init') {
        <div class="bg-white border border-blue-100 rounded-xl p-8 text-center">
          <div class="text-4xl mb-3">🔄</div>
          <h3 class="text-sm font-semibold text-gray-900 mb-2">Initialize Health Trends</h3>
          <p class="text-xs text-gray-500 max-w-md mx-auto mb-4">
            We found blood reports in your account. Click below to process them and start tracking biomarker trends.
          </p>
          <button
            (click)="initializeBackfill()"
            class="px-4 py-2 bg-primary-600 text-white text-xs font-medium rounded-lg hover:bg-primary-700 transition-colors"
          >
            Initialize Trends
          </button>
        </div>
      }

      <!-- ============================================ -->
      <!-- INITIALIZING STATE                            -->
      <!-- ============================================ -->
      @if (pageState() === 'initializing') {
        <div class="bg-white border border-blue-100 rounded-xl p-8 text-center">
          <div class="flex items-center justify-center gap-2 mb-3">
            <div class="w-5 h-5 border-2 border-primary-600 border-t-transparent rounded-full animate-spin"></div>
            <span class="text-sm font-medium text-gray-700">Processing your reports...</span>
          </div>
          <p class="text-xs text-gray-500">This may take a moment for the first time.</p>
        </div>
      }

      <!-- ============================================ -->
      <!-- READY STATE — Main Content                    -->
      <!-- ============================================ -->
      @if (pageState() === 'ready' && summary()) {

        <!-- =========================================== -->
        <!-- SECTION A: Overview Stat Cards               -->
        <!-- =========================================== -->
        <div class="grid grid-cols-3 gap-3 sm:gap-4">
          <!-- Improved -->
          <div class="bg-white border border-gray-100 rounded-2xl p-5 text-center">
            <div class="w-12 h-12 mx-auto mb-3 rounded-2xl bg-green-50 flex items-center justify-center">
              <svg class="w-6 h-6 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"/>
              </svg>
            </div>
            <div class="text-2xl font-bold text-gray-900">{{ summary()!.improving_count }}</div>
            <div class="text-xs text-green-600 font-medium mt-1">Improved</div>
          </div>
          <!-- Needs Focus -->
          <div class="bg-white border border-gray-100 rounded-2xl p-5 text-center">
            <div class="w-12 h-12 mx-auto mb-3 rounded-2xl bg-red-50 flex items-center justify-center">
              <svg class="w-6 h-6 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/>
              </svg>
            </div>
            <div class="text-2xl font-bold text-gray-900">{{ summary()!.worsening_count }}</div>
            <div class="text-xs text-red-500 font-medium mt-1">Needs Focus</div>
          </div>
          <!-- Total Tracked -->
          <div class="bg-white border border-gray-100 rounded-2xl p-5 text-center">
            <div class="w-12 h-12 mx-auto mb-3 rounded-2xl bg-blue-50 flex items-center justify-center">
              <svg class="w-6 h-6 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
              </svg>
            </div>
            <div class="text-2xl font-bold text-gray-900">{{ summary()!.timelines.length }}</div>
            <div class="text-xs text-gray-500 font-medium mt-1">Total Tracked</div>
          </div>
        </div>

        <!-- Secondary stat row: Reports + Targets -->
        <div class="grid grid-cols-2 gap-3">
          <!-- Reports -->
          <div class="bg-white border border-gray-100 rounded-xl p-4 flex items-center gap-3">
            <div class="w-10 h-10 rounded-xl bg-purple-50 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
              </svg>
            </div>
            <div>
              <div class="text-lg font-bold text-gray-900">{{ summary()!.report_count }}</div>
              <div class="text-xs text-gray-500 font-medium">Reports</div>
              @if (summary()!.date_range_start && summary()!.date_range_end) {
                <div class="text-[10px] text-gray-400 mt-0.5">{{ formatDateShort(summary()!.date_range_start!) }} - {{ formatDateShort(summary()!.date_range_end!) }}</div>
              }
            </div>
          </div>
          <!-- Targets -->
          @if (summary()!.targets.length > 0) {
            <div class="bg-white border border-gray-100 rounded-xl p-4 flex items-center gap-3">
              <div class="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center shrink-0">
                <svg class="w-5 h-5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z"/>
                </svg>
              </div>
              <div>
                <div class="text-lg font-bold text-gray-900">{{ summary()!.target_achieved_count }}/{{ summary()!.targets.length }}</div>
                <div class="text-xs text-gray-500 font-medium">Targets Achieved</div>
              </div>
            </div>
          }
        </div>

        <!-- Overall trajectory badge -->
        @if (overallTrajectory()) {
          <div class="flex justify-center">
            <div class="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl text-sm font-semibold border shadow-sm"
              [class]="trajectoryBadgeClass()">
              <span class="text-base">{{ trajectoryIcon() }}</span>
              <span>Overall: {{ uppercase(overallTrajectory()!) }}</span>
            </div>
          </div>
        }

        <!-- =========================================== -->
        <!-- SECTION B: AI Trend Analysis                 -->
        <!-- =========================================== -->
        <div class="bg-white border border-gray-100 rounded-xl overflow-hidden">
          <button
            class="w-full flex items-center justify-between px-5 py-4 hover:bg-gray-50 transition-colors"
            (click)="aiSectionExpanded.set(!aiSectionExpanded())"
          >
            <div class="flex items-center gap-2">
              <span class="text-lg">🧠</span>
              <span class="text-sm font-semibold text-gray-900">AI Trend Analysis</span>
              @if (aiAnalysis()) {
                <span class="text-[10px] px-2 py-0.5 rounded-full bg-green-50 text-green-700 border border-green-200">Cached</span>
              }
            </div>
            <svg class="w-4 h-4 text-gray-400 transition-transform" [class.rotate-180]="aiSectionExpanded()" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
          </button>

          @if (aiSectionExpanded()) {
            <div class="border-t border-gray-100 px-5 py-4 space-y-4">
              @if (!aiAnalysis() && !aiLoading() && !aiError()) {
                <!-- Not loaded yet -->
                @if (summary()!.report_count >= 2) {
                  <div class="text-center py-4">
                    <p class="text-xs text-gray-500 mb-3">Get AI-powered insights about your biomarker trends</p>
                    <button
                      (click)="runAIAnalysis()"
                      class="px-4 py-2 bg-primary-600 text-white text-xs font-medium rounded-lg hover:bg-primary-700 transition-colors"
                    >
                      Analyze Trends
                    </button>
                  </div>
                } @else {
                  <p class="text-xs text-gray-500 text-center py-4">Upload at least 2 reports to enable AI trend analysis.</p>
                }
              }

              @if (aiLoading()) {
                <div class="flex items-center justify-center gap-2 py-6">
                  <div class="w-4 h-4 border-2 border-primary-600 border-t-transparent rounded-full animate-spin"></div>
                  <span class="text-xs text-gray-600">Analyzing {{ summary()!.timelines.length }} biomarkers across {{ summary()!.report_count }} reports...</span>
                </div>
              }

              @if (aiError()) {
                <div class="bg-red-50 border border-red-200 rounded-lg p-3 text-center">
                  <p class="text-xs text-red-700 mb-2">{{ aiError() }}</p>
                  <button (click)="runAIAnalysis()" class="text-xs text-red-600 font-medium hover:underline">Retry</button>
                </div>
              }

              @if (aiAnalysis()) {
                <!-- Executive Summary -->
                <div class="bg-gradient-to-r from-primary-50 to-blue-50 border border-primary-100 rounded-lg p-4">
                  <div class="flex items-center gap-2 mb-2">
                    <span class="text-sm font-semibold text-primary-900">Summary</span>
                    @if (aiAnalysis().confidence) {
                      <span class="text-[10px] px-1.5 py-0.5 rounded-full bg-white/60 text-primary-700">{{ aiAnalysis().confidence }} confidence</span>
                    }
                  </div>
                  <p class="text-xs text-gray-700 leading-relaxed">{{ aiAnalysis().executive_summary }}</p>
                </div>

                <!-- Key Wins -->
                @if (aiAnalysis().key_wins?.length) {
                  <div>
                    <h4 class="text-xs font-semibold text-gray-700 mb-2">🏆 Key Wins</h4>
                    <div class="space-y-2">
                      @for (win of aiAnalysis().key_wins; track win.title) {
                        <div class="bg-green-50 border border-green-200 rounded-lg p-3">
                          <div class="flex items-center gap-2 mb-1">
                            <span class="text-xs font-semibold text-green-800">{{ win.title }}</span>
                            @if (win.significance === 'high') {
                              <span class="text-[9px] px-1.5 py-0.5 rounded-full bg-green-100 text-green-700">High Impact</span>
                            }
                          </div>
                          <p class="text-[11px] text-green-700 leading-relaxed">{{ win.detail }}</p>
                          @if (win.biomarkers?.length) {
                            <div class="flex flex-wrap gap-1 mt-1.5">
                              @for (b of win.biomarkers; track b) {
                                <span class="text-[9px] px-1.5 py-0.5 rounded bg-green-100 text-green-600">{{ b }}</span>
                              }
                            </div>
                          }
                        </div>
                      }
                    </div>
                  </div>
                }

                <!-- Key Concerns -->
                @if (aiAnalysis().key_concerns?.length) {
                  <div>
                    <h4 class="text-xs font-semibold text-gray-700 mb-2">⚠️ Key Concerns</h4>
                    <div class="space-y-2">
                      @for (concern of aiAnalysis().key_concerns; track concern.title) {
                        <div class="border rounded-lg p-3"
                          [class]="concern.urgency === 'urgent' ? 'bg-red-50 border-red-200' : concern.urgency === 'discuss_with_doctor' ? 'bg-amber-50 border-amber-200' : 'bg-yellow-50 border-yellow-200'">
                          <div class="flex items-center gap-2 mb-1">
                            <span class="text-xs font-semibold" [class]="concern.urgency === 'urgent' ? 'text-red-800' : 'text-amber-800'">{{ concern.title }}</span>
                            <span class="text-[9px] px-1.5 py-0.5 rounded-full"
                              [class]="concern.urgency === 'urgent' ? 'bg-red-100 text-red-700' : concern.urgency === 'discuss_with_doctor' ? 'bg-amber-100 text-amber-700' : 'bg-yellow-100 text-yellow-700'">
                              {{ concern.urgency === 'discuss_with_doctor' ? 'Discuss with Doctor' : concern.urgency === 'urgent' ? 'Urgent' : 'Monitor' }}
                            </span>
                          </div>
                          <p class="text-[11px] leading-relaxed" [class]="concern.urgency === 'urgent' ? 'text-red-700' : 'text-amber-700'">{{ concern.detail }}</p>
                          @if (concern.suggested_action) {
                            <p class="text-[10px] mt-1.5 font-medium" [class]="concern.urgency === 'urgent' ? 'text-red-600' : 'text-amber-600'">💡 {{ concern.suggested_action }}</p>
                          }
                        </div>
                      }
                    </div>
                  </div>
                }

                <!-- Treatment Assessment -->
                @if (aiAnalysis().treatment_assessment && aiAnalysis().treatment_assessment.overall_effectiveness !== 'no_targets') {
                  <div>
                    <h4 class="text-xs font-semibold text-gray-700 mb-2">💊 Treatment Assessment</h4>
                    <div class="bg-blue-50 border border-blue-200 rounded-lg p-3">
                      <div class="flex items-center gap-2 mb-2">
                        <span class="text-[10px] px-2 py-0.5 rounded-full font-medium"
                          [class]="aiAnalysis().treatment_assessment.overall_effectiveness === 'effective' ? 'bg-green-100 text-green-700' : aiAnalysis().treatment_assessment.overall_effectiveness === 'partially_effective' ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-700'">
                          {{ titlecase(aiAnalysis().treatment_assessment.overall_effectiveness) }}
                        </span>
                      </div>
                      <p class="text-[11px] text-blue-700 leading-relaxed">{{ aiAnalysis().treatment_assessment.summary }}</p>
                      @if (aiAnalysis().treatment_assessment.by_target?.length) {
                        <div class="mt-3 space-y-2">
                          @for (target of aiAnalysis().treatment_assessment.by_target; track target.biomarker) {
                            <div class="flex items-center gap-2 text-[10px]">
                              <span class="font-medium text-blue-800 w-28 truncate">{{ target.biomarker }}</span>
                              <div class="flex-1 h-2 bg-blue-100 rounded-full overflow-hidden">
                                <div class="h-full rounded-full transition-all"
                                  [class]="target.on_track ? 'bg-green-500' : 'bg-amber-500'"
                                  [style.width.%]="Math.min(Math.max(target.progress_pct || 0, 0), 100)"></div>
                              </div>
                              <span class="text-blue-600 w-10 text-right">{{ target.progress_pct || 0 }}%</span>
                            </div>
                          }
                        </div>
                      }
                    </div>
                  </div>
                }

                <!-- Cross-Correlations -->
                @if (aiAnalysis().cross_correlations?.length) {
                  <div>
                    <h4 class="text-xs font-semibold text-gray-700 mb-2">🔗 Cross-Correlations</h4>
                    <div class="space-y-2">
                      @for (corr of aiAnalysis().cross_correlations; track corr.pattern) {
                        <div class="bg-purple-50 border border-purple-200 rounded-lg p-3">
                          <p class="text-[11px] text-purple-800 font-medium mb-1">{{ corr.pattern }}</p>
                          <p class="text-[10px] text-purple-600">{{ corr.clinical_significance }}</p>
                          <div class="flex flex-wrap gap-1 mt-1.5">
                            @for (b of corr.biomarkers; track b) {
                              <span class="text-[9px] px-1.5 py-0.5 rounded bg-purple-100 text-purple-600">{{ b }}</span>
                            }
                          </div>
                        </div>
                      }
                    </div>
                  </div>
                }

                <!-- Next Steps -->
                @if (aiAnalysis().next_steps?.length) {
                  <div>
                    <h4 class="text-xs font-semibold text-gray-700 mb-2">📋 Next Steps</h4>
                    <div class="space-y-1.5">
                      @for (step of aiAnalysis().next_steps; track step.action; let i = $index) {
                        <div class="flex items-start gap-2 bg-gray-50 border border-gray-100 rounded-lg p-2.5">
                          <span class="text-[10px] font-bold text-gray-400 mt-0.5">{{ i + 1 }}</span>
                          <div class="flex-1">
                            <p class="text-[11px] text-gray-800">{{ step.action }}</p>
                            <div class="flex items-center gap-2 mt-1">
                              <span class="text-[9px] px-1.5 py-0.5 rounded-full"
                                [class]="step.priority === 'high' ? 'bg-red-50 text-red-600' : step.priority === 'medium' ? 'bg-yellow-50 text-yellow-600' : 'bg-gray-100 text-gray-500'">
                                {{ step.priority }}
                              </span>
                              @if (step.timeframe) {
                                <span class="text-[9px] text-gray-400">{{ step.timeframe }}</span>
                              }
                            </div>
                          </div>
                        </div>
                      }
                    </div>
                  </div>
                }

                <!-- Retest Recommendations -->
                @if (aiAnalysis().retest_recommendations?.length) {
                  <div>
                    <h4 class="text-xs font-semibold text-gray-700 mb-2">🔬 Retest Recommendations</h4>
                    <div class="overflow-x-auto">
                      <table class="w-full text-[11px]">
                        <thead>
                          <tr class="border-b border-gray-200">
                            <th class="text-left py-1.5 font-semibold text-gray-600 pr-4">Test</th>
                            <th class="text-left py-1.5 font-semibold text-gray-600 pr-4">When</th>
                            <th class="text-left py-1.5 font-semibold text-gray-600">Reason</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (rec of aiAnalysis().retest_recommendations; track rec.test) {
                            <tr class="border-b border-gray-50">
                              <td class="py-1.5 pr-4 font-medium text-gray-800">{{ rec.test }}</td>
                              <td class="py-1.5 pr-4 text-gray-600">{{ rec.when }}</td>
                              <td class="py-1.5 text-gray-500">{{ rec.reason }}</td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  </div>
                }

                <!-- Health Age Assessment -->
                @if (aiAnalysis().health_age_assessment) {
                  <div class="bg-gradient-to-r from-teal-50 to-cyan-50 border border-teal-200 rounded-lg p-3">
                    <p class="text-[11px] text-teal-800 leading-relaxed">🧬 {{ aiAnalysis().health_age_assessment }}</p>
                  </div>
                }

                <!-- Refresh button -->
                <div class="text-center pt-2">
                  <button (click)="runAIAnalysis()" class="text-[10px] text-gray-400 hover:text-primary-600 transition-colors">
                    🔄 Refresh Analysis
                  </button>
                </div>
              }
            </div>
          }
        </div>

        <!-- =========================================== -->
        <!-- SECTION C: Category Overview                 -->
        <!-- =========================================== -->
        <div class="space-y-3">
          @for (group of categoryGroups(); track group.key) {
            <div class="bg-white border border-gray-100 rounded-xl overflow-hidden">
              <!-- Category Header -->
              <button
                class="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors"
                (click)="toggleCategory(group.key)"
              >
                <div class="flex items-center gap-2">
                  <span class="text-base">{{ group.icon }}</span>
                  <span class="text-sm font-semibold text-gray-900">{{ group.label }}</span>
                  <span class="text-[10px] text-gray-400">({{ group.timelines.length }})</span>
                </div>
                <div class="flex items-center gap-2">
                  <span class="text-[10px] px-2 py-0.5 rounded-full border font-medium" [class]="getTrendClass(group.overallTrend)">
                    {{ getTrendIcon(group.overallTrend) }} {{ getTrendLabel(group.overallTrend) }}
                  </span>
                  <svg class="w-4 h-4 text-gray-400 transition-transform" [class.rotate-180]="group.expanded" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                </div>
              </button>

              <!-- Category Body -->
              @if (group.expanded) {
                <div class="border-t border-gray-100">
                  <!-- Biomarker rows -->
                  <div class="divide-y divide-gray-50">
                    @for (tl of group.timelines; track tl.biomarker_name) {
                      <div class="px-4 py-2.5 flex items-center gap-3 text-xs"
                        [class]="tl.trend === 'improving' ? 'bg-green-50/40' : tl.trend === 'worsening' ? 'bg-red-50/40' : ''">
                        <!-- Name -->
                        <span class="font-medium text-gray-800 w-36 truncate" [title]="tl.biomarker_name">{{ tl.biomarker_name }}</span>
                        <!-- Value change -->
                        <span class="text-gray-500 w-40 truncate">
                          @if (tl.previous_value != null) {
                            {{ tl.data_points[0].value }} → {{ tl.latest_value }} {{ tl.unit || '' }}
                          } @else {
                            {{ tl.latest_value }} {{ tl.unit || '' }}
                          }
                        </span>
                        <!-- Change pct -->
                        <span class="w-16 text-right font-medium"
                          [class]="tl.trend === 'improving' ? 'text-green-700' : tl.trend === 'worsening' ? 'text-red-700' : 'text-gray-500'">
                          @if (tl.change_percent != null) {
                            {{ tl.change_percent >= 0 ? '+' : '' }}{{ tl.change_percent }}%
                          } @else {
                            —
                          }
                        </span>
                        <!-- Trend icon -->
                        <span class="text-sm">
                          @if (tl.trend === 'improving') { ✅ }
                          @else if (tl.trend === 'worsening') { ⚠️ }
                          @else if (tl.trend === 'stable') { ➡️ }
                          @else { 🔄 }
                        </span>
                        <!-- Points count -->
                        <span class="text-[9px] text-gray-400 hidden sm:inline">{{ tl.data_points.length }} pts</span>
                      </div>
                    }
                  </div>

                  <!-- Chart area -->
                  <div class="p-4 border-t border-gray-100">
                    <div class="flex items-center gap-2 mb-3">
                      <span class="text-[10px] font-medium text-gray-500">Chart View:</span>
                      <button
                        class="text-[10px] px-2 py-0.5 rounded-full border transition-colors"
                        [class]="chartViewMode() === 'combined' ? 'bg-primary-50 text-primary-700 border-primary-200' : 'text-gray-500 border-gray-200 hover:bg-gray-50'"
                        (click)="chartViewMode.set('combined')"
                      >Combined</button>
                      <button
                        class="text-[10px] px-2 py-0.5 rounded-full border transition-colors"
                        [class]="chartViewMode() === 'individual' ? 'bg-primary-50 text-primary-700 border-primary-200' : 'text-gray-500 border-gray-200 hover:bg-gray-50'"
                        (click)="chartViewMode.set('individual')"
                      >Individual</button>
                    </div>

                    @if (chartViewMode() === 'combined') {
                      <div class="relative h-[260px]">
                        <canvas [id]="'chart-' + group.key"></canvas>
                      </div>
                    } @else {
                      @for (tl of group.timelines; track tl.biomarker_name) {
                        <div class="mb-4 last:mb-0">
                          <div class="flex items-center justify-between mb-1">
                            <span class="text-[11px] font-semibold text-gray-800">{{ tl.biomarker_name }}</span>
                            <div class="flex items-center gap-2 text-[10px] text-gray-500">
                              @if (tl.previous_value != null) {
                                <span>Change: <span [class]="tl.trend === 'improving' ? 'text-green-600 font-medium' : tl.trend === 'worsening' ? 'text-red-600 font-medium' : 'text-gray-600 font-medium'">{{ tl.change_percent != null ? (tl.change_percent >= 0 ? '+' : '') + tl.change_percent + '%' : '—' }}</span></span>
                              }
                              @if (tl.ref_min != null || tl.ref_max != null) {
                                <span>Ref: {{ tl.ref_min ?? '?' }}–{{ tl.ref_max ?? '?' }} {{ tl.unit || '' }}</span>
                              }
                            </div>
                          </div>
                          <div class="relative h-[200px]">
                            <canvas [id]="'chart-ind-' + group.key + '-' + sanitizeId(tl.biomarker_name)"></canvas>
                          </div>
                          @for (target of getTargetForBiomarker(tl.biomarker_name); track target.id) {
                            <div class="mt-1 text-[10px] text-blue-600">🎯 Target: {{ target.target_value }} {{ tl.unit || '' }} | Progress: {{ target.progress_pct || 0 }}%</div>
                          }
                        </div>
                      }
                    }
                  </div>
                </div>
              }
            </div>
          }
        </div>

        <!-- =========================================== -->
        <!-- SECTION E: Treatment Target Progress         -->
        <!-- =========================================== -->
        @if (summary()!.targets.length > 0) {
          <div>
            <h3 class="text-sm font-semibold text-gray-900 mb-3">🎯 Treatment Targets</h3>
            <div class="space-y-3">
              @for (target of summary()!.targets; track target.id) {
                <div class="bg-white border border-gray-100 rounded-xl p-4">
                  <div class="flex items-center justify-between mb-2">
                    <span class="text-xs font-semibold text-gray-900">{{ target.biomarker_name }}</span>
                    <span class="text-[10px] px-2 py-0.5 rounded-full border font-medium" [class]="getTargetStatusClass(target.status)">
                      {{ getTargetStatusIcon(target.status) }} {{ getTargetStatusLabel(target.status) }}
                    </span>
                  </div>

                  <!-- Progress bar -->
                  <div class="flex items-center gap-3 mb-2">
                    <span class="text-[10px] text-gray-500 w-16">{{ target.baseline_value }} {{ target.baseline_unit || '' }}</span>
                    <div class="flex-1 h-3 bg-gray-100 rounded-full overflow-hidden relative">
                      <div class="h-full rounded-full transition-all duration-500"
                        [class]="getTargetProgressColor(target)"
                        [style.width.%]="Math.min(Math.max(target.progress_pct || 0, 0), 100)"></div>
                      @if (target.latest_value != null) {
                        <div class="absolute top-0 h-full w-0.5 bg-gray-700"
                          [style.left.%]="Math.min(Math.max(target.progress_pct || 0, 0), 100)"></div>
                      }
                    </div>
                    <span class="text-[10px] text-gray-500 w-16 text-right">{{ target.target_value ?? '?' }} {{ target.baseline_unit || '' }}</span>
                  </div>

                  <div class="flex items-center justify-between text-[10px] text-gray-500">
                    <span>
                      @if (target.latest_value != null) {
                        Current: <span class="font-medium text-gray-700">{{ target.latest_value }} {{ target.baseline_unit || '' }}</span>
                      } @else {
                        No follow-up data yet
                      }
                    </span>
                    <span>{{ target.progress_pct || 0 }}% progress</span>
                  </div>

                  @if (target.target_direction || target.target_deadline) {
                    <div class="flex items-center gap-3 mt-2 text-[9px] text-gray-400">
                      @if (target.target_direction) {
                        <span>Direction: {{ target.target_direction === 'lower' ? '↓ Lower' : target.target_direction === 'higher' ? '↑ Higher' : target.target_direction }}</span>
                      }
                      @if (target.target_deadline) {
                        <span>Deadline: {{ formatDateShort(target.target_deadline) }}</span>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        }

        <!-- =========================================== -->
        <!-- SECTION F: Report Timeline                   -->
        <!-- =========================================== -->
        <div>
          <h3 class="text-sm font-semibold text-gray-900 mb-3">📅 Report Timeline</h3>

          <!-- Timeline nodes -->
          @if (reportTimeline().length > 0) {
            <div class="bg-white border border-gray-100 rounded-xl p-4">
              <div class="flex items-start overflow-x-auto gap-0 pb-2">
                @for (report of reportTimeline(); track report.report_id; let i = $index; let last = $last) {
                  <div class="flex items-start flex-shrink-0">
                    <div class="flex flex-col items-center w-28">
                      <button
                        class="w-4 h-4 rounded-full border-2 transition-colors"
                        [class]="expandedReportId() === report.report_id ? 'bg-primary-600 border-primary-600' : 'bg-white border-primary-400 hover:bg-primary-50'"
                        (click)="toggleReportExpand(report.report_id)"
                      ></button>
                      <div class="text-center mt-2">
                        <div class="text-[10px] font-medium text-gray-700">{{ formatDateShort(report.date) }}</div>
                        <div class="text-[9px] text-gray-400 leading-tight mt-0.5">{{ report.biomarkerCount }} biomarkers</div>
                      </div>
                    </div>
                    @if (!last) {
                      <div class="w-8 h-0.5 bg-primary-200 mt-2 flex-shrink-0"></div>
                    }
                  </div>
                }
              </div>

              <!-- Expanded report details -->
              @if (expandedReportId()) {
                <div class="border-t border-gray-100 mt-3 pt-3">
                  @for (report of reportTimeline(); track report.report_id) {
                    @if (report.report_id === expandedReportId()) {
                      <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        @for (bio of report.biomarkers; track bio.name) {
                          <div class="text-[10px] p-1.5 rounded bg-gray-50">
                            <span class="font-medium text-gray-700">{{ bio.name }}</span>:
                            <span class="text-gray-600">{{ bio.value }} {{ bio.unit || '' }}</span>
                            @if (bio.status && bio.status !== 'normal' && bio.status !== 'good') {
                              <span class="text-[9px] ml-0.5" [class]="bio.status.includes('high') || bio.status.includes('low') ? 'text-red-500' : 'text-yellow-500'">[{{ bio.status }}]</span>
                            }
                          </div>
                        }
                      </div>
                    }
                  }
                </div>
              }
            </div>
          }

          <!-- Comparison selector -->
          @if (reportTimeline().length >= 2) {
            <div class="bg-white border border-gray-100 rounded-xl p-4 mt-3">
              <div class="flex items-center gap-2 mb-3">
                <span class="text-xs font-medium text-gray-700">Compare:</span>
                <select
                  class="text-xs border border-gray-200 rounded-lg px-2 py-1"
                  [ngModel]="compareFrom()"
                  (ngModelChange)="compareFrom.set($event)"
                >
                  @for (report of reportTimeline(); track report.report_id) {
                    <option [value]="report.report_id">{{ formatDateShort(report.date) }}</option>
                  }
                </select>
                <span class="text-xs text-gray-400">vs</span>
                <select
                  class="text-xs border border-gray-200 rounded-lg px-2 py-1"
                  [ngModel]="compareTo()"
                  (ngModelChange)="compareTo.set($event)"
                >
                  @for (report of reportTimeline(); track report.report_id) {
                    <option [value]="report.report_id">{{ formatDateShort(report.date) }}</option>
                  }
                </select>
              </div>

              @if (comparisonData().length > 0) {
                <div class="overflow-x-auto">
                  <table class="w-full text-[11px]">
                    <thead>
                      <tr class="border-b border-gray-200">
                        <th class="text-left py-1.5 font-semibold text-gray-600 pr-3">Biomarker</th>
                        <th class="text-right py-1.5 font-semibold text-gray-600 pr-3">Report 1</th>
                        <th class="text-right py-1.5 font-semibold text-gray-600 pr-3">Report 2</th>
                        <th class="text-right py-1.5 font-semibold text-gray-600 pr-3">Change</th>
                        <th class="text-center py-1.5 font-semibold text-gray-600">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      @for (row of comparisonData(); track row.name) {
                        <tr class="border-b border-gray-50"
                          [class]="row.trend === 'improving' ? 'bg-green-50/40' : row.trend === 'worsening' ? 'bg-red-50/40' : ''">
                          <td class="py-1.5 pr-3 font-medium text-gray-800">{{ row.name }}</td>
                          <td class="py-1.5 pr-3 text-right text-gray-600">{{ row.value1 }} {{ row.unit || '' }}</td>
                          <td class="py-1.5 pr-3 text-right text-gray-600">{{ row.value2 }} {{ row.unit || '' }}</td>
                          <td class="py-1.5 pr-3 text-right font-medium"
                            [class]="row.trend === 'improving' ? 'text-green-700' : row.trend === 'worsening' ? 'text-red-700' : 'text-gray-500'">
                            {{ row.changePct }}
                          </td>
                          <td class="py-1.5 text-center">
                            @if (row.trend === 'improving') { ✅ }
                            @else if (row.trend === 'worsening') { ⚠️ }
                            @else { ➡️ }
                          </td>
                        </tr>
                      }
                    </tbody>
                  </table>
                </div>
              } @else {
                <p class="text-[10px] text-gray-400 text-center">Select two different reports to compare</p>
              }
            </div>
          }
        </div>

      } <!-- End of ready state -->
    </div>
  `,
})
export class LongitudinalComponent implements OnInit {
  Math = Math;

  pageState = signal<PageState>('loading');
  summary = signal<LongitudinalSummary | null>(null);

  // AI Analysis
  aiSectionExpanded = signal(false);
  aiAnalysis = signal<any>(null);
  aiLoading = signal(false);
  aiError = signal<string | null>(null);

  // Category groups
  categoryGroups = signal<CategoryGroup[]>([]);
  chartViewMode = signal<'combined' | 'individual'>('combined');
  private chartInstances = new Map<string, Chart>();

  // Report timeline
  expandedReportId = signal<string | null>(null);
  compareFrom = signal<string>('');
  compareTo = signal<string>('');

  constructor(private longitudinalService: LongitudinalService) {}

  ngOnInit(): void {
    this.loadData();
  }

  // ============================
  // Data Loading
  // ============================

  async loadData(): Promise<void> {
    this.pageState.set('loading');

    try {
      const s = await this.longitudinalService.buildSummary();

      if (s.timelines.length === 0) {
        // Check if user has reports at all
        const count = await this.longitudinalService.getReportCount();
        if (count === 0) {
          // Check if the user has medical records that haven't been backfilled
          this.pageState.set('needs_init');
        } else {
          this.pageState.set('empty');
        }
        return;
      }

      this.summary.set(s);

      // If we have cached AI analysis, set it
      if (s.cached_analysis) {
        this.aiAnalysis.set(s.cached_analysis);
      }

      // Build category groups
      this.buildCategoryGroups(s.timelines);

      // Build report timeline
      this.initializeComparison();

      this.pageState.set('ready');

      // Render charts for expanded categories after DOM settles
      setTimeout(() => this.renderExpandedCharts(), 100);
    } catch (err) {
      console.error('[LongitudinalComponent] loadData error:', err);
      this.pageState.set('needs_init');
    }
  }

  async initializeBackfill(): Promise<void> {
    this.pageState.set('initializing');
    try {
      const result = await this.longitudinalService.runFullBackfill();
      if (result.success) {
        // Reload data after backfill
        await this.loadData();
      } else {
        console.error('[LongitudinalComponent] Backfill failed:', result.error);
        this.pageState.set('needs_init');
      }
    } catch (err) {
      console.error('[LongitudinalComponent] initializeBackfill error:', err);
      this.pageState.set('needs_init');
    }
  }

  // ============================
  // Category Groups
  // ============================

  private buildCategoryGroups(timelines: BiomarkerTimeline[]): void {
    const byCategory = new Map<string, BiomarkerTimeline[]>();
    for (const tl of timelines) {
      const cat = tl.category;
      const list = byCategory.get(cat) ?? [];
      list.push(tl);
      byCategory.set(cat, list);
    }

    const groups: CategoryGroup[] = [];
    for (const cat of BIOMARKER_CATEGORY_ORDER) {
      const tls = byCategory.get(cat);
      if (!tls || tls.length === 0) continue;

      // Determine overall trend
      const improving = tls.filter(t => t.trend === 'improving').length;
      const worsening = tls.filter(t => t.trend === 'worsening').length;
      let overallTrend: TrendDirection = 'stable';
      if (improving > worsening && improving > 0) overallTrend = 'improving';
      else if (worsening > improving && worsening > 0) overallTrend = 'worsening';
      else if (tls.every(t => t.trend === 'insufficient_data')) overallTrend = 'insufficient_data';

      groups.push({
        key: cat,
        label: BIOMARKER_CATEGORY_LABELS[cat] ?? cat,
        icon: BIOMARKER_CATEGORY_ICONS[cat] ?? '📊',
        timelines: tls,
        overallTrend,
        expanded: false,
      });
    }

    this.categoryGroups.set(groups);
  }

  toggleCategory(key: string): void {
    const groups = this.categoryGroups().map(g =>
      g.key === key ? { ...g, expanded: !g.expanded } : g
    );
    this.categoryGroups.set(groups);

    // Render chart for the newly expanded category after DOM settles
    setTimeout(() => {
      const group = groups.find(g => g.key === key);
      if (group?.expanded) {
        this.renderCategoryChart(group);
      }
    }, 50);
  }

  // ============================
  // Charts
  // ============================

  private renderExpandedCharts(): void {
    for (const group of this.categoryGroups()) {
      if (group.expanded) {
        this.renderCategoryChart(group);
      }
    }
  }

  private renderCategoryChart(group: CategoryGroup): void {
    if (this.chartViewMode() === 'combined') {
      this.renderCombinedChart(group);
    } else {
      for (const tl of group.timelines) {
        this.renderIndividualChart(group.key, tl);
      }
    }
  }

  private renderCombinedChart(group: CategoryGroup): void {
    const canvasId = 'chart-' + group.key;
    const canvas = document.getElementById(canvasId) as HTMLCanvasElement | null;
    if (!canvas) return;

    // Destroy existing
    this.chartInstances.get(canvasId)?.destroy();

    const colors = ['#2563eb', '#dc2626', '#059669', '#d97706', '#7c3aed', '#0891b2', '#be185d', '#4f46e5'];
    const allDates = this.getUniqueDates(group.timelines);

    const datasets = group.timelines.map((tl, i) => {
      const dateValueMap = new Map(tl.data_points.map(dp => [dp.date, dp.value]));
      return {
        label: tl.biomarker_name,
        data: allDates.map(d => dateValueMap.get(d) ?? null) as (number | null)[],
        borderColor: colors[i % colors.length],
        backgroundColor: colors[i % colors.length] + '20',
        tension: 0.3,
        pointRadius: 4,
        pointHoverRadius: 6,
        borderWidth: 2,
        fill: false,
        spanGaps: true,
      };
    });

    const chart = new Chart(canvas, {
      type: 'line',
      data: { labels: allDates, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: 'index' },
        scales: {
          x: {
            type: 'category',
            labels: this.getUniqueDates(group.timelines),
            ticks: { font: { size: 10 }, maxRotation: 45 },
            grid: { display: false },
          },
          y: {
            ticks: { font: { size: 10 } },
            grid: { color: '#f3f4f6' },
          },
        },
        plugins: {
          legend: { position: 'bottom', labels: { font: { size: 10 }, boxWidth: 12, padding: 8 } },
          tooltip: {
            bodyFont: { size: 11 },
            titleFont: { size: 11 },
            callbacks: {
              label: (ctx: any) => `${ctx.dataset.label}: ${ctx.parsed.y} ${group.timelines[0]?.unit ?? ''}`,
            },
          },
        },
      },
    });

    this.chartInstances.set(canvasId, chart);
  }

  private renderIndividualChart(categoryKey: string, tl: BiomarkerTimeline): void {
    const canvasId = 'chart-ind-' + categoryKey + '-' + this.sanitizeId(tl.biomarker_name);
    const canvas = document.getElementById(canvasId) as HTMLCanvasElement | null;
    if (!canvas) return;

    this.chartInstances.get(canvasId)?.destroy();

    const lineColor = tl.trend === 'improving' ? '#059669' : tl.trend === 'worsening' ? '#dc2626' : '#6b7280';
    const dates = tl.data_points.map(dp => dp.date);
    const values = tl.data_points.map(dp => dp.value);

    const datasets: any[] = [
      {
        label: tl.biomarker_name,
        data: values,
        borderColor: lineColor,
        backgroundColor: lineColor + '20',
        tension: 0.3,
        pointRadius: 5,
        pointHoverRadius: 7,
        borderWidth: 2.5,
        fill: false,
      },
    ];

    // Reference range band
    if (tl.ref_min != null && tl.ref_max != null) {
      datasets.push({
        label: 'Normal Range',
        data: dates.map(() => tl.ref_max),
        borderColor: 'transparent',
        backgroundColor: '#dcfce780',
        fill: true,
        pointRadius: 0,
        borderWidth: 0,
      });
      datasets.push({
        label: '_ref_min',
        data: dates.map(() => tl.ref_min),
        borderColor: '#86efac40',
        borderWidth: 1,
        borderDash: [4, 4],
        backgroundColor: 'transparent',
        fill: false,
        pointRadius: 0,
      });
    }

    // Target line
    const target = this.getTargetForBiomarker(tl.biomarker_name);
    if (target.length > 0 && target[0].target_value != null) {
      datasets.push({
        label: 'Target',
        data: dates.map(() => target[0].target_value),
        borderColor: '#3b82f6',
        borderWidth: 1.5,
        borderDash: [6, 4],
        backgroundColor: 'transparent',
        fill: false,
        pointRadius: 0,
      });
    }

    const chart = new Chart(canvas, {
      type: 'line',
      data: { labels: dates, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { intersect: false, mode: 'index' },
        scales: {
          x: {
            ticks: { font: { size: 10 }, maxRotation: 45 },
            grid: { display: false },
          },
          y: {
            ticks: { font: { size: 10 } },
            grid: { color: '#f3f4f6' },
          },
        },
        plugins: {
          legend: {
            display: false,
          },
          tooltip: {
            bodyFont: { size: 11 },
            titleFont: { size: 11 },
            callbacks: {
              label: (ctx: any) => {
                if (ctx.dataset.label === '_ref_min') return '';
                return `${ctx.dataset.label}: ${ctx.parsed.y} ${tl.unit ?? ''}`;
              },
            },
            filter: (item: any) => item.dataset.label !== '_ref_min',
          },
        },
      },
    });

    this.chartInstances.set(canvasId, chart);
  }

  private getUniqueDates(timelines: BiomarkerTimeline[]): string[] {
    const dates = new Set<string>();
    for (const tl of timelines) {
      for (const dp of tl.data_points) {
        dates.add(dp.date);
      }
    }
    return Array.from(dates).sort();
  }

  sanitizeId(name: string): string {
    return name.replace(/[^a-zA-Z0-9]/g, '_');
  }

  // ============================
  // AI Analysis
  // ============================

  async runAIAnalysis(): Promise<void> {
    this.aiLoading.set(true);
    this.aiError.set(null);

    try {
      const result = await this.longitudinalService.analyzeTrends();
      this.aiAnalysis.set(result.analysis);
      this.aiSectionExpanded.set(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      this.aiError.set(msg);
    } finally {
      this.aiLoading.set(false);
    }
  }

  // ============================
  // Report Timeline
  // ============================

  reportTimeline = computed(() => {
    const s = this.summary();
    if (!s) return [];

    // Build report map from all data points
    const reportMap = new Map<string, {
      report_id: string;
      date: string;
      biomarkers: { name: string; value: number; unit: string | null; status: string }[];
    }>();

    for (const tl of s.timelines) {
      for (const dp of tl.data_points) {
        let report = reportMap.get(dp.report_id);
        if (!report) {
          report = { report_id: dp.report_id, date: dp.date, biomarkers: [] };
          reportMap.set(dp.report_id, report);
        }
        report.biomarkers.push({
          name: tl.biomarker_name,
          value: dp.value,
          unit: dp.unit,
          status: dp.status,
        });
      }
    }

    return Array.from(reportMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .map(r => ({
        ...r,
        biomarkerCount: r.biomarkers.length,
      }));
  });

  toggleReportExpand(reportId: string): void {
    this.expandedReportId.set(this.expandedReportId() === reportId ? null : reportId);
  }

  private initializeComparison(): void {
    const timeline = this.reportTimeline();
    if (timeline.length >= 2) {
      this.compareFrom.set(timeline[0].report_id);
      this.compareTo.set(timeline[timeline.length - 1].report_id);
    }
  }

  comparisonData = computed(() => {
    const from = this.compareFrom();
    const to = this.compareTo();
    if (!from || !to || from === to) return [];

    const timeline = this.reportTimeline();
    const report1 = timeline.find(r => r.report_id === from);
    const report2 = timeline.find(r => r.report_id === to);
    if (!report1 || !report2) return [];

    const map1 = new Map(report1.biomarkers.map(b => [b.name, b]));
    const map2 = new Map(report2.biomarkers.map(b => [b.name, b]));

    const rows: { name: string; value1: number; value2: number; unit: string | null; changePct: string; trend: TrendDirection }[] = [];

    for (const [name, b1] of map1) {
      const b2 = map2.get(name);
      if (!b2) continue;

      const diff = b2.value - b1.value;
      const pct = b1.value !== 0 ? ((diff / Math.abs(b1.value)) * 100) : 0;
      const pctStr = (pct >= 0 ? '+' : '') + pct.toFixed(1) + '%';

      // Determine trend for coloring
      let trend: TrendDirection = 'stable';
      if (Math.abs(pct) >= 2) {
        // Simplified — check if from summary
        const s = this.summary();
        const tl = s?.timelines.find(t => t.biomarker_name === name);
        trend = tl?.trend ?? 'stable';
      }

      rows.push({ name, value1: b1.value, value2: b2.value, unit: b1.unit, changePct: pctStr, trend });
    }

    return rows;
  });

  // ============================
  // Overall Trajectory
  // ============================

  overallTrajectory = computed(() => {
    const s = this.summary();
    if (!s || s.timelines.length === 0) return null;

    const imp = s.improving_count;
    const wor = s.worsening_count;
    const total = s.timelines.length;

    if (imp > wor * 2 && imp > total * 0.4) return 'improving';
    if (wor > imp * 2 && wor > total * 0.3) return 'declining';
    if (imp === 0 && wor === 0) return 'stable';
    return 'mixed';
  });

  trajectoryBadgeClass = computed(() => {
    const t = this.overallTrajectory();
    if (t === 'improving') return 'bg-green-50 text-green-700 border-green-200';
    if (t === 'declining') return 'bg-red-50 text-red-700 border-red-200';
    if (t === 'stable') return 'bg-blue-50 text-blue-700 border-blue-200';
    return 'bg-amber-50 text-amber-700 border-amber-200';
  });

  trajectoryIcon = computed(() => {
    const t = this.overallTrajectory();
    if (t === 'improving') return '📈';
    if (t === 'declining') return '📉';
    if (t === 'stable') return '➡️';
    return '📊';
  });

  // ============================
  // Helpers
  // ============================

  getTrendClass(trend: TrendDirection): string {
    return TREND_COLORS[trend] ?? 'text-gray-500 bg-gray-50 border-gray-200';
  }

  getTrendIcon(trend: TrendDirection): string {
    return TREND_ICONS[trend] ?? '❓';
  }

  getTrendLabel(trend: TrendDirection): string {
    return TREND_LABELS[trend] ?? 'Unknown';
  }

  getTargetStatusClass(status: TargetStatus): string {
    return TARGET_STATUS_COLORS[status] ?? 'text-gray-500 bg-gray-50 border-gray-200';
  }

  getTargetStatusLabel(status: TargetStatus): string {
    return TARGET_STATUS_LABELS[status] ?? 'Unknown';
  }

  getTargetStatusIcon(status: TargetStatus): string {
    if (status === 'achieved') return '✅';
    if (status === 'active') return '📈';
    if (status === 'stalled') return '⚡';
    if (status === 'worsened') return '⚠️';
    if (status === 'expired') return '⏰';
    return '❓';
  }

  getTargetProgressColor(target: TreatmentTarget): string {
    if (target.status === 'achieved') return 'bg-green-500';
    const pct = target.progress_pct ?? 0;
    if (pct >= 75) return 'bg-green-500';
    if (pct >= 25) return 'bg-amber-500';
    if (target.status === 'worsened') return 'bg-red-500';
    return 'bg-red-400';
  }

  getTargetForBiomarker(name: string): TreatmentTarget[] {
    return this.summary()?.targets.filter(t => t.biomarker_name === name) ?? [];
  }

  formatDateShort(dateStr: string): string {
    try {
      const d = new Date(dateStr + 'T00:00:00');
      return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }

  uppercase(str: string): string {
    return str.toUpperCase();
  }

  titlecase(str: string): string {
    return str.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
  }
}
