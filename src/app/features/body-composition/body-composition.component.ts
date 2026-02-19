import {
  Component, signal, computed, ElementRef, ViewChild,
  OnInit, OnDestroy, effect,
} from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { todayIST } from '../../shared/utils/date.utils';
import { Chart, registerables } from 'chart.js';
import { BodyCompositionService } from '../../core/services/body-composition.service';
import { ProfileService } from '../../core/services/profile.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  BodyComposition, BodyCompReference, MetricWithStatus, DiagnosticFlags,
  SegmentalData, SegmentalEntry, WeightControl, BodyBalance,
  BodyCompSource, MetricStatus,
  SOURCE_LABELS, METRIC_STATUS_COLORS, METRIC_STATUS_LABELS,
  BODY_COMP_METRICS, BODY_TYPE_SPECTRUM, SEGMENT_LABELS,
  SOURCE_OPTIONS, BODY_TYPE_OPTIONS, BALANCE_OPTIONS, RATING_OPTIONS,
} from '../../core/models/body-composition.model';
import { HealthCameraComponent } from '../../shared/components/health-camera/health-camera.component';
import { HealthScoreService } from '../../core/services/health-score.service';
import { HealthProfileService } from '../../core/services/health-profile.service';

Chart.register(...registerables);

type ViewState = 'dashboard' | 'form' | 'scanning' | 'scan_review';
type UnitSystem = 'metric' | 'imperial';

// Conversion constants
const KG_TO_LBS = 2.20462;
const LBS_TO_KG = 1 / KG_TO_LBS;
const CM_TO_IN = 0.393701;
const IN_TO_CM = 2.54;
const UNIT_STORAGE_KEY = 'hg-unit-system';

@Component({
  selector: 'app-body-composition',
  standalone: true,
  imports: [FormsModule, HealthCameraComponent],
  template: `
    <!-- Page Header -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">Body Composition</h1>
        <p class="text-xs sm:text-sm text-gray-500 mt-1">Track your body composition metrics and trends</p>
      </div>
      @if (viewState() === 'dashboard' || (!loading() && entries().length === 0)) {
        <div class="flex items-center gap-2 w-full sm:w-auto shrink-0">
          <button (click)="quickWeightMode.set(true)"
            class="shrink-0 px-3 py-2 bg-green-50 text-green-700 border border-green-200 rounded-lg text-sm font-medium hover:bg-green-100 transition-colors flex items-center gap-1.5">
            ⚖️ Log Weight
          </button>
          <div class="relative">
          <button (click)="showAddMenu.set(!showAddMenu())" class="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors flex items-center gap-2">
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
            Add Entry
          </button>
          @if (showAddMenu()) {
            <div class="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-100 z-10 overflow-hidden">
              <button (click)="startManualEntry()" class="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2">
                <svg class="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                Manual Entry
              </button>
              <button (click)="startPhotoScan()" class="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2">
                <svg class="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75"><path stroke-linecap="round" stroke-linejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/><path stroke-linecap="round" stroke-linejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                Photo Scan
              </button>
              <button (click)="showSmartScan()" class="w-full text-left px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 flex items-center gap-2 border-t border-gray-50">
                <svg class="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75"><path stroke-linecap="round" stroke-linejoin="round" d="M10.5 1.5H8.25A2.25 2.25 0 006 3.75v16.5a2.25 2.25 0 002.25 2.25h7.5A2.25 2.25 0 0018 20.25V3.75a2.25 2.25 0 00-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3"/></svg>
                Scan Scale App
              </button>
            </div>
          }
        </div>
        </div>
      }
    </div>

    <!-- Unit System Toggle -->
    <div class="flex items-center justify-end mb-4 -mt-2">
      <div class="inline-flex items-center bg-gray-100 rounded-lg p-0.5 text-xs font-medium">
        <button (click)="setUnitSystem('metric')"
          class="px-3 py-1.5 rounded-md transition-all"
          [class]="unitSystem() === 'metric' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'">
          Metric <span class="text-[10px] text-gray-400">(kg, cm)</span>
        </button>
        <button (click)="setUnitSystem('imperial')"
          class="px-3 py-1.5 rounded-md transition-all"
          [class]="unitSystem() === 'imperial' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700'">
          Imperial <span class="text-[10px] text-gray-400">(lbs, ft)</span>
        </button>
      </div>
    </div>

    <!-- Quick Weight Log Form -->
    @if (quickWeightMode()) {
      <div class="bg-white rounded-xl border border-green-200 p-5 mb-6">
        <div class="flex items-center justify-between mb-4">
          <div class="flex items-center gap-2">
            <span class="text-lg">⚡</span>
            <h3 class="text-sm font-bold text-gray-900">Quick Weight Log</h3>
          </div>
          @if (latestEntry()?.weight_kg) {
            <div class="flex items-center gap-2 text-xs text-gray-500">
              <span>Last: <span class="font-semibold text-gray-700">{{ displayWeight(latestEntry()!.weight_kg!) }} {{ weightUnit() }}</span></span>
              @if (weightChange(); as wc) {
                <span class="font-medium" [class]="wc.direction === 'down' ? 'text-green-600' : wc.direction === 'up' ? 'text-red-600' : 'text-gray-500'">
                  {{ wc.direction === 'up' ? '↑' : wc.direction === 'down' ? '↓' : '→' }}{{ displayWeight(Math.abs(wc.value)) }} {{ weightUnit() }}
                </span>
              }
            </div>
          }
        </div>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-4">
          <div>
            <label class="block text-[10px] text-gray-500 mb-1 uppercase font-medium">Weight ({{ weightUnit() }})</label>
            <input type="number" step="0.1" [ngModel]="quickWeight()" (ngModelChange)="quickWeight.set($event)"
              [placeholder]="unitSystem() === 'imperial' ? 'e.g. 160' : 'e.g. 72.5'"
              class="w-full px-3 py-2 text-sm border rounded-lg focus:ring-2 focus:ring-green-300 focus:border-green-400" autofocus>
          </div>
          <div>
            <label class="block text-[10px] text-gray-500 mb-1 uppercase font-medium">Date</label>
            <input type="date" [ngModel]="quickWeightDate()" (ngModelChange)="quickWeightDate.set($event)"
              class="w-full px-3 py-2 text-sm border rounded-lg focus:ring-2 focus:ring-green-300 focus:border-green-400">
          </div>
          <div class="col-span-2 sm:col-span-1">
            <label class="block text-[10px] text-gray-500 mb-1 uppercase font-medium">Notes (optional)</label>
            <input type="text" [ngModel]="quickWeightNotes()" (ngModelChange)="quickWeightNotes.set($event)"
              placeholder="e.g. after workout"
              class="w-full px-3 py-2 text-sm border rounded-lg focus:ring-2 focus:ring-green-300 focus:border-green-400">
          </div>
        </div>
        <div class="flex gap-3 mt-4">
          <button (click)="saveQuickWeight()" [disabled]="savingQuickWeight() || !quickWeight()"
            class="px-5 py-2 bg-green-600 text-white text-sm font-medium rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50 flex items-center gap-1.5">
            @if (savingQuickWeight()) {
              <span class="animate-spin inline-block w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full"></span>
              Saving...
            } @else {
              💾 Save
            }
          </button>
          <button (click)="cancelQuickWeight()"
            class="px-5 py-2 bg-gray-100 text-gray-600 text-sm rounded-lg hover:bg-gray-200 transition-colors">
            Cancel
          </button>
        </div>
      </div>
    }

    <!-- Smart Scan Camera Panel -->
    @if (showSmartCamera()) {
      <div class="mb-6 bg-white rounded-xl border border-primary-100 overflow-hidden">
        <app-health-camera
          contextHint="body_composition"
          mode="inline"
          (saved)="onSmartCameraSaved($event)"
          (dismissed)="showSmartCamera.set(false)"
        />
      </div>
    }

    <!-- Loading -->
    @if (loading()) {
      <div class="flex items-center justify-center py-20">
        <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
      </div>
    }

    <!-- Empty State -->
    @else if (entries().length === 0 && viewState() === 'dashboard') {
      <div class="bg-white rounded-xl border border-gray-100 p-12 text-center">
        <div class="w-16 h-16 bg-primary-50 rounded-full flex items-center justify-center mx-auto mb-4">
          <svg class="w-8 h-8 text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
            <path stroke-linecap="round" stroke-linejoin="round" d="M3 6l3 1m0 0l-3 9a5.002 5.002 0 006.001 0M6 7l3 9M6 7l6-2m6 2l3-1m-3 1l-3 9a5.002 5.002 0 006.001 0M18 7l3 9m-3-9l-6-2m0-2v2m0 16V5m0 16H9m3 0h3"/>
          </svg>
        </div>
        <h3 class="text-lg font-semibold text-gray-800 mb-1">No Body Composition Data</h3>
        <p class="text-sm text-gray-500 max-w-md mx-auto mb-4">
          Add your first body composition measurement to start tracking your progress. You can enter data manually or scan a printout from InBody, Tanita, Omron, or Fitdays.
        </p>
      </div>
    }

    <!-- ==================== DASHBOARD ==================== -->
    @else if (viewState() === 'dashboard') {
      <div class="space-y-4">

        <!-- Body Type Spectrum -->
        @if (latestEntry()?.body_type) {
          <div class="bg-white rounded-xl border border-gray-100 p-5">
            <h3 class="text-sm font-semibold text-gray-700 mb-3">Body Type Assessment</h3>
            <div class="relative h-8 rounded-full overflow-hidden mb-2" style="background: linear-gradient(to right, #3B82F6, #22C55E, #10B981, #F59E0B, #EF4444)">
              <div class="absolute -top-1 w-4 h-10 bg-white border-2 border-gray-800 rounded-full shadow-lg transform -translate-x-1/2"
                   [style.left.%]="getBodyTypePosition()"></div>
            </div>
            <div class="flex justify-between text-[10px] text-gray-400 px-1">
              <span>Thin</span><span>Standard</span><span>Fit</span><span>Slightly fat</span><span>Obese</span>
            </div>
            <p class="text-center text-sm font-semibold text-gray-700 mt-2">{{ latestEntry()?.body_type }}</p>
          </div>
        }

        <!-- Metrics Cards -->
        @if (metricsWithStatus().length > 0) {
          <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
            @for (metric of metricsWithStatus(); track metric.key) {
              <div class="bg-white rounded-xl border p-4 transition-all" [class]="getMetricBorderClass(metric.status)">
                <p class="text-[10px] text-gray-400 uppercase tracking-wide mb-1">{{ metric.label }}</p>
                <div class="flex items-baseline gap-1.5">
                  <span class="text-xl font-bold text-gray-900">{{ metric.value }}</span>
                  <span class="text-xs text-gray-400">{{ metric.unit }}</span>
                </div>
                <span class="inline-block mt-1.5 px-2 py-0.5 text-[10px] font-medium rounded-full" [class]="getMetricStatusClass(metric.status)">
                  {{ getMetricStatusLabel(metric.status) }}
                </span>
                @if (metric.key === 'metabolic_age' && diagnosticFlags()?.metabolic_age_gap) {
                  <p class="text-[10px] mt-1" [class]="diagnosticFlags()!.metabolic_age_gap > 0 ? 'text-red-500' : 'text-green-500'">
                    {{ diagnosticFlags()!.metabolic_age_gap > 0 ? '+' : '' }}{{ diagnosticFlags()!.metabolic_age_gap }} vs actual age
                  </p>
                }
              </div>
            }
          </div>
        }

        <!-- Diagnostic Alerts -->
        @if (hasAnyDiagnosticAlert()) {
          <div class="space-y-2">
            @if (diagnosticFlags()?.is_skinny_fat) {
              <div class="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                <div class="w-8 h-8 bg-amber-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <svg class="w-4 h-4 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.07 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>
                </div>
                <div>
                  <p class="text-sm font-semibold text-amber-800">Skinny Fat Pattern Detected</p>
                  <p class="text-xs text-amber-600 mt-0.5">Your BMI appears normal, but body fat percentage is elevated. This pattern may mask metabolic risks.</p>
                </div>
              </div>
            }
            @if (diagnosticFlags()?.is_sarcopenic) {
              <div class="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
                <div class="w-8 h-8 bg-red-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <svg class="w-4 h-4 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.07 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>
                </div>
                <div>
                  <p class="text-sm font-semibold text-red-800">Sarcopenia Risk</p>
                  <p class="text-xs text-red-600 mt-0.5">Muscle mass is below the threshold for your age and gender. Resistance training and adequate protein intake are recommended.</p>
                </div>
              </div>
            }
            @if (diagnosticFlags()?.has_central_obesity) {
              <div class="bg-red-50 border border-red-200 rounded-xl p-4 flex items-start gap-3">
                <div class="w-8 h-8 bg-red-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <svg class="w-4 h-4 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.07 16.5c-.77.833.192 2.5 1.732 2.5z"/></svg>
                </div>
                <div>
                  <p class="text-sm font-semibold text-red-800">Central Obesity</p>
                  <p class="text-xs text-red-600 mt-0.5">Elevated visceral fat or waist-hip ratio indicates abdominal fat accumulation, a key risk factor for metabolic syndrome.</p>
                </div>
              </div>
            }
            @if (diagnosticFlags() && diagnosticFlags()!.metabolic_age_gap > 5) {
              <div class="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                <div class="w-8 h-8 bg-amber-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <svg class="w-4 h-4 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                </div>
                <div>
                  <p class="text-sm font-semibold text-amber-800">Accelerated Metabolic Aging</p>
                  <p class="text-xs text-amber-600 mt-0.5">Your metabolic age is {{ diagnosticFlags()!.metabolic_age_gap }} years above your actual age. Improving body composition can help reverse this.</p>
                </div>
              </div>
            }
            @if (diagnosticFlags()?.is_losing_muscle) {
              <div class="bg-amber-50 border border-amber-200 rounded-xl p-4 flex items-start gap-3">
                <div class="w-8 h-8 bg-amber-100 rounded-lg flex items-center justify-center flex-shrink-0">
                  <svg class="w-4 h-4 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 17h8m0 0V9m0 8l-8-8-4 4-6-6"/></svg>
                </div>
                <div>
                  <p class="text-sm font-semibold text-amber-800">Muscle Loss Trend</p>
                  <p class="text-xs text-amber-600 mt-0.5">Your muscle mass has been declining across recent measurements. Consider increasing protein intake and resistance training.</p>
                </div>
              </div>
            }
          </div>
        }

        <!-- Weight Control Targets -->
        @if (latestEntry()?.weight_control) {
          <div class="bg-white rounded-xl border border-gray-100 p-5">
            <h3 class="text-sm font-semibold text-gray-700 mb-3">Weight Control Targets</h3>
            <div class="space-y-3">
              @if (latestEntry()!.weight_control!.target_weight) {
                <div>
                  <div class="flex justify-between text-xs mb-1">
                    <span class="text-gray-500">Target Weight</span>
                    <span class="font-medium text-gray-700">{{ displayWeight(latestEntry()!.weight_control!.target_weight) }} {{ weightUnit() }}</span>
                  </div>
                </div>
              }
              @if (latestEntry()!.weight_control!.fat_change) {
                <div>
                  <div class="flex justify-between text-xs mb-1">
                    <span class="text-gray-500">Fat to {{ latestEntry()!.weight_control!.fat_change < 0 ? 'Lose' : 'Gain' }}</span>
                    <span class="font-medium text-red-600">{{ displayWeight(Math.abs(latestEntry()!.weight_control!.fat_change)) }} {{ weightUnit() }}</span>
                  </div>
                  <div class="w-full h-2 bg-red-100 rounded-full">
                    <div class="h-full bg-red-500 rounded-full" [style.width.%]="getWeightControlProgress('fat')"></div>
                  </div>
                </div>
              }
              @if (latestEntry()!.weight_control!.muscle_change) {
                <div>
                  <div class="flex justify-between text-xs mb-1">
                    <span class="text-gray-500">Muscle to {{ latestEntry()!.weight_control!.muscle_change > 0 ? 'Gain' : 'Lose' }}</span>
                    <span class="font-medium text-green-600">{{ displayWeight(Math.abs(latestEntry()!.weight_control!.muscle_change)) }} {{ weightUnit() }}</span>
                  </div>
                  <div class="w-full h-2 bg-green-100 rounded-full">
                    <div class="h-full bg-green-500 rounded-full" [style.width.%]="getWeightControlProgress('muscle')"></div>
                  </div>
                </div>
              }
            </div>
          </div>
        }

        <!-- Composition Donut Chart -->
        @if (latestEntry()?.body_fat_percent) {
          <div class="bg-white rounded-xl border border-gray-100 p-5">
            <h3 class="text-sm font-semibold text-gray-700 mb-3">Composition Breakdown</h3>
            <div class="w-full max-w-[260px] mx-auto">
              <canvas #compositionCanvas></canvas>
            </div>
          </div>
        }

        <!-- Segmental Analysis -->
        @if (latestEntry()?.segmental_lean || latestEntry()?.segmental_fat) {
          <div class="bg-white rounded-xl border border-gray-100 p-5">
            <h3 class="text-sm font-semibold text-gray-700 mb-3">Segmental Analysis</h3>

            @if (latestEntry()?.segmental_lean) {
              <p class="text-xs font-medium text-gray-500 mb-2 uppercase tracking-wide">Lean Mass</p>
              <div class="space-y-2 mb-4">
                @for (seg of segmentKeys; track seg) {
                  @if (getSegmentalEntry(latestEntry()!.segmental_lean!, seg); as entry) {
                    <div class="flex items-center gap-3">
                      <span class="text-xs text-gray-500 w-20">{{ getSegmentLabel(seg) }}</span>
                      <div class="flex-1 h-4 bg-gray-100 rounded-full overflow-hidden">
                        <div class="h-full rounded-full" [class]="getSegmentalBarColor(entry.rating)" [style.width.%]="getSegmentalBarWidth(entry.pct_of_standard)"></div>
                      </div>
                      <span class="text-xs text-gray-600 w-14 text-right">{{ entry.pct_of_standard ? entry.pct_of_standard + '%' : '-' }}</span>
                      @if (entry.rating) {
                        <span class="text-[10px] px-1.5 py-0.5 rounded-full" [class]="getSegmentalRatingClass(entry.rating)">{{ entry.rating }}</span>
                      }
                    </div>
                  }
                }
              </div>
            }

            @if (latestEntry()?.segmental_fat) {
              <p class="text-xs font-medium text-gray-500 mb-2 uppercase tracking-wide">Fat</p>
              <div class="space-y-2">
                @for (seg of segmentKeys; track seg) {
                  @if (getSegmentalEntry(latestEntry()!.segmental_fat!, seg); as entry) {
                    <div class="flex items-center gap-3">
                      <span class="text-xs text-gray-500 w-20">{{ getSegmentLabel(seg) }}</span>
                      <div class="flex-1 h-4 bg-gray-100 rounded-full overflow-hidden">
                        <div class="h-full rounded-full" [class]="getSegmentalBarColor(entry.rating)" [style.width.%]="getSegmentalBarWidth(entry.pct_of_standard)"></div>
                      </div>
                      <span class="text-xs text-gray-600 w-14 text-right">{{ entry.pct_of_standard ? entry.pct_of_standard + '%' : '-' }}</span>
                      @if (entry.rating) {
                        <span class="text-[10px] px-1.5 py-0.5 rounded-full" [class]="getSegmentalRatingClass(entry.rating)">{{ entry.rating }}</span>
                      }
                    </div>
                  }
                }
              </div>
            }
          </div>
        }

        <!-- Body Balance -->
        @if (latestEntry()?.body_balance) {
          <div class="bg-white rounded-xl border border-gray-100 p-5">
            <h3 class="text-sm font-semibold text-gray-700 mb-3">Body Balance</h3>
            <div class="space-y-2">
              <div class="flex items-center justify-between py-1.5">
                <span class="text-xs text-gray-500">Upper Body</span>
                <span class="text-xs font-medium px-2 py-0.5 rounded-full" [class]="latestEntry()!.body_balance!.upper === 'Balanced' ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'">{{ latestEntry()!.body_balance!.upper }}</span>
              </div>
              <div class="flex items-center justify-between py-1.5 border-t border-gray-50">
                <span class="text-xs text-gray-500">Lower Body</span>
                <span class="text-xs font-medium px-2 py-0.5 rounded-full" [class]="latestEntry()!.body_balance!.lower === 'Balanced' ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'">{{ latestEntry()!.body_balance!.lower }}</span>
              </div>
              <div class="flex items-center justify-between py-1.5 border-t border-gray-50">
                <span class="text-xs text-gray-500">Upper-Lower</span>
                <span class="text-xs font-medium px-2 py-0.5 rounded-full" [class]="latestEntry()!.body_balance!.upper_lower === 'Balanced' ? 'bg-green-50 text-green-700' : 'bg-amber-50 text-amber-700'">{{ latestEntry()!.body_balance!.upper_lower }}</span>
              </div>
            </div>
          </div>
        }

        <!-- History Table -->
        @if (entries().length > 0) {
          <div class="bg-white rounded-xl border border-gray-100 overflow-hidden">
            <div class="px-5 py-3 border-b border-gray-50">
              <h3 class="text-sm font-semibold text-gray-700">History</h3>
            </div>
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="text-left text-[10px] text-gray-400 uppercase tracking-wider border-b border-gray-100">
                    <th class="px-4 py-2.5">Date</th><th class="px-4 py-2.5">Source</th>
                    <th class="px-4 py-2.5">Weight</th><th class="px-4 py-2.5">BMI</th>
                    <th class="px-4 py-2.5">Body Fat</th><th class="px-4 py-2.5">Muscle</th>
                    <th class="px-4 py-2.5">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  @for (entry of entries(); track entry.id) {
                    <tr [class]="'border-b border-gray-50 hover:bg-gray-50/50' + (isWeightOnlyEntry(entry) ? ' bg-green-50' : '')">
                      <td class="px-4 py-2.5 text-gray-700">
                        {{ formatDate(entry.measured_at) }}
                        @if (isWeightOnlyEntry(entry)) {
                          <span class="ml-1 text-[10px] text-green-600" title="Quick weight log">⚡</span>
                        }
                      </td>
                      <td class="px-4 py-2.5"><span class="px-2 py-0.5 text-[10px] rounded-full" [class]="isWeightOnlyEntry(entry) ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'">{{ isWeightOnlyEntry(entry) ? 'Quick Log' : getSourceLabel(entry.source) }}</span></td>
                      <td class="px-4 py-2.5 text-gray-600 font-medium">{{ entry.weight_kg != null ? displayWeight(entry.weight_kg!) : '-' }}</td>
                      <td class="px-4 py-2.5 text-gray-600">{{ entry.bmi ?? '-' }}</td>
                      <td class="px-4 py-2.5 text-gray-600">{{ entry.body_fat_percent != null ? entry.body_fat_percent + '%' : '-' }}</td>
                      <td class="px-4 py-2.5 text-gray-600">{{ entry.muscle_mass_kg != null ? displayWeight(entry.muscle_mass_kg!) + ' ' + weightUnit() : '-' }}</td>
                      <td class="px-4 py-2.5">
                        <button (click)="deleteEntry(entry.id!)" class="text-red-400 hover:text-red-600 text-xs font-medium">Delete</button>
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }

        <!-- Trend Chart -->
        @if (entries().length >= 2) {
          <div class="bg-white rounded-xl border border-gray-100 p-5">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold text-gray-700">Trends</h3>
              <select [(ngModel)]="selectedTrendMetricValue" (ngModelChange)="onTrendMetricChange()" class="text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:border-primary-400">
                @for (m of trendableMetrics; track m.key) {
                  <option [value]="m.key">{{ m.label }}</option>
                }
              </select>
            </div>
            <canvas #trendCanvas height="200"></canvas>
          </div>
        }

      </div>
    }

    <!-- ==================== MANUAL ENTRY FORM ==================== -->
    @else if (viewState() === 'form') {
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-semibold text-gray-800">{{ editingId ? 'Edit' : 'New' }} Body Composition Entry</h2>
          <button (click)="cancelForm()" class="text-sm text-gray-500 hover:text-gray-700">Cancel</button>
        </div>

        <div class="bg-white rounded-xl border border-gray-100 p-5 space-y-4">
          <!-- Date & Source -->
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-xs font-medium text-gray-600 mb-1">Date</label>
              <input type="date" [(ngModel)]="formMeasuredAt" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-600 mb-1">Source</label>
              <select [(ngModel)]="formSource" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
                @for (opt of sourceOptions; track opt.value) {
                  <option [value]="opt.value">{{ opt.label }}</option>
                }
              </select>
            </div>
          </div>

          <div>
            <label class="block text-xs font-medium text-gray-600 mb-1">Device Model (optional)</label>
            <input type="text" [(ngModel)]="formDeviceModel" placeholder="e.g., Fitdays CF398" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
          </div>

          <!-- Core Metrics -->
          <div class="border-t border-gray-100 pt-4">
            <p class="text-xs font-semibold text-gray-700 uppercase tracking-wide mb-3">Core Metrics</p>
            <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
              <div>
                <label class="block text-[10px] text-gray-500 mb-1">Weight ({{ weightUnit() }})</label>
                <input type="number" step="0.1" [(ngModel)]="formWeight" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
              </div>
              @if (unitSystem() === 'imperial') {
                <div class="grid grid-cols-2 gap-2">
                  <div>
                    <label class="block text-[10px] text-gray-500 mb-1">Height (ft)</label>
                    <input type="number" [(ngModel)]="formHeightFt" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
                  </div>
                  <div>
                    <label class="block text-[10px] text-gray-500 mb-1">Height (in)</label>
                    <input type="number" step="0.1" [(ngModel)]="formHeightIn" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
                  </div>
                </div>
              } @else {
                <div>
                  <label class="block text-[10px] text-gray-500 mb-1">Height (cm)</label>
                  <input type="number" step="0.1" [(ngModel)]="formHeight" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
                </div>
              }
              <div>
                <label class="block text-[10px] text-gray-500 mb-1">Body Fat (%)</label>
                <input type="number" step="0.1" [(ngModel)]="formBodyFat" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
              </div>
              <div>
                <label class="block text-[10px] text-gray-500 mb-1">Visceral Fat (level)</label>
                <input type="number" [(ngModel)]="formVisceralFat" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
              </div>
              <div>
                <label class="block text-[10px] text-gray-500 mb-1">Muscle Mass ({{ weightUnit() }})</label>
                <input type="number" step="0.01" [(ngModel)]="formMuscleMass" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
              </div>
              <div>
                <label class="block text-[10px] text-gray-500 mb-1">Fat-Free Weight ({{ weightUnit() }})</label>
                <input type="number" step="0.01" [(ngModel)]="formFatFreeWeight" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
              </div>
              <div>
                <label class="block text-[10px] text-gray-500 mb-1">BMR (kcal)</label>
                <input type="number" [(ngModel)]="formBMR" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
              </div>
              <div>
                <label class="block text-[10px] text-gray-500 mb-1">Waist-Hip Ratio</label>
                <input type="number" step="0.001" [(ngModel)]="formWaistHipRatio" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
              </div>
              <div>
                <label class="block text-[10px] text-gray-500 mb-1">Body Type</label>
                <select [(ngModel)]="formBodyType" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
                  <option value="">Select...</option>
                  @for (bt of bodyTypeOptions; track bt) {
                    <option [value]="bt">{{ bt }}</option>
                  }
                </select>
              </div>
              <div>
                <label class="block text-[10px] text-gray-500 mb-1">Body Age</label>
                <input type="number" [(ngModel)]="formBodyAge" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
              </div>
              <div>
                <label class="block text-[10px] text-gray-500 mb-1">Score</label>
                <input type="number" [(ngModel)]="formScore" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
              </div>
            </div>
          </div>

          <!-- Fitdays Extras (collapsible) -->
          <div class="border-t border-gray-100 pt-4">
            <button (click)="showFitdaysSection = !showFitdaysSection" class="flex items-center gap-2 text-xs font-semibold text-gray-700 uppercase tracking-wide mb-3">
              <svg class="w-3 h-3 transition-transform" [class.rotate-90]="showFitdaysSection" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
              Fitdays / Extended Metrics
            </button>
            @if (showFitdaysSection) {
              <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
                <div>
                  <label class="block text-[10px] text-gray-500 mb-1">Body Water (%)</label>
                  <input type="number" step="0.1" [(ngModel)]="formBodyWater" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
                </div>
                <div>
                  <label class="block text-[10px] text-gray-500 mb-1">Bone Mass ({{ weightUnit() }})</label>
                  <input type="number" step="0.01" [(ngModel)]="formBoneMass" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
                </div>
                <div>
                  <label class="block text-[10px] text-gray-500 mb-1">Metabolic Age</label>
                  <input type="number" [(ngModel)]="formMetabolicAge" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
                </div>
                <div>
                  <label class="block text-[10px] text-gray-500 mb-1">Protein (%)</label>
                  <input type="number" step="0.1" [(ngModel)]="formProtein" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
                </div>
                <div>
                  <label class="block text-[10px] text-gray-500 mb-1">Subcutaneous Fat (%)</label>
                  <input type="number" step="0.1" [(ngModel)]="formSubcutaneousFat" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
                </div>
              </div>
            }
          </div>

          <!-- Notes -->
          <div class="border-t border-gray-100 pt-4">
            <label class="block text-xs font-medium text-gray-600 mb-1">Notes</label>
            <textarea [(ngModel)]="formNotes" rows="2" placeholder="Any additional notes..." class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400 resize-none"></textarea>
          </div>

          <!-- Save Button -->
          <div class="flex gap-3 pt-2">
            <button (click)="saveEntry()" [disabled]="saving()" class="px-6 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 disabled:opacity-50 transition-colors">
              @if (saving()) {
                <span class="flex items-center gap-2">
                  <span class="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></span>
                  Saving...
                </span>
              } @else {
                Save Entry
              }
            </button>
            <button (click)="cancelForm()" class="px-6 py-2.5 bg-gray-100 text-gray-600 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors">Cancel</button>
          </div>
        </div>
      </div>
    }

    <!-- ==================== PHOTO SCAN ==================== -->
    @else if (viewState() === 'scanning') {
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-semibold text-gray-800">Scan Body Composition Report</h2>
          <button (click)="cancelForm()" class="text-sm text-gray-500 hover:text-gray-700">Cancel</button>
        </div>

        <div class="bg-white rounded-xl border border-gray-100 p-8 text-center">
          @if (!scanning()) {
            <div class="w-16 h-16 bg-primary-50 rounded-full flex items-center justify-center mx-auto mb-4">
              <svg class="w-8 h-8 text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                <path stroke-linecap="round" stroke-linejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/>
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/>
              </svg>
            </div>
            <h3 class="text-base font-semibold text-gray-800 mb-2">Take a Photo of Your Report</h3>
            <p class="text-sm text-gray-500 mb-4">Capture or upload a photo of your body composition printout from InBody, Tanita, Omron, or Fitdays.</p>

            <div class="mb-4">
              <label class="block text-xs text-gray-500 mb-1">Device (optional)</label>
              <select [(ngModel)]="scanDeviceHint" class="px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
                <option value="">Auto-detect</option>
                <option value="fitdays">Fitdays</option>
                <option value="inbody">InBody</option>
                <option value="tanita">Tanita</option>
                <option value="omron">Omron</option>
              </select>
            </div>

            <label class="inline-flex items-center gap-2 px-6 py-3 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 cursor-pointer transition-colors">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
              Choose Photo
              <input type="file" accept="image/*" (change)="processPhoto($event)" class="hidden">
            </label>
          } @else {
            <div class="py-8">
              <div class="animate-spin rounded-full h-12 w-12 border-b-2 border-primary-600 mx-auto mb-4"></div>
              <p class="text-sm text-gray-600">Analyzing body composition report...</p>
              <p class="text-xs text-gray-400 mt-1">This may take a few seconds</p>
            </div>
          }
        </div>
      </div>
    }

    <!-- ==================== SCAN REVIEW ==================== -->
    @else if (viewState() === 'scan_review') {
      <div class="space-y-4">
        <div class="flex items-center justify-between">
          <h2 class="text-lg font-semibold text-gray-800">Review Extracted Data</h2>
          <button (click)="cancelForm()" class="text-sm text-gray-500 hover:text-gray-700">Cancel</button>
        </div>

        <div class="bg-green-50 border border-green-200 rounded-xl p-4 flex items-start gap-3">
          <svg class="w-5 h-5 text-green-600 mt-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
          <div>
            <p class="text-sm font-semibold text-green-800">Data extracted successfully</p>
            <p class="text-xs text-green-600 mt-0.5">Please review the values below and correct any errors before saving.</p>
          </div>
        </div>

        <!-- Reuse the form template for review/edit -->
        <div class="bg-white rounded-xl border border-gray-100 p-5 space-y-4">
          <div class="grid grid-cols-2 md:grid-cols-3 gap-3">
            <div>
              <label class="block text-[10px] text-gray-500 mb-1">Weight ({{ weightUnit() }})</label>
              <input type="number" step="0.1" [(ngModel)]="formWeight" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
            </div>
            @if (unitSystem() === 'imperial') {
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="block text-[10px] text-gray-500 mb-1">Height (ft)</label>
                  <input type="number" [(ngModel)]="formHeightFt" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
                </div>
                <div>
                  <label class="block text-[10px] text-gray-500 mb-1">Height (in)</label>
                  <input type="number" step="0.1" [(ngModel)]="formHeightIn" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
                </div>
              </div>
            } @else {
              <div>
                <label class="block text-[10px] text-gray-500 mb-1">Height (cm)</label>
                <input type="number" step="0.1" [(ngModel)]="formHeight" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
              </div>
            }
            <div>
              <label class="block text-[10px] text-gray-500 mb-1">BMI</label>
              <input type="number" step="0.1" [(ngModel)]="formBMI" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-1">Body Fat (%)</label>
              <input type="number" step="0.1" [(ngModel)]="formBodyFat" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-1">Visceral Fat</label>
              <input type="number" [(ngModel)]="formVisceralFat" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-1">Muscle Mass ({{ weightUnit() }})</label>
              <input type="number" step="0.01" [(ngModel)]="formMuscleMass" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-1">Body Water (%)</label>
              <input type="number" step="0.1" [(ngModel)]="formBodyWater" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-1">Bone Mass ({{ weightUnit() }})</label>
              <input type="number" step="0.01" [(ngModel)]="formBoneMass" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-1">Metabolic Age</label>
              <input type="number" [(ngModel)]="formMetabolicAge" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-1">BMR (kcal)</label>
              <input type="number" [(ngModel)]="formBMR" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-1">Body Type</label>
              <input type="text" [(ngModel)]="formBodyType" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400">
            </div>
          </div>

          <div class="flex gap-3 pt-2">
            <button (click)="confirmScanData()" [disabled]="saving()" class="px-6 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 disabled:opacity-50 transition-colors">
              @if (saving()) {
                <span class="flex items-center gap-2">
                  <span class="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></span>
                  Saving...
                </span>
              } @else {
                Confirm & Save
              }
            </button>
            <button (click)="viewState.set('scanning')" class="px-6 py-2.5 bg-gray-100 text-gray-600 rounded-lg text-sm font-medium hover:bg-gray-200 transition-colors">Retake</button>
            <button (click)="cancelForm()" class="px-6 py-2.5 text-gray-500 text-sm font-medium hover:text-gray-700 transition-colors">Cancel</button>
          </div>
        </div>
      </div>
    }

    <!-- Hidden file input for photo scan -->
    <input #fileInput type="file" accept="image/*" (change)="processPhoto($event)" class="hidden">
  `,
  styles: [`
    :host { display: block; padding: 24px; max-width: 900px; margin: 0 auto; }
  `],
})
export class BodyCompositionComponent implements OnInit, OnDestroy {
  // Services
  constructor(
    private bodyCompService: BodyCompositionService,
    private profileService: ProfileService,
    private notifications: NotificationService,
    private route: ActivatedRoute,
    private healthScoreService: HealthScoreService,
    private healthProfileService: HealthProfileService,
  ) {}

  // Unit system
  unitSystem = signal<UnitSystem>(
    (typeof localStorage !== 'undefined' && localStorage.getItem(UNIT_STORAGE_KEY) as UnitSystem) || 'metric'
  );

  /** Returns 'kg' or 'lbs' based on unit system */
  weightUnit = computed(() => this.unitSystem() === 'imperial' ? 'lbs' : 'kg');

  /** Returns 'cm' or 'ft/in' based on unit system */
  heightUnit = computed(() => this.unitSystem() === 'imperial' ? 'ft/in' : 'cm');

  // State signals
  loading = signal(true);
  saving = signal(false);
  scanning = signal(false);
  viewState = signal<ViewState>('dashboard');
  showAddMenu = signal(false);
  showSmartCamera = signal(false);

  // Quick weight log signals
  quickWeightMode = signal(false);
  quickWeight = signal<number | null>(null);
  quickWeightDate = signal(todayIST());
  quickWeightNotes = signal('');
  savingQuickWeight = signal(false);

  // Weight change tracking
  weightChange = computed(() => {
    const ents = this.entries();
    if (ents.length < 2) return null;
    const latest = ents[0]?.weight_kg;
    const previous = ents[1]?.weight_kg;
    if (!latest || !previous) return null;
    const change = Math.round((latest - previous) * 10) / 10;
    return { value: change, direction: change > 0 ? 'up' as const : change < 0 ? 'down' as const : 'stable' as const };
  });

  // Data signals
  entries = signal<BodyComposition[]>([]);
  latestEntry = signal<BodyComposition | null>(null);
  references = signal<BodyCompReference[]>([]);
  metricsWithStatus = signal<MetricWithStatus[]>([]);
  diagnosticFlags = signal<DiagnosticFlags | null>(null);
  userGender = signal<string>('male');
  userAge = signal<number>(30);

  // Chart references
  @ViewChild('compositionCanvas') compositionCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('trendCanvas') trendCanvas!: ElementRef<HTMLCanvasElement>;
  private compositionChart: Chart | null = null;
  private trendChart: Chart | null = null;

  // Constants for template
  Math = Math;
  segmentKeys = ['left_arm', 'right_arm', 'left_leg', 'right_leg', 'trunk'] as const;
  sourceOptions = SOURCE_OPTIONS;
  bodyTypeOptions = BODY_TYPE_OPTIONS;
  trendableMetrics = BODY_COMP_METRICS.filter(m => !['weight_kg'].includes(m.key));

  // Trend chart
  selectedTrendMetricValue = 'body_fat_percent';

  // Form fields (plain properties for ngModel)
  formMeasuredAt = todayIST();
  formSource: BodyCompSource = 'manual';
  formDeviceModel = '';
  formWeight: number | null = null;
  formHeight: number | null = null;
  formBMI: number | null = null;
  formBodyFat: number | null = null;
  formVisceralFat: number | null = null;
  formMuscleMass: number | null = null;
  formFatFreeWeight: number | null = null;
  formBMR: number | null = null;
  formWaistHipRatio: number | null = null;
  formBodyType = '';
  formBodyAge: number | null = null;
  formScore: number | null = null;
  formBodyWater: number | null = null;
  formBoneMass: number | null = null;
  formMetabolicAge: number | null = null;
  formProtein: number | null = null;
  formSubcutaneousFat: number | null = null;
  formNotes = '';
  showFitdaysSection = false;
  editingId: string | null = null;

  // Imperial height fields (ft + in)
  formHeightFt: number | null = null;
  formHeightIn: number | null = null;

  // Scan
  scanDeviceHint = '';
  scanPhotoUrl = '';
  scanRawData: any = null;

  // ============================
  // Lifecycle
  // ============================

  async ngOnInit() {
    // Check for quick-weight query param from dashboard
    const action = this.route.snapshot.queryParamMap.get('action');
    if (action === 'quick-weight') {
      this.quickWeightMode.set(true);
    }
    await this.loadData();
  }

  ngOnDestroy() {
    this.destroyCharts();
  }

  // ============================
  // Data Loading
  // ============================

  async loadData() {
    this.loading.set(true);
    try {
      await this.loadProfile();

      const [entries, refs] = await Promise.all([
        this.bodyCompService.getEntries(),
        this.bodyCompService.getReferences(this.userGender(), this.userAge()),
      ]);

      this.entries.set(entries);
      this.references.set(refs);
      this.latestEntry.set(entries.length > 0 ? entries[0] : null);

      if (entries.length > 0) {
        this.buildMetricsWithStatus();
        this.calculateDiagnosticFlagsLocal();

        // Render charts after a tick
        setTimeout(() => {
          this.renderCompositionChart();
          this.renderTrendChart();
        }, 100);
      }
    } catch (err) {
      console.error('[BodyComposition] loadData error:', err);
      this.notifications.error('Failed to load body composition data');
    } finally {
      this.loading.set(false);
    }
  }

  // ============================
  // Quick Weight Log
  // ============================

  async saveQuickWeight(): Promise<void> {
    const weight = this.quickWeight();
    if (!weight || weight <= 0) {
      this.notifications.error('Please enter a valid weight');
      return;
    }

    this.savingQuickWeight.set(true);
    try {
      // Convert to metric if imperial
      const weightKg = this.unitSystem() === 'imperial'
        ? this.round(weight * LBS_TO_KG, 1)
        : weight;

      await this.bodyCompService.addEntry({
        weight_kg: weightKg,
        measured_at: this.quickWeightDate() + 'T00:00:00Z',
        notes: this.quickWeightNotes() || undefined,
        source: 'manual' as BodyCompSource,
      });

      this.quickWeightMode.set(false);
      this.quickWeight.set(null);
      this.quickWeightDate.set(todayIST());
      this.quickWeightNotes.set('');
      this.notifications.success('Weight logged successfully');
      await this.loadData();
      // Fire-and-forget: recompute health scores with new body data
      const pid = this.healthProfileService.activeProfileId();
      if (pid) this.healthScoreService.computeScore(pid).catch(() => {});
    } catch (err) {
      console.error('[BodyComposition] saveQuickWeight error:', err);
      this.notifications.error('Failed to save weight');
    } finally {
      this.savingQuickWeight.set(false);
    }
  }

  cancelQuickWeight(): void {
    this.quickWeightMode.set(false);
    this.quickWeight.set(null);
    this.quickWeightNotes.set('');
  }

  async loadProfile() {
    try {
      const profile = await this.profileService.loadProfile();
      if (profile) {
        this.userGender.set(profile.sex === 'female' ? 'female' : 'male');
        if (profile.date_of_birth) {
          const dob = new Date(profile.date_of_birth);
          const today = new Date();
          this.userAge.set(Math.floor((today.getTime() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000)));
        }
        // Pre-fill height from profile if available
        if (profile.height_cm) {
          if (this.unitSystem() === 'imperial') {
            const totalInches = profile.height_cm * CM_TO_IN;
            this.formHeightFt = Math.floor(totalInches / 12);
            this.formHeightIn = this.round(totalInches % 12, 1);
          } else {
            this.formHeight = profile.height_cm;
          }
        }
      }
    } catch (err) {
      console.warn('[BodyComposition] loadProfile error:', err);
    }
  }

  buildMetricsWithStatus() {
    const latest = this.latestEntry();
    const refs = this.references();
    if (!latest) return;

    const metrics: MetricWithStatus[] = [];
    for (const metric of BODY_COMP_METRICS) {
      const value = (latest as any)[metric.key] as number | null | undefined;
      if (value == null) continue;

      const ref = refs.find(r => r.metric === metric.key);
      const status = ref ? this.bodyCompService.getMetricStatus(metric.key, value, refs) : 'normal';

      metrics.push({
        value,
        unit: metric.unit,
        status,
        reference: ref ? { low: ref.low, normal_low: ref.normal_low, normal_high: ref.normal_high, high: ref.high } : undefined,
        label: metric.label,
        key: metric.key,
      });
    }
    this.metricsWithStatus.set(metrics);
  }

  calculateDiagnosticFlagsLocal() {
    const latest = this.latestEntry();
    const refs = this.references();
    const allEntries = this.entries();
    if (!latest) return;

    const flags = this.bodyCompService.calculateDiagnosticFlags(
      latest, this.userAge(), this.userGender(), refs, allEntries,
    );
    this.diagnosticFlags.set(flags);
  }

  // ============================
  // Unit System
  // ============================

  setUnitSystem(system: UnitSystem): void {
    const prevSystem = this.unitSystem();
    if (prevSystem === system) return;

    // Convert existing form values to new unit system
    this.convertFormValues(prevSystem, system);

    this.unitSystem.set(system);
    try { localStorage.setItem(UNIT_STORAGE_KEY, system); } catch {}
  }

  /** Display a weight value (stored in metric) in the current unit system */
  displayWeight(kgValue: number): string {
    if (this.unitSystem() === 'imperial') {
      return (kgValue * KG_TO_LBS).toFixed(1);
    }
    return kgValue.toFixed(1);
  }

  /** Display height (stored in cm) in the current unit system */
  displayHeight(cmValue: number): string {
    if (this.unitSystem() === 'imperial') {
      const totalInches = cmValue * CM_TO_IN;
      const ft = Math.floor(totalInches / 12);
      const inches = Math.round((totalInches % 12) * 10) / 10;
      return `${ft}'${inches}"`;
    }
    return `${cmValue} cm`;
  }

  /** Convert form field values between metric ↔ imperial when toggle changes */
  private convertFormValues(from: UnitSystem, to: UnitSystem): void {
    if (from === 'metric' && to === 'imperial') {
      // kg → lbs
      if (this.formWeight != null) this.formWeight = this.round(this.formWeight * KG_TO_LBS, 1);
      if (this.formMuscleMass != null) this.formMuscleMass = this.round(this.formMuscleMass * KG_TO_LBS, 2);
      if (this.formFatFreeWeight != null) this.formFatFreeWeight = this.round(this.formFatFreeWeight * KG_TO_LBS, 2);
      if (this.formBoneMass != null) this.formBoneMass = this.round(this.formBoneMass * KG_TO_LBS, 2);
      // cm → ft + in
      if (this.formHeight != null) {
        const totalInches = this.formHeight * CM_TO_IN;
        this.formHeightFt = Math.floor(totalInches / 12);
        this.formHeightIn = this.round(totalInches % 12, 1);
        this.formHeight = null;
      }
    } else if (from === 'imperial' && to === 'metric') {
      // lbs → kg
      if (this.formWeight != null) this.formWeight = this.round(this.formWeight * LBS_TO_KG, 1);
      if (this.formMuscleMass != null) this.formMuscleMass = this.round(this.formMuscleMass * LBS_TO_KG, 2);
      if (this.formFatFreeWeight != null) this.formFatFreeWeight = this.round(this.formFatFreeWeight * LBS_TO_KG, 2);
      if (this.formBoneMass != null) this.formBoneMass = this.round(this.formBoneMass * LBS_TO_KG, 2);
      // ft + in → cm
      if (this.formHeightFt != null || this.formHeightIn != null) {
        const totalInches = ((this.formHeightFt || 0) * 12) + (this.formHeightIn || 0);
        this.formHeight = this.round(totalInches * IN_TO_CM, 1);
        this.formHeightFt = null;
        this.formHeightIn = null;
      }
    }
  }

  /** Convert form inputs (in current unit) to metric values for storage */
  private toMetricWeight(value: number | null): number | null {
    if (value == null) return null;
    return this.unitSystem() === 'imperial' ? this.round(value * LBS_TO_KG, 2) : value;
  }

  /** Convert form height inputs to cm for storage */
  private toMetricHeight(): number | null {
    if (this.unitSystem() === 'imperial') {
      if (this.formHeightFt == null && this.formHeightIn == null) return this.formHeight; // fallback
      const totalInches = ((this.formHeightFt || 0) * 12) + (this.formHeightIn || 0);
      if (totalInches === 0) return null;
      return this.round(totalInches * IN_TO_CM, 1);
    }
    return this.formHeight;
  }

  private round(value: number, decimals: number): number {
    const factor = Math.pow(10, decimals);
    return Math.round(value * factor) / factor;
  }

  // ============================
  // CRUD
  // ============================

  async saveEntry() {
    this.saving.set(true);
    try {
      // Always convert to metric for storage
      const entry: Partial<BodyComposition> = {
        measured_at: new Date(this.formMeasuredAt).toISOString(),
        source: this.formSource,
        device_model: this.formDeviceModel || null,
        weight_kg: this.toMetricWeight(this.formWeight),
        height_cm: this.toMetricHeight(),
        bmi: this.formBMI,
        body_fat_percent: this.formBodyFat,
        visceral_fat_level: this.formVisceralFat,
        muscle_mass_kg: this.toMetricWeight(this.formMuscleMass),
        fat_free_body_weight: this.toMetricWeight(this.formFatFreeWeight),
        basal_metabolic_rate: this.formBMR,
        waist_hip_ratio: this.formWaistHipRatio,
        body_type: this.formBodyType || null,
        body_age: this.formBodyAge,
        score: this.formScore,
        body_water_percent: this.formBodyWater,
        bone_mass_kg: this.toMetricWeight(this.formBoneMass),
        metabolic_age: this.formMetabolicAge,
        protein_percent: this.formProtein,
        subcutaneous_fat_percent: this.formSubcutaneousFat,
        notes: this.formNotes || null,
      };

      await this.bodyCompService.addEntry(entry);
      this.notifications.success('Body composition entry saved');
      this.resetForm();
      this.viewState.set('dashboard');
      await this.loadData();
      // Fire-and-forget: recompute health scores with new body data
      const pid = this.healthProfileService.activeProfileId();
      if (pid) this.healthScoreService.computeScore(pid).catch(() => {});
    } catch (err) {
      console.error('[BodyComposition] saveEntry error:', err);
      this.notifications.error('Failed to save entry');
    } finally {
      this.saving.set(false);
    }
  }

  async deleteEntry(id: string) {
    if (!confirm('Delete this entry?')) return;
    try {
      await this.bodyCompService.deleteEntry(id);
      this.notifications.success('Entry deleted');
      await this.loadData();
    } catch (err) {
      console.error('[BodyComposition] deleteEntry error:', err);
      this.notifications.error('Failed to delete entry');
    }
  }

  // ============================
  // Form Management
  // ============================

  startManualEntry() {
    this.resetForm();
    this.showAddMenu.set(false);
    this.viewState.set('form');
  }

  startPhotoScan() {
    this.showAddMenu.set(false);
    this.viewState.set('scanning');
  }

  showSmartScan() {
    this.showAddMenu.set(false);
    this.showSmartCamera.set(true);
  }

  onSmartCameraSaved(event: any): void {
    this.showSmartCamera.set(false);
    this.loadData();
  }

  cancelForm() {
    this.resetForm();
    this.viewState.set('dashboard');
  }

  resetForm() {
    this.formMeasuredAt = todayIST();
    this.formSource = 'manual';
    this.formDeviceModel = '';
    this.formWeight = null;
    this.formHeight = null;
    this.formBMI = null;
    this.formBodyFat = null;
    this.formVisceralFat = null;
    this.formMuscleMass = null;
    this.formFatFreeWeight = null;
    this.formBMR = null;
    this.formWaistHipRatio = null;
    this.formBodyType = '';
    this.formBodyAge = null;
    this.formScore = null;
    this.formBodyWater = null;
    this.formBoneMass = null;
    this.formMetabolicAge = null;
    this.formProtein = null;
    this.formSubcutaneousFat = null;
    this.formNotes = '';
    this.editingId = null;
    this.formHeightFt = null;
    this.formHeightIn = null;
    this.scanPhotoUrl = '';
    this.scanRawData = null;
  }

  // ============================
  // Photo Scan
  // ============================

  async processPhoto(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.scanning.set(true);
    try {
      // Read file as data URL for upload
      const dataUrl = await this.readFileAsDataUrl(file);

      // Compress and upload
      const blob = await this.dataUrlToBlob(dataUrl);
      const userId = (await this.bodyCompService['getUserId']()) || 'unknown';
      const photoUrl = await this.bodyCompService.uploadPhoto(blob, userId);
      this.scanPhotoUrl = photoUrl;

      // Call AI extraction
      const extracted = await this.bodyCompService.scanPhoto(photoUrl, this.scanDeviceHint || undefined);

      // Populate form fields from extracted data
      this.populateFormFromScan(extracted);
      this.scanRawData = extracted;

      this.viewState.set('scan_review');
      this.notifications.success('Report data extracted successfully');
    } catch (err) {
      console.error('[BodyComposition] processPhoto error:', err);
      this.notifications.error('Failed to scan photo. Please try again or enter data manually.');
      this.viewState.set('scanning');
    } finally {
      this.scanning.set(false);
      // Reset file input
      input.value = '';
    }
  }

  populateFormFromScan(data: Partial<BodyComposition>) {
    this.formSource = (data.source as BodyCompSource) || 'photo_scan';
    this.formDeviceModel = data.device_model || '';
    if (data.measured_at) {
      this.formMeasuredAt = new Date(data.measured_at).toISOString().split('T')[0];
    }

    const isImperial = this.unitSystem() === 'imperial';

    // Scanned data comes in metric — convert if imperial
    this.formWeight = data.weight_kg != null
      ? (isImperial ? this.round(data.weight_kg * KG_TO_LBS, 1) : data.weight_kg) : null;

    if (isImperial && data.height_cm != null) {
      const totalInches = data.height_cm * CM_TO_IN;
      this.formHeightFt = Math.floor(totalInches / 12);
      this.formHeightIn = this.round(totalInches % 12, 1);
      this.formHeight = null;
    } else {
      this.formHeight = data.height_cm ?? null;
      this.formHeightFt = null;
      this.formHeightIn = null;
    }

    this.formBMI = data.bmi ?? null;
    this.formBodyFat = data.body_fat_percent ?? null;
    this.formVisceralFat = data.visceral_fat_level ?? null;
    this.formMuscleMass = data.muscle_mass_kg != null
      ? (isImperial ? this.round(data.muscle_mass_kg * KG_TO_LBS, 2) : data.muscle_mass_kg) : null;
    this.formFatFreeWeight = data.fat_free_body_weight != null
      ? (isImperial ? this.round(data.fat_free_body_weight * KG_TO_LBS, 2) : data.fat_free_body_weight) : null;
    this.formBMR = data.basal_metabolic_rate ?? null;
    this.formWaistHipRatio = data.waist_hip_ratio ?? null;
    this.formBodyType = data.body_type || '';
    this.formBodyAge = data.body_age ?? null;
    this.formScore = data.score ?? null;
    this.formBodyWater = data.body_water_percent ?? null;
    this.formBoneMass = data.bone_mass_kg != null
      ? (isImperial ? this.round(data.bone_mass_kg * KG_TO_LBS, 2) : data.bone_mass_kg) : null;
    this.formMetabolicAge = data.metabolic_age ?? null;
    this.formProtein = data.protein_percent ?? null;
    this.formSubcutaneousFat = data.subcutaneous_fat_percent ?? null;
  }

  async confirmScanData() {
    this.saving.set(true);
    try {
      // Always convert to metric for storage
      const entry: Partial<BodyComposition> = {
        measured_at: new Date(this.formMeasuredAt).toISOString(),
        source: this.formSource,
        device_model: this.formDeviceModel || null,
        weight_kg: this.toMetricWeight(this.formWeight),
        height_cm: this.toMetricHeight(),
        bmi: this.formBMI,
        body_fat_percent: this.formBodyFat,
        visceral_fat_level: this.formVisceralFat,
        muscle_mass_kg: this.toMetricWeight(this.formMuscleMass),
        fat_free_body_weight: this.toMetricWeight(this.formFatFreeWeight),
        basal_metabolic_rate: this.formBMR,
        waist_hip_ratio: this.formWaistHipRatio,
        body_type: this.formBodyType || null,
        body_age: this.formBodyAge,
        score: this.formScore,
        body_water_percent: this.formBodyWater,
        bone_mass_kg: this.toMetricWeight(this.formBoneMass),
        metabolic_age: this.formMetabolicAge,
        protein_percent: this.formProtein,
        subcutaneous_fat_percent: this.formSubcutaneousFat,
        photo_url: this.scanPhotoUrl || null,
        raw_scan_data: this.scanRawData,
      };

      await this.bodyCompService.addEntry(entry);
      this.notifications.success('Body composition data saved from scan');
      this.resetForm();
      this.viewState.set('dashboard');
      await this.loadData();
    } catch (err) {
      console.error('[BodyComposition] confirmScanData error:', err);
      this.notifications.error('Failed to save scan data');
    } finally {
      this.saving.set(false);
    }
  }

  // ============================
  // Charts
  // ============================

  renderCompositionChart() {
    const latest = this.latestEntry();
    if (!latest?.body_fat_percent || !this.compositionCanvas) return;

    this.compositionChart?.destroy();

    const weight = latest.weight_kg || 70;
    const fatMass = (latest.body_fat_percent / 100) * weight;
    const muscleMass = latest.muscle_mass_kg || 0;
    const boneMass = latest.bone_mass_kg || 0;
    const waterMass = latest.body_water_percent ? (latest.body_water_percent / 100) * weight : 0;
    const other = Math.max(0, weight - fatMass - muscleMass - boneMass);

    const data: number[] = [];
    const labels: string[] = [];
    const colors: string[] = [];

    if (fatMass > 0) { data.push(parseFloat(fatMass.toFixed(1))); labels.push('Fat'); colors.push('#EF4444'); }
    if (muscleMass > 0) { data.push(parseFloat(muscleMass.toFixed(1))); labels.push('Muscle'); colors.push('#3B82F6'); }
    if (boneMass > 0) { data.push(parseFloat(boneMass.toFixed(1))); labels.push('Bone'); colors.push('#8B5CF6'); }
    if (waterMass > 0 && !muscleMass) { data.push(parseFloat(waterMass.toFixed(1))); labels.push('Water'); colors.push('#06B6D4'); }
    if (other > 0 && data.length > 1) { data.push(parseFloat(other.toFixed(1))); labels.push('Other'); colors.push('#D1D5DB'); }

    const canvas = this.compositionCanvas.nativeElement;
    this.compositionChart = new Chart(canvas, {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{
          data,
          backgroundColor: colors,
          borderWidth: 0,
          hoverOffset: 4,
        }],
      },
      options: {
        responsive: true,
        cutout: '65%',
        plugins: {
          legend: {
            position: 'bottom',
            labels: { font: { size: 11 }, padding: 12, usePointStyle: true, pointStyleWidth: 8 },
          },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.label}: ${ctx.parsed} kg`,
            },
          },
        },
      },
    });
  }

  renderTrendChart() {
    const allEntries = this.entries();
    if (allEntries.length < 2 || !this.trendCanvas) return;

    this.trendChart?.destroy();

    const metricKey = this.selectedTrendMetricValue;
    const metricDef = BODY_COMP_METRICS.find(m => m.key === metricKey);

    // Sort entries by date ASC
    const sorted = [...allEntries]
      .filter(e => (e as any)[metricKey] != null)
      .sort((a, b) => new Date(a.measured_at).getTime() - new Date(b.measured_at).getTime());

    if (sorted.length < 2) return;

    const labels = sorted.map(e => new Date(e.measured_at).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }));
    const values = sorted.map(e => (e as any)[metricKey] as number);

    // Reference range for band
    const ref = this.references().find(r => r.metric === metricKey);

    const datasets: any[] = [{
      label: metricDef?.label || metricKey,
      data: values,
      borderColor: '#2563EB',
      backgroundColor: 'rgba(37, 99, 235, 0.1)',
      fill: false,
      tension: 0.3,
      pointRadius: 4,
      pointBackgroundColor: '#2563EB',
    }];

    // Add reference band if available
    if (ref) {
      datasets.push({
        label: 'Normal Range',
        data: sorted.map(() => ref.normal_high),
        borderColor: 'rgba(34, 197, 94, 0.3)',
        backgroundColor: 'rgba(34, 197, 94, 0.08)',
        fill: '+1',
        pointRadius: 0,
        borderDash: [4, 4],
      });
      datasets.push({
        label: '',
        data: sorted.map(() => ref.normal_low),
        borderColor: 'rgba(34, 197, 94, 0.3)',
        fill: false,
        pointRadius: 0,
        borderDash: [4, 4],
      });
    }

    const canvas = this.trendCanvas.nativeElement;
    this.trendChart = new Chart(canvas, {
      type: 'line',
      data: { labels, datasets },
      options: {
        responsive: true,
        scales: {
          y: {
            beginAtZero: false,
            grid: { color: 'rgba(0,0,0,0.04)' },
            ticks: { font: { size: 10 } },
          },
          x: {
            grid: { display: false },
            ticks: { font: { size: 10 } },
          },
        },
        plugins: {
          legend: {
            display: false,
          },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.dataset.label}: ${ctx.parsed.y} ${metricDef?.unit || ''}`,
            },
          },
        },
      },
    });
  }

  onTrendMetricChange() {
    this.renderTrendChart();
  }

  destroyCharts() {
    this.compositionChart?.destroy();
    this.compositionChart = null;
    this.trendChart?.destroy();
    this.trendChart = null;
  }

  // ============================
  // Helpers
  // ============================

  hasAnyDiagnosticAlert(): boolean {
    const f = this.diagnosticFlags();
    if (!f) return false;
    return f.is_skinny_fat || f.is_sarcopenic || f.has_central_obesity || f.metabolic_age_gap > 5 || f.is_losing_muscle;
  }

  getBodyTypePosition(): number {
    const bodyType = this.latestEntry()?.body_type;
    if (!bodyType) return 20;
    const match = BODY_TYPE_SPECTRUM.find(b => b.type.toLowerCase() === bodyType.toLowerCase());
    return match?.position ?? 20;
  }

  getMetricBorderClass(status: MetricStatus): string {
    switch (status) {
      case 'low': return 'border-blue-200';
      case 'normal': return 'border-green-200';
      case 'high': return 'border-amber-200';
      case 'very_high': return 'border-red-200';
      default: return 'border-gray-100';
    }
  }

  getMetricStatusClass(status: MetricStatus): string {
    return METRIC_STATUS_COLORS[status] || 'bg-gray-50 text-gray-600';
  }

  getMetricStatusLabel(status: MetricStatus): string {
    return METRIC_STATUS_LABELS[status] || status;
  }

  getSourceLabel(source: string): string {
    return SOURCE_LABELS[source as BodyCompSource] || source;
  }

  isWeightOnlyEntry(entry: BodyComposition): boolean {
    return entry.weight_kg != null
      && entry.body_fat_percent == null
      && entry.muscle_mass_kg == null
      && entry.bmi == null
      && entry.visceral_fat_level == null;
  }

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric',
    });
  }

  getSegmentLabel(seg: string): string {
    return SEGMENT_LABELS[seg] || seg;
  }

  getSegmentalEntry(data: SegmentalData, seg: string): SegmentalEntry | null {
    const entry = (data as any)[seg] as SegmentalEntry | undefined;
    if (!entry || (entry.mass == null && entry.pct_of_standard == null)) return null;
    return entry;
  }

  getSegmentalBarWidth(pctOfStandard: number | null): number {
    if (!pctOfStandard) return 0;
    // Cap at 100% visual width for display, but 200%+ shows as full bar
    return Math.min(100, (pctOfStandard / 200) * 100);
  }

  getSegmentalBarColor(rating: string | null): string {
    if (!rating) return 'bg-gray-300';
    const r = rating.toLowerCase();
    if (r === 'normal') return 'bg-green-500';
    if (r === 'low') return 'bg-blue-500';
    if (r === 'high') return 'bg-amber-500';
    if (r.includes('very')) return 'bg-red-500';
    return 'bg-gray-400';
  }

  getSegmentalRatingClass(rating: string): string {
    const r = rating.toLowerCase();
    if (r === 'normal') return 'bg-green-50 text-green-700';
    if (r === 'low') return 'bg-blue-50 text-blue-700';
    if (r === 'high') return 'bg-amber-50 text-amber-700';
    if (r.includes('very')) return 'bg-red-50 text-red-700';
    return 'bg-gray-50 text-gray-600';
  }

  getWeightControlProgress(type: 'fat' | 'muscle'): number {
    // Show a visual indicator (50% as default since we don't track progress over time yet)
    return 50;
  }

  // File reading helpers
  private readFileAsDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  private async dataUrlToBlob(dataUrl: string): Promise<Blob> {
    const response = await fetch(dataUrl);
    return response.blob();
  }
}
