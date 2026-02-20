import { Component, OnInit, signal, computed } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SlicePipe, DecimalPipe } from '@angular/common';
import { DashboardService, DashboardData, ActionItem, HealthCategoryCard, ActivityItem } from '../../core/services/dashboard.service';
import { ChatNavigationService } from '../../core/services/chat-navigation.service';
import { DiagnosticService } from '../../core/services/diagnostic.service';
import { TreatmentService } from '../../core/services/treatment.service';
import { TreatmentPlan, FinalPlan } from '../../core/models/treatment.model';
import { DiagnosticReport, DiagnosticFinding, URGENCY_LABELS, FINDING_CATEGORY_ICONS } from '../../core/models/diagnostic.model';
import { MedicationRecord } from '../../core/models/medication.model';
import { WearableService } from '../../core/services/wearable.service';
import { WearableData } from '../../core/models/wearable.model';
import { DiaryService, DiaryEntry, DailySummary } from '../../core/services/diary.service';
import { ChecklistService } from '../../core/services/checklist.service';
import { ChecklistItem, TIME_SLOTS, CATEGORY_ICONS, ChecklistCategory } from '../../core/models/checklist.model';
import { LongitudinalService } from '../../core/services/longitudinal.service';
import { LongitudinalSummary, BiomarkerTimeline } from '../../core/models/longitudinal.model';
import { HealthCameraComponent } from '../../shared/components/health-camera/health-camera.component';
import { SettingsService, DashboardWidgetPrefs } from '../../core/services/settings.service';
import { todayIST } from '../../shared/utils/date.utils';
import { HealthProfileService } from '../../core/services/health-profile.service';
import { InAppNotificationService, NOTIFICATION_TYPE_CONFIG, NotificationType } from '../../core/services/in-app-notification.service';
import { LifestyleInsightsService, LifestyleSummary } from '../../core/services/lifestyle-insights.service';
import { GamificationService, DailyHealthScore } from '../../core/services/gamification.service';
import { QuickTapService, QuickTapPattern } from '../../core/services/quick-tap.service';
import { SparklineComponent } from '../../shared/components/sparkline/sparkline.component';
import { RELATIONSHIP_LABELS, ProfileRelationship } from '../../core/models/health-profile.model';
import { HealthScoreService, HealthScore, PillarDetail, MetricComponent } from '../../core/services/health-score.service';
import { AiHealthInsightsService, HealthAIInsights } from '../../core/services/ai-health-insights.service';
import { CycleTrackingService } from '../../core/services/cycle-tracking.service';
import { RoutineService, Blueprint, Checkin } from '../../core/services/routine.service';
import { RoutineAutoLogService } from '../../core/services/routine-auto-log.service';
import { CgmService, DailySummary as CgmDailySummary, CGMReading } from '../../core/services/cgm.service';
import { CyclePhaseInfo, CYCLE_PHASE_LABELS, CYCLE_PHASE_EMOJIS, CYCLE_PHASE_COLORS } from '../../core/models/cycle-tracking.model';
import { FeatureModulesService } from '../../core/services/feature-modules.service';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [SlicePipe, DecimalPipe, HealthCameraComponent, RouterLink, SparklineComponent],
  template: `
    <div class="space-y-6 pb-4 animate-fade-in">

      <!-- ============================================ -->
      <!-- REACT HEADER: Date + Greeting                -->
      <!-- ============================================ -->
      <header class="space-y-1 lg:hidden">
        <p class="text-xs text-gray-400 font-medium">{{ todayDate() }}</p>
        <h1 class="font-display text-2xl font-bold text-gray-900">
          {{ greeting() }}, <span class="text-primary-600">{{ (data()?.userName || 'there').split(' ')[0] }}</span>
        </h1>
      </header>

      <!-- ============================================ -->
      <!-- REACT HEALTH PILLARS SECTION                 -->
      <!-- ============================================ -->
      @if (loading()) {
        <div class="space-y-4">
          <!-- Overall Score Skeleton -->
          <div class="flex items-center gap-4 p-4 rounded-2xl bg-white/50">
            <div class="w-24 h-24 rounded-full bg-gray-100 animate-pulse"></div>
            <div class="flex-1 space-y-2">
              <div class="h-3 w-24 rounded bg-gray-100 animate-pulse"></div>
              <div class="h-6 w-32 rounded bg-gray-100 animate-pulse"></div>
              <div class="h-3 w-20 rounded bg-gray-100 animate-pulse"></div>
            </div>
          </div>
          <!-- Pillar Cards Skeleton -->
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-3">
            @for (i of [1,2,3,4,5]; track i) {
              <div class="p-4 rounded-2xl bg-white/50 space-y-3">
                <div class="w-8 h-8 mx-auto rounded-full bg-gray-100 animate-pulse"></div>
                <div class="w-16 h-16 mx-auto rounded-full bg-gray-100 animate-pulse"></div>
                <div class="h-3 w-16 mx-auto rounded bg-gray-100 animate-pulse"></div>
                <div class="h-3 w-12 mx-auto rounded bg-gray-100 animate-pulse"></div>
              </div>
            }
          </div>
        </div>
      } @else if (pillarCards().length > 0) {
        <section class="space-y-4">
          <!-- Overall Score Card (React: glass card with xl ProgressRing) -->
          <div class="flex items-center gap-4 p-4 rounded-2xl glass">
            <!-- ProgressRing xl: 96px, radius=44, strokeWidth=8 -->
            <div class="relative inline-flex items-center justify-center">
              @if (computingPillarScore()) {
                <svg width="96" height="96" class="-rotate-90 transform animate-pulse">
                  <circle cx="48" cy="48" r="44" fill="none" stroke="currentColor" stroke-width="8" class="text-gray-100" />
                </svg>
                <div class="absolute inset-0 flex flex-col items-center justify-center">
                  <span class="font-display font-bold text-lg text-gray-400">...</span>
                </div>
              } @else if (pillarScore()) {
                <svg width="96" height="96" class="-rotate-90 transform">
                  <defs>
                    <linearGradient id="ring-overall" x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stop-color="#0d9488" />
                      <stop offset="100%" stop-color="#3b82f6" />
                    </linearGradient>
                  </defs>
                  <circle cx="48" cy="48" r="44" fill="none" stroke="currentColor" stroke-width="8" class="text-gray-100" />
                  <circle cx="48" cy="48" r="44" fill="none" stroke="url(#ring-overall)" stroke-width="8" stroke-linecap="round"
                    [attr.stroke-dasharray]="44 * 2 * 3.14159"
                    [attr.stroke-dashoffset]="(44 * 2 * 3.14159) - (pillarScore()!.overall_score / 100) * (44 * 2 * 3.14159)"
                    class="transition-all duration-1000 ease-out" />
                </svg>
                <div class="absolute inset-0 flex flex-col items-center justify-center">
                  <span class="font-display font-bold text-lg text-gray-900">{{ pillarScore()!.overall_score }}</span>
                </div>
              } @else {
                <svg width="96" height="96" class="-rotate-90 transform">
                  <circle cx="48" cy="48" r="44" fill="none" stroke="currentColor" stroke-width="8" class="text-gray-100" />
                </svg>
                <div class="absolute inset-0 flex flex-col items-center justify-center">
                  <span class="font-display font-bold text-lg text-gray-400">&mdash;</span>
                </div>
              }
            </div>
            <div class="flex-1">
              <p class="text-sm text-gray-500 mb-0.5">Overall Health Score</p>
              <p class="font-display text-2xl font-bold text-gray-900">
                @if (pillarScore()) {
                  {{ pillarScoreLabel() }}
                } @else {
                  &mdash;
                }
              </p>
              <p class="text-xs text-gray-400 mt-1">Based on 5 health pillars</p>
            </div>
          </div>

          <!-- 5 Pillar Cards Grid (React: grid-cols-2 sm:grid-cols-5) -->
          <div class="grid grid-cols-2 sm:grid-cols-5 gap-3">
            @for (p of pillarCards(); track p.key) {
              <div class="relative p-4 rounded-2xl cursor-pointer transition-shadow shadow-soft hover:shadow-medium"
                   [class]="'gradient-' + getPillarGradientClass(p.key)"
                   (click)="togglePillarExpand(p.key)">
                <!-- Glass overlay -->
                <div class="absolute inset-0 bg-white/60 backdrop-blur-sm rounded-2xl"></div>
                <!-- Content -->
                <div class="relative flex flex-col items-center text-center">
                  <span class="text-2xl mb-2">{{ p.icon }}</span>
                  <!-- ProgressRing md: 64px, radius=29.5, strokeWidth=5 -->
                  <div class="relative inline-flex items-center justify-center">
                    <svg width="64" height="64" class="-rotate-90 transform">
                      <defs>
                        <linearGradient [attr.id]="'ring-' + p.key" x1="0%" y1="0%" x2="100%" y2="100%">
                          <stop offset="0%" [attr.stop-color]="getPillarRingGradient(p.key)[0]" />
                          <stop offset="100%" [attr.stop-color]="getPillarRingGradient(p.key)[1]" />
                        </linearGradient>
                      </defs>
                      <circle cx="32" cy="32" r="29.5" fill="none" stroke="currentColor" stroke-width="5" class="text-gray-100" />
                      <circle cx="32" cy="32" r="29.5" fill="none" [attr.stroke]="'url(#ring-' + p.key + ')'" stroke-width="5" stroke-linecap="round"
                        [attr.stroke-dasharray]="29.5 * 2 * 3.14159"
                        [attr.stroke-dashoffset]="(29.5 * 2 * 3.14159) - (p.score / 100) * (29.5 * 2 * 3.14159)"
                        class="transition-all duration-1000 ease-out" />
                    </svg>
                    <div class="absolute inset-0 flex items-center justify-center">
                      <span class="font-display font-bold text-sm text-gray-900">{{ p.score }}%</span>
                    </div>
                  </div>
                  <p class="mt-2 text-xs font-medium text-gray-700">{{ p.label }}</p>
                  <p class="text-xs font-semibold mt-0.5"
                     [class]="p.score >= 80 ? 'text-success-500' : p.score >= 55 ? 'text-warning-600' : 'text-danger-600'">
                    {{ p.score >= 85 ? 'Excellent' : p.score >= 70 ? 'Good' : p.score >= 55 ? 'Fair' : 'Needs Attention' }}
                  </p>
                </div>
              </div>
            }
          </div>
        </section>

        <!-- Expanded Pillar Detail (Angular-only feature, kept) -->
        @if (expandedPillar() && expandedPillarDetail()) {
          <div class="card card-p-md animate-fade-in">
            <div class="flex items-center justify-between mb-2">
              <span class="text-xs font-semibold" style="color: var(--hg-text-primary);">
                {{ getExpandedPillarLabel() }} \u2014 Metric Breakdown
              </span>
              <button (click)="expandedPillar.set(null)" class="text-[10px] hover:opacity-80" style="color: var(--hg-text-tertiary);">\u2716</button>
            </div>
            <div class="space-y-1.5">
              @for (c of expandedPillarDetail()!.components; track c.metric) {
                <div class="flex items-center gap-2 text-[11px]">
                  <span class="w-2 h-2 rounded-full shrink-0" [style.background]="getPillarColor(c.score)"></span>
                  <span class="flex-1 truncate" style="color: var(--hg-text-secondary);">{{ c.display_name }}</span>
                  <span class="font-medium" style="color: var(--hg-text-primary);">{{ c.value }} {{ c.unit }}</span>
                  <span class="w-7 text-right" style="color: var(--hg-text-tertiary);">{{ c.score }}</span>
                  <span class="text-[9px] px-1 py-0.5 rounded"
                        [class]="c.source === 'wearable' ? 'bg-[var(--hg-brand-bg)] text-[var(--hg-brand)]' :
                                 c.source === 'blood_report' ? 'bg-red-50 text-red-500' :
                                 c.source === 'diary' ? 'bg-purple-50 text-purple-500' :
                                 'bg-[var(--hg-bg-primary)] text-[var(--hg-text-tertiary)]'">
                    {{ c.source === 'blood_report' ? 'lab' : c.source }}
                  </span>
                </div>
              }
            </div>
            @if (expandedPillarDetail()!.missing_data.length > 0) {
              <div class="mt-2 pt-2 border-t border-[var(--hg-border-light)]">
                <p class="text-[10px] text-amber-600 font-medium mb-1">\u{26A0}\u{FE0F} Missing Data (would improve confidence):</p>
                @for (m of expandedPillarDetail()!.missing_data; track m) {
                  <p class="text-[10px] ml-3" style="color: var(--hg-text-tertiary);">\u{2022} {{ m }}</p>
                }
              </div>
            }
          </div>
        }
      }

      <!-- ============================================ -->
      <!-- REACT QUICK ACTIONS: Horizontal scroll row   -->
      <!-- ============================================ -->
      @if (!loading()) {
        <section>
          <div class="flex gap-2 overflow-x-auto pb-2 -mx-4 px-4 scrollbar-hide">
            <button (click)="navigateTo('/records')"
              class="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white shadow-soft border border-gray-100 whitespace-nowrap">
              <div class="w-8 h-8 rounded-lg bg-blue-500 flex items-center justify-center">
                <svg class="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"/>
                </svg>
              </div>
              <span class="text-sm font-medium text-gray-700">Upload Report</span>
            </button>
            <button (click)="navigateTo('/chat')"
              class="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white shadow-soft border border-gray-100 whitespace-nowrap">
              <div class="w-8 h-8 rounded-lg bg-emerald-500 flex items-center justify-center">
                <svg class="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a5.969 5.969 0 01-.474-.065 4.48 4.48 0 00.978-2.025c.09-.457-.133-.901-.467-1.226C3.93 16.178 3 14.189 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z"/>
                </svg>
              </div>
              <span class="text-sm font-medium text-gray-700">Ask Doctor</span>
            </button>
            <button (click)="navigateTo('/medications')"
              class="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white shadow-soft border border-gray-100 whitespace-nowrap">
              <div class="w-8 h-8 rounded-lg bg-purple-500 flex items-center justify-center">
                <svg class="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5"/>
                </svg>
              </div>
              <span class="text-sm font-medium text-gray-700">Log Meds</span>
            </button>
          </div>
        </section>
      }

      <!-- ============================================ -->
      <!-- REACT AI INSIGHTS CARD (glass variant)       -->
      <!-- ============================================ -->
      @if (!loading()) {
        <section>
          <div class="rounded-2xl shadow-soft glass p-4">
            <!-- Header -->
            <div class="flex items-center justify-between mb-3">
              <div class="flex items-center gap-2">
                <div class="w-8 h-8 rounded-lg gradient-primary flex items-center justify-center">
                  <svg class="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.455 2.456L21.75 6l-1.036.259a3.375 3.375 0 00-2.455 2.456zM16.894 20.567L16.5 21.75l-.394-1.183a2.25 2.25 0 00-1.423-1.423L13.5 18.75l1.183-.394a2.25 2.25 0 001.423-1.423l.394-1.183.394 1.183a2.25 2.25 0 001.423 1.423l1.183.394-1.183.394a2.25 2.25 0 00-1.423 1.423z"/>
                  </svg>
                </div>
                <h3 class="font-display font-semibold text-gray-900">AI Health Insights</h3>
              </div>
              <span class="badge badge-blue text-[10px]">&#10024; AI Generated</span>
            </div>

            <!-- Body -->
            @if (latestAiInsight()) {
              <div class="space-y-3">
                <!-- Summary -->
                <p class="text-sm text-gray-600 leading-relaxed">{{ latestAiInsight()!.summary }}</p>

                <!-- Risk alerts as insight rows -->
                @if (latestAiInsight()!.risk_alerts?.length) {
                  @for (alert of latestAiInsight()!.risk_alerts!.slice(0, 3); track $index) {
                    <div class="flex items-start gap-3 p-3 rounded-xl border"
                         [class]="alert.severity === 'high' ? 'bg-danger-50 border-danger-100' : alert.severity === 'medium' ? 'bg-warning-50 border-warning-100' : 'bg-primary-50 border-primary-100'">
                      <div class="mt-0.5"
                           [class]="alert.severity === 'high' ? 'text-danger-500' : alert.severity === 'medium' ? 'text-warning-500' : 'text-primary-500'">
                        <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                          @if (alert.severity === 'high') {
                            <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 18L9 11.25l4.306 4.307a11.95 11.95 0 015.814-5.519l2.74-1.22m0 0l-5.94-2.28m5.94 2.28l-2.28 5.941"/>
                          } @else if (alert.severity === 'medium') {
                            <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z"/>
                          } @else {
                            <path stroke-linecap="round" stroke-linejoin="round" d="M11.25 11.25l.041-.02a.75.75 0 011.063.852l-.708 2.836a.75.75 0 001.063.853l.041-.021M21 12a9 9 0 11-18 0 9 9 0 0118 0zm-9-3.75h.008v.008H12V8.25z"/>
                          }
                        </svg>
                      </div>
                      <div class="flex-1 min-w-0">
                        <p class="text-sm font-medium text-gray-900">{{ alert.title }}</p>
                        @if (alert.detail) {
                          <p class="text-xs text-gray-500 mt-0.5 line-clamp-2">{{ alert.detail }}</p>
                        }
                      </div>
                    </div>
                  }
                }

                <!-- Weekly Goals -->
                @if (latestAiInsight()!.weekly_goals?.length) {
                  <div class="pt-3 border-t border-gray-100">
                    <div class="text-xs font-semibold text-gray-900 mb-2">This Week's Goals</div>
                    <div class="flex flex-col gap-1.5">
                      @for (g of latestAiInsight()!.weekly_goals!.slice(0, 3); track $index) {
                        <div class="flex items-center gap-2 text-xs text-gray-600">
                          <div class="w-4 h-4 rounded border-[1.5px] border-gray-200 shrink-0"></div>
                          <span>{{ g.goal }}</span>
                          @if (g.pillar) {
                            <span class="ml-auto text-[9px] font-semibold px-1.5 py-0.5 rounded shrink-0"
                                  [style.background]="g.pillar === 'stress_mental' ? '#fef3c7' : g.pillar === 'physical_fitness' ? '#dcfce7' : '#dbeafe'">
                              {{ g.pillar === 'stress_mental' ? 'Stress' : g.pillar === 'physical_fitness' ? 'Fitness' : g.pillar === 'cardiovascular' ? 'Cardio' : g.pillar === 'recovery_sleep' ? 'Recovery' : 'Body' }}
                            </span>
                          }
                        </div>
                      }
                    </div>
                  </div>
                }

                <!-- View all link -->
                <button (click)="navigateTo('/insights')"
                  class="w-full flex items-center justify-center gap-1 text-sm text-primary-600 font-medium py-2 hover:text-primary-700 transition-colors">
                  View all insights
                  <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M8.25 4.5l7.5 7.5-7.5 7.5"/>
                  </svg>
                </button>
              </div>
            } @else {
              <div class="text-center py-6 text-gray-400">
                <svg class="w-8 h-8 mx-auto mb-2 opacity-50" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09z"/>
                </svg>
                <p class="text-sm">No insights available yet</p>
                <p class="text-xs mt-1">Upload a health report to get personalized insights</p>
                <button (click)="navigateTo('/insights')"
                  class="mt-3 px-4 py-2 text-white rounded-lg text-xs font-semibold transition-colors hover:opacity-90 gradient-primary">
                  Get Started
                </button>
              </div>
            }
          </div>
        </section>
      }

      <!-- ============================================ -->
      <!-- REACT FAB: Floating Action Button (mobile)   -->
      <!-- ============================================ -->
      <button (click)="openDiaryFab()"
        class="fixed right-4 bottom-24 lg:hidden w-14 h-14 rounded-full gradient-primary shadow-elevated flex items-center justify-center z-40">
        <svg class="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 4.5v15m7.5-7.5h-15"/>
        </svg>
      </button>

      <!-- ============================================ -->
      <!-- ANGULAR-ONLY: Profile context banner          -->
      <!-- ============================================ -->
      @if (profileService.activeProfile() && !profileService.activeProfile()!.is_default) {
        <div
          class="flex items-center gap-3 px-4 py-3 rounded-xl"
          [style.background]="profileService.activeProfile()!.color + '12'"
          [style.border-left]="'4px solid ' + profileService.activeProfile()!.color"
        >
          <span class="text-2xl">{{ profileService.activeProfile()!.avatar_emoji }}</span>
          <div>
            <div class="text-sm font-semibold" style="color: var(--hg-text-primary);">{{ profileService.activeProfile()!.name }}'s Health Data</div>
            <div class="text-[11px]" style="color: var(--hg-text-secondary);">{{ getProfileRelLabel(profileService.activeProfile()!.relationship) }} &middot; Switch profiles from the sidebar</div>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- ANGULAR-ONLY: Onboarding Completion Card     -->
      <!-- ============================================ -->
      @if (showOnboardingCard()) {
        <div class="bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-2xl p-4 sm:p-5">
          <div class="flex items-start gap-3">
            <div class="w-10 h-10 rounded-xl bg-amber-100 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"/>
              </svg>
            </div>
            <div class="flex-1 min-w-0">
              <h3 class="text-sm font-bold mb-0.5" style="color: var(--hg-text-primary);">Complete Your Health Profile</h3>
              <p class="text-xs mb-3" style="color: var(--hg-text-secondary);">Finish setting up to get personalized health insights and AI analysis.</p>
              <div class="flex items-center gap-1.5 mb-3">
                @for (s of [1,2,3,4]; track s) {
                  <div class="h-1.5 flex-1 rounded-full transition-colors"
                       [class]="onboardingStep() >= s ? 'bg-amber-500' : 'bg-[var(--hg-border-light)]'"></div>
                }
              </div>
              <a routerLink="/onboarding"
                 class="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-500 text-white rounded-lg text-xs font-semibold hover:bg-amber-600 transition-colors">
                Continue Setup
                <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M13.5 4.5L21 12m0 0l-7.5 7.5M21 12H3"/>
                </svg>
              </a>
            </div>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- ANGULAR-ONLY: Pending + Quick Log             -->
      <!-- ============================================ -->
      @if (!loading()) {
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <!-- Pending -->
          @if (notifService.unreadCount() > 0) {
            <div class="card card-p-lg">
              <div class="section-header mb-3">
                <span class="section-header-title text-[14px]">&#x23F0; Pending</span>
                <button (click)="notifService.panelOpen.set(true)" class="section-header-action cursor-pointer">View all &#x2192;</button>
              </div>
              <div class="flex flex-col gap-2">
                @for (group of notifService.notifications().slice(0, 3); track group.group_key) {
                  @if (group.unreadCount > 0 && !group.items[0]?.acted_on) {
                    <div class="flex justify-between items-center p-2.5 rounded-[10px]" style="background: var(--hg-bg-primary);">
                      <div>
                        <div class="text-[12px] font-medium" style="color: var(--hg-text-primary);">{{ group.icon }} {{ group.itemSummary }}</div>
                        <div class="text-[10px]" style="color: var(--hg-text-tertiary);">{{ group.dayLabel }}</div>
                      </div>
                      @if (group.action_type === 'batch_log_meds') {
                        <button (click)="notifService.batchLogMedicationsTaken(group.action_data.medication_ids, group.action_data.date)"
                                class="px-2.5 py-1 rounded-md text-[10px] font-semibold text-white shrink-0"
                                style="background: var(--hg-brand-primary);">
                          All Taken
                        </button>
                      }
                    </div>
                  }
                }
              </div>
            </div>
          }

          <!-- Quick Log -->
          <div class="card card-p-md">
            <div class="text-[12px] font-semibold mb-2.5" style="color: var(--hg-text-primary);">&#x26A1; Quick Log</div>
            <div class="grid grid-cols-2 gap-2">
              <button (click)="openDiaryFab()" class="flex items-center gap-2 p-2.5 rounded-[10px] text-[12px] font-medium cursor-pointer transition-colors hover:opacity-80" style="background: #fef3c7; color: var(--hg-text-primary);">
                <span class="text-[16px]">&#x1F4DD;</span> Diary Entry
              </button>
              <button (click)="navigateTo('/samsung-health')" class="flex items-center gap-2 p-2.5 rounded-[10px] text-[12px] font-medium cursor-pointer transition-colors hover:opacity-80" style="background: #f3e8ff; color: var(--hg-text-primary);">
                <span class="text-[16px]">&#x231A;</span> Sync Watch
              </button>
              <button (click)="navigateTo('/records')" class="flex items-center gap-2 p-2.5 rounded-[10px] text-[12px] font-medium cursor-pointer transition-colors hover:opacity-80" style="background: #dbeafe; color: var(--hg-text-primary);">
                <span class="text-[16px]">&#x1F52C;</span> Upload Report
              </button>
              <button (click)="navigateTo('/medications')" class="flex items-center gap-2 p-2.5 rounded-[10px] text-[12px] font-medium cursor-pointer transition-colors hover:opacity-80" style="background: #dcfce7; color: var(--hg-text-primary);">
                <span class="text-[16px]">&#x1F48A;</span> Log Meds
              </button>
            </div>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 4: Streaks + Action Items (2-col)    -->
      <!-- ============================================ -->
      @if (!loading()) {
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <!-- Streaks & Badges -->
          @if (fm.isEnabled('gamification')) {
          <div class="card card-p-md">
            <div class="section-header mb-3">
              <span class="section-header-title text-[14px]">🏆 Streaks & Badges</span>
              <button (click)="navigateTo('/achievements')" class="section-header-action cursor-pointer">View all →</button>
            </div>
            <div class="flex gap-2 mb-3 flex-wrap">
              @for (streak of topStreaks(); track streak.type) {
                <span class="px-2.5 py-1 rounded-lg text-[12px] font-semibold" style="background: #dcfce7; color: #166534;">
                  {{ streak.icon }} {{ streak.current }} 🔥
                </span>
              }
              @if (topStreaks().length === 0) {
                <span class="text-xs" style="color: var(--hg-text-tertiary);">No active streaks — start today!</span>
              }
            </div>
            <div class="flex gap-2 flex-wrap">
              @for (badge of recentBadges(); track badge.badge_id) {
                <div [title]="badge.badge_name + ': ' + badge.badge_description"
                     class="w-8 h-8 rounded-lg flex items-center justify-center text-[16px]" style="background: var(--hg-bg-primary);">
                  {{ badge.badge_icon }}
                </div>
              }
              @if (gamification.totalBadges() > 6) {
                <div class="w-8 h-8 rounded-lg flex items-center justify-center text-[11px]" style="background: var(--hg-bg-primary); color: var(--hg-text-tertiary);">
                  +{{ gamification.totalBadges() - 6 }}
                </div>
              }
              @if (gamification.totalBadges() === 0) {
                <span class="text-xs" style="color: var(--hg-text-tertiary);">Earn badges by building healthy habits!</span>
              }
            </div>
          </div>
          }

          <!-- Action Items -->
          @if (data()?.actionItems?.length) {
            <div class="card card-p-md">
              <div class="section-header mb-3">
                <span class="section-header-title text-[14px]">📋 Action Items</span>
                <span class="text-[12px] font-semibold text-red-500">{{ data()!.actionItems.length }} pending</span>
              </div>
              <div class="flex flex-col gap-2">
                @for (action of data()!.actionItems.slice(0, 3); track action.id) {
                  <button (click)="handleAction(action)"
                    class="flex items-center gap-2.5 p-2.5 rounded-[10px] cursor-pointer text-left transition-colors hover:opacity-80"
                    [style.background]="action.priority === 'urgent' ? '#fef2f2' : action.priority === 'important' ? '#fffbeb' : '#f8fafc'">
                    <span class="text-[14px]">{{ action.priority === 'urgent' ? '🔴' : action.priority === 'important' ? '🟡' : '🔵' }}</span>
                    <div class="flex-1 min-w-0">
                      <div class="text-[12px] font-medium truncate"
                           [style.color]="action.priority === 'urgent' ? '#991b1b' : action.priority === 'important' ? '#92400e' : '#334155'">
                        {{ action.title }}
                      </div>
                    </div>
                    <span class="text-[12px]" style="color: var(--hg-text-tertiary);">→</span>
                  </button>
                }
              </div>
            </div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 5: Additional Action Items (full)    -->
      <!-- ============================================ -->
      @if (loading()) {
        <div class="space-y-3">
          <div class="h-5 w-32 bg-[var(--hg-border-light)] rounded animate-pulse"></div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            @for (i of [1,2]; track i) {
              <div class="card card-p-md">
                <div class="flex items-start gap-3">
                  <div class="w-9 h-9 bg-[var(--hg-bg-tertiary)] rounded-lg animate-pulse"></div>
                  <div class="flex-1 space-y-2">
                    <div class="h-4 w-40 bg-[var(--hg-bg-tertiary)] rounded animate-pulse"></div>
                    <div class="h-3 w-56 bg-[var(--hg-bg-primary)] rounded animate-pulse"></div>
                  </div>
                </div>
              </div>
            }
          </div>
        </div>
      } @else if (data()?.actionItems?.length) {
        <div>
          <div class="section-header mb-3">
            <h2 class="section-header-title">Action Items</h2>
            <span class="text-[11px] font-medium" style="color: var(--hg-text-tertiary);">{{ data()!.actionItems.length }} pending</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            @for (action of data()!.actionItems; track action.id) {
              <button
                (click)="handleAction(action)"
                class="card-hover p-4 text-left group"
                [class.border-l-[3px]]="true"
                [class.border-l-danger-500]="action.priority === 'urgent'"
                [class.border-l-warning-500]="action.priority === 'important'"
                [class.border-l-primary-400]="action.priority === 'routine'"
              >
                <div class="flex items-start gap-3">
                  <div
                    class="w-9 h-9 rounded-lg flex items-center justify-center text-sm flex-shrink-0"
                    [class.bg-danger-50]="action.priority === 'urgent'"
                    [class.bg-warning-50]="action.priority === 'important'"
                    [class.bg-primary-50]="action.priority === 'routine'"
                  >
                    {{ action.icon }}
                  </div>
                  <div class="min-w-0">
                    <h3 class="text-sm font-semibold group-hover:text-primary-700 transition-colors truncate" style="color: var(--hg-text-primary);">
                      {{ action.title }}
                    </h3>
                    <p class="text-xs mt-0.5 leading-relaxed" style="color: var(--hg-text-secondary);">{{ action.description }}</p>
                  </div>
                  <svg class="w-4 h-4 group-hover:text-primary-500 transition-colors flex-shrink-0 mt-0.5" style="color: var(--hg-text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>
                  </svg>
                </div>
              </button>
            }
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 3: Health Overview Cards             -->
      <!-- ============================================ -->
      @if (loading()) {
        <div class="space-y-3">
          <div class="h-5 w-40 bg-[var(--hg-border-light)] rounded animate-pulse"></div>
          <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            @for (i of [1,2,3,4]; track i) {
              <div class="card card-p-md space-y-3">
                <div class="flex items-center gap-2">
                  <div class="w-8 h-8 bg-[var(--hg-bg-tertiary)] rounded-lg animate-pulse"></div>
                  <div class="h-3 w-16 bg-[var(--hg-bg-tertiary)] rounded animate-pulse"></div>
                </div>
                <div class="h-3 w-24 bg-[var(--hg-bg-primary)] rounded animate-pulse"></div>
                <div class="h-5 w-12 bg-[var(--hg-bg-tertiary)] rounded-full animate-pulse"></div>
              </div>
            }
          </div>
        </div>
      } @else if (data()?.healthCategories?.length) {
        <div>
          <div class="section-header mb-3">
            <h2 class="section-header-title">Health Overview</h2>
            <button (click)="navigateTo('/records')" class="section-header-action">View All Results →</button>
          </div>
          <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            @for (cat of data()!.healthCategories; track cat.id) {
              <button
                (click)="navigateTo('/records')"
                class="card-hover p-4 text-left"
              >
                <div class="flex items-center gap-2 mb-2.5">
                  <span class="text-xl">{{ cat.emoji }}</span>
                  <h3 class="text-xs font-semibold truncate" style="color: var(--hg-text-primary);">{{ cat.name }}</h3>
                </div>

                @if (cat.keyMetric) {
                  <p class="text-[11px] truncate mb-2" style="color: var(--hg-text-secondary);" [title]="cat.keyMetric">{{ cat.keyMetric }}</p>
                }

                <div class="flex items-center justify-between">
                  <span
                    class="inline-flex items-center gap-1 text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    [class.bg-accent-50]="cat.status === 'good'"
                    [class.text-accent-700]="cat.status === 'good'"
                    [class.bg-warning-50]="cat.status === 'attention'"
                    [class.text-warning-700]="cat.status === 'attention'"
                    [class.bg-danger-50]="cat.status === 'concerning'"
                    [class.text-danger-700]="cat.status === 'concerning'"
                  >
                    <span class="w-1.5 h-1.5 rounded-full"
                      [class.bg-accent-500]="cat.status === 'good'"
                      [class.bg-warning-500]="cat.status === 'attention'"
                      [class.bg-danger-500]="cat.status === 'concerning'"
                    ></span>
                    {{ cat.statusLabel }}
                  </span>
                  <span class="text-[10px]" style="color: var(--hg-text-tertiary);">{{ cat.totalTests }} test{{ cat.totalTests > 1 ? 's' : '' }}</span>
                </div>
              </button>
            }
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 3B: Diagnostic Intelligence           -->
      <!-- ============================================ -->
      @if (!loading() && latestDiagnostic() && fm.isEnabled('ai_diagnosis')) {
        <div>
          <div class="section-header mb-3">
            <h2 class="section-header-title">Diagnostic Intelligence</h2>
            <button (click)="navigateTo('/diagnosis')" class="section-header-action">View All →</button>
          </div>
          <button
            (click)="navigateTo('/diagnosis')"
            class="card-hover p-4 w-full text-left"
          >
            <div class="flex items-start gap-3">
              <div class="w-10 h-10 rounded-lg flex items-center justify-center flex-shrink-0"
                [class.bg-red-50]="latestDiagnostic()!.urgency_level === 'emergency'"
                [class.bg-orange-50]="latestDiagnostic()!.urgency_level === 'urgent'"
                [class.bg-yellow-50]="latestDiagnostic()!.urgency_level === 'soon'"
                [class.bg-green-50]="latestDiagnostic()!.urgency_level === 'routine'"
              >
                <svg class="w-5 h-5"
                  [class.text-red-600]="latestDiagnostic()!.urgency_level === 'emergency'"
                  [class.text-orange-600]="latestDiagnostic()!.urgency_level === 'urgent'"
                  [class.text-yellow-600]="latestDiagnostic()!.urgency_level === 'soon'"
                  [class.text-green-600]="latestDiagnostic()!.urgency_level === 'routine'"
                  fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"/>
                </svg>
              </div>
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2 flex-wrap">
                  <span class="text-sm font-semibold" style="color: var(--hg-text-primary);">Latest Analysis</span>
                  <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border"
                    [class.bg-red-50]="latestDiagnostic()!.urgency_level === 'emergency'"
                    [class.text-red-700]="latestDiagnostic()!.urgency_level === 'emergency'"
                    [class.border-red-200]="latestDiagnostic()!.urgency_level === 'emergency'"
                    [class.bg-orange-50]="latestDiagnostic()!.urgency_level === 'urgent'"
                    [class.text-orange-700]="latestDiagnostic()!.urgency_level === 'urgent'"
                    [class.border-orange-200]="latestDiagnostic()!.urgency_level === 'urgent'"
                    [class.bg-yellow-50]="latestDiagnostic()!.urgency_level === 'soon'"
                    [class.text-yellow-700]="latestDiagnostic()!.urgency_level === 'soon'"
                    [class.border-yellow-200]="latestDiagnostic()!.urgency_level === 'soon'"
                    [class.bg-green-50]="latestDiagnostic()!.urgency_level === 'routine'"
                    [class.text-green-700]="latestDiagnostic()!.urgency_level === 'routine'"
                    [class.border-green-200]="latestDiagnostic()!.urgency_level === 'routine'"
                  >
                    {{ getDiagnosticUrgencyLabel(latestDiagnostic()!.urgency_level) }}
                  </span>
                  <span class="text-[10px]" style="color: var(--hg-text-tertiary);">{{ getDiagnosticFindingsCount() }} finding{{ getDiagnosticFindingsCount() !== 1 ? 's' : '' }}</span>
                </div>
                @if (latestDiagnostic()!.summary) {
                  <p class="text-xs mt-1 leading-relaxed line-clamp-2" style="color: var(--hg-text-secondary);">{{ latestDiagnostic()!.summary }}</p>
                }
                @if (topDiagnosticFindings().length > 0) {
                  <div class="flex flex-wrap gap-1 mt-2">
                    @for (f of topDiagnosticFindings(); track $index) {
                      <span class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-medium"
                        [class.bg-red-50]="f.severity === 'critical'"
                        [class.text-red-700]="f.severity === 'critical'"
                        [class.bg-orange-50]="f.severity === 'severe'"
                        [class.text-orange-700]="f.severity === 'severe'"
                        [class.bg-yellow-50]="f.severity === 'moderate'"
                        [class.text-yellow-700]="f.severity === 'moderate'"
                        [class.bg-gray-50]="f.severity !== 'critical' && f.severity !== 'severe' && f.severity !== 'moderate'"
                        [class.text-gray-600]="f.severity !== 'critical' && f.severity !== 'severe' && f.severity !== 'moderate'"
                      >
                        {{ getDiagnosticIcon(f.category) }} {{ f.title }}
                      </span>
                    }
                  </div>
                }
              </div>
              <svg class="w-4 h-4 flex-shrink-0 mt-1" style="color: var(--hg-text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>
              </svg>
            </div>
          </button>
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 3C: Treatment Plan Widget            -->
      <!-- ============================================ -->
      @if (!loading() && fm.isEnabled('treatment_plans')) {
        @if (treatmentPlan(); as tp) {
          <div>
            <div class="section-header mb-3">
              <h2 class="section-header-title">Active Treatment Plan</h2>
              <button (click)="navigateTo('/treatment')" class="section-header-action">View Full Plan →</button>
            </div>
            <button (click)="navigateTo('/treatment')" class="card-hover p-4 w-full text-left">
              <div class="flex items-start gap-3">
                <div class="w-10 h-10 bg-primary-50 rounded-lg flex items-center justify-center flex-shrink-0">
                  <span class="text-lg">🩺</span>
                </div>
                <div class="min-w-0 flex-1">
                  <!-- Health Score Projection -->
                  @if (tp.final_plan?.health_score_projection; as hsp) {
                    <div class="flex items-center gap-2 mb-2">
                      <span class="text-lg font-bold text-primary-600">{{ hsp.current }}</span>
                      <svg class="w-4 h-4" style="color: var(--hg-text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6"/>
                      </svg>
                      <span class="text-lg font-bold text-green-600">{{ hsp.projected_3_months }}</span>
                      <span class="text-[10px]" style="color: var(--hg-text-tertiary);">(3 months)</span>
                    </div>
                    <!-- Mini Progress Bar -->
                    <div class="h-1.5 bg-[var(--hg-bg-tertiary)] rounded-full overflow-hidden mb-2.5 max-w-xs">
                      <div class="h-full bg-gradient-to-r from-primary-400 to-green-500 rounded-full"
                        [style.width.%]="hsp.current"></div>
                    </div>
                  }

                  <!-- Stats Row -->
                  <div class="flex items-center gap-3 text-[10px] flex-wrap" style="color: var(--hg-text-secondary);">
                    <span>{{ getTreatmentFindingsCount() }} findings</span>
                    <span>·</span>
                    <span>{{ getTreatmentSupplementCount() }} supplements</span>
                    <span>·</span>
                    <span>{{ getTreatmentMedCount() }} meds</span>
                    @if (tp.final_plan?.total_monthly_supplement_cost; as cost) {
                      <span>·</span>
                      <span>Est. {{ cost }}/mo</span>
                    }
                  </div>

                  <!-- Next Retest -->
                  @if (nextRetest(); as nr) {
                    <div class="flex items-center gap-2 mt-2 text-[10px]">
                      <span class="text-primary-500">🧪</span>
                      <span class="font-medium" style="color: var(--hg-text-secondary);">Next retest: {{ nr.test }}</span>
                      <span style="color: var(--hg-text-tertiary);">({{ nr.date }})</span>
                      <span class="ml-auto text-primary-600 font-semibold bg-primary-50 px-1.5 py-0.5 rounded-full">📅 {{ nr.daysRemaining }}d</span>
                    </div>
                  }
                </div>
                <svg class="w-4 h-4 flex-shrink-0 mt-1" style="color: var(--hg-text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>
                </svg>
              </div>
            </button>
          </div>
        } @else {
          <!-- No treatment plan CTA -->
          @if (latestDiagnostic()) {
            <div>
              <div class="section-header mb-3">
                <h2 class="section-header-title">Treatment Plan</h2>
              </div>
              <div class="card card-p-md">
                <div class="flex items-start gap-3">
                  <div class="w-10 h-10 bg-[var(--hg-bg-tertiary)] rounded-lg flex items-center justify-center flex-shrink-0">
                    <span class="text-lg">🩺</span>
                  </div>
                  <div class="min-w-0 flex-1">
                    <p class="text-xs font-semibold" style="color: var(--hg-text-primary);">No active treatment plan yet</p>
                    <p class="text-[10px] mt-0.5 leading-relaxed" style="color: var(--hg-text-tertiary);">Complete a diagnosis and generate your personalized treatment plan.</p>
                    <button
                      (click)="navigateTo('/diagnosis')"
                      class="mt-2 text-[10px] font-semibold text-primary-600 hover:text-primary-700"
                    >Go to Diagnosis →</button>
                  </div>
                </div>
              </div>
            </div>
          }
        }
      }

      <!-- ============================================ -->
      <!-- SECTION 4 & 5: Events + Medications Row      -->
      <!-- ============================================ -->
      @if (!loading()) {
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">

          <!-- Active Health Events -->
          @if (data()?.activeEvents?.length) {
            <div>
              <div class="section-header mb-3">
                <h2 class="section-header-title">Active Health Events</h2>
                <button (click)="navigateTo('/timeline')" class="section-header-action">View Timeline →</button>
              </div>
              <div class="space-y-2">
                @for (event of data()!.activeEvents.slice(0, 4); track event.id) {
                  <button (click)="navigateTo('/timeline')" class="card-hover p-3.5 text-left w-full">
                    <div class="flex items-center gap-3">
                      <div class="w-8 h-8 rounded-lg flex items-center justify-center text-sm flex-shrink-0"
                        [class.bg-danger-50]="event.event_type === 'symptom' || event.event_type === 'concern'"
                        [class.bg-primary-50]="event.event_type === 'vital_sign'"
                        [class.bg-warning-50]="event.event_type === 'health_event' || event.event_type === 'lifestyle_change'"
                        [class.bg-gray-50]="event.event_type !== 'symptom' && event.event_type !== 'concern' && event.event_type !== 'vital_sign' && event.event_type !== 'health_event' && event.event_type !== 'lifestyle_change'"
                      >
                        {{ getEventIcon(event.event_type) }}
                      </div>
                      <div class="min-w-0 flex-1">
                        <h4 class="text-xs font-semibold truncate" style="color: var(--hg-text-primary);">{{ event.title }}</h4>
                        <p class="text-[11px] mt-0.5" style="color: var(--hg-text-tertiary);">
                          {{ event.category || event.event_type }}
                          @if (event.event_date) {
                            · {{ formatRelativeDate(event.event_date) }}
                          }
                        </p>
                      </div>
                      @if (!event.user_verified) {
                        <span class="text-[9px] text-warning-600 bg-warning-50 px-1.5 py-0.5 rounded-full font-medium flex-shrink-0">Unverified</span>
                      }
                    </div>
                  </button>
                }
              </div>
            </div>
          }

          <!-- Today's Medications -->
          @if (data()?.currentMedications?.length && fm.isEnabled('medications')) {
            <div>
              <div class="section-header mb-3">
                <h2 class="section-header-title">Today's Medications</h2>
                <button (click)="navigateTo('/medications')" class="section-header-action">View All →</button>
              </div>
              <div class="card card-p-md">
                <!-- Next Dose -->
                @if (nextDose(); as nd) {
                  <div class="flex items-center gap-3 mb-4 pb-3.5 border-b border-[var(--hg-border-subtle)]">
                    <div class="w-9 h-9 bg-primary-50 rounded-lg flex items-center justify-center">
                      <svg class="w-4.5 h-4.5 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
                      </svg>
                    </div>
                    <div>
                      <p class="text-xs font-semibold" style="color: var(--hg-text-primary);">Next: {{ nd.label }}</p>
                      <p class="text-[11px]" style="color: var(--hg-text-secondary);">{{ nd.count }} medication{{ nd.count > 1 ? 's' : '' }} · {{ nd.time }}</p>
                    </div>
                  </div>
                }

                <!-- Timeline Summary -->
                <div class="space-y-2">
                  @for (slot of timelineSlots(); track slot.key) {
                    @if (slot.meds.length > 0) {
                      <div class="flex items-center gap-3 py-1">
                        <span class="text-[11px] font-medium w-16 flex-shrink-0" style="color: var(--hg-text-tertiary);">{{ slot.label }}</span>
                        <div class="flex-1 flex items-center gap-1.5 flex-wrap">
                          @for (med of slot.meds; track med.id) {
                            <span class="inline-flex items-center gap-1 text-[10px] font-medium px-2 py-0.5 rounded-full border border-[var(--hg-border-subtle)]" style="color: var(--hg-text-secondary); background: var(--hg-bg-primary);" [title]="med.medication_name + (med.dosage ? ' ' + med.dosage : '')">
                              💊 {{ med.medication_name | slice:0:18 }}{{ (med.medication_name?.length || 0) > 18 ? '…' : '' }}
                            </span>
                          }
                        </div>
                      </div>
                    }
                  }
                </div>
              </div>
            </div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 5B: Wearable Health Snapshot          -->
      <!-- ============================================ -->
      @if (!loading() && dashboardPrefs()?.show_wearable !== false && fm.isEnabled('samsung_health')) {
        <div class="card card-p-lg">
          <div class="section-header mb-3">
            <h2 class="section-header-title flex items-center gap-2">
              <span class="text-base">⌚</span> Today's Health Snapshot
            </h2>
            <button (click)="navigateTo('/wearable-data')" class="section-header-action">View Details →</button>
          </div>
          @if (wearableToday(); as w) {
            <div class="flex flex-wrap gap-4">
              @if (w.sleep_duration_minutes) {
                <span class="text-xs" style="color: var(--hg-text-secondary);">😴 {{ formatWearableSleep(w.sleep_duration_minutes) }} sleep</span>
              }
              @if (w.resting_heart_rate) {
                <span class="text-xs" style="color: var(--hg-text-secondary);">❤️ {{ w.resting_heart_rate }} bpm</span>
              }
              @if (w.steps) {
                <span class="text-xs" style="color: var(--hg-text-secondary);">🏃 {{ w.steps.toLocaleString() }} steps</span>
              }
              @if (w.spo2_avg) {
                <span class="text-xs" style="color: var(--hg-text-secondary);">🫁 {{ w.spo2_avg }}% SpO2</span>
              }
              @if (w.stress_score != null) {
                <span class="text-xs" style="color: var(--hg-text-secondary);">🧠 {{ w.stress_score <= 30 ? 'Low' : w.stress_score <= 50 ? 'Moderate' : 'High' }} stress</span>
              }
              @if (w.water_intake_ml) {
                <span class="text-xs" style="color: var(--hg-text-secondary);">💧 {{ (w.water_intake_ml / 1000).toFixed(1) }}L water</span>
              }
              @if (w.energy_level) {
                <span class="text-xs" style="color: var(--hg-text-secondary);">⚡ {{ w.energy_level }}/10 energy</span>
              }
            </div>
          } @else {
            <div class="flex items-center justify-between">
              <p class="text-xs" style="color: var(--hg-text-tertiary);">No data for today</p>
              <button (click)="navigateTo('/wearable-data')" class="text-xs text-primary-600 hover:text-primary-700 font-medium px-3 py-1.5 bg-primary-50 rounded-lg">Quick Log →</button>
            </div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 5B2: Health Trends Widget            -->
      <!-- ============================================ -->
      @if (!loading() && dashboardPrefs()?.show_health_trends !== false) {
        <div class="card card-p-lg">
          <div class="section-header mb-3">
            <h2 class="section-header-title flex items-center gap-2">
              <span class="text-base">📈</span> Health Trends
            </h2>
            @if (longitudinalSummary() && longitudinalSummary()!.report_count >= 2) {
              <button (click)="navigateTo('/longitudinal')" class="section-header-action">View All Trends →</button>
            }
          </div>

          @if (longitudinalLoading()) {
            <div class="flex items-center justify-center py-4">
              <div class="w-5 h-5 border-2 border-primary-200 border-t-primary-600 rounded-full animate-spin"></div>
            </div>
          } @else if (!longitudinalSummary() || longitudinalSummary()!.report_count < 2) {
            <!-- Empty state -->
            <div class="flex items-center justify-between">
              <p class="text-xs" style="color: var(--hg-text-tertiary);">Upload 2+ blood reports to track how your biomarkers change over time.</p>
              <button (click)="navigateTo('/records')" class="text-xs text-primary-600 hover:text-primary-700 font-medium px-3 py-1.5 bg-primary-50 rounded-lg shrink-0 ml-3">Upload Report →</button>
            </div>
          } @else {
            <!-- Has data -->
            <div class="space-y-3">
              <!-- Stats row -->
              <div class="flex items-center gap-3 text-xs flex-wrap" style="color: var(--hg-text-secondary);">
                <span>{{ longitudinalSummary()!.report_count }} reports</span>
                @if (longitudinalSummary()!.date_range_start && longitudinalSummary()!.date_range_end) {
                  <span>·</span>
                  <span>{{ formatDateShortDash(longitudinalSummary()!.date_range_start!) }} — {{ formatDateShortDash(longitudinalSummary()!.date_range_end!) }}</span>
                }
                <!-- Overall trajectory badge -->
                @if (longitudinalTrajectory(); as traj) {
                  <span class="ml-auto text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    [class]="traj === 'improving' ? 'bg-green-50 text-green-700' : traj === 'declining' ? 'bg-red-50 text-red-700' : traj === 'mixed' ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700'">
                    {{ traj === 'improving' ? '📈 Improving' : traj === 'declining' ? '📉 Declining' : traj === 'mixed' ? '📊 Mixed' : '➡️ Stable' }}
                  </span>
                }
              </div>

              <!-- Improving / Worsening counts -->
              <div class="flex items-center gap-4 text-xs">
                <span class="text-green-600 font-medium">✅ {{ longitudinalSummary()!.improving_count }} improving</span>
                @if (longitudinalSummary()!.worsening_count > 0) {
                  <span class="text-red-600 font-medium">⚠️ {{ longitudinalSummary()!.worsening_count }} need attention</span>
                }
              </div>

              <!-- Top changes -->
              @if (topBiomarkerChanges().length > 0) {
                <div>
                  <p class="text-[10px] font-medium mb-1.5" style="color: var(--hg-text-tertiary);">Top changes:</p>
                  <div class="space-y-1">
                    @for (change of topBiomarkerChanges(); track change.name) {
                      <div class="flex items-center gap-2 text-xs">
                        <span [class]="change.trend === 'improving' ? 'text-green-600' : 'text-red-600'">
                          {{ change.arrow }}
                        </span>
                        <span class="font-medium" [class]="change.trend === 'improving' ? 'text-green-700' : change.trend === 'worsening' ? 'text-red-700' : 'text-[var(--hg-text-secondary)]'">
                          {{ change.name }}:
                        </span>
                        <span style="color: var(--hg-text-secondary);">{{ change.previous }}→{{ change.latest }}</span>
                        <span class="text-[10px]" [class]="change.trend === 'improving' ? 'text-green-500' : 'text-red-500'">({{ change.pctStr }})</span>
                        <span class="text-[10px]">{{ change.trend === 'improving' ? '✅' : '⚠️' }}</span>
                      </div>
                    }
                  </div>
                </div>
              }

              <!-- Targets -->
              @if (longitudinalSummary()!.targets.length > 0) {
                <div class="flex items-center gap-2 text-xs text-blue-600 font-medium">
                  <span>🎯 Targets: {{ longitudinalSummary()!.target_achieved_count }}/{{ longitudinalSummary()!.targets.length }} achieved</span>
                </div>
              }
            </div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 5B3: Quick Snap Camera Widget        -->
      <!-- ============================================ -->
      @if (!loading() && dashboardPrefs()?.show_quick_snap !== false) {
        <div class="card card-p-lg">
          <div class="section-header mb-3">
            <h2 class="section-header-title flex items-center gap-2">
              <span class="text-base">📸</span> Quick Health Snap
            </h2>
          </div>

          @if (showDashboardCamera()) {
            <app-health-camera
              [contextHint]="dashboardCameraHint()"
              mode="inline"
              (saved)="onDashboardCameraSaved($event)"
              (dismissed)="showDashboardCamera.set(false)"
            />
          } @else {
            <div class="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <button (click)="openDashboardCamera('wearable')" class="flex flex-col items-center gap-1.5 p-3 bg-[var(--hg-bg-primary)] hover:bg-primary-50 active:bg-primary-100 rounded-xl transition-colors border border-[var(--hg-border-subtle)] hover:border-primary-200">
                <span class="text-lg">⌚</span>
                <span class="text-[10px] font-medium" style="color: var(--hg-text-secondary);">Watch Screen</span>
              </button>
              <button (click)="openDashboardCamera('body_composition')" class="flex flex-col items-center gap-1.5 p-3 bg-[var(--hg-bg-primary)] hover:bg-primary-50 active:bg-primary-100 rounded-xl transition-colors border border-[var(--hg-border-subtle)] hover:border-primary-200">
                <span class="text-lg">⚖️</span>
                <span class="text-[10px] font-medium" style="color: var(--hg-text-secondary);">Scale Report</span>
              </button>
              <button (click)="openDashboardCamera('food')" class="flex flex-col items-center gap-1.5 p-3 bg-[var(--hg-bg-primary)] hover:bg-primary-50 active:bg-primary-100 rounded-xl transition-colors border border-[var(--hg-border-subtle)] hover:border-primary-200">
                <span class="text-lg">🍽️</span>
                <span class="text-[10px] font-medium" style="color: var(--hg-text-secondary);">Food Photo</span>
              </button>
              <button (click)="navigateToQuickWeight()" class="flex flex-col items-center gap-1.5 p-3 bg-green-50 hover:bg-green-100 active:bg-green-200 rounded-xl transition-colors border border-green-100 hover:border-green-200">
                <span class="text-lg">⚡</span>
                <span class="text-[10px] text-green-700 font-medium">Log Weight</span>
              </button>
            </div>
            <p class="text-[10px] text-center mt-2" style="color: var(--hg-text-tertiary);">Snap any health image — AI will classify and extract data automatically</p>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 5C: Today's Diary                    -->
      <!-- ============================================ -->
      @if (!loading() && dashboardPrefs()?.show_diary !== false && fm.isEnabled('lifestyle_diary')) {
        <div class="card card-p-lg">
          <div class="section-header mb-3">
            <h2 class="section-header-title flex items-center gap-2">
              <span class="text-base">📝</span> Today's Diary
            </h2>
            <button (click)="navigateTo('/diary')" class="section-header-action">View Full Diary →</button>
          </div>

          @if (diaryEntries().length > 0) {
            <div class="space-y-2">
              @for (entry of diaryEntries().slice(0, 3); track entry.id) {
                <div class="flex items-start gap-2 p-2 bg-[var(--hg-bg-primary)] rounded-lg">
                  <span class="text-[10px] shrink-0 mt-0.5" style="color: var(--hg-text-tertiary);">{{ formatDiaryTime(entry.entry_time) }}</span>
                  <p class="text-xs flex-1 line-clamp-2" style="color: var(--hg-text-primary);">{{ entry.raw_text }}</p>
                  <span class="text-[10px] shrink-0">
                    {{ entry.extraction_status === 'completed' ? '✅' : entry.extraction_status === 'failed' ? '❌' : '⏳' }}
                  </span>
                </div>
              }
              @if (diaryEntries().length > 3) {
                <p class="text-[10px] text-center" style="color: var(--hg-text-tertiary);">+{{ diaryEntries().length - 3 }} more entries</p>
              }
            </div>
            @if (diarySummary()) {
              <div class="mt-2 p-2 bg-blue-50 rounded-lg">
                <p class="text-[10px] text-blue-700">📊 {{ diarySummary() }}</p>
              </div>
            }
          } @else {
            <div class="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
              <p class="text-xs" style="color: var(--hg-text-tertiary);">How's your day going?</p>
              <div class="flex gap-1.5 shrink-0">
                <button (click)="showDiaryCamera.set(true)" class="text-xs text-primary-600 hover:text-primary-700 font-medium px-3 py-1.5 bg-primary-50 rounded-lg">📸 Food Photo</button>
                <button (click)="openDiaryFab()" class="text-xs text-primary-600 hover:text-primary-700 font-medium px-3 py-1.5 bg-primary-50 rounded-lg">📝 Add a note</button>
              </div>
            </div>
          }
          @if (showDiaryCamera()) {
            <div class="mt-3 p-3 bg-[var(--hg-bg-primary)] rounded-xl border border-[var(--hg-border-light)]">
              <app-health-camera
                contextHint="diary"
                mode="inline"
                (saved)="onDiaryCameraSaved($event)"
                (dismissed)="showDiaryCamera.set(false)"
              />
            </div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 5C2: Quick-Log Buttons               -->
      <!-- ============================================ -->
      @if (!loading() && quickTapService.currentTimePatterns().length > 0) {
        <div class="card card-p-md">
          <div class="section-header mb-2.5">
            <h2 class="section-header-title flex items-center gap-1.5">
              <span class="text-base">\u{26A1}</span> Quick Log
            </h2>
            <div class="flex items-center gap-2">
              <button (click)="dashboardSameAsYesterday()" [disabled]="quickTapping()"
                class="text-[10px] hover:text-primary-600 font-medium px-2 py-1 rounded-lg hover:bg-primary-50 transition-colors disabled:opacity-40" style="color: var(--hg-text-secondary);">
                \u{1F504} Yesterday
              </button>
              <button (click)="navigateTo('/diary')" class="text-[11px] text-primary-600 hover:text-primary-700 font-medium">All \u{2192}</button>
            </div>
          </div>
          <div class="flex flex-wrap gap-1.5">
            @for (pattern of quickTapService.currentTimePatterns(); track pattern.id) {
              <button (click)="dashboardTapPattern(pattern)" [disabled]="quickTapping()"
                class="inline-flex items-center gap-1 px-3 py-1.5 bg-[var(--hg-bg-secondary)] border border-[var(--hg-border-light)] rounded-full text-xs font-medium text-[var(--hg-text-primary)] hover:bg-primary-50 hover:border-primary-300 hover:text-primary-700 transition-all disabled:opacity-40 active:scale-95">
                <span>{{ pattern.emoji }}</span>
                <span>{{ pattern.label }}</span>
              </button>
            }
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 5D: Today's Checklist Widget         -->
      <!-- ============================================ -->
      @if (!loading() && dashboardPrefs()?.show_checklist !== false && fm.isEnabled('daily_checklist')) {
        <div class="card card-p-lg">
          <div class="section-header mb-3">
            <h2 class="section-header-title flex items-center gap-2">
              <span class="text-base">&#x2705;</span> Today's Checklist
            </h2>
            @if (checklistTotal() > 0) {
              <button (click)="navigateTo('/checklist')" class="section-header-action">View Full Checklist &#x2192;</button>
            }
          </div>

          @if (checklistLoading()) {
            <div class="flex items-center justify-center py-4">
              <div class="w-5 h-5 border-2 border-primary-200 border-t-primary-600 rounded-full animate-spin"></div>
            </div>
          } @else if (checklistTotal() > 0) {
            <div class="flex flex-col sm:flex-row items-center gap-5">
              <!-- Progress Ring -->
              <div class="relative w-20 h-20 shrink-0">
                <svg class="w-20 h-20 -rotate-90" viewBox="0 0 80 80">
                  <circle cx="40" cy="40" r="34" fill="none" stroke="#e5e7eb" stroke-width="5"/>
                  <circle cx="40" cy="40" r="34" fill="none"
                    [attr.stroke]="checklistPct() >= 80 ? '#22c55e' : checklistPct() >= 50 ? '#eab308' : '#ef4444'"
                    stroke-width="5" stroke-linecap="round"
                    [attr.stroke-dasharray]="checklistRingDash()"
                    stroke-dashoffset="0"
                    class="transition-all duration-500"
                  />
                </svg>
                <div class="absolute inset-0 flex flex-col items-center justify-center">
                  <span class="text-lg font-bold" style="color: var(--hg-text-primary);">{{ checklistPct() }}%</span>
                </div>
              </div>

              <!-- Slot rows + next up -->
              <div class="flex-1 min-w-0 w-full">
                <!-- Time slot rows -->
                <div class="space-y-1.5">
                  @for (slot of checklistSlotSummary(); track slot.key) {
                    @if (slot.total > 0) {
                      <div class="flex items-center gap-2">
                        <span class="text-xs w-16 shrink-0">{{ slot.icon }} {{ slot.label }}</span>
                        <div class="flex items-center gap-1 flex-1">
                          @for (dot of slot.dots; track $index) {
                            <span class="w-2.5 h-2.5 rounded-full transition-colors" [title]="dot.title"
                              [class]="dot.done ? 'bg-green-500' : 'bg-[var(--hg-border-light)]'"></span>
                          }
                        </div>
                        <span class="text-[10px] shrink-0 w-8 text-right" style="color: var(--hg-text-tertiary);">{{ slot.completed }}/{{ slot.total }}</span>
                      </div>
                    }
                  }
                </div>

                <!-- Next up -->
                <div class="mt-3 pt-2.5 border-t border-[var(--hg-border-subtle)]">
                  @if (checklistNextItem(); as next) {
                    <p class="text-xs" style="color: var(--hg-text-secondary);">
                      <span class="font-medium" style="color: var(--hg-text-primary);">Next:</span>
                      {{ next.icon }} {{ next.title }}
                    </p>
                  } @else {
                    <p class="text-xs text-green-600 font-medium">&#x1F389; All done for today!</p>
                  }
                </div>

                <!-- Streak -->
                @if (checklistStreak() > 0) {
                  <div class="mt-1.5">
                    <span class="text-[10px] text-amber-600 font-medium">&#x1F525; {{ checklistStreak() }} day streak</span>
                  </div>
                }
              </div>
            </div>
          } @else {
            <!-- Empty state -->
            @if (treatmentPlan()) {
              <div class="flex items-center justify-between">
                <p class="text-xs" style="color: var(--hg-text-tertiary);">Generate your daily checklist from your treatment plan</p>
                <button
                  (click)="generateChecklistFromDashboard()"
                  [disabled]="checklistGenerating()"
                  class="text-xs text-primary-600 hover:text-primary-700 font-medium px-3 py-1.5 bg-primary-50 rounded-lg flex items-center gap-1.5"
                >
                  @if (checklistGenerating()) {
                    <div class="w-3 h-3 border-2 border-primary-200 border-t-primary-600 rounded-full animate-spin"></div>
                    Generating...
                  } @else {
                    &#x26A1; Generate Now
                  }
                </button>
              </div>
            } @else {
              <div class="flex items-center justify-between">
                <p class="text-xs" style="color: var(--hg-text-tertiary);">Complete your treatment plan to get a daily checklist</p>
                <button (click)="navigateTo('/treatment')" class="text-xs text-primary-600 hover:text-primary-700 font-medium px-3 py-1.5 bg-primary-50 rounded-lg">Go to Treatment &#x2192;</button>
              </div>
            }
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 5D2: Routine Adherence Widget         -->
      <!-- ============================================ -->
      @if (!loading() && routineBlueprint() && fm.isEnabled('my_routine')) {
        <div class="card card-p-lg">
          <div class="section-header mb-3">
            <h2 class="section-header-title flex items-center gap-2">
              <span class="text-base">🔄</span> Today's Routine
            </h2>
            <button (click)="navigateTo('/my-routine')" class="section-header-action">Open Check-in &#x2192;</button>
          </div>

          @if (routineLoading()) {
            <div class="flex items-center justify-center py-4">
              <div class="w-5 h-5 border-2 border-primary-200 border-t-primary-600 rounded-full animate-spin"></div>
            </div>
          } @else if (routineCheckin()) {
            <div class="flex items-center gap-5">
              <!-- Progress Ring -->
              <div class="relative w-16 h-16 shrink-0">
                <svg class="w-16 h-16 -rotate-90" viewBox="0 0 80 80">
                  <circle cx="40" cy="40" r="34" fill="none" stroke="#e5e7eb" stroke-width="5"/>
                  <circle cx="40" cy="40" r="34" fill="none"
                    [attr.stroke]="routineAdherence() >= 80 ? '#22c55e' : routineAdherence() >= 50 ? '#eab308' : '#ef4444'"
                    stroke-width="5" stroke-linecap="round"
                    [attr.stroke-dasharray]="routineRingDash()"
                    stroke-dashoffset="0"
                    class="transition-all duration-500"
                  />
                </svg>
                <div class="absolute inset-0 flex flex-col items-center justify-center">
                  <span class="text-lg font-bold" style="color: var(--hg-text-primary);">{{ routineAdherence() }}%</span>
                </div>
              </div>

              <!-- Details -->
              <div class="flex-1">
                <div class="text-xs font-medium" style="color: var(--hg-text-secondary);">{{ routineCompleted() }}/{{ routineTotal() }} completed</div>
                @if (routineNextSlot(); as next) {
                  <div class="mt-1.5 text-xs" style="color: var(--hg-text-secondary);">
                    <span class="font-medium">Next:</span> {{ getRoutineSlotEmoji(next.category) }} {{ next.label }} at {{ next.time }}
                  </div>
                } @else {
                  <div class="mt-1.5 text-xs text-green-600 font-medium">&#x1F389; All done for today!</div>
                }
              </div>
            </div>
          } @else {
            <!-- No check-in yet today -->
            <div class="flex items-center gap-4">
              <div class="relative w-16 h-16 shrink-0">
                <svg class="w-16 h-16 -rotate-90" viewBox="0 0 80 80">
                  <circle cx="40" cy="40" r="34" fill="none" stroke="#e5e7eb" stroke-width="5"/>
                </svg>
                <div class="absolute inset-0 flex flex-col items-center justify-center">
                  <span class="text-sm font-bold" style="color: var(--hg-text-tertiary);">—</span>
                </div>
              </div>
              <div class="flex-1">
                <div class="text-xs mb-1.5" style="color: var(--hg-text-secondary);">No check-in yet today</div>
                @if (routineNextSlot(); as next) {
                  <div class="text-xs" style="color: var(--hg-text-secondary);">
                    <span class="font-medium">Next:</span> {{ getRoutineSlotEmoji(next.category) }} {{ next.label }} at {{ next.time }}
                  </div>
                }
                <button (click)="navigateTo('/my-routine')"
                  class="mt-2 text-xs font-medium px-3 py-1.5 rounded-lg"
                  style="background: var(--hg-brand-bg); color: var(--hg-brand);">
                  Start Check-in
                </button>
              </div>
            </div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 5D3: Glucose / CGM Snapshot Widget    -->
      <!-- ============================================ -->
      @if (!loading() && glucoseTodaySummary() && fm.isEnabled('cgm_glucose')) {
        <div class="card card-p-lg" style="border-left: 3px solid #e11d48;">
          <div class="section-header mb-3">
            <h2 class="section-header-title flex items-center gap-2">
              <span class="text-base">🩸</span> Glucose Today
            </h2>
            <button (click)="navigateTo('/glucose')" class="section-header-action">Full Dashboard &#x2192;</button>
          </div>

          <div class="grid grid-cols-4 gap-3">
            <!-- Latest -->
            <div class="text-center">
              @if (glucoseLatestReading()) {
                <div class="text-lg font-bold" [style.color]="getGlucoseDashColor(glucoseLatestReading()!.glucose_mg_dl)">
                  {{ glucoseLatestReading()!.glucose_mg_dl }}
                </div>
              } @else {
                <div class="text-lg font-bold" style="color: var(--hg-text-muted);">—</div>
              }
              <div class="text-[9px] mt-0.5" style="color: var(--hg-text-tertiary);">Latest mg/dL</div>
            </div>

            <!-- Avg -->
            <div class="text-center">
              <div class="text-lg font-bold" style="color: var(--hg-text-primary);">{{ glucoseTodaySummary()!.avg_glucose | number:'1.0-0' }}</div>
              <div class="text-[9px] mt-0.5" style="color: var(--hg-text-tertiary);">Average</div>
            </div>

            <!-- TIR -->
            <div class="text-center">
              <div class="text-lg font-bold" [style.color]="glucoseTodaySummary()!.time_in_range >= 70 ? '#16a34a' : glucoseTodaySummary()!.time_in_range >= 50 ? '#eab308' : '#ef4444'">
                {{ glucoseTodaySummary()!.time_in_range | number:'1.0-0' }}%
              </div>
              <div class="text-[9px] mt-0.5" style="color: var(--hg-text-tertiary);">In Range</div>
            </div>

            <!-- CV -->
            <div class="text-center">
              @if (glucoseTodaySummary()!.cv) {
                <div class="text-lg font-bold" [style.color]="glucoseTodaySummary()!.cv! <= 33 ? '#16a34a' : '#ef4444'">
                  {{ glucoseTodaySummary()!.cv | number:'1.0-0' }}%
                </div>
              } @else {
                <div class="text-lg font-bold" style="color: var(--hg-text-muted);">—</div>
              }
              <div class="text-[9px] mt-0.5" style="color: var(--hg-text-tertiary);">CV</div>
            </div>
          </div>

          <!-- Mini TIR bar -->
          <div class="mt-3 h-2.5 bg-[var(--hg-bg-tertiary)] rounded-full overflow-hidden flex">
            <div class="h-full" style="background: #b91c1c;" [style.width.%]="glucoseTodaySummary()!.time_very_low"></div>
            <div class="h-full" style="background: #ef4444;" [style.width.%]="glucoseTodaySummary()!.time_low"></div>
            <div class="h-full" style="background: #22c55e;" [style.width.%]="glucoseTodaySummary()!.time_in_range"></div>
            <div class="h-full" style="background: #eab308;" [style.width.%]="glucoseTodaySummary()!.time_high"></div>
            <div class="h-full" style="background: #dc2626;" [style.width.%]="glucoseTodaySummary()!.time_very_high"></div>
          </div>
          <div class="flex justify-between mt-1 text-[8px]" style="color: var(--hg-text-tertiary);">
            <span>Very Low</span><span>Low</span><span class="text-green-600 font-medium">In Range</span><span>High</span><span>Very High</span>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 5E: Cycle Tracking Status Card        -->
      <!-- ============================================ -->
      @if (!loading() && cycleTrackingEnabled() && fm.isEnabled('womens_health') && cyclePhaseInfo(); as phase) {
        <div class="card card-p-lg" style="border-left: 3px solid #e11d48;">
          <div class="section-header mb-3">
            <h2 class="section-header-title flex items-center gap-2">
              <span class="text-base">🌸</span> Cycle Status
            </h2>
            <button (click)="navigateTo('/womens-health')" class="text-[11px] font-medium hover:opacity-80" style="color: #e11d48;">Open Tracker &#x2192;</button>
          </div>

          <div class="flex items-center gap-4">
            <!-- Cycle progress ring -->
            <div class="relative w-16 h-16 shrink-0">
              <svg class="w-16 h-16 -rotate-90" viewBox="0 0 80 80">
                <circle cx="40" cy="40" r="34" fill="none" stroke="#fecdd3" stroke-width="5"/>
                <circle cx="40" cy="40" r="34" fill="none"
                  [attr.stroke]="getCyclePhaseColor(phase.phase).dot"
                  stroke-width="5" stroke-linecap="round"
                  [attr.stroke-dasharray]="getCycleProgressDash()"
                  stroke-dashoffset="0"
                  class="transition-all duration-500"
                />
              </svg>
              <div class="absolute inset-0 flex flex-col items-center justify-center">
                <span class="text-sm font-bold" style="color: var(--hg-text-primary);">{{ phase.cycleDay }}</span>
                <span class="text-[9px]" style="color: var(--hg-text-tertiary);">day</span>
              </div>
            </div>

            <!-- Phase info -->
            <div class="flex-1 min-w-0">
              <div class="flex items-center gap-1.5 mb-1">
                <span class="text-sm">{{ getCyclePhaseEmoji(phase.phase) }}</span>
                <span class="text-sm font-semibold" [style.color]="getCyclePhaseColor(phase.phase).dot">
                  {{ getCyclePhaseLabel(phase.phase) }} Phase
                </span>
              </div>
              <p class="text-xs" style="color: var(--hg-text-secondary);">
                Day {{ phase.dayInPhase }} of {{ phase.totalPhaseDays }} in this phase
              </p>
              @if (phase.daysUntilNextPeriod > 0) {
                <p class="text-[11px] mt-1" style="color: var(--hg-text-tertiary);">
                  ~{{ phase.daysUntilNextPeriod }} days until next period
                </p>
              } @else {
                <p class="text-[11px] font-medium mt-1" style="color: #e11d48;">
                  Period expected soon
                </p>
              }
            </div>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 6: Recent Activity                   -->
      <!-- ============================================ -->
      @if (loading() && dashboardPrefs()?.show_recent_activity !== false) {
        <div class="space-y-3">
          <div class="h-5 w-32 bg-[var(--hg-border-light)] rounded animate-pulse"></div>
          <div class="card divide-y divide-[var(--hg-border-subtle)]">
            @for (i of [1,2,3]; track i) {
              <div class="p-4 flex items-center gap-3">
                <div class="w-8 h-8 bg-[var(--hg-bg-tertiary)] rounded-lg animate-pulse"></div>
                <div class="flex-1 space-y-1.5">
                  <div class="h-3.5 w-40 bg-[var(--hg-bg-tertiary)] rounded animate-pulse"></div>
                  <div class="h-2.5 w-24 bg-[var(--hg-bg-primary)] rounded animate-pulse"></div>
                </div>
              </div>
            }
          </div>
        </div>
      } @else if (data()?.recentActivity?.length && dashboardPrefs()?.show_recent_activity !== false) {
        <div>
          <h2 class="section-header-title mb-3">Recent Activity</h2>
          <div class="card divide-y divide-[var(--hg-border-subtle)]">
            @for (item of data()!.recentActivity; track item.id) {
              <button (click)="navigateTo(item.route)" class="w-full p-3.5 flex items-center gap-3 text-left hover:bg-[var(--hg-bg-primary)]/50 transition-colors first:rounded-t-xl last:rounded-b-xl group">
                <div class="w-8 h-8 rounded-lg flex items-center justify-center text-sm flex-shrink-0"
                  [class.bg-primary-50]="item.type === 'chat'"
                  [class.bg-purple-50]="item.type === 'report'"
                  [class.bg-warning-50]="item.type === 'event'"
                  [class.bg-cyan-50]="item.type === 'medication'"
                  [class.bg-accent-50]="item.type === 'profile'"
                >
                  {{ item.icon }}
                </div>
                <div class="min-w-0 flex-1">
                  <p class="text-xs font-medium group-hover:text-primary-700 transition-colors truncate" style="color: var(--hg-text-primary);">{{ item.title }}</p>
                  <p class="text-[10px] mt-0.5" style="color: var(--hg-text-tertiary);">{{ formatRelativeDate(item.timestamp) }}</p>
                </div>
                <svg class="w-3.5 h-3.5 group-hover:text-primary-400 transition-colors flex-shrink-0" style="color: var(--hg-text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>
                </svg>
              </button>
            }
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 7: Quick Access Grid                 -->
      <!-- ============================================ -->
      @if (!loading()) {
        <div>
          <h2 class="section-header-title mb-3">Quick Access</h2>
          <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            @for (mod of modules; track mod.name) {
              <button
                (click)="navigateTo(mod.route)"
                class="card-hover p-4 text-left group"
              >
                <div class="flex items-start justify-between mb-2.5">
                  <div
                    class="w-9 h-9 rounded-lg flex items-center justify-center text-white shadow-sm"
                    [style.background-color]="mod.color"
                  >
                    <span class="text-base" [innerHTML]="mod.icon"></span>
                  </div>
                  <span [class]="'text-[10px] font-medium px-2 py-0.5 rounded-full ' + (mod.status === 'active' ? 'bg-accent-50 text-accent-700' : 'bg-[var(--hg-bg-tertiary)] text-[var(--hg-text-secondary)]')">
                    {{ mod.status === 'active' ? 'Active' : 'Soon' }}
                  </span>
                </div>
                <h3 class="text-xs font-semibold group-hover:text-primary-700 transition-colors" style="color: var(--hg-text-primary);">{{ mod.name }}</h3>
                <p class="text-[10px] mt-0.5 leading-relaxed line-clamp-2" style="color: var(--hg-text-tertiary);">{{ mod.description }}</p>
              </button>
            }
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- Export Report Link                            -->
      <!-- ============================================ -->
      @if (!loading()) {
        <div class="flex items-center justify-center py-3">
          <a
            routerLink="/export"
            class="inline-flex items-center gap-2 px-4 py-2 text-xs hover:text-primary-600 hover:bg-primary-50 rounded-lg font-medium transition-all" style="color: var(--hg-text-tertiary);"
          >
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
            </svg>
            Export Full Health Report as PDF
          </a>
        </div>
      }

      <!-- ============================================ -->
      <!-- Footer Disclaimer                            -->
      <!-- ============================================ -->
      @if (!loading()) {
        <div class="flex items-center justify-center gap-2 py-2 text-[10px]" style="color: var(--hg-text-muted);">
          <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
          </svg>
          Health scores are for wellness tracking only — not a medical diagnosis.
        </div>
      }

    </div>
  `,
})
export class DashboardComponent implements OnInit {
  loading = signal(true);
  data = signal<DashboardData | null>(null);
  latestDiagnostic = signal<DiagnosticReport | null>(null);
  treatmentPlan = signal<TreatmentPlan | null>(null);
  wearableToday = signal<WearableData | null>(null);
  diaryEntries = signal<DiaryEntry[]>([]);
  diarySummary = signal<string | null>(null);

  // Onboarding incomplete card
  showOnboardingCard = signal(false);
  onboardingStep = signal(0);

  // Longitudinal widget signals
  longitudinalSummary = signal<LongitudinalSummary | null>(null);
  longitudinalLoading = signal(false);

  // Dashboard widget visibility from settings
  dashboardPrefs = signal<DashboardWidgetPrefs | null>(null);

  // Quick-tap widget
  quickTapping = signal(false);

  // Health Camera widget
  showDashboardCamera = signal(false);
  dashboardCameraHint = signal<string>('');
  showDiaryCamera = signal(false);

  // Checklist widget signals
  checklistItems = signal<ChecklistItem[]>([]);
  checklistStatus = signal<Map<string, boolean>>(new Map());
  checklistStreak = signal(0);
  checklistLoading = signal(false);
  checklistGenerating = signal(false);

  // Cycle tracking widget signals
  cyclePhaseInfo = signal<CyclePhaseInfo | null>(null);
  cycleTrackingEnabled = signal(false);

  // Glucose / CGM widget signals
  glucoseTodaySummary = signal<CgmDailySummary | null>(null);
  glucoseLatestReading = signal<CGMReading | null>(null);

  // Routine widget signals
  routineBlueprint = signal<Blueprint | null>(null);
  routineCheckin = signal<Checkin | null>(null);
  routineLoading = signal(false);

  routineAdherence = computed(() => this.routineCheckin()?.overall_adherence ?? 0);
  routineCompleted = computed(() => this.routineCheckin()?.slots_completed ?? 0);
  routineTotal = computed(() => this.routineCheckin()?.slots_total ?? 0);
  routineRingDash = computed(() => {
    const pct = this.routineAdherence();
    const circumference = 2 * Math.PI * 34;
    const filled = (pct / 100) * circumference;
    return `${filled.toFixed(1)} ${circumference.toFixed(1)}`;
  });
  routineNextSlot = computed(() => {
    const bp = this.routineBlueprint();
    if (!bp) return null;
    const now = new Date();
    const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
    const next = bp.time_slots.find(s => s.time > currentTime);
    return next || null;
  });

  checklistTotal = computed(() => this.checklistItems().length);
  checklistCompleted = computed(() => {
    const map = this.checklistStatus();
    return this.checklistItems().filter(i => map.get(i.id)).length;
  });
  checklistPct = computed(() => {
    const total = this.checklistTotal();
    return total > 0 ? Math.round((this.checklistCompleted() / total) * 100) : 0;
  });
  checklistRingDash = computed(() => {
    const pct = this.checklistPct();
    const circumference = 2 * Math.PI * 34; // r=34
    const filled = (pct / 100) * circumference;
    return `${filled.toFixed(1)} ${circumference.toFixed(1)}`;
  });
  checklistSlotSummary = computed(() => {
    const items = this.checklistItems();
    const status = this.checklistStatus();
    const slots = [
      { key: 'morning', label: 'Morning', icon: '\u2600\uFE0F' },
      { key: 'midday', label: 'Midday', icon: '\uD83C\uDF24\uFE0F' },
      { key: 'evening', label: 'Evening', icon: '\uD83C\uDF05' },
      { key: 'night', label: 'Night', icon: '\uD83C\uDF19' },
      { key: 'anytime', label: 'Anytime', icon: '\uD83D\uDD04' },
    ];
    return slots.map(s => {
      const slotItems = items.filter(i => i.time_slot === s.key);
      const completed = slotItems.filter(i => status.get(i.id)).length;
      const dots = slotItems.map(i => ({
        done: status.get(i.id) === true,
        title: i.title,
      }));
      return { ...s, total: slotItems.length, completed, dots };
    });
  });
  checklistNextItem = computed(() => {
    const items = this.checklistItems();
    const status = this.checklistStatus();
    const hour = new Date().getHours();
    let currentSlot: string;
    if (hour >= 6 && hour < 10) currentSlot = 'morning';
    else if (hour >= 10 && hour < 15) currentSlot = 'midday';
    else if (hour >= 15 && hour < 20) currentSlot = 'evening';
    else currentSlot = 'night';

    const slotOrder = ['morning', 'midday', 'evening', 'night', 'anytime'];
    const startIdx = slotOrder.indexOf(currentSlot);

    for (let i = startIdx; i < slotOrder.length; i++) {
      const slot = slotOrder[i];
      const pending = items.find(item => item.time_slot === slot && !status.get(item.id));
      if (pending) {
        return {
          icon: pending.icon || (CATEGORY_ICONS[pending.category as ChecklistCategory] ?? '\u2705'),
          title: pending.title,
        };
      }
    }
    // Check earlier slots too (missed items)
    for (let i = 0; i < startIdx; i++) {
      const slot = slotOrder[i];
      const pending = items.find(item => item.time_slot === slot && !status.get(item.id));
      if (pending) {
        return {
          icon: pending.icon || (CATEGORY_ICONS[pending.category as ChecklistCategory] ?? '\u2705'),
          title: pending.title,
        };
      }
    }
    return null;
  });

  // Longitudinal computed values
  longitudinalTrajectory = computed(() => {
    const s = this.longitudinalSummary();
    if (!s || s.timelines.length === 0) return null;
    const imp = s.improving_count;
    const wor = s.worsening_count;
    const total = s.timelines.length;
    if (imp > wor * 2 && imp > total * 0.4) return 'improving';
    if (wor > imp * 2 && wor > total * 0.3) return 'declining';
    if (imp === 0 && wor === 0) return 'stable';
    return 'mixed';
  });

  topBiomarkerChanges = computed(() => {
    const s = this.longitudinalSummary();
    if (!s) return [];
    const significant = s.timelines
      .filter(tl => (tl.trend === 'improving' || tl.trend === 'worsening') && tl.change_percent != null && tl.previous_value != null)
      .sort((a, b) => Math.abs(b.change_percent!) - Math.abs(a.change_percent!))
      .slice(0, 3);

    return significant.map(tl => {
      const isHigherBetter = ['HDL Cholesterol', 'eGFR', 'Vitamin D', 'Vitamin B12', 'Hemoglobin', 'Ferritin', 'Iron'].includes(tl.biomarker_name);
      const arrow = tl.change_percent! > 0
        ? (isHigherBetter ? '↑' : '↑')
        : (isHigherBetter ? '↓' : '↓');
      const pctStr = (tl.change_percent! >= 0 ? '+' : '') + tl.change_percent!.toFixed(1) + '%';
      return {
        name: tl.biomarker_name,
        previous: tl.previous_value!,
        latest: tl.latest_value,
        pctStr,
        trend: tl.trend,
        arrow,
      };
    });
  });

  // Score ring computed values
  scoreRingDasharray = computed(() => {
    const score = this.data()?.healthScore?.score ?? 0;
    if (score <= 0) return '0 264';
    const circumference = 2 * Math.PI * 42; // ~263.89
    const filled = (score / 100) * circumference;
    return `${filled.toFixed(1)} ${circumference.toFixed(1)}`;
  });

  scoreRingColor = computed(() => {
    const score = this.data()?.healthScore?.score ?? 0;
    if (score >= 80) return '#22c55e'; // green
    if (score >= 60) return '#eab308'; // yellow
    if (score >= 40) return '#f97316'; // orange
    return '#ef4444'; // red
  });

  // Time-aware greeting
  greeting = computed(() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 17) return 'Good afternoon';
    return 'Good evening';
  });

  todayDate = computed(() => {
    return new Date().toLocaleDateString('en-IN', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
  });

  // Next dose computation
  nextDose = computed(() => {
    const timeline = this.data()?.dailyTimeline;
    if (!timeline) return null;

    const hour = new Date().getHours();
    const slotOrder: { key: string; label: string; hour: number }[] = [
      { key: 'wake_up', label: 'Wake Up', hour: 6 },
      { key: 'breakfast', label: 'Breakfast', hour: 8 },
      { key: 'mid_morning', label: 'Mid Morning', hour: 10 },
      { key: 'lunch', label: 'Lunch', hour: 13 },
      { key: 'afternoon', label: 'Afternoon', hour: 15 },
      { key: 'dinner', label: 'Dinner', hour: 19 },
      { key: 'bedtime', label: 'Bedtime', hour: 22 },
    ];

    for (const slot of slotOrder) {
      if (slot.hour >= hour && timeline[slot.key]?.length > 0) {
        const h = slot.hour > 12 ? slot.hour - 12 : slot.hour;
        const ampm = slot.hour >= 12 ? 'PM' : 'AM';
        return {
          label: slot.label,
          count: timeline[slot.key].length,
          time: `~${h}:00 ${ampm}`,
        };
      }
    }
    return null;
  });

  // Timeline slots for medications
  timelineSlots = computed(() => {
    const timeline = this.data()?.dailyTimeline;
    if (!timeline) return [];

    return [
      { key: 'wake_up', label: 'Wake Up', meds: timeline['wake_up'] || [] },
      { key: 'breakfast', label: 'Morning', meds: timeline['breakfast'] || [] },
      { key: 'mid_morning', label: 'Mid AM', meds: timeline['mid_morning'] || [] },
      { key: 'lunch', label: 'Lunch', meds: timeline['lunch'] || [] },
      { key: 'afternoon', label: 'Afternoon', meds: timeline['afternoon'] || [] },
      { key: 'dinner', label: 'Dinner', meds: timeline['dinner'] || [] },
      { key: 'bedtime', label: 'Bedtime', meds: timeline['bedtime'] || [] },
    ];
  });

  // Next retest countdown
  nextRetest = computed(() => {
    const plan = this.treatmentPlan();
    if (!plan?.final_plan?.retest_schedule?.length) return null;

    const retests = plan.final_plan.retest_schedule;
    const now = new Date();

    const upcoming = retests
      .map(r => {
        // Parse dates like "May 2026", "3 months", "After 3 months", etc.
        let parsedDate: Date;
        const monthMatch = r.when.match(/(\w+)\s+(\d{4})/);
        if (monthMatch) {
          parsedDate = new Date(`${monthMatch[1]} 01, ${monthMatch[2]}`);
        } else {
          const numMatch = r.when.match(/(\d+)\s*month/i);
          const months = numMatch ? parseInt(numMatch[1], 10) : 3;
          parsedDate = new Date(plan.created_at);
          parsedDate.setMonth(parsedDate.getMonth() + months);
        }
        return { test: r.test, date: r.when, parsedDate };
      })
      .filter(r => r.parsedDate > now)
      .sort((a, b) => a.parsedDate.getTime() - b.parsedDate.getTime());

    if (!upcoming.length) return null;

    const next = upcoming[0];
    const daysRemaining = Math.ceil((next.parsedDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));

    return { test: next.test, date: next.date, daysRemaining };
  });

  // Quick access modules
  modules = [
    {
      name: 'Chat with Doctor',
      description: 'Talk to your AI health assistant about symptoms and reports.',
      status: 'active' as const,
      icon: '&#128172;',
      route: '/chat',
      color: '#0d9488',
    },
    {
      name: 'Health Profile',
      description: 'Personal health info, family history, and lifestyle.',
      status: 'active' as const,
      icon: '&#128100;',
      route: '/profile',
      color: '#2563eb',
    },
    {
      name: 'Medical Records',
      description: 'Upload reports, track lab results, and view trends.',
      status: 'active' as const,
      icon: '&#128196;',
      route: '/records',
      color: '#6366f1',
    },
    {
      name: 'Medications',
      description: 'Track medications, check interactions, daily schedule.',
      status: 'active' as const,
      icon: '&#128138;',
      route: '/medications',
      color: '#0891b2',
    },
    {
      name: 'Screening Tests',
      description: 'Personalized preventive screening recommendations.',
      status: 'active' as const,
      icon: '&#128269;',
      route: '/screening',
      color: '#7c3aed',
    },
    {
      name: 'Health Timeline',
      description: 'Events and symptoms from your conversations.',
      status: 'active' as const,
      icon: '&#128197;',
      route: '/timeline',
      color: '#0ea5e9',
    },
    {
      name: 'Diagnosis',
      description: 'AI-powered diagnostic analysis of your lab reports.',
      status: 'active' as const,
      icon: '&#129658;',
      route: '/diagnosis',
      color: '#d97706',
    },
    {
      name: 'Treatment Plans',
      description: 'AI-powered treatment plans with safety reviews.',
      status: 'active' as const,
      icon: '&#128137;',
      route: '/treatment',
      color: '#dc2626',
    },
  ];

  // ── Health Pillar Score signals ──
  pillarScore = signal<HealthScore | null>(null);
  computingPillarScore = signal(false);
  expandedPillar = signal<string | null>(null);

  pillarRingColor = computed(() => {
    const ps = this.pillarScore();
    if (!ps) return '#94a3b8';
    const s = ps.overall_score;
    if (s >= 80) return '#22c55e';
    if (s >= 60) return '#eab308';
    if (s >= 40) return '#f97316';
    return '#ef4444';
  });

  pillarRingDash = computed(() => {
    const ps = this.pillarScore();
    if (!ps) return '0 264';
    const circumference = 2 * Math.PI * 42;
    const filled = (ps.overall_score / 100) * circumference;
    return `${filled.toFixed(1)} ${circumference.toFixed(1)}`;
  });

  pillarScoreLabel = computed(() => {
    const ps = this.pillarScore();
    if (!ps) return '';
    const s = ps.overall_score;
    if (s >= 85) return 'Excellent';
    if (s >= 70) return 'Good';
    if (s >= 55) return 'Fair';
    if (s >= 40) return 'Needs Work';
    return 'Poor';
  });

  pillarCards = computed(() => {
    const ps = this.pillarScore();
    if (!ps) return [];
    const pillars = [
      { key: 'cardiovascular', icon: '❤️', label: 'Cardio', score: ps.cardiovascular_score, confidence: ps.cardiovascular_confidence },
      { key: 'recovery_sleep', icon: '😴', label: 'Recovery', score: ps.recovery_sleep_score, confidence: ps.recovery_sleep_confidence },
      { key: 'physical_fitness', icon: '🏃', label: 'Fitness', score: ps.physical_fitness_score, confidence: ps.physical_fitness_confidence },
      { key: 'stress_mental', icon: '🧠', label: 'Stress', score: ps.stress_mental_score, confidence: ps.stress_mental_confidence },
      { key: 'body_metabolic', icon: '⚖️', label: 'Body', score: ps.body_metabolic_score, confidence: ps.body_metabolic_confidence },
    ];
    return pillars.map(p => {
      const detail = ps.pillar_details?.[p.key];
      const tip = detail?.improvement_tips?.[0] || '';
      return { ...p, score: Math.round(p.score ?? 0), confidence: Math.round(p.confidence ?? 0), tip };
    });
  });

  pillarDataSources = computed(() => {
    const ps = this.pillarScore();
    if (!ps?.data_sources) return [];
    const ds = ps.data_sources;
    return [
      { key: 'wearable', label: 'Wearable', available: ds.wearable?.available },
      { key: 'blood', label: 'Blood Reports', available: ds.blood_reports?.available },
      { key: 'body', label: 'Body Metrics', available: ds.body_metrics?.available },
      { key: 'diary', label: 'Diary', available: ds.diary?.available },
      { key: 'meds', label: 'Medications', available: ds.medications?.available },
      { key: 'diagnosis', label: 'Diagnosis', available: ds.diagnosis?.available },
    ];
  });

  expandedPillarDetail = computed((): PillarDetail | null => {
    const key = this.expandedPillar();
    const ps = this.pillarScore();
    if (!key || !ps?.pillar_details) return null;
    return ps.pillar_details[key] || null;
  });

  pillarScoreAge = computed((): string => {
    const ps = this.pillarScore();
    if (!ps?.computed_at) return '';
    const diffMs = Date.now() - new Date(ps.computed_at).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h ago`;
    const days = Math.floor(hrs / 24);
    return `${days}d ago`;
  });

  constructor(
    private dashboardService: DashboardService,
    private chatNavService: ChatNavigationService,
    private diagnosticService: DiagnosticService,
    private treatmentService: TreatmentService,
    private wearableService: WearableService,
    private diaryService: DiaryService,
    private checklistService: ChecklistService,
    private longitudinalService: LongitudinalService,
    private settingsService: SettingsService,
    public profileService: HealthProfileService,
    public notifService: InAppNotificationService,
    private lifestyleService: LifestyleInsightsService,
    public gamification: GamificationService,
    public quickTapService: QuickTapService,
    private healthScoreService: HealthScoreService,
    private aiInsightsService: AiHealthInsightsService,
    private cycleTrackingService: CycleTrackingService,
    private routineService: RoutineService,
    private cgmService: CgmService,
    private router: Router,
    public fm: FeatureModulesService,
    private routineAutoLogService: RoutineAutoLogService,
  ) {}

  latestInsights = signal<LifestyleSummary | null>(null);
  latestAiInsight = signal<HealthAIInsights | null>(null);

  aiTrendIcon(): string {
    const i = this.latestAiInsight();
    if (!i) return '';
    return i.overall_trend === 'improving' ? '↗️' : i.overall_trend === 'declining' ? '↘️' : '➡️';
  }

  aiTrendLabel(): string {
    const i = this.latestAiInsight();
    if (!i) return '';
    return i.overall_trend === 'improving' ? 'Improving' : i.overall_trend === 'declining' ? 'Declining' : 'Stable';
  }

  aiTrendColor(): string {
    const i = this.latestAiInsight();
    if (!i) return 'text-gray-500';
    return i.overall_trend === 'improving' ? 'text-green-600' : i.overall_trend === 'declining' ? 'text-red-600' : 'text-blue-600';
  }

  aiInsightsAge(): string | null {
    return this.aiInsightsService.getInsightsAge();
  }

  getInsightsScoreColor(score: number): string {
    if (score >= 80) return '#16a34a';
    if (score >= 60) return '#3b82f6';
    if (score >= 40) return '#f59e0b';
    return '#ef4444';
  }

  // Gamification dashboard helpers
  dashboardBreakdown = computed(() => {
    const s = this.gamification.todayScore();
    if (!s) return [];
    return [
      { key: 'med', icon: '\u{1F48A}', score: s.medication_score, max: 25, color: '#3b82f6' },
      { key: 'act', icon: '\u{1F3C3}', score: s.activity_score, max: 20, color: '#059669' },
      { key: 'slp', icon: '\u{1F634}', score: s.sleep_score, max: 20, color: '#8b5cf6' },
      { key: 'dry', icon: '\u{1F4DD}', score: s.diary_score, max: 15, color: '#7c3aed' },
      { key: 'chk', icon: '\u{2611}\u{FE0F}', score: s.checklist_score, max: 15, color: '#f59e0b' },
      { key: 'wgt', icon: '\u{2696}\u{FE0F}', score: s.weight_score, max: 5, color: '#64748b' },
    ];
  });

  topStreaks = computed(() => {
    return this.gamification.streaks()
      .filter(s => s.current_streak > 0)
      .sort((a, b) => b.current_streak - a.current_streak)
      .slice(0, 4)
      .map(s => ({
        type: s.streak_type,
        icon: s.streak_type === 'medication' ? '\u{1F48A}' : s.streak_type === 'diary' ? '\u{1F4DD}' :
              s.streak_type === 'activity' ? '\u{1F3C3}' : s.streak_type === 'checklist' ? '\u{2611}\u{FE0F}' : '\u{26A1}',
        current: s.current_streak,
      }));
  });

  recentBadges = computed(() => {
    return this.gamification.earnedBadges().slice(0, 6);
  });

  getScoreColor(score: number): string {
    if (score >= 80) return '#16a34a';
    if (score >= 60) return '#3b82f6';
    if (score >= 40) return '#f59e0b';
    return '#ef4444';
  }

  getScoreDash(score: number, radius: number): string {
    const circumference = 2 * Math.PI * radius;
    const filled = (score / 100) * circumference;
    return `${filled} ${circumference}`;
  }

  async ngOnInit() {
    try {
      const [dashboardData, latestDiag, treatmentPlan, wearableToday, todayDiaryEntries, todayDiarySummary] = await Promise.all([
        this.dashboardService.loadDashboardData(),
        this.diagnosticService.getLatestDiagnosticReport().catch(() => null),
        this.treatmentService.getLatestCompletedPlan().catch(() => null),
        this.wearableService.getTodayEntry().catch(() => null),
        this.diaryService.getTodayEntries().catch(() => [] as DiaryEntry[]),
        this.diaryService.getDailySummary(todayIST()).catch(() => null),
      ]);
      this.data.set(dashboardData);
      this.latestDiagnostic.set(latestDiag);
      this.treatmentPlan.set(treatmentPlan);
      this.wearableToday.set(wearableToday);
      this.diaryEntries.set(todayDiaryEntries);
      if (todayDiarySummary?.day_summary) {
        this.diarySummary.set(todayDiarySummary.day_summary);
      }
    } catch (err) {
      console.error('[Dashboard] Failed to load:', err);
    } finally {
      this.loading.set(false);
    }

    // Load dashboard widget preferences (non-blocking)
    this.loadDashboardPrefs();

    // Load checklist data (non-blocking, after main load)
    this.loadChecklistData();

    // Load longitudinal data (non-blocking, parallel with checklist)
    this.loadLongitudinalData();

    // Check onboarding status (non-blocking)
    this.checkOnboardingStatus();

    // Load latest lifestyle insights (non-blocking)
    this.loadLatestInsights();

    // Load latest AI health insights (non-blocking)
    this.loadLatestAiInsights();

    // Initialize gamification (non-blocking)
    this.gamification.initialize();

    // Load quick-tap patterns (non-blocking)
    this.quickTapService.loadPatterns();

    // Load & auto-compute health pillar scores (non-blocking)
    this.loadHealthScores();

    // Load cycle tracking status (non-blocking)
    this.loadCycleData();

    // Load routine data (non-blocking)
    this.loadRoutineData();

    // Load glucose/CGM data (non-blocking)
    this.loadGlucoseData();

    // Run routine auto-log (non-blocking, fire-and-forget)
    this.runAutoLog();
  }

  private autoLogInterval: any;

  private async runAutoLog(): Promise<void> {
    try {
      const result = await this.routineAutoLogService.processAutoLogForToday();
      if (result.logged > 0) {
        console.log(`[Dashboard] Auto-logged ${result.logged} routine slots (${result.entries_created} entries)`);
      }
    } catch (err) {
      console.warn('[Dashboard] Auto-log failed:', err);
    }
    // Set up periodic check every 15 minutes
    this.autoLogInterval = setInterval(() => {
      this.routineAutoLogService.processAutoLogForToday()
        .catch(err => console.warn('[Dashboard] Periodic auto-log failed:', err));
    }, 15 * 60 * 1000);
  }

  private async loadLatestInsights(): Promise<void> {
    try {
      await this.lifestyleService.loadLatest('weekly');
      const summary = this.lifestyleService.currentSummary();
      if (summary) this.latestInsights.set(summary);
      // Reset service state so insights page starts fresh
      this.lifestyleService.currentSummary.set(null);
    } catch {
      // non-fatal
    }
  }

  private async loadLatestAiInsights(): Promise<void> {
    try {
      await this.aiInsightsService.loadLatest();
      const insight = this.aiInsightsService.currentInsights();
      if (insight?.insights) {
        this.latestAiInsight.set(insight.insights as HealthAIInsights);
      }
      // Reset service state so insights page starts fresh
      this.aiInsightsService.currentInsights.set(null);
    } catch {
      // non-fatal
    }
  }

  private async loadDashboardPrefs(): Promise<void> {
    try {
      const settings = await this.settingsService.getSettings();
      this.dashboardPrefs.set(settings.dashboard_widgets);
    } catch {
      // Non-fatal — default to showing all widgets
    }
  }

  private async checkOnboardingStatus(): Promise<void> {
    try {
      const settings = await this.settingsService.getSettings();
      if (!settings.onboarding_completed && !settings.onboarding_skipped) {
        this.showOnboardingCard.set(true);
        this.onboardingStep.set(settings.onboarding_step ?? 0);
      } else if (settings.onboarding_skipped && !settings.onboarding_completed) {
        // Skipped but not fully completed — show gentle reminder
        this.showOnboardingCard.set(true);
        this.onboardingStep.set(settings.onboarding_step ?? 0);
      }
    } catch {
      // Non-fatal
    }
  }

  private async loadChecklistData(): Promise<void> {
    this.checklistLoading.set(true);
    try {
      const [items, status, adherenceHistory] = await Promise.all([
        this.checklistService.getItems().catch(() => [] as ChecklistItem[]),
        this.checklistService.getTodayStatus().catch(() => new Map<string, boolean>()),
        this.checklistService.getAdherenceHistory(7).catch(() => []),
      ]);
      this.checklistItems.set(items);
      this.checklistStatus.set(status);
      // Streak from latest adherence entry
      if (adherenceHistory.length > 0) {
        this.checklistStreak.set(adherenceHistory[adherenceHistory.length - 1].streak_days ?? 0);
      }
    } catch (err) {
      console.error('[Dashboard] Checklist load error:', err);
    } finally {
      this.checklistLoading.set(false);
    }
  }

  async generateChecklistFromDashboard(): Promise<void> {
    const plan = this.treatmentPlan();
    if (!plan?.id) return;

    this.checklistGenerating.set(true);
    try {
      await this.checklistService.generateFromPlan(plan.id);
      await this.loadChecklistData();
    } catch (err) {
      console.error('[Dashboard] Checklist generation error:', err);
    } finally {
      this.checklistGenerating.set(false);
    }
  }

  // ── Health Pillar Score methods ──

  private async loadHealthScores(): Promise<void> {
    const profileId = this.profileService.activeProfileId();
    if (!profileId) return;

    try {
      // 1. Try loading the latest score first
      const latest = await this.healthScoreService.getLatestScore(profileId);
      if (latest) {
        this.pillarScore.set(latest);
      }

      // 2. Check if recomputation is needed (stale, or no score yet)
      const shouldRecompute = await this.healthScoreService.shouldRecompute(profileId);
      if (shouldRecompute) {
        this.computingPillarScore.set(true);
        try {
          const newScore = await this.healthScoreService.computeScore(profileId);
          if (newScore) {
            this.pillarScore.set(newScore);
          }
        } catch (err) {
          console.warn('[Dashboard] Health score computation failed:', err);
        } finally {
          this.computingPillarScore.set(false);
        }
      }
    } catch (err) {
      console.warn('[Dashboard] Health score load failed:', err);
    }
  }

  togglePillarExpand(key: string): void {
    this.expandedPillar.set(this.expandedPillar() === key ? null : key);
  }

  getPillarColor(score: number): string {
    if (score >= 80) return '#16a34a';
    if (score >= 60) return '#3b82f6';
    if (score >= 40) return '#f59e0b';
    return '#ef4444';
  }

  getExpandedPillarLabel(): string {
    const key = this.expandedPillar();
    if (!key) return '';
    const labels: Record<string, string> = {
      cardiovascular: 'Cardiovascular Health',
      recovery_sleep: 'Recovery & Sleep',
      physical_fitness: 'Physical Fitness',
      stress_mental: 'Stress & Mental Wellness',
      body_metabolic: 'Body & Metabolic Health',
    };
    return labels[key] || key;
  }

  getExpandedPillarName(key: string): string {
    const names: Record<string, string> = {
      cardiovascular: 'Cardiovascular',
      recovery_sleep: 'Recovery & Sleep',
      physical_fitness: 'Physical Fitness',
      stress_mental: 'Stress & Mental',
      body_metabolic: 'Body & Metabolic',
    };
    return names[key] || key;
  }

  getPillarGradient(key: string): string {
    const gradients: Record<string, string> = {
      cardiovascular: 'linear-gradient(135deg, #fff1f2, #fecdd3)',
      recovery_sleep: 'linear-gradient(135deg, #eef2ff, #e0e7ff)',
      physical_fitness: 'linear-gradient(135deg, #f0fdf4, #dcfce7)',
      stress_mental: 'linear-gradient(135deg, #fffbeb, #fef3c7)',
      body_metabolic: 'linear-gradient(135deg, #eff6ff, #dbeafe)',
    };
    return gradients[key] || 'linear-gradient(135deg, #f8fafc, #f1f5f9)';
  }

  getPillarAccent(key: string): string {
    const accents: Record<string, string> = {
      cardiovascular: '#e11d48',
      recovery_sleep: '#7c3aed',
      physical_fitness: '#16a34a',
      stress_mental: '#d97706',
      body_metabolic: '#2563eb',
    };
    return accents[key] || '#64748b';
  }

  getPillarTextColor(key: string): string {
    const colors: Record<string, string> = {
      cardiovascular: '#9f1239',
      recovery_sleep: '#4c1d95',
      physical_fitness: '#14532d',
      stress_mental: '#78350f',
      body_metabolic: '#1e3a5f',
    };
    return colors[key] || '#334155';
  }

  getPillarTrendIcon(p: { score: number }): string {
    return '→';
  }

  getPillarTrendVal(p: { score: number }): string {
    return '';
  }

  getPillarTrendColor(p: { score: number }): string {
    return '#94a3b8';
  }

  /** Maps pillar key to Tailwind gradient class suffix (e.g. 'cardio', 'recovery'). */
  getPillarGradientClass(key: string): string {
    const map: Record<string, string> = {
      cardiovascular: 'cardio',
      recovery_sleep: 'recovery',
      physical_fitness: 'fitness',
      stress_mental: 'stress',
      body_metabolic: 'body',
    };
    return map[key] || 'primary';
  }

  /** Returns [startColor, endColor] for the ProgressRing SVG gradient per pillar. */
  getPillarRingGradient(key: string): [string, string] {
    const gradients: Record<string, [string, string]> = {
      cardiovascular: ['#e11d48', '#f97316'],
      recovery_sleep: ['#7c3aed', '#a855f7'],
      physical_fitness: ['#10b981', '#22c55e'],
      stress_mental: ['#f59e0b', '#fbbf24'],
      body_metabolic: ['#3b82f6', '#6366f1'],
    };
    return gradients[key] || ['#0d9488', '#3b82f6'];
  }

  navigateTo(route: string) {
    this.router.navigate([route]);
  }

  navigateToQuickWeight() {
    this.router.navigate(['/body-composition'], { queryParams: { action: 'quick-weight' } });
  }

  handleAction(action: ActionItem) {
    if (action.chatContext) {
      this.chatNavService.setPendingContext({
        prefilledMessage: action.chatContext,
        category: action.type,
      });
    }
    this.navigateTo(action.route);
  }

  getEventIcon(type: string): string {
    switch (type) {
      case 'symptom': return '🩺';
      case 'concern': return '⚠️';
      case 'vital_sign': return '💓';
      case 'health_event': return '📅';
      case 'lifestyle_change': return '🏃';
      case 'observation': return '👁️';
      case 'family_update': return '👨‍👩‍👦';
      case 'goal': return '🎯';
      default: return '📌';
    }
  }

  formatRelativeDate(dateStr: string): string {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffMins = Math.floor(diffMs / 60000);
      const diffHours = Math.floor(diffMs / 3600000);
      const diffDays = Math.floor(diffMs / 86400000);

      if (diffMins < 1) return 'Just now';
      if (diffMins < 60) return `${diffMins}m ago`;
      if (diffHours < 24) return `${diffHours}h ago`;
      if (diffDays === 1) return 'Yesterday';
      if (diffDays < 7) return `${diffDays}d ago`;
      if (diffDays < 30) return `${Math.floor(diffDays / 7)}w ago`;
      return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
    } catch {
      return dateStr;
    }
  }

  // Diagnostic helpers
  getDiagnosticUrgencyLabel(urgency: string): string {
    return URGENCY_LABELS[urgency as keyof typeof URGENCY_LABELS] ?? 'Routine';
  }

  getDiagnosticFindingsCount(): number {
    const diag = this.latestDiagnostic();
    if (!diag) return 0;
    return ((diag.findings || []) as DiagnosticFinding[]).length;
  }

  topDiagnosticFindings(): DiagnosticFinding[] {
    const diag = this.latestDiagnostic();
    if (!diag) return [];
    const findings = this.diagnosticService.sortFindingsBySeverity(
      (diag.findings || []) as DiagnosticFinding[]
    );
    return findings.slice(0, 3);
  }

  getDiagnosticIcon(category: string): string {
    return FINDING_CATEGORY_ICONS[category as keyof typeof FINDING_CATEGORY_ICONS] ?? '🔍';
  }

  // Treatment widget helpers
  getTreatmentFindingsCount(): number {
    return this.treatmentPlan()?.final_plan?.findings_treated?.length ?? 0;
  }

  getTreatmentSupplementCount(): number {
    const plan = this.treatmentPlan()?.final_plan;
    if (!plan?.findings_treated) return 0;
    return plan.findings_treated.reduce((sum, f) => sum + (f.supplements?.length ?? 0), 0);
  }

  getTreatmentMedCount(): number {
    const plan = this.treatmentPlan()?.final_plan;
    if (!plan?.findings_treated) return 0;
    return plan.findings_treated.reduce((sum, f) => sum + (f.medications?.length ?? 0), 0);
  }

  // Wearable widget helpers
  formatWearableSleep(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h}h ${m}m`;
  }

  // Diary widget helpers
  formatDiaryTime(entryTime: string): string {
    if (!entryTime) return '';
    try {
      const date = new Date(entryTime);
      return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
    } catch {
      return '';
    }
  }

  openDiaryFab(): void {
    // Trigger the FAB to open by dispatching a custom event
    document.dispatchEvent(new CustomEvent('open-diary-fab'));
  }

  openDashboardCamera(hint: string): void {
    this.dashboardCameraHint.set(hint);
    this.showDashboardCamera.set(true);
  }

  onDashboardCameraSaved(event: any): void {
    this.showDashboardCamera.set(false);
    // Reload wearable data if saved there
    this.wearableService.getLatestEntry().then(w => {
      const today = todayIST();
      if (w && w.date === today) this.wearableToday.set(w);
    }).catch(() => {});
    // Reload diary entries too
    this.diaryService.getTodayEntries().then(entries => {
      this.diaryEntries.set(entries);
    }).catch(() => {});
  }

  onDiaryCameraSaved(event: any): void {
    this.showDiaryCamera.set(false);
    // Reload diary entries to show the new photo entry
    this.diaryService.getTodayEntries().then(entries => {
      this.diaryEntries.set(entries);
    }).catch(() => {});
  }

  // Longitudinal helpers
  private async loadLongitudinalData(): Promise<void> {
    this.longitudinalLoading.set(true);
    try {
      const summary = await this.longitudinalService.buildSummary();
      this.longitudinalSummary.set(summary);
    } catch {
      // Non-fatal
    } finally {
      this.longitudinalLoading.set(false);
    }
  }

  formatDateShortDash(dateStr: string): string {
    try {
      const d = new Date(dateStr + 'T00:00:00');
      return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }

  // Profile helpers
  activeProfileName = computed(() => this.profileService.activeProfileName());

  getProfileRelLabel(rel: string): string {
    return RELATIONSHIP_LABELS[rel as ProfileRelationship] || rel;
  }

  // Notification widget helper
  getNotifTypeConfig(type: NotificationType) {
    return NOTIFICATION_TYPE_CONFIG[type] || { icon: '🔔', color: '#64748b', bgColor: '#f8fafc', borderColor: '#e2e8f0' };
  }

  // Quick-tap widget helpers
  async dashboardTapPattern(pattern: QuickTapPattern): Promise<void> {
    this.quickTapping.set(true);
    try {
      const success = await this.quickTapService.tap(pattern);
      if (success) {
        // Refresh diary entries to show the new entry
        const entries = await this.diaryService.getTodayEntries();
        this.diaryEntries.set(entries);
      }
    } finally {
      this.quickTapping.set(false);
    }
  }

  async dashboardSameAsYesterday(): Promise<void> {
    this.quickTapping.set(true);
    try {
      const success = await this.quickTapService.logSameAsYesterday();
      if (success) {
        const entries = await this.diaryService.getTodayEntries();
        this.diaryEntries.set(entries);
      }
    } finally {
      this.quickTapping.set(false);
    }
  }

  // ============================
  // Cycle tracking widget helpers
  // ============================
  private async loadCycleData(): Promise<void> {
    try {
      const enabled = await this.cycleTrackingService.isCycleTrackingEnabled();
      this.cycleTrackingEnabled.set(enabled);
      if (!enabled) return;

      // Use the service's calculateCyclePhase which handles everything internally
      const today = new Date();
      const todayStr = today.toISOString().split('T')[0];
      const phase = await this.cycleTrackingService.calculateCyclePhase(todayStr);
      if (phase) {
        this.cyclePhaseInfo.set(phase);
      }
    } catch {
      // non-fatal
    }
  }

  getCyclePhaseLabel(phase: string): string {
    return CYCLE_PHASE_LABELS[phase as keyof typeof CYCLE_PHASE_LABELS] ?? phase;
  }

  getCyclePhaseEmoji(phase: string): string {
    return CYCLE_PHASE_EMOJIS[phase as keyof typeof CYCLE_PHASE_EMOJIS] ?? '';
  }

  getCyclePhaseColor(phase: string): { bg: string; text: string; border: string; dot: string } {
    return CYCLE_PHASE_COLORS[phase as keyof typeof CYCLE_PHASE_COLORS] ?? { bg: 'bg-gray-50', text: 'text-gray-700', border: 'border-gray-200', dot: '#9ca3af' };
  }

  getCycleProgressDash(): string {
    const info = this.cyclePhaseInfo();
    if (!info) return '0 213.6';
    const pct = info.cycleDay / info.totalCycleDays;
    const circumference = 2 * Math.PI * 34;
    const filled = pct * circumference;
    return `${filled.toFixed(1)} ${circumference.toFixed(1)}`;
  }

  // ============================
  // Routine widget helpers
  // ============================
  private async loadRoutineData(): Promise<void> {
    this.routineLoading.set(true);
    try {
      const [bp, checkin] = await Promise.all([
        this.routineService.getActiveBlueprint(),
        this.routineService.getTodayCheckin(),
      ]);
      this.routineBlueprint.set(bp);
      this.routineCheckin.set(checkin);
    } catch {
      // non-fatal
    } finally {
      this.routineLoading.set(false);
    }
  }

  getRoutineSlotEmoji(category: string): string {
    const emojis: Record<string, string> = {
      wake: '\u2600\uFE0F', meal: '\uD83C\uDF7D\uFE0F', supplement: '\uD83D\uDC8A',
      exercise: '\uD83C\uDFC3', work: '\uD83D\uDCBC', rest: '\u2615',
      sleep: '\uD83D\uDE34', water: '\uD83D\uDCA7', custom: '\uD83D\uDCDD',
    };
    return emojis[category] || '\uD83D\uDCDD';
  }

  // ============================
  // Glucose / CGM widget helpers
  // ============================
  private async loadGlucoseData(): Promise<void> {
    try {
      const today = todayIST();
      const [summary, latest] = await Promise.all([
        this.cgmService.getDailySummary(today),
        this.cgmService.getLatestReading(),
      ]);
      this.glucoseTodaySummary.set(summary);
      this.glucoseLatestReading.set(latest);
    } catch {
      // non-fatal — CGM data may not exist
    }
  }

  getGlucoseDashColor(mg: number): string {
    if (mg < 54) return '#b91c1c';
    if (mg < 70) return '#ef4444';
    if (mg <= 180) return '#16a34a';
    if (mg <= 250) return '#eab308';
    return '#dc2626';
  }
}
