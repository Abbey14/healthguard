import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { UpperCasePipe } from '@angular/common';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { LifestyleInsightsService, LifestyleSummary, PeriodOption } from '../../core/services/lifestyle-insights.service';
import { AiHealthInsightsService, HealthInsightRecord, HealthInsightPillar } from '../../core/services/ai-health-insights.service';
import { HealthScoreService, HealthScore } from '../../core/services/health-score.service';
import { ScreenService } from '../../core/services/screen.service';
import { SparklineComponent } from '../../shared/components/sparkline/sparkline.component';

@Component({
  selector: 'app-insights',
  standalone: true,
  imports: [FormsModule, SparklineComponent, UpperCasePipe],
  template: `
    <div class="space-y-5 animate-fade-in">

      <!-- ============================================ -->
      <!-- Header                                        -->
      <!-- ============================================ -->
      <div>
        <h1 class="font-display text-2xl font-bold text-gray-900">Insights</h1>
        <p class="text-sm text-gray-500 mt-1">AI-powered health analysis and lifestyle patterns</p>
      </div>

      <!-- ============================================ -->
      <!-- Tab Switcher: Health AI | Lifestyle            -->
      <!-- ============================================ -->
      <div class="flex gap-2">
        <button (click)="activeTab.set('health')"
                class="px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                [class]="activeTab() === 'health' ? 'bg-primary-500 text-white' : 'bg-gray-100 text-gray-600'">
          🧠 Health AI Insights
        </button>
        <button (click)="activeTab.set('lifestyle')"
                class="px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                [class]="activeTab() === 'lifestyle' ? 'bg-primary-500 text-white' : 'bg-gray-100 text-gray-600'">
          📊 Lifestyle Reports
        </button>
      </div>

      <!-- ================================================================ -->
      <!-- TAB 1: HEALTH AI INSIGHTS (pillar-based, cross-correlation)       -->
      <!-- ================================================================ -->
      @if (activeTab() === 'health') {

        <!-- Generate button row -->
        <div class="flex items-center justify-between gap-3">
          @if (aiInsightsAge()) {
            <span class="text-[10px] text-gray-400">Generated {{ aiInsightsAge() }}</span>
          } @else {
            <span></span>
          }
          <button (click)="generateHealthInsights()"
                  [disabled]="aiGenerating() || !aiCanGenerate()"
                  class="px-4 py-2 rounded-xl bg-primary-500 text-white text-xs font-medium hover:bg-primary-600 disabled:opacity-50 whitespace-nowrap transition-colors">
            @if (aiGenerating()) {
              <span class="inline-flex items-center gap-1.5">
                <span class="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                Analyzing...
              </span>
            } @else {
              {{ aiHasInsights() ? '🔄 Regenerate' : '🧠 Generate AI Insights' }}
            }
          </button>
        </div>

        <!-- GENERATING STATE -->
        @if (aiGenerating()) {
          <div class="text-center py-16">
            <div class="w-14 h-14 border-4 border-gray-200 border-t-primary-500 rounded-full animate-spin mx-auto mb-4"></div>
            <div class="text-sm font-medium text-gray-700">Analyzing your health data...</div>
            <div class="text-xs text-gray-400 mt-1.5">Combining 5 health pillars, lab values, medications & lifestyle data</div>
            <div class="text-[10px] text-gray-300 mt-3">This may take 10-20 seconds</div>
          </div>
        }

        <!-- EMPTY STATE -->
        @if (!aiHasInsights() && !aiLoading() && !aiGenerating()) {
          <div class="text-center py-14">
            <div class="text-5xl mb-4">🧠</div>
            <h2 class="text-lg font-semibold text-gray-900 mb-2">Generate AI Health Insights</h2>
            <p class="text-xs text-gray-500 max-w-md mx-auto mb-2 leading-relaxed">
              AI analyzes your 5 health pillar scores, blood reports, medications, wearable data,
              and lifestyle diary to find cross-pillar patterns, risk factors, and personalized recommendations.
            </p>
            @if (!healthScore()) {
              <div class="text-xs text-amber-600 mb-4">
                Import Samsung Health data or upload blood reports first to generate pillar scores.
              </div>
            }
            <button (click)="generateHealthInsights()"
                    [disabled]="aiGenerating() || !healthScore()"
                    class="px-6 py-2.5 rounded-xl bg-primary-500 text-white text-sm font-medium hover:bg-primary-600 disabled:opacity-50 transition-colors">
              🧠 Generate AI Insights
            </button>
          </div>
        }

        <!-- LOADING STATE -->
        @if (aiLoading() && !aiGenerating()) {
          <div class="space-y-4">
            @for (i of [1,2,3]; track i) {
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4"><div class="h-16 bg-gray-100 rounded-lg animate-pulse"></div></div>
            }
          </div>
        }

        <!-- ========================================== -->
        <!-- MAIN AI INSIGHTS CONTENT                    -->
        <!-- ========================================== -->
        @if (aiHasInsights() && !aiGenerating()) {

          <!-- Summary + Trend Banner -->
          <div class="bg-gradient-to-br from-primary-50 to-blue-50 rounded-2xl border border-gray-100 shadow-sm p-4">
            <div class="flex items-center gap-2 mb-2">
              <span class="text-sm font-semibold" [class]="aiService.getTrendColor(aiInsights()!.overall_trend)">
                {{ aiService.getTrendIcon(aiInsights()!.overall_trend) }} {{ aiService.getTrendLabel(aiInsights()!.overall_trend) }} this week
              </span>
            </div>
            <div class="text-xs text-gray-700 leading-relaxed">{{ aiInsights()!.summary }}</div>
          </div>

          <!-- Risk Alerts -->
          @if (aiInsights()!.risk_alerts?.length) {
            <div>
              <button (click)="toggleSection('risk_alerts')"
                      class="flex justify-between items-center w-full text-left py-1.5">
                <span class="text-sm font-semibold text-gray-800">⚠️ Risk Alerts</span>
                <span class="text-gray-400 text-xs">{{ expandedSections().has('risk_alerts') ? '▲' : '▼' }}</span>
              </button>
              @if (expandedSections().has('risk_alerts')) {
                <div class="space-y-2 mt-1">
                  @for (alert of aiInsights()!.risk_alerts; track alert.title) {
                    <div class="p-3 rounded-lg border" [class]="aiService.getSeverityColor(alert.severity)">
                      <div class="flex items-center gap-2 mb-1">
                        <span class="text-sm">{{ aiService.getSeverityIcon(alert.severity) }}</span>
                        <span class="text-xs font-semibold">{{ alert.title }}</span>
                        <span class="px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ml-auto"
                              [class]="alert.severity === 'high' ? 'bg-red-200 text-red-800' : alert.severity === 'medium' ? 'bg-amber-200 text-amber-800' : 'bg-blue-200 text-blue-800'">
                          {{ alert.severity }}
                        </span>
                      </div>
                      <div class="text-[11px] leading-relaxed mb-1.5">{{ alert.detail }}</div>
                      <div class="text-[11px] font-medium flex items-center gap-1">
                        <span>→</span> {{ alert.action }}
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          }

          <!-- Cross-Pillar Correlations -->
          @if (aiInsights()!.cross_correlations?.length) {
            <div>
              <button (click)="toggleSection('correlations')"
                      class="flex justify-between items-center w-full text-left py-1.5">
                <span class="text-sm font-semibold text-gray-800">🔗 Cross-Pillar Patterns</span>
                <span class="text-gray-400 text-xs">{{ expandedSections().has('correlations') ? '▲' : '▼' }}</span>
              </button>
              @if (expandedSections().has('correlations')) {
                <div class="space-y-2 mt-1">
                  @for (corr of aiInsights()!.cross_correlations; track corr.finding) {
                    <div class="p-3 bg-purple-50 border border-purple-200 rounded-lg">
                      <div class="flex items-center gap-1.5 mb-1.5">
                        @for (p of corr.pillars_involved; track p) {
                          <span class="px-2 py-0.5 bg-purple-100 text-purple-700 rounded-full text-[9px] font-semibold">
                            {{ aiService.getPillarIcon(p) }} {{ aiService.getPillarLabel(p) }}
                          </span>
                        }
                      </div>
                      <div class="text-xs text-gray-700 leading-relaxed mb-1.5">{{ corr.finding }}</div>
                      <div class="text-[11px] text-purple-700 font-medium flex items-center gap-1">
                        <span>→</span> {{ corr.action }}
                      </div>
                    </div>
                  }
                </div>
              }
            </div>
          }

          <!-- Pillar Insights -->
          @if (aiInsights()!.pillar_insights?.length) {
            <div>
              <button (click)="toggleSection('pillar_insights')"
                      class="flex justify-between items-center w-full text-left py-1.5">
                <span class="text-sm font-semibold text-gray-800">📋 Pillar Insights</span>
                <span class="text-gray-400 text-xs">{{ expandedSections().has('pillar_insights') ? '▲' : '▼' }}</span>
              </button>
              @if (expandedSections().has('pillar_insights')) {
                <div class="space-y-2 mt-1">
                  @for (pi of aiInsights()!.pillar_insights; track pi.pillar) {
                    <div class="p-3 rounded-lg border" [class]="aiService.getPillarStatusColor(pi.status)">
                      <div class="flex items-center justify-between mb-1.5">
                        <span class="text-xs font-semibold flex items-center gap-1.5">
                          {{ aiService.getPillarIcon(pi.pillar) }} {{ aiService.getPillarLabel(pi.pillar) }}
                        </span>
                        <span class="px-2 py-0.5 rounded-full text-[9px] font-bold capitalize"
                              [class]="pi.status === 'excellent' ? 'bg-green-100 text-green-700' : pi.status === 'good' ? 'bg-blue-100 text-blue-700' : pi.status === 'needs_attention' ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'">
                          {{ pi.status === 'needs_attention' ? 'Needs Attention' : pi.status }}
                        </span>
                      </div>
                      <div class="text-[11px] text-gray-700 leading-relaxed mb-1.5">{{ pi.insight }}</div>
                      <div class="text-[11px] font-medium flex items-start gap-1">
                        <span class="shrink-0">💡</span>
                        <span>{{ pi.recommendation }}</span>
                      </div>
                      @if (pi.related_pillars?.length) {
                        <div class="mt-1.5 flex items-center gap-1">
                          <span class="text-[9px] text-gray-400">Affects:</span>
                          @for (rp of pi.related_pillars; track rp) {
                            <span class="text-[9px] text-gray-500">{{ aiService.getPillarIcon(rp) }} {{ aiService.getPillarLabel(rp) }}</span>
                          }
                        </div>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          }

          <!-- Positive Highlights -->
          @if (aiInsights()!.positive_highlights?.length) {
            <div>
              <button (click)="toggleSection('positives')"
                      class="flex justify-between items-center w-full text-left py-1.5">
                <span class="text-sm font-semibold text-gray-800">✅ Positive Highlights</span>
                <span class="text-gray-400 text-xs">{{ expandedSections().has('positives') ? '▲' : '▼' }}</span>
              </button>
              @if (expandedSections().has('positives')) {
                <div class="space-y-1.5 mt-1">
                  @for (highlight of aiInsights()!.positive_highlights; track highlight) {
                    <div class="flex items-start gap-2 p-2.5 bg-green-50 border border-green-200 rounded-lg">
                      <span class="text-sm shrink-0">✨</span>
                      <span class="text-xs text-gray-700 leading-relaxed">{{ highlight }}</span>
                    </div>
                  }
                </div>
              }
            </div>
          }

          <!-- Weekly Goals -->
          @if (aiInsights()!.weekly_goals?.length) {
            <div>
              <button (click)="toggleSection('goals')"
                      class="flex justify-between items-center w-full text-left py-1.5">
                <span class="text-sm font-semibold text-gray-800">🎯 This Week's Goals</span>
                <span class="text-gray-400 text-xs">{{ expandedSections().has('goals') ? '▲' : '▼' }}</span>
              </button>
              @if (expandedSections().has('goals')) {
                <div class="space-y-2 mt-1">
                  @for (goal of aiInsights()!.weekly_goals; track goal.goal) {
                    <div class="flex gap-2.5 p-3 bg-white rounded-2xl border border-gray-100 shadow-sm">
                      <span class="text-sm shrink-0">{{ aiService.getPillarIcon(goal.pillar) }}</span>
                      <div class="flex-1 min-w-0">
                        <div class="text-xs font-medium text-gray-800">{{ goal.goal }}</div>
                        <div class="text-[10px] text-gray-400 mt-0.5">{{ goal.rationale }}</div>
                      </div>
                      <span class="px-2 py-0.5 bg-gray-100 text-gray-500 rounded-full text-[9px] h-fit shrink-0">
                        {{ aiService.getPillarLabel(goal.pillar) }}
                      </span>
                    </div>
                  }
                </div>
              }
            </div>
          }

          <!-- Data Gaps -->
          @if (aiInsights()!.data_gaps?.length) {
            <div>
              <button (click)="toggleSection('data_gaps')"
                      class="flex justify-between items-center w-full text-left py-1.5">
                <span class="text-sm font-semibold text-gray-800">📊 Data Gaps</span>
                <span class="text-gray-400 text-xs">{{ expandedSections().has('data_gaps') ? '▲' : '▼' }}</span>
              </button>
              @if (expandedSections().has('data_gaps')) {
                <div class="bg-gray-50 border border-gray-200 rounded-lg p-3 mt-1">
                  <div class="text-[10px] text-gray-400 mb-2">Upload these to improve your score accuracy:</div>
                  <div class="space-y-1.5">
                    @for (gap of aiInsights()!.data_gaps; track gap) {
                      <div class="flex items-start gap-2">
                        <span class="text-xs shrink-0">📄</span>
                        <span class="text-xs text-gray-600">{{ gap }}</span>
                      </div>
                    }
                  </div>
                </div>
              }
            </div>
          }

          <!-- Past AI Insights -->
          @if (aiPastInsights().length > 1) {
            <div class="border-t border-gray-100 pt-4">
              <div class="text-sm font-semibold text-gray-800 mb-3">📋 Past AI Insights</div>
              <div class="flex gap-2 overflow-x-auto pb-2">
                @for (past of aiPastInsights(); track past.id) {
                  <button (click)="selectPastAiInsight(past)"
                          class="px-4 py-2.5 rounded-xl cursor-pointer whitespace-nowrap shrink-0 text-left transition-colors border"
                          [class]="aiCurrentInsight()?.id === past.id ? 'border-primary-500 bg-primary-50' : 'border-gray-100 bg-white hover:bg-gray-50'">
                    <div class="text-xs font-medium">{{ formatInsightDate(past.generated_at) }}</div>
                    @if (past.insights?.overall_trend) {
                      <div class="text-[10px] text-gray-400 mt-0.5">
                        {{ aiService.getTrendIcon(past.insights.overall_trend) }} {{ aiService.getTrendLabel(past.insights.overall_trend) }}
                      </div>
                    }
                  </button>
                }
              </div>
            </div>
          }

          <!-- Cost info -->
          @if (aiCurrentInsight()?.model_used) {
            <div class="text-[9px] text-gray-300 text-center">
              AI: {{ aiCurrentInsight()!.model_used }} · {{'$'}}{{ aiCurrentInsight()!.cost_usd?.toFixed(4) || '0.0000' }}
            </div>
          }
        }
      }

      <!-- ================================================================ -->
      <!-- TAB 2: LIFESTYLE REPORTS (existing feature)                       -->
      <!-- ================================================================ -->
      @if (activeTab() === 'lifestyle') {

        <!-- Period Selector + Generate Button -->
        <div class="flex items-center gap-3 flex-wrap">
          <!-- Weekly / Monthly toggle -->
          <div class="flex gap-2">
            <button (click)="switchPeriodType('weekly')"
                    class="px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                    [class]="periodType() === 'weekly' ? 'bg-primary-500 text-white' : 'bg-gray-100 text-gray-600'">
              Weekly
            </button>
            <button (click)="switchPeriodType('monthly')"
                    class="px-3 py-1.5 rounded-lg text-xs font-medium transition-all"
                    [class]="periodType() === 'monthly' ? 'bg-primary-500 text-white' : 'bg-gray-100 text-gray-600'">
              Monthly
            </button>
          </div>

          <!-- Period dropdown -->
          <select [ngModel]="selectedPeriodIndex()"
                  (ngModelChange)="onPeriodChange($event)"
                  class="px-3 py-2 rounded-xl bg-white border border-gray-100 text-xs font-medium text-gray-700 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary-400">
            @for (period of availablePeriods(); track period.start; let i = $index) {
              <option [value]="i">{{ period.label }}</option>
            }
          </select>

          <!-- Generate button -->
          <button (click)="generateReport()" [disabled]="generating()"
                  class="px-4 py-2 rounded-xl bg-primary-500 text-white text-xs font-medium hover:bg-primary-600 disabled:opacity-50 ml-auto whitespace-nowrap transition-colors">
            @if (generating()) {
              <span class="inline-flex items-center gap-1.5">
                <span class="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                Generating...
              </span>
            } @else {
              {{ summary() ? '🔄 Regenerate' : '📊 Generate Report' }}
            }
          </button>
        </div>

        <!-- GENERATING STATE -->
        @if (generating()) {
          <div class="text-center py-16">
            <div class="w-12 h-12 border-3 border-gray-200 border-t-primary-500 rounded-full animate-spin mx-auto mb-4"></div>
            <div class="text-sm font-medium text-gray-600">Analyzing your health data...</div>
            <div class="text-xs text-gray-400 mt-1">Computing stats and generating AI insights</div>
          </div>
        }

        <!-- EMPTY STATE -->
        @if (!summary() && !loading() && !generating()) {
          <div class="text-center py-16">
            <div class="text-5xl mb-4">📊</div>
            <h2 class="text-lg font-semibold text-gray-900 mb-2">Generate Your First Insights Report</h2>
            <p class="text-xs text-gray-500 max-w-sm mx-auto mb-6">
              Select a week or month and generate a report. AI will analyze your
              health data to find patterns, correlations, and actionable insights.
            </p>
            <button (click)="generateReport()"
                    class="px-6 py-2.5 rounded-xl bg-primary-500 text-white text-sm font-medium hover:bg-primary-600 transition-colors">
              📊 Generate Report
            </button>
          </div>
        }

        <!-- LOADING STATE -->
        @if (loading() && !generating()) {
          <div class="space-y-4">
            @for (i of [1,2,3]; track i) {
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4"><div class="h-16 bg-gray-100 rounded-lg animate-pulse"></div></div>
            }
          </div>
        }

        <!-- MAIN CONTENT (when summary exists) -->
        @if (summary() && !generating()) {

          <!-- Health Score + Comparison -->
          <div class="grid gap-4" [class]="isMobile() ? 'grid-cols-1' : 'grid-cols-2'">

            <!-- Health Score Card -->
            @if (summary()!.ai_insights?.health_score) {
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 text-center">
                <div class="text-xs text-gray-400 mb-3">Health Score</div>
                <div class="relative w-24 h-24 mx-auto">
                  <svg width="96" height="96" viewBox="0 0 96 96">
                    <circle cx="48" cy="48" r="40" fill="none" stroke="#e2e8f0" stroke-width="7" />
                    <circle cx="48" cy="48" r="40" fill="none"
                            [attr.stroke]="getScoreColor(summary()!.ai_insights!.health_score!.score)"
                            stroke-width="7" stroke-linecap="round"
                            [attr.stroke-dasharray]="getScoreDash(summary()!.ai_insights!.health_score!.score)"
                            transform="rotate(-90 48 48)" />
                  </svg>
                  <div class="absolute inset-0 flex flex-col items-center justify-center">
                    <span class="text-2xl font-bold"
                          [style.color]="getScoreColor(summary()!.ai_insights!.health_score!.score)">
                      {{ summary()!.ai_insights!.health_score!.score }}
                    </span>
                    <span class="text-[10px] text-gray-400">/100</span>
                  </div>
                </div>
                <div class="text-sm font-semibold mt-2"
                     [style.color]="getScoreColor(summary()!.ai_insights!.health_score!.score)">
                  {{ summary()!.ai_insights!.health_score!.label }}
                </div>

                <!-- Breakdown bars -->
                <div class="mt-4 text-left space-y-2">
                  @for (item of scoreBreakdownItems(); track item.key) {
                    <div class="flex items-center gap-2">
                      <span class="text-[11px] text-gray-500 w-20">{{ item.label }}</span>
                      <div class="flex-1 h-1.5 bg-gray-100 rounded-full overflow-hidden">
                        <div [style.width.%]="item.value"
                             [style.background]="getScoreColor(item.value)"
                             class="h-full rounded-full transition-all duration-500"></div>
                      </div>
                      <span class="text-[11px] font-medium w-7 text-right">{{ item.value }}</span>
                    </div>
                  }
                </div>
              </div>
            }

            <!-- Comparison Card -->
            @if (summary()!.stats?.period_comparison) {
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                <div class="text-xs text-gray-400 mb-3">
                  vs Previous {{ periodType() === 'weekly' ? 'Week' : 'Month' }}
                </div>
                <div class="space-y-3">
                  @for (comp of comparisonItems(); track comp.label) {
                    <div class="flex justify-between items-center py-1.5 border-b border-gray-50 last:border-0">
                      <span class="text-xs text-gray-600">{{ comp.icon }} {{ comp.label }}</span>
                      <span class="text-xs font-semibold"
                            [class]="comp.positive ? 'text-green-600' : comp.value === 0 ? 'text-gray-400' : 'text-red-500'">
                        {{ comp.formatted }}
                      </span>
                    </div>
                  }
                </div>
              </div>
            } @else if (!summary()!.ai_insights?.health_score) {
              <!-- If no health score and no comparison, show period info -->
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                <div class="text-xs text-gray-400 mb-2">Report Period</div>
                <div class="text-lg font-semibold text-gray-800">{{ summary()!.period_label }}</div>
                <div class="text-xs text-gray-400 mt-1">{{ periodType() === 'weekly' ? '7' : '~30' }} days analyzed</div>
                @if (summary()!.ai_model) {
                  <div class="text-[10px] text-gray-300 mt-3">AI: {{ summary()!.ai_model }} · {{'$'}}{{ summary()!.ai_cost_usd?.toFixed(4) }}</div>
                }
              </div>
            }
          </div>

          <!-- Stats with Sparklines -->
          <div class="grid gap-3" [class]="isMobile() ? 'grid-cols-1' : 'grid-cols-2'">
            @for (stat of statCards(); track stat.key) {
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3 flex items-center gap-3">
                <span class="text-xl">{{ stat.icon }}</span>
                <div class="flex-1 min-w-0">
                  <div class="text-[11px] text-gray-400">{{ stat.label }}</div>
                  <div class="text-base font-bold text-gray-900">{{ stat.value }}</div>
                  @if (stat.subtitle) {
                    <div class="text-[10px] text-gray-500 truncate">{{ stat.subtitle }}</div>
                  }
                </div>
                @if (stat.sparkline?.length) {
                  <div class="shrink-0">
                    <app-sparkline [data]="stat.sparkline" [width]="80" [height]="28"
                                   [color]="stat.sparkColor" [showFill]="true" />
                  </div>
                }
                @if (stat.change != null) {
                  <span class="text-[11px] font-semibold whitespace-nowrap shrink-0"
                        [class]="stat.changePositive ? 'text-green-600' : 'text-red-500'">
                    {{ stat.change > 0 ? '↑' : '↓' }}{{ absVal(stat.change) }}{{ stat.changeUnit }}
                  </span>
                }
              </div>
            }
          </div>

          <!-- AI Summary -->
          @if (summary()!.ai_insights?.summary) {
            <div class="bg-gradient-to-br from-primary-50 to-blue-50 rounded-2xl border border-gray-100 shadow-sm p-4">
              <div class="text-xs text-blue-800 leading-relaxed">{{ summary()!.ai_insights!.summary }}</div>
            </div>
          }

          <!-- Highlights -->
          @if (summary()!.ai_insights?.highlights?.length) {
            <div>
              <button (click)="toggleSection('highlights')"
                      class="flex justify-between items-center w-full text-left py-1.5">
                <span class="text-sm font-semibold text-gray-800">✨ Highlights</span>
                <span class="text-gray-400 text-xs">{{ expandedSections().has('highlights') ? '▲' : '▼' }}</span>
              </button>
              @if (expandedSections().has('highlights')) {
                <div class="space-y-2 mt-1">
                  @for (h of summary()!.ai_insights!.highlights; track h.text) {
                    <div class="flex items-start gap-2 p-2.5 rounded-lg"
                         [class]="h.type === 'positive' ? 'bg-green-50 border border-green-200' : h.type === 'warning' ? 'bg-amber-50 border border-amber-200' : 'bg-gray-50 border border-gray-200'">
                      <span class="text-sm shrink-0">{{ h.emoji || (h.type === 'positive' ? '✅' : h.type === 'warning' ? '⚠️' : 'ℹ️') }}</span>
                      <span class="text-xs text-gray-700 leading-relaxed">{{ h.text }}</span>
                    </div>
                  }
                </div>
              }
            </div>
          }

          <!-- Correlations -->
          @if (summary()!.ai_insights?.correlations?.length) {
            <div>
              <button (click)="toggleSection('lifestyle_correlations')"
                      class="flex justify-between items-center w-full text-left py-1.5">
                <span class="text-sm font-semibold text-gray-800">🔗 Correlations Found</span>
                <span class="text-gray-400 text-xs">{{ expandedSections().has('lifestyle_correlations') ? '▲' : '▼' }}</span>
              </button>
              @if (expandedSections().has('lifestyle_correlations')) {
                <div class="space-y-2 mt-1">
                  @for (c of summary()!.ai_insights!.correlations; track c.description) {
                    <div class="p-2.5 bg-purple-50 border border-purple-200 rounded-lg">
                      <div class="flex items-center gap-1.5 mb-1">
                        <span class="px-2 py-0.5 rounded-full text-[9px] font-semibold text-white"
                              [class]="c.strength === 'strong' ? 'bg-green-500' : c.strength === 'moderate' ? 'bg-amber-500' : 'bg-gray-400'">
                          {{ c.strength | uppercase }}
                        </span>
                        <span class="text-[10px] text-purple-600">{{ c.metrics?.join(' ↔ ') }}</span>
                      </div>
                      <div class="text-xs text-gray-700">{{ c.description }}</div>
                      @if (c.evidence) {
                        <div class="text-[10px] text-gray-400 mt-1">📎 {{ c.evidence }}</div>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          }

          <!-- Recommendations -->
          @if (summary()!.ai_insights?.recommendations?.length) {
            <div>
              <button (click)="toggleSection('recommendations')"
                      class="flex justify-between items-center w-full text-left py-1.5">
                <span class="text-sm font-semibold text-gray-800">💡 Recommendations</span>
                <span class="text-gray-400 text-xs">{{ expandedSections().has('recommendations') ? '▲' : '▼' }}</span>
              </button>
              @if (expandedSections().has('recommendations')) {
                <div class="space-y-2 mt-1">
                  @for (r of summary()!.ai_insights!.recommendations; track r.text) {
                    <div class="flex gap-2.5 p-3 bg-white rounded-2xl border border-gray-100 shadow-sm">
                      <span class="text-sm shrink-0">{{ r.emoji || '💡' }}</span>
                      <div class="flex-1 min-w-0">
                        <div class="text-xs font-medium text-gray-800">{{ r.text }}</div>
                        @if (r.reasoning) {
                          <div class="text-[10px] text-gray-400 mt-0.5">{{ r.reasoning }}</div>
                        }
                      </div>
                      <span class="px-2 py-0.5 rounded-full text-[9px] font-semibold h-fit shrink-0"
                            [class]="r.priority === 'high' ? 'bg-red-50 text-red-600' : r.priority === 'medium' ? 'bg-amber-50 text-amber-600' : 'bg-green-50 text-green-600'">
                        {{ r.priority | uppercase }}
                      </span>
                    </div>
                  }
                </div>
              }
            </div>
          }

          <!-- Patterns -->
          @if (summary()!.ai_insights?.patterns?.length) {
            <div>
              <button (click)="toggleSection('patterns')"
                      class="flex justify-between items-center w-full text-left py-1.5">
                <span class="text-sm font-semibold text-gray-800">🔍 Patterns Detected</span>
                <span class="text-gray-400 text-xs">{{ expandedSections().has('patterns') ? '▲' : '▼' }}</span>
              </button>
              @if (expandedSections().has('patterns')) {
                <div class="flex flex-wrap gap-2 mt-1">
                  @for (p of summary()!.ai_insights!.patterns; track p.description) {
                    <div class="p-2.5 bg-gray-50 border border-gray-200 rounded-lg flex-1 min-w-[240px]">
                      <div class="text-[10px] text-gray-400 uppercase mb-1">{{ getCategoryIcon(p.category) }} {{ p.category }}</div>
                      <div class="text-xs text-gray-700">{{ p.description }}</div>
                      @if (p.days_affected) {
                        <div class="text-[10px] text-gray-400 mt-1">📅 {{ p.days_affected }}</div>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          }

          <!-- Past Reports -->
          @if (pastSummaries().length > 1) {
            <div class="border-t border-gray-100 pt-4">
              <div class="text-sm font-semibold text-gray-800 mb-3">📋 Past Reports</div>
              <div class="flex gap-2 overflow-x-auto pb-2">
                @for (past of pastSummaries(); track past.id) {
                  <button (click)="loadPastSummary(past)"
                          class="px-4 py-2.5 rounded-xl cursor-pointer whitespace-nowrap shrink-0 text-left transition-colors border"
                          [class]="summary()?.id === past.id ? 'border-primary-500 bg-primary-50' : 'border-gray-100 bg-white hover:bg-gray-50'">
                    <div class="text-xs font-medium">{{ past.period_label }}</div>
                    @if (past.ai_insights?.health_score) {
                      <div class="text-[10px] text-gray-400 mt-0.5">
                        Score: {{ past.ai_insights!.health_score!.score }}/100
                      </div>
                    }
                  </button>
                }
              </div>
            </div>
          }
        }
      }
    </div>
  `,
})
export class InsightsComponent implements OnInit {
  private insightsService = inject(LifestyleInsightsService);
  aiService = inject(AiHealthInsightsService);
  private healthScoreService = inject(HealthScoreService);
  private screen = inject(ScreenService);
  private router = inject(Router);

  isMobile = this.screen.isMobile;

  // Tab state
  activeTab = signal<'health' | 'lifestyle'>('health');

  // ============================
  // Health AI Insights (Tab 1)
  // ============================
  aiGenerating = this.aiService.generating;
  aiLoading = this.aiService.loading;
  aiHasInsights = this.aiService.hasInsights;
  aiCurrentInsight = this.aiService.currentInsights;
  aiInsights = this.aiService.insights;
  aiPastInsights = this.aiService.pastInsights;
  aiCanGenerate = this.aiService.canGenerate;
  healthScore = this.healthScoreService.currentScore;

  aiInsightsAge(): string | null {
    return this.aiService.getInsightsAge();
  }

  // ============================
  // Lifestyle Reports (Tab 2)
  // ============================
  periodType = signal<'weekly' | 'monthly'>('weekly');
  selectedPeriodIndex = signal(0);
  availablePeriods = computed(() => {
    return this.periodType() === 'weekly'
      ? this.insightsService.getAvailableWeeks(12)
      : this.insightsService.getAvailableMonths(6);
  });

  // Delegates
  summary = this.insightsService.currentSummary;
  generating = this.insightsService.generating;
  loading = this.insightsService.loading;
  pastSummaries = this.insightsService.pastSummaries;

  // Expanded sections (shared across both tabs)
  expandedSections = signal(new Set([
    'risk_alerts', 'correlations', 'pillar_insights', 'positives', 'goals',
    'highlights', 'stats', 'lifestyle_correlations', 'recommendations', 'patterns',
  ]));

  async ngOnInit() {
    // Load AI health insights (Tab 1) in parallel with lifestyle (Tab 2)
    Promise.all([
      this.aiService.loadLatest(),
      this.aiService.loadHistory(),
    ]).catch(() => {});

    // Load lifestyle insights data
    await this.insightsService.loadLatest('weekly');
    await this.insightsService.loadHistory('weekly');

    // If we have a summary, select its period in the dropdown
    if (this.summary()) {
      const periods = this.availablePeriods();
      const idx = periods.findIndex(p => p.start === this.summary()!.period_start);
      if (idx >= 0) this.selectedPeriodIndex.set(idx);
    }
  }

  // ============================
  // Health AI Insights methods
  // ============================

  async generateHealthInsights(): Promise<void> {
    await this.aiService.generate();
  }

  selectPastAiInsight(record: HealthInsightRecord): void {
    this.aiService.selectInsight(record);
  }

  formatInsightDate(dateStr: string): string {
    try {
      const d = new Date(dateStr);
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }

  // ============================
  // Lifestyle Reports methods
  // ============================

  switchPeriodType(type: 'weekly' | 'monthly'): void {
    this.periodType.set(type);
    this.selectedPeriodIndex.set(0);
    this.insightsService.currentSummary.set(null);
    this.insightsService.loadLatest(type);
    this.insightsService.loadHistory(type);
  }

  onPeriodChange(indexStr: string | number): void {
    const index = typeof indexStr === 'string' ? parseInt(indexStr) : indexStr;
    this.selectedPeriodIndex.set(index);

    // Try to load existing summary for this period
    const period = this.availablePeriods()[index];
    if (period) {
      this.insightsService.loadSpecific(this.periodType(), period.start);
    }
  }

  async generateReport(): Promise<void> {
    const period = this.availablePeriods()[this.selectedPeriodIndex()];
    if (!period) return;
    await this.insightsService.generate(this.periodType(), period.start, period.end);
  }

  loadPastSummary(past: LifestyleSummary): void {
    this.insightsService.currentSummary.set(past);
    // Update dropdown to match
    const idx = this.availablePeriods().findIndex(p => p.start === past.period_start);
    if (idx >= 0) this.selectedPeriodIndex.set(idx);
  }

  // ============================
  // Section toggling
  // ============================

  toggleSection(section: string): void {
    const current = new Set(this.expandedSections());
    if (current.has(section)) current.delete(section);
    else current.add(section);
    this.expandedSections.set(current);
  }

  // ============================
  // Health score helpers (Lifestyle tab)
  // ============================

  getScoreColor(score: number): string {
    if (score >= 80) return '#16a34a';
    if (score >= 60) return '#3b82f6';
    if (score >= 40) return '#f59e0b';
    return '#ef4444';
  }

  getScoreDash(score: number): string {
    const circumference = 2 * Math.PI * 40;
    const filled = (score / 100) * circumference;
    return `${filled} ${circumference}`;
  }

  scoreBreakdownItems = computed(() => {
    const hs = this.summary()?.ai_insights?.health_score;
    if (!hs?.breakdown) return [];
    return [
      { key: 'activity', label: '🏃 Activity', value: hs.breakdown.activity || 0 },
      { key: 'sleep', label: '😴 Sleep', value: hs.breakdown.sleep || 0 },
      { key: 'medication', label: '💊 Medication', value: hs.breakdown.medication || 0 },
      { key: 'consistency', label: '📈 Consistency', value: hs.breakdown.consistency || 0 },
    ];
  });

  // ============================
  // Comparison items
  // ============================

  comparisonItems = computed(() => {
    const comp = this.summary()?.stats?.period_comparison;
    if (!comp) return [];

    const items: Array<{ icon: string; label: string; value: number; formatted: string; positive: boolean }> = [];

    if (comp.steps_change_pct != null) {
      items.push({
        icon: '🏃', label: 'Steps',
        value: comp.steps_change_pct,
        formatted: `${comp.steps_change_pct > 0 ? '+' : ''}${comp.steps_change_pct}%`,
        positive: comp.steps_change_pct >= 0,
      });
    }
    if (comp.sleep_change_pct != null) {
      items.push({
        icon: '😴', label: 'Sleep',
        value: comp.sleep_change_pct,
        formatted: `${comp.sleep_change_pct > 0 ? '+' : ''}${comp.sleep_change_pct}%`,
        positive: comp.sleep_change_pct >= 0,
      });
    }
    if (comp.adherence_change_pct != null) {
      items.push({
        icon: '💊', label: 'Adherence',
        value: comp.adherence_change_pct,
        formatted: `${comp.adherence_change_pct > 0 ? '+' : ''}${comp.adherence_change_pct}%`,
        positive: comp.adherence_change_pct >= 0,
      });
    }
    if (comp.weight_change != null) {
      items.push({
        icon: '⚖️', label: 'Weight',
        value: comp.weight_change,
        formatted: `${comp.weight_change > 0 ? '+' : ''}${comp.weight_change} kg`,
        positive: comp.weight_change <= 0,
      });
    }
    if (comp.checklist_change_pct != null) {
      items.push({
        icon: '☑️', label: 'Checklist',
        value: comp.checklist_change_pct,
        formatted: `${comp.checklist_change_pct > 0 ? '+' : ''}${comp.checklist_change_pct}%`,
        positive: comp.checklist_change_pct >= 0,
      });
    }

    return items;
  });

  // ============================
  // Stat cards
  // ============================

  statCards = computed(() => {
    const s = this.summary();
    if (!s) return [];

    const stats = s.stats;
    const sparks = s.sparklines;
    const comp = stats?.period_comparison;
    const cards: any[] = [];

    if (stats?.activity) {
      cards.push({
        key: 'steps', icon: '🏃', label: 'Avg Steps',
        value: stats.activity.avg_steps.toLocaleString(),
        subtitle: `${stats.activity.active_days} active days (5K+)`,
        sparkline: sparks?.steps, sparkColor: '#3b82f6',
        change: comp?.steps_change_pct, changePositive: (comp?.steps_change_pct ?? 0) > 0, changeUnit: '%',
      });
    }

    if (stats?.sleep) {
      cards.push({
        key: 'sleep', icon: '😴', label: 'Avg Sleep',
        value: stats.sleep.avg_hours + ' hrs',
        subtitle: `Best: ${stats.sleep.max_hours}h · Worst: ${stats.sleep.min_hours}h`,
        sparkline: sparks?.sleep, sparkColor: '#8b5cf6',
        change: comp?.sleep_change_pct, changePositive: (comp?.sleep_change_pct ?? 0) > 0, changeUnit: '%',
      });
    }

    if (stats?.medication) {
      cards.push({
        key: 'adherence', icon: '💊', label: 'Med Adherence',
        value: stats.medication.adherence_rate + '%',
        subtitle: stats.medication.most_missed_med ? `Most missed: ${stats.medication.most_missed_med}` : `${stats.medication.total_taken}/${stats.medication.total_due} taken`,
        sparkline: sparks?.adherence, sparkColor: stats.medication.adherence_rate >= 80 ? '#16a34a' : '#f59e0b',
        change: comp?.adherence_change_pct, changePositive: (comp?.adherence_change_pct ?? 0) > 0, changeUnit: '%',
      });
    }

    if (stats?.weight) {
      cards.push({
        key: 'weight', icon: '⚖️', label: 'Weight',
        value: stats.weight.end + ' kg',
        subtitle: `${stats.weight.change > 0 ? '+' : ''}${stats.weight.change} kg this period`,
        sparkline: sparks?.weight, sparkColor: '#f59e0b',
        change: comp?.weight_change, changePositive: (comp?.weight_change ?? 0) < 0, changeUnit: ' kg',
      });
    }

    if (stats?.heart_rate) {
      cards.push({
        key: 'hr', icon: '❤️', label: 'Resting HR',
        value: stats.heart_rate.avg_resting + ' bpm',
        subtitle: `Range: ${stats.heart_rate.min}–${stats.heart_rate.max} bpm`,
        sparkline: sparks?.heart_rate, sparkColor: '#ef4444',
        change: null, changeUnit: '',
      });
    }

    if (stats?.checklist) {
      cards.push({
        key: 'checklist', icon: '☑️', label: 'Checklist',
        value: stats.checklist.avg_completion_rate + '%',
        subtitle: `${stats.checklist.total_completed}/${stats.checklist.total_items} items done`,
        sparkline: sparks?.checklist, sparkColor: '#059669',
        change: comp?.checklist_change_pct, changePositive: (comp?.checklist_change_pct ?? 0) > 0, changeUnit: '%',
      });
    }

    if (stats?.diary) {
      cards.push({
        key: 'diary', icon: '📝', label: 'Diary Entries',
        value: stats.diary.total_entries.toString(),
        subtitle: `Avg ${stats.diary.avg_entries_per_day}/day · ${stats.diary.days_with_entries} days`,
        sparkline: null, sparkColor: '#7c3aed',
        change: null, changeUnit: '',
      });
    }

    if (stats?.blood_pressure) {
      cards.push({
        key: 'bp', icon: '🩸', label: 'Blood Pressure',
        value: `${stats.blood_pressure.avg_systolic}/${stats.blood_pressure.avg_diastolic}`,
        subtitle: `${stats.blood_pressure.readings_count} readings`,
        sparkline: null, sparkColor: '#dc2626',
        change: null, changeUnit: '',
      });
    }

    if (stats?.spo2) {
      cards.push({
        key: 'spo2', icon: '🫁', label: 'SpO2',
        value: stats.spo2.avg + '%',
        subtitle: `Min: ${stats.spo2.min}%`,
        sparkline: null, sparkColor: '#0284c7',
        change: null, changeUnit: '',
      });
    }

    return cards;
  });

  // ============================
  // Helpers
  // ============================

  getCategoryIcon(category: string): string {
    const map: Record<string, string> = {
      sleep: '😴', activity: '🏃', diet: '🍽', medication: '💊', mood: '😊', weight: '⚖️',
    };
    return map[category] || '📌';
  }

  absVal(n: number): number { return Math.abs(n); }
}
