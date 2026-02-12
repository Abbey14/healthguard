import { Component, OnInit, signal, computed } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { SlicePipe } from '@angular/common';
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

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [SlicePipe, HealthCameraComponent, RouterLink],
  template: `
    <div class="space-y-6 animate-fade-in">

      <!-- ============================================ -->
      <!-- SECTION 1: Welcome & Health Summary Bar      -->
      <!-- ============================================ -->
      @if (loading()) {
        <!-- Welcome skeleton -->
        <div class="relative overflow-hidden bg-gradient-to-br from-primary-600 via-primary-700 to-primary-800 rounded-2xl p-6 lg:p-8 text-white shadow-lg">
          <div class="flex items-center justify-between">
            <div class="space-y-3">
              <div class="h-7 w-48 bg-white/20 rounded-lg animate-pulse"></div>
              <div class="h-4 w-64 bg-white/15 rounded animate-pulse"></div>
              <div class="h-3 w-40 bg-white/10 rounded animate-pulse mt-2"></div>
            </div>
            <div class="hidden sm:flex items-center gap-5">
              <div class="w-24 h-24 bg-white/10 rounded-full animate-pulse"></div>
            </div>
          </div>
        </div>
      } @else {
        <div class="relative overflow-hidden bg-gradient-to-br from-primary-600 via-primary-700 to-primary-800 rounded-2xl p-6 lg:p-8 text-white shadow-lg">
          <!-- Decorative pattern -->
          <div class="absolute top-0 right-0 w-72 h-72 opacity-[0.07]">
            <svg viewBox="0 0 200 200" fill="none">
              <circle cx="100" cy="100" r="90" stroke="white" stroke-width="1"/>
              <circle cx="100" cy="100" r="70" stroke="white" stroke-width="1"/>
              <circle cx="100" cy="100" r="50" stroke="white" stroke-width="1"/>
              <circle cx="100" cy="100" r="30" stroke="white" stroke-width="1"/>
              <path d="M80 100 L100 80 L120 100 L100 120 Z" stroke="white" stroke-width="1"/>
            </svg>
          </div>

          <div class="relative z-10 flex items-center justify-between">
            <div>
              <p class="text-primary-200 text-xs font-medium tracking-wide uppercase">{{ todayDate() }}</p>
              <h1 class="text-xl lg:text-2xl font-bold tracking-tight mt-1">
                {{ greeting() }}, {{ data()?.userName || 'there' }} 👋
              </h1>
              <p class="text-primary-200 text-sm mt-1.5 leading-relaxed max-w-lg">
                @if (data()?.healthScore?.score === -1) {
                  Get started by completing your profile and uploading a health report.
                } @else if (data()?.actionItems?.length) {
                  You have {{ data()?.actionItems?.length }} action item{{ (data()?.actionItems?.length || 0) > 1 ? 's' : '' }} to review.
                } @else {
                  Your health dashboard is looking good. Keep up the great work!
                }
              </p>
            </div>

            <!-- Health Score Ring -->
            <div class="hidden sm:flex flex-col items-center gap-1.5">
              @if (data()?.healthScore; as hs) {
                @if (hs.score === -1) {
                  <div class="relative w-24 h-24">
                    <svg class="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
                      <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.15)" stroke-width="7"/>
                    </svg>
                    <div class="absolute inset-0 flex flex-col items-center justify-center">
                      <span class="text-lg font-bold text-white/60">—</span>
                      <span class="text-[9px] text-white/40 font-medium">No Data</span>
                    </div>
                  </div>
                } @else {
                  <div class="relative w-24 h-24 cursor-default" [title]="hs.disclaimer">
                    <svg class="w-24 h-24 -rotate-90" viewBox="0 0 100 100">
                      <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.15)" stroke-width="7"/>
                      <circle cx="50" cy="50" r="42" fill="none"
                        [attr.stroke]="scoreRingColor()"
                        stroke-width="7"
                        stroke-linecap="round"
                        [attr.stroke-dasharray]="scoreRingDasharray()"
                        stroke-dashoffset="0"
                        class="transition-all duration-1000 ease-out"
                      />
                    </svg>
                    <div class="absolute inset-0 flex flex-col items-center justify-center">
                      <span class="text-2xl font-bold">{{ hs.score }}</span>
                      <span class="text-[9px] text-white/70 font-medium">{{ hs.label }}</span>
                    </div>
                  </div>
                }
                <p class="text-[9px] text-white/40 text-center max-w-[120px] leading-tight">{{ hs.basedOn }}</p>
              }
            </div>
          </div>

          <!-- Mobile Health Score -->
          <div class="sm:hidden mt-5 flex items-center gap-4 bg-white/10 backdrop-blur-sm rounded-xl p-3">
            @if (data()?.healthScore; as hs) {
              @if (hs.score === -1) {
                <div class="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center">
                  <span class="text-sm font-bold text-white/60">—</span>
                </div>
                <div>
                  <p class="text-xs font-medium text-white/80">Health Score</p>
                  <p class="text-[10px] text-white/50">Complete profile to see your score</p>
                </div>
              } @else {
                <div class="relative w-12 h-12">
                  <svg class="w-12 h-12 -rotate-90" viewBox="0 0 100 100">
                    <circle cx="50" cy="50" r="42" fill="none" stroke="rgba(255,255,255,0.15)" stroke-width="8"/>
                    <circle cx="50" cy="50" r="42" fill="none"
                      [attr.stroke]="scoreRingColor()"
                      stroke-width="8"
                      stroke-linecap="round"
                      [attr.stroke-dasharray]="scoreRingDasharray()"
                    />
                  </svg>
                  <div class="absolute inset-0 flex items-center justify-center">
                    <span class="text-sm font-bold">{{ hs.score }}</span>
                  </div>
                </div>
                <div>
                  <p class="text-xs font-semibold text-white">Health Score: {{ hs.label }}</p>
                  <p class="text-[10px] text-white/50">{{ hs.basedOn }}</p>
                </div>
              }
            }
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 2: Action Items                      -->
      <!-- ============================================ -->
      @if (loading()) {
        <div class="space-y-3">
          <div class="h-5 w-32 bg-gray-200 rounded animate-pulse"></div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
            @for (i of [1,2]; track i) {
              <div class="card p-4">
                <div class="flex items-start gap-3">
                  <div class="w-9 h-9 bg-gray-100 rounded-lg animate-pulse"></div>
                  <div class="flex-1 space-y-2">
                    <div class="h-4 w-40 bg-gray-100 rounded animate-pulse"></div>
                    <div class="h-3 w-56 bg-gray-50 rounded animate-pulse"></div>
                  </div>
                </div>
              </div>
            }
          </div>
        </div>
      } @else if (data()?.actionItems?.length) {
        <div>
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-semibold text-gray-800">Action Items</h2>
            <span class="text-[11px] text-gray-400 font-medium">{{ data()!.actionItems.length }} pending</span>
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
                    <h3 class="text-sm font-semibold text-gray-800 group-hover:text-primary-700 transition-colors truncate">
                      {{ action.title }}
                    </h3>
                    <p class="text-xs text-gray-500 mt-0.5 leading-relaxed">{{ action.description }}</p>
                  </div>
                  <svg class="w-4 h-4 text-gray-300 group-hover:text-primary-500 transition-colors flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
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
          <div class="h-5 w-40 bg-gray-200 rounded animate-pulse"></div>
          <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            @for (i of [1,2,3,4]; track i) {
              <div class="card p-4 space-y-3">
                <div class="flex items-center gap-2">
                  <div class="w-8 h-8 bg-gray-100 rounded-lg animate-pulse"></div>
                  <div class="h-3 w-16 bg-gray-100 rounded animate-pulse"></div>
                </div>
                <div class="h-3 w-24 bg-gray-50 rounded animate-pulse"></div>
                <div class="h-5 w-12 bg-gray-100 rounded-full animate-pulse"></div>
              </div>
            }
          </div>
        </div>
      } @else if (data()?.healthCategories?.length) {
        <div>
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-semibold text-gray-800">Health Overview</h2>
            <button (click)="navigateTo('/records')" class="text-[11px] text-primary-600 hover:text-primary-700 font-medium">View All Results →</button>
          </div>
          <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
            @for (cat of data()!.healthCategories; track cat.id) {
              <button
                (click)="navigateTo('/records')"
                class="card-hover p-4 text-left"
              >
                <div class="flex items-center gap-2 mb-2.5">
                  <span class="text-xl">{{ cat.emoji }}</span>
                  <h3 class="text-xs font-semibold text-gray-700 truncate">{{ cat.name }}</h3>
                </div>

                @if (cat.keyMetric) {
                  <p class="text-[11px] text-gray-500 truncate mb-2" [title]="cat.keyMetric">{{ cat.keyMetric }}</p>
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
                  <span class="text-[10px] text-gray-400">{{ cat.totalTests }} test{{ cat.totalTests > 1 ? 's' : '' }}</span>
                </div>
              </button>
            }
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 3B: Diagnostic Intelligence           -->
      <!-- ============================================ -->
      @if (!loading() && latestDiagnostic()) {
        <div>
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-semibold text-gray-800">Diagnostic Intelligence</h2>
            <button (click)="navigateTo('/diagnosis')" class="text-[11px] text-primary-600 hover:text-primary-700 font-medium">View All →</button>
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
                  <span class="text-sm font-semibold text-gray-800">Latest Analysis</span>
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
                  <span class="text-[10px] text-gray-400">{{ getDiagnosticFindingsCount() }} finding{{ getDiagnosticFindingsCount() !== 1 ? 's' : '' }}</span>
                </div>
                @if (latestDiagnostic()!.summary) {
                  <p class="text-xs text-gray-500 mt-1 leading-relaxed line-clamp-2">{{ latestDiagnostic()!.summary }}</p>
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
              <svg class="w-4 h-4 text-gray-300 flex-shrink-0 mt-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>
              </svg>
            </div>
          </button>
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 3C: Treatment Plan Widget            -->
      <!-- ============================================ -->
      @if (!loading()) {
        @if (treatmentPlan(); as tp) {
          <div>
            <div class="flex items-center justify-between mb-3">
              <h2 class="text-sm font-semibold text-gray-800">Active Treatment Plan</h2>
              <button (click)="navigateTo('/treatment')" class="text-[11px] text-primary-600 hover:text-primary-700 font-medium">View Full Plan →</button>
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
                      <svg class="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6"/>
                      </svg>
                      <span class="text-lg font-bold text-green-600">{{ hsp.projected_3_months }}</span>
                      <span class="text-[10px] text-gray-400">(3 months)</span>
                    </div>
                    <!-- Mini Progress Bar -->
                    <div class="h-1.5 bg-gray-100 rounded-full overflow-hidden mb-2.5 max-w-xs">
                      <div class="h-full bg-gradient-to-r from-primary-400 to-green-500 rounded-full"
                        [style.width.%]="hsp.current"></div>
                    </div>
                  }

                  <!-- Stats Row -->
                  <div class="flex items-center gap-3 text-[10px] text-gray-500 flex-wrap">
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
                      <span class="text-gray-600 font-medium">Next retest: {{ nr.test }}</span>
                      <span class="text-gray-400">({{ nr.date }})</span>
                      <span class="ml-auto text-primary-600 font-semibold bg-primary-50 px-1.5 py-0.5 rounded-full">📅 {{ nr.daysRemaining }}d</span>
                    </div>
                  }
                </div>
                <svg class="w-4 h-4 text-gray-300 flex-shrink-0 mt-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/>
                </svg>
              </div>
            </button>
          </div>
        } @else {
          <!-- No treatment plan CTA -->
          @if (latestDiagnostic()) {
            <div>
              <div class="flex items-center justify-between mb-3">
                <h2 class="text-sm font-semibold text-gray-800">Treatment Plan</h2>
              </div>
              <div class="card p-4">
                <div class="flex items-start gap-3">
                  <div class="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center flex-shrink-0">
                    <span class="text-lg">🩺</span>
                  </div>
                  <div class="min-w-0 flex-1">
                    <p class="text-xs font-semibold text-gray-700">No active treatment plan yet</p>
                    <p class="text-[10px] text-gray-400 mt-0.5 leading-relaxed">Complete a diagnosis and generate your personalized treatment plan.</p>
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
              <div class="flex items-center justify-between mb-3">
                <h2 class="text-sm font-semibold text-gray-800">Active Health Events</h2>
                <button (click)="navigateTo('/timeline')" class="text-[11px] text-primary-600 hover:text-primary-700 font-medium">View Timeline →</button>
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
                        <h4 class="text-xs font-semibold text-gray-800 truncate">{{ event.title }}</h4>
                        <p class="text-[11px] text-gray-400 mt-0.5">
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
          @if (data()?.currentMedications?.length) {
            <div>
              <div class="flex items-center justify-between mb-3">
                <h2 class="text-sm font-semibold text-gray-800">Today's Medications</h2>
                <button (click)="navigateTo('/medications')" class="text-[11px] text-primary-600 hover:text-primary-700 font-medium">View All →</button>
              </div>
              <div class="card p-4">
                <!-- Next Dose -->
                @if (nextDose(); as nd) {
                  <div class="flex items-center gap-3 mb-4 pb-3.5 border-b border-gray-100">
                    <div class="w-9 h-9 bg-primary-50 rounded-lg flex items-center justify-center">
                      <svg class="w-4.5 h-4.5 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/>
                      </svg>
                    </div>
                    <div>
                      <p class="text-xs font-semibold text-gray-800">Next: {{ nd.label }}</p>
                      <p class="text-[11px] text-gray-500">{{ nd.count }} medication{{ nd.count > 1 ? 's' : '' }} · {{ nd.time }}</p>
                    </div>
                  </div>
                }

                <!-- Timeline Summary -->
                <div class="space-y-2">
                  @for (slot of timelineSlots(); track slot.key) {
                    @if (slot.meds.length > 0) {
                      <div class="flex items-center gap-3 py-1">
                        <span class="text-[11px] font-medium text-gray-400 w-16 flex-shrink-0">{{ slot.label }}</span>
                        <div class="flex-1 flex items-center gap-1.5 flex-wrap">
                          @for (med of slot.meds; track med.id) {
                            <span class="inline-flex items-center gap-1 text-[10px] font-medium text-gray-600 bg-gray-50 px-2 py-0.5 rounded-full border border-gray-100" [title]="med.medication_name + (med.dosage ? ' ' + med.dosage : '')">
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
      @if (!loading() && dashboardPrefs()?.show_wearable !== false) {
        <div class="card p-5">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-semibold text-gray-800 flex items-center gap-2">
              <span class="text-base">⌚</span> Today's Health Snapshot
            </h2>
            <button (click)="navigateTo('/wearable-data')" class="text-[11px] text-primary-600 hover:text-primary-700 font-medium">View Details →</button>
          </div>
          @if (wearableToday(); as w) {
            <div class="flex flex-wrap gap-4">
              @if (w.sleep_duration_minutes) {
                <span class="text-xs text-gray-600">😴 {{ formatWearableSleep(w.sleep_duration_minutes) }} sleep</span>
              }
              @if (w.resting_heart_rate) {
                <span class="text-xs text-gray-600">❤️ {{ w.resting_heart_rate }} bpm</span>
              }
              @if (w.steps) {
                <span class="text-xs text-gray-600">🏃 {{ w.steps.toLocaleString() }} steps</span>
              }
              @if (w.spo2_avg) {
                <span class="text-xs text-gray-600">🫁 {{ w.spo2_avg }}% SpO2</span>
              }
              @if (w.stress_score != null) {
                <span class="text-xs text-gray-600">🧠 {{ w.stress_score <= 30 ? 'Low' : w.stress_score <= 50 ? 'Moderate' : 'High' }} stress</span>
              }
              @if (w.water_intake_ml) {
                <span class="text-xs text-gray-600">💧 {{ (w.water_intake_ml / 1000).toFixed(1) }}L water</span>
              }
              @if (w.energy_level) {
                <span class="text-xs text-gray-600">⚡ {{ w.energy_level }}/10 energy</span>
              }
            </div>
          } @else {
            <div class="flex items-center justify-between">
              <p class="text-xs text-gray-400">No data for today</p>
              <button (click)="navigateTo('/wearable-data')" class="text-xs text-primary-600 hover:text-primary-700 font-medium px-3 py-1.5 bg-primary-50 rounded-lg">Quick Log →</button>
            </div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 5B2: Health Trends Widget            -->
      <!-- ============================================ -->
      @if (!loading() && dashboardPrefs()?.show_health_trends !== false) {
        <div class="card p-5">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-semibold text-gray-800 flex items-center gap-2">
              <span class="text-base">📈</span> Health Trends
            </h2>
            @if (longitudinalSummary() && longitudinalSummary()!.report_count >= 2) {
              <button (click)="navigateTo('/longitudinal')" class="text-[11px] text-primary-600 hover:text-primary-700 font-medium">View All Trends →</button>
            }
          </div>

          @if (longitudinalLoading()) {
            <div class="flex items-center justify-center py-4">
              <div class="w-5 h-5 border-2 border-primary-200 border-t-primary-600 rounded-full animate-spin"></div>
            </div>
          } @else if (!longitudinalSummary() || longitudinalSummary()!.report_count < 2) {
            <!-- Empty state -->
            <div class="flex items-center justify-between">
              <p class="text-xs text-gray-400">Upload 2+ blood reports to track how your biomarkers change over time.</p>
              <button (click)="navigateTo('/records')" class="text-xs text-primary-600 hover:text-primary-700 font-medium px-3 py-1.5 bg-primary-50 rounded-lg shrink-0 ml-3">Upload Report →</button>
            </div>
          } @else {
            <!-- Has data -->
            <div class="space-y-3">
              <!-- Stats row -->
              <div class="flex items-center gap-3 text-xs text-gray-500 flex-wrap">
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
                  <p class="text-[10px] text-gray-400 font-medium mb-1.5">Top changes:</p>
                  <div class="space-y-1">
                    @for (change of topBiomarkerChanges(); track change.name) {
                      <div class="flex items-center gap-2 text-xs">
                        <span [class]="change.trend === 'improving' ? 'text-green-600' : 'text-red-600'">
                          {{ change.arrow }}
                        </span>
                        <span class="font-medium" [class]="change.trend === 'improving' ? 'text-green-700' : change.trend === 'worsening' ? 'text-red-700' : 'text-gray-600'">
                          {{ change.name }}:
                        </span>
                        <span class="text-gray-500">{{ change.previous }}→{{ change.latest }}</span>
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
        <div class="card p-5">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-semibold text-gray-800 flex items-center gap-2">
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
            <div class="grid grid-cols-3 gap-2">
              <button (click)="openDashboardCamera('wearable')" class="flex flex-col items-center gap-1.5 p-3 bg-gray-50 hover:bg-primary-50 rounded-xl transition-colors border border-gray-100 hover:border-primary-200">
                <span class="text-lg">⌚</span>
                <span class="text-[10px] text-gray-600 font-medium">Watch Screen</span>
              </button>
              <button (click)="openDashboardCamera('body_composition')" class="flex flex-col items-center gap-1.5 p-3 bg-gray-50 hover:bg-primary-50 rounded-xl transition-colors border border-gray-100 hover:border-primary-200">
                <span class="text-lg">⚖️</span>
                <span class="text-[10px] text-gray-600 font-medium">Scale Report</span>
              </button>
              <button (click)="openDashboardCamera('food')" class="flex flex-col items-center gap-1.5 p-3 bg-gray-50 hover:bg-primary-50 rounded-xl transition-colors border border-gray-100 hover:border-primary-200">
                <span class="text-lg">🍽️</span>
                <span class="text-[10px] text-gray-600 font-medium">Food Photo</span>
              </button>
            </div>
            <p class="text-[10px] text-gray-400 text-center mt-2">Snap any health image — AI will classify and extract data automatically</p>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 5C: Today's Diary                    -->
      <!-- ============================================ -->
      @if (!loading() && dashboardPrefs()?.show_diary !== false) {
        <div class="card p-5">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-semibold text-gray-800 flex items-center gap-2">
              <span class="text-base">📝</span> Today's Diary
            </h2>
            <button (click)="navigateTo('/diary')" class="text-[11px] text-primary-600 hover:text-primary-700 font-medium">View Full Diary →</button>
          </div>

          @if (diaryEntries().length > 0) {
            <div class="space-y-2">
              @for (entry of diaryEntries().slice(0, 3); track entry.id) {
                <div class="flex items-start gap-2 p-2 bg-gray-50 rounded-lg">
                  <span class="text-[10px] text-gray-400 shrink-0 mt-0.5">{{ formatDiaryTime(entry.entry_time) }}</span>
                  <p class="text-xs text-gray-700 flex-1 line-clamp-2">{{ entry.raw_text }}</p>
                  <span class="text-[10px] shrink-0">
                    {{ entry.extraction_status === 'completed' ? '✅' : entry.extraction_status === 'failed' ? '❌' : '⏳' }}
                  </span>
                </div>
              }
              @if (diaryEntries().length > 3) {
                <p class="text-[10px] text-gray-400 text-center">+{{ diaryEntries().length - 3 }} more entries</p>
              }
            </div>
            @if (diarySummary()) {
              <div class="mt-2 p-2 bg-blue-50 rounded-lg">
                <p class="text-[10px] text-blue-700">📊 {{ diarySummary() }}</p>
              </div>
            }
          } @else {
            <div class="flex items-center justify-between">
              <p class="text-xs text-gray-400">How's your day going?</p>
              <div class="flex gap-1.5">
                <button (click)="showDiaryCamera.set(true)" class="text-xs text-primary-600 hover:text-primary-700 font-medium px-3 py-1.5 bg-primary-50 rounded-lg">📸 Food Photo</button>
                <button (click)="openDiaryFab()" class="text-xs text-primary-600 hover:text-primary-700 font-medium px-3 py-1.5 bg-primary-50 rounded-lg">📝 Add a note</button>
              </div>
            </div>
          }
          @if (showDiaryCamera()) {
            <div class="mt-3 p-3 bg-gray-50 rounded-xl border border-gray-200">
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
      <!-- SECTION 5D: Today's Checklist Widget         -->
      <!-- ============================================ -->
      @if (!loading() && dashboardPrefs()?.show_checklist !== false) {
        <div class="card p-5">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-semibold text-gray-800 flex items-center gap-2">
              <span class="text-base">&#x2705;</span> Today's Checklist
            </h2>
            @if (checklistTotal() > 0) {
              <button (click)="navigateTo('/checklist')" class="text-[11px] text-primary-600 hover:text-primary-700 font-medium">View Full Checklist &#x2192;</button>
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
                  <span class="text-lg font-bold text-gray-800">{{ checklistPct() }}%</span>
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
                              [class]="dot.done ? 'bg-green-500' : 'bg-gray-200'"></span>
                          }
                        </div>
                        <span class="text-[10px] text-gray-400 shrink-0 w-8 text-right">{{ slot.completed }}/{{ slot.total }}</span>
                      </div>
                    }
                  }
                </div>

                <!-- Next up -->
                <div class="mt-3 pt-2.5 border-t border-gray-100">
                  @if (checklistNextItem(); as next) {
                    <p class="text-xs text-gray-500">
                      <span class="font-medium text-gray-600">Next:</span>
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
                <p class="text-xs text-gray-400">Generate your daily checklist from your treatment plan</p>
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
                <p class="text-xs text-gray-400">Complete your treatment plan to get a daily checklist</p>
                <button (click)="navigateTo('/treatment')" class="text-xs text-primary-600 hover:text-primary-700 font-medium px-3 py-1.5 bg-primary-50 rounded-lg">Go to Treatment &#x2192;</button>
              </div>
            }
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- SECTION 6: Recent Activity                   -->
      <!-- ============================================ -->
      @if (loading() && dashboardPrefs()?.show_recent_activity !== false) {
        <div class="space-y-3">
          <div class="h-5 w-32 bg-gray-200 rounded animate-pulse"></div>
          <div class="card divide-y divide-gray-50">
            @for (i of [1,2,3]; track i) {
              <div class="p-4 flex items-center gap-3">
                <div class="w-8 h-8 bg-gray-100 rounded-lg animate-pulse"></div>
                <div class="flex-1 space-y-1.5">
                  <div class="h-3.5 w-40 bg-gray-100 rounded animate-pulse"></div>
                  <div class="h-2.5 w-24 bg-gray-50 rounded animate-pulse"></div>
                </div>
              </div>
            }
          </div>
        </div>
      } @else if (data()?.recentActivity?.length && dashboardPrefs()?.show_recent_activity !== false) {
        <div>
          <h2 class="text-sm font-semibold text-gray-800 mb-3">Recent Activity</h2>
          <div class="card divide-y divide-gray-50">
            @for (item of data()!.recentActivity; track item.id) {
              <button (click)="navigateTo(item.route)" class="w-full p-3.5 flex items-center gap-3 text-left hover:bg-gray-50/50 transition-colors first:rounded-t-xl last:rounded-b-xl group">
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
                  <p class="text-xs font-medium text-gray-700 group-hover:text-primary-700 transition-colors truncate">{{ item.title }}</p>
                  <p class="text-[10px] text-gray-400 mt-0.5">{{ formatRelativeDate(item.timestamp) }}</p>
                </div>
                <svg class="w-3.5 h-3.5 text-gray-300 group-hover:text-primary-400 transition-colors flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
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
          <h2 class="text-sm font-semibold text-gray-800 mb-3">Quick Access</h2>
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
                  <span [class]="'text-[10px] font-medium px-2 py-0.5 rounded-full ' + (mod.status === 'active' ? 'bg-accent-50 text-accent-700' : 'bg-gray-100 text-gray-500')">
                    {{ mod.status === 'active' ? 'Active' : 'Soon' }}
                  </span>
                </div>
                <h3 class="text-xs font-semibold text-gray-700 group-hover:text-primary-700 transition-colors">{{ mod.name }}</h3>
                <p class="text-[10px] text-gray-400 mt-0.5 leading-relaxed line-clamp-2">{{ mod.description }}</p>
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
            class="inline-flex items-center gap-2 px-4 py-2 text-xs text-gray-400 hover:text-primary-600 hover:bg-primary-50 rounded-lg font-medium transition-all"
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
        <div class="flex items-center justify-center gap-2 py-2 text-[10px] text-gray-300">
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

  // Longitudinal widget signals
  longitudinalSummary = signal<LongitudinalSummary | null>(null);
  longitudinalLoading = signal(false);

  // Dashboard widget visibility from settings
  dashboardPrefs = signal<DashboardWidgetPrefs | null>(null);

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
    private router: Router,
  ) {}

  async ngOnInit() {
    try {
      const [dashboardData, latestDiag, treatmentPlan, wearableToday, todayDiaryEntries, todayDiarySummary] = await Promise.all([
        this.dashboardService.loadDashboardData(),
        this.diagnosticService.getLatestDiagnosticReport().catch(() => null),
        this.treatmentService.getLatestCompletedPlan().catch(() => null),
        this.wearableService.getTodayEntry().catch(() => null),
        this.diaryService.getTodayEntries().catch(() => [] as DiaryEntry[]),
        this.diaryService.getDailySummary(new Date().toISOString().split('T')[0]).catch(() => null),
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
  }

  private async loadDashboardPrefs(): Promise<void> {
    try {
      const settings = await this.settingsService.getSettings();
      this.dashboardPrefs.set(settings.dashboard_widgets);
    } catch {
      // Non-fatal — default to showing all widgets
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

  navigateTo(route: string) {
    this.router.navigate([route]);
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
      const today = new Date().toISOString().split('T')[0];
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
}
