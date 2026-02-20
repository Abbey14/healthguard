import { Component, OnInit, OnDestroy, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DiagnosticService } from '../../core/services/diagnostic.service';
import { ResearchService, ResearchSynthesis } from '../../core/services/research.service';
import { LongitudinalService } from '../../core/services/longitudinal.service';
import { BiomarkerTimeline, TrendDirection } from '../../core/models/longitudinal.model';
import { getEvidenceBadgeColor } from '../../shared/utils/evidence.utils';
import {
  DiagnosticReport,
  DiagnosticReportD2,
  DiagnosticFinding,
  SpecialistFinding,
  CMOSummary,
  D2Progress,
  UrgencyLevel,
  URGENCY_COLORS,
  URGENCY_LABELS,
  FINDING_SEVERITY_LABELS,
  FINDING_CATEGORY_LABELS,
  FINDING_CATEGORY_ICONS,
  SPECIALIST_DISPLAY_NAMES,
  SPECIALIST_DOCTOR_NAMES,
  SPECIALIST_COLORS,
  SPECIALIST_ICONS,
  D2_SEVERITY_COLORS,
  D2_SEVERITY_LABELS,
  D2_REVERSIBILITY_LABELS,
  D2_URGENCY_LABELS,
  HEALTH_SCORE_COLORS,
  MODEL_LABELS,
  CONSENSUS_COLORS,
  CONSENSUS_LABELS,
  CAUSE_CATEGORY_LABELS,
  CAUSE_CATEGORY_COLORS,
  CAUSE_CATEGORY_ICONS,
  STRENGTH_OPACITY,
  LAYER_LABELS,
  LAYER_COLORS,
  type SpecialistType,
  type D2FindingSeverity,
  type D2Reversibility,
  type D2Urgency,
  type D2ConsolidatedFinding,
  type PrimaryConcern,
  type CausalChainLink,
  type MedicationAlert,
  type DiagnosticFeedback,
  type SpecialistConsensusCard,
  type ConsensusLevel,
  type CausalNetwork,
  type CausalNetworkNode,
  type CausalNetworkEdge,
  type CauseCategory,
  type CausalStrength,
  type PotentialCause,
  type RuledOutItem,
} from '../../core/models/diagnostic.model';

type PageState = 'loading' | 'no_records' | 'd1_ready' | 'd2_processing' | 'd2_complete' | 'd2_failed';

@Component({
  selector: 'app-diagnosis',
  standalone: true,
  imports: [RouterLink],
  template: `
    <div class="space-y-6 animate-fade-in">

      <!-- ============================================ -->
      <!-- Header                                        -->
      <!-- ============================================ -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 class="text-xl font-bold font-display" style="color: var(--hg-text-primary);">Diagnostic Intelligence</h1>
          <p class="text-xs sm:text-sm mt-0.5" style="color: var(--hg-text-secondary);">
            @if (pageState() === 'd2_complete') {
              Analyzed by 3 AI models with specialist consensus
            } @else {
              AI-powered analysis of your lab reports
            }
          </p>
        </div>
        @if (pageState() === 'd1_ready' || pageState() === 'd2_complete' || pageState() === 'd2_failed') {
          <button
            (click)="runSpecialistAnalysis()"
            [disabled]="d2Running()"
            class="w-full sm:w-auto shrink-0 btn-primary btn-md text-xs flex items-center gap-1.5"
            [class.opacity-50]="d2Running()"
          >
            @if (d2Running()) {
              <div class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              Analyzing...
            } @else {
              <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
              </svg>
              {{ pageState() === 'd2_complete' ? 'Run New Analysis' : 'Run Full Specialist Analysis' }}
            }
          </button>
        }
      </div>

      <!-- ============================================ -->
      <!-- Loading State                                 -->
      <!-- ============================================ -->
      @if (pageState() === 'loading') {
        <div class="space-y-4">
          @for (i of [1,2,3]; track i) {
            <div class="card card-p-md">
              <div class="flex items-start gap-4">
                <div class="w-10 h-10 bg-[var(--hg-bg-tertiary)] rounded-lg animate-pulse"></div>
                <div class="flex-1 space-y-2">
                  <div class="h-4 w-48 skeleton-line rounded animate-pulse"></div>
                  <div class="h-3 w-full skeleton-line rounded animate-pulse"></div>
                  <div class="h-3 w-3/4 skeleton-line rounded animate-pulse"></div>
                </div>
              </div>
            </div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- No Records — Upload CTA                      -->
      <!-- ============================================ -->
      @else if (pageState() === 'no_records') {
        <div class="empty-state card card-p-lg">
          <div class="empty-state-icon icon-container icon-container-lg bg-[var(--hg-brand-bg)] mb-5">
            <svg class="w-8 h-8" style="color: var(--hg-brand);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
              <path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
            </svg>
          </div>
          <h2 class="empty-state-title text-lg font-bold font-display" style="color: var(--hg-text-primary);">No Medical Reports Yet</h2>
          <p class="empty-state-desc text-sm mt-2 max-w-md leading-relaxed" style="color: var(--hg-text-secondary);">
            Upload a medical report to get AI-powered specialist analysis. Each report is analyzed by a panel of 10 specialist AI doctors using 3 different AI models for consensus-driven diagnosis.
          </p>
          <button (click)="goToRecords()" class="btn-primary btn-md mt-6">Upload a Report</button>
        </div>
      }

      <!-- ============================================ -->
      <!-- D1 Ready — Show D1 Summary + CTA              -->
      <!-- ============================================ -->
      @else if (pageState() === 'd1_ready') {
        <!-- D1 Summary Card -->
        @if (currentReport(); as report) {
          <div class="card card-p-md bg-[var(--hg-brand-bg)] border-[var(--hg-border-light)]">
            <div class="flex items-start gap-4">
              <div class="icon-container icon-container-lg bg-[var(--hg-brand-bg)] flex-shrink-0" style="border: 1px solid var(--hg-border-subtle);">
                <svg class="w-6 h-6" style="color: var(--hg-brand);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/>
                </svg>
              </div>
              <div class="flex-1">
                <h3 class="text-sm font-bold" style="color: var(--hg-brand);">Initial Triage Complete</h3>
                <p class="text-xs mt-1" style="color: var(--hg-text-secondary);">
                  {{ getD1FindingsCount() }} findings detected from automated pattern matching.
                  Run the full specialist analysis for a deeper, AI-powered review by 10 specialist doctors.
                </p>
                <div class="flex items-center gap-2 mt-3">
                  <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border"
                    [class]="getUrgencyColor(report.urgency_level)">
                    {{ getUrgencyLabel(report.urgency_level) }}
                  </span>
                  <span class="text-[10px]" style="color: var(--hg-brand);">
                    {{ getD1FindingsCount() }} findings
                  </span>
                </div>
              </div>
            </div>
          </div>

          <!-- Run Full Analysis CTA -->
          <div class="empty-state card card-p-lg">
            <div class="empty-state-icon icon-container icon-container-lg bg-amber-50 mb-5">
              <svg class="w-8 h-8 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
                <path stroke-linecap="round" stroke-linejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/>
              </svg>
            </div>
            <h2 class="empty-state-title text-lg font-bold font-display" style="color: var(--hg-text-primary);">Ready for Full Specialist Analysis</h2>
            <p class="empty-state-desc text-sm mt-2 max-w-md leading-relaxed" style="color: var(--hg-text-secondary);">
              10 AI specialist doctors (Endocrinologist, Cardiologist, Hepatologist, and more) will review your results using 3 different AI models to reach a consensus diagnosis.
            </p>
            <button
              (click)="runSpecialistAnalysis()"
              [disabled]="d2Running()"
              class="btn-primary btn-md mt-6 flex items-center gap-2"
            >
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/>
              </svg>
              Run Full Specialist Analysis
            </button>
            <p class="text-[10px] mt-3" style="color: var(--hg-text-tertiary);">Takes approximately 4-6 minutes</p>
          </div>
        }
      }

      <!-- ============================================ -->
      <!-- D2 Processing — Live Progress                 -->
      <!-- ============================================ -->
      @else if (pageState() === 'd2_processing') {
        <div class="card card-p-lg">
          <div class="flex items-center gap-3 mb-5">
            <div class="icon-container bg-[var(--hg-brand-bg)]">
              <div class="w-5 h-5 border-2 border-[var(--hg-brand)] border-t-transparent rounded-full animate-spin"></div>
            </div>
            <div>
              <h2 class="text-base font-bold font-display" style="color: var(--hg-text-primary);">Specialist Analysis in Progress</h2>
              <p class="text-xs" style="color: var(--hg-text-secondary);">
                @if (d2Progress(); as prog) {
                  {{ prog.completed_specialists }}/{{ prog.total_specialists }} specialists complete
                  @if (prog.current_phase === 'pharmacologist') {
                    — Pharmacologist reviewing...
                  } @else if (prog.current_phase === 'cmo') {
                    — CMO synthesizing...
                  } @else if (prog.current_phase === 'saving') {
                    — Saving results...
                  }
                } @else {
                  Starting analysis...
                }
              </p>
            </div>
          </div>

          <!-- Progress Bar -->
          @if (d2Progress(); as prog) {
            <div class="w-full h-2 bg-[var(--hg-bg-tertiary)] rounded-full overflow-hidden mb-5">
              <div class="h-full bg-[var(--hg-brand)] rounded-full transition-all duration-500"
                [style.width.%]="(prog.completed_specialists / prog.total_specialists) * 100">
              </div>
            </div>

            <!-- Specialist Grid -->
            <div class="grid grid-cols-2 gap-2">
              @for (spec of prog.specialists; track spec.specialist_type) {
                <div class="flex items-center gap-2 px-3 py-2 rounded-xl border border-[var(--hg-border-light)] transition-all"
                  [class]="getSpecialistProgressClass(spec.status)">
                  <span class="text-sm flex-shrink-0">{{ getSpecialistIcon(spec.specialist_type) }}</span>
                  <div class="min-w-0 flex-1">
                    <p class="text-[11px] font-medium truncate" style="color: var(--hg-text-primary);">{{ spec.specialist_name }}</p>
                    <p class="text-[10px] opacity-60" style="color: var(--hg-text-tertiary);">{{ getSpecialistDisplayName(spec.specialist_type) }}</p>
                  </div>
                  @if (spec.status === 'running') {
                    <div class="w-3 h-3 border-2 border-[var(--hg-brand)] border-t-transparent rounded-full animate-spin flex-shrink-0"></div>
                  } @else if (spec.status === 'completed') {
                    <svg class="w-3.5 h-3.5 text-green-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
                    </svg>
                  } @else if (spec.status === 'failed') {
                    <svg class="w-3.5 h-3.5 text-red-500 flex-shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                    </svg>
                  }
                </div>
              }
            </div>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- D2 Complete — Full Results                    -->
      <!-- ============================================ -->
      @else if (pageState() === 'd2_complete') {
        @if (currentReport(); as report) {
          @if (getCMO(report); as cmo) {

            <!-- ============================================ -->
            <!-- SECTION 0: HEADER BAR WITH SCORE + DOWNLOAD  -->
            <!-- ============================================ -->
            <div class="card card-p-md card-elevated bg-[var(--hg-bg-secondary)]">
              <div class="flex items-center gap-5">
                <!-- Health Gauge (compact) -->
                <div class="relative flex-shrink-0">
                  <svg class="w-24 h-24 -rotate-90" viewBox="0 0 120 120">
                    <circle cx="60" cy="60" r="52" fill="none" stroke="#e5e7eb" stroke-width="10"/>
                    <circle cx="60" cy="60" r="52" fill="none"
                      [attr.stroke]="getHealthGaugeColor(cmo)"
                      stroke-width="10" stroke-linecap="round"
                      [attr.stroke-dasharray]="getHealthGaugeDash(cmo)"
                      stroke-dashoffset="0"
                      class="animate-gauge-fill"
                    />
                  </svg>
                  <div class="absolute inset-0 flex flex-col items-center justify-center">
                    <span class="text-xl font-black" style="color: var(--hg-text-primary);">{{ getHealthScore(cmo) }}</span>
                    <span class="text-[8px] font-medium uppercase tracking-wider" style="color: var(--hg-text-tertiary);">/ 100</span>
                  </div>
                </div>
                <!-- Summary -->
                <div class="flex-1 min-w-0">
                  <div class="flex items-center gap-2 flex-wrap">
                    <h3 class="text-base font-bold font-display" style="color: var(--hg-text-primary);">{{ cmo.health_score_label }}</h3>
                    <span class="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold border"
                      [class]="getUrgencyColor(cmo.urgency_level)">
                      {{ getUrgencyLabel(cmo.urgency_level) }}
                    </span>
                  </div>
                  <p class="text-xs mt-1 leading-relaxed line-clamp-2" style="color: var(--hg-text-secondary);">{{ cmo.overall_assessment }}</p>
                  <div class="flex items-center gap-3 mt-2 text-[10px]" style="color: var(--hg-text-tertiary);">
                    <span>👨‍⚕️ {{ cmo.specialist_consensus?.total_specialists || 0 }} specialists</span>
                    <span>🧪 {{ getTotalTestsAnalyzed(report) }} tests analyzed</span>
                  </div>
                </div>
                <!-- Download Button -->
                <button class="flex-shrink-0 btn-secondary btn-sm flex items-center gap-1.5">
                  <span>📥</span> Download
                </button>
              </div>
            </div>

            <!-- ============================================ -->
            <!-- SECTION 1: BODY SYSTEM STATUS GRID            -->
            <!-- ============================================ -->
            <div>
              <h3 class="section-header-title text-[10px] font-semibold uppercase tracking-wider px-1 mb-3 flex items-center gap-1.5" style="color: var(--hg-text-tertiary);">
                <span>🏥</span> Body System Status
              </h3>
              <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-2.5">
                @for (system of getBodySystems(report, cmo); track system.key; let i = $index) {
                  <div class="card card-hover card-p-sm cursor-pointer transition-all border-l-3 animate-fade-in-up"
                    [style.animation-delay]="(i * 60) + 'ms'"
                    [style.border-left-color]="getSystemStatusColor(system.score)"
                    [style.background-color]="getSystemBgColor(system.score)"
                    (click)="scrollToSection('concerns')">
                    <div class="text-2xl mb-1">{{ system.icon }}</div>
                    <p class="text-[11px] font-semibold leading-tight" style="color: var(--hg-text-primary);">{{ system.name }}</p>
                    <!-- Score bar -->
                    <div class="mt-2 w-full h-1.5 bg-[var(--hg-bg-tertiary)] rounded-full overflow-hidden">
                      <div class="h-full rounded-full transition-all duration-700 animate-bar-fill"
                        [style.width.%]="system.score"
                        [style.background-color]="getSystemStatusColor(system.score)"
                        [style.animation-delay]="(i * 80 + 200) + 'ms'">
                      </div>
                    </div>
                    <div class="flex items-center justify-between mt-1.5">
                      <span class="text-[9px] font-bold" [style.color]="getSystemStatusColor(system.score)">{{ system.score }}%</span>
                      <span class="text-[9px] font-medium px-1.5 py-0.5 rounded-full"
                        [class]="getSystemBadgeClass(system.score)">
                        {{ getSystemStatusLabel(system.score) }}
                      </span>
                    </div>
                  </div>
                }
              </div>
            </div>

            <!-- ============================================ -->
            <!-- SECTION 2: TEST VALUES DASHBOARD              -->
            <!-- ============================================ -->
            <div id="test-values">
              <h3 class="section-header-title text-[10px] font-semibold uppercase tracking-wider px-1 mb-3 flex items-center gap-1.5" style="color: var(--hg-text-tertiary);">
                <span>📊</span> Your Test Values at a Glance
              </h3>
              <div class="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                @for (tv of getKeyTestValues(report); track tv.name; let i = $index) {
                  <div class="card card-p-sm animate-fade-in-up" [style.animation-delay]="(i * 40) + 'ms'">
                    <p class="text-[10px] font-medium truncate" style="color: var(--hg-text-secondary);" [title]="tv.name">{{ tv.displayName }}</p>
                    <p class="text-sm font-bold mt-0.5" style="color: var(--hg-text-primary);">{{ tv.value }} <span class="text-[9px] font-normal" style="color: var(--hg-text-tertiary);">{{ tv.unit }}</span></p>
                    <!-- Value bar -->
                    <div class="relative mt-1.5 w-full h-2 bg-[var(--hg-bg-tertiary)] rounded-full overflow-hidden">
                      <!-- Green zone (normal range) -->
                      <div class="absolute h-full bg-green-200/60 rounded-full"
                        [style.left.%]="tv.normalStart"
                        [style.width.%]="tv.normalWidth">
                      </div>
                      <!-- Patient marker -->
                      <div class="absolute top-[-2px] w-2.5 h-2.5 rounded-full border-2 border-white shadow-sm transition-all duration-700"
                        [style.left.%]="tv.markerPos"
                        [style.background-color]="tv.statusColor">
                      </div>
                    </div>
                    <div class="flex items-center justify-between mt-1">
                      <span class="text-[8px]" style="color: var(--hg-text-tertiary);">{{ tv.refLabel }}</span>
                      <span class="text-[9px] font-semibold px-1 py-0.5 rounded"
                        [style.color]="tv.statusColor"
                        [style.background-color]="tv.statusBg">
                        {{ tv.statusLabel }}
                      </span>
                    </div>
                  </div>
                }
              </div>
            </div>

            <!-- ============================================ -->
            <!-- SECTION 3: PRIMARY CONCERNS (Visual Cards)    -->
            <!-- ============================================ -->
            @if (cmo.primary_concerns && cmo.primary_concerns.length > 0) {
              <div class="space-y-3" id="concerns">
                <h3 class="section-header-title text-[10px] font-semibold uppercase tracking-wider px-1 flex items-center gap-1.5" style="color: var(--hg-text-tertiary);">
                  <span>⚠️</span> Primary Concerns
                </h3>
                <div class="grid grid-cols-1 gap-3">
                  @for (concern of cmo.primary_concerns; track $index; let idx = $index) {
                    <div class="card card-hover overflow-hidden transition-all cursor-pointer animate-fade-in-up"
                      [style.animation-delay]="(idx * 80) + 'ms'"
                      (click)="toggleConcern(idx)">
                      <!-- Main card content -->
                      <div class="p-4">
                        <div class="flex items-start gap-3">
                          <!-- Confidence gauge -->
                          <div class="flex-shrink-0 w-14 h-14 rounded-xl flex flex-col items-center justify-center"
                            [class]="getConcernBgClass(concern.confidence)">
                            <span class="text-base font-black" [class]="getConcernTextClass(concern.confidence)">{{ (concern.confidence * 100).toFixed(0) }}%</span>
                            @if (isRootCauseConcern(concern, report)) {
                              <span class="text-[7px] font-bold text-purple-600 uppercase">Root</span>
                            }
                          </div>
                          <!-- Info -->
                          <div class="flex-1 min-w-0">
                            <h4 class="text-sm font-bold" style="color: var(--hg-text-primary);">{{ concern.condition }}</h4>
                            <!-- Value bar for the main finding -->
                            @if (getConcernTestValue(concern, report); as tv) {
                              <div class="mt-1.5 flex items-center gap-2">
                                <span class="text-[10px] flex-shrink-0" style="color: var(--hg-text-secondary);">{{ tv.value }} {{ tv.unit }}</span>
                                <div class="flex-1 h-1.5 bg-[var(--hg-bg-tertiary)] rounded-full overflow-hidden relative">
                                  <div class="absolute h-full bg-green-200/60 rounded-full"
                                    [style.left.%]="tv.normalStart" [style.width.%]="tv.normalWidth"></div>
                                  <div class="absolute top-[-1px] w-2 h-2 rounded-full border border-white shadow-sm"
                                    [style.left.%]="tv.markerPos" [style.background-color]="tv.statusColor"></div>
                                </div>
                                <span class="text-[9px] flex-shrink-0" style="color: var(--hg-text-tertiary);">Normal {{ tv.refLabel }}</span>
                              </div>
                            }
                            <p class="text-[11px] mt-1.5 line-clamp-1 leading-relaxed" style="color: var(--hg-text-secondary);">{{ concern.root_cause_explanation }}</p>
                            <!-- Badges row -->
                            <div class="flex items-center gap-1.5 mt-2 flex-wrap">
                              @if (getConcernReversibility(concern, report); as rev) {
                                <span class="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full text-[9px] font-semibold"
                                  [class]="rev === 'fully_reversible' ? 'bg-green-50 text-green-700' : rev === 'mostly_reversible' ? 'bg-lime-50 text-lime-700' : 'bg-amber-50 text-amber-700'">
                                  {{ rev === 'fully_reversible' ? '🟢 Reversible' : rev === 'mostly_reversible' ? '🟡 Mostly Reversible' : '🟠 Partially' }}
                                </span>
                              }
                              @if (getConcernSeverity(concern, report); as sev) {
                                <span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-semibold border"
                                  [class]="getD2SeverityColor(sev)">{{ getD2SeverityLabel(sev) }}</span>
                              }
                              @if (concern.specialists_agreed && concern.specialists_agreed.length > 0) {
                                <span class="text-[9px] flex items-center gap-0.5" style="color: var(--hg-text-tertiary);">👥 {{ concern.specialists_agreed.length }} agree</span>
                              }
                              @if (isRootCauseConcern(concern, report)) {
                                <span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-purple-50 text-purple-700">↗️ Root Cause</span>
                              }
                              @if (getBiomarkerTrend(concern.condition)) {
                                @let trend = getBiomarkerTrend(concern.condition)!;
                                <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-medium"
                                  [class]="trend.trend === 'improving' ? 'bg-green-50 text-green-700' : trend.trend === 'worsening' ? 'bg-red-50 text-red-700' : 'bg-gray-50 text-gray-500'"
                                  [title]="'Previous: ' + trend.previous">
                                  {{ trend.trend === 'improving' ? '↓' : trend.trend === 'worsening' ? '↑' : '→' }}
                                  {{ trend.change_pct > 0 ? '+' : '' }}{{ trend.change_pct }}% from previous
                                </span>
                              }
                            </div>
                          </div>
                          <!-- Expand arrow -->
                          <svg class="w-4 h-4 flex-shrink-0 transition-transform mt-1" style="color: var(--hg-text-tertiary);"
                            [class.rotate-180]="expandedConcern() === idx"
                            fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>
                          </svg>
                        </div>
                      </div>

                      <!-- Expanded Detail Panel -->
                      @if (expandedConcern() === idx) {
                        <div class="border-t border-[var(--hg-border-light)] px-4 py-3 space-y-3 bg-[var(--hg-bg-primary)]" (click)="$event.stopPropagation()">
                          <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <div>
                              <p class="text-[10px] font-semibold mb-1" style="color: var(--hg-text-secondary);">🔍 Root Cause</p>
                              <p class="text-xs leading-relaxed" style="color: var(--hg-text-primary);">{{ concern.root_cause_explanation }}</p>
                            </div>
                            <div>
                              <p class="text-[10px] font-semibold mb-1" style="color: var(--hg-text-secondary);">⚡ If Left Untreated</p>
                              <p class="text-xs leading-relaxed" style="color: var(--hg-text-secondary);">{{ concern.consequence_if_untreated }}</p>
                            </div>
                          </div>
                          <div>
                            <p class="text-[10px] font-semibold mb-1" style="color: var(--hg-text-secondary);">👥 Specialists Who Agreed</p>
                            <div class="flex flex-wrap gap-1.5">
                              @for (specType of concern.specialists_agreed; track specType) {
                                <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-medium border"
                                  [class]="getSpecialistColor(specType)">
                                  {{ getSpecialistIcon(specType) }} {{ getSpecialistDisplayName(specType) }}
                                </span>
                              }
                            </div>
                          </div>
                          @if (getSpecialistFindingsForConcern(concern, report); as specFindings) {
                            @if (specFindings.length > 0) {
                              <div>
                                <p class="text-[10px] font-semibold mb-1" style="color: var(--hg-text-secondary);">📋 Detailed Findings</p>
                                @for (sf of specFindings; track $index) {
                                  <div class="bg-[var(--hg-bg-secondary)] rounded-xl p-3 mb-2 border border-[var(--hg-border-light)]">
                                    <div class="flex items-center gap-2 flex-wrap">
                                      <span class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ sf.title }}</span>
                                      <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold border"
                                        [class]="getD2SeverityColor(sf.severity)">{{ getD2SeverityLabel(sf.severity) }}</span>
                                      <span class="text-[9px]" style="color: var(--hg-text-tertiary);">{{ getD2ReversibilityLabel(sf.reversibility) }}</span>
                                    </div>
                                    <p class="text-[11px] mt-1.5 leading-relaxed" style="color: var(--hg-text-secondary);">{{ sf.patient_explanation.simple_summary }}</p>
                                    <p class="text-[11px] mt-1 leading-relaxed" style="color: var(--hg-text-secondary);">{{ sf.patient_explanation.what_you_can_do }}</p>
                                    @if (sf.patient_explanation.encouraging_note) {
                                      <p class="text-[11px] text-green-600 mt-1.5 italic">{{ sf.patient_explanation.encouraging_note }}</p>
                                    }
                                  </div>
                                }
                              </div>
                            }
                          }
                          <!-- Research for this finding -->
                          @if (findingResearchResults().has(concern.condition)) {
                            <div class="p-3 bg-[var(--hg-bg-secondary)] rounded-xl border border-[var(--hg-border-light)] mt-1">
                              <div class="flex justify-between items-center mb-2">
                                <span class="text-[10px] font-bold" style="color: var(--hg-text-primary);">🔬 Research Summary</span>
                                <span class="text-[9px] px-1.5 py-0.5 rounded-full font-semibold"
                                  [style.background]="getEvidenceBadgeColor(findingResearchResults().get(concern.condition)!.evidence_strength) + '20'"
                                  [style.color]="getEvidenceBadgeColor(findingResearchResults().get(concern.condition)!.evidence_strength)">
                                  {{ findingResearchResults().get(concern.condition)!.evidence_strength }}
                                  ({{ findingResearchResults().get(concern.condition)!.evidence_score }}/10)
                                </span>
                              </div>
                              <p class="text-[11px] leading-relaxed mb-2" style="color: var(--hg-text-primary);">{{ findingResearchResults().get(concern.condition)!.summary }}</p>
                              @if (findingResearchResults().get(concern.condition)!.personalized_interpretation) {
                                <p class="text-[11px] px-2.5 py-1.5 rounded-xl mb-2 bg-[var(--hg-brand-bg)]" style="color: var(--hg-brand);">
                                  🎯 {{ findingResearchResults().get(concern.condition)!.personalized_interpretation }}
                                </p>
                              }
                              <div class="flex items-center gap-3">
                                <a [routerLink]="['/research']" [queryParams]="{ q: concern.condition }"
                                  class="text-[10px] font-medium no-underline" style="color: var(--hg-brand);">
                                  View full research →
                                </a>
                                @if (findingResearchResults().get(concern.condition)!.sources?.length) {
                                  <span class="text-[10px]" style="color: var(--hg-text-tertiary);">
                                    {{ findingResearchResults().get(concern.condition)!.sources.length }} papers cited
                                  </span>
                                }
                              </div>
                            </div>
                          } @else {
                            <button
                              class="text-[10px] font-medium px-2.5 py-1 bg-[var(--hg-brand-bg)] border border-[var(--hg-border-light)] rounded-xl transition-colors mt-1" style="color: var(--hg-brand);"
                              [disabled]="researchingFinding() === concern.condition"
                              [class.opacity-50]="researchingFinding() === concern.condition"
                              (click)="researchFinding(concern); $event.stopPropagation()">
                              @if (researchingFinding() === concern.condition) {
                                <span class="inline-flex items-center gap-1">
                                  <span class="w-2.5 h-2.5 border-2 border-blue-500 border-t-transparent rounded-full animate-spin inline-block"></span>
                                  Researching...
                                </span>
                              } @else {
                                🔬 Research this finding
                              }
                            </button>
                          }

                          <button class="text-xs font-semibold flex items-center gap-1.5 mt-1" style="color: var(--hg-brand);"
                            (click)="discussWithDoctor(concern.condition); $event.stopPropagation()">
                            💬 Discuss with Dr. Arjun
                          </button>
                        </div>
                      }
                    </div>
                  }
                </div>
              </div>

              <!-- View All Trends link -->
              @if (biomarkerTrends().size > 0) {
                <div class="mt-2 flex justify-end">
                  <a routerLink="/longitudinal" class="text-[11px] font-medium inline-flex items-center gap-1" style="color: var(--hg-brand);">
                    📈 View all biomarker trends →
                  </a>
                </div>
              }
            }

            <!-- Causal Network / Chain -->
            @if (hasNetworkData(cmo)) {
              <!-- ===== CAUSAL NETWORK (New Multi-Cause Graph) ===== -->
              <div class="card card-p-md">
                <div class="flex items-center justify-between mb-3">
                  <h3 class="section-header-title text-xs font-semibold uppercase tracking-wider" style="color: var(--hg-text-secondary);">How They Connect</h3>
                  <div class="hidden sm:flex items-center gap-1">
                    <button
                      class="px-2 py-0.5 rounded text-[10px] font-medium transition-colors"
                      [class]="networkViewMode() === 'simple' ? 'bg-primary-100 text-primary-700' : 'text-gray-400 hover:text-gray-600'"
                      (click)="networkViewMode.set('simple')"
                    >Simple</button>
                    <button
                      class="px-2 py-0.5 rounded text-[10px] font-medium transition-colors"
                      [class]="networkViewMode() === 'full' ? 'bg-primary-100 text-primary-700' : 'text-gray-400 hover:text-gray-600'"
                      (click)="networkViewMode.set('full')"
                    >Full Network</button>
                  </div>
                </div>

                <!-- Overall Narrative -->
                @if (cmo.causal_network!.overall_narrative) {
                  <p class="text-xs leading-relaxed mb-4 italic" style="color: var(--hg-text-secondary);">{{ cmo.causal_network!.overall_narrative }}</p>
                }

                <!-- SIMPLE VIEW (default, also mobile fallback) -->
                @if (networkViewMode() === 'simple' || isMobileView()) {
                  <div class="space-y-1">
                    <!-- Root Causes -->
                    @for (node of getNodesByLayer(cmo, 'root'); track node.finding_name) {
                      <div class="border-l-4 border-purple-400 pl-3 py-2 cursor-pointer hover:bg-purple-50/50 rounded-r-lg transition-colors"
                        (click)="selectNode(node)">
                        <div class="flex items-center gap-2 flex-wrap">
                          <span class="text-xs font-semibold text-purple-800">{{ node.finding_name }}</span>
                          <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">Root Cause</span>
                          @if (node.severity) {
                            <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold border"
                              [class]="getD2SeverityColor(node.severity)">{{ getD2SeverityLabel(node.severity) }}</span>
                          }
                        </div>
                        <div class="text-[10px] mt-1" style="color: var(--hg-text-secondary);">{{ node.potential_causes?.length || 0 }} potential causes analyzed</div>
                      </div>
                      <!-- Downstream edges from this root -->
                      @for (edge of getDownstreamEdges(cmo, node.finding_name); track edge.to) {
                        <div class="ml-6 flex items-start gap-2 py-1.5">
                          <div class="flex flex-col items-center mt-0.5">
                            <div class="w-px h-2 bg-[var(--hg-border-light)]"></div>
                            <svg class="w-2.5 h-2.5" style="color: var(--hg-text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                              <path stroke-linecap="round" stroke-linejoin="round" d="M19 14l-7 7m0 0l-7-7"/>
                            </svg>
                          </div>
                          <div class="cursor-pointer hover:bg-orange-50/50 rounded px-2 py-1 -ml-1 transition-colors"
                            (click)="selectNodeByName(cmo, edge.to)">
                            <span class="text-xs font-medium text-orange-700">{{ edge.to }}</span>
                            <span class="text-[10px] ml-1.5" style="color: var(--hg-text-tertiary);">{{ edge.mechanism }}</span>
                            @if (edge.probability) {
                              <span class="text-[9px] ml-1" style="color: var(--hg-text-tertiary);">({{ (edge.probability * 100).toFixed(0) }}%)</span>
                            }
                          </div>
                        </div>
                      }
                    }

                    <!-- Independent Findings -->
                    @if (cmo.causal_network!.independent_findings && cmo.causal_network!.independent_findings.length > 0) {
                      <div class="mt-3 pt-3 border-t border-[var(--hg-border-light)]">
                        <p class="text-[10px] font-semibold uppercase mb-1.5" style="color: var(--hg-text-tertiary);">Independent Findings</p>
                        @for (finding of cmo.causal_network!.independent_findings; track $index) {
                          <div class="border-l-4 border-[var(--hg-border-light)] pl-3 py-1.5 cursor-pointer hover:bg-[var(--hg-bg-primary)] rounded-r-lg transition-colors"
                            (click)="selectNodeByName(cmo, finding)">
                            <span class="text-xs font-medium" style="color: var(--hg-text-primary);">{{ finding }}</span>
                          </div>
                        }
                      </div>
                    }
                  </div>
                } @else {
                  <!-- FULL NETWORK VIEW (desktop only) -->
                  <div class="space-y-4">
                    <!-- Row 1: Upstream / Contributing Factors -->
                    @if (getNodesByLayer(cmo, 'upstream').length > 0) {
                      <div>
                        <p class="text-[10px] font-semibold text-green-600 uppercase mb-2">{{ getLayerLabel('upstream') }}</p>
                        <div class="flex flex-wrap gap-2">
                          @for (node of getNodesByLayer(cmo, 'upstream'); track node.finding_name) {
                            <button
                              class="px-3 py-1.5 rounded-lg border text-xs font-medium transition-all hover:shadow-sm"
                              [class]="selectedNetworkNode()?.finding_name === node.finding_name ? 'bg-green-100 border-green-400 text-green-800 ring-2 ring-green-300' : 'bg-green-50 border-green-200 text-green-700'"
                              (click)="selectNode(node)">
                              {{ node.finding_name }}
                            </button>
                          }
                        </div>
                      </div>
                    }

                    <!-- Connection arrows (upstream → root) -->
                    @if (getNodesByLayer(cmo, 'upstream').length > 0 && getNodesByLayer(cmo, 'root').length > 0) {
                      <div class="flex justify-center">
                        <div class="flex flex-col items-center">
                          <div class="w-px h-4 bg-[var(--hg-border-light)]"></div>
                          <svg class="w-3 h-3" style="color: var(--hg-text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M19 14l-7 7m0 0l-7-7"/>
                          </svg>
                        </div>
                      </div>
                    }

                    <!-- Row 2: Root Causes -->
                    @if (getNodesByLayer(cmo, 'root').length > 0) {
                      <div>
                        <p class="text-[10px] font-semibold text-purple-600 uppercase mb-2">{{ getLayerLabel('root') }}</p>
                        <div class="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          @for (node of getNodesByLayer(cmo, 'root'); track node.finding_name) {
                            <button
                              class="p-3 rounded-lg border-2 text-left transition-all hover:shadow-sm"
                              [class]="selectedNetworkNode()?.finding_name === node.finding_name ? 'bg-purple-100 border-purple-400 ring-2 ring-purple-300' : 'bg-purple-50 border-purple-200'"
                              (click)="selectNode(node)">
                              <div class="flex items-center gap-2 flex-wrap">
                                <span class="text-xs font-bold text-purple-800">{{ node.finding_name }}</span>
                                @if (node.severity) {
                                  <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold border"
                                    [class]="getD2SeverityColor(node.severity)">{{ getD2SeverityLabel(node.severity) }}</span>
                                }
                              </div>
                              <p class="text-[10px] text-purple-600 mt-1">{{ node.potential_causes?.length || 0 }} causes analyzed</p>
                            </button>
                          }
                        </div>
                      </div>
                    }

                    <!-- Connection arrows (root → downstream) -->
                    @if (getNodesByLayer(cmo, 'root').length > 0 && getNodesByLayer(cmo, 'downstream').length > 0) {
                      <div class="flex justify-center">
                        <div class="flex flex-col items-center">
                          <div class="w-px h-4 bg-[var(--hg-border-light)]"></div>
                          <svg class="w-3 h-3" style="color: var(--hg-text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M19 14l-7 7m0 0l-7-7"/>
                          </svg>
                        </div>
                      </div>
                    }

                    <!-- Row 3: Downstream Effects -->
                    @if (getNodesByLayer(cmo, 'downstream').length > 0) {
                      <div>
                        <p class="text-[10px] font-semibold text-orange-600 uppercase mb-2">{{ getLayerLabel('downstream') }}</p>
                        <div class="flex flex-wrap gap-2">
                          @for (node of getNodesByLayer(cmo, 'downstream'); track node.finding_name) {
                            <button
                              class="px-3 py-2 rounded-lg border text-left transition-all hover:shadow-sm"
                              [class]="selectedNetworkNode()?.finding_name === node.finding_name ? 'bg-orange-100 border-orange-400 text-orange-800 ring-2 ring-orange-300' : 'bg-orange-50 border-orange-200 text-orange-700'"
                              (click)="selectNode(node)">
                              <span class="text-xs font-medium">{{ node.finding_name }}</span>
                              @if (node.severity) {
                                <span class="inline-flex items-center px-1 py-0 rounded text-[8px] font-semibold border ml-1"
                                  [class]="getD2SeverityColor(node.severity)">{{ getD2SeverityLabel(node.severity) }}</span>
                              }
                            </button>
                          }
                        </div>
                      </div>
                    }

                    <!-- Independent Findings -->
                    @if (cmo.causal_network!.independent_findings && cmo.causal_network!.independent_findings.length > 0) {
                      <div class="pt-3 border-t border-[var(--hg-border-light)]">
                        <p class="text-[10px] font-semibold uppercase mb-2" style="color: var(--hg-text-secondary);">Independent Findings</p>
                        <div class="flex flex-wrap gap-2">
                          @for (finding of cmo.causal_network!.independent_findings; track $index) {
                            <button
                              class="px-3 py-1.5 rounded-xl border bg-[var(--hg-bg-primary)] border-[var(--hg-border-light)] text-xs font-medium hover:bg-[var(--hg-bg-tertiary)] transition-colors" style="color: var(--hg-text-secondary);"
                              (click)="selectNodeByName(cmo, finding)">
                              {{ finding }}
                            </button>
                          }
                        </div>
                      </div>
                    }
                  </div>
                }

                <!-- NODE DETAIL PANEL (slide-in) -->
                @if (selectedNetworkNode(); as selNode) {
                  <div class="mt-4 border-t border-[var(--hg-border-light)] pt-4">
                    <div class="flex items-center justify-between mb-3">
                      <div class="flex items-center gap-2">
                        <h4 class="text-sm font-bold" style="color: var(--hg-text-primary);">{{ selNode.finding_name }}</h4>
                        @if (selNode.is_root_cause) {
                          <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">Root Cause</span>
                        }
                        @if (selNode.severity) {
                          <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold border"
                            [class]="getD2SeverityColor(selNode.severity)">{{ getD2SeverityLabel(selNode.severity) }}</span>
                        }
                      </div>
                      <button class="p-1" style="color: var(--hg-text-tertiary);" (click)="selectedNetworkNode.set(null)">
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                        </svg>
                      </button>
                    </div>

                    <p class="text-[10px] font-semibold uppercase mb-2" style="color: var(--hg-text-secondary);">Potential Causes ({{ selNode.potential_causes?.length || 0 }})</p>

                    <div class="space-y-2">
                      @for (cause of selNode.potential_causes; track $index) {
                        <div class="p-3 rounded-xl border transition-all"
                          [class]="cause.category === 'ruled_out' ? 'bg-red-50/50 border-red-100' : 'bg-[var(--hg-bg-secondary)] border-[var(--hg-border-light)]'"
                          [style.opacity]="getStrengthOpacity(cause.strength)">
                          <div class="flex items-center justify-between flex-wrap gap-1">
                            <div class="flex items-center gap-1.5">
                              <span class="text-sm">{{ getCauseCategoryIcon(cause.category) }}</span>
                              <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold border"
                                [class]="getCauseCategoryColor(cause.category)">
                                {{ getCauseCategoryLabel(cause.category) }}
                              </span>
                              <span class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ cause.cause_name }}</span>
                            </div>
                            <div class="flex items-center gap-2">
                              @if (cause.is_modifiable) {
                                <span class="text-[9px] text-green-600 font-medium">Modifiable</span>
                              }
                              <span class="text-xs font-bold" [class]="getProbabilityColor(cause.probability)">
                                {{ (cause.probability * 100).toFixed(0) }}%
                              </span>
                            </div>
                          </div>

                          <p class="text-[11px] mt-1.5 leading-relaxed" style="color: var(--hg-text-secondary);">{{ cause.explanation }}</p>

                          <!-- Probability bar -->
                          <div class="mt-2 w-full h-1.5 bg-[var(--hg-bg-tertiary)] rounded-full overflow-hidden">
                            <div class="h-full rounded-full transition-all"
                              [class]="getProbabilityBarColor(cause.probability)"
                              [style.width.%]="cause.probability * 100">
                            </div>
                          </div>

                          <!-- Evidence -->
                          @if ((cause.evidence_for && cause.evidence_for.length > 0) || (cause.evidence_against && cause.evidence_against.length > 0)) {
                            <div class="mt-2 flex flex-wrap gap-1.5">
                              @for (ev of cause.evidence_for; track $index) {
                                <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] bg-green-50 text-green-700 border border-green-200">
                                  <span class="mr-0.5">+</span> {{ ev }}
                                </span>
                              }
                              @for (ev of cause.evidence_against; track $index) {
                                <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] bg-red-50 text-red-600 border border-red-200">
                                  <span class="mr-0.5">-</span> {{ ev }}
                                </span>
                              }
                            </div>
                          }

                          <!-- Action if cause -->
                          @if (cause.action_if_cause) {
                            <div class="mt-2 text-[10px] text-primary-700 flex items-start gap-1">
                              <span class="font-semibold flex-shrink-0">Action:</span>
                              <span>{{ cause.action_if_cause }}</span>
                            </div>
                          }

                          <!-- Ruled out reason -->
                          @if (cause.category === 'ruled_out' && cause.ruled_out_reason) {
                            <div class="mt-2 text-[10px] text-red-600 flex items-start gap-1">
                              <span class="font-semibold flex-shrink-0">Ruled out because:</span>
                              <span>{{ cause.ruled_out_reason }}</span>
                            </div>
                          }
                        </div>
                      }
                    </div>
                  </div>
                }

                <!-- Ruled-Out / Cleared Section -->
                @if (cmo.causal_network!.ruled_out_summary && cmo.causal_network!.ruled_out_summary.length > 0) {
                  <details class="mt-4 pt-3 border-t border-[var(--hg-border-light)]">
                    <summary class="text-[10px] font-semibold uppercase tracking-wider cursor-pointer flex items-center gap-1.5" style="color: var(--hg-text-secondary);">
                      <span>✅</span> Conditions Cleared ({{ cmo.causal_network!.ruled_out_summary.length }})
                    </summary>
                    <div class="mt-2 grid grid-cols-1 md:grid-cols-2 gap-1.5">
                      @for (item of cmo.causal_network!.ruled_out_summary; track $index) {
                        <div class="p-2.5 bg-green-50/60 rounded-lg border border-green-100">
                          <div class="flex items-start gap-2">
                            <span class="text-green-500 text-sm flex-shrink-0 mt-0.5">✅</span>
                            <div class="min-w-0">
                              <p class="text-[11px] font-bold text-green-800">CLEARED: {{ item.suspected_cause }}</p>
                              <p class="text-[10px] text-green-700 mt-0.5 leading-relaxed">{{ item.why_ruled_out }}</p>
                            </div>
                          </div>
                        </div>
                      }
                    </div>
                  </details>
                }
              </div>
            } @else if (cmo.unified_causal_chain && cmo.unified_causal_chain.length > 0) {
              <!-- ===== FALLBACK: Old Linear Causal Chain ===== -->
              <div class="card card-p-md">
                <h3 class="section-header-title text-xs font-semibold uppercase tracking-wider mb-3" style="color: var(--hg-text-secondary);">How They Connect</h3>
                <div class="flex flex-col items-center">
                  @for (link of cmo.unified_causal_chain; track $index; let isLast = $last) {
                    @if ($index === 0) {
                      <div class="px-3 py-1.5 bg-purple-50 border border-purple-200 rounded-lg">
                        <span class="text-xs font-semibold text-purple-700">{{ link.from }}</span>
                      </div>
                      <div class="flex flex-col items-center my-1">
                        <div class="w-px h-3 bg-[var(--hg-border-light)]"></div>
                        <span class="text-[9px] px-2 text-center max-w-[200px]" style="color: var(--hg-text-tertiary);">{{ link.explanation }}</span>
                        <div class="w-px h-3 bg-[var(--hg-border-light)]"></div>
                        <svg class="w-3 h-3" style="color: var(--hg-text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M19 14l-7 7m0 0l-7-7"/>
                        </svg>
                      </div>
                    } @else {
                      <div class="flex flex-col items-center my-1">
                        <span class="text-[9px] px-2 text-center max-w-[200px]" style="color: var(--hg-text-tertiary);">{{ link.explanation }}</span>
                        <div class="w-px h-3 bg-[var(--hg-border-light)]"></div>
                        <svg class="w-3 h-3" style="color: var(--hg-text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M19 14l-7 7m0 0l-7-7"/>
                        </svg>
                      </div>
                    }
                    <div class="px-3 py-1.5 rounded-lg border"
                      [class]="isLast ? 'bg-orange-50 border-orange-200' : 'bg-blue-50 border-blue-200'">
                      <span class="text-xs font-semibold"
                        [class]="isLast ? 'text-orange-700' : 'text-blue-700'">{{ link.to }}</span>
                    </div>
                  }
                </div>
              </div>
            }

            <!-- Medication Alerts (Visual Warning Cards) -->
            @if (cmo.medication_alerts && cmo.medication_alerts.length > 0) {
              <div>
                <h3 class="section-header-title text-[10px] font-semibold uppercase tracking-wider px-1 mb-3 flex items-center gap-1.5" style="color: var(--hg-text-tertiary);">
                  <span>💊</span> Medication Alerts
                </h3>
                <div class="grid grid-cols-1 md:grid-cols-2 gap-2">
                  @for (alert of cmo.medication_alerts; track $index) {
                    <div class="card card-p-sm border-l-3 transition-all card-hover"
                      [class]="alert.severity === 'critical' ? 'border-l-red-500 bg-red-50/30' : alert.severity === 'warning' ? 'border-l-amber-500 bg-amber-50/30' : 'border-l-blue-500 bg-blue-50/30'">
                      <div class="flex items-start gap-2">
                        <span class="text-lg flex-shrink-0">{{ alert.severity === 'critical' ? '🔴' : alert.severity === 'warning' ? '⚠️' : 'ℹ️' }}</span>
                        <div class="min-w-0">
                          <p class="text-xs font-bold" style="color: var(--hg-text-primary);">{{ alert.medication }}</p>
                          <p class="text-[11px] mt-0.5 leading-relaxed" style="color: var(--hg-text-secondary);">{{ alert.alert }}</p>
                        </div>
                      </div>
                    </div>
                  }
                </div>
              </div>
            }

            <!-- ============================================ -->
            <!-- SECTION 7: AI CONSENSUS PANEL (Improved)      -->
            <!-- ============================================ -->
            <div class="card overflow-hidden">
              <button
                class="w-full p-4 flex items-center justify-between hover:bg-[var(--hg-bg-primary)] transition-colors"
                (click)="toggleConsensusPanel()"
              >
                <div class="flex items-center gap-3">
                  <div class="icon-container icon-container-sm bg-indigo-50 flex-shrink-0">
                    <svg class="w-4 h-4 text-indigo-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/>
                    </svg>
                  </div>
                  <div>
                    <div class="flex items-center gap-2">
                      <span class="text-xs font-bold" style="color: var(--hg-text-primary);">AI Consensus Panel</span>
                      @if (consensusCards().length > 0) {
                        <span class="inline-flex items-center px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-indigo-50 text-indigo-600 border border-indigo-200">
                          {{ consensusCards().length }} specialists
                        </span>
                      }
                    </div>
                    <p class="text-[10px] mt-0.5" style="color: var(--hg-text-tertiary);">Each finding analyzed by 3 independent AI models</p>
                  </div>
                </div>
                <svg class="w-4 h-4 transition-transform" style="color: var(--hg-text-tertiary);"
                  [class.rotate-180]="consensusPanelExpanded()"
                  fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>
                </svg>
              </button>

              @if (consensusPanelExpanded()) {
                <div class="border-t border-[var(--hg-border-light)]">
                  @if (consensusLoading()) {
                    <div class="flex items-center justify-center py-8">
                      <div class="w-5 h-5 border-2 border-[var(--hg-brand)] border-t-transparent rounded-full animate-spin mr-2"></div>
                      <span class="text-xs" style="color: var(--hg-text-secondary);">Loading consensus data...</span>
                    </div>
                  } @else if (consensusCards().length === 0) {
                    <div class="p-4 text-center text-xs" style="color: var(--hg-text-tertiary);">No consensus data available</div>
                  } @else {
                    <!-- Consensus Summary Bar -->
                    <div class="px-4 py-3 bg-[var(--hg-bg-primary)] border-b border-[var(--hg-border-light)]">
                      <div class="flex items-center justify-between flex-wrap gap-2">
                        <div class="flex items-center gap-4">
                          <!-- Model Legend -->
                          <div class="flex items-center gap-2">
                            <div class="flex items-center gap-1">
                              <div class="w-3.5 h-3.5 bg-purple-100 rounded flex items-center justify-center"><span class="text-[7px] font-bold text-purple-700">C</span></div>
                              <span class="text-[9px]" style="color: var(--hg-text-secondary);">Claude</span>
                            </div>
                            <div class="flex items-center gap-1">
                              <div class="w-3.5 h-3.5 bg-green-100 rounded flex items-center justify-center"><span class="text-[7px] font-bold text-green-700">G</span></div>
                              <span class="text-[9px]" style="color: var(--hg-text-secondary);">GPT</span>
                            </div>
                            <div class="flex items-center gap-1">
                              <div class="w-3.5 h-3.5 bg-blue-100 rounded flex items-center justify-center"><span class="text-[7px] font-bold text-blue-700">O</span></div>
                              <span class="text-[9px]" style="color: var(--hg-text-secondary);">Gemini</span>
                            </div>
                          </div>
                          <span class="text-[10px]" style="color: var(--hg-text-secondary);">
                            <span class="font-semibold text-green-600">{{ getFullConsensusCount() }}/{{ getNonCMOCards().length }}</span> full agreement
                          </span>
                        </div>
                        <div class="flex items-center gap-3 text-[10px]" style="color: var(--hg-text-tertiary);">
                          @if (report.d2_total_cost) {
                            <span class="flex items-center gap-1">
                              <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                              {{ formatCost(report.d2_total_cost) }}
                            </span>
                          }
                          @if (report.d2_started_at && report.d2_completed_at) {
                            <span class="flex items-center gap-1">
                              <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                              {{ getAnalysisDuration(report) }}s
                            </span>
                          }
                        </div>
                      </div>
                    </div>

                    <!-- Specialist Consensus Cards -->
                    <div class="p-3 space-y-2">
                      @for (card of consensusCards(); track card.specialist_type) {
                        <div class="rounded-xl border overflow-hidden transition-all"
                          [class]="expandedConsensusCard() === card.specialist_type ? 'border-indigo-200 shadow-sm' : 'border-[var(--hg-border-light)]'">
                          <!-- Card Header -->
                          <button
                            class="w-full px-3 py-2.5 flex items-center justify-between hover:bg-[var(--hg-bg-primary)] transition-colors"
                            (click)="toggleConsensusCard(card.specialist_type)"
                          >
                            <div class="flex items-center gap-2 min-w-0">
                              <span class="text-sm flex-shrink-0">{{ getSpecialistIcon(card.specialist_type) }}</span>
                              <div class="min-w-0">
                                <div class="flex items-center gap-1.5">
                                  <span class="text-[11px] font-semibold truncate" style="color: var(--hg-text-primary);">{{ getSpecialistDoctorName(card.specialist_type) }}</span>
                                  <span class="text-[10px] hidden sm:inline" style="color: var(--hg-text-tertiary);">{{ getSpecialistDisplayName(card.specialist_type) }}</span>
                                </div>
                              </div>
                            </div>
                            <div class="flex items-center gap-2 flex-shrink-0">
                              <!-- Model status indicators -->
                              <div class="flex items-center gap-0.5">
                                @for (model of card.models; track model.model_id) {
                                  <span class="inline-flex items-center justify-center w-4 h-4 rounded text-[8px] font-bold"
                                    [class]="model.success ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'"
                                    [title]="model.model_label + (model.success ? ' ✓' : ' ✗')">
                                    {{ getModelShortLabel(model.model_id) }}
                                  </span>
                                }
                              </div>
                              <!-- Consensus badge -->
                              <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-semibold border"
                                [class]="getConsensusColor(card.consensus_level)">
                                {{ getConsensusLabel(card.consensus_level) }}
                              </span>
                              <svg class="w-3.5 h-3.5 transition-transform" style="color: var(--hg-text-tertiary);"
                                [class.rotate-180]="expandedConsensusCard() === card.specialist_type"
                                fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                                <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>
                              </svg>
                            </div>
                          </button>

                          <!-- Expanded Card Content -->
                          @if (expandedConsensusCard() === card.specialist_type) {
                            <div class="border-t border-[var(--hg-border-light)] bg-[var(--hg-bg-primary)]">
                              <!-- Model Comparison Table -->
                              <div class="overflow-x-auto">
                                <table class="w-full text-[10px]">
                                  <thead>
                                    <tr class="border-b border-[var(--hg-border-light)]">
                                      <th class="px-3 py-2 text-left font-medium w-24" style="color: var(--hg-text-secondary);"></th>
                                      @for (model of card.models; track model.model_id) {
                                        <th class="px-3 py-2 text-center font-semibold"
                                          [class]="model.success ? 'text-gray-700' : 'text-red-400'">
                                          {{ model.model_label }}
                                          @if (model.success) {
                                            <svg class="w-3 h-3 text-green-500 inline ml-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
                                          } @else {
                                            <svg class="w-3 h-3 text-red-500 inline ml-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                                          }
                                        </th>
                                      }
                                    </tr>
                                  </thead>
                                  <tbody>
                                    <tr class="border-b border-[var(--hg-border-light)]">
                                      <td class="px-3 py-1.5 font-medium" style="color: var(--hg-text-secondary);">Key Finding</td>
                                      @for (model of card.models; track model.model_id) {
                                        <td class="px-3 py-1.5 text-center"
                                          [class]="getComparisonClass(card.models, model, 'key_finding')">
                                          {{ model.key_finding || (model.success ? 'No findings' : 'Failed') }}
                                        </td>
                                      }
                                    </tr>
                                    <tr class="border-b border-[var(--hg-border-light)]">
                                      <td class="px-3 py-1.5 font-medium" style="color: var(--hg-text-secondary);">Findings</td>
                                      @for (model of card.models; track model.model_id) {
                                        <td class="px-3 py-1.5 text-center">
                                          {{ model.success ? model.findings_count : '—' }}
                                        </td>
                                      }
                                    </tr>
                                    @if (hasAnySeverity(card)) {
                                      <tr class="border-b border-[var(--hg-border-light)]">
                                        <td class="px-3 py-1.5 font-medium" style="color: var(--hg-text-secondary);">Severity</td>
                                        @for (model of card.models; track model.model_id) {
                                          <td class="px-3 py-1.5 text-center"
                                            [class]="getComparisonClass(card.models, model, 'severity')">
                                            {{ model.severity || '—' }}
                                          </td>
                                        }
                                      </tr>
                                    }
                                    @if (hasAnyConfidence(card)) {
                                      <tr class="border-b border-[var(--hg-border-light)]">
                                        <td class="px-3 py-1.5 font-medium" style="color: var(--hg-text-secondary);">Confidence</td>
                                        @for (model of card.models; track model.model_id) {
                                          <td class="px-3 py-1.5 text-center">
                                            {{ model.confidence ? ((model.confidence * 100).toFixed(0) + '%') : '—' }}
                                          </td>
                                        }
                                      </tr>
                                    }
                                    <tr class="border-b border-[var(--hg-border-light)]">
                                      <td class="px-3 py-1.5 font-medium" style="color: var(--hg-text-secondary);">Latency</td>
                                      @for (model of card.models; track model.model_id) {
                                        <td class="px-3 py-1.5 text-center" style="color: var(--hg-text-tertiary);">
                                          {{ model.latency_ms ? ((model.latency_ms / 1000).toFixed(1) + 's') : '—' }}
                                        </td>
                                      }
                                    </tr>
                                    <tr>
                                      <td class="px-3 py-1.5 font-medium" style="color: var(--hg-text-secondary);">Cost</td>
                                      @for (model of card.models; track model.model_id) {
                                        <td class="px-3 py-1.5 text-center" style="color: var(--hg-text-tertiary);">
                                          {{ model.cost_estimate ? ('$' + model.cost_estimate.toFixed(4)) : '—' }}
                                        </td>
                                      }
                                    </tr>
                                  </tbody>
                                </table>
                              </div>

                              <!-- Consensus Decision -->
                              <div class="px-3 py-2 border-t border-[var(--hg-border-light)] bg-[var(--hg-bg-secondary)] flex items-start gap-1.5">
                                <svg class="w-3 h-3 text-indigo-400 flex-shrink-0 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                                  <path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
                                </svg>
                                <p class="text-[10px]" style="color: var(--hg-text-secondary);">
                                  @if (card.consensus_level === 'full') {
                                    All 3 models agreed on the primary finding. High confidence in results.
                                  } @else if (card.consensus_level === 'majority') {
                                    2 of 3 models agreed. The majority view was used for the final assessment.
                                  } @else if (card.consensus_level === 'split') {
                                    Models disagreed. Claude Opus response was used as the primary assessment.
                                  } @else {
                                    Only 1 model responded successfully. Results from that model were used directly.
                                  }
                                </p>
                              </div>
                            </div>
                          }
                        </div>
                      }
                    </div>
                  }
                </div>
              }
            </div>

            <!-- D1 Technical Details (Collapsible) -->
            @if (getD1Findings(report); as d1Findings) {
              @if (d1Findings.length > 0) {
                <div class="card overflow-hidden">
                  <button
                    class="w-full p-4 flex items-center justify-between hover:bg-[var(--hg-bg-primary)] transition-colors"
                    (click)="toggleD1Details()"
                  >
                    <div class="flex items-center gap-2">
                      <span class="text-sm">📋</span>
                      <span class="text-xs font-semibold" style="color: var(--hg-text-primary);">D1 Technical Details</span>
                      <span class="text-[10px]" style="color: var(--hg-text-tertiary);">{{ d1Findings.length }} algorithmic findings</span>
                    </div>
                    <svg class="w-4 h-4 transition-transform" style="color: var(--hg-text-tertiary);"
                      [class.rotate-180]="d1Expanded()"
                      fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>
                    </svg>
                  </button>
                  @if (d1Expanded()) {
                    <div class="border-t border-[var(--hg-border-light)] divide-y divide-[var(--hg-border-light)]">
                      @for (finding of d1Findings; track $index) {
                        <div class="px-4 py-3">
                          <div class="flex items-center gap-2 flex-wrap">
                            <span class="text-sm">{{ getCategoryIcon(finding.category) }}</span>
                            <span class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ finding.title }}</span>
                            <span class="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border"
                              [class]="getSeverityColor(finding.severity)">
                              {{ getSeverityLabel(finding.severity) }}
                            </span>
                          </div>
                          <p class="text-[11px] mt-1 leading-relaxed" style="color: var(--hg-text-secondary);">{{ finding.details }}</p>
                        </div>
                      }
                    </div>
                  }
                </div>
              }
            }

            <!-- Generate Treatment Plan CTA -->
            <div class="card card-p-md card-elevated bg-[var(--hg-brand-bg)]">
              <div class="flex flex-col sm:flex-row items-start sm:items-center gap-4">
                <div class="flex-1">
                  <h3 class="text-sm font-bold font-display flex items-center gap-2" style="color: var(--hg-text-primary);">
                    <span class="text-lg">🩺</span> Ready to take action on these findings?
                  </h3>
                  <p class="text-xs mt-1 leading-relaxed" style="color: var(--hg-text-secondary);">
                    Our AI treatment board will analyze your findings and create a personalized plan with lifestyle changes, supplements, and medical recommendations.
                  </p>
                </div>
                <button
                  class="btn-primary btn-md shrink-0 flex items-center gap-2"
                  (click)="router.navigate(['/treatment'], { queryParams: { report_id: currentReport()?.id } })"
                >
                  <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01"/>
                  </svg>
                  Generate Treatment Plan
                </button>
              </div>
            </div>

            <!-- Feedback Widget -->
            @if (!feedbackSubmitted()) {
              <div class="card card-p-md flex items-center justify-between">
                <span class="text-xs" style="color: var(--hg-text-secondary);">Was this analysis helpful?</span>
                <div class="flex items-center gap-3">
                  <button
                    class="text-lg hover:scale-125 transition-transform"
                    (click)="submitFeedbackQuick(true)"
                  >👍</button>
                  <button
                    class="text-lg hover:scale-125 transition-transform"
                    (click)="submitFeedbackQuick(false)"
                  >👎</button>
                </div>
              </div>
            } @else {
              <div class="card card-p-md bg-green-50 border-green-200 text-center">
                <span class="text-xs text-green-700">Thank you for your feedback!</span>
              </div>
            }
          }
        }
      }

      <!-- ============================================ -->
      <!-- D2 Failed State                               -->
      <!-- ============================================ -->
      @else if (pageState() === 'd2_failed') {
        <div class="empty-state card card-p-lg">
          <div class="empty-state-icon icon-container icon-container-lg bg-red-50 mb-5">
            <svg class="w-8 h-8 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
            </svg>
          </div>
          <h2 class="empty-state-title text-lg font-bold font-display" style="color: var(--hg-text-primary);">Analysis Failed</h2>
          <p class="empty-state-desc text-sm mt-2 max-w-md leading-relaxed" style="color: var(--hg-text-secondary);">
            {{ getD2ErrorMessage() }}
          </p>
          @if (resumePhaseLabel()) {
            <!-- Resume from where it failed (specialists already saved) -->
            <button
              (click)="resumeAnalysis()"
              [disabled]="d2Running()"
              class="btn-primary btn-md mt-6 flex items-center gap-2"
            >
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"/>
                <path stroke-linecap="round" stroke-linejoin="round" d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
              Resume — {{ resumePhaseLabel() }}
            </button>
            <button
              (click)="runSpecialistAnalysis()"
              [disabled]="d2Running()"
              class="mt-3 text-xs underline underline-offset-2 transition-colors" style="color: var(--hg-text-tertiary);"
            >
              Re-run everything from scratch
            </button>
          } @else {
            <!-- No saved progress — full re-run only -->
            <button
              (click)="runSpecialistAnalysis()"
              [disabled]="d2Running()"
              class="btn-primary btn-md mt-6 flex items-center gap-2"
            >
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"/>
              </svg>
              Retry Analysis
            </button>
          }
        </div>
      }

      <!-- ============================================ -->
      <!-- Disclaimer                                    -->
      <!-- ============================================ -->
      @if (pageState() === 'd2_complete' || pageState() === 'd1_ready') {
        <div class="flex items-start gap-2 p-3 bg-[var(--hg-bg-primary)] rounded-2xl border border-[var(--hg-border-light)]">
          <svg class="w-4 h-4 flex-shrink-0 mt-0.5" style="color: var(--hg-text-tertiary);" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
          </svg>
          <p class="text-[10px] leading-relaxed" style="color: var(--hg-text-secondary);">
            Diagnostic analysis is generated by multiple AI models and specialist consensus. These findings are suggestive, not definitive. Always consult your doctor for clinical diagnosis and treatment decisions.
          </p>
        </div>
      }
    </div>
  `,
})
export class DiagnosisComponent implements OnInit, OnDestroy {
  // State
  pageState = signal<PageState>('loading');
  currentReport = signal<DiagnosticReportD2 | null>(null);
  d2Running = signal(false);
  d2Progress = signal<D2Progress | null>(null);
  expandedConcern = signal<number | null>(null);
  specialistsExpanded = signal(false);
  d1Expanded = signal(false);
  feedbackSubmitted = signal(false);

  // Resume state
  resumePhaseLabel = signal<string | null>(null);
  private _resumePhase: 'specialists' | 'pharmacologist' | 'cmo' | null = null;
  private _resumeCompletedSpecialists: string[] = [];

  // Causal Network
  networkViewMode = signal<'simple' | 'full'>('simple');
  selectedNetworkNode = signal<CausalNetworkNode | null>(null);

  // Consensus Panel
  consensusPanelExpanded = signal(false);
  consensusCards = signal<SpecialistConsensusCard[]>([]);
  consensusLoading = signal(false);
  expandedConsensusCard = signal<string | null>(null);
  consensusLoaded = false;

  // Research
  researchingFinding = signal<string | null>(null);
  findingResearchResults = signal<Map<string, ResearchSynthesis>>(new Map());

  // Biomarker trends
  biomarkerTrends = signal<Map<string, { trend: TrendDirection; change_pct: number; previous: number }>>(new Map());

  constructor(
    private diagnosticService: DiagnosticService,
    public router: Router,
    private researchService: ResearchService,
    private longitudinalService: LongitudinalService,
  ) {}

  ngOnInit(): void {
    this.loadAll();
  }

  ngOnDestroy(): void {
    // cleanup if needed
  }

  async loadAll(): Promise<void> {
    this.pageState.set('loading');
    try {
      const reports = await this.diagnosticService.loadDiagnosticReportsD2();
      const hasRecs = await this.diagnosticService.hasAnyProcessedRecords();

      if (reports.length === 0 && !hasRecs) {
        // Check if there are unanalyzed records
        const unanalyzed = await this.diagnosticService.getRecordsWithoutDiagnosis();
        if (unanalyzed.length > 0) {
          // Run D1 triage first
          this.pageState.set('loading');
          await this.diagnosticService.triggerDiagnosticTriageForAllRecords();
          await new Promise(resolve => setTimeout(resolve, 3000));
          // Reload
          const reloaded = await this.diagnosticService.loadDiagnosticReportsD2();
          if (reloaded.length > 0) {
            this.currentReport.set(reloaded[0]);
            await this.determineState(reloaded[0]);
          } else {
            this.pageState.set('no_records');
          }
        } else {
          this.pageState.set('no_records');
        }
        return;
      }

      if (reports.length === 0 && hasRecs) {
        // Has records but no reports — need to run triage
        const unanalyzed = await this.diagnosticService.getRecordsWithoutDiagnosis();
        if (unanalyzed.length > 0) {
          await this.diagnosticService.triggerDiagnosticTriageForAllRecords();
          await new Promise(resolve => setTimeout(resolve, 3000));
          const reloaded = await this.diagnosticService.loadDiagnosticReportsD2();
          if (reloaded.length > 0) {
            this.currentReport.set(reloaded[0]);
            await this.determineState(reloaded[0]);
          } else {
            this.pageState.set('no_records');
          }
        } else {
          this.pageState.set('no_records');
        }
        return;
      }

      // Use the most recent report
      const latest = reports[0];
      this.currentReport.set(latest);
      await this.determineState(latest);

      // Load biomarker trends (non-blocking)
      this.loadBiomarkerTrends();
    } catch (err) {
      console.error('[DiagnosisComponent] loadAll error:', err);
      this.pageState.set('no_records');
    }
  }

  private async determineState(report: DiagnosticReportD2): Promise<void> {
    console.log('[DiagnosisComponent] determineState: d2_status =', report.d2_status,
      '| specialists:', report.d2_specialist_findings?.length ?? 0,
      '| cmo:', report.d2_cmo_summary ? 'present' : 'null');

    // Reset CMO patch flag so data gets re-validated
    this._cmoPatched = false;

    if (report.d2_status === 'completed' || report.d2_status === 'partial') {
      this.resumePhaseLabel.set(null);
      this.pageState.set('d2_complete');
    } else if (report.d2_status === 'processing' || report.d2_status === 'failed') {
      // Check if we can resume instead of re-running everything
      await this.checkResumePhase(report.id);
      this.pageState.set('d2_failed');
    } else {
      // No D2 yet — show D1 ready
      this.resumePhaseLabel.set(null);
      this.pageState.set('d1_ready');
    }
  }

  /**
   * Check the DB to see if specialists already ran, so we can offer resume.
   */
  private async checkResumePhase(reportId: string): Promise<void> {
    try {
      const result = await this.diagnosticService.getD2ResumePhase(reportId);
      this._resumePhase = result.phase;
      this._resumeCompletedSpecialists = result.completedSpecialists;

      if (result.phase === 'cmo') {
        this.resumePhaseLabel.set(`Run CMO Only (${result.specialistCount} specialists saved)`);
      } else if (result.phase === 'pharmacologist') {
        this.resumePhaseLabel.set(`Run Pharmacologist + CMO (${result.specialistCount} specialists saved)`);
      } else {
        this.resumePhaseLabel.set(null);
      }
      console.log('[DiagnosisComponent] Resume phase:', result.phase,
        '| Completed specialists:', result.completedSpecialists.length,
        '| Has pharmacologist:', result.hasPharmacologist);
    } catch (err) {
      console.error('[DiagnosisComponent] checkResumePhase error:', err);
      this.resumePhaseLabel.set(null);
    }
  }

  // ============================
  // D2 Analysis — Chained Edge Function Calls
  // ============================

  // Run 1 specialist per edge function call to stay under Supabase timeout
  // 1 specialist × 3 models = 3 parallel API calls = 30-60s max per call
  private readonly SPECIALIST_LIST: string[] = [
    'endocrinologist', 'cardiologist', 'nephrologist', 'hepatologist',
    'hematologist', 'nutritionist', 'immunologist', 'metabolic_specialist',
  ];

  /**
   * Call a function with a timeout. Rejects if the function takes longer than timeoutMs.
   */
  private callWithTimeout<T>(fn: () => Promise<T>, timeoutMs: number, label: string): Promise<T> {
    return Promise.race([
      fn(),
      new Promise<T>((_, reject) =>
        setTimeout(() => reject(new Error(`${label} timed out after ${Math.round(timeoutMs / 1000)}s`)), timeoutMs),
      ),
    ]);
  }

  async runSpecialistAnalysis(): Promise<void> {
    const report = this.currentReport();
    if (!report) return;

    this.d2Running.set(true);
    this.pageState.set('d2_processing');
    this.consensusLoaded = false; // reset consensus panel
    this._cmoPatched = false; // reset so CMO gets re-patched with fresh data

    // Initialize progress for immediate UI feedback with all specialists
    const allSpecialists: SpecialistType[] = [
      'endocrinologist', 'cardiologist', 'nephrologist', 'hepatologist',
      'hematologist', 'nutritionist', 'immunologist',
      'metabolic_specialist', 'pharmacologist', 'cmo',
    ];
    this.d2Progress.set({
      total_specialists: 10,
      completed_specialists: 0,
      current_phase: 'loading',
      specialists: allSpecialists.map((type) => ({
        specialist_type: type,
        specialist_name: SPECIALIST_DOCTOR_NAMES[type] ?? type,
        status: 'pending' as const,
      })),
      started_at: new Date().toISOString(),
    });

    const SPECIALIST_TIMEOUT_MS = 120_000;  // 120s per specialist (single model, safe margin)
    const PHARM_TIMEOUT_MS = 120_000;       // 120s for pharmacologist
    const CMO_TIMEOUT_MS = 160_000;         // 240s for CMO synthesis (16K token output with causal network)

    try {
      // Refresh session first
      await this.diagnosticService['supabase'].client.auth.refreshSession();

      // Step 0: Initialize D2 analysis in DB
      const initResult = await this.diagnosticService.initD2Analysis(report.id);
      if (!initResult.success) {
        console.error('[DiagnosisComponent] initD2Analysis failed:', initResult.error);
        this.pageState.set('d2_failed');
        this.d2Running.set(false);
        return;
      }

      // Step 1-8: Run specialists ONE AT A TIME to stay under Supabase timeout
      // 1 specialist × 3 models = 3 parallel API calls = 30-60s per call
      let completedCount = 0;
      let specialistsSucceeded = 0;

      for (let i = 0; i < this.SPECIALIST_LIST.length; i++) {
        const specialist = this.SPECIALIST_LIST[i];

        // Mark this specialist as 'running'
        this.updateSpecialistStatuses([specialist], 'running');
        this.updateProgress(completedCount, 'specialists');

        console.log(`[DiagnosisComponent] Running specialist ${i + 1}/${this.SPECIALIST_LIST.length}: ${specialist}`);

        try {
          const result = await this.callWithTimeout(
            () => this.diagnosticService.runSpecialistBatch(report.id, [specialist], report.medical_record_id),
            SPECIALIST_TIMEOUT_MS,
            `Specialist ${specialist}`,
          );

          if (!result.success) {
            console.warn(`[DiagnosisComponent] ${specialist} failed:`, result.error);
            this.updateSpecialistStatuses([specialist], 'failed');
          } else {
            // Check individual result
            const specResult = (result.results ?? []).find((r: any) => r.specialist_type === specialist);
            if (specResult?.success) {
              this.updateSpecialistStatuses([specialist], 'completed');
              completedCount++;
              specialistsSucceeded++;
            } else {
              this.updateSpecialistStatuses([specialist], 'failed');
            }
          }
        } catch (specErr) {
          console.error(`[DiagnosisComponent] ${specialist} error:`, specErr);
          this.updateSpecialistStatuses([specialist], 'failed');
          // Continue to next specialist — don't stop
        }

        this.updateProgress(completedCount, 'specialists');
      }

      // If ALL specialists failed, stop early
      if (specialistsSucceeded === 0) {
        console.error('[DiagnosisComponent] All specialists failed');
        this.pageState.set('d2_failed');
        this.d2Running.set(false);
        return;
      }

      // Step 5: Run pharmacologist
      this.updateSpecialistStatuses(['pharmacologist'], 'running');
      this.updateProgress(completedCount, 'pharmacologist');

      try {
        console.log('[DiagnosisComponent] Running pharmacologist...');
        const pharmResult = await this.callWithTimeout(
          () => this.diagnosticService.runPharmacologist(report.id, report.medical_record_id),
          PHARM_TIMEOUT_MS,
          'Pharmacologist',
        );

        if (pharmResult.success) {
          this.updateSpecialistStatuses(['pharmacologist'], 'completed');
          completedCount++;
        } else {
          console.warn('[DiagnosisComponent] Pharmacologist failed:', pharmResult.error);
          this.updateSpecialistStatuses(['pharmacologist'], 'failed');
        }
      } catch (pharmErr) {
        console.error('[DiagnosisComponent] Pharmacologist error:', pharmErr);
        this.updateSpecialistStatuses(['pharmacologist'], 'failed');
        // Continue to CMO — pharmacologist failure is non-fatal
      }
      this.updateProgress(completedCount, 'pharmacologist');

      // Step 6: Run CMO synthesis
      this.updateSpecialistStatuses(['cmo'], 'running');
      this.updateProgress(completedCount, 'cmo');

      try {
        console.log('[DiagnosisComponent] Running CMO synthesis...');
        const cmoResult = await this.callWithTimeout(
          () => this.diagnosticService.runCMOSynthesis(report.id, report.medical_record_id),
          CMO_TIMEOUT_MS,
          'CMO synthesis',
        );

        if (cmoResult.success) {
          this.updateSpecialistStatuses(['cmo'], 'completed');
          completedCount++;
        } else {
          console.warn('[DiagnosisComponent] CMO synthesis failed:', cmoResult.error);
          this.updateSpecialistStatuses(['cmo'], 'failed');
        }
      } catch (cmoErr) {
        console.error('[DiagnosisComponent] CMO synthesis error:', cmoErr);
        this.updateSpecialistStatuses(['cmo'], 'failed');
      }
      this.updateProgress(completedCount, 'done');

      // Load the final report
      const updated = await this.diagnosticService.loadD2Report(report.id);
      if (updated) {
        this.currentReport.set(updated);
        if (updated.d2_status === 'completed' || updated.d2_status === 'partial') {
          this.pageState.set('d2_complete');
        } else {
          this.pageState.set('d2_failed');
        }
      } else {
        this.pageState.set('d2_failed');
      }

      this.d2Running.set(false);
    } catch (err) {
      console.error('[DiagnosisComponent] runSpecialistAnalysis error:', err);
      this.pageState.set('d2_failed');
      this.d2Running.set(false);
    }
  }

  /**
   * Resume a failed D2 analysis from where it left off.
   * Skips already-completed specialists and only runs the failed phase onward.
   */
  async resumeAnalysis(): Promise<void> {
    const report = this.currentReport();
    if (!report || !this._resumePhase) {
      // Fallback to full re-run if no resume info
      return this.runSpecialistAnalysis();
    }

    const phase = this._resumePhase;
    console.log(`[DiagnosisComponent] Resuming from phase: ${phase} (${this._resumeCompletedSpecialists.length} specialists already saved)`);

    this.d2Running.set(true);
    this.pageState.set('d2_processing');
    this.consensusLoaded = false;
    this._cmoPatched = false;

    const PHARM_TIMEOUT_MS = 120_000;
    const CMO_TIMEOUT_MS = 160_000;

    // Build progress UI showing completed specialists
    const allSpecialists: SpecialistType[] = [
      'endocrinologist', 'cardiologist', 'nephrologist', 'hepatologist',
      'hematologist', 'nutritionist', 'immunologist',
      'metabolic_specialist', 'pharmacologist', 'cmo',
    ];
    const completedSet = new Set(this._resumeCompletedSpecialists);
    let completedCount = completedSet.size;

    this.d2Progress.set({
      total_specialists: 10,
      completed_specialists: completedCount,
      current_phase: phase === 'cmo' ? 'cmo' : 'pharmacologist',
      specialists: allSpecialists.map((type) => ({
        specialist_type: type,
        specialist_name: SPECIALIST_DOCTOR_NAMES[type] ?? type,
        status: completedSet.has(type) ? 'completed' as const
          : (type === 'pharmacologist' && phase === 'cmo') ? 'completed' as const
          : 'pending' as const,
      })),
      started_at: new Date().toISOString(),
    });

    try {
      // Refresh session
      await this.diagnosticService['supabase'].client.auth.refreshSession();

      // Prepare for resume (sets status to 'processing' without wiping data)
      const prepResult = await this.diagnosticService.prepareForResume(report.id);
      if (!prepResult.success) {
        console.error('[DiagnosisComponent] prepareForResume failed:', prepResult.error);
        this.pageState.set('d2_failed');
        this.d2Running.set(false);
        return;
      }

      // Run pharmacologist if needed
      if (phase === 'pharmacologist') {
        this.updateSpecialistStatuses(['pharmacologist'], 'running');
        this.updateProgress(completedCount, 'pharmacologist');

        try {
          console.log('[DiagnosisComponent] [RESUME] Running pharmacologist...');
          const pharmResult = await this.callWithTimeout(
            () => this.diagnosticService.runPharmacologist(report.id, report.medical_record_id),
            PHARM_TIMEOUT_MS,
            'Pharmacologist',
          );

          if (pharmResult.success) {
            this.updateSpecialistStatuses(['pharmacologist'], 'completed');
            completedCount++;
          } else {
            console.warn('[DiagnosisComponent] [RESUME] Pharmacologist failed:', pharmResult.error);
            this.updateSpecialistStatuses(['pharmacologist'], 'failed');
          }
        } catch (pharmErr) {
          console.error('[DiagnosisComponent] [RESUME] Pharmacologist error:', pharmErr);
          this.updateSpecialistStatuses(['pharmacologist'], 'failed');
        }
        this.updateProgress(completedCount, 'pharmacologist');
      } else {
        // Phase is 'cmo' — pharmacologist already completed, mark it
        this.updateSpecialistStatuses(['pharmacologist'], 'completed');
      }

      // Run CMO synthesis
      this.updateSpecialistStatuses(['cmo'], 'running');
      this.updateProgress(completedCount, 'cmo');

      try {
        console.log('[DiagnosisComponent] [RESUME] Running CMO synthesis...');
        const cmoResult = await this.callWithTimeout(
          () => this.diagnosticService.runCMOSynthesis(report.id, report.medical_record_id),
          CMO_TIMEOUT_MS,
          'CMO synthesis',
        );

        if (cmoResult.success) {
          this.updateSpecialistStatuses(['cmo'], 'completed');
          completedCount++;
        } else {
          console.warn('[DiagnosisComponent] [RESUME] CMO synthesis failed:', cmoResult.error);
          this.updateSpecialistStatuses(['cmo'], 'failed');
        }
      } catch (cmoErr) {
        console.error('[DiagnosisComponent] [RESUME] CMO synthesis error:', cmoErr);
        this.updateSpecialistStatuses(['cmo'], 'failed');
      }
      this.updateProgress(completedCount, 'done');

      // Load the final report
      const updated = await this.diagnosticService.loadD2Report(report.id);
      if (updated) {
        this.currentReport.set(updated);
        if (updated.d2_status === 'completed' || updated.d2_status === 'partial') {
          this.pageState.set('d2_complete');
        } else {
          this.pageState.set('d2_failed');
        }
      } else {
        this.pageState.set('d2_failed');
      }

      this.d2Running.set(false);
    } catch (err) {
      console.error('[DiagnosisComponent] resumeAnalysis error:', err);
      this.pageState.set('d2_failed');
      this.d2Running.set(false);
    }
  }

  /**
   * Update specialist statuses in the progress signal.
   */
  private updateSpecialistStatuses(types: string[], status: 'pending' | 'running' | 'completed' | 'failed'): void {
    const prog = this.d2Progress();
    if (!prog) return;

    const updatedSpecs = prog.specialists.map((s) =>
      types.includes(s.specialist_type)
        ? { ...s, status }
        : s,
    );

    this.d2Progress.set({
      ...prog,
      specialists: updatedSpecs,
    });
  }

  /**
   * Update the progress signal with completed count and current phase.
   */
  private updateProgress(completed: number, phase: D2Progress['current_phase']): void {
    const prog = this.d2Progress();
    if (!prog) return;

    this.d2Progress.set({
      ...prog,
      completed_specialists: completed,
      current_phase: phase,
    });
  }

  // ============================
  // UI Actions
  // ============================

  toggleConcern(idx: number): void {
    this.expandedConcern.set(this.expandedConcern() === idx ? null : idx);
  }

  toggleSpecialists(): void {
    this.specialistsExpanded.set(!this.specialistsExpanded());
  }

  async toggleConsensusPanel(): Promise<void> {
    const newState = !this.consensusPanelExpanded();
    this.consensusPanelExpanded.set(newState);

    if (newState && !this.consensusLoaded) {
      await this.loadConsensusData();
    }
  }

  toggleConsensusCard(specialistType: string): void {
    this.expandedConsensusCard.set(
      this.expandedConsensusCard() === specialistType ? null : specialistType,
    );
  }

  private async loadConsensusData(): Promise<void> {
    const report = this.currentReport();
    if (!report) return;

    this.consensusLoading.set(true);
    try {
      const auditEntries = await this.diagnosticService.loadVotingAuditLog(report.id);
      const cards = this.diagnosticService.buildConsensusCards(auditEntries);
      this.consensusCards.set(cards);
      this.consensusLoaded = true;
    } catch (err) {
      console.error('[DiagnosisComponent] loadConsensusData error:', err);
    } finally {
      this.consensusLoading.set(false);
    }
  }

  toggleD1Details(): void {
    this.d1Expanded.set(!this.d1Expanded());
  }

  goToRecords(): void {
    this.router.navigate(['/records']);
  }

  discussWithDoctor(condition: string): void {
    this.router.navigate(['/chat'], { queryParams: { topic: condition } });
  }

  async submitFeedbackQuick(helpful: boolean): Promise<void> {
    const report = this.currentReport();
    if (!report) return;

    await this.diagnosticService.submitFeedback({
      diagnostic_report_id: report.id,
      helpful,
      feedback_category: helpful ? 'helpful' : 'inaccurate',
    });
    this.feedbackSubmitted.set(true);
  }

  // ============================
  // Data Accessors
  // ============================

  getCMO(report: DiagnosticReportD2 | null): CMOSummary | null {
    const cmo = report?.d2_cmo_summary ?? null;
    if (cmo && !this._cmoPatched) {
      // Patch missing fields — CMO output may be truncated due to token limits
      if (!cmo.primary_concerns || !Array.isArray(cmo.primary_concerns)) cmo.primary_concerns = [];
      if (!cmo.medication_alerts || !Array.isArray(cmo.medication_alerts)) cmo.medication_alerts = [];
      if (!cmo.positive_findings || !Array.isArray(cmo.positive_findings)) cmo.positive_findings = [];
      if (!cmo.unified_causal_chain || !Array.isArray(cmo.unified_causal_chain)) cmo.unified_causal_chain = [];
      if (!cmo.specialist_consensus) {
        cmo.specialist_consensus = { total_specialists: 0, agreeing_specialists: 0, key_disagreements: [] };
      }
      if (!cmo.overall_assessment) cmo.overall_assessment = '';
      if (!cmo.health_score_label) cmo.health_score_label = 'Analysis Complete';
      if (!cmo.urgency_level) cmo.urgency_level = 'routine';
      if (cmo.health_score == null) cmo.health_score = 0;

      console.log('[DiagnosisComponent] CMO data loaded — concerns:', cmo.primary_concerns.length,
        'alerts:', cmo.medication_alerts.length,
        'positives:', cmo.positive_findings.length, 'score:', cmo.health_score);
      this._cmoPatched = true;
    }
    return cmo;
  }
  private _cmoPatched = false;

  getSpecialistFindings(report: DiagnosticReportD2 | null): SpecialistFinding[] {
    return report?.d2_specialist_findings ?? [];
  }

  getD1Findings(report: DiagnosticReportD2 | null): DiagnosticFinding[] {
    return (report?.d1_findings ?? report?.findings ?? []) as DiagnosticFinding[];
  }

  getD1FindingsCount(): number {
    const report = this.currentReport();
    return ((report?.findings ?? []) as DiagnosticFinding[]).length;
  }

  isRootCauseConcern(concern: PrimaryConcern, report: DiagnosticReportD2): boolean {
    const specFindings = report.d2_specialist_findings ?? [];
    for (const spec of specFindings) {
      const findings = spec.consolidated_findings ?? [];
      for (const finding of findings) {
        if (finding.is_root_cause && finding.title?.toLowerCase().includes(concern.condition.toLowerCase().split(' ')[0])) {
          return true;
        }
      }
    }
    return false;
  }

  getSpecialistFindingsForConcern(concern: PrimaryConcern, report: DiagnosticReportD2): D2ConsolidatedFinding[] {
    const results: D2ConsolidatedFinding[] = [];
    const specFindings = report.d2_specialist_findings ?? [];
    const conditionWords = concern.condition.toLowerCase().split(' ').filter(w => w.length > 3);

    for (const spec of specFindings) {
      for (const finding of (spec.consolidated_findings ?? [])) {
        const titleLC = (finding.title ?? '').toLowerCase();
        if (conditionWords.some(w => titleLC.includes(w))) {
          results.push(finding);
        }
      }
    }
    return results;
  }

  // ============================
  // Display Helpers
  // ============================

  getSpecialistProgressClass(status: string): string {
    switch (status) {
      case 'running': return 'bg-primary-50 border-primary-200';
      case 'completed': return 'bg-green-50 border-green-200';
      case 'failed': return 'bg-red-50 border-red-200';
      default: return 'bg-gray-50 border-gray-200';
    }
  }

  getSpecialistIcon(type: string): string {
    return SPECIALIST_ICONS[type as SpecialistType] ?? '🩺';
  }

  getSpecialistDisplayName(type: string): string {
    return SPECIALIST_DISPLAY_NAMES[type as SpecialistType] ?? type;
  }

  getSpecialistColor(type: string): string {
    return SPECIALIST_COLORS[type as SpecialistType] ?? 'bg-gray-50 text-gray-700 border-gray-200';
  }

  getHealthScoreColor(label: string): string {
    return HEALTH_SCORE_COLORS[label] ?? 'bg-sky-100 text-sky-800';
  }

  // ============================
  // Health Gauge Helpers (Section 1)
  // ============================

  getHealthScore(cmo: CMOSummary): number {
    if (cmo.health_score != null) return cmo.health_score;
    // Derive from label if not present
    const label = (cmo.health_score_label ?? '').toLowerCase();
    if (label.includes('excellent') || label.includes('optimal')) return 90;
    if (label.includes('good') || label.includes('healthy')) return 78;
    if (label.includes('fair') || label.includes('moderate') || label.includes('monitor')) return 65;
    if (label.includes('concerning') || label.includes('attention')) return 50;
    if (label.includes('critical') || label.includes('urgent') || label.includes('poor')) return 35;
    return 70; // default fallback
  }

  getHealthGaugeColor(cmo: CMOSummary): string {
    const score = this.getHealthScore(cmo);
    if (score >= 80) return '#22c55e'; // green
    if (score >= 60) return '#f59e0b'; // amber
    if (score >= 40) return '#f97316'; // orange
    return '#ef4444'; // red
  }

  getHealthGaugeDash(cmo: CMOSummary): string {
    const score = this.getHealthScore(cmo);
    const circumference = 2 * Math.PI * 52; // r=52
    const filled = (score / 100) * circumference;
    return `${filled} ${circumference}`;
  }

  truncatePositive(text: string): string {
    if (text.length <= 30) return text;
    return text.substring(0, 27) + '...';
  }

  // ============================
  // Concern Card Helpers (Section 3)
  // ============================

  getConcernBgClass(confidence: number): string {
    if (confidence >= 0.85) return 'bg-red-50';
    if (confidence >= 0.70) return 'bg-orange-50';
    if (confidence >= 0.50) return 'bg-amber-50';
    return 'bg-yellow-50';
  }

  getConcernGaugeClass(confidence: number): string {
    if (confidence >= 0.85) return 'border-red-400 text-red-700 bg-white';
    if (confidence >= 0.70) return 'border-orange-400 text-orange-700 bg-white';
    if (confidence >= 0.50) return 'border-amber-400 text-amber-700 bg-white';
    return 'border-yellow-400 text-yellow-700 bg-white';
  }

  // ============================
  // Display Helpers
  // ============================

  getUrgencyColor(urgency: string): string {
    return URGENCY_COLORS[urgency as UrgencyLevel] ?? URGENCY_COLORS.routine;
  }

  getUrgencyLabel(urgency: string): string {
    return URGENCY_LABELS[urgency as UrgencyLevel] ?? 'Routine';
  }

  getSeverityColor(severity: string): string {
    const map: Record<string, string> = {
      critical: 'bg-red-50 text-red-700 border-red-200',
      severe: 'bg-orange-50 text-orange-700 border-orange-200',
      moderate: 'bg-yellow-50 text-yellow-700 border-yellow-200',
      mild: 'bg-green-50 text-green-700 border-green-200',
      info: 'bg-blue-50 text-blue-700 border-blue-200',
    };
    return map[severity] ?? map['info'];
  }

  getSeverityLabel(severity: string): string {
    return FINDING_SEVERITY_LABELS[severity as keyof typeof FINDING_SEVERITY_LABELS] ?? severity;
  }

  getD2SeverityColor(severity: string): string {
    return D2_SEVERITY_COLORS[severity as D2FindingSeverity] ?? 'bg-gray-50 text-gray-700 border-gray-200';
  }

  getD2SeverityLabel(severity: string): string {
    return D2_SEVERITY_LABELS[severity as D2FindingSeverity] ?? severity;
  }

  getD2ReversibilityLabel(reversibility: string): string {
    return D2_REVERSIBILITY_LABELS[reversibility as D2Reversibility] ?? reversibility;
  }

  getCategoryIcon(category: string): string {
    return FINDING_CATEGORY_ICONS[category as keyof typeof FINDING_CATEGORY_ICONS] ?? '🔍';
  }

  getD2ErrorMessage(): string {
    const report = this.currentReport();
    return report?.d2_error_message ?? 'The specialist analysis encountered an error. Please try again.';
  }

  // ============================
  // Causal Network Helpers
  // ============================

  hasNetworkData(cmo: CMOSummary): boolean {
    return !!(cmo.causal_network?.nodes && cmo.causal_network.nodes.length > 0);
  }

  getNodesByLayer(cmo: CMOSummary, layer: 'upstream' | 'root' | 'downstream'): CausalNetworkNode[] {
    return (cmo.causal_network?.nodes ?? []).filter(n => n.layer === layer);
  }

  getDownstreamEdges(cmo: CMOSummary, fromName: string): CausalNetworkEdge[] {
    return (cmo.causal_network?.edges ?? []).filter(e => e.from === fromName);
  }

  selectNode(node: CausalNetworkNode): void {
    this.selectedNetworkNode.set(
      this.selectedNetworkNode()?.finding_name === node.finding_name ? null : node,
    );
  }

  selectNodeByName(cmo: CMOSummary, name: string): void {
    const node = (cmo.causal_network?.nodes ?? []).find(
      n => n.finding_name === name,
    );
    if (node) {
      this.selectNode(node);
    }
  }

  getStrengthOpacity(strength: CausalStrength): number {
    return STRENGTH_OPACITY[strength] ?? 1.0;
  }

  getCauseCategoryLabel(category: CauseCategory): string {
    return CAUSE_CATEGORY_LABELS[category] ?? category;
  }

  getCauseCategoryColor(category: CauseCategory): string {
    return CAUSE_CATEGORY_COLORS[category] ?? 'bg-gray-50 text-gray-700 border-gray-200';
  }

  getCauseCategoryIcon(category: CauseCategory): string {
    return CAUSE_CATEGORY_ICONS[category] ?? '❓';
  }

  getLayerLabel(layer: string): string {
    return LAYER_LABELS[layer] ?? layer;
  }

  getProbabilityColor(prob: number): string {
    if (prob >= 0.7) return 'text-red-600';
    if (prob >= 0.4) return 'text-amber-600';
    if (prob >= 0.15) return 'text-gray-600';
    return 'text-gray-400';
  }

  getProbabilityBarColor(prob: number): string {
    if (prob >= 0.7) return 'bg-red-400';
    if (prob >= 0.4) return 'bg-amber-400';
    if (prob >= 0.15) return 'bg-gray-400';
    return 'bg-gray-300';
  }

  isMobileView(): boolean {
    return typeof window !== 'undefined' && window.innerWidth < 640;
  }

  // ============================
  // Consensus Panel Helpers
  // ============================

  getSpecialistDoctorName(type: string): string {
    return SPECIALIST_DOCTOR_NAMES[type as SpecialistType] ?? type;
  }

  getModelShortLabel(modelId: string): string {
    if (modelId.includes('anthropic') || modelId.includes('claude')) return 'C';
    if (modelId.includes('openai') || modelId.includes('gpt') || modelId.includes('/o3') || modelId.includes('/o4')) return 'G';
    if (modelId.includes('google') || modelId.includes('gemini')) return 'O';
    if (modelId.includes('z-ai') || modelId.includes('glm')) return 'Z';
    return '?';
  }

  getConsensusColor(level: string): string {
    return CONSENSUS_COLORS[level as ConsensusLevel] ?? 'bg-gray-100 text-gray-700 border-gray-300';
  }

  getConsensusLabel(level: string): string {
    return CONSENSUS_LABELS[level as ConsensusLevel] ?? level;
  }

  getFullConsensusCount(): number {
    return this.getNonCMOCards().filter(c => c.consensus_level === 'full').length;
  }

  getNonCMOCards(): SpecialistConsensusCard[] {
    return this.consensusCards().filter(c => c.specialist_type !== 'cmo' && c.specialist_type !== 'pharmacologist');
  }

  formatCost(cost: number): string {
    return '$' + cost.toFixed(2);
  }

  getAnalysisDuration(report: DiagnosticReportD2): string {
    if (!report.d2_started_at || !report.d2_completed_at) return '—';
    const start = new Date(report.d2_started_at).getTime();
    const end = new Date(report.d2_completed_at).getTime();
    return ((end - start) / 1000).toFixed(0);
  }

  hasAnySeverity(card: SpecialistConsensusCard): boolean {
    return card.models.some(m => m.severity != null);
  }

  hasAnyConfidence(card: SpecialistConsensusCard): boolean {
    return card.models.some(m => m.confidence != null);
  }

  getComparisonClass(
    models: SpecialistConsensusCard['models'],
    currentModel: SpecialistConsensusCard['models'][0],
    field: 'key_finding' | 'severity',
  ): string {
    if (!currentModel.success) return 'text-red-400';
    const successModels = models.filter(m => m.success);
    if (successModels.length < 2) return 'text-gray-700';

    const currentValue = (currentModel[field] ?? '').toString().toLowerCase().trim();
    const otherValues = successModels
      .filter(m => m.model_id !== currentModel.model_id)
      .map(m => (m[field] ?? '').toString().toLowerCase().trim());

    // Check if this model disagrees with others
    const allSame = otherValues.every(v => {
      if (!v || !currentValue) return true;
      // For key_finding, do partial word match
      if (field === 'key_finding') {
        const wordsA = currentValue.split(' ').filter(w => w.length > 3);
        const wordsB = v.split(' ').filter(w => w.length > 3);
        const overlap = wordsA.filter(w => wordsB.includes(w)).length;
        return overlap >= Math.min(wordsA.length, wordsB.length) * 0.5;
      }
      return v === currentValue;
    });

    return allSame ? 'text-gray-700' : 'text-amber-700 bg-amber-50 font-semibold';
  }

  // ============================
  // Body System Status Helpers
  // ============================

  private readonly BODY_SYSTEMS = [
    { key: 'heart', name: 'Heart & Lipids', icon: '🫀', keywords: ['cholesterol', 'triglyceride', 'hdl', 'ldl', 'lipid', 'apolipoprotein', 'apob', 'cardiac', 'cardio', 'heart'] },
    { key: 'blood', name: 'Blood Cells', icon: '🩸', keywords: ['hemoglobin', 'rbc', 'wbc', 'platelet', 'hematocrit', 'mcv', 'mch', 'mchc', 'cbc', 'blood cell', 'anemia'] },
    { key: 'metabolism', name: 'Metabolism', icon: '🍬', keywords: ['glucose', 'hba1c', 'insulin', 'homa', 'sugar', 'diabetes', 'metabolic', 'glycat'] },
    { key: 'kidney', name: 'Kidneys', icon: '🫘', keywords: ['creatinine', 'egfr', 'bun', 'uric acid', 'urea', 'kidney', 'renal', 'nephro'] },
    { key: 'liver', name: 'Liver', icon: '🫁', keywords: ['alt', 'ast', 'alp', 'bilirubin', 'ggt', 'albumin', 'liver', 'hepat'] },
    { key: 'thyroid', name: 'Thyroid', icon: '🦋', keywords: ['tsh', 't3', 't4', 'thyroid', 'thyro'] },
    { key: 'vitamins', name: 'Vitamins & Minerals', icon: '🦴', keywords: ['vitamin', 'iron', 'ferritin', 'calcium', 'magnesium', 'zinc', 'b12', 'folate', 'mineral'] },
    { key: 'inflammation', name: 'Inflammation', icon: '🔬', keywords: ['crp', 'esr', 'inflammat', 'c-reactive'] },
    { key: 'immunity', name: 'Immunity', icon: '🛡️', keywords: ['neutrophil', 'lymphocyte', 'monocyte', 'eosinophil', 'basophil', 'immun', 'differential'] },
    { key: 'cancer', name: 'Cancer Markers', icon: '🧪', keywords: ['ca-125', 'ca 125', 'psa', 'afp', 'cea', 'tumor marker', 'cancer'] },
  ];

  getBodySystems(report: DiagnosticReportD2, cmo: CMOSummary): { key: string; name: string; icon: string; score: number }[] {
    try {
      const findings = report.d2_specialist_findings ?? [];
      const concerns = cmo.primary_concerns ?? [];
      const positives = cmo.positive_findings ?? [];

      const result = this.BODY_SYSTEMS.map(sys => {
        let score = 85; // default good

        // Check concerns — lower score for matching concerns
        for (const concern of concerns) {
          const condText = concern?.condition ?? '';
          const rootText = concern?.root_cause_explanation ?? '';
          const text = (condText + ' ' + rootText).toLowerCase();
          if (sys.keywords.some(kw => text.includes(kw))) {
            const severity = this.getConcernSeverity(concern, report);
            if (severity === 'significant') score = Math.min(score, 35);
            else if (severity === 'moderate') score = Math.min(score, 55);
            else score = Math.min(score, 70);
          }
        }

        // Check specialist findings for this system
        for (const spec of findings) {
          for (const f of (spec.consolidated_findings ?? [])) {
            const text = ((f.title ?? '') + ' ' + (f.clinical_reasoning ?? '')).toLowerCase();
            if (sys.keywords.some(kw => text.includes(kw))) {
              if (f.severity === 'significant') score = Math.min(score, 30);
              else if (f.severity === 'moderate') score = Math.min(score, 55);
              else score = Math.min(score, 72);
            }
          }
        }

        // Boost score if mentioned in positives
        for (const pos of positives) {
          if (typeof pos === 'string' && sys.keywords.some(kw => pos.toLowerCase().includes(kw))) {
            score = Math.max(score, 90);
          }
        }

        return { key: sys.key, name: sys.name, icon: sys.icon, score };
      }).filter(s => s.score < 100); // Only show systems that have relevant data

      return result;
    } catch (err) {
      console.error('[DiagnosisComponent] getBodySystems error:', err);
      return [];
    }
  }

  getSystemStatusColor(score: number): string {
    if (score >= 80) return '#22c55e';
    if (score >= 60) return '#f59e0b';
    if (score >= 40) return '#f97316';
    return '#ef4444';
  }

  getSystemBgColor(score: number): string {
    if (score >= 80) return 'rgba(240, 253, 244, 0.3)';
    if (score >= 60) return 'rgba(255, 251, 235, 0.3)';
    if (score >= 40) return 'rgba(255, 247, 237, 0.3)';
    return 'rgba(254, 242, 242, 0.3)';
  }

  getSystemStatusLabel(score: number): string {
    if (score >= 90) return 'Excellent';
    if (score >= 80) return 'Good';
    if (score >= 60) return 'Monitor';
    if (score >= 40) return 'Attention';
    return 'Urgent';
  }

  getSystemBadgeClass(score: number): string {
    if (score >= 80) return 'bg-green-50 text-green-700';
    if (score >= 60) return 'bg-amber-50 text-amber-700';
    if (score >= 40) return 'bg-orange-50 text-orange-700';
    return 'bg-red-50 text-red-700';
  }

  scrollToSection(id: string): void {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // ============================
  // Test Values Dashboard Helpers
  // ============================

  getKeyTestValues(report: DiagnosticReportD2): {
    name: string; displayName: string; value: string; unit: string;
    normalStart: number; normalWidth: number; markerPos: number;
    statusColor: string; statusBg: string; statusLabel: string; refLabel: string;
  }[] {
    try {
    const findings = report.d2_specialist_findings ?? [];
    const testMap = new Map<string, { name: string; value: string; unit: string; ref: string; direction: string }>();

    for (const spec of findings) {
      for (const f of (spec.consolidated_findings ?? [])) {
        for (const t of (f.evidence?.abnormal_tests ?? [])) {
          if (!testMap.has(t.test_name)) {
            const parts = t.value.match(/^([\d.]+)\s*(.*)/);
            testMap.set(t.test_name, {
              name: t.test_name,
              value: parts ? parts[1] : t.value,
              unit: parts ? parts[2] : '',
              ref: t.reference_range,
              direction: t.direction,
            });
          }
        }
        // Also include normal supporting tests
        for (const t of (f.evidence?.supporting_normal_tests ?? [])) {
          if (!testMap.has(t.test_name)) {
            const parts = t.value.match(/^([\d.]+)\s*(.*)/);
            testMap.set(t.test_name, {
              name: t.test_name,
              value: parts ? parts[1] : t.value,
              unit: parts ? parts[2] : '',
              ref: '',
              direction: 'normal',
            });
          }
        }
      }
    }

    const result: ReturnType<typeof this.getKeyTestValues> = [];
    const displayNames: Record<string, string> = {
      'Triglycerides': 'Blood Fats', 'HDL Cholesterol': 'Good Cholesterol',
      'LDL Cholesterol': 'Bad Cholesterol', 'Fasting Glucose': 'Blood Sugar',
      'HbA1c': 'Sugar Average', 'eGFR': 'Kidney Function',
      'Creatinine': 'Creatinine', 'Uric Acid': 'Uric Acid',
      'TSH': 'Thyroid', 'Hemoglobin': 'Hemoglobin',
      'Vitamin D': 'Vitamin D', 'Vitamin B12': 'Vitamin B12',
      'Total Cholesterol': 'Total Cholesterol', 'ALT': 'Liver Enzyme',
    };

    for (const [name, t] of testMap) {
      const numVal = parseFloat(t.value);
      if (isNaN(numVal)) continue;

      // Parse reference range
      const { low, high } = this.parseRefRange(t.ref);
      const maxScale = high ? high * 1.5 : numVal * 2;
      const normalS = low ? (low / maxScale * 100) : 0;
      const normalW = high ? ((high - (low || 0)) / maxScale * 100) : 50;
      const marker = Math.min(95, Math.max(2, (numVal / maxScale) * 100));

      const isNormal = t.direction === 'normal' || (low !== null && high !== null && numVal >= low && numVal <= high);
      const isHigh = t.direction === 'high';

      result.push({
        name,
        displayName: displayNames[name] || name,
        value: t.value,
        unit: t.unit,
        normalStart: normalS,
        normalWidth: normalW,
        markerPos: marker,
        statusColor: isNormal ? '#22c55e' : isHigh ? '#f97316' : '#f59e0b',
        statusBg: isNormal ? '#f0fdf4' : isHigh ? '#fff7ed' : '#fffbeb',
        statusLabel: isNormal ? '✅ Normal' : isHigh ? '⚠️ High' : '⚠️ Low',
        refLabel: t.ref || '',
      });
    }

    // Return max 16, sorted: abnormal first
    return result
      .sort((a, b) => (a.statusLabel.includes('Normal') ? 1 : 0) - (b.statusLabel.includes('Normal') ? 1 : 0))
      .slice(0, 16);
    } catch (err) {
      console.error('[DiagnosisComponent] getKeyTestValues error:', err);
      return [];
    }
  }

  private parseRefRange(ref: string): { low: number | null; high: number | null } {
    if (!ref) return { low: null, high: null };
    // Handle "< 150", "> 60", "70-100", "0.7-1.3", etc
    const ltMatch = ref.match(/[<≤]\s*([\d.]+)/);
    if (ltMatch) return { low: 0, high: parseFloat(ltMatch[1]) };
    const gtMatch = ref.match(/[>≥]\s*([\d.]+)/);
    if (gtMatch) return { low: parseFloat(gtMatch[1]), high: parseFloat(gtMatch[1]) * 2 };
    const rangeMatch = ref.match(/([\d.]+)\s*[-–]\s*([\d.]+)/);
    if (rangeMatch) return { low: parseFloat(rangeMatch[1]), high: parseFloat(rangeMatch[2]) };
    return { low: null, high: null };
  }

  getTotalTestsAnalyzed(report: DiagnosticReportD2): number {
    const findings = report.d2_specialist_findings ?? [];
    const tests = new Set<string>();
    for (const spec of findings) {
      for (const f of (spec.consolidated_findings ?? [])) {
        for (const t of (f.evidence?.abnormal_tests ?? [])) tests.add(t.test_name);
        for (const t of (f.evidence?.supporting_normal_tests ?? [])) tests.add(t.test_name);
      }
    }
    return tests.size || 0;
  }

  // ============================
  // Concern Card Visual Helpers
  // ============================

  getConcernTextClass(confidence: number): string {
    if (confidence >= 0.85) return 'text-red-700';
    if (confidence >= 0.70) return 'text-orange-700';
    if (confidence >= 0.50) return 'text-amber-700';
    return 'text-yellow-700';
  }

  getConcernTestValue(concern: PrimaryConcern, report: DiagnosticReportD2): {
    value: string; unit: string; normalStart: number; normalWidth: number;
    markerPos: number; statusColor: string; refLabel: string;
  } | null {
    const findings = report.d2_specialist_findings ?? [];
    const condWords = concern.condition.toLowerCase().split(' ').filter(w => w.length > 3);

    for (const spec of findings) {
      for (const f of (spec.consolidated_findings ?? [])) {
        if (condWords.some(w => f.title.toLowerCase().includes(w))) {
          const test = f.evidence?.abnormal_tests?.[0];
          if (test) {
            const numVal = parseFloat(test.value);
            if (isNaN(numVal)) return null;
            const { low, high } = this.parseRefRange(test.reference_range);
            const maxScale = high ? high * 1.5 : numVal * 2;
            const normalS = low ? (low / maxScale * 100) : 0;
            const normalW = high ? ((high - (low || 0)) / maxScale * 100) : 50;
            const marker = Math.min(95, Math.max(2, (numVal / maxScale) * 100));
            const parts = test.value.match(/^([\d.]+)\s*(.*)/);
            return {
              value: parts ? parts[1] : test.value,
              unit: parts ? parts[2] : '',
              normalStart: normalS,
              normalWidth: normalW,
              markerPos: marker,
              statusColor: test.direction === 'high' ? '#f97316' : '#f59e0b',
              refLabel: test.reference_range,
            };
          }
        }
      }
    }
    return null;
  }

  getConcernReversibility(concern: PrimaryConcern, report: DiagnosticReportD2): string | null {
    const findings = report.d2_specialist_findings ?? [];
    const condWords = concern.condition.toLowerCase().split(' ').filter(w => w.length > 3);
    for (const spec of findings) {
      for (const f of (spec.consolidated_findings ?? [])) {
        if (condWords.some(w => f.title.toLowerCase().includes(w))) {
          return f.reversibility;
        }
      }
    }
    return null;
  }

  getConcernSeverity(concern: PrimaryConcern, report: DiagnosticReportD2): string | null {
    const findings = report.d2_specialist_findings ?? [];
    const condWords = concern.condition.toLowerCase().split(' ').filter(w => w.length > 3);
    for (const spec of findings) {
      for (const f of (spec.consolidated_findings ?? [])) {
        if (condWords.some(w => f.title.toLowerCase().includes(w))) {
          return f.severity;
        }
      }
    }
    return null;
  }

  // ============================
  // Research Integration
  // ============================

  async researchFinding(concern: PrimaryConcern): Promise<void> {
    const key = concern.condition;
    this.researchingFinding.set(key);

    try {
      const result = await this.researchService.research(key, 'condition', true);

      this.findingResearchResults.update(m => {
        const newMap = new Map(m);
        newMap.set(key, result.synthesis);
        return newMap;
      });
    } catch (err) {
      console.error('[Diagnosis] Research error:', err);
    } finally {
      this.researchingFinding.set(null);
    }
  }

  getEvidenceBadgeColor(level: string): string {
    return getEvidenceBadgeColor(level);
  }

  // ============================
  // Biomarker Trends
  // ============================

  async loadBiomarkerTrends(): Promise<void> {
    try {
      const summary = await this.longitudinalService.buildSummary();
      if (!summary || summary.timelines.length === 0) return;

      const trendMap = new Map<string, { trend: TrendDirection; change_pct: number; previous: number }>();
      for (const timeline of summary.timelines) {
        if (timeline.data_points.length >= 2 && timeline.change_percent != null && timeline.previous_value != null) {
          trendMap.set(timeline.biomarker_name, {
            trend: timeline.trend,
            change_pct: timeline.change_percent,
            previous: timeline.previous_value,
          });
        }
      }
      this.biomarkerTrends.set(trendMap);
    } catch {
      // Non-fatal
    }
  }

  getBiomarkerTrend(conditionName: string): { trend: TrendDirection; change_pct: number; previous: number } | null {
    const trends = this.biomarkerTrends();
    // Try exact match first
    const exact = trends.get(conditionName);
    if (exact) return exact;
    // Try partial match (condition might be "Low Vitamin D" but biomarker is "Vitamin D")
    for (const [name, trend] of trends) {
      if (conditionName.includes(name) || name.includes(conditionName)) {
        return trend;
      }
    }
    return null;
  }

}
