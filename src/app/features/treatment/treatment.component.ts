import { Component, OnInit, signal, computed } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TreatmentService } from '../../core/services/treatment.service';
import { MedicationsService } from '../../core/services/medications.service';
import { ChatNavigationService } from '../../core/services/chat-navigation.service';
import { ResearchService, ResearchSynthesis, SupplementInteraction } from '../../core/services/research.service';
import { ChecklistService } from '../../core/services/checklist.service';
import { LongitudinalService } from '../../core/services/longitudinal.service';
import { TreatmentTarget, TrendDirection, BiomarkerTimeline } from '../../core/models/longitudinal.model';
import { getEvidenceBadgeColor } from '../../shared/utils/evidence.utils';
import {
  TreatmentPlan,
  FinalPlan,
  FinalFindingTreated,
  PipelineStep,
  PIPELINE_STEPS,
  TIER_LABELS,
  TIER_COLORS,
  TIER_ICONS,
  TIER_DESCRIPTIONS,
  SAFETY_COLORS,
  SAFETY_LABELS,
  INTERACTION_SEVERITY_COLORS,
  IMPACT_COLORS,
  TreatmentItemStatus,
  ReviewProgress,
  ReviewItemStatus,
  DECLINE_REASONS,
  ITEM_TYPE_COLORS,
  ITEM_TYPE_ICONS,
  ITEM_TYPE_LABELS,
  REVIEW_STATUS_COLORS,
} from '../../core/models/treatment.model';

type PageState = 'loading' | 'no_report' | 'generate' | 'generating' | 'completed' | 'reviewing' | 'failed';

@Component({
  selector: 'app-treatment',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="space-y-6 animate-fade-in">

      <!-- ============================================ -->
      <!-- Header                                        -->
      <!-- ============================================ -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-xl font-bold font-display" style="color: var(--hg-text-primary);">Treatment Plan</h1>
          <p class="text-xs sm:text-sm mt-0.5" style="color: var(--hg-text-secondary);">
            @if (pageState() === 'completed') {
              AI-powered treatment plan with safety review
            } @else if (pageState() === 'reviewing') {
              Review and customize your treatment recommendations
            } @else if (pageState() === 'generating') {
              Generating your personalized treatment plan...
            } @else {
              Create a personalized treatment plan from your diagnosis
            }
          </p>
        </div>
        @if (pageState() === 'completed') {
          <div class="flex items-center gap-3 w-full sm:w-auto shrink-0 flex-wrap">
            <!-- Plan History Dropdown -->
            @if (planHistory().length > 1) {
              <select
                class="form-input text-[10px] py-1 px-2 pr-6 !w-auto"
                [value]="plan()?.id ?? ''"
                (change)="switchPlan($event)"
              >
                @for (ph of planHistory(); track ph.id) {
                  <option [value]="ph.id">
                    {{ formatPlanDate(ph.created_at) }} · {{ ph.total_findings_treated }} findings {{ ph.id === planHistory()[0].id ? '(Latest)' : '' }}
                  </option>
                }
              </select>
            }
            <button
              (click)="enterReviewMode()"
              class="btn-ghost btn-sm flex items-center gap-1"
            >
              <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4"/>
              </svg>
              Review Plan
            </button>
            <button
              (click)="regeneratePlan()"
              [disabled]="isGenerating()"
              class="btn-secondary btn-sm flex items-center gap-1"
            >
              <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
              </svg>
              Regenerate
            </button>
            <a
              routerLink="/export"
              class="btn-ghost btn-sm flex items-center gap-1"
            >
              <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
              </svg>
              Export PDF
            </a>
          </div>
        }
      </div>

      <!-- ============================================ -->
      <!-- Loading State                                 -->
      <!-- ============================================ -->
      @if (pageState() === 'loading') {
        <div class="space-y-4">
          @for (i of [1,2,3]; track i) {
            <div class="skeleton-card card card-p-md">
              <div class="flex items-start gap-4">
                <div class="w-10 h-10 bg-[var(--hg-bg-tertiary)] rounded-lg animate-pulse"></div>
                <div class="flex-1 space-y-2">
                  <div class="skeleton-text h-4 w-48 rounded animate-pulse"></div>
                  <div class="skeleton-text h-3 w-full rounded animate-pulse"></div>
                </div>
              </div>
            </div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- No Report — Go to Diagnosis CTA               -->
      <!-- ============================================ -->
      @else if (pageState() === 'no_report') {
        <div class="card card-p-lg empty-state">
          <div class="empty-state-icon icon-container-lg bg-[var(--hg-brand-bg)] mx-auto mb-4">
            <svg class="w-7 h-7" style="color: var(--hg-brand);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
            </svg>
          </div>
          <h2 class="empty-state-title font-display" style="color: var(--hg-text-primary);">No Diagnostic Report Found</h2>
          <p class="empty-state-desc max-w-md mx-auto">
            You need a completed diagnostic analysis before generating a treatment plan. Upload your lab reports and run the diagnostic analysis first.
          </p>
          <button class="btn-primary btn-md" (click)="router.navigate(['/diagnosis'])">
            Go to Diagnosis
          </button>
        </div>
      }

      <!-- ============================================ -->
      <!-- Generate Prompt                               -->
      <!-- ============================================ -->
      @else if (pageState() === 'generate') {
        <div class="card card-p-lg bg-[var(--hg-brand-bg)] border-[var(--hg-border-light)]">
          <div class="flex flex-col items-center text-center max-w-lg mx-auto">
            <div class="icon-container-lg bg-[var(--hg-bg-secondary)] shadow-sm mb-4">
              <span class="text-2xl">🩺</span>
            </div>
            <h2 class="text-lg font-bold font-display mb-2" style="color: var(--hg-text-primary);">Generate Your Treatment Plan</h2>
            <p class="text-sm leading-relaxed mb-6" style="color: var(--hg-text-secondary);">
              Our AI treatment board will analyze your diagnostic findings and create a personalized plan with lifestyle changes, supplements, safety reviews, and follow-up schedules.
            </p>
            <div class="grid grid-cols-2 gap-3 w-full mb-6">
              @for (step of pipelineSteps(); track step.key) {
                <div class="flex items-center gap-2 text-left bg-[var(--hg-bg-secondary)]/70 rounded-lg p-2.5">
                  <span class="text-base">{{ step.icon }}</span>
                  <div>
                    <div class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ step.label }}</div>
                    <div class="text-[10px]" style="color: var(--hg-text-secondary);">{{ step.description }}</div>
                  </div>
                </div>
              }
            </div>
            <button
              class="btn-primary w-full sm:w-auto px-8 py-2.5 text-sm font-semibold flex items-center justify-center gap-2"
              (click)="startGeneration()"
            >
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/>
              </svg>
              Generate Treatment Plan
            </button>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- Generating — Pipeline Progress                -->
      <!-- ============================================ -->
      @else if (pageState() === 'generating') {
        <div class="card card-p-lg">
          <div class="flex items-center gap-3 mb-6">
            <div class="w-8 h-8 border-3 border-[var(--hg-brand)] border-t-transparent rounded-full animate-spin"></div>
            <div>
              <h2 class="text-sm font-bold" style="color: var(--hg-text-primary);">Generating Treatment Plan</h2>
              <p class="text-xs" style="color: var(--hg-text-secondary);">This may take 2-4 minutes. Please don't close this page.</p>
            </div>
          </div>
          <div class="space-y-3">
            @for (step of pipelineSteps(); track step.key) {
              <div class="flex items-center gap-3 p-3 rounded-lg transition-all duration-300"
                [class]="step.status === 'running' ? 'bg-primary-50 border border-primary-200' :
                         step.status === 'completed' ? 'bg-green-50 border border-green-200' :
                         step.status === 'failed' ? 'bg-red-50 border border-red-200' :
                         'bg-gray-50 border border-gray-100'">
                <!-- Status icon -->
                <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0"
                  [class]="step.status === 'running' ? 'bg-primary-100' :
                           step.status === 'completed' ? 'bg-green-100' :
                           step.status === 'failed' ? 'bg-red-100' : 'bg-gray-100'">
                  @if (step.status === 'running') {
                    <div class="w-4 h-4 border-2 border-primary-500 border-t-transparent rounded-full animate-spin"></div>
                  } @else if (step.status === 'completed') {
                    <svg class="w-4 h-4 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
                    </svg>
                  } @else if (step.status === 'failed') {
                    <svg class="w-4 h-4 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  } @else {
                    <span class="text-sm">{{ step.icon }}</span>
                  }
                </div>
                <!-- Step info -->
                <div class="flex-1 min-w-0">
                  <div class="text-xs font-semibold"
                    [class]="step.status === 'running' ? 'text-primary-800' :
                             step.status === 'completed' ? 'text-green-800' :
                             step.status === 'failed' ? 'text-red-800' : 'text-gray-500'">
                    {{ step.label }}
                  </div>
                  <div class="text-[10px]"
                    [class]="step.status === 'failed' ? 'text-red-600' : 'text-gray-400'">
                    @if (step.status === 'failed' && step.error) {
                      {{ step.error }}
                    } @else {
                      {{ step.description }}
                    }
                  </div>
                </div>
                <!-- Step number -->
                <span class="text-[10px] font-mono shrink-0"
                  [class]="step.status === 'completed' ? 'text-green-500' : 'text-gray-300'">
                  STEP {{ pipelineSteps().indexOf(step) + 1 }}/4
                </span>
              </div>
            }
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- Reviewing — Treatment Negotiation              -->
      <!-- ============================================ -->
      @else if (pageState() === 'reviewing') {

        <!-- Review Header + Progress -->
        <div class="card card-p-md">
          <div class="section-header mb-4">
            <div>
              <h2 class="section-header-title" style="color: var(--hg-text-primary);">Review Your Treatment Plan</h2>
              <p class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">Accept, question, or decline each recommendation</p>
            </div>
            <div class="flex items-center gap-2">
              @if (reviewProgress().pending > 0) {
                <button
                  (click)="acceptAll()"
                  class="btn-ghost btn-sm"
                >
                  Skip — Accept All
                </button>
              }
              <button
                (click)="pageState.set('completed')"
                class="btn-ghost btn-sm"
              >
                Back to Plan
              </button>
            </div>
          </div>
          <!-- Progress Bar -->
          <div class="flex items-center gap-3">
            <div class="flex-1 h-2 bg-[var(--hg-bg-tertiary)] rounded-full overflow-hidden">
              <div class="h-full bg-gradient-to-r from-green-400 to-green-500 rounded-full transition-all duration-500"
                [style.width.%]="reviewProgress().total > 0 ? ((reviewProgress().total - reviewProgress().pending) / reviewProgress().total * 100) : 0"></div>
            </div>
            <span class="text-[10px] font-medium shrink-0" style="color: var(--hg-text-secondary);">
              {{ reviewProgress().total - reviewProgress().pending }}/{{ reviewProgress().total }} reviewed
            </span>
          </div>
          <!-- Stats -->
          <div class="flex items-center gap-4 mt-3 text-[10px]">
            @if (reviewProgress().accepted > 0) {
              <span class="text-green-600">{{ reviewProgress().accepted }} accepted</span>
            }
            @if (reviewProgress().alternativeSelected > 0) {
              <span class="text-purple-600">{{ reviewProgress().alternativeSelected }} alternatives</span>
            }
            @if (reviewProgress().declined > 0) {
              <span class="text-red-500">{{ reviewProgress().declined }} declined</span>
            }
            @if (reviewProgress().escalated > 0) {
              <span class="text-amber-600">{{ reviewProgress().escalated }} escalated</span>
            }
          </div>
        </div>

        <!-- Review Finding Cards -->
        @for (group of getReviewItemsByFinding(); track group.finding) {
          <div class="card overflow-hidden">
            <!-- Finding Header -->
            <div class="p-4 flex items-center gap-3 cursor-pointer" (click)="toggleReviewFinding(group.finding)">
              <div class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-base"
                [class]="getTierBgClass(group.tier)">
                {{ getTierIcon(group.tier) }}
              </div>
              <div class="flex-1 min-w-0">
                <div class="flex items-center gap-2">
                  <h4 class="text-sm font-bold" style="color: var(--hg-text-primary);">{{ group.finding }}</h4>
                  <span class="text-[10px] px-1.5 py-0.5 rounded-full font-medium border" [class]="getTierBadgeClass(group.tier)">
                    {{ getTierLabel(group.tier) }}
                  </span>
                </div>
                <div class="text-[10px] mt-0.5" style="color: var(--hg-text-tertiary);">
                  {{ getGroupReviewedCount(group.items) }}/{{ group.items.length }} items reviewed
                </div>
              </div>
              <svg class="w-4 h-4 shrink-0 transition-transform duration-200" style="color: var(--hg-text-tertiary);"
                [class.rotate-180]="expandedReviewFinding() === group.finding"
                fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>
              </svg>
            </div>

            <!-- Expanded Items -->
            @if (expandedReviewFinding() === group.finding) {
              <div class="border-t border-[var(--hg-border-light)] divide-y divide-[var(--hg-border-subtle)]">
                @for (item of group.items; track item.item_key) {
                  <div class="p-3 space-y-2">
                    <!-- Item Row -->
                    <div class="flex items-start gap-2">
                      <!-- Type badge -->
                      <span class="text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0 mt-0.5"
                        [class]="getItemTypeColor(item.item_type)">
                        {{ getItemTypeIcon(item.item_type) }} {{ getItemTypeLabel(item.item_type) }}
                      </span>
                      <!-- Item details -->
                      <div class="flex-1 min-w-0">
                        <div class="text-xs font-semibold" style="color: var(--hg-text-primary);">
                          {{ item.original_recommendation?.action || item.original_recommendation?.name || 'Recommendation' }}
                        </div>
                        @if (item.item_type === 'lifestyle') {
                          <div class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">{{ item.original_recommendation?.why }}</div>
                          @if (item.original_recommendation?.frequency) {
                            <span class="text-[10px] text-green-600">{{ item.original_recommendation.frequency }}</span>
                          }
                        } @else {
                          <div class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">
                            {{ item.original_recommendation?.dosage }} · {{ item.original_recommendation?.timing }}
                          </div>
                          @if (item.original_recommendation?.approx_monthly_cost || item.original_recommendation?.monthly_cost) {
                            <span class="text-[10px]" style="color: var(--hg-text-tertiary);">{{ item.original_recommendation.approx_monthly_cost || item.original_recommendation.monthly_cost }}</span>
                          }
                        }
                        <!-- Status badge for already-reviewed items -->
                        @if (item.status !== 'pending') {
                          <div class="mt-1">
                            <span class="text-[10px] px-1.5 py-0.5 rounded-full font-medium"
                              [class]="getReviewStatusColor(item.status)">
                              {{ item.status === 'accepted' ? '✓ Accepted' : item.status === 'declined' ? '✗ Declined' : item.status === 'alternative_selected' ? '↔ Alternative' : item.status === 'escalated' ? '↑ Escalated' : item.status }}
                            </span>
                            @if (item.status === 'alternative_selected' && item.selected_alternative) {
                              <span class="text-[10px] text-purple-600 ml-1">→ {{ item.selected_alternative.action || item.selected_alternative.name }}</span>
                            }
                          </div>
                        }
                      </div>
                      <!-- Action buttons -->
                      <div class="flex items-center gap-1 shrink-0">
                        @if (item.status === 'pending') {
                          <button (click)="onItemAccept(item)"
                            class="w-7 h-7 rounded-lg bg-green-50 text-green-600 hover:bg-green-100 flex items-center justify-center transition-colors"
                            title="Accept">
                            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                              <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
                            </svg>
                          </button>
                        }
                        <button (click)="openQA(item)"
                          class="w-7 h-7 rounded-lg bg-blue-50 text-blue-600 hover:bg-blue-100 flex items-center justify-center transition-colors"
                          [class.ring-2]="activeQAItemKey() === item.item_key"
                          [class.ring-blue-300]="activeQAItemKey() === item.item_key"
                          title="Ask Dr. Arjun">
                          <span class="text-xs font-bold">?</span>
                        </button>
                        @if (item.status === 'pending') {
                          <button (click)="onItemDecline(item)"
                            class="w-7 h-7 rounded-lg bg-red-50 text-red-500 hover:bg-red-100 flex items-center justify-center transition-colors"
                            title="Decline">
                            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                            </svg>
                          </button>
                        }
                      </div>
                    </div>

                    <!-- Decline Reason Picker (shown when declining) -->
                    @if (decliningItem() === item.item_key) {
                      <div class="ml-8 p-3 bg-red-50 rounded-lg border border-red-100 animate-fade-in">
                        <p class="text-[10px] font-semibold text-red-700 mb-2">Why are you declining this?</p>
                        <div class="flex flex-wrap gap-1.5">
                          @for (reason of declineReasons; track reason.value) {
                            <button
                              (click)="confirmDecline(item, reason.value)"
                              class="text-[10px] px-2.5 py-1 rounded-full border border-red-200 text-red-600 hover:bg-red-100 transition-colors"
                            >
                              {{ reason.label }}
                            </button>
                          }
                        </div>
                      </div>
                    }

                    <!-- Alternatives Panel (shown after decline) -->
                    @if (item.status === 'declined') {
                      <div class="ml-8 space-y-2 animate-fade-in">
                        @if (item.item_type === 'lifestyle') {
                          <!-- Pre-generated lifestyle alternatives -->
                          @if (getLifestyleAlternatives(item).length > 0) {
                            <p class="text-[10px] font-semibold" style="color: var(--hg-text-secondary);">Try one of these instead:</p>
                            @for (alt of getLifestyleAlternatives(item); track alt.action) {
                              <div class="flex items-start gap-2 p-2.5 bg-purple-50 rounded-lg border border-purple-100">
                                <div class="flex-1 min-w-0">
                                  <div class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ alt.action }}</div>
                                  <div class="text-[10px]" style="color: var(--hg-text-secondary);">{{ alt.why }}</div>
                                </div>
                                <button (click)="onSelectAlternative(item, alt)"
                                  class="shrink-0 text-[10px] px-2 py-1 rounded-md bg-purple-100 text-purple-700 hover:bg-purple-200 font-medium transition-colors">
                                  Select
                                </button>
                              </div>
                            }
                          }
                          <!-- Escalation Card (check if all lifestyle items for this finding are declined) -->
                          @if (shouldShowEscalation(item)) {
                            <div class="p-3 bg-amber-50 rounded-lg border border-amber-200 mt-2">
                              <p class="text-[10px] font-semibold text-amber-800 mb-1">Since lifestyle changes aren't feasible, consider a supplement:</p>
                              @if (getEscalationSupplement(item); as escSupp) {
                                <div class="flex items-start gap-2">
                                  <div class="flex-1 min-w-0">
                                    <div class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ escSupp.name }}</div>
                                    <div class="text-[10px]" style="color: var(--hg-text-secondary);">{{ escSupp.dosage }} · {{ escSupp.timing }}</div>
                                    @if (escSupp.approx_monthly_cost) {
                                      <span class="text-[10px]" style="color: var(--hg-text-tertiary);">{{ escSupp.approx_monthly_cost }}</span>
                                    }
                                  </div>
                                  <div class="flex gap-1 shrink-0">
                                    <button (click)="onAcceptEscalation(item, escSupp)"
                                      class="text-[10px] px-2 py-1 rounded-md bg-amber-100 text-amber-700 hover:bg-amber-200 font-medium transition-colors">
                                      Accept
                                    </button>
                                    <button (click)="onSkipEscalation(item)"
                                      class="text-[10px] px-2 py-1 rounded-md bg-[var(--hg-bg-tertiary)] hover:opacity-80 font-medium transition-colors" style="color: var(--hg-text-secondary);">
                                      Skip
                                    </button>
                                  </div>
                                </div>
                              }
                            </div>
                          }
                        } @else {
                          <!-- On-demand supplement/medication alternatives -->
                          @if (alternativesCache().has(item.item_key)) {
                            <p class="text-[10px] font-semibold" style="color: var(--hg-text-secondary);">Alternatives:</p>
                            @for (alt of alternativesCache().get(item.item_key) ?? []; track alt.name) {
                              <div class="flex items-start gap-2 p-2.5 bg-purple-50 rounded-lg border border-purple-100">
                                <div class="flex-1 min-w-0">
                                  <div class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ alt.name }}</div>
                                  <div class="text-[10px]" style="color: var(--hg-text-secondary);">{{ alt.dosage }} · {{ alt.timing }}</div>
                                  @if (alt.approx_monthly_cost) {
                                    <span class="text-[10px]" style="color: var(--hg-text-tertiary);">{{ alt.approx_monthly_cost }}</span>
                                  }
                                </div>
                                <button (click)="onSelectAlternative(item, alt)"
                                  class="shrink-0 text-[10px] px-2 py-1 rounded-md bg-purple-100 text-purple-700 hover:bg-purple-200 font-medium transition-colors">
                                  Select
                                </button>
                              </div>
                            }
                          } @else if (loadingAlternatives() === item.item_key) {
                            <div class="flex items-center gap-2 p-3 bg-[var(--hg-bg-primary)] rounded-lg">
                              <div class="w-4 h-4 border-2 border-[var(--hg-brand)] border-t-transparent rounded-full animate-spin"></div>
                              <span class="text-[10px]" style="color: var(--hg-text-secondary);">Generating alternatives...</span>
                            </div>
                          }
                        }
                      </div>
                    }

                    <!-- Inline Q&A Chat Panel -->
                    @if (activeQAItemKey() === item.item_key) {
                      <div class="ml-8 mt-2 border border-blue-200 rounded-xl overflow-hidden animate-fade-in">
                        <!-- Chat header -->
                        <div class="px-3 py-2 bg-blue-50 flex items-center justify-between">
                          <div class="flex items-center gap-2">
                            <span class="text-sm">🩺</span>
                            <span class="text-[10px] font-bold text-blue-800">Ask Dr. Arjun</span>
                            <span class="text-[10px] text-blue-500">about this recommendation</span>
                          </div>
                          <div class="flex items-center gap-2">
                            <button (click)="researchQAItem(item); $event.stopPropagation()"
                              [disabled]="researchingItem() !== null"
                              class="text-[10px] px-2 py-0.5 bg-white text-blue-700 border border-blue-200 rounded font-medium hover:bg-blue-50 transition-colors disabled:opacity-40">
                              📊 Research
                            </button>
                            <button (click)="closeQA()" class="text-sm leading-none" style="color: var(--hg-text-tertiary);">&times;</button>
                          </div>
                        </div>
                        <!-- Messages -->
                        <div class="p-3 max-h-[250px] overflow-y-auto space-y-2 bg-[var(--hg-bg-primary)]" [attr.data-qa-key]="item.item_key">
                          @for (msg of qaMessages().get(item.item_key) ?? []; track $index) {
                            <div class="flex" [class.justify-end]="msg.role === 'user'">
                              <div class="max-w-[85%] px-3 py-2 rounded-xl text-xs leading-relaxed whitespace-pre-line"
                                [class]="msg.role === 'user' ? 'bg-blue-500 text-white rounded-br-sm' : 'bg-white text-gray-800 border border-gray-100 rounded-bl-sm shadow-sm'">
                                {{ msg.content }}
                              </div>
                            </div>
                          }
                          @if (qaLoading().has(item.item_key)) {
                            <div class="flex">
                              <div class="bg-[var(--hg-bg-secondary)] border border-[var(--hg-border-light)] rounded-xl rounded-bl-sm px-3 py-2 shadow-sm">
                                <div class="flex items-center gap-1.5">
                                  <div class="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce"></div>
                                  <div class="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce" style="animation-delay:0.15s"></div>
                                  <div class="w-1.5 h-1.5 bg-blue-400 rounded-full animate-bounce" style="animation-delay:0.3s"></div>
                                </div>
                              </div>
                            </div>
                          }
                        </div>
                        <!-- Input -->
                        <div class="px-3 py-2 border-t border-[var(--hg-border-light)] bg-[var(--hg-bg-secondary)] flex gap-2">
                          <input type="text"
                            [value]="getQAInput(item.item_key)"
                            (input)="setQAInput(item.item_key, $any($event.target).value)"
                            (keydown.enter)="sendQAMessage(item.item_key)"
                            placeholder="Ask about this recommendation..."
                            class="form-input flex-1 text-xs"
                            [disabled]="qaLoading().has(item.item_key)">
                          <button (click)="sendQAMessage(item.item_key)"
                            [disabled]="qaLoading().has(item.item_key) || !getQAInput(item.item_key)?.trim()"
                            class="btn-primary btn-sm disabled:opacity-40">
                            Send
                          </button>
                        </div>
                      </div>
                    }
                  </div>
                }
              </div>
            }
          </div>
        }

        <!-- Finalize Section -->
        @if (reviewProgress().pending === 0 && reviewProgress().total > 0) {
          <div class="card card-p-md bg-gradient-to-r from-green-50 to-emerald-50 border-green-200">
            <div class="flex items-center justify-between">
              <div>
                <h3 class="text-sm font-bold font-display text-green-800">All Items Reviewed!</h3>
                <p class="text-[10px] text-green-600 mt-0.5">
                  {{ reviewProgress().accepted }} accepted · {{ reviewProgress().alternativeSelected }} alternatives · {{ reviewProgress().declined }} declined
                  @if (reviewProgress().escalated > 0) { · {{ reviewProgress().escalated }} escalated }
                </p>
              </div>
              <button
                (click)="finalize()"
                [disabled]="isFinalizing()"
                class="btn-primary btn-md flex items-center gap-2"
              >
                @if (isFinalizing()) {
                  <div class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                  Finalizing...
                } @else {
                  Finalize Plan
                }
              </button>
            </div>
          </div>
        }
      }

      <!-- ============================================ -->
      <!-- Failed State                                  -->
      <!-- ============================================ -->
      @else if (pageState() === 'failed') {
        <div class="card card-p-lg border-red-200 bg-red-50">
          <div class="flex items-start gap-3">
            <div class="icon-container bg-red-100 shrink-0">
              <svg class="w-5 h-5 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"/>
              </svg>
            </div>
            <div class="flex-1">
              <h3 class="text-sm font-bold text-red-800">Treatment Plan Generation Failed</h3>
              <p class="text-xs text-red-600 mt-1">{{ errorMessage() }}</p>
              <button class="btn-primary btn-sm mt-3" (click)="startGeneration()">
                Try Again
              </button>
            </div>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- Completed — Full Treatment Plan Display       -->
      <!-- ============================================ -->
      @else if (pageState() === 'completed' && finalPlan()) {

        <!-- ========== Section 1: Header Stats ========== -->
        <div class="card card-p-md">
          <div class="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <!-- Health Score Current -->
            <div class="text-center">
              <div class="text-2xl font-bold font-display" style="color: var(--hg-brand);">{{ finalPlan()!.health_score_projection.current }}</div>
              <div class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">Current Score</div>
            </div>
            <!-- Health Score 3m -->
            <div class="text-center">
              <div class="text-2xl font-bold font-display text-green-600">{{ finalPlan()!.health_score_projection.projected_3_months }}</div>
              <div class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">3-Month Target</div>
            </div>
            <!-- Health Score 6m -->
            <div class="text-center">
              <div class="text-2xl font-bold font-display text-green-700">{{ finalPlan()!.health_score_projection.projected_6_months }}</div>
              <div class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">6-Month Target</div>
            </div>
            <!-- Monthly Cost -->
            <div class="text-center">
              <div class="text-2xl font-bold font-display text-amber-600">{{ finalPlan()!.total_monthly_supplement_cost }}</div>
              <div class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">Monthly Cost</div>
            </div>
          </div>
          <!-- Progress Bar -->
          <div class="mt-4 relative">
            <div class="progress-bar h-2 bg-[var(--hg-bg-tertiary)] rounded-full overflow-hidden">
              <div class="h-full bg-gradient-to-r from-[var(--hg-brand)] to-green-500 rounded-full transition-all duration-1000"
                [style.width.%]="finalPlan()!.health_score_projection.current"></div>
            </div>
            <div class="flex justify-between mt-1">
              <span class="text-[10px]" style="color: var(--hg-text-tertiary);">0</span>
              <span class="text-[10px]" style="color: var(--hg-text-tertiary);">100</span>
            </div>
          </div>
        </div>

        <!-- ========== Data Change Banner (Part D) ========== -->
        @if (dataChangedSincePlan()) {
          <div class="bg-amber-50 border border-amber-200 border-l-4 border-l-amber-500 rounded-lg p-3">
            <div class="font-semibold text-sm text-amber-800 mb-1">
              ⚠️ Your health data has changed since this plan was created
            </div>
            <div class="text-xs text-amber-700">
              @for (change of changeDetails(); track change) {
                <div>• {{ change }}</div>
              }
            </div>
            <button (click)="regenerateFromLatest()"
              [disabled]="isRegenerating()"
              class="mt-2 px-3 py-1.5 bg-amber-500 text-white text-xs font-medium rounded-lg hover:bg-amber-600 transition-colors disabled:opacity-50">
              {{ isRegenerating() ? '🔄 Regenerating...' : '🔄 Regenerate Treatment Plan' }}
            </button>
          </div>
        }

        <!-- ========== Currently Taking (Part B) ========== -->
        @if (currentMedications().length > 0) {
          <div class="card card-p-md bg-sky-50 border border-sky-200">
            <div class="section-header cursor-pointer" (click)="toggleCurrentMeds()">
              <span class="font-semibold text-sm text-sky-800">
                💊 Currently Taking ({{ currentMedications().length }} items)
              </span>
              <span class="text-xs" style="color: var(--hg-text-tertiary);">{{ showCurrentMeds() ? '▲' : '▼' }}</span>
            </div>
            @if (showCurrentMeds()) {
              <div class="mt-3 flex flex-col gap-1.5">
                @for (med of currentMedications(); track med.id) {
                  <div class="flex items-center gap-2 text-xs">
                    <span>{{ med.medicines?.medication_type === 'supplement' ? '💚' : '💊' }}</span>
                    <span class="font-medium" style="color: var(--hg-text-primary);">{{ med.medicines?.brand_name || med.medication_name }}</span>
                    @if (med.dosage) {
                      <span style="color: var(--hg-text-secondary);">— {{ med.dosage }}</span>
                    }
                    @if (med.frequency) {
                      <span style="color: var(--hg-text-tertiary);">({{ med.frequency }})</span>
                    }
                  </div>
                }
              </div>
              <div class="mt-2 text-[11px]" style="color: var(--hg-text-tertiary);">
                ℹ️ The AI treatment engine accounts for these when making new recommendations.
              </div>
            }
          </div>
        }

        <!-- ========== Evidence Validation ========== -->
        <div class="card card-p-md">
          @if (planValidation()) {
            <div class="section-header mb-3">
              <span class="section-header-title">🔬 Evidence Validation</span>
              <span class="text-[10px]" style="color: var(--hg-text-tertiary);">{{ planValidation()!.total_items }} items checked</span>
            </div>
            <!-- Evidence bar -->
            <div class="flex gap-0.5 mb-3 h-1.5 rounded-full overflow-hidden">
              @if (planValidation()!.strong_evidence) {
                <div [style.flex]="planValidation()!.strong_evidence" class="bg-green-500" title="Strong evidence"></div>
              }
              @if (planValidation()!.moderate_evidence) {
                <div [style.flex]="planValidation()!.moderate_evidence" class="bg-blue-500" title="Moderate evidence"></div>
              }
              @if (planValidation()!.weak_evidence) {
                <div [style.flex]="planValidation()!.weak_evidence" class="bg-yellow-400" title="Weak/emerging evidence"></div>
              }
            </div>
            <div class="flex gap-4 text-[10px] mb-3">
              <span class="text-green-600">🟢 {{ planValidation()!.strong_evidence }} strong</span>
              <span class="text-blue-600">🔵 {{ planValidation()!.moderate_evidence }} moderate</span>
              <span class="text-yellow-600">🟡 {{ planValidation()!.weak_evidence }} emerging/weak</span>
            </div>
            <!-- Per-item evidence badges -->
            @for (item of planValidation()!.items; track item.name + item.finding) {
              <div class="flex justify-between items-center py-1.5 border-b border-[var(--hg-border-subtle)] last:border-b-0">
                <div>
                  <span class="text-xs" style="color: var(--hg-text-primary);">{{ item.name }}</span>
                  <span class="text-[10px] ml-1.5" style="color: var(--hg-text-tertiary);">for {{ item.finding }}</span>
                </div>
                <span class="text-[9px] px-1.5 py-0.5 rounded-full font-semibold"
                  [style.background]="getEvidenceBadgeColor(item.evidence?.evidence_strength) + '20'"
                  [style.color]="getEvidenceBadgeColor(item.evidence?.evidence_strength)">
                  {{ item.evidence?.evidence_strength || 'unknown' }} ({{ item.evidence?.evidence_score || '?' }}/10)
                </span>
              </div>
            }
            <!-- Interaction warnings -->
            @if (planValidation()!.interactions?.length) {
              <div class="mt-3 p-2.5 bg-amber-50 rounded-lg">
                <p class="text-[10px] font-bold text-amber-800 mb-1.5">⚠️ Known Interactions ({{ planValidation()!.interactions.length }})</p>
                @for (group of planValidation()!.interactions; track group.supplement) {
                  @for (interaction of group.interactions; track interaction.id) {
                    <div class="py-1 text-[10px] border-b border-amber-100 last:border-b-0">
                      <span [class]="interaction.interaction_type === 'conflict' ? 'text-red-600' : interaction.interaction_type === 'synergy' ? 'text-green-600' : 'text-amber-700'">
                        {{ interaction.interaction_type === 'synergy' ? '✅' : interaction.interaction_type === 'conflict' ? '❌' : '⏰' }}
                      </span>
                      {{ interaction.item_a }} + {{ interaction.item_b }}: {{ interaction.recommendation }}
                    </div>
                  }
                }
              </div>
            }
          } @else {
            <div class="section-header">
              <div>
                <span class="section-header-title">🔬 Evidence Validation</span>
                <p class="text-[10px] mt-0.5" style="color: var(--hg-text-tertiary);">Check if each recommendation is backed by current research</p>
              </div>
              <button (click)="validatePlan()" [disabled]="validatingPlan()"
                class="btn-primary btn-sm disabled:opacity-50">
                @if (validatingPlan()) {
                  <span class="inline-flex items-center gap-1.5">
                    <span class="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin inline-block"></span>
                    Validating...
                  </span>
                } @else {
                  🔬 Validate Plan
                }
              </button>
            </div>
          }
        </div>

        <!-- ========== Overall Summary ========== -->
        <div class="card card-p-md">
          <h3 class="section-header-title text-xs uppercase tracking-wider mb-3">Summary</h3>
          <p class="text-sm leading-relaxed whitespace-pre-line" style="color: var(--hg-text-primary);">{{ finalPlan()!.overall_summary }}</p>
        </div>

        <!-- ========== Section 2: Finding Cards ========== -->
        <div>
          <h3 class="section-header-title text-xs uppercase tracking-wider mb-3 px-1">
            Findings & Treatment ({{ finalPlan()!.findings_treated.length }})
          </h3>
          <div class="space-y-4">
            @for (finding of finalPlan()!.findings_treated; track finding.finding) {
              <div class="card overflow-hidden">
                <!-- Finding Header -->
                <div class="p-4 flex items-start gap-3 cursor-pointer" (click)="toggleFinding(finding.finding)">
                  <div class="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 text-lg"
                    [class]="getTierBgClass(finding.tier)">
                    {{ getTierIcon(finding.tier) }}
                  </div>
                  <div class="flex-1 min-w-0">
                    <div class="flex items-center gap-2 flex-wrap">
                      <h4 class="text-sm font-bold" style="color: var(--hg-text-primary);">{{ finding.finding }}</h4>
                      <span class="text-[10px] px-1.5 py-0.5 rounded-full font-medium border"
                        [class]="getTierBadgeClass(finding.tier)">
                        {{ getTierLabel(finding.tier) }}
                      </span>
                    </div>
                    <div class="flex items-center gap-3 mt-1 text-[10px] flex-wrap" style="color: var(--hg-text-secondary);">
                      <span>{{ finding.current_value }} → {{ finding.target_value }}</span>
                      <span>·</span>
                      <span>{{ finding.expected_timeline }}</span>
                      @if (getBiomarkerTrendForFinding(finding.finding); as trendInfo) {
                        <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium"
                          [class]="trendInfo.trend === 'improving' ? 'bg-green-50 text-green-700' : trendInfo.trend === 'worsening' ? 'bg-red-50 text-red-700' : 'bg-gray-50 text-gray-500'">
                          {{ trendInfo.trend === 'improving' ? '↓' : trendInfo.trend === 'worsening' ? '↑' : '→' }}
                          {{ trendInfo.changePct > 0 ? '+' : '' }}{{ trendInfo.changePct }}%
                        </span>
                      }
                      @if (findingHasTarget(finding.finding)) {
                        @if (getTargetForFinding(finding.finding); as target) {
                          @if (target.latest_value != null && target.latest_value !== target.baseline_value) {
                            <span class="text-[9px] font-medium"
                              [class]="(target.progress_pct ?? 0) >= 75 ? 'text-green-600' : (target.progress_pct ?? 0) >= 25 ? 'text-amber-600' : 'text-red-600'">
                              🎯 {{ target.progress_pct ?? 0 }}% progress
                            </span>
                          }
                        }
                      }
                    </div>
                  </div>
                  <svg class="w-4 h-4 shrink-0 transition-transform duration-200" style="color: var(--hg-text-tertiary);"
                    [class.rotate-180]="expandedFinding() === finding.finding"
                    fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>
                  </svg>
                </div>

                <!-- Expanded Detail -->
                @if (expandedFinding() === finding.finding) {
                  <div class="border-t border-[var(--hg-border-light)] p-4 space-y-4 animate-fade-in">

                    <!-- Lifestyle Changes -->
                    @if (finding.lifestyle.length > 0) {
                      <div>
                        <h5 class="section-header-title text-[10px] uppercase tracking-wider mb-2">🏃 Lifestyle Changes</h5>
                        <div class="space-y-2">
                          @for (action of finding.lifestyle; track action.action) {
                            <div class="list-item flex items-start gap-2 p-2.5 bg-green-50 rounded-lg">
                              <span class="text-xs font-bold shrink-0 mt-0.5"
                                [class]="getImpactColor(action.impact)">
                                {{ action.impact === 'high' ? '▲' : action.impact === 'medium' ? '►' : '▼' }}
                              </span>
                              <div class="flex-1 min-w-0">
                                <div class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ action.action }}</div>
                                <div class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">{{ action.why }}</div>
                                @if (action.frequency) {
                                  <span class="text-[10px] text-green-600 font-medium">{{ action.frequency }}</span>
                                }
                              </div>
                            </div>
                          }
                        </div>
                      </div>
                    }

                    <!-- Supplements -->
                    @if (finding.supplements.length > 0) {
                      <div>
                        <h5 class="section-header-title text-[10px] uppercase tracking-wider mb-2">💊 Supplements</h5>
                        <div class="space-y-2">
                          @for (supp of finding.supplements; track supp.name) {
                            <div class="list-item p-2.5 bg-[var(--hg-brand-bg)] rounded-lg">
                              <div class="flex items-start gap-2">
                                <div class="flex-1 min-w-0">
                                  <div class="flex items-center gap-2 flex-wrap">
                                    <span class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ supp.name }}</span>
                                    @if (supp.generic && supp.generic !== supp.name) {
                                      <span class="text-[10px]" style="color: var(--hg-text-tertiary);">({{ supp.generic }})</span>
                                    }
                                  </div>
                                  <div class="text-[10px] mt-0.5" style="color: var(--hg-text-secondary);">
                                    {{ supp.dosage }} · {{ supp.timing }}
                                  </div>
                                  <div class="flex items-center gap-3 mt-1 text-[10px]" style="color: var(--hg-text-tertiary);">
                                    @if (supp.duration) {
                                      <span>⏱ {{ supp.duration }}</span>
                                    }
                                    @if (supp.monthly_cost) {
                                      <span>💰 {{ supp.monthly_cost }}</span>
                                    }
                                  </div>
                                </div>
                                <!-- Action buttons -->
                                <div class="flex flex-col gap-1 shrink-0">
                                  <button
                                    class="text-[10px] px-2 py-1 rounded-md transition-colors font-medium"
                                    [class]="addedSupplements().has(supp.name) ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700 hover:bg-blue-200'"
                                    [disabled]="addedSupplements().has(supp.name) || addingSupplementName() === supp.name"
                                    [class.opacity-50]="addedSupplements().has(supp.name) || addingSupplementName() === supp.name"
                                    (click)="addToMedications(supp, finding.finding); $event.stopPropagation()">
                                    @if (addedSupplements().has(supp.name)) {
                                      ✓ Added
                                    } @else if (addingSupplementName() === supp.name) {
                                      Adding...
                                    } @else {
                                      + Add to Meds
                                    }
                                  </button>
                                  <button
                                    class="text-[10px] px-2 py-1 rounded-md bg-[var(--hg-bg-tertiary)] hover:opacity-80 transition-colors font-medium disabled:opacity-50" style="color: var(--hg-brand);"
                                    [disabled]="researchingItem() === (supp.name + '-' + finding.finding)"
                                    (click)="researchTreatmentItem(supp, finding); $event.stopPropagation()">
                                    @if (researchingItem() === (supp.name + '-' + finding.finding)) {
                                      🔄 Checking...
                                    } @else {
                                      📊 Evidence
                                    }
                                  </button>
                                </div>
                              </div>
                              <!-- Inline evidence card -->
                              @if (itemResearchResults().has(supp.name + '-' + finding.finding)) {
                                <div class="mt-2 p-2.5 bg-[var(--hg-bg-secondary)] rounded-md border border-[var(--hg-border-light)]" (click)="$event.stopPropagation()">
                                  <div class="flex items-center gap-2 mb-1.5">
                                    <span class="text-[10px] font-bold" style="color: var(--hg-text-secondary);">📊 Evidence</span>
                                    <span class="text-[9px] px-1.5 py-0.5 rounded-full font-semibold"
                                      [style.background]="getEvidenceBadgeColor(itemResearchResults().get(supp.name + '-' + finding.finding)!.evidence_strength) + '20'"
                                      [style.color]="getEvidenceBadgeColor(itemResearchResults().get(supp.name + '-' + finding.finding)!.evidence_strength)">
                                      {{ itemResearchResults().get(supp.name + '-' + finding.finding)!.evidence_strength }}
                                      ({{ itemResearchResults().get(supp.name + '-' + finding.finding)!.evidence_score }}/10)
                                    </span>
                                  </div>
                                  <p class="text-[10px] leading-relaxed mb-1.5" style="color: var(--hg-text-primary);">
                                    {{ itemResearchResults().get(supp.name + '-' + finding.finding)!.summary }}
                                  </p>
                                  @if (itemResearchResults().get(supp.name + '-' + finding.finding)!.personalized_interpretation) {
                                    <p class="text-[10px] text-blue-700 mb-1.5">
                                      🎯 {{ itemResearchResults().get(supp.name + '-' + finding.finding)!.personalized_interpretation }}
                                    </p>
                                  }
                                  @if (itemResearchResults().get(supp.name + '-' + finding.finding)!.dosage_insights?.length) {
                                    <p class="text-[10px] mb-1" style="color: var(--hg-text-secondary);">
                                      💊 {{ itemResearchResults().get(supp.name + '-' + finding.finding)!.dosage_insights[0].dosage_range }}
                                      ({{ itemResearchResults().get(supp.name + '-' + finding.finding)!.dosage_insights[0].optimal_form }})
                                    </p>
                                  }
                                  <a [routerLink]="['/research']"
                                    [queryParams]="{ q: supp.name + ' ' + finding.finding }"
                                    class="section-header-action text-[10px] font-medium no-underline">
                                    Full research →
                                  </a>
                                </div>
                              }
                            </div>
                          }
                        </div>
                      </div>
                    }

                    <!-- Medications (Tier 3+) -->
                    @if (finding.medications && finding.medications.length > 0) {
                      <div>
                        <h5 class="section-header-title text-[10px] uppercase tracking-wider mb-2">🏥 Medications</h5>
                        <div class="p-3 bg-orange-50 rounded-lg border border-orange-200">
                          <div class="flex items-center gap-1.5 text-[10px] text-orange-700 font-semibold mb-2">
                            <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                              <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"/>
                            </svg>
                            Discuss with your doctor before starting
                          </div>
                          @for (med of finding.medications; track med.name) {
                            <div class="text-xs" style="color: var(--hg-text-primary);">
                              <span class="font-semibold">{{ med.name }}</span>
                              @if (med.generic) { ({{ med.generic }}) }
                              — {{ med.dosage }}, {{ med.timing }}
                            </div>
                          }
                        </div>
                      </div>
                    }

                    <!-- Safety Notes -->
                    @if (finding.safety_notes && finding.safety_notes.length > 0) {
                      <div class="flex items-start gap-2 p-2.5 bg-yellow-50 rounded-lg border border-yellow-200">
                        <span class="text-xs shrink-0">⚠️</span>
                        <div class="text-[10px] text-yellow-800">
                          @for (note of finding.safety_notes; track note) {
                            <div>{{ note }}</div>
                          }
                        </div>
                      </div>
                    }

                    <!-- Retest -->
                    @if (finding.retest) {
                      <div class="flex items-center gap-2 text-[10px]" style="color: var(--hg-text-secondary);">
                        <span>🔄</span>
                        <span>Retest {{ finding.retest.tests.join(', ') }} after {{ finding.retest.after_months }} months</span>
                      </div>
                    }

                  </div>
                }
              </div>
            }
          </div>
        </div>

        <!-- ========== Section 3: Daily Schedule ========== -->
        @if (finalPlan()!.unified_daily_schedule) {
          <div class="card card-p-md">
            <h3 class="section-header-title text-xs uppercase tracking-wider mb-4">⏰ Daily Supplement Schedule</h3>
            <div class="space-y-3">
              @for (slot of getScheduleSlots(); track slot.key) {
                @if (slot.items.length > 0) {
                  <div class="p-3 rounded-lg border border-[var(--hg-border-light)] bg-[var(--hg-bg-primary)]">
                    <div class="flex items-center gap-2 mb-2">
                      <span class="text-xs">{{ slot.icon }}</span>
                      <span class="text-[10px] font-bold uppercase" style="color: var(--hg-text-primary);">{{ slot.label }}</span>
                      <span class="text-[10px] ml-auto" style="color: var(--hg-text-tertiary);">{{ slot.time }}</span>
                    </div>
                    <div class="space-y-1.5">
                      @for (item of slot.items; track item.name) {
                        <div class="flex items-center gap-2 text-xs">
                          <span class="w-1.5 h-1.5 rounded-full bg-[var(--hg-brand)] shrink-0"></span>
                          <span class="font-medium" style="color: var(--hg-text-primary);">{{ item.name }}</span>
                          <span style="color: var(--hg-text-tertiary);">{{ item.dosage }}</span>
                          @if (item.note) {
                            <span class="text-[10px] ml-auto hidden sm:inline" style="color: var(--hg-text-tertiary);">{{ item.note }}</span>
                          }
                        </div>
                      }
                    </div>
                  </div>
                }
              }
            </div>
          </div>
        }

        <!-- ========== Section 4: Retest Timeline ========== -->
        @if (finalPlan()!.retest_schedule && finalPlan()!.retest_schedule.length > 0) {
          <div class="card card-p-md">
            <h3 class="section-header-title text-xs uppercase tracking-wider mb-3">🔄 Retest Schedule</h3>
            <div class="space-y-2">
              @for (retest of finalPlan()!.retest_schedule; track retest.test) {
                <div class="list-item flex items-center gap-3 p-2.5 bg-[var(--hg-bg-primary)] rounded-lg">
                  <div class="icon-container-sm bg-[var(--hg-brand-bg)] shrink-0">
                    <span class="text-xs">🧪</span>
                  </div>
                  <div class="flex-1 min-w-0">
                    <div class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ retest.test }}</div>
                    <div class="text-[10px]" style="color: var(--hg-text-secondary);">{{ retest.why }}</div>
                  </div>
                  <span class="badge badge-info text-[10px] shrink-0">
                    {{ retest.when }}
                  </span>
                </div>
              }
            </div>
          </div>
        }

        <!-- ========== Section 4B: Treatment Progress ========== -->
        @if (treatmentTargets().length > 0) {
          <div class="card card-p-md">
            <div class="section-header mb-3">
              <h3 class="section-header-title text-xs uppercase tracking-wider">📊 Treatment Progress</h3>
              <button (click)="router.navigate(['/longitudinal'])" class="section-header-action text-[10px] font-medium">View Full Trends →</button>
            </div>

            @if (treatmentProgressLoading()) {
              <div class="flex items-center justify-center py-4">
                <div class="w-5 h-5 border-2 border-[var(--hg-brand-bg)] border-t-[var(--hg-brand)] rounded-full animate-spin"></div>
              </div>
            } @else if (showProgressSection()) {
              <!-- Has follow-up data -->
              <p class="text-[10px] mb-3" style="color: var(--hg-text-tertiary);">Based on your follow-up reports</p>

              <!-- Overall progress bar -->
              <div class="flex items-center gap-3 mb-4">
                <span class="text-xs font-medium" style="color: var(--hg-text-secondary);">Overall: {{ progressAchievedCount() }} of {{ progressTotalCount() }} targets achieved</span>
                <div class="flex-1 h-2 bg-[var(--hg-bg-tertiary)] rounded-full overflow-hidden">
                  <div class="h-full rounded-full transition-all duration-500"
                    [class]="progressOverallPct() >= 75 ? 'bg-green-500' : progressOverallPct() >= 25 ? 'bg-amber-500' : 'bg-red-400'"
                    [style.width.%]="progressOverallPct()">
                  </div>
                </div>
                <span class="text-[10px] font-medium" style="color: var(--hg-text-secondary);">{{ progressOverallPct() }}%</span>
              </div>

              <!-- Achieved targets -->
              @if (groupedTargets().achieved.length > 0) {
                <div class="mb-3">
                  <p class="text-[10px] font-semibold text-green-700 mb-1.5">✅ ACHIEVED</p>
                  <div class="space-y-2">
                    @for (target of groupedTargets().achieved; track target.id) {
                      <div class="bg-green-50 border border-green-200 rounded-lg p-3">
                        <div class="flex items-center justify-between mb-1.5">
                          <span class="text-xs font-semibold text-green-800">{{ target.biomarker_name }}</span>
                          <span class="text-[10px] text-green-600 font-medium">✅ 100%</span>
                        </div>
                        <div class="text-[10px] text-green-700">
                          {{ target.baseline_value }} → {{ target.latest_value }} {{ target.baseline_unit ?? '' }}
                          <span class="text-green-500 ml-1">Target: {{ target.target_direction === 'lower' ? '<' : '>' }} {{ target.target_value }} {{ target.baseline_unit ?? '' }}</span>
                        </div>
                        <div class="h-1.5 bg-green-200 rounded-full overflow-hidden mt-1.5">
                          <div class="h-full bg-green-500 rounded-full w-full"></div>
                        </div>
                        @if (target.achieved_date) {
                          <p class="text-[9px] text-green-500 mt-1">Achieved {{ formatProgressDate(target.achieved_date) }}</p>
                        }
                      </div>
                    }
                  </div>
                </div>
              }

              <!-- Active / In-progress targets -->
              @if (groupedTargets().active.length > 0) {
                <div class="mb-3">
                  <p class="text-[10px] font-semibold text-blue-700 mb-1.5">📈 IN PROGRESS</p>
                  <div class="space-y-2">
                    @for (target of groupedTargets().active; track target.id) {
                      <div class="bg-[var(--hg-bg-secondary)] border border-[var(--hg-border-light)] rounded-lg p-3">
                        <div class="flex items-center justify-between mb-1.5">
                          <span class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ target.biomarker_name }}</span>
                          <span class="text-[10px] font-medium"
                            [class]="(target.progress_pct ?? 0) >= 75 ? 'text-green-600' : (target.progress_pct ?? 0) >= 25 ? 'text-amber-600' : 'text-red-600'">
                            {{ target.progress_pct ?? 0 }}%
                            {{ (target.progress_pct ?? 0) >= 75 ? '⚡ Near!' : '' }}
                          </span>
                        </div>
                        <div class="text-[10px]" style="color: var(--hg-text-secondary);">
                          {{ target.baseline_value }} → {{ target.latest_value ?? target.baseline_value }} {{ target.baseline_unit ?? '' }}
                          <span class="ml-1" style="color: var(--hg-text-tertiary);">Target: {{ target.target_direction === 'lower' ? '<' : '>' }} {{ target.target_value }} {{ target.baseline_unit ?? '' }}</span>
                        </div>
                        <div class="h-1.5 bg-[var(--hg-bg-tertiary)] rounded-full overflow-hidden mt-1.5">
                          <div class="h-full rounded-full transition-all duration-500"
                            [class]="(target.progress_pct ?? 0) >= 75 ? 'bg-green-500' : (target.progress_pct ?? 0) >= 25 ? 'bg-amber-500' : 'bg-red-400'"
                            [style.width.%]="Math.max(0, Math.min(target.progress_pct ?? 0, 100))">
                          </div>
                        </div>
                        @if (target.target_deadline) {
                          <p class="text-[9px] mt-1" style="color: var(--hg-text-tertiary);">Deadline: {{ formatProgressDate(target.target_deadline) }} ({{ getTimeRemaining(target.target_deadline) }})</p>
                        }
                      </div>
                    }
                  </div>
                </div>
              }

              <!-- Worsened / Stalled targets -->
              @if (groupedTargets().worsened.length > 0) {
                <div>
                  <p class="text-[10px] font-semibold text-red-700 mb-1.5">⚠️ NEEDS ATTENTION</p>
                  <div class="space-y-2">
                    @for (target of groupedTargets().worsened; track target.id) {
                      <div class="bg-red-50 border border-red-200 rounded-lg p-3">
                        <div class="flex items-center justify-between mb-1.5">
                          <span class="text-xs font-semibold text-red-800">{{ target.biomarker_name }}</span>
                          <span class="text-[10px] px-1.5 py-0.5 rounded-full font-medium"
                            [class]="target.status === 'worsened' ? 'bg-red-100 text-red-700' : target.status === 'stalled' ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-600'">
                            {{ target.status === 'worsened' ? '⚠️ Worsened' : target.status === 'stalled' ? '⏸ Stalled' : '⏰ Expired' }}
                          </span>
                        </div>
                        <div class="text-[10px] text-red-700">
                          {{ target.baseline_value }} → {{ target.latest_value ?? target.baseline_value }} {{ target.baseline_unit ?? '' }}
                          <span class="text-red-500 ml-1">Target: {{ target.target_direction === 'lower' ? '<' : '>' }} {{ target.target_value }} {{ target.baseline_unit ?? '' }}</span>
                        </div>
                        @if (target.status === 'worsened') {
                          <p class="text-[9px] text-red-500 mt-1 font-medium">Moving wrong direction — discuss with doctor</p>
                        }
                      </div>
                    }
                  </div>
                </div>
              }
            } @else {
              <!-- No follow-up data yet -->
              <div class="text-center py-3">
                <p class="text-xs mb-2" style="color: var(--hg-text-secondary);">
                  {{ treatmentTargets().length }} targets set from your treatment plan.
                  Upload a follow-up blood report to track progress against your targets.
                </p>
                <button (click)="router.navigate(['/records'])" class="section-header-action text-xs font-medium">Upload Follow-up Report →</button>
              </div>
            }
          </div>
        }

        <!-- ========== Section 5: Doctor Visits ========== -->
        @if (finalPlan()!.doctor_visits_needed && finalPlan()!.doctor_visits_needed.length > 0) {
          <div class="card card-p-md">
            <h3 class="section-header-title text-xs uppercase tracking-wider mb-3">🏥 Doctor Visits Needed</h3>
            <div class="space-y-2">
              @for (visit of finalPlan()!.doctor_visits_needed; track visit.specialist) {
                <div class="list-item p-3 bg-orange-50 rounded-lg border border-orange-200">
                  <div class="flex items-center justify-between mb-1">
                    <span class="text-xs font-bold text-orange-800">{{ visit.specialist }}</span>
                    <span class="text-[10px] text-orange-600 font-medium">{{ visit.urgency }}</span>
                  </div>
                  <div class="text-[10px] text-orange-700">{{ visit.reason }}</div>
                  @if (visit.what_to_discuss) {
                    <div class="text-[10px] mt-1 italic" style="color: var(--hg-text-secondary);">Discuss: {{ visit.what_to_discuss }}</div>
                  }
                </div>
              }
            </div>
          </div>
        }

        <!-- ========== Section 6: Safety Review ========== -->
        @if (plan()?.pharmacologist_review) {
          <div class="card card-p-md">
            <div class="section-header mb-3">
              <h3 class="section-header-title text-xs uppercase tracking-wider">🔬 Safety Review</h3>
              <span class="text-[10px] px-2 py-0.5 rounded-full font-medium border"
                [class]="getSafetyBadgeClass(plan()!.pharmacologist_review!.overall_safety)">
                {{ getSafetyLabel(plan()!.pharmacologist_review!.overall_safety) }}
              </span>
            </div>

            <!-- Interactions -->
            @if (plan()!.pharmacologist_review!.interactions && plan()!.pharmacologist_review!.interactions.length > 0) {
              <div class="mb-3">
                <h4 class="text-[10px] font-semibold mb-2" style="color: var(--hg-text-secondary);">Interactions Found</h4>
                <div class="space-y-1.5">
                  @for (interaction of plan()!.pharmacologist_review!.interactions; track interaction.item1 + interaction.item2) {
                    <div class="flex items-start gap-2 p-2 rounded-lg text-xs"
                      [class]="getInteractionClass(interaction.severity)">
                      <span class="font-semibold shrink-0">{{ interaction.item1 }} + {{ interaction.item2 }}</span>
                      <span class="text-[10px]">{{ interaction.recommendation }}</span>
                    </div>
                  }
                </div>
              </div>
            }

            <!-- Modifications -->
            @if (plan()!.pharmacologist_review!.modifications && plan()!.pharmacologist_review!.modifications.length > 0) {
              <div>
                <h4 class="text-[10px] font-semibold mb-2" style="color: var(--hg-text-secondary);">Modifications Made</h4>
                <div class="space-y-1.5">
                  @for (mod of plan()!.pharmacologist_review!.modifications; track mod.reason) {
                    <div class="p-2 bg-yellow-50 rounded-lg text-[10px]">
                      <span class="line-through" style="color: var(--hg-text-tertiary);">{{ mod.original }}</span>
                      <span class="mx-1">→</span>
                      <span class="font-medium" style="color: var(--hg-text-primary);">{{ mod.modified }}</span>
                      <div class="mt-0.5" style="color: var(--hg-text-secondary);">{{ mod.reason }}</div>
                    </div>
                  }
                </div>
              </div>
            }
          </div>
        }

        <!-- ========== Key Message ========== -->
        @if (finalPlan()!.key_message) {
          <div class="card card-p-md bg-gradient-to-r from-green-50 to-emerald-50 border-green-200">
            <div class="flex items-center gap-3">
              <span class="text-2xl">💚</span>
              <p class="text-sm font-medium font-display text-green-800 leading-relaxed">{{ finalPlan()!.key_message }}</p>
            </div>
          </div>
        }

        <!-- ========== Archived Plans (Part D) ========== -->
        @if (archivedPlans().length > 0) {
          <div class="mt-2">
            <div (click)="toggleArchive()"
              class="cursor-pointer text-sm flex items-center gap-1.5 transition-colors" style="color: var(--hg-text-secondary);">
              📋 Previous Plans ({{ archivedPlans().length }})
              <span class="text-xs">{{ showArchive() ? '▲' : '▼' }}</span>
            </div>
            @if (showArchive()) {
              <div class="mt-2 space-y-2">
                @for (archivedPlan of archivedPlans(); track archivedPlan.id) {
                  <div class="p-3 bg-[var(--hg-bg-primary)] border border-[var(--hg-border-light)] rounded-lg text-xs flex items-center justify-between">
                    <span style="color: var(--hg-text-secondary);">{{ formatPlanDate(archivedPlan.created_at) }}</span>
                    <span style="color: var(--hg-text-tertiary);">superseded</span>
                  </div>
                }
              </div>
            }
          </div>
        }

        <!-- ========== Generation Metadata ========== -->
        <div class="flex items-center justify-center gap-3 text-[10px] py-2" style="color: var(--hg-text-muted);">
          <span>Generated in {{ plan()!.generation_time_seconds }}s</span>
          <span>·</span>
          <span>Cost: &#36;{{ plan()!.total_cost.toFixed(4) }}</span>
          <span>·</span>
          <span>{{ plan()!.total_findings_treated }} findings treated</span>
        </div>

      }

    </div>
  `,
})
export class TreatmentComponent implements OnInit {

  pageState = signal<PageState>('loading');
  plan = signal<TreatmentPlan | null>(null);
  finalPlan = signal<FinalPlan | null>(null);
  pipelineSteps = signal<PipelineStep[]>(PIPELINE_STEPS.map(s => ({ ...s })));
  expandedFinding = signal<string | null>(null);
  addedSupplements = signal<Set<string>>(new Set());
  errorMessage = signal<string>('');
  isGenerating = signal<boolean>(false);
  planHistory = signal<{ id: string; created_at: string; status: string; total_findings_treated: number; report_id: string }[]>([]);
  addingSupplementName = signal<string | null>(null);

  // Review mode signals
  reviewItems = signal<TreatmentItemStatus[]>([]);
  reviewProgress = signal<ReviewProgress>({ total: 0, accepted: 0, declined: 0, alternativeSelected: 0, escalated: 0, pending: 0 });
  isInitializingReview = signal(false);
  loadingAlternatives = signal<string | null>(null);
  alternativesCache = signal<Map<string, any[]>>(new Map());
  expandedReviewFinding = signal<string | null>(null);
  isFinalizing = signal(false);
  decliningItem = signal<string | null>(null);
  declineReasons = DECLINE_REASONS;

  // Inline Q&A signals
  activeQAItemKey = signal<string | null>(null);
  qaMessages = signal<Map<string, { role: string; content: string }[]>>(new Map());
  qaInput = signal<Map<string, string>>(new Map());
  qaLoading = signal<Set<string>>(new Set());

  // Research / Evidence signals
  researchingItem = signal<string | null>(null);
  itemResearchResults = signal<Map<string, ResearchSynthesis>>(new Map());
  validatingPlan = signal(false);
  planValidation = signal<any>(null);

  // Currently taking (medications awareness)
  currentMedications = signal<any[]>([]);
  showCurrentMeds = signal(false);

  // Data change detection for regeneration
  dataChangedSincePlan = signal(false);
  changeDetails = signal<string[]>([]);
  isRegenerating = signal(false);

  // Archived plans
  archivedPlans = signal<any[]>([]);
  showArchive = signal(false);

  // Treatment progress signals
  biomarkerTrends = signal<Map<string, { trend: TrendDirection; changePct: number }>>(new Map());
  treatmentTargets = signal<TreatmentTarget[]>([]);
  treatmentProgressLoading = signal(false);
  showProgressSection = computed(() =>
    this.treatmentTargets().some(t => t.latest_value != null && t.latest_value !== t.baseline_value)
  );
  progressAchievedCount = computed(() =>
    this.treatmentTargets().filter(t => t.status === 'achieved').length
  );
  progressTotalCount = computed(() => this.treatmentTargets().length);
  progressOverallPct = computed(() => {
    const targets = this.treatmentTargets();
    if (targets.length === 0) return 0;
    const totalPct = targets.reduce((sum, t) => sum + Math.max(0, Math.min(t.progress_pct ?? 0, 100)), 0);
    return Math.round(totalPct / targets.length);
  });
  groupedTargets = computed(() => {
    const targets = this.treatmentTargets();
    const achieved = targets.filter(t => t.status === 'achieved');
    const active = targets.filter(t => t.status === 'active');
    const worsened = targets.filter(t => t.status === 'worsened' || t.status === 'stalled' || t.status === 'expired');
    return { achieved, active, worsened };
  });

  private reportId: string | null = null;

  constructor(
    private route: ActivatedRoute,
    public router: Router,
    private treatmentService: TreatmentService,
    private medicationsService: MedicationsService,
    private chatNav: ChatNavigationService,
    private researchService: ResearchService,
    private checklistService: ChecklistService,
    private longitudinalService: LongitudinalService,
  ) {}

  ngOnInit(): void {
    this.reportId = this.route.snapshot.queryParamMap.get('report_id');
    this.loadData();
  }

  // ============================
  // Data Loading
  // ============================

  async loadData(): Promise<void> {
    this.pageState.set('loading');

    try {
      // Load plan history in background
      this.treatmentService.loadPlanHistory().then(history => this.planHistory.set(history));

      // Check if we have a report_id from query params
      if (this.reportId) {
        const existingPlan = await this.treatmentService.getTreatmentPlanForReport(this.reportId);
        if (existingPlan && existingPlan.status === 'completed' && existingPlan.final_plan) {
          this.plan.set(existingPlan);
          this.finalPlan.set(existingPlan.finalized_plan ?? existingPlan.final_plan);
          // Load medications, archived plans, check for data changes in background
          this.loadCurrentMedications();
          this.loadArchivedPlans();
          this.checkForDataChanges();
          // Auto-resume review mode if review is in progress
          if (existingPlan.review_status === 'in_progress') {
            await this.enterReviewMode();
          } else {
            this.pageState.set('completed');
            this.loadTreatmentProgress(existingPlan.id);
          }
          return;
        }
        if (existingPlan && existingPlan.status === 'failed') {
          this.plan.set(existingPlan);
          this.pageState.set('generate');
          return;
        }
        // Report exists but no completed plan — show generate prompt
        this.pageState.set('generate');
        return;
      }

      // No report_id — try to load latest completed plan
      const plans = await this.treatmentService.loadTreatmentPlans();
      const completedPlan = plans.find(p => p.status === 'completed' && p.final_plan);
      if (completedPlan) {
        this.plan.set(completedPlan);
        this.finalPlan.set(completedPlan.finalized_plan ?? completedPlan.final_plan);
        this.reportId = completedPlan.report_id;
        // Load medications, archived plans, check for data changes in background
        this.loadCurrentMedications();
        this.loadArchivedPlans();
        this.checkForDataChanges();
        // Auto-resume review mode if review is in progress
        if (completedPlan.review_status === 'in_progress') {
          await this.enterReviewMode();
        } else {
          this.pageState.set('completed');
          this.loadTreatmentProgress(completedPlan.id);
        }
        return;
      }

      // No plans at all — check if any report exists to generate from
      this.pageState.set('no_report');
    } catch (err) {
      console.error('[TreatmentComponent] loadData error:', err);
      this.pageState.set('no_report');
    }
  }

  // ============================
  // Current Medications (Part B)
  // ============================

  async loadCurrentMedications(): Promise<void> {
    try {
      const meds = await this.medicationsService.loadMedications();
      this.currentMedications.set(meds.filter((m: any) => m.is_active));
    } catch {
      this.currentMedications.set([]);
    }
  }

  // ============================
  // Data Change Detection (Part D)
  // ============================

  async checkForDataChanges(): Promise<void> {
    const plan = this.plan();
    if (!plan || plan.status !== 'completed') return;

    const changes: string[] = [];

    try {
      // Check for newer blood reports
      const plans = await this.treatmentService.loadTreatmentPlans();
      // Use medications service to detect medication changes - count is fine
      const meds = await this.medicationsService.loadMedications();
      const activeMeds = meds.filter((m: any) => m.is_active);
      const newMeds = activeMeds.filter((m: any) =>
        m.updated_at && new Date(m.updated_at) > new Date(plan.created_at)
      );
      if (newMeds.length > 0) {
        changes.push('Medication changes detected');
      }
    } catch {
      // Silently skip
    }

    this.changeDetails.set(changes);
    this.dataChangedSincePlan.set(changes.length > 0);
  }

  // ============================
  // Archived Plans (Part D)
  // ============================

  async loadArchivedPlans(): Promise<void> {
    try {
      const plans = await this.treatmentService.loadTreatmentPlans();
      this.archivedPlans.set(
        plans.filter(p => p.status === 'superseded')
          .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      );
    } catch {
      this.archivedPlans.set([]);
    }
  }

  // ============================
  // UI Toggle Helpers
  // ============================

  toggleCurrentMeds(): void {
    this.showCurrentMeds.set(!this.showCurrentMeds());
  }

  toggleArchive(): void {
    this.showArchive.set(!this.showArchive());
  }

  // ============================
  // Pipeline Execution
  // ============================

  async startGeneration(): Promise<void> {
    if (!this.reportId || this.isGenerating()) return;
    this.isGenerating.set(true);
    this.pageState.set('generating');
    this.errorMessage.set('');

    // Reset pipeline steps
    this.pipelineSteps.set(PIPELINE_STEPS.map(s => ({ ...s, status: 'pending' as const })));

    const result = await this.treatmentService.runFullPipeline(
      this.reportId,
      (stepKey, status, error) => {
        this.pipelineSteps.update(steps =>
          steps.map(s => s.key === stepKey ? { ...s, status, error } : s)
        );
      },
    );

    this.isGenerating.set(false);

    if (result.success && result.plan_id) {
      // Load completed plan
      const completedPlan = await this.treatmentService.getTreatmentPlan(result.plan_id);
      if (completedPlan?.final_plan) {
        this.plan.set(completedPlan);
        this.finalPlan.set(completedPlan.final_plan);
        // Auto-enter review mode after generation
        await this.enterReviewMode();
      } else {
        this.errorMessage.set('Plan generated but could not load results.');
        this.pageState.set('failed');
      }
    } else {
      this.errorMessage.set(result.error ?? 'Unknown error during generation');
      this.pageState.set('failed');
    }
  }

  async regeneratePlan(): Promise<void> {
    if (!this.reportId) return;

    // Archive the current completed plan before regenerating
    const currentPlan = this.plan();
    if (currentPlan && currentPlan.status === 'completed') {
      await this.treatmentService.archivePlan(currentPlan.id);
    }

    this.plan.set(null);
    this.finalPlan.set(null);
    this.expandedFinding.set(null);
    this.addedSupplements.set(new Set());
    this.dataChangedSincePlan.set(false);
    this.changeDetails.set([]);
    await this.startGeneration();
  }

  async regenerateFromLatest(): Promise<void> {
    if (this.isRegenerating()) return;
    this.isRegenerating.set(true);
    try {
      await this.regeneratePlan();
    } finally {
      this.isRegenerating.set(false);
    }
  }

  // ============================
  // UI Helpers
  // ============================

  toggleFinding(findingName: string): void {
    this.expandedFinding.update(current => current === findingName ? null : findingName);
  }

  getTierLabel(tier: number): string {
    return TIER_LABELS[tier] ?? `Tier ${tier}`;
  }

  getTierIcon(tier: number): string {
    return TIER_ICONS[tier] ?? '❓';
  }

  getTierBgClass(tier: number): string {
    const map: Record<number, string> = {
      1: 'bg-green-100',
      2: 'bg-blue-100',
      3: 'bg-orange-100',
      4: 'bg-red-100',
    };
    return map[tier] ?? 'bg-gray-100';
  }

  getTierBadgeClass(tier: number): string {
    return TIER_COLORS[tier] ?? 'bg-gray-50 text-gray-700 border-gray-200';
  }

  getImpactColor(impact: string): string {
    return IMPACT_COLORS[impact] ?? 'text-gray-500';
  }

  getSafetyBadgeClass(safety: string): string {
    return SAFETY_COLORS[safety] ?? 'bg-gray-50 text-gray-700 border-gray-200';
  }

  getSafetyLabel(safety: string): string {
    return SAFETY_LABELS[safety] ?? safety;
  }

  getInteractionClass(severity: string): string {
    return INTERACTION_SEVERITY_COLORS[severity] ?? 'bg-gray-50';
  }

  getScheduleSlots(): { key: string; label: string; icon: string; time: string; items: any[] }[] {
    const schedule = this.finalPlan()?.unified_daily_schedule;
    if (!schedule) return [];

    const slots: { key: string; label: string; icon: string; time: string; items: any[] }[] = [];

    if (schedule.morning_empty?.items?.length) {
      slots.push({
        key: 'morning_empty',
        label: 'Morning (Empty Stomach)',
        icon: '🌅',
        time: schedule.morning_empty.time ?? '7:00 AM',
        items: schedule.morning_empty.items,
      });
    }

    if (schedule.morning_with_food?.items?.length) {
      slots.push({
        key: 'morning_food',
        label: 'With Breakfast',
        icon: '🍳',
        time: schedule.morning_with_food.time ?? '8:00 AM',
        items: schedule.morning_with_food.items,
      });
    }

    if (schedule.after_lunch?.items?.length) {
      slots.push({
        key: 'after_lunch',
        label: 'After Lunch',
        icon: '🍱',
        time: schedule.after_lunch.time ?? '1:00 PM',
        items: schedule.after_lunch.items,
      });
    }

    if (schedule.evening?.items?.length) {
      slots.push({
        key: 'evening',
        label: 'Evening / Dinner',
        icon: '🌙',
        time: schedule.evening.time ?? '8:00 PM',
        items: schedule.evening.items,
      });
    }

    if (schedule.weekly?.items?.length) {
      slots.push({
        key: 'weekly',
        label: 'Weekly',
        icon: '📅',
        time: schedule.weekly.time ?? 'Once a week',
        items: schedule.weekly.items,
      });
    }

    return slots;
  }

  // ============================
  // Plan History
  // ============================

  async switchPlan(event: Event): Promise<void> {
    const select = event.target as HTMLSelectElement;
    const planId = select.value;
    if (!planId || planId === this.plan()?.id) return;

    this.pageState.set('loading');
    const loadedPlan = await this.treatmentService.getTreatmentPlan(planId);
    if (loadedPlan?.final_plan) {
      this.plan.set(loadedPlan);
      this.finalPlan.set(loadedPlan.finalized_plan ?? loadedPlan.final_plan);
      this.reportId = loadedPlan.report_id;
      this.expandedFinding.set(null);
      this.addedSupplements.set(new Set());
      this.pageState.set('completed');
    } else {
      this.pageState.set('failed');
      this.errorMessage.set('Could not load selected plan.');
    }
  }

  formatPlanDate(dateStr: string): string {
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }

  // ============================
  // Add Supplement to Medications
  // ============================

  async addToMedications(supp: any, findingName: string): Promise<void> {
    this.addingSupplementName.set(supp.name);

    const result = await this.treatmentService.addSupplementToTracker({
      name: supp.name,
      generic: supp.generic,
      dosage: supp.dosage,
      timing: supp.timing,
      duration: supp.duration,
      finding: findingName,
    });

    this.addingSupplementName.set(null);

    if (result.success || result.reason === 'already_exists') {
      this.addedSupplements.update(set => {
        const newSet = new Set(set);
        newSet.add(supp.name);
        return newSet;
      });
    } else {
      console.error('[TreatmentComponent] Failed to add supplement:', result.error);
    }
  }

  // ============================
  // Review Mode
  // ============================

  async enterReviewMode(): Promise<void> {
    const planId = this.plan()?.id;
    if (!planId) return;

    this.isInitializingReview.set(true);

    // Check if review items already exist
    let items = await this.treatmentService.loadReviewItems(planId);

    if (items.length === 0) {
      // First time — initialize review items from the plan
      const initResult = await this.treatmentService.initializeReviewItems(planId);
      if (!initResult.success) {
        console.error('[TreatmentComponent] Failed to initialize review:', initResult.error);
        this.isInitializingReview.set(false);
        return;
      }
      items = await this.treatmentService.loadReviewItems(planId);
    }

    this.reviewItems.set(items);
    this.updateReviewProgress(items);
    this.isInitializingReview.set(false);
    this.decliningItem.set(null);
    this.alternativesCache.set(new Map());
    this.expandedReviewFinding.set(null);
    this.pageState.set('reviewing');

    // Auto-expand first finding
    const groups = this.getReviewItemsByFinding();
    if (groups.length > 0) {
      this.expandedReviewFinding.set(groups[0].finding);
    }
  }

  updateReviewProgress(items: TreatmentItemStatus[]): void {
    const progress: ReviewProgress = {
      total: items.length,
      accepted: items.filter(i => i.status === 'accepted').length,
      declined: items.filter(i => i.status === 'declined').length,
      alternativeSelected: items.filter(i => i.status === 'alternative_selected').length,
      escalated: items.filter(i => i.status === 'escalated').length,
      pending: items.filter(i => i.status === 'pending').length,
    };
    this.reviewProgress.set(progress);
  }

  async onItemAccept(item: TreatmentItemStatus): Promise<void> {
    const result = await this.treatmentService.updateItemStatus(item.id, 'accepted');
    if (result.success) {
      this.reviewItems.update(items =>
        items.map(i => i.id === item.id ? { ...i, status: 'accepted' as ReviewItemStatus } : i)
      );
      this.updateReviewProgress(this.reviewItems());
      if (this.activeQAItemKey() === item.item_key) this.closeQA();
    }
  }

  onItemDecline(item: TreatmentItemStatus): void {
    // Show the decline reason picker
    this.decliningItem.set(item.item_key);
  }

  async confirmDecline(item: TreatmentItemStatus, reason: string): Promise<void> {
    this.decliningItem.set(null);
    if (this.activeQAItemKey() === item.item_key) this.closeQA();

    const result = await this.treatmentService.updateItemStatus(item.id, 'declined', undefined, reason);
    if (result.success) {
      this.reviewItems.update(items =>
        items.map(i => i.id === item.id ? { ...i, status: 'declined' as ReviewItemStatus, decline_reason: reason } : i)
      );
      this.updateReviewProgress(this.reviewItems());

      // For supplement/medication, auto-trigger alternative generation
      if (item.item_type === 'supplement' || item.item_type === 'medication') {
        await this.loadAlternatives(item, reason);
      }
    }
  }

  async onSelectAlternative(item: TreatmentItemStatus, alternative: any): Promise<void> {
    const result = await this.treatmentService.updateItemStatus(item.id, 'alternative_selected', alternative);
    if (result.success) {
      this.reviewItems.update(items =>
        items.map(i => i.id === item.id ? { ...i, status: 'alternative_selected' as ReviewItemStatus, selected_alternative: alternative } : i)
      );
      this.updateReviewProgress(this.reviewItems());
    }
  }

  async onAcceptEscalation(item: TreatmentItemStatus, escalationSupplement: any): Promise<void> {
    const result = await this.treatmentService.updateItemStatus(
      item.id,
      'escalated',
      undefined,
      item.decline_reason ?? undefined,
      { escalated_to_tier: 2, escalation_item: escalationSupplement, escalation_status: 'accepted' },
    );
    if (result.success) {
      this.reviewItems.update(items =>
        items.map(i => i.id === item.id ? {
          ...i,
          status: 'escalated' as ReviewItemStatus,
          escalated_to_tier: 2,
          escalation_item: escalationSupplement,
          escalation_status: 'accepted',
        } : i)
      );
      this.updateReviewProgress(this.reviewItems());
    }
  }

  async onSkipEscalation(item: TreatmentItemStatus): Promise<void> {
    // Item stays declined — just mark escalation as declined
    const result = await this.treatmentService.updateItemStatus(
      item.id,
      'declined',
      undefined,
      item.decline_reason ?? undefined,
      { escalated_to_tier: 2, escalation_item: null, escalation_status: 'declined' },
    );
    if (result.success) {
      this.reviewItems.update(items =>
        items.map(i => i.id === item.id ? {
          ...i,
          escalation_status: 'declined',
        } : i)
      );
    }
  }

  async loadAlternatives(item: TreatmentItemStatus, reason?: string): Promise<void> {
    const planId = this.plan()?.id;
    if (!planId) return;

    this.loadingAlternatives.set(item.item_key);

    const result = await this.treatmentService.generateAlternatives(
      planId,
      item.finding_name,
      item.original_recommendation,
      item.item_type as 'supplement' | 'medication',
      reason,
    );

    this.loadingAlternatives.set(null);

    if (result.success && result.alternatives) {
      this.alternativesCache.update(cache => {
        const newCache = new Map(cache);
        newCache.set(item.item_key, result.alternatives!);
        return newCache;
      });
    }
  }

  getLifestyleAlternatives(item: TreatmentItemStatus): any[] {
    return item.original_recommendation?.alternatives ?? [];
  }

  askAboutItem(item: TreatmentItemStatus): void {
    const name = item.original_recommendation?.action || item.original_recommendation?.name || 'this recommendation';
    const message = `I have a question about my treatment recommendation: "${name}" for ${item.finding_name}. Can you explain more about why this was recommended and if there are other options?`;

    this.chatNav.setPendingContext({
      prefilledMessage: message,
      testName: item.finding_name,
      category: 'treatment',
    });

    this.router.navigate(['/chat']);
  }

  // ============================
  // Inline Q&A — Ask Dr. Arjun
  // ============================

  openQA(item: TreatmentItemStatus): void {
    const key = item.item_key;

    // Toggle off if already open
    if (this.activeQAItemKey() === key) {
      this.closeQA();
      return;
    }

    this.activeQAItemKey.set(key);

    // Initialize with a contextual welcome message if not started yet
    if (!this.qaMessages().has(key)) {
      const initialMsg = this.getInitialQAMessage(item);
      this.qaMessages.update(m => {
        const newMap = new Map(m);
        newMap.set(key, [{ role: 'assistant', content: initialMsg }]);
        return newMap;
      });
    }
  }

  closeQA(): void {
    this.activeQAItemKey.set(null);
  }

  getInitialQAMessage(item: TreatmentItemStatus): string {
    const rec = item.original_recommendation;
    if (item.item_type === 'lifestyle') {
      return `I see you have questions about "${rec?.action ?? 'this lifestyle change'}". ${rec?.why ? `This was recommended because ${rec.why.toLowerCase()}.` : ''} What would you like to know?`;
    } else if (item.item_type === 'supplement') {
      return `Questions about ${rec?.name ?? 'this supplement'}${rec?.dosage ? ` (${rec.dosage})` : ''}? This was suggested for ${item.finding_name}. I can explain how it works, side effects, timing, or anything else.`;
    } else {
      return `Questions about ${rec?.name ?? 'this medication'}? I can help explain why this was recommended for ${item.finding_name} and what to expect.`;
    }
  }

  getQAInput(itemKey: string): string {
    return this.qaInput().get(itemKey) ?? '';
  }

  setQAInput(itemKey: string, value: string): void {
    this.qaInput.update(m => {
      const newMap = new Map(m);
      newMap.set(itemKey, value);
      return newMap;
    });
  }

  async sendQAMessage(itemKey: string): Promise<void> {
    const message = this.getQAInput(itemKey).trim();
    if (!message) return;

    // Add user message
    this.qaMessages.update(m => {
      const newMap = new Map(m);
      const msgs = [...(newMap.get(itemKey) ?? []), { role: 'user', content: message }];
      newMap.set(itemKey, msgs);
      return newMap;
    });

    // Clear input
    this.setQAInput(itemKey, '');

    // Set loading
    this.qaLoading.update(s => { const ns = new Set(s); ns.add(itemKey); return ns; });

    // Get item context
    const item = this.reviewItems().find(i => i.item_key === itemKey);
    const rec = item?.original_recommendation;

    // Build treatment context for the system prompt
    const treatmentContext = `
## TREATMENT REVIEW CONTEXT

The patient is currently reviewing their treatment plan and has a question about a specific recommendation.

FINDING: ${item?.finding_name ?? 'Unknown'}
RECOMMENDATION TYPE: ${item?.item_type ?? 'Unknown'}
RECOMMENDATION: ${rec?.action ?? rec?.name ?? 'Unknown'} — ${rec?.why ?? rec?.dosage ?? ''}
${rec?.frequency ? `FREQUENCY: ${rec.frequency}` : ''}
${rec?.dosage ? `DOSAGE: ${rec.dosage}` : ''}
${rec?.timing ? `TIMING: ${rec.timing}` : ''}
${rec?.duration ? `DURATION: ${rec.duration}` : ''}
${rec?.impact ? `IMPACT LEVEL: ${rec.impact}` : ''}

YOUR ROLE:
- Answer clearly and practically about THIS specific recommendation
- Use Indian food/lifestyle context where relevant
- Keep responses concise (2-3 short paragraphs max)
- If they seem hesitant, acknowledge their concern and explain benefits
- Do NOT suggest completely new treatments — discuss this recommendation only
- At the end, gently remind they can accept, try an alternative, or decline`;

    // Build messages for the API (only send user/assistant messages, not the initial welcome)
    const allMsgs = this.qaMessages().get(itemKey) ?? [];
    const apiMessages = allMsgs.map(m => ({ role: m.role, content: m.content }));

    const result = await this.treatmentService.askDoctorAboutItem(apiMessages, treatmentContext);

    // Remove loading
    this.qaLoading.update(s => { const ns = new Set(s); ns.delete(itemKey); return ns; });

    // Add reply
    const reply = result.success && result.content
      ? result.content
      : 'Sorry, I had trouble responding. Please try again.';

    this.qaMessages.update(m => {
      const newMap = new Map(m);
      const msgs = [...(newMap.get(itemKey) ?? []), { role: 'assistant', content: reply }];
      newMap.set(itemKey, msgs);
      return newMap;
    });

    // Scroll to bottom
    this.scrollQAToBottom(itemKey);
  }

  private scrollQAToBottom(itemKey: string): void {
    setTimeout(() => {
      const container = document.querySelector(`[data-qa-key="${itemKey}"]`) as HTMLElement;
      if (container) {
        container.scrollTop = container.scrollHeight;
      }
    }, 50);
  }

  async acceptAll(): Promise<void> {
    const planId = this.plan()?.id;
    if (!planId) return;

    const result = await this.treatmentService.acceptAllPending(planId);
    if (result.success) {
      this.reviewItems.update(items =>
        items.map(i => i.status === 'pending' ? { ...i, status: 'accepted' as ReviewItemStatus } : i)
      );
      this.updateReviewProgress(this.reviewItems());
    }
  }

  async finalize(): Promise<void> {
    const planId = this.plan()?.id;
    if (!planId) return;

    this.isFinalizing.set(true);

    const result = await this.treatmentService.finalizePlan(planId);
    if (result.success) {
      // Reload the plan to get the finalized_plan
      const updatedPlan = await this.treatmentService.getTreatmentPlan(planId);
      if (updatedPlan) {
        this.plan.set(updatedPlan);
        this.finalPlan.set(updatedPlan.finalized_plan ?? updatedPlan.final_plan);
      }
      this.pageState.set('completed');

      // Auto-generate daily checklist (fire-and-forget)
      this.autoGenerateChecklist(planId);

      // Extract treatment targets for longitudinal tracking (fire-and-forget)
      this.extractTreatmentTargets(planId);
    } else {
      console.error('[TreatmentComponent] Finalize failed:', result.error);
    }

    this.isFinalizing.set(false);
  }

  private async autoGenerateChecklist(planId: string): Promise<void> {
    try {
      await this.checklistService.generateFromPlan(planId);
      console.log('[TreatmentComponent] Daily checklist auto-generated successfully');
    } catch (err) {
      console.error('[TreatmentComponent] Checklist generation failed (non-blocking):', err);
    }
  }

  private async extractTreatmentTargets(planId: string): Promise<void> {
    try {
      const finalizedPlan = this.finalPlan();
      if (!finalizedPlan) return;

      const count = await this.longitudinalService.extractTargetsFromPlan(planId, finalizedPlan);
      console.log(`[TreatmentComponent] Extracted ${count} treatment targets for longitudinal tracking`);
    } catch (err) {
      console.error('[TreatmentComponent] Treatment target extraction failed (non-blocking):', err);
    }
  }

  // ============================
  // Review UI Helpers
  // ============================

  getReviewItemsByFinding(): { finding: string; tier: number; items: TreatmentItemStatus[] }[] {
    const items = this.reviewItems();
    if (items.length === 0) return [];

    const groups = new Map<string, TreatmentItemStatus[]>();
    for (const item of items) {
      const key = item.finding_name;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(item);
    }

    // Get tier info from the plan
    const plan = this.plan();
    const tierMap = new Map<string, number>();
    if (plan?.tier_assessments) {
      for (const ta of plan.tier_assessments) {
        tierMap.set(ta.finding, ta.tier);
      }
    }

    return Array.from(groups.entries()).map(([finding, findingItems]) => ({
      finding,
      tier: tierMap.get(finding) ?? 1,
      items: findingItems,
    }));
  }

  toggleReviewFinding(findingName: string): void {
    this.expandedReviewFinding.update(current => current === findingName ? null : findingName);
  }

  getGroupReviewedCount(items: TreatmentItemStatus[]): number {
    return items.filter(i => i.status !== 'pending').length;
  }

  getItemTypeColor(itemType: string): string {
    return ITEM_TYPE_COLORS[itemType as keyof typeof ITEM_TYPE_COLORS] ?? 'bg-gray-100 text-gray-700';
  }

  getItemTypeIcon(itemType: string): string {
    return ITEM_TYPE_ICONS[itemType as keyof typeof ITEM_TYPE_ICONS] ?? '❓';
  }

  getItemTypeLabel(itemType: string): string {
    return ITEM_TYPE_LABELS[itemType as keyof typeof ITEM_TYPE_LABELS] ?? itemType;
  }

  getReviewStatusColor(status: string): string {
    return REVIEW_STATUS_COLORS[status as keyof typeof REVIEW_STATUS_COLORS] ?? 'bg-gray-100 text-gray-500';
  }

  shouldShowEscalation(item: TreatmentItemStatus): boolean {
    if (item.item_type !== 'lifestyle') return false;
    if (item.escalation_status === 'accepted' || item.escalation_status === 'declined') return false;

    // Check if ALL lifestyle items for this finding are declined
    const allLifestyle = this.reviewItems().filter(
      i => i.finding_name === item.finding_name && i.item_type === 'lifestyle'
    );
    const allDeclined = allLifestyle.every(
      i => i.status === 'declined'
    );
    if (!allDeclined) return false;

    // Check if an escalation supplement exists in the specialist recommendations
    return !!this.getEscalationSupplement(item);
  }

  getEscalationSupplement(item: TreatmentItemStatus): any | null {
    const plan = this.plan();
    if (!plan?.specialist_recommendations) return null;

    const specRec = plan.specialist_recommendations.find(
      (r: any) => r.finding === item.finding_name
    );

    return specRec?.escalation_if_all_declined?.supplement ?? null;
  }

  // ============================
  // Research / Evidence Integration
  // ============================

  async researchTreatmentItem(supp: any, finding: any): Promise<void> {
    const itemKey = `${supp.name}-${finding.finding}`;
    this.researchingItem.set(itemKey);

    try {
      const query = `${supp.name} ${supp.generic || ''} for ${finding.finding}`.trim();
      const result = await this.researchService.research(query, 'supplement', true);

      this.itemResearchResults.update(m => {
        const newMap = new Map(m);
        newMap.set(itemKey, result.synthesis);
        return newMap;
      });
    } catch (err) {
      console.error('[Treatment] Research error:', err);
    } finally {
      this.researchingItem.set(null);
    }
  }

  async researchQAItem(item: TreatmentItemStatus): Promise<void> {
    const name = item.original_recommendation?.name || item.original_recommendation?.action || item.item_key;
    const finding = item.finding_name || 'health';
    const query = `${name} for ${finding}`;
    const itemKey = `${name}-${finding}`;
    this.researchingItem.set(itemKey);

    try {
      const result = await this.researchService.research(query, 'supplement', true);
      this.itemResearchResults.update(m => {
        const newMap = new Map(m);
        newMap.set(itemKey, result.synthesis);
        return newMap;
      });
      // Navigate to research page with the query
      this.router.navigate(['/research'], { queryParams: { q: query } });
    } catch (err) {
      console.error('[Treatment] QA Research error:', err);
    } finally {
      this.researchingItem.set(null);
    }
  }

  async validatePlan(): Promise<void> {
    this.validatingPlan.set(true);

    try {
      const plan = this.finalPlan();
      if (!plan) return;

      const allItems: { name: string; type: string; finding: string; dosage: string }[] = [];

      for (const finding of plan.findings_treated || []) {
        for (const supp of finding.supplements || []) {
          allItems.push({ name: supp.name, type: 'supplement', finding: finding.finding, dosage: supp.dosage });
        }
        for (const med of (finding as any).medications || []) {
          allItems.push({ name: med.name || med.drug, type: 'medication', finding: finding.finding, dosage: med.dosage });
        }
      }

      // Research each item sequentially (uses cache when available)
      const results: any[] = [];
      for (const item of allItems) {
        try {
          const query = `${item.name} for ${item.finding}`;
          const result = await this.researchService.research(query, item.type as any, true);
          results.push({ ...item, evidence: result.synthesis });
        } catch {
          results.push({ ...item, evidence: null });
        }
      }

      // Check interactions between all supplements
      const supplementNames = allItems.filter(i => i.type === 'supplement').map(i => i.name);
      const interactions = await this.researchService.getInteractionsForList(supplementNames);

      this.planValidation.set({
        items: results,
        interactions: interactions.filter(g => g.interactions.length > 0),
        strong_evidence: results.filter(r => r.evidence?.evidence_strength === 'strong').length,
        moderate_evidence: results.filter(r => r.evidence?.evidence_strength === 'moderate').length,
        weak_evidence: results.filter(r => ['weak', 'emerging', 'conflicting', 'traditional'].includes(r.evidence?.evidence_strength)).length,
        total_items: results.length,
      });
    } catch (err) {
      console.error('[Treatment] Validation error:', err);
    } finally {
      this.validatingPlan.set(false);
    }
  }

  getEvidenceBadgeColor(level: string): string {
    return getEvidenceBadgeColor(level);
  }

  // ============================
  // Treatment Progress
  // ============================

  async loadTreatmentProgress(planId: string): Promise<void> {
    this.treatmentProgressLoading.set(true);
    try {
      // First update target progress from latest biomarker values
      await this.longitudinalService.updateTargetProgress();

      // Then fetch updated targets for this plan
      const targets = await this.longitudinalService.getTargets();
      const planTargets = targets.filter(t => t.treatment_plan_id === planId);
      if (planTargets.length > 0) {
        this.treatmentTargets.set(planTargets);
      }

      // Also load biomarker trends for inline badges
      const summary = await this.longitudinalService.buildSummary();
      if (summary && summary.timelines.length > 0) {
        const trendMap = new Map<string, { trend: TrendDirection; changePct: number }>();
        for (const tl of summary.timelines) {
          if (tl.data_points.length >= 2 && tl.change_percent != null) {
            trendMap.set(tl.biomarker_name, {
              trend: tl.trend,
              changePct: tl.change_percent,
            });
          }
        }
        this.biomarkerTrends.set(trendMap);
      }
    } catch {
      // Non-fatal
    } finally {
      this.treatmentProgressLoading.set(false);
    }
  }

  formatProgressDate(dateStr: string): string {
    try {
      const d = new Date(dateStr + 'T00:00:00');
      return d.toLocaleDateString('en-IN', { month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }

  getTimeRemaining(deadline: string): string {
    try {
      const d = new Date(deadline);
      const now = new Date();
      const diffMs = d.getTime() - now.getTime();
      if (diffMs <= 0) return 'Past due';
      const days = Math.ceil(diffMs / 86400000);
      if (days > 60) return Math.round(days / 30) + ' months left';
      return days + ' days left';
    } catch {
      return '';
    }
  }

  getBiomarkerTrendForFinding(findingName: string): { trend: TrendDirection; changePct: number } | null {
    const trends = this.biomarkerTrends();
    const exact = trends.get(findingName);
    if (exact) return exact;
    // Partial match
    for (const [name, trend] of trends) {
      if (findingName.includes(name) || name.includes(findingName)) {
        return trend;
      }
    }
    return null;
  }

  findingHasTarget(findingName: string): boolean {
    return this.treatmentTargets().some(t => t.biomarker_name === findingName);
  }

  getTargetForFinding(findingName: string): TreatmentTarget | undefined {
    return this.treatmentTargets().find(t => t.biomarker_name === findingName);
  }

  Math = Math;
}
