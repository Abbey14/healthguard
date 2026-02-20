import { Component, OnInit, signal, computed } from '@angular/core';
import { RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { MedicationsService } from '../../core/services/medications.service';
import { MedicinesDatabaseService } from '../../core/services/medicines-database.service';
import { MedicationAdherenceService } from '../../core/services/medication-adherence.service';
import { MedicationReviewService, MedicationReviewData, MedicationWarningBadge, RISK_LEVEL_CONFIG, SEVERITY_CONFIG, SCHEDULE_SLOT_CONFIG } from '../../core/services/medication-review.service';
import { NotificationService } from '../../core/services/notification.service';
import { ProfileService } from '../../core/services/profile.service';
import { todayIST, formatDateIST } from '../../shared/utils/date.utils';
import {
  MedicationRecord,
  InteractionCheckResult,
  MedicationType,
  MedicationCategory,
  MedicationStatus,
  MEDICATION_TYPE_LABELS,
  MEDICATION_CATEGORY_LABELS,
  MEDICATION_STATUS_LABELS,
  FREQUENCY_OPTIONS,
  TIMING_OPTIONS,
  ROUTE_OPTIONS,
  DISCONTINUATION_REASONS,
  INTERACTION_SEVERITY_COLORS,
  INTERACTION_SEVERITY_LABELS,
} from '../../core/models/medication.model';
import {
  Medicine,
  SaltInteractionResult,
  DuplicateSaltWarning,
  MedicineIdentificationResult,
  formatComposition,
  formatLabEffects,
} from '../../core/models/medicine.model';
import { MedicationTip, getMedicationIcon } from '../../core/models/medication-tip.model';
import {
  MedicationAdherence,
  MedicationIncident,
  MedicationAdherenceStats,
  DailyAdherenceSummary,
  AdherenceInsight,
  AdherenceStatus,
  SkipReason,
  IncidentType,
  IncidentSeverity,
  IncidentAction,
  DailySlot,
  ADHERENCE_STATUS_CONFIG,
  SKIP_REASON_LABELS,
  INCIDENT_TYPE_LABELS,
  INCIDENT_SEVERITY_LABELS,
  INCIDENT_SEVERITY_COLORS,
  INCIDENT_ACTION_LABELS,
  COMMON_SIDE_EFFECTS,
} from '../../core/models/medication-adherence.model';

type TabId = 'current' | 'history' | 'interactions' | 'schedule' | 'adherence' | 'side_effects' | 'ai_review';
type AddMethod = 'search' | 'photo' | 'manual';

interface TimelineSlot {
  key: string;
  label: string;
  emoji: string;
  time: string;
  isMeal: boolean;
  meds: MedicationRecord[];
}

@Component({
  selector: 'app-medications',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <div class="animate-fade-in">
      <!-- Page Header -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div>
          <h1 class="font-display text-2xl font-bold text-gray-900">Medications</h1>
          <p class="text-sm text-gray-500 mt-1">Track your medications, check interactions, and manage your daily schedule</p>
        </div>
        <a routerLink="/medicine-database"
          class="px-4 py-2 rounded-xl bg-primary-500 text-white text-sm font-medium hover:bg-primary-600 transition-colors w-full sm:w-auto shrink-0"
        >
          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"/>
          </svg>
          Search Medicine Database
        </a>
      </div>

      <!-- Interaction Alert Banner -->
      @if (severeInteractions().length > 0 || duplicateSalts().length > 0) {
        <div class="bg-danger-50 border border-danger-200 rounded-xl p-4 mb-5 animate-slide-in">
          <div class="flex items-start gap-3">
            <div class="w-9 h-9 bg-danger-100 rounded-lg flex items-center justify-center shrink-0">
              <svg class="w-5 h-5 text-danger-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/>
              </svg>
            </div>
            <div>
              @if (severeInteractions().length > 0) {
                <h3 class="text-sm font-semibold text-danger-800">
                  {{ severeInteractions().length }} Severe Interaction{{ severeInteractions().length > 1 ? 's' : '' }} Detected
                </h3>
              }
              @if (duplicateSalts().length > 0) {
                <h3 class="text-sm font-semibold text-danger-800 mt-0.5">
                  {{ duplicateSalts().length }} Duplicate Salt{{ duplicateSalts().length > 1 ? 's' : '' }} Found
                </h3>
                @for (dup of duplicateSalts(); track dup.salt) {
                  <p class="text-xs text-danger-600 mt-0.5">{{ dup.salt }} found in: {{ dup.found_in.join(', ') }}</p>
                }
              }
              <p class="text-xs text-danger-600 mt-0.5">Review the Interactions tab for details and recommendations.</p>
            </div>
          </div>
        </div>
      }

      <!-- AI Pharmacist Review Banner -->
      @if (currentMedications().length >= 1) {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-5 animate-slide-in" [class]="reviewService.hasReview() ? (getReviewRiskConfig().bgColor + ' border') : 'bg-gradient-to-r from-primary-50 to-blue-50 border-primary-200'">
          <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div class="flex items-start gap-3">
              <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" [class]="reviewService.hasReview() ? 'bg-white/80' : 'bg-primary-100'">
                @if (reviewService.reviewing()) {
                  <svg class="animate-spin h-5 w-5 text-primary-600" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                  </svg>
                } @else if (reviewService.hasReview()) {
                  <span class="text-lg">{{ getReviewRiskConfig().icon }}</span>
                } @else {
                  <svg class="w-5 h-5 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5"/></svg>
                }
              </div>
              <div>
                @if (reviewService.reviewing()) {
                  <h3 class="text-sm font-semibold text-primary-800">AI Pharmacist Analyzing Your Medications...</h3>
                  <p class="text-xs text-primary-600 mt-0.5">Checking interactions, timing, nutrients, and more. This may take a minute.</p>
                } @else if (reviewService.hasReview()) {
                  <h3 class="text-sm font-semibold" [class]="getReviewRiskConfig().color">
                    {{ getReviewRiskConfig().label }} — {{ reviewService.reviewData()?.summary?.substring(0, 100) }}{{ (reviewService.reviewData()?.summary?.length ?? 0) > 100 ? '...' : '' }}
                  </h3>
                  <p class="text-xs text-gray-500 mt-0.5">
                    {{ reviewService.criticalAlertCount() > 0 ? reviewService.criticalAlertCount() + ' alerts • ' : '' }}{{ reviewService.interactionCount() }} interactions found • Reviewed {{ reviewService.getReviewAge() }}
                    @if (reviewService.needsReview()) {
                      <span class="text-warning-600 font-medium ml-1">• Medications changed since last review</span>
                    }
                  </p>
                } @else {
                  <h3 class="text-sm font-semibold text-primary-800">AI Pharmacist Review</h3>
                  <p class="text-xs text-primary-600 mt-0.5">Get a comprehensive analysis of drug interactions, timing optimization, nutrient depletions, and more.</p>
                }
              </div>
            </div>
            <div class="flex items-center gap-2 shrink-0">
              @if (reviewService.hasReview()) {
                <button (click)="activeTab.set('ai_review')" class="px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-xs font-medium hover:bg-gray-200 transition-colors !py-2">View Results</button>
                <button (click)="runAIReview()" [disabled]="reviewService.reviewing()" class="px-3 py-1.5 rounded-lg text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors !py-2">
                  <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182"/></svg>
                  Refresh
                </button>
              } @else {
                <button (click)="runAIReview()" [disabled]="reviewService.reviewing()" class="px-4 py-2 rounded-xl bg-primary-500 text-white text-sm font-medium hover:bg-primary-600 transition-colors text-xs !py-2">
                  @if (reviewService.reviewing()) {
                    Analyzing...
                  } @else {
                    Run AI Review
                  }
                </button>
              }
            </div>
          </div>
          @if (reviewService.reviewError()) {
            <p class="text-xs text-danger-600 mt-2">{{ reviewService.reviewError() }}</p>
          }
        </div>
      }

      <!-- Tabs -->
      <div class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
        <div class="flex gap-1 overflow-x-auto p-1 border-b border-gray-100">
          @for (tab of tabs; track tab.id) {
            <button
              (click)="activeTab.set(tab.id)"
              [class]="'tab-item ' + (activeTab() === tab.id ? 'tab-active' : 'tab-inactive')"
            >
              <span class="w-4 h-4" [innerHTML]="tab.icon"></span>
              {{ tab.label }}
              @if (tab.id === 'current' && currentMedications().length > 0) {
                <span class="px-2 py-0.5 rounded-full bg-primary-100 text-primary-700 text-xs font-medium text-[10px] ml-1">{{ currentMedications().length }}</span>
              }
              @if (tab.id === 'interactions' && (severeInteractions().length > 0 || duplicateSalts().length > 0)) {
                <span class="px-2 py-0.5 rounded-full bg-danger-100 text-danger-700 text-xs font-medium text-[10px] ml-1">{{ severeInteractions().length + duplicateSalts().length }}</span>
              }
              @if (tab.id === 'ai_review' && reviewService.criticalAlertCount() > 0) {
                <span class="px-2 py-0.5 rounded-full bg-danger-100 text-danger-700 text-xs font-medium text-[10px] ml-1">{{ reviewService.criticalAlertCount() }}</span>
              }
            </button>
          }
        </div>

        <!-- Tab Content -->
        <div class="p-6">
          @if (loading()) {
            <div class="flex items-center justify-center py-16">
              <svg class="animate-spin h-8 w-8 text-primary-600" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
              </svg>
            </div>
          } @else {
            @switch (activeTab()) {
              <!-- ============================
                   CURRENT TAB
                   ============================ -->
              @case ('current') {
                @if (currentMedications().length === 0) {
                  <div class="text-center">
                    <div class="empty-state-icon">
                      <svg class="w-8 h-8 text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 12c0-1.232-.046-2.453-.138-3.662a4.006 4.006 0 00-3.7-3.7 48.678 48.678 0 00-7.324 0 4.006 4.006 0 00-3.7 3.7c-.017.22-.032.441-.046.662M19.5 12l3-3m-3 3l-3-3m-12 3c0 1.232.046 2.453.138 3.662a4.006 4.006 0 003.7 3.7 48.656 48.656 0 007.324 0 4.006 4.006 0 003.7-3.7c.017-.22.032-.441.046-.662M4.5 12l3 3m-3-3l-3 3"/>
                      </svg>
                    </div>
                    <h3 class="empty-state-title">No current medications</h3>
                    <p class="text-sm text-gray-500 mb-5">Search and add medicines from the Medicine Database to start tracking.</p>
                    <a routerLink="/medicine-database" class="px-4 py-2 rounded-xl bg-primary-500 text-white text-sm font-medium hover:bg-primary-600 transition-colors inline-flex">
                      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607z"/></svg>
                      Search Medicine Database
                    </a>
                  </div>
                } @else {
                  <div class="space-y-3">
                    @for (med of currentMedications(); track med.id) {
                      <div [class]="'hover:shadow-md transition-shadow p-4 ' + (isMedType(med) ? '!border-l-[3px] !border-l-primary-400' : '!border-l-[3px] !border-l-accent-400')">
                        <div class="flex items-start justify-between">
                          <div class="flex items-start gap-3 flex-1 min-w-0">
                            <div [class]="'w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-lg ' + (isMedType(med) ? 'bg-primary-50' : 'bg-accent-50')">
                              {{ getMedIcon(med) }}
                            </div>
                            <div class="flex-1 min-w-0">
                              <div class="flex items-center gap-2 flex-wrap">
                                <h3 class="text-sm font-semibold text-gray-900">{{ med.medication_name }}</h3>
                                @if (med.medicine && med.medicine.drug_class) {
                                  <span class="px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 text-xs font-medium text-[10px]">{{ med.medicine.drug_class }}</span>
                                }
                                @if (getReviewWarning(med.medication_name); as warning) {
                                  <span [class]="'badge text-[10px] ' + getWarningSeverityBadge(warning.severity)" [title]="warning.top_warning">
                                    {{ warning.warning_count }} {{ warning.warning_count === 1 ? 'alert' : 'alerts' }}
                                  </span>
                                }
                              </div>

                              <!-- Salt Composition Line (from medicine database) -->
                              @if (med.medicine && med.medicine.generic_composition && med.medicine.generic_composition.length) {
                                <p class="text-xs mt-0.5 font-medium text-gray-500">
                                  {{ getCompositionLine(med.medicine!) }}
                                </p>
                              } @else if (med.generic_name) {
                                <p class="text-xs mt-0.5 text-gray-400">({{ med.generic_name }})</p>
                              }

                              <div class="flex flex-wrap items-center gap-1.5 mt-1.5">
                                @if (med.dosage) {
                                  <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium">{{ med.dosage }}</span>
                                }
                                @if (med.frequency) {
                                  <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium">{{ med.frequency }}</span>
                                }
                                @if (med.timing_instructions) {
                                  <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium">{{ med.timing_instructions }}</span>
                                }
                              </div>

                              <div class="flex flex-wrap items-center gap-3 mt-2 text-xs text-gray-400">
                                @if (med.reason_purpose) {
                                  <span>For: {{ med.reason_purpose }}</span>
                                }
                                @if (med.start_date) {
                                  <span>Since {{ formatDate(med.start_date) }}</span>
                                }
                                <span>{{ getDuration(med.start_date) }}</span>
                              </div>

                              <!-- Lab Impact Section (from medicine database) -->
                              @if (getLabEffectsForMed(med).length > 0) {
                                <div class="flex flex-wrap items-center gap-1.5 mt-2">
                                  <span class="text-[10px] font-semibold uppercase text-gray-400">Lab Impact:</span>
                                  @for (effect of getLabEffectsForMed(med); track effect) {
                                    <span class="text-[10px] px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 border border-amber-200 font-medium">{{ effect }}</span>
                                  }
                                </div>
                              }
                            </div>
                          </div>
                          <div class="flex items-center gap-1.5 shrink-0 ml-3">
                            <span [class]="'px-2 py-0.5 rounded-full text-xs font-medium ' + (isMedType(med) ? 'bg-primary-100 text-primary-700' : 'bg-green-100 text-green-700')">
                              {{ getTypeLabel(med.medication_type) }}
                            </span>
                            @if (med.prescribed_by_doctor) {
                              <span class="px-2 py-0.5 rounded-full bg-purple-100 text-purple-700 text-xs font-medium">Rx</span>
                            } @else {
                              <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium">Self</span>
                            }
                          </div>
                        </div>
                        <div class="flex items-center gap-1 mt-3 pt-3 border-t border-gray-50">
                          <button (click)="startEdit(med)" class="px-3 py-1.5 rounded-lg text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors">Edit</button>
                          <button (click)="pauseMedication(med)" class="px-3 py-1.5 rounded-lg text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors !text-warning-600 hover:!bg-warning-50">Pause</button>
                          <button (click)="openDiscontinue(med)" class="px-3 py-1.5 rounded-lg text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors !text-danger-600 hover:!bg-danger-50">Discontinue</button>
                          <button (click)="deleteMedication(med)" class="px-3 py-1.5 rounded-lg text-gray-400 text-xs font-medium hover:bg-gray-100 transition-colors hover:!text-danger-500 hover:!bg-danger-50 ml-auto">
                            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                          </button>
                        </div>
                      </div>
                    }
                  </div>
                }
              }

              <!-- ============================
                   HISTORY TAB
                   ============================ -->
              @case ('history') {
                @if (historyMedications().length === 0) {
                  <div class="text-center">
                    <div class="empty-state-icon">
                      <svg class="w-7 h-7 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                    </div>
                    <p class="text-sm text-gray-500">No medication history yet. Past medications will appear here when discontinued or completed.</p>
                  </div>
                } @else {
                  <div class="space-y-3">
                    @for (med of historyMedications(); track med.id) {
                      <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 opacity-80">
                        <div class="flex items-start justify-between">
                          <div class="flex items-start gap-3 flex-1 min-w-0">
                            <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0 text-lg grayscale bg-gray-100">
                              {{ getMedIcon(med) }}
                            </div>
                            <div class="flex-1">
                              <div class="flex items-center gap-2">
                                <h3 class="text-sm font-semibold text-gray-900">{{ med.medication_name }}</h3>
                                @if (med.generic_name) {
                                  <span class="text-xs text-gray-400">({{ med.generic_name }})</span>
                                }
                              </div>
                              <div class="flex flex-wrap items-center gap-1.5 mt-1.5">
                                @if (med.dosage) {
                                  <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium">{{ med.dosage }}</span>
                                }
                                @if (med.frequency) {
                                  <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium">{{ med.frequency }}</span>
                                }
                              </div>
                              <div class="flex flex-wrap items-center gap-3 mt-2 text-xs text-gray-400">
                                @if (med.start_date) { <span>{{ formatDate(med.start_date) }}</span> }
                                @if (med.end_date) { <span>to {{ formatDate(med.end_date) }}</span> }
                                @if (med.start_date) { <span>({{ getDuration(med.start_date, med.end_date) }})</span> }
                                @if (med.discontinuation_reason) {
                                  <span class="text-warning-600">Stopped: {{ getDiscontinuationLabel(med.discontinuation_reason) }}</span>
                                }
                              </div>
                            </div>
                          </div>
                          <span [class]="'px-2 py-0.5 rounded-full text-xs font-medium ' + (med.status === 'paused' ? 'bg-amber-100 text-amber-700' : med.status === 'discontinued' ? 'bg-danger-100 text-danger-700' : 'bg-gray-100 text-gray-600')">
                            {{ getStatusLabel(med.status) }}
                          </span>
                        </div>
                        <div class="flex items-center gap-2 mt-3 pt-3 border-t border-gray-50">
                          @if (med.status === 'paused') {
                            <button (click)="resumeMedication(med)" class="px-3 py-1.5 rounded-lg text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors !text-accent-700 hover:!bg-accent-50">Resume</button>
                          }
                          <button (click)="deleteMedication(med)" class="px-3 py-1.5 rounded-lg text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors !text-danger-500 hover:!bg-danger-50 ml-auto">Delete</button>
                        </div>
                      </div>
                    }
                  </div>
                }
              }

              <!-- ============================
                   INTERACTIONS TAB
                   ============================ -->
              @case ('interactions') {
                @if (currentMedications().length < 2) {
                  <div class="text-center">
                    <div class="empty-state-icon">
                      <svg class="w-7 h-7 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>
                    </div>
                    <p class="text-sm text-gray-500">Add at least 2 medications to check for interactions.</p>
                  </div>
                } @else {
                  <!-- Duplicate Salt Warnings -->
                  @if (duplicateSalts().length > 0) {
                    <div class="mb-5">
                      <h3 class="text-sm font-semibold text-danger-800 mb-3 flex items-center gap-2">
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>
                        Duplicate Active Ingredients
                      </h3>
                      <div class="space-y-2">
                        @for (dup of duplicateSalts(); track dup.salt) {
                          <div class="rounded-xl border-2 border-danger-300 bg-danger-50 p-4">
                            <div class="flex items-start gap-3">
                              <div class="w-9 h-9 bg-danger-100 rounded-lg flex items-center justify-center shrink-0 text-lg">&#x1F6A8;</div>
                              <div>
                                <h4 class="text-sm font-bold text-danger-800">{{ dup.salt }} — Found in Multiple Medications</h4>
                                <p class="text-sm text-danger-700 mt-1">
                                  This active ingredient is present in: <strong>{{ dup.found_in.join(' AND ') }}</strong>
                                </p>
                                <p class="text-xs text-danger-600 mt-1.5 italic">
                                  Taking these together means you're getting a double dose of {{ dup.salt }}, which can increase the risk of side effects. Consult your doctor.
                                </p>
                              </div>
                            </div>
                          </div>
                        }
                      </div>
                    </div>
                  }

                  <!-- Salt-Level Interactions -->
                  @if (saltInteractions().length > 0) {
                    <div class="mb-5">
                      <h3 class="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
                        Salt-Level Interactions
                      </h3>
                      <div class="space-y-2">
                        @for (result of saltInteractions(); track $index) {
                          <div [class]="'rounded-xl border p-4 ' + getSaltSeverityColor(result.severity)">
                            <div class="flex items-start gap-3">
                              <div class="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-white/60">
                                <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                                  <path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/>
                                </svg>
                              </div>
                              <div class="flex-1">
                                <div class="flex items-center gap-2 mb-1 flex-wrap">
                                  <h4 class="text-sm font-semibold">{{ result.medications.join(' + ') }}</h4>
                                  <span class="badge bg-white/60 text-[10px] font-bold uppercase">{{ result.severity }}</span>
                                </div>
                                <p class="text-sm mt-1 opacity-90">{{ result.description }}</p>
                                <p class="text-sm mt-2 font-medium opacity-90">{{ result.recommendation }}</p>
                              </div>
                            </div>
                          </div>
                        }
                      </div>
                    </div>
                  }

                  <!-- Traditional Brand-Level Interactions -->
                  @if (interactions().length > 0) {
                    <div>
                      <h3 class="text-sm font-semibold text-gray-900 mb-3 flex items-center gap-2">
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>
                        Known Drug Interactions
                      </h3>
                      <div class="space-y-3">
                        @for (result of interactions(); track result.interaction.id) {
                          <div [class]="'rounded-xl border p-4 ' + getSeverityColor(result.interaction.severity)">
                            <div class="flex items-start gap-3">
                              <div class="w-9 h-9 rounded-lg flex items-center justify-center shrink-0 bg-white/60">
                                <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/>
                                </svg>
                              </div>
                              <div class="flex-1">
                                <div class="flex items-center gap-2 mb-1 flex-wrap">
                                  <h4 class="text-sm font-semibold">{{ result.medication1 }} + {{ result.medication2 }}</h4>
                                  <span class="badge bg-white/60 text-[10px] font-bold uppercase">{{ getSeverityLabel(result.interaction.severity) }}</span>
                                </div>
                                <p class="text-sm mt-1 opacity-90">{{ result.interaction.interaction_description }}</p>
                                <p class="text-sm mt-2 font-medium opacity-90">Recommendation: {{ result.interaction.recommendation }}</p>
                              </div>
                            </div>
                          </div>
                        }
                      </div>
                    </div>
                  }

                  <!-- All clear -->
                  @if (interactions().length === 0 && saltInteractions().length === 0 && duplicateSalts().length === 0) {
                    <div class="text-center">
                      <div class="empty-state-icon">
                        <svg class="w-8 h-8 text-accent-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                      </div>
                      <h3 class="empty-state-title">No Known Interactions</h3>
                      <p class="text-sm text-gray-500">Your current medications have no known interactions in our database.</p>
                    </div>
                  }
                }
              }

              <!-- ============================
                   SCHEDULE TAB — Beautiful Daily Chart
                   ============================ -->
              @case ('schedule') {
                @if (currentMedications().length === 0) {
                  <div class="text-center">
                    <div class="empty-state-icon">
                      <svg class="w-7 h-7 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
                    </div>
                    <p class="text-sm text-gray-500">No current medications to schedule.</p>
                  </div>
                } @else {
                  <!-- Schedule Header -->
                  <div class="flex items-center justify-between mb-6">
                    <div>
                      <h2 class="text-base font-bold font-display text-gray-900">Your Daily Schedule</h2>
                      <p class="text-xs mt-0.5 text-gray-400">{{ currentMedications().length }} medication{{ currentMedications().length !== 1 ? 's' : '' }} across your day</p>
                    </div>
                    <button (click)="printSchedule()" class="px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-xs font-medium hover:bg-gray-200 transition-colors no-print">
                      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                      Print Schedule
                    </button>
                  </div>

                  <!-- Timeline -->
                  <div class="relative">
                    <!-- Vertical timeline line -->
                    <div class="absolute left-[22px] top-4 bottom-4 w-0.5 bg-gradient-to-b from-amber-300 via-primary-300 to-indigo-300 rounded-full hidden md:block"></div>

                    <div class="space-y-2">
                      @for (slot of timelineSlots(); track slot.key) {
                        <div class="relative flex gap-4 items-start" [class.mb-1]="slot.meds.length === 0">
                          <!-- Time marker -->
                          <div class="flex flex-col items-center shrink-0 z-10 w-[44px]">
                            <div [class]="'w-10 h-10 rounded-xl flex items-center justify-center text-lg ' + (slot.meds.length > 0 ? (slot.isMeal ? 'bg-amber-100 shadow-sm' : 'bg-primary-50') : 'bg-gray-100')">
                              {{ slot.emoji }}
                            </div>
                          </div>

                          <!-- Content -->
                          <div class="flex-1 min-w-0 pb-3">
                            <!-- Slot header -->
                            <div class="flex items-center gap-2 mb-1.5">
                              <h3 [class]="'text-sm font-semibold ' + (slot.meds.length > 0 ? 'text-gray-900' : 'text-gray-400')">
                                {{ slot.label }}
                              </h3>
                              <span class="text-[11px] font-medium text-gray-400">{{ slot.time }}</span>
                              @if (slot.meds.length > 0) {
                                <span class="px-2 py-0.5 rounded-full bg-primary-100 text-primary-700 text-xs font-medium text-[10px]">{{ slot.meds.length }}</span>
                              }
                            </div>

                            <!-- Meal separator -->
                            @if (slot.isMeal && slot.meds.length > 0) {
                              <div class="h-px bg-amber-200/50 mb-2"></div>
                            }

                            <!-- Medication cards in this slot -->
                            @if (slot.meds.length > 0) {
                              <div class="space-y-2">
                                @for (med of slot.meds; track med.id) {
                                  <div [class]="'flex items-start gap-3 rounded-xl border p-3 ' + (isMedType(med) ? 'bg-primary-50/30 border-primary-100' : 'bg-accent-50/30 border-accent-100')">
                                    <div class="text-lg shrink-0 mt-0.5">{{ getMedIcon(med) }}</div>
                                    <div class="flex-1 min-w-0">
                                      <div class="flex items-center justify-between gap-2">
                                        <span class="text-sm font-semibold text-gray-900">{{ med.medication_name }}</span>
                                        @if (med.dosage) {
                                          <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium text-[10px] shrink-0">{{ med.dosage }}</span>
                                        }
                                      </div>
                                      @if (med.timing_instructions) {
                                        <p class="text-xs mt-0.5 text-gray-500">{{ med.timing_instructions }}</p>
                                      }
                                      <!-- Lab effect warning icons in schedule -->
                                      @if (getLabEffectsForMed(med).length > 0) {
                                        <div class="flex flex-wrap gap-1 mt-1.5">
                                          @for (effect of getLabEffectsForMed(med); track effect) {
                                            <span class="text-[9px] px-1 py-0.5 rounded bg-amber-50 text-amber-600 border border-amber-100">{{ effect }}</span>
                                          }
                                        </div>
                                      }
                                      <!-- Intelligent tip -->
                                      @if (getTipForMed(med)) {
                                        <div class="mt-2 bg-white/80 rounded-lg px-2.5 py-2 border border-gray-50">
                                          <p class="text-[11px] leading-relaxed text-gray-500">
                                            <span class="text-amber-500 mr-1">&#x1F4A1;</span>
                                            {{ getTipForMed(med) }}
                                          </p>
                                        </div>
                                      }
                                    </div>
                                  </div>
                                }
                              </div>
                            }
                          </div>
                        </div>
                      }
                    </div>

                    <!-- As Needed Section -->
                    @if (asNeededMeds().length > 0) {
                      <div class="mt-6 pt-4 border-t border-dashed border-gray-100">
                        <div class="flex items-center gap-2 mb-3">
                          <span class="text-lg">&#x23F0;</span>
                          <h3 class="text-sm font-semibold text-gray-900">As Needed</h3>
                          <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium text-[10px]">{{ asNeededMeds().length }}</span>
                        </div>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          @for (med of asNeededMeds(); track med.id) {
                            <div class="flex items-center gap-3 rounded-xl border border-gray-100 bg-gray-100 p-3">
                              <span class="text-lg">{{ getMedIcon(med) }}</span>
                              <div class="flex-1 min-w-0">
                                <span class="text-sm font-medium text-gray-900">{{ med.medication_name }}</span>
                                @if (med.dosage) {
                                  <span class="text-xs ml-1 text-gray-500">{{ med.dosage }}</span>
                                }
                                @if (med.reason_purpose) {
                                  <p class="text-xs mt-0.5 text-gray-400">{{ med.reason_purpose }}</p>
                                }
                              </div>
                            </div>
                          }
                        </div>
                      </div>
                    }

                    <!-- Interaction Warnings in Schedule -->
                    @if (interactions().length > 0) {
                      <div class="mt-6 pt-4 border-t border-dashed border-gray-100 no-print">
                        <div class="flex items-center gap-2 mb-3">
                          <span class="text-lg">&#x26A0;&#xFE0F;</span>
                          <h3 class="text-sm font-semibold text-warning-700">Spacing Reminders</h3>
                        </div>
                        <div class="space-y-2">
                          @for (result of interactions(); track result.interaction.id) {
                            <div class="flex items-start gap-2 bg-warning-50 border border-warning-200 rounded-lg px-3 py-2">
                              <span class="text-warning-500 text-sm mt-0.5">&#x26A0;&#xFE0F;</span>
                              <p class="text-xs text-warning-800">
                                <strong>{{ result.medication1 }}</strong> and <strong>{{ result.medication2 }}</strong>:
                                {{ result.interaction.recommendation }}
                              </p>
                            </div>
                          }
                        </div>
                      </div>
                    }
                  </div>
                }
              }

              <!-- ============================
                   ADHERENCE TAB — Daily Tracker + Calendar
                   ============================ -->
              @case ('adherence') {
                @if (currentMedications().length === 0) {
                  <div class="text-center">
                    <div class="empty-state-icon">
                      <svg class="w-7 h-7 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                    </div>
                    <p class="text-sm text-gray-500">No current medications to track adherence for.</p>
                  </div>
                } @else {

                  <!-- Today's Tracker -->
                  <div class="mb-8">
                    <div class="flex items-center justify-between mb-4">
                      <div>
                        <h2 class="text-base font-bold font-display text-gray-900">Today's Medications</h2>
                        <p class="text-xs mt-0.5 text-gray-400">{{ adherenceDate() === todayStr() ? 'Today' : formatDate(adherenceDate()) }} &middot; {{ dueTodayMeds().length }} medication{{ dueTodayMeds().length !== 1 ? 's' : '' }} due</p>
                      </div>
                      <div class="flex items-center gap-2">
                        <button (click)="prevAdherenceDay()" class="px-3 py-1.5 rounded-lg text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors p-1.5">
                          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>
                        </button>
                        <button (click)="adherenceDate.set(todayStr())" class="px-3 py-1.5 rounded-lg text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors" [disabled]="adherenceDate() === todayStr()">Today</button>
                        <button (click)="nextAdherenceDay()" class="px-3 py-1.5 rounded-lg text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors p-1.5" [disabled]="adherenceDate() === todayStr()">
                          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
                        </button>
                      </div>
                    </div>

                    @if (adherenceLoading()) {
                      <div class="flex items-center justify-center py-8">
                        <svg class="animate-spin h-6 w-6 text-primary-600" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg>
                      </div>
                    } @else {
                      <div class="space-y-2">
                        @for (med of dueTodayMeds(); track med.id) {
                          @let status = getAdherenceStatus(med.id!);
                          <div [class]="'rounded-xl border p-4 transition-all ' + (status === 'taken' ? 'bg-green-50/50 border-green-200' : status === 'missed' ? 'bg-red-50/50 border-red-200' : status === 'skipped' ? 'bg-amber-50/50 border-amber-200' : 'bg-white border-gray-200')">
                            <div class="flex items-center gap-3">
                              <div class="text-lg shrink-0">{{ getMedIcon(med) }}</div>
                              <div class="flex-1 min-w-0">
                                <div class="flex items-center gap-2">
                                  <span class="text-sm font-semibold text-gray-900">{{ med.medication_name }}</span>
                                  @if (med.dosage) {
                                    <span class="text-xs text-gray-500">{{ med.dosage }}</span>
                                  }
                                </div>
                                @if (med.timing_instructions) {
                                  <p class="text-xs mt-0.5 text-gray-400">{{ med.timing_instructions }}</p>
                                }
                                <!-- Streak badge -->
                                @let stats = getMedStats(med.id!);
                                @if (stats && stats.current_streak >= 3) {
                                  <span class="inline-flex items-center gap-1 text-[10px] mt-1 px-1.5 py-0.5 rounded-full bg-orange-100 text-orange-700 font-medium">
                                    &#x1F525; {{ stats.current_streak }} day streak
                                  </span>
                                }
                              </div>
                              <div class="flex items-center gap-1.5 shrink-0">
                                <button
                                  (click)="markAdherence(med.id!, 'taken')"
                                  [class]="'p-2 rounded-lg transition-all ' + (status === 'taken' ? 'bg-green-500 text-white shadow-sm' : 'bg-gray-100 text-gray-400 hover:bg-green-100 hover:text-green-600')"
                                  title="Taken"
                                >
                                  <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
                                </button>
                                <button
                                  (click)="markAdherence(med.id!, 'missed')"
                                  [class]="'p-2 rounded-lg transition-all ' + (status === 'missed' ? 'bg-red-500 text-white shadow-sm' : 'bg-gray-100 text-gray-400 hover:bg-red-100 hover:text-red-600')"
                                  title="Missed"
                                >
                                  <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                                </button>
                                <button
                                  (click)="showSkipPicker(med)"
                                  [class]="'p-2 rounded-lg transition-all ' + (status === 'skipped' ? 'bg-amber-500 text-white shadow-sm' : 'bg-gray-100 text-gray-400 hover:bg-amber-100 hover:text-amber-600')"
                                  title="Skip"
                                >
                                  <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 5l7 7-7 7M5 5l7 7-7 7"/></svg>
                                </button>
                                <button
                                  (click)="openIncidentForm(med)"
                                  class="p-2 rounded-lg bg-gray-100 text-gray-400 hover:bg-purple-100 hover:text-purple-600 transition-all"
                                  title="Report Side Effect"
                                >
                                  <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>
                                </button>
                              </div>
                            </div>
                          </div>
                        }
                      </div>

                      <!-- Daily Summary -->
                      @if (dayAdherenceEntries().length > 0) {
                        <div class="mt-4 flex items-center gap-3 bg-gray-100 rounded-xl p-3">
                          <div class="w-10 h-10 rounded-full flex items-center justify-center text-sm font-bold shrink-0"
                            [class]="takenCount() === dueTodayMeds().length ? 'bg-green-100 text-green-700' : takenCount() >= dueTodayMeds().length * 0.5 ? 'bg-amber-100 text-amber-700' : 'bg-red-100 text-red-700'"
                          >
                            {{ getAdherencePct() }}%
                          </div>
                          <div>
                            <p class="text-sm font-medium text-gray-900">{{ takenCount() }}/{{ dueTodayMeds().length }} taken today</p>
                            <p class="text-xs text-gray-500">{{ missedCount() }} missed &middot; {{ skippedCount() }} skipped</p>
                          </div>
                        </div>
                      }
                    }
                  </div>

                  <!-- Weekly Overview -->
                  @if (weeklyAdherenceStats().length > 0) {
                    <div class="mb-8">
                      <h3 class="text-sm font-semibold text-gray-900 mb-3">Weekly Overview</h3>
                      <div class="grid grid-cols-7 gap-1.5">
                        @for (day of weeklyAdherenceStats(); track day.date) {
                          <div class="text-center">
                            <p class="text-[10px] mb-1 text-gray-400">{{ getDayLabel(day.date) }}</p>
                            <div
                              [class]="'w-full aspect-square rounded-lg flex items-center justify-center text-xs font-bold cursor-pointer transition-all ' +
                                (day.adherence_pct >= 80 ? 'bg-green-100 text-green-700' :
                                 day.adherence_pct >= 50 ? 'bg-amber-100 text-amber-700' :
                                 day.adherence_pct > 0 ? 'bg-red-100 text-red-700' :
                                 'bg-gray-100 text-gray-400')"
                              (click)="adherenceDate.set(day.date); loadAdherenceForDate()"
                            >
                              {{ day.adherence_pct > 0 ? day.adherence_pct + '%' : '-' }}
                            </div>
                          </div>
                        }
                      </div>
                    </div>
                  }

                  <!-- Per-Medication Stats -->
                  @if (allMedStats().length > 0) {
                    <div class="mb-6">
                      <h3 class="text-sm font-semibold text-gray-900 mb-3">Per-Medication Adherence (30 days)</h3>
                      <div class="space-y-2">
                        @for (stats of allMedStats(); track stats.medication_id) {
                          <div class="flex items-center gap-3 p-3 rounded-xl border border-gray-100">
                            <div class="flex-1 min-w-0">
                              <div class="flex items-center gap-2">
                                <span class="text-sm font-medium text-gray-900">{{ stats.medication_name }}</span>
                                @if (stats.active_incidents > 0) {
                                  <span class="px-2 py-0.5 rounded-full bg-danger-100 text-danger-700 text-xs font-medium text-[10px]">{{ stats.active_incidents }} issue{{ stats.active_incidents > 1 ? 's' : '' }}</span>
                                }
                              </div>
                              <div class="w-full bg-gray-100 rounded-full h-2 mt-1.5">
                                <div
                                  class="h-2 rounded-full transition-all duration-500"
                                  [class]="stats.adherence_pct >= 80 ? 'bg-green-500' : stats.adherence_pct >= 50 ? 'bg-amber-500' : 'bg-red-500'"
                                  [style.width.%]="stats.adherence_pct"
                                ></div>
                              </div>
                              <div class="flex items-center gap-3 mt-1 text-[10px] text-gray-400">
                                <span>{{ stats.taken_count }} taken</span>
                                <span>{{ stats.missed_count }} missed</span>
                                @if (stats.current_streak > 0) {
                                  <span class="text-orange-600 font-medium">&#x1F525; {{ stats.current_streak }}d streak</span>
                                }
                              </div>
                            </div>
                            <div class="text-right shrink-0">
                              <span class="text-lg font-bold" [class]="stats.adherence_pct >= 80 ? 'text-green-600' : stats.adherence_pct >= 50 ? 'text-amber-600' : 'text-red-600'">
                                {{ stats.adherence_pct }}%
                              </span>
                            </div>
                          </div>
                        }
                      </div>
                    </div>
                  }

                  <!-- Insights -->
                  @if (adherenceInsights().length > 0) {
                    <div>
                      <h3 class="text-sm font-semibold text-gray-900 mb-3">Insights</h3>
                      <div class="space-y-2">
                        @for (insight of adherenceInsights(); track $index) {
                          <div [class]="'flex items-start gap-3 rounded-xl border p-3 ' + (insight.type === 'warning' ? 'bg-red-50 border-red-200' : insight.type === 'celebration' ? 'bg-green-50 border-green-200' : insight.type === 'pattern' ? 'bg-purple-50 border-purple-200' : 'bg-blue-50 border-blue-200')">
                            <span class="text-lg">{{ insight.icon }}</span>
                            <div>
                              <h4 class="text-sm font-semibold text-gray-900">{{ insight.title }}</h4>
                              <p class="text-xs mt-0.5 text-gray-500">{{ insight.message }}</p>
                            </div>
                          </div>
                        }
                      </div>
                    </div>
                  }
                }
              }

              <!-- ============================
                   SIDE EFFECTS TAB
                   ============================ -->
              @case ('side_effects') {
                <!-- Report New Incident Button -->
                <div class="flex items-center justify-between mb-5">
                  <div>
                    <h2 class="text-base font-bold font-display text-gray-900">Side Effects & Incidents</h2>
                    <p class="text-xs mt-0.5 text-gray-400">Track adverse reactions and medication issues</p>
                  </div>
                  <button (click)="openIncidentForm()" class="px-4 py-2 rounded-xl bg-primary-500 text-white text-sm font-medium hover:bg-primary-600 transition-colors text-xs">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
                    Report Issue
                  </button>
                </div>

                <!-- Unresolved Incidents -->
                @if (unresolvedIncidents().length > 0) {
                  <div class="mb-6">
                    <h3 class="text-sm font-semibold text-red-700 mb-3 flex items-center gap-2">
                      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>
                      Active Issues ({{ unresolvedIncidents().length }})
                    </h3>
                    <div class="space-y-2">
                      @for (inc of unresolvedIncidents(); track inc.id) {
                        <div [class]="'rounded-xl border p-4 ' + getIncidentSeverityColor(inc.severity)">
                          <div class="flex items-start justify-between gap-3">
                            <div class="flex-1">
                              <div class="flex items-center gap-2 flex-wrap mb-1">
                                <span class="text-sm font-semibold">{{ inc.medication?.medication_name || 'Unknown' }}</span>
                                <span class="badge bg-white/60 text-[10px] font-bold uppercase">{{ inc.severity }}</span>
                                <span class="badge bg-white/40 text-[10px]">{{ getIncidentTypeLabel(inc.incident_type) }}</span>
                              </div>
                              <p class="text-sm opacity-90">{{ inc.description }}</p>
                              @if (inc.symptoms.length > 0) {
                                <div class="flex flex-wrap gap-1 mt-2">
                                  @for (s of inc.symptoms; track s) {
                                    <span class="text-[10px] px-1.5 py-0.5 rounded-md bg-white/60 font-medium">{{ s }}</span>
                                  }
                                </div>
                              }
                              <div class="flex items-center gap-3 mt-2 text-[10px] opacity-70">
                                <span>{{ formatDate(inc.occurred_at) }}</span>
                                @if (inc.action_taken) {
                                  <span>Action: {{ getActionLabel(inc.action_taken) }}</span>
                                }
                              </div>
                            </div>
                            <button (click)="resolveIncident(inc.id)" class="px-3 py-1.5 rounded-lg text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors !text-green-700 hover:!bg-green-100 shrink-0">
                              Resolve
                            </button>
                          </div>
                        </div>
                      }
                    </div>
                  </div>
                }

                <!-- Resolved Incidents -->
                @if (resolvedIncidents().length > 0) {
                  <div>
                    <h3 class="text-sm font-semibold text-gray-500 mb-3">Resolved ({{ resolvedIncidents().length }})</h3>
                    <div class="space-y-2">
                      @for (inc of resolvedIncidents(); track inc.id) {
                        <div class="rounded-xl border border-gray-100 bg-gray-100 p-4 opacity-70">
                          <div class="flex items-center gap-2 flex-wrap mb-1">
                            <span class="text-sm font-medium text-gray-900">{{ inc.medication?.medication_name || 'Unknown' }}</span>
                            <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium text-[10px]">{{ inc.severity }}</span>
                            <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium text-[10px]">{{ getIncidentTypeLabel(inc.incident_type) }}</span>
                            <span class="px-2 py-0.5 rounded-full bg-green-100 text-green-700 text-xs font-medium text-[10px]">Resolved</span>
                          </div>
                          <p class="text-sm text-gray-500">{{ inc.description }}</p>
                          <p class="text-[10px] mt-1 text-gray-400">{{ formatDate(inc.occurred_at) }}</p>
                        </div>
                      }
                    </div>
                  </div>
                }

                <!-- Empty State -->
                @if (allIncidents().length === 0) {
                  <div class="text-center">
                    <div class="empty-state-icon">
                      <svg class="w-8 h-8 text-accent-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                    </div>
                    <h3 class="empty-state-title">No Issues Reported</h3>
                    <p class="text-sm text-gray-500">If you experience side effects, report them here for tracking.</p>
                  </div>
                }
              }

              <!-- ============================
                   AI REVIEW TAB
                   ============================ -->
              @case ('ai_review') {
                @if (!reviewService.hasReview() && !reviewService.reviewing()) {
                  <div class="text-center">
                    <div class="empty-state-icon">
                      <svg class="w-8 h-8 text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5"/></svg>
                    </div>
                    <h3 class="empty-state-title">AI Pharmacist Review</h3>
                    <p class="text-sm text-gray-500 mb-5 max-w-md mx-auto">Get a comprehensive analysis of your entire medication regimen — interactions, timing, nutrient depletions, and personalized recommendations.</p>
                    <button (click)="runAIReview()" [disabled]="reviewService.reviewing()" class="px-4 py-2 rounded-xl bg-primary-500 text-white text-sm font-medium hover:bg-primary-600 transition-colors">
                      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082"/></svg>
                      Run Analysis
                    </button>
                  </div>
                } @else if (reviewService.reviewing()) {
                  <div class="flex items-center justify-center py-16">
                    <div class="text-center">
                      <svg class="animate-spin h-10 w-10 text-primary-600 mx-auto mb-4" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                      </svg>
                      <h3 class="text-sm font-semibold text-gray-900">Analyzing {{ currentMedications().length }} medications...</h3>
                      <p class="text-xs mt-1 text-gray-500">Checking interactions, nutrient depletions, timing conflicts, and more.</p>
                    </div>
                  </div>
                } @else if (reviewService.reviewData()) {
                  <div class="space-y-6">
                    <!-- Summary + Risk Badge -->
                    <div class="flex items-start gap-3 p-4 rounded-xl border" [class]="getReviewRiskConfig().bgColor">
                      <span class="text-2xl">{{ getReviewRiskConfig().icon }}</span>
                      <div class="flex-1">
                        <div class="flex items-center gap-2">
                          <h3 class="text-sm font-bold" [class]="getReviewRiskConfig().color">{{ getReviewRiskConfig().label }}</h3>
                          <span class="text-xs text-gray-400">{{ reviewService.getReviewAge() }}</span>
                        </div>
                        <p class="text-sm mt-1 text-gray-900">{{ reviewService.reviewData()!.summary }}</p>
                      </div>
                      <div class="flex gap-2 shrink-0">
                        <button (click)="openDoctorReport()" class="px-3 py-1.5 rounded-lg text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors" title="Share with doctor">
                          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z"/></svg>
                          Doctor Report
                        </button>
                        <button (click)="runAIReview()" [disabled]="reviewService.reviewing()" class="px-3 py-1.5 rounded-lg text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors">
                          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M16.023 9.348h4.992v-.001M2.985 19.644v-4.992m0 0h4.992m-4.993 0l3.181 3.183a8.25 8.25 0 0013.803-3.7M4.031 9.865a8.25 8.25 0 0113.803-3.7l3.181 3.182"/></svg>
                          Refresh
                        </button>
                      </div>
                    </div>

                    <!-- Critical Alerts -->
                    @if (reviewService.reviewData()!.critical_alerts.length > 0) {
                      <div>
                        <h3 class="text-sm font-bold text-danger-800 mb-3 flex items-center gap-1.5">
                          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>
                          Critical Alerts ({{ reviewService.reviewData()!.critical_alerts.length }})
                        </h3>
                        <div class="space-y-2">
                          @for (alert of reviewService.reviewData()!.critical_alerts; track alert.title) {
                            <div class="p-3 rounded-xl border border-danger-200 bg-danger-50">
                              <div class="flex items-start gap-2">
                                <span class="text-danger-600 font-bold text-sm shrink-0">{{ alert.severity === 'critical' ? '🚨' : '⚠' }}</span>
                                <div>
                                  <h4 class="text-sm font-semibold text-danger-800">{{ alert.title }}</h4>
                                  <p class="text-xs text-danger-700 mt-1">{{ alert.description }}</p>
                                  <p class="text-xs text-danger-600 mt-1.5 font-medium">Medications: {{ alert.medications.join(', ') }}</p>
                                  <p class="text-xs text-danger-800 mt-1 font-semibold bg-danger-100 inline-block px-2 py-0.5 rounded">Action: {{ alert.action_needed }}</p>
                                </div>
                              </div>
                            </div>
                          }
                        </div>
                      </div>
                    }

                    <!-- Drug Interactions -->
                    @if (reviewService.reviewData()!.interactions.length > 0) {
                      <div>
                        <h3 class="text-sm font-bold text-gray-900 mb-3 flex items-center gap-1.5">
                          <svg class="w-4 h-4 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>
                          Drug Interactions ({{ reviewService.reviewData()!.interactions.length }})
                        </h3>
                        <div class="space-y-2">
                          @for (interaction of reviewService.reviewData()!.interactions; track interaction.drug1 + interaction.drug2) {
                            <div class="p-3 rounded-xl border" [class]="getInteractionBorderClass(interaction.severity)">
                              <div class="flex items-start justify-between gap-2">
                                <div>
                                  <div class="flex items-center gap-2 flex-wrap">
                                    <span class="text-sm font-semibold text-gray-900">{{ interaction.drug1 }}</span>
                                    <span class="text-xs text-gray-400">+</span>
                                    <span class="text-sm font-semibold text-gray-900">{{ interaction.drug2 }}</span>
                                    <span [class]="'badge text-[10px] ' + getInteractionSeverityBadge(interaction.severity)">{{ interaction.severity }}</span>
                                    <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium text-[10px]">{{ interaction.type }}</span>
                                  </div>
                                  @if (reviewExpandedInteraction() === (interaction.drug1 + interaction.drug2)) {
                                    <div class="mt-2 space-y-1.5">
                                      <p class="text-xs text-gray-500"><strong>Mechanism:</strong> {{ interaction.mechanism }}</p>
                                      <p class="text-xs text-gray-500"><strong>Clinical Effect:</strong> {{ interaction.clinical_effect }}</p>
                                      <p class="text-xs font-medium text-gray-900"><strong>Recommendation:</strong> {{ interaction.recommendation }}</p>
                                      <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium text-[10px]">Evidence: {{ interaction.evidence }}</span>
                                    </div>
                                  }
                                </div>
                                <button (click)="toggleInteractionDetail(interaction.drug1 + interaction.drug2)" class="px-3 py-1.5 rounded-lg text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors !p-1 shrink-0">
                                  <svg class="w-4 h-4" [class.rotate-180]="reviewExpandedInteraction() === (interaction.drug1 + interaction.drug2)" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                                </button>
                              </div>
                            </div>
                          }
                        </div>
                      </div>
                    }

                    <!-- Optimal Schedule -->
                    @if (reviewService.reviewData()!.timing_optimization) {
                      <div>
                        <h3 class="text-sm font-bold text-gray-900 mb-3 flex items-center gap-1.5">
                          <svg class="w-4 h-4 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                          Optimal Daily Schedule
                        </h3>
                        @if (reviewService.reviewData()!.timing_optimization.current_issues?.length) {
                          <div class="mb-3 p-3 bg-warning-50 border border-warning-200 rounded-xl">
                            <p class="text-xs font-semibold text-warning-700 mb-1">Current Issues:</p>
                            @for (issue of reviewService.reviewData()!.timing_optimization.current_issues; track issue) {
                              <p class="text-xs text-warning-600">• {{ issue }}</p>
                            }
                          </div>
                        }
                        <div class="space-y-2">
                          @for (slot of getScheduleSlots(); track slot.key) {
                            @if (slot.entries.length > 0) {
                              <div class="p-3 rounded-xl border border-gray-50 bg-gray-100">
                                <div class="flex items-center gap-2 mb-2">
                                  <span class="text-base">{{ slot.emoji }}</span>
                                  <span class="text-xs font-bold text-gray-900">{{ slot.label }}</span>
                                  <span class="text-[10px] text-gray-400">{{ slot.time }}</span>
                                </div>
                                @for (entry of slot.entries; track entry.name) {
                                  <div class="ml-7 mb-1.5 last:mb-0">
                                    <p class="text-sm font-medium text-gray-900">{{ entry.name }}</p>
                                    <p class="text-xs text-gray-500">{{ entry.instruction }}</p>
                                    <p class="text-[10px] italic text-gray-400">{{ entry.reason }}</p>
                                  </div>
                                }
                              </div>
                            }
                          }
                        </div>
                        @if (reviewService.reviewData()!.timing_optimization.spacing_rules?.length) {
                          <div class="mt-3 p-3 bg-blue-50 border border-blue-200 rounded-xl">
                            <p class="text-xs font-semibold text-blue-700 mb-1">Spacing Rules:</p>
                            @for (rule of reviewService.reviewData()!.timing_optimization.spacing_rules; track rule.reason) {
                              <p class="text-xs text-blue-600">• {{ rule.medications.join(' & ') }}: {{ rule.gap_hours }}h gap — {{ rule.reason }}</p>
                            }
                          </div>
                        }
                      </div>
                    }

                    <!-- Nutrient Analysis -->
                    @if (reviewService.reviewData()!.nutrient_analysis && ((reviewService.reviewData()!.nutrient_analysis.depletions?.length ?? 0) > 0 || (reviewService.reviewData()!.nutrient_analysis.excesses?.length ?? 0) > 0 || (reviewService.reviewData()!.nutrient_analysis.absorption_conflicts?.length ?? 0) > 0)) {
                      <div>
                        <h3 class="text-sm font-bold text-gray-900 mb-3 flex items-center gap-1.5">
                          <svg class="w-4 h-4 text-accent-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M3.75 13.5l10.5-11.25L12 10.5h8.25L9.75 21.75 12 13.5H3.75z"/></svg>
                          Nutrient Analysis
                        </h3>
                        @if ((reviewService.reviewData()!.nutrient_analysis.depletions?.length ?? 0) > 0) {
                          <h4 class="text-xs font-semibold uppercase mb-2 text-gray-500">Depletions</h4>
                          <div class="space-y-2 mb-4">
                            @for (dep of reviewService.reviewData()!.nutrient_analysis.depletions; track dep.nutrient) {
                              <div class="p-3 rounded-xl border border-amber-100 bg-amber-50/50">
                                <p class="text-sm font-medium text-gray-900">{{ dep.nutrient }}</p>
                                <p class="text-xs text-gray-500">Depleted by: {{ dep.caused_by.join(', ') }}</p>
                                <p class="text-xs text-gray-500">Symptoms: {{ dep.symptoms }}</p>
                                <p class="text-xs text-accent-700 font-medium mt-1">Suggestion: {{ dep.supplement_suggestion }}</p>
                              </div>
                            }
                          </div>
                        }
                        @if ((reviewService.reviewData()!.nutrient_analysis.excesses?.length ?? 0) > 0) {
                          <h4 class="text-xs font-semibold uppercase mb-2 text-gray-500">Excesses</h4>
                          <div class="space-y-2 mb-4">
                            @for (exc of reviewService.reviewData()!.nutrient_analysis.excesses; track exc.nutrient) {
                              <div class="p-3 rounded-xl border border-warning-100 bg-warning-50/50">
                                <p class="text-sm font-medium text-gray-900">{{ exc.nutrient }} — {{ exc.total_daily }}</p>
                                <p class="text-xs text-gray-500">Sources: {{ exc.sources.join(', ') }} | Safe limit: {{ exc.safe_limit }}</p>
                                <p class="text-xs text-warning-700 font-medium mt-1">{{ exc.recommendation }}</p>
                              </div>
                            }
                          </div>
                        }
                        @if ((reviewService.reviewData()!.nutrient_analysis.absorption_conflicts?.length ?? 0) > 0) {
                          <h4 class="text-xs font-semibold uppercase mb-2 text-gray-500">Absorption Conflicts</h4>
                          <div class="space-y-2">
                            @for (conflict of reviewService.reviewData()!.nutrient_analysis.absorption_conflicts; track conflict.nutrient) {
                              <div class="p-3 rounded-xl border border-blue-100 bg-blue-50/50">
                                <p class="text-sm font-medium text-gray-900">{{ conflict.nutrient }}</p>
                                <p class="text-xs text-gray-500">Blocked by: {{ conflict.blocker }}</p>
                                <p class="text-xs text-blue-700 font-medium mt-1">Solution: {{ conflict.solution }}</p>
                              </div>
                            }
                          </div>
                        }
                      </div>
                    }

                    <!-- Condition Contradictions -->
                    @if (reviewService.reviewData()!.condition_contradictions.length > 0) {
                      <div>
                        <h3 class="text-sm font-bold text-gray-900 mb-3">Condition Contradictions</h3>
                        <div class="space-y-2">
                          @for (c of reviewService.reviewData()!.condition_contradictions; track c.medication + c.condition) {
                            <div class="p-3 rounded-xl border border-danger-100 bg-danger-50/50">
                              <p class="text-sm font-medium text-gray-900">{{ c.medication }} vs {{ c.condition }}</p>
                              <p class="text-xs mt-0.5 text-gray-500">{{ c.risk }}</p>
                              <p class="text-xs text-danger-700 font-medium mt-1">{{ c.recommendation }}</p>
                            </div>
                          }
                        </div>
                      </div>
                    }

                    <!-- Lifestyle Warnings -->
                    @if (reviewService.reviewData()!.lifestyle_warnings.length > 0) {
                      <div>
                        <h3 class="text-sm font-bold text-gray-900 mb-3">Lifestyle Warnings</h3>
                        <div class="space-y-2">
                          @for (w of reviewService.reviewData()!.lifestyle_warnings; track w.medication + w.category) {
                            <div class="p-3 rounded-xl border border-gray-50">
                              <div class="flex items-center gap-2 mb-1">
                                <span class="text-sm">{{ getLifestyleEmoji(w.category) }}</span>
                                <span class="text-sm font-medium text-gray-900">{{ w.medication }}</span>
                                <span class="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600 text-xs font-medium text-[10px]">{{ w.category }}</span>
                              </div>
                              <p class="text-xs text-gray-500">{{ w.warning }}</p>
                              <p class="text-xs text-primary-700 font-medium mt-1">{{ w.recommendation }}</p>
                            </div>
                          }
                        </div>
                      </div>
                    }

                    <!-- Duration Alerts -->
                    @if (reviewService.reviewData()!.duration_alerts.length > 0) {
                      <div>
                        <h3 class="text-sm font-bold text-gray-900 mb-3">Duration Alerts</h3>
                        <div class="space-y-2">
                          @for (d of reviewService.reviewData()!.duration_alerts; track d.medication) {
                            <div class="p-3 rounded-xl border border-amber-100 bg-amber-50/50">
                              <p class="text-sm font-medium text-gray-900">{{ d.medication }} — {{ d.duration_months }} months</p>
                              <p class="text-xs mt-0.5 text-gray-500">{{ d.concern }}</p>
                              <p class="text-xs text-amber-700 font-medium mt-1">{{ d.recommendation }}</p>
                            </div>
                          }
                        </div>
                      </div>
                    }

                    <!-- Missing Companions -->
                    @if (reviewService.reviewData()!.missing_companions.length > 0) {
                      <div>
                        <h3 class="text-sm font-bold text-gray-900 mb-3">Suggested Additions</h3>
                        <div class="space-y-2">
                          @for (m of reviewService.reviewData()!.missing_companions; track m.current_medication + m.suggested_addition) {
                            <div class="p-3 rounded-xl border border-accent-100 bg-accent-50/50">
                              <p class="text-sm font-medium text-gray-900">Add: {{ m.suggested_addition }}</p>
                              <p class="text-xs text-gray-500">Because you take: {{ m.current_medication }}</p>
                              <p class="text-xs text-accent-700 font-medium mt-1">{{ m.reason }}</p>
                            </div>
                          }
                        </div>
                      </div>
                    }

                    <!-- Good Practices -->
                    @if (reviewService.reviewData()!.good_practices.length > 0) {
                      <div>
                        <h3 class="text-sm font-bold text-accent-700 mb-3 flex items-center gap-1.5">
                          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                          Good Practices
                        </h3>
                        <div class="space-y-1.5">
                          @for (practice of reviewService.reviewData()!.good_practices; track practice) {
                            <p class="text-xs text-accent-700 flex items-start gap-1.5">
                              <span class="shrink-0 mt-0.5">✓</span>
                              <span>{{ practice }}</span>
                            </p>
                          }
                        </div>
                      </div>
                    }
                  </div>
                }
              }
            }
          }
        </div>
      </div>

      <!-- ============================
           SKIP REASON PICKER MODAL
           ============================ -->
      @if (skipPickerMed()) {
        <div class="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" (click)="skipPickerMed.set(null)">
          <div class="bg-gray-50 rounded-2xl w-full max-w-sm p-6 shadow-xl animate-slide-in" (click)="$event.stopPropagation()">
            <h3 class="text-base font-semibold mb-2 text-gray-900">Skip Reason</h3>
            <p class="text-sm mb-4 text-gray-500">Why are you skipping {{ skipPickerMed()?.medication_name }}?</p>
            <div class="space-y-2">
              @for (reason of skipReasonOptions; track reason.value) {
                <button
                  (click)="confirmSkip(reason.value)"
                  class="w-full text-left px-4 py-3 rounded-xl border border-gray-100 hover:border-amber-400 hover:bg-amber-50 transition-all text-sm"
                >
                  {{ reason.label }}
                </button>
              }
            </div>
            <div class="mt-4">
              <button (click)="skipPickerMed.set(null)" class="px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-xs font-medium hover:bg-gray-200 transition-colors w-full">Cancel</button>
            </div>
          </div>
        </div>
      }

      <!-- ============================
           INCIDENT REPORT FORM MODAL
           ============================ -->
      @if (showIncidentForm()) {
        <div class="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" (click)="showIncidentForm.set(false)">
          <div class="bg-gray-50 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl animate-slide-in" (click)="$event.stopPropagation()">
            <div class="sticky top-0 bg-gray-50 border-b border-gray-50 px-6 py-4 rounded-t-2xl flex items-center justify-between z-10">
              <h2 class="text-base font-semibold text-gray-900">Report Side Effect / Issue</h2>
              <button (click)="showIncidentForm.set(false)" class="p-2 rounded-lg transition-colors text-gray-400">
                <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
            </div>
            <div class="p-6 space-y-4">
              <div>
                <label class="form-label">Medication *</label>
                <select [ngModel]="incidentForm().medication_id" (ngModelChange)="updateIncidentForm('medication_id', $event)" class="form-select">
                  <option value="">Select medication</option>
                  @for (med of currentMedications(); track med.id) {
                    <option [value]="med.id">{{ med.medication_name }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="form-label">Type *</label>
                <select [ngModel]="incidentForm().incident_type" (ngModelChange)="updateIncidentForm('incident_type', $event)" class="form-select">
                  @for (t of incidentTypeOptions; track t.value) {
                    <option [value]="t.value">{{ t.label }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="form-label">Severity *</label>
                <div class="grid grid-cols-4 gap-2">
                  @for (s of severityOptions; track s.value) {
                    <button
                      (click)="updateIncidentForm('severity', s.value)"
                      [class]="'rounded-lg border p-2 text-center text-xs font-medium transition-all ' + (incidentForm().severity === s.value ? getIncidentSeverityColor(s.value) + ' !border-2' : 'border-gray-100 hover:bg-gray-100')"
                    >
                      {{ s.label }}
                    </button>
                  }
                </div>
              </div>
              <div>
                <label class="form-label">Description *</label>
                <textarea
                  [ngModel]="incidentForm().description"
                  (ngModelChange)="updateIncidentForm('description', $event)"
                  rows="3" placeholder="Describe what happened..."
                  class="w-full px-3 py-2 rounded-xl bg-white border border-gray-100 text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                ></textarea>
              </div>
              <div>
                <label class="form-label">Symptoms</label>
                <div class="flex flex-wrap gap-1.5">
                  @for (symptom of commonSideEffects; track symptom) {
                    <button
                      (click)="toggleSymptom(symptom)"
                      [class]="'text-xs px-2 py-1 rounded-full border transition-all ' + (incidentForm().symptoms?.includes(symptom) ? 'bg-purple-100 border-purple-300 text-purple-700 font-medium' : 'border-gray-100 hover:bg-gray-100')"
                    >
                      {{ symptom }}
                    </button>
                  }
                </div>
              </div>
              <div>
                <label class="form-label">Action Taken</label>
                <select [ngModel]="incidentForm().action_taken" (ngModelChange)="updateIncidentForm('action_taken', $event)" class="form-select">
                  <option value="">Select</option>
                  @for (a of actionOptions; track a.value) {
                    <option [value]="a.value">{{ a.label }}</option>
                  }
                </select>
              </div>
            </div>
            <div class="sticky bottom-0 bg-gray-50 border-t border-gray-50 px-6 py-4 rounded-b-2xl flex items-center justify-end gap-3">
              <button (click)="showIncidentForm.set(false)" class="px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-xs font-medium hover:bg-gray-200 transition-colors">Cancel</button>
              <button
                (click)="submitIncident()"
                [disabled]="savingIncident() || !incidentForm().medication_id || !incidentForm().description?.trim()"
                class="px-4 py-2 rounded-xl bg-primary-500 text-white text-sm font-medium hover:bg-primary-600 transition-colors"
              >
                @if (savingIncident()) {
                  <svg class="animate-spin h-4 w-4" viewBox="0 0 24 24"><circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle><path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path></svg>
                }
                Report Issue
              </button>
            </div>
          </div>
        </div>
      }

      <!-- ============================
           ADD METHOD CHOOSER MODAL
           ============================ -->
      @if (showAddMethodChooser()) {
        <div class="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" (click)="showAddMethodChooser.set(false)">
          <div class="bg-gray-50 rounded-2xl w-full max-w-md p-6 shadow-xl animate-slide-in" (click)="$event.stopPropagation()">
            <h2 class="text-base font-semibold mb-1 text-gray-900">Add Medication</h2>
            <p class="text-sm mb-5 text-gray-500">How would you like to add your medication?</p>

            <div class="space-y-3">
              <!-- Search by Name -->
              <button
                (click)="selectAddMethod('search')"
                class="w-full flex items-center gap-4 rounded-xl border-2 border-gray-100 hover:border-primary-400 p-4 transition-all group text-left"
              >
                <div class="w-12 h-12 bg-primary-50 rounded-xl flex items-center justify-center shrink-0 group-hover:bg-primary-100 transition-colors">
                  <svg class="w-6 h-6 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                  </svg>
                </div>
                <div>
                  <h3 class="text-sm font-semibold text-gray-900">Search by Name</h3>
                  <p class="text-xs text-gray-500">Find from our database of 200+ medicines</p>
                </div>
              </button>

              <!-- Scan Photo -->
              <button
                (click)="selectAddMethod('photo')"
                class="w-full flex items-center gap-4 rounded-xl border-2 border-gray-100 hover:border-accent-400 p-4 transition-all group text-left"
              >
                <div class="w-12 h-12 bg-accent-50 rounded-xl flex items-center justify-center shrink-0 group-hover:bg-accent-100 transition-colors">
                  <svg class="w-6 h-6 text-accent-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/>
                    <path stroke-linecap="round" stroke-linejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/>
                  </svg>
                </div>
                <div>
                  <h3 class="text-sm font-semibold text-gray-900">Scan Photo</h3>
                  <p class="text-xs text-gray-500">Take a photo of the medicine strip or box</p>
                </div>
              </button>

              <!-- Manual Entry -->
              <button
                (click)="selectAddMethod('manual')"
                class="w-full flex items-center gap-4 rounded-xl border-2 border-gray-100 hover:border-gray-400 p-4 transition-all group text-left"
              >
                <div class="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center shrink-0 transition-colors text-gray-500">
                  <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/>
                  </svg>
                </div>
                <div>
                  <h3 class="text-sm font-semibold text-gray-900">Manual Entry</h3>
                  <p class="text-xs text-gray-500">Type in all medication details yourself</p>
                </div>
              </button>
            </div>
          </div>
        </div>
      }

      <!-- ============================
           ADD/EDIT FORM MODAL
           ============================ -->
      @if (showAddForm()) {
        <div class="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" (click)="closeAddForm()">
          <div class="bg-gray-50 rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl animate-slide-in" (click)="$event.stopPropagation()">
            <div class="sticky top-0 bg-gray-50 border-b border-gray-50 px-6 py-4 rounded-t-2xl flex items-center justify-between z-10">
              <h2 class="text-base font-semibold text-gray-900">
                {{ editingMedId() ? 'Edit Medication' : 'Add Medication' }}
              </h2>
              <button (click)="closeAddForm()" class="p-2 rounded-lg transition-colors text-gray-400">
                <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              </button>
            </div>

            <div class="p-6 space-y-4">
              <!-- Search Autocomplete (when addMethod is 'search') -->
              @if (addMethod() === 'search' && !selectedMedicine() && !editingMedId()) {
                <div class="relative">
                  <label class="form-label">Search Medicine Database</label>
                  <div class="relative">
                    <svg class="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
                    </svg>
                    <input
                      [ngModel]="searchTerm()"
                      (ngModelChange)="onSearchInput($event)"
                      type="text"
                      placeholder="Type medicine name (e.g., Dolo, Glycomet, Thyronorm...)"
                      class="w-full px-3 py-2 rounded-xl bg-white border border-gray-100 text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 !pl-10"
                      autocomplete="off"
                    />
                    @if (searching()) {
                      <svg class="absolute right-3 top-1/2 -translate-y-1/2 animate-spin h-4 w-4 text-primary-600" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                      </svg>
                    }
                  </div>

                  <!-- Search Results Dropdown -->
                  @if (showSearchDropdown() && searchResults().length > 0) {
                    <div class="absolute z-20 mt-1 w-full bg-gray-50 border border-gray-100 rounded-xl shadow-lg max-h-64 overflow-y-auto">
                      @for (result of searchResults(); track result.id) {
                        <button
                          (click)="selectSearchResult(result)"
                          class="w-full text-left px-4 py-3 hover:bg-primary-50 border-b border-gray-50 last:border-0 transition-colors"
                        >
                          <div class="flex items-center justify-between">
                            <span class="text-sm font-semibold text-gray-900">{{ result.brand_name }}</span>
                            @if (result.manufacturer) {
                              <span class="text-[10px] text-gray-400">{{ result.manufacturer }}</span>
                            }
                          </div>
                          @if (result.generic_composition?.length) {
                            <p class="text-xs mt-0.5 text-gray-500">{{ getCompositionLine(result) }}</p>
                          }
                          @if (result.drug_class) {
                            <span class="text-[10px] text-primary-600 font-medium">{{ result.drug_class }}</span>
                          }
                        </button>
                      }
                      <!-- Not found option -->
                      <button
                        (click)="switchToManual()"
                        class="w-full text-left px-4 py-3 hover:bg-gray-100 text-sm italic border-t border-gray-100 text-gray-500"
                      >
                        Not in database? Add manually...
                      </button>
                    </div>
                  }

                  @if (showSearchDropdown() && searchResults().length === 0 && searchTerm().length >= 2 && !searching()) {
                    <div class="absolute z-20 mt-1 w-full bg-gray-50 border border-gray-100 rounded-xl shadow-lg">
                      <div class="px-4 py-3 text-sm text-gray-500">
                        No medicines found for "{{ searchTerm() }}"
                      </div>
                      <button
                        (click)="switchToManual()"
                        class="w-full text-left px-4 py-3 hover:bg-gray-100 text-sm font-medium border-t border-gray-100 text-primary-600"
                      >
                        Add manually instead
                      </button>
                    </div>
                  }
                </div>
              }

              <!-- Selected Medicine Preview (from search) -->
              @if (selectedMedicine() && !editingMedId()) {
                <div class="bg-primary-50 border border-primary-200 rounded-xl p-4">
                  <div class="flex items-start justify-between">
                    <div>
                      <h3 class="text-sm font-bold text-primary-900">{{ selectedMedicine()!.brand_name }}</h3>
                      @if (selectedMedicine()!.generic_composition?.length) {
                        <p class="text-xs text-primary-700 mt-0.5">{{ getCompositionLine(selectedMedicine()!) }}</p>
                      }
                      @if (selectedMedicine()!.manufacturer) {
                        <p class="text-[10px] text-primary-500 mt-0.5">{{ selectedMedicine()!.manufacturer }}</p>
                      }
                    </div>
                    <button (click)="clearSelectedMedicine()" class="text-primary-400 hover:text-primary-600 p-1">
                      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                    </button>
                  </div>
                </div>
              }

              <!-- Photo Upload (when addMethod is 'photo') -->
              @if (addMethod() === 'photo' && !identificationResult() && !editingMedId()) {
                <div>
                  <label class="form-label">Take or Upload Medicine Photo</label>
                  @if (identifyingMedicine()) {
                    <div class="flex flex-col items-center justify-center py-10 border-2 border-dashed border-primary-300 rounded-xl bg-primary-50/50">
                      <svg class="animate-spin h-8 w-8 text-primary-600 mb-3" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                      </svg>
                      <p class="text-sm font-medium text-primary-700">Identifying medicine...</p>
                      <p class="text-xs text-primary-500 mt-1">Analyzing photo with AI</p>
                    </div>
                  } @else {
                    <label class="flex flex-col items-center justify-center py-10 border-2 border-dashed border-gray-100 rounded-xl hover:border-primary-400 cursor-pointer transition-colors bg-gray-100 hover:bg-primary-50/30">
                      <svg class="w-10 h-10 mb-2 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/>
                        <path stroke-linecap="round" stroke-linejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/>
                      </svg>
                      <p class="text-sm font-medium text-gray-900">Tap to take photo or browse</p>
                      <p class="text-xs mt-0.5 text-gray-400">Supports: JPG, PNG, WebP</p>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        (change)="onPhotoSelected($event)"
                        class="hidden"
                      />
                    </label>
                  }
                </div>
              }

              <!-- Photo Identification Result -->
              @if (identificationResult(); as idResult) {
                <div [class]="'border-2 rounded-xl p-4 ' + (idResult.identified ? 'border-accent-300 bg-accent-50' : 'border-amber-300 bg-amber-50')">
                  <!-- Confidence Header -->
                  <div class="flex items-center justify-between mb-3">
                    <div class="flex items-center gap-2">
                      @if (idResult.confidence >= 80) {
                        <svg class="w-5 h-5 text-accent-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                        <span class="text-sm font-semibold text-accent-800">High Confidence</span>
                      } @else if (idResult.confidence >= 50) {
                        <svg class="w-5 h-5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                        <span class="text-sm font-semibold text-blue-800">Medium Confidence</span>
                      } @else {
                        <svg class="w-5 h-5 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                        <span class="text-sm font-semibold text-amber-800">Low Confidence — Please verify</span>
                      }
                    </div>
                    <span class="text-xs font-mono px-2 py-0.5 rounded-full" [class]="idResult.confidence >= 80 ? 'bg-accent-200 text-accent-900' : idResult.confidence >= 50 ? 'bg-blue-200 text-blue-900' : 'bg-amber-200 text-amber-900'">
                      {{ idResult.confidence }}%
                    </span>
                  </div>

                  <!-- Medicine/Supplement Name & Manufacturer -->
                  <div class="flex items-start gap-2">
                    <span class="text-lg">{{ idResult.extracted_data.product_type === 'supplement' || idResult.extracted_data.product_type === 'vitamin' || idResult.extracted_data.product_type === 'herbal' ? '🌿' : '💊' }}</span>
                    <div class="flex-1">
                      <h3 class="text-base font-bold text-gray-900">{{ idResult.extracted_data.brand_name }}</h3>
                      @if (idResult.extracted_data.manufacturer) {
                        <p class="text-xs text-gray-500">by {{ idResult.extracted_data.manufacturer }}</p>
                      }
                    </div>
                  </div>

                  <!-- Generic Name / Active Ingredients -->
                  @if (idResult.extracted_data.generic_name) {
                    <p class="text-sm mt-2 font-medium bg-white/60 px-2 py-1 rounded text-gray-900">
                      {{ idResult.extracted_data.generic_name }}
                    </p>
                  } @else if (idResult.extracted_data.generic_composition?.length) {
                    <p class="text-sm mt-2 font-medium bg-white/60 px-2 py-1 rounded text-gray-900">
                      {{ formatExtractedComposition() }}
                    </p>
                  }

                  <!-- Type/Dosage/Strength/Category Badges -->
                  <div class="flex flex-wrap items-center gap-1.5 mt-2">
                    @if (idResult.extracted_data.product_type) {
                      <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800 capitalize">
                        {{ idResult.extracted_data.product_type }}
                      </span>
                    }
                    @if (idResult.extracted_data.dosage_form) {
                      <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-900 capitalize">
                        {{ idResult.extracted_data.dosage_form }}
                      </span>
                    }
                    @if (idResult.extracted_data.strength) {
                      <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-primary-100 text-primary-800">
                        {{ idResult.extracted_data.strength }}
                      </span>
                    }
                    @if (idResult.extracted_data.category && idResult.extracted_data.category !== 'other') {
                      <span class="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800 capitalize">
                        {{ idResult.extracted_data.category.replace('_', ' ') }}
                      </span>
                    }
                    @if (idResult.extracted_data.is_otc !== undefined) {
                      <span [class]="'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ' + (idResult.extracted_data.is_otc ? 'bg-accent-100 text-accent-800' : 'bg-red-100 text-red-800')">
                        {{ idResult.extracted_data.is_otc ? 'OTC' : 'Rx' }}
                      </span>
                    }
                  </div>

                  <!-- Pack Size & MRP -->
                  @if (idResult.extracted_data.pack_size || idResult.extracted_data.mrp) {
                    <div class="flex items-center gap-3 mt-2 text-xs text-gray-500">
                      @if (idResult.extracted_data.pack_size) {
                        <span>Pack: {{ idResult.extracted_data.pack_size }}</span>
                      }
                      @if (idResult.extracted_data.mrp) {
                        <span>MRP: ₹{{ idResult.extracted_data.mrp }}</span>
                      }
                    </div>
                  }

                  <!-- Expiry & Batch -->
                  @if (idResult.extracted_data.expiry_date || idResult.extracted_data.batch_number) {
                    <div class="flex items-center gap-3 mt-1 text-xs text-gray-500">
                      @if (idResult.extracted_data.expiry_date) {
                        <span>Exp: {{ idResult.extracted_data.expiry_date }}</span>
                      }
                      @if (idResult.extracted_data.batch_number) {
                        <span>Batch: {{ idResult.extracted_data.batch_number }}</span>
                      }
                    </div>
                  }

                  <!-- Key Claims -->
                  @if (idResult.extracted_data.key_claims?.length) {
                    <div class="flex flex-wrap gap-1 mt-2">
                      @for (claim of idResult.extracted_data.key_claims; track claim) {
                        <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium bg-accent-50 text-accent-700 border border-accent-200">
                          {{ claim }}
                        </span>
                      }
                    </div>
                  }

                  <!-- Special Instructions -->
                  @if (idResult.extracted_data.special_instructions) {
                    <p class="text-xs text-blue-700 bg-blue-50 px-2 py-1 rounded mt-2">
                      {{ idResult.extracted_data.special_instructions }}
                    </p>
                  }

                  <!-- AI Notes -->
                  @if (idResult.extracted_data.notes) {
                    <p class="text-xs italic mt-1 text-gray-500">
                      {{ idResult.extracted_data.notes }}
                    </p>
                  }

                  <!-- Error message if AI failed -->
                  @if (idResult.error) {
                    <p class="text-xs text-red-600 bg-red-50 px-2 py-1 rounded mt-2">
                      {{ idResult.error }}
                    </p>
                  }

                  <!-- Source & DB Match indicator -->
                  <div class="flex items-center gap-2 mt-2">
                    @if (idResult.source === 'local_db_match') {
                      <span class="inline-flex items-center gap-1 text-xs text-accent-700 bg-accent-50 px-2 py-0.5 rounded-full border border-accent-200">
                        <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
                        Found in local database
                      </span>
                    } @else if (idResult.source === 'ai_auto_saved') {
                      <span class="inline-flex items-center gap-1 text-xs text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full border border-blue-200">
                        <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
                        AI identified &amp; auto-saved to DB
                      </span>
                    } @else if (idResult.matched_medicine) {
                      <span class="inline-flex items-center gap-1 text-xs text-accent-700 bg-accent-50 px-2 py-0.5 rounded-full border border-accent-200">
                        <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
                        Matched in database
                      </span>
                    }
                    @if (idResult.matched_medicine?.scan_count) {
                      <span class="text-[10px] text-gray-400">Scanned {{ idResult.matched_medicine!.scan_count }}x</span>
                    }
                  </div>

                  <!-- Action Buttons -->
                  <div class="flex items-center gap-2 mt-3 pt-3 border-t border-gray-100">
                    <button (click)="confirmIdentification()" class="px-4 py-2 rounded-xl bg-primary-500 text-white text-sm font-medium hover:bg-primary-600 transition-colors text-xs">
                      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
                      Confirm & Add
                    </button>
                    <button (click)="editIdentification()" class="px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-xs font-medium hover:bg-gray-200 transition-colors">Edit</button>
                    <button (click)="retryPhoto()" class="px-3 py-1.5 rounded-lg text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors">Try Again</button>
                    @if (!idResult.matched_medicine && idResult.source !== 'ai_auto_saved') {
                      <button (click)="contributeToDatabase()" class="px-3 py-1.5 rounded-lg text-gray-600 text-xs font-medium hover:bg-gray-100 transition-colors !text-accent-700">
                        Contribute to DB
                      </button>
                    }
                  </div>
                </div>
              }

              <!-- Standard form fields — show for manual/photo mode or when medicine is selected -->
              @if (addMethod() !== 'search' || selectedMedicine() || editingMedId() || identificationResult()) {
                <div>
                  <label class="form-label">Medication / Supplement Name *</label>
                  <input
                    [ngModel]="formData().medication_name"
                    (ngModelChange)="updateForm('medication_name', $event)"
                    type="text" placeholder="e.g., Dolo 650, Vitamin D3"
                    class="w-full px-3 py-2 rounded-xl bg-white border border-gray-100 text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    [disabled]="!!selectedMedicine()"
                  />
                </div>

                <div>
                  <label class="form-label">Brand Name</label>
                  <input
                    [ngModel]="formData().brand_name"
                    (ngModelChange)="updateForm('brand_name', $event)"
                    type="text" placeholder="e.g., Swisse, Himalaya, Cipla, Micro Labs"
                    class="w-full px-3 py-2 rounded-xl bg-white border border-gray-100 text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    [disabled]="!!selectedMedicine()"
                  />
                </div>

                <div>
                  <label class="form-label">Generic Name</label>
                  <input
                    [ngModel]="formData().generic_name"
                    (ngModelChange)="updateForm('generic_name', $event)"
                    type="text" placeholder="e.g., Paracetamol 650mg"
                    class="w-full px-3 py-2 rounded-xl bg-white border border-gray-100 text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    [disabled]="!!selectedMedicine()"
                  />
                </div>

                <div class="grid grid-cols-2 gap-4">
                  <div>
                    <label class="form-label">Type</label>
                    <select
                      [ngModel]="formData().medication_type"
                      (ngModelChange)="updateForm('medication_type', $event)"
                      class="form-select"
                    >
                      @for (t of typeOptions; track t.value) {
                        <option [value]="t.value">{{ t.label }}</option>
                      }
                    </select>
                  </div>
                  <div>
                    <label class="form-label">Category</label>
                    <select
                      [ngModel]="formData().category"
                      (ngModelChange)="updateForm('category', $event)"
                      class="form-select"
                    >
                      @for (c of categoryOptions; track c.value) {
                        <option [value]="c.value">{{ c.label }}</option>
                      }
                    </select>
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-4">
                  <div>
                    <label class="form-label">Dosage</label>
                    <input
                      [ngModel]="formData().dosage"
                      (ngModelChange)="updateForm('dosage', $event)"
                      type="text" placeholder="e.g., 500mg"
                      class="w-full px-3 py-2 rounded-xl bg-white border border-gray-100 text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                  <div>
                    <label class="form-label">Frequency</label>
                    <select
                      [ngModel]="formData().frequency"
                      (ngModelChange)="updateForm('frequency', $event)"
                      class="form-select"
                    >
                      <option value="">Select</option>
                      @for (f of frequencyOptions; track f) {
                        <option [value]="f">{{ f }}</option>
                      }
                    </select>
                  </div>
                </div>

                <div class="grid grid-cols-2 gap-4">
                  <div>
                    <label class="form-label">Timing</label>
                    <select
                      [ngModel]="formData().timing_instructions"
                      (ngModelChange)="updateForm('timing_instructions', $event)"
                      class="form-select"
                    >
                      <option value="">Select</option>
                      @for (t of timingOptions; track t) {
                        <option [value]="t">{{ t }}</option>
                      }
                    </select>
                  </div>
                  <div>
                    <label class="form-label">Start Date</label>
                    <input
                      [ngModel]="formData().start_date"
                      (ngModelChange)="updateForm('start_date', $event)"
                      type="date"
                      class="w-full px-3 py-2 rounded-xl bg-white border border-gray-100 text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                    />
                  </div>
                </div>

                <div>
                  <label class="form-label">Prescribed by Doctor?</label>
                  <div class="flex gap-4 mt-1">
                    <label class="flex items-center gap-2 text-sm cursor-pointer">
                      <input type="radio" name="prescribed" [checked]="formData().prescribed_by_doctor === true" (change)="updateForm('prescribed_by_doctor', true)" class="text-primary-600 focus:ring-primary-500"/>
                      Yes
                    </label>
                    <label class="flex items-center gap-2 text-sm cursor-pointer">
                      <input type="radio" name="prescribed" [checked]="formData().prescribed_by_doctor === false" (change)="updateForm('prescribed_by_doctor', false)" class="text-primary-600 focus:ring-primary-500"/>
                      No (Self-medication)
                    </label>
                  </div>
                </div>

                <div>
                  <label class="form-label">Purpose / Reason</label>
                  <input
                    [ngModel]="formData().reason_purpose"
                    (ngModelChange)="updateForm('reason_purpose', $event)"
                    type="text" placeholder="e.g., for lower back pain, blood sugar management"
                    class="w-full px-3 py-2 rounded-xl bg-white border border-gray-100 text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>

                <div>
                  <label class="form-label">Notes</label>
                  <textarea
                    [ngModel]="formData().notes"
                    (ngModelChange)="updateForm('notes', $event)"
                    rows="2" placeholder="Any additional notes..."
                    class="w-full px-3 py-2 rounded-xl bg-white border border-gray-100 text-gray-900 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 resize-none"
                  ></textarea>
                </div>

                @if (newMedInteractions().length > 0) {
                  <div class="bg-warning-50 border border-warning-200 rounded-xl p-3">
                    <h4 class="text-sm font-semibold text-warning-800 flex items-center gap-1 mb-2">
                      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/>
                      </svg>
                      Interaction{{ newMedInteractions().length > 1 ? 's' : '' }} Detected
                    </h4>
                    @for (r of newMedInteractions(); track r.interaction.id) {
                      <div class="text-xs text-warning-700 mt-1">
                        <strong>{{ r.medication1 }}</strong> + <strong>{{ r.medication2 }}</strong>:
                        {{ r.interaction.interaction_description }}
                        <br/><em>{{ r.interaction.recommendation }}</em>
                      </div>
                    }
                  </div>
                }
              }
            </div>

            <div class="sticky bottom-0 bg-gray-50 border-t border-gray-50 px-6 py-4 rounded-b-2xl flex items-center justify-end gap-3">
              <button (click)="closeAddForm()" class="px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-xs font-medium hover:bg-gray-200 transition-colors">Cancel</button>
              <button
                (click)="saveMedication()"
                [disabled]="saving() || !formData().medication_name?.trim()"
                class="px-4 py-2 rounded-xl bg-primary-500 text-white text-sm font-medium hover:bg-primary-600 transition-colors"
              >
                @if (saving()) {
                  <svg class="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                  </svg>
                }
                {{ editingMedId() ? 'Update' : 'Add' }} Medication
              </button>
            </div>
          </div>
        </div>
      }

      <!-- Discontinue Modal -->
      @if (discontinuingMed()) {
        <div class="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" (click)="discontinuingMed.set(null)">
          <div class="bg-gray-50 rounded-2xl w-full max-w-sm p-6 shadow-xl animate-slide-in" (click)="$event.stopPropagation()">
            <h3 class="text-base font-semibold mb-2 text-gray-900">Discontinue Medication</h3>
            <p class="text-sm mb-4 text-gray-500">Why are you stopping {{ discontinuingMed()?.medication_name }}?</p>
            <select
              [ngModel]="discontinueReason()"
              (ngModelChange)="discontinueReason.set($event)"
              class="form-select mb-4"
            >
              <option value="">Select a reason</option>
              @for (r of discontinuationReasons; track r.value) {
                <option [value]="r.value">{{ r.label }}</option>
              }
            </select>
            <div class="flex gap-3 justify-end">
              <button (click)="discontinuingMed.set(null)" class="px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-xs font-medium hover:bg-gray-200 transition-colors">Cancel</button>
              <button
                (click)="confirmDiscontinue()"
                [disabled]="!discontinueReason()"
                class="btn-danger"
              >Discontinue</button>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class MedicationsComponent implements OnInit {
  // State
  loading = signal(true);
  saving = signal(false);
  activeTab = signal<TabId>('current');
  allMedications = signal<MedicationRecord[]>([]);
  interactions = signal<InteractionCheckResult[]>([]);
  saltInteractions = signal<SaltInteractionResult[]>([]);
  duplicateSalts = signal<DuplicateSaltWarning[]>([]);
  showAddForm = signal(false);
  showAddMethodChooser = signal(false);
  addMethod = signal<AddMethod>('search');
  editingMedId = signal<string | null>(null);
  discontinuingMed = signal<MedicationRecord | null>(null);
  discontinueReason = signal('');
  newMedInteractions = signal<InteractionCheckResult[]>([]);
  medicationTips = signal<MedicationTip[]>([]);

  // Search autocomplete
  searchTerm = signal('');
  searchResults = signal<Medicine[]>([]);
  showSearchDropdown = signal(false);
  searching = signal(false);
  selectedMedicine = signal<Medicine | null>(null);
  private searchTimeout: any = null;

  // Photo identification
  identifyingMedicine = signal(false);
  identificationResult = signal<MedicineIdentificationResult | null>(null);

  // Form data
  formData = signal<Partial<MedicationRecord> & { brand_name?: string }>({
    medication_name: '',
    brand_name: '',
    generic_name: '',
    medication_type: 'medication' as MedicationType,
    category: 'other' as MedicationCategory,
    dosage: '',
    frequency: '',
    timing_instructions: '',
    start_date: todayIST(),
    prescribed_by_doctor: false,
    reason_purpose: '',
    notes: '',
  });

  // Computed
  currentMedications = computed(() =>
    this.allMedications().filter(m => m.status === 'current')
  );

  historyMedications = computed(() =>
    this.allMedications().filter(m => m.status !== 'current')
  );

  severeInteractions = computed(() =>
    this.interactions().filter(i =>
      i.interaction.severity === 'severe' || i.interaction.severity === 'contraindicated'
    )
  );

  schedule = computed(() =>
    this.medicationsService.generateSchedule(this.currentMedications())
  );

  scheduleKeys = computed(() =>
    Object.keys(this.schedule()).filter(k => this.schedule()[k].length > 0)
  );

  // Daily timeline for the beautiful chart
  dailyTimeline = computed(() =>
    this.medicationsService.generateDailyTimeline(this.currentMedications())
  );

  asNeededMeds = computed(() =>
    this.medicationsService.getAsNeededMedications(this.currentMedications())
  );

  // Build timeline slots for the template
  timelineSlots = computed<TimelineSlot[]>(() => {
    const tl = this.dailyTimeline();
    const slots: TimelineSlot[] = [
      { key: 'wake_up', label: 'Wake Up', emoji: '\uD83C\uDF05', time: '6-7 AM', isMeal: false, meds: tl['wake_up'] || [] },
      { key: 'breakfast', label: 'Breakfast', emoji: '\uD83C\uDF73', time: '8-9 AM', isMeal: true, meds: tl['breakfast'] || [] },
      { key: 'mid_morning', label: 'Mid-Morning', emoji: '\uD83C\uDF24\uFE0F', time: '10-11 AM', isMeal: false, meds: tl['mid_morning'] || [] },
      { key: 'lunch', label: 'Lunch', emoji: '\uD83C\uDF5B', time: '12-2 PM', isMeal: true, meds: tl['lunch'] || [] },
      { key: 'afternoon', label: 'Afternoon', emoji: '\uD83C\uDF07', time: '3-5 PM', isMeal: false, meds: tl['afternoon'] || [] },
      { key: 'dinner', label: 'Dinner', emoji: '\uD83C\uDF7D\uFE0F', time: '7-8 PM', isMeal: true, meds: tl['dinner'] || [] },
      { key: 'bedtime', label: 'Bedtime', emoji: '\uD83C\uDF19', time: '9-10 PM', isMeal: false, meds: tl['bedtime'] || [] },
    ];
    return slots;
  });

  // Adherence signals
  adherenceDate = signal(todayIST());
  adherenceLoading = signal(false);
  dayAdherenceEntries = signal<MedicationAdherence[]>([]);
  allMedStats = signal<MedicationAdherenceStats[]>([]);
  adherenceInsights = signal<AdherenceInsight[]>([]);
  weeklyAdherenceStats = signal<DailyAdherenceSummary[]>([]);

  // Side effects / incidents
  allIncidents = signal<MedicationIncident[]>([]);
  showIncidentForm = signal(false);
  savingIncident = signal(false);
  incidentForm = signal<any>({
    medication_id: '',
    incident_type: 'side_effect',
    severity: 'mild',
    description: '',
    symptoms: [] as string[],
    action_taken: '',
  });

  // Skip reason picker
  skipPickerMed = signal<MedicationRecord | null>(null);

  // Computed: incidents split
  unresolvedIncidents = computed(() => this.allIncidents().filter(i => !i.resolved));
  resolvedIncidents = computed(() => this.allIncidents().filter(i => i.resolved));

  // Computed: medications due today
  dueTodayMeds = computed(() =>
    this.currentMedications().filter(m => this.adherenceService.isDueToday(m, this.adherenceDate()))
  );

  // Computed: daily adherence counts (avoids arrow functions in template)
  takenCount = computed(() => this.dayAdherenceEntries().filter(e => e.status === 'taken').length);
  missedCount = computed(() => this.dayAdherenceEntries().filter(e => e.status === 'missed').length);
  skippedCount = computed(() => this.dayAdherenceEntries().filter(e => e.status === 'skipped').length);

  // Incident form options
  incidentTypeOptions = Object.entries(INCIDENT_TYPE_LABELS).map(([value, label]) => ({ value, label }));
  severityOptions = Object.entries(INCIDENT_SEVERITY_LABELS).map(([value, label]) => ({ value, label }));
  actionOptions = Object.entries(INCIDENT_ACTION_LABELS).map(([value, label]) => ({ value, label }));
  skipReasonOptions = Object.entries(SKIP_REASON_LABELS).map(([value, label]) => ({ value, label }));
  commonSideEffects = COMMON_SIDE_EFFECTS;

  // Math helper for template
  Math = Math;

  // Static options
  tabs: { id: TabId; label: string; icon: string }[] = [
    { id: 'current', label: 'Current', icon: '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19.5 12c0-1.232-.046-2.453-.138-3.662a4.006 4.006 0 00-3.7-3.7 48.678 48.678 0 00-7.324 0 4.006 4.006 0 00-3.7 3.7c-.017.22-.032.441-.046.662M19.5 12l3-3m-3 3l-3-3m-12 3c0 1.232.046 2.453.138 3.662a4.006 4.006 0 003.7 3.7 48.656 48.656 0 007.324 0 4.006 4.006 0 003.7-3.7c.017-.22.032-.441.046-.662M4.5 12l3 3m-3-3l-3 3"/></svg>' },
    { id: 'adherence', label: 'Tracker', icon: '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>' },
    { id: 'schedule', label: 'Schedule', icon: '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>' },
    { id: 'interactions', label: 'Interactions', icon: '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>' },
    { id: 'side_effects', label: 'Side Effects', icon: '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.732 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>' },
    { id: 'history', label: 'History', icon: '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>' },
    { id: 'ai_review', label: 'AI Review', icon: '<svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3"/></svg>' },
  ];

  typeOptions = Object.entries(MEDICATION_TYPE_LABELS).map(([value, label]) => ({ value, label }));
  categoryOptions = Object.entries(MEDICATION_CATEGORY_LABELS).map(([value, label]) => ({ value, label }));
  frequencyOptions = [...FREQUENCY_OPTIONS];
  timingOptions = [...TIMING_OPTIONS];
  routeOptions = ROUTE_OPTIONS;
  discontinuationReasons = DISCONTINUATION_REASONS;

  // AI Review state
  reviewExpandedInteraction = signal<string | null>(null);

  constructor(
    private medicationsService: MedicationsService,
    private medicinesDb: MedicinesDatabaseService,
    private adherenceService: MedicationAdherenceService,
    public reviewService: MedicationReviewService,
    private profileService: ProfileService,
    private notifications: NotificationService,
  ) {}

  async ngOnInit() {
    await this.loadAll();
    // Fire and forget: load adherence data + review data
    this.loadAdherenceData().catch(() => {});
    this.reviewService.loadLatestReview().catch(() => {});
  }

  async loadAll() {
    this.loading.set(true);
    try {
      const [meds, tips] = await Promise.all([
        this.medicationsService.loadMedications(),
        this.medicationsService.loadAllTips(),
      ]);
      this.allMedications.set(meds);
      this.medicationTips.set(tips);

      // Check all interactions (brand + salt + duplicate)
      const current = meds.filter(m => m.status === 'current');
      if (current.length >= 2) {
        const results = await this.medicationsService.checkAllInteractions(current);
        this.interactions.set(results.brandInteractions);
        this.saltInteractions.set(results.saltInteractions);
        this.duplicateSalts.set(results.duplicateSalts);
      }

      // Update medication hash for change detection
      const oldHash = this.reviewService.lastKnownHash();
      this.reviewService.updateMedicationHash(meds);
      const newHash = this.reviewService.lastKnownHash();

      // If meds changed since last review, nudge user
      if (oldHash && newHash && oldHash !== newHash && this.reviewService.hasReview()) {
        this.notifications.warning('Medications changed — consider running a new AI review');
      }
    } catch (err) {
      console.error('[Medications] Load error:', err);
      this.notifications.error('Failed to load medications');
    } finally {
      this.loading.set(false);
    }
  }

  // ============================
  // Medicine Database Helpers
  // ============================

  getCompositionLine(medicine: Medicine): string {
    return formatComposition(medicine.generic_composition);
  }

  getLabEffectsForMed(med: MedicationRecord): string[] {
    if (med.medicine?.lab_effects) {
      return formatLabEffects(med.medicine.lab_effects);
    }
    return [];
  }

  getSaltSeverityColor(severity: string): string {
    return INTERACTION_SEVERITY_COLORS[severity] ?? 'bg-gray-50 text-gray-700 border-gray-200';
  }

  formatExtractedComposition(): string {
    const result = this.identificationResult();
    if (!result?.extracted_data) return '';
    // Prefer generic_name if available
    if (result.extracted_data.generic_name) return result.extracted_data.generic_name;
    if (!result.extracted_data.generic_composition?.length) return '';
    return result.extracted_data.generic_composition
      .map((c: any) => c.salt + ' ' + c.strength)
      .join(' + ');
  }

  // ============================
  // Add Method Chooser
  // ============================

  openAddMethod() {
    this.showAddMethodChooser.set(true);
  }

  selectAddMethod(method: AddMethod) {
    this.addMethod.set(method);
    this.showAddMethodChooser.set(false);
    this.showAddForm.set(true);

    // Reset search / photo state
    this.searchTerm.set('');
    this.searchResults.set([]);
    this.showSearchDropdown.set(false);
    this.selectedMedicine.set(null);
    this.identificationResult.set(null);
    this.identifyingMedicine.set(false);
  }

  // ============================
  // Search Autocomplete
  // ============================

  onSearchInput(term: string) {
    this.searchTerm.set(term);

    if (this.searchTimeout) clearTimeout(this.searchTimeout);

    if (term.length < 2) {
      this.searchResults.set([]);
      this.showSearchDropdown.set(false);
      return;
    }

    this.searching.set(true);
    this.showSearchDropdown.set(true);

    this.searchTimeout = setTimeout(async () => {
      try {
        const results = await this.medicinesDb.searchMedicines(term);
        this.searchResults.set(results);
      } catch (err) {
        console.error('[Medications] Search error:', err);
      } finally {
        this.searching.set(false);
      }
    }, 300);
  }

  selectSearchResult(medicine: Medicine) {
    this.selectedMedicine.set(medicine);
    this.showSearchDropdown.set(false);
    this.searchTerm.set('');
    this.searchResults.set([]);

    // Auto-populate form from medicine database
    const composition = formatComposition(medicine.generic_composition);
    const categoryMap: Record<string, MedicationCategory> = {
      'pain_fever': 'pain_relief',
      'nsaid': 'pain_relief',
      'analgesic': 'pain_relief',
      'antibiotic': 'antibiotic',
      'antidiabetic': 'antidiabetic',
      'antihypertensive': 'antihypertensive',
      'thyroid': 'thyroid',
      'statin': 'cholesterol',
      'cholesterol': 'cholesterol',
      'vitamin': 'vitamin',
      'mineral': 'mineral',
      'probiotic': 'probiotic',
      'antacid': 'antacid',
      'ppi': 'antacid',
      'antihistamine': 'antiallergic',
      'antiallergic': 'antiallergic',
      'antidepressant': 'antidepressant',
      'anxiolytic': 'anxiolytic',
      'cardiac': 'cardiac',
      'respiratory': 'respiratory',
      'gastrointestinal': 'gastrointestinal',
      'dermatological': 'dermatological',
      'hormonal': 'hormonal',
      'anticoagulant': 'anticoagulant',
    };

    const cat = medicine.drug_category?.toLowerCase() ?? '';
    const mappedCategory = categoryMap[cat] ?? 'other';

    const medType = medicine.medication_type as MedicationType ?? 'medication';

    this.formData.set({
      ...this.formData(),
      medication_name: medicine.brand_name,
      brand_name: medicine.manufacturer || '',
      generic_name: composition,
      medication_type: medicine.is_supplement ? 'supplement' : medType,
      category: mappedCategory,
      dosage: medicine.available_strengths?.[0] || '',
      route: (medicine.route as any) || 'oral',
      medicine_id: medicine.id,
    });
  }

  clearSelectedMedicine() {
    this.selectedMedicine.set(null);
    this.formData.set({
      ...this.formData(),
      medication_name: '',
      generic_name: '',
      medicine_id: undefined,
    });
  }

  switchToManual() {
    this.addMethod.set('manual');
    this.showSearchDropdown.set(false);
    this.searchResults.set([]);
    // Keep the search term as medication name
    if (this.searchTerm()) {
      this.formData.set({
        ...this.formData(),
        medication_name: this.searchTerm(),
      });
    }
    this.searchTerm.set('');
  }

  // ============================
  // Photo Identification
  // ============================

  async onPhotoSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input?.files?.[0];
    if (!file) return;

    this.identifyingMedicine.set(true);
    this.identificationResult.set(null);

    try {
      // Upload to storage
      const storagePath = await this.medicinesDb.uploadMedicinePhoto(file);

      // Identify via edge function
      const result = await this.medicinesDb.identifyMedicine(storagePath, file.name);
      this.identificationResult.set(result);

      // Auto-populate form from AI result
      if (result.identified) {
        this.populateFormFromIdentification(result);
      }
    } catch (err) {
      console.error('[Medications] Photo identification error:', err);
      this.notifications.error('Failed to identify medicine from photo');
    } finally {
      this.identifyingMedicine.set(false);
    }
  }

  /** Populate all form fields from an identification result */
  private populateFormFromIdentification(result: MedicineIdentificationResult) {
    const extracted = result.extracted_data;
    const matched = result.matched_medicine;

    // Build generic name: prefer AI's generic_name, else compose from salts
    const genericName = extracted.generic_name
      || extracted.generic_composition?.map(c => `${c.salt} ${c.strength}`).join(' + ')
      || '';

    // Map product_type to MedicationType
    const productTypeMap: Record<string, MedicationType> = {
      medicine: 'medication', supplement: 'supplement', vitamin: 'vitamin',
      herbal: 'herbal', otc: 'otc',
    };
    let medType: MedicationType = productTypeMap[extracted.product_type || ''] || 'medication';
    if (extracted.is_otc && medType === 'medication') medType = 'otc';

    // Map dosage_form to route
    const dosageFormLower = (extracted.dosage_form || '').toLowerCase();
    const routeMap: Record<string, string> = {
      tablet: 'oral', capsule: 'oral', syrup: 'oral', suspension: 'oral',
      drops: 'drops', liquid: 'oral', granules: 'oral', powder: 'oral',
      chewable: 'oral', lozenge: 'oral', strip: 'oral', softgel: 'oral',
      cream: 'topical', ointment: 'topical', gel: 'topical',
      lotion: 'topical', spray: 'topical', patch: 'topical',
      injection: 'injection', infusion: 'injection',
      inhaler: 'inhaler', nebulizer: 'inhaler',
      suppository: 'rectal', enema: 'rectal',
    };
    const route = routeMap[dosageFormLower] || 'oral';

    // Map category from AI result or matched medicine
    const categoryMap: Record<string, MedicationCategory> = {
      pain_relief: 'pain_relief', painkiller: 'pain_relief', analgesic: 'pain_relief',
      antibiotic: 'antibiotic', antimicrobial: 'antibiotic',
      antidiabetic: 'antidiabetic', diabetes: 'antidiabetic',
      cardiac: 'cardiac', antihypertensive: 'antihypertensive', bp: 'antihypertensive',
      thyroid: 'thyroid', vitamin: 'vitamin', mineral: 'mineral',
      supplement: 'vitamin', probiotic: 'probiotic',
      antacid: 'antacid', antiallergic: 'antiallergic', allergy: 'antiallergic',
      cholesterol: 'cholesterol', antidepressant: 'antidepressant',
      mental_health: 'antidepressant', anxiolytic: 'anxiolytic',
      respiratory: 'respiratory', gastrointestinal: 'gastrointestinal',
      dermatological: 'dermatological', hormonal: 'hormonal',
      immunosuppressant: 'immunosuppressant', anticoagulant: 'anticoagulant',
      // Supplement-specific categories
      liver_support: 'liver_support', joint_support: 'joint_support',
      heart_health: 'heart_health', immunity: 'immunity',
      digestive: 'digestive', protein: 'protein', herbal: 'herbal',
    };

    let category: MedicationCategory = 'other';
    // First try AI's category
    if (extracted.category) {
      category = categoryMap[extracted.category.toLowerCase()] ?? 'other';
    }
    // Override with matched medicine's data if available
    if (matched) {
      const cat = matched.drug_category?.toLowerCase() ?? '';
      if (categoryMap[cat]) category = categoryMap[cat];
      medType = matched.is_supplement ? 'supplement' : (matched.medication_type as MedicationType ?? medType);
    }

    this.formData.set({
      ...this.formData(),
      medication_name: extracted.brand_name,
      generic_name: genericName,
      medication_type: medType,
      category: category,
      dosage: extracted.strength || '',
      route: route as any,
      medicine_id: matched?.id || null,
    });

    if (matched) {
      this.selectedMedicine.set(matched);
    }
  }

  confirmIdentification() {
    const result = this.identificationResult();
    if (!result) return;

    // Form fields are already populated — switch to manual mode to show them
    this.addMethod.set('manual');
    this.identificationResult.set(null);

    // Auto-saved medicines (source=ai_auto_saved) are already in the DB
    // Only contribute if NOT already auto-saved and NOT already matched
    if (!result.matched_medicine && result.source !== 'ai_auto_saved' && result.confidence >= 60) {
      this.contributeToDatabase();
    }
  }

  editIdentification() {
    // Ensure form is populated before switching to edit mode
    const result = this.identificationResult();
    if (result?.identified) {
      this.populateFormFromIdentification(result);
    }
    this.addMethod.set('manual');
    this.identificationResult.set(null);
  }

  retryPhoto() {
    this.identificationResult.set(null);
    this.identifyingMedicine.set(false);
  }

  async contributeToDatabase() {
    const result = this.identificationResult();
    if (!result) return;

    const extracted = result.extracted_data;
    const isSupplement = ['supplement', 'vitamin', 'herbal'].includes(extracted.product_type || '');

    try {
      await this.medicinesDb.contributeMedicine({
        brand_name: extracted.brand_name,
        manufacturer: extracted.manufacturer || null,
        generic_composition: extracted.generic_composition || [],
        drug_category: extracted.category || 'other',
        medication_type: extracted.product_type || 'medication',
        dosage_forms: extracted.dosage_form ? [extracted.dosage_form] : [],
        available_strengths: extracted.strength ? [extracted.strength] : [],
        is_otc: extracted.is_otc ?? true,
        is_supplement: isSupplement,
        prescription_required: !isSupplement && !(extracted.is_otc ?? false),
        key_claims: extracted.key_claims || [],
      } as any);
      this.notifications.success('Medicine contributed to database!');
    } catch (err) {
      console.error('[Medications] Contribute error:', err);
      this.notifications.error('Failed to contribute medicine');
    }
  }

  // ============================
  // Medication Tips
  // ============================

  getTipForMed(med: MedicationRecord): string {
    // If medicine database has food_interactions, use that
    if (med.medicine?.food_interactions) {
      return med.medicine.food_interactions;
    }

    const tip = this.medicationsService.findTipForMedication(
      this.medicationTips(),
      med.medication_name,
      med.generic_name,
    );
    if (tip) return tip.tip_text;
    return this.medicationsService.getFallbackTip(med.timing_instructions);
  }

  getMedIcon(med: MedicationRecord): string {
    return getMedicationIcon(med.route, med.medication_type);
  }

  // ============================
  // Form helpers
  // ============================

  updateForm(field: string, value: any) {
    this.formData.set({ ...this.formData(), [field]: value });

    if (field === 'medication_name' && value.trim().length > 2) {
      this.checkNewInteractions(value.trim());
    }
  }

  private async checkNewInteractions(name: string) {
    try {
      const current = this.currentMedications().filter(m => m.id !== this.editingMedId());
      if (current.length === 0) return;
      const results = await this.medicationsService.checkNewMedicationInteractions(name, current);
      this.newMedInteractions.set(results);
    } catch (err) {
      console.error('[Medications] Interaction check failed:', err);
      this.notifications.warning('Could not check interactions — please verify manually');
    }
  }

  closeAddForm() {
    this.showAddForm.set(false);
    this.editingMedId.set(null);
    this.newMedInteractions.set([]);
    this.selectedMedicine.set(null);
    this.identificationResult.set(null);
    this.identifyingMedicine.set(false);
    this.searchTerm.set('');
    this.searchResults.set([]);
    this.showSearchDropdown.set(false);
    this.formData.set({
      medication_name: '',
      brand_name: '',
      generic_name: '',
      medication_type: 'medication',
      category: 'other',
      dosage: '',
      frequency: '',
      timing_instructions: '',
      start_date: todayIST(),
      prescribed_by_doctor: false,
      reason_purpose: '',
      notes: '',
    });
  }

  async saveMedication() {
    const data = this.formData();
    if (!data.medication_name?.trim()) return;

    this.saving.set(true);
    try {
      // Step 1: If no medicine_id, auto-contribute to medicines catalog
      if (!data.medicine_id && !this.editingMedId()) {
        try {
          const brandName = (data as any).brand_name || data.medication_name || '';
          const isSupplement = ['supplement', 'vitamin', 'herbal'].includes(data.medication_type || '');
          await this.medicinesDb.contributeMedicine({
            brand_name: brandName,
            manufacturer: null,
            generic_composition: [],
            drug_category: data.category || 'other',
            medication_type: data.medication_type || 'medication',
            dosage_forms: [],
            available_strengths: data.dosage ? [data.dosage] : [],
            is_otc: !data.prescribed_by_doctor,
            is_supplement: isSupplement,
            prescription_required: data.prescribed_by_doctor ?? false,
          } as any);
          console.log('[Medications] Auto-contributed to medicines catalog:', brandName);
        } catch (contributeErr) {
          // Don't block the save if contribute fails
          console.warn('[Medications] Auto-contribute failed (non-blocking):', contributeErr);
        }
      }

      // Step 2: Save to user's medications tracker
      if (this.editingMedId()) {
        await this.medicationsService.updateMedication(this.editingMedId()!, data);
        this.notifications.success('Medication updated');
      } else {
        await this.medicationsService.addMedication(data);
        this.notifications.success('Medication added');
      }
      this.closeAddForm();
      await this.loadAll();
    } catch (err) {
      console.error('[Medications] Save error:', err);
      this.notifications.error('Failed to save medication');
    } finally {
      this.saving.set(false);
    }
  }

  startEdit(med: MedicationRecord) {
    this.editingMedId.set(med.id!);
    this.addMethod.set('manual');
    this.formData.set({
      medication_name: med.medication_name,
      generic_name: med.generic_name ?? '',
      medication_type: med.medication_type,
      category: med.category,
      dosage: med.dosage ?? '',
      frequency: med.frequency ?? '',
      timing_instructions: med.timing_instructions ?? '',
      start_date: med.start_date ?? '',
      prescribed_by_doctor: med.prescribed_by_doctor,
      reason_purpose: med.reason_purpose ?? '',
      notes: med.notes ?? '',
      medicine_id: med.medicine_id,
    });
    this.showAddForm.set(true);
  }

  async pauseMedication(med: MedicationRecord) {
    try {
      await this.medicationsService.pauseMedication(med.id!);
      this.notifications.success('Medication paused');
      await this.loadAll();
    } catch {
      this.notifications.error('Failed to pause medication');
    }
  }

  async resumeMedication(med: MedicationRecord) {
    try {
      await this.medicationsService.resumeMedication(med.id!);
      this.notifications.success('Medication resumed');
      await this.loadAll();
    } catch {
      this.notifications.error('Failed to resume medication');
    }
  }

  openDiscontinue(med: MedicationRecord) {
    this.discontinuingMed.set(med);
    this.discontinueReason.set('');
  }

  async confirmDiscontinue() {
    const med = this.discontinuingMed();
    const reason = this.discontinueReason();
    if (!med || !reason) return;

    try {
      await this.medicationsService.discontinueMedication(med.id!, reason);
      this.notifications.success('Medication discontinued');
      this.discontinuingMed.set(null);
      await this.loadAll();
    } catch {
      this.notifications.error('Failed to discontinue medication');
    }
  }

  async deleteMedication(med: MedicationRecord) {
    try {
      await this.medicationsService.deleteMedication(med.id!);
      this.notifications.success('Medication deleted');
      await this.loadAll();
    } catch {
      this.notifications.error('Failed to delete medication');
    }
  }

  printSchedule() {
    window.print();
  }

  // Display helpers
  getTypeLabel(type: string): string {
    return MEDICATION_TYPE_LABELS[type as MedicationType] ?? type;
  }

  getCategoryLabel(cat: string): string {
    return MEDICATION_CATEGORY_LABELS[cat as MedicationCategory] ?? cat;
  }

  getStatusLabel(status: string): string {
    return MEDICATION_STATUS_LABELS[status as MedicationStatus] ?? status;
  }

  getSeverityColor(severity: string): string {
    return INTERACTION_SEVERITY_COLORS[severity] ?? 'bg-gray-50 text-gray-700 border-gray-200';
  }

  getSeverityLabel(severity: string): string {
    return INTERACTION_SEVERITY_LABELS[severity] ?? severity;
  }

  isMedType(med: MedicationRecord): boolean {
    return med.medication_type === 'medication' || med.medication_type === 'otc';
  }

  formatDate(dateStr?: string | null): string {
    if (!dateStr) return '';
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }

  getDuration(startDate?: string | null, endDate?: string | null): string {
    if (!startDate) return '';
    const start = new Date(startDate);
    const end = endDate ? new Date(endDate) : new Date();
    const days = Math.floor((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
    if (days < 7) return `${days} day${days !== 1 ? 's' : ''}`;
    if (days < 30) return `${Math.floor(days / 7)} week${Math.floor(days / 7) !== 1 ? 's' : ''}`;
    if (days < 365) return `${Math.floor(days / 30)} month${Math.floor(days / 30) !== 1 ? 's' : ''}`;
    return `${Math.floor(days / 365)} year${Math.floor(days / 365) !== 1 ? 's' : ''}`;
  }

  getDiscontinuationLabel(reason: string): string {
    return DISCONTINUATION_REASONS.find(r => r.value === reason)?.label ?? reason;
  }

  // ============================
  // Adherence Methods
  // ============================

  todayStr(): string {
    return todayIST();
  }

  getAdherencePct(): number {
    const total = this.dueTodayMeds().length;
    return total > 0 ? Math.round(this.takenCount() / total * 100) : 0;
  }

  async loadAdherenceData(): Promise<void> {
    this.adherenceLoading.set(true);
    try {
      await Promise.all([
        this.loadAdherenceForDate(),
        this.loadMedStats(),
        this.loadWeeklyStats(),
        this.loadIncidents(),
      ]);
    } finally {
      this.adherenceLoading.set(false);
    }
  }

  async loadAdherenceForDate(): Promise<void> {
    try {
      const entries = await this.adherenceService.getAdherenceForDate(this.adherenceDate());
      this.dayAdherenceEntries.set(entries);
    } catch (err) {
      console.error('[Medications] loadAdherenceForDate error:', err);
    }
  }

  async loadMedStats(): Promise<void> {
    try {
      const currentMeds = this.currentMedications();
      if (currentMeds.length === 0) return;
      const stats = await this.adherenceService.getAllAdherenceStats(currentMeds, 30);
      this.allMedStats.set(stats);

      // Generate insights
      const incidents = await this.adherenceService.getIncidents(undefined, true);
      const insights = this.adherenceService.generateInsights(stats, incidents);
      this.adherenceInsights.set(insights);
    } catch (err) {
      console.error('[Medications] loadMedStats error:', err);
    }
  }

  async loadWeeklyStats(): Promise<void> {
    try {
      const today = new Date();
      const weekAgo = new Date();
      weekAgo.setDate(today.getDate() - 6);
      const currentMeds = this.currentMedications();
      if (currentMeds.length === 0) return;

      const summaries = await this.adherenceService.getDailySummaries(
        formatDateIST(weekAgo),
        formatDateIST(today),
        currentMeds.filter(m => this.adherenceService.isDueToday(m)).length,
      );

      // Build 7-day array
      const days: DailyAdherenceSummary[] = [];
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const dateStr = formatDateIST(d);
        const summary = summaries.get(dateStr);
        days.push(summary ?? {
          date: dateStr,
          total_medications: 0,
          taken: 0,
          missed: 0,
          skipped: 0,
          adherence_pct: 0,
        });
      }
      this.weeklyAdherenceStats.set(days);
    } catch (err) {
      console.error('[Medications] loadWeeklyStats error:', err);
    }
  }

  async loadIncidents(): Promise<void> {
    try {
      const incidents = await this.adherenceService.getIncidents();
      this.allIncidents.set(incidents);
    } catch (err) {
      console.error('[Medications] loadIncidents error:', err);
    }
  }

  getAdherenceStatus(medicationId: string): AdherenceStatus | null {
    const entry = this.dayAdherenceEntries().find(e => e.medication_id === medicationId);
    return entry?.status ?? null;
  }

  getMedStats(medicationId: string): MedicationAdherenceStats | null {
    return this.allMedStats().find(s => s.medication_id === medicationId) ?? null;
  }

  async markAdherence(medicationId: string, status: AdherenceStatus): Promise<void> {
    try {
      await this.adherenceService.logAdherence(medicationId, this.adherenceDate(), status);
      await this.loadAdherenceForDate();
      // Refresh stats in background
      this.loadMedStats().catch(() => {});
      this.loadWeeklyStats().catch(() => {});
    } catch (err) {
      console.error('[Medications] markAdherence error:', err);
      this.notifications.error('Failed to log adherence');
    }
  }

  showSkipPicker(med: MedicationRecord): void {
    this.skipPickerMed.set(med);
  }

  async confirmSkip(reason: string): Promise<void> {
    const med = this.skipPickerMed();
    if (!med?.id) return;

    try {
      await this.adherenceService.logAdherence(med.id, this.adherenceDate(), 'skipped', {
        skipReason: reason as SkipReason,
      });
      this.skipPickerMed.set(null);
      await this.loadAdherenceForDate();
      this.loadMedStats().catch(() => {});
      this.loadWeeklyStats().catch(() => {});
    } catch (err) {
      this.notifications.error('Failed to log skip');
    }
  }

  prevAdherenceDay(): void {
    const d = new Date(this.adherenceDate());
    d.setDate(d.getDate() - 1);
    this.adherenceDate.set(formatDateIST(d));
    this.loadAdherenceForDate();
  }

  nextAdherenceDay(): void {
    const d = new Date(this.adherenceDate());
    d.setDate(d.getDate() + 1);
    const today = todayIST();
    const newDate = formatDateIST(d);
    if (newDate <= today) {
      this.adherenceDate.set(newDate);
      this.loadAdherenceForDate();
    }
  }

  getDayLabel(dateStr: string): string {
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', { weekday: 'short' });
    } catch {
      return '';
    }
  }

  // ============================
  // Incident Methods
  // ============================

  openIncidentForm(med?: MedicationRecord): void {
    this.incidentForm.set({
      medication_id: med?.id ?? '',
      incident_type: 'side_effect',
      severity: 'mild',
      description: '',
      symptoms: [],
      action_taken: '',
    });
    this.showIncidentForm.set(true);
  }

  updateIncidentForm(field: string, value: any): void {
    this.incidentForm.set({ ...this.incidentForm(), [field]: value });
  }

  toggleSymptom(symptom: string): void {
    const current = this.incidentForm().symptoms || [];
    const updated = current.includes(symptom)
      ? current.filter((s: string) => s !== symptom)
      : [...current, symptom];
    this.updateIncidentForm('symptoms', updated);
  }

  async submitIncident(): Promise<void> {
    const form = this.incidentForm();
    if (!form.medication_id || !form.description?.trim()) return;

    this.savingIncident.set(true);
    try {
      await this.adherenceService.reportIncident(form.medication_id, {
        incident_type: form.incident_type,
        severity: form.severity,
        description: form.description,
        symptoms: form.symptoms || [],
        action_taken: form.action_taken || undefined,
      });
      this.showIncidentForm.set(false);
      this.notifications.success('Issue reported');
      await this.loadIncidents();
      this.loadMedStats().catch(() => {}); // refresh insights
    } catch (err) {
      console.error('[Medications] submitIncident error:', err);
      this.notifications.error('Failed to report issue');
    } finally {
      this.savingIncident.set(false);
    }
  }

  async resolveIncident(incidentId: string): Promise<void> {
    try {
      await this.adherenceService.resolveIncident(incidentId);
      this.notifications.success('Issue resolved');
      await this.loadIncidents();
    } catch (err) {
      this.notifications.error('Failed to resolve issue');
    }
  }

  getIncidentSeverityColor(severity: string): string {
    return INCIDENT_SEVERITY_COLORS[severity as IncidentSeverity] ?? 'bg-gray-50 text-gray-700 border-gray-200';
  }

  getIncidentTypeLabel(type: string): string {
    return INCIDENT_TYPE_LABELS[type as IncidentType] ?? type;
  }

  getActionLabel(action: string): string {
    return INCIDENT_ACTION_LABELS[action as IncidentAction] ?? action;
  }

  // ============================
  // AI Review Methods
  // ============================

  async runAIReview(): Promise<void> {
    if (this.reviewService.reviewing()) return;
    try {
      const result = await this.reviewService.runReview();
      if (result) {
        this.notifications.success('AI Pharmacist Review completed');
        this.activeTab.set('ai_review');
      } else if (this.reviewService.reviewError()) {
        this.notifications.error(this.reviewService.reviewError()!);
      }
    } catch (err: any) {
      this.notifications.error('Failed to run review');
    }
  }

  getReviewRiskConfig(): { label: string; color: string; bgColor: string; icon: string } {
    const risk = this.reviewService.overallRisk();
    return RISK_LEVEL_CONFIG[risk] ?? RISK_LEVEL_CONFIG['low'];
  }

  getReviewWarning(medicationName: string): MedicationWarningBadge | null {
    return this.reviewService.getWarningForMedication(medicationName);
  }

  getWarningSeverityBadge(severity: string): string {
    switch (severity) {
      case 'critical': return 'badge-red';
      case 'high': return 'badge-red';
      case 'moderate': return 'badge-amber';
      case 'low': return 'badge-amber';
      default: return 'badge-blue';
    }
  }

  getInteractionBorderClass(severity: string): string {
    switch (severity) {
      case 'critical': return 'border-red-200 bg-red-50/50';
      case 'high': return 'border-red-100 bg-red-50/30';
      case 'moderate': return 'border-amber-100 bg-amber-50/30';
      case 'low': return 'border-yellow-100 bg-yellow-50/30';
      default: return 'border-gray-100';
    }
  }

  getInteractionSeverityBadge(severity: string): string {
    switch (severity) {
      case 'critical': return 'badge-red';
      case 'high': return 'badge-red';
      case 'moderate': return 'badge-amber';
      case 'low': return 'badge-amber';
      default: return 'badge-blue';
    }
  }

  toggleInteractionDetail(key: string): void {
    this.reviewExpandedInteraction.set(
      this.reviewExpandedInteraction() === key ? null : key
    );
  }

  getScheduleSlots(): { key: string; label: string; emoji: string; time: string; entries: any[] }[] {
    const schedule = this.reviewService.reviewData()?.timing_optimization?.optimal_schedule;
    if (!schedule) return [];

    const slotOrder = [
      'wake_up_empty_stomach', 'with_breakfast', 'mid_morning',
      'with_lunch', 'afternoon', 'with_dinner', 'bedtime', 'as_needed',
    ];

    return slotOrder.map(key => {
      const config = SCHEDULE_SLOT_CONFIG[key] ?? { label: key, emoji: '', time: '' };
      return {
        key,
        label: config.label,
        emoji: config.emoji,
        time: config.time,
        entries: (schedule as any)[key] || [],
      };
    }).filter(s => s.entries.length > 0);
  }

  getLifestyleEmoji(category: string): string {
    const emojis: Record<string, string> = {
      alcohol: '🍺', exercise: '🏃', diet: '🥗',
      smoking: '🚬', hydration: '💧', sun_exposure: '☀️',
    };
    return emojis[category] || '⚡';
  }

  async openDoctorReport(): Promise<void> {
    const reviewData = this.reviewService.reviewData();
    const meds = this.allMedications();

    // Try to get patient name from profile
    let patientName = 'Patient';
    try {
      const fullProfile = await this.profileService.loadFullProfile();
      patientName = fullProfile.profile?.full_name || 'Patient';
    } catch { /* use default */ }

    const html = this.reviewService.generateDoctorReport(meds, reviewData, patientName);

    const win = window.open('', '_blank');
    if (win) {
      win.document.write(html);
      win.document.close();
    } else {
      this.notifications.error('Pop-up blocked. Please allow pop-ups for this site.');
    }
  }
}
