import {
  Component, signal, computed, ElementRef, ViewChild,
  OnInit, OnDestroy, effect,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { todayIST } from '../../shared/utils/date.utils';
import { Router } from '@angular/router';
import { Chart, registerables } from 'chart.js';
import { WearableService } from '../../core/services/wearable.service';
import { ProfileService } from '../../core/services/profile.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  WearableData, WearableReference, WearableMetricStatus, WearableSource,
  WEARABLE_CATEGORIES, WearableCategory, WearableField,
  SNAPSHOT_METRICS, MOOD_LABELS, SOURCE_LABELS,
  WEARABLE_STATUS_COLORS, WEARABLE_STATUS_LABELS, WEARABLE_STATUS_DOTS,
} from '../../core/models/wearable.model';
import { HealthCameraComponent } from '../../shared/components/health-camera/health-camera.component';

Chart.register(...registerables);

type ViewState = 'dashboard' | 'form';

@Component({
  selector: 'app-wearable-data',
  standalone: true,
  imports: [FormsModule, HealthCameraComponent],
  template: `
    <!-- Page Header -->
    <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
      <div>
        <h1 class="font-display text-2xl font-bold text-gray-900">Wearable & Daily Health Data</h1>
        <p class="text-xs sm:text-sm text-gray-500 mt-1">Track sleep, heart, activity, stress from your smartwatch or manually</p>
      </div>
      @if (viewState() === 'dashboard') {
        <div class="flex items-center gap-2 w-full sm:w-auto shrink-0">
          <button (click)="showScanCamera.set(!showScanCamera())" class="shrink-0 px-3 py-2 border border-primary-200 text-primary-700 rounded-lg text-sm font-medium hover:bg-primary-50 transition-colors flex items-center gap-1.5"
                  [class.bg-primary-50]="showScanCamera()" [class.border-primary-400]="showScanCamera()">
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z"/><path stroke-linecap="round" stroke-linejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z"/></svg>
            Scan Screenshot
          </button>
          <button (click)="startEntry()" class="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors flex items-center gap-2">
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
            Log Today's Data
          </button>
        </div>
      }
    </div>

    <!-- Health Camera Panel -->
    @if (showScanCamera()) {
      <div class="mb-6 bg-white rounded-xl border border-primary-100 overflow-hidden">
        <app-health-camera
          contextHint="wearable"
          mode="inline"
          (saved)="onCameraSaved($event)"
          (dismissed)="showScanCamera.set(false)"
        />
      </div>
    }

    <!-- Loading -->
    @if (loading()) {
      <div class="flex items-center justify-center py-20">
        <div class="flex flex-col items-center gap-3">
          <div class="w-8 h-8 border-2 border-primary-600 border-t-transparent rounded-full animate-spin"></div>
          <p class="text-sm text-gray-500">Loading wearable data...</p>
        </div>
      </div>
    }

    <!-- ======================== -->
    <!-- DASHBOARD VIEW           -->
    <!-- ======================== -->
    @if (!loading() && viewState() === 'dashboard') {

      <!-- Empty State -->
      @if (entries().length === 0) {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-12 text-center">
          <div class="text-5xl mb-4">⌚</div>
          <h3 class="text-lg font-semibold text-gray-800 mb-2">No Wearable Data Yet</h3>
          <p class="text-sm text-gray-500 mb-6 max-w-md mx-auto">
            Start tracking your daily health metrics — sleep, heart rate, steps, stress, and more.
          </p>
          <button (click)="startEntry()" class="px-5 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700">
            Log Today's Data
          </button>
        </div>
      }

      @if (entries().length > 0) {

        <!-- ======================== -->
        <!-- TODAY'S SNAPSHOT CARDS    -->
        <!-- ======================== -->
        @if (todayEntry()) {
          <div class="mb-6">
            <h2 class="text-sm font-semibold text-gray-800 mb-3">Today's Snapshot</h2>
            <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              @for (metric of snapshotCards(); track metric.key) {
                <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3.5" [class]="getStatusBorder(metric.status)">
                  <div class="flex items-center justify-between mb-1.5">
                    <span class="text-lg">{{ metric.icon }}</span>
                    <span class="w-2 h-2 rounded-full" [class]="getStatusDot(metric.status)"></span>
                  </div>
                  <p class="text-xl font-bold text-gray-900">{{ metric.displayValue }}
                    <span class="text-xs font-normal text-gray-400">{{ metric.unit }}</span>
                  </p>
                  <p class="text-[11px] text-gray-500 mt-0.5">{{ metric.label }}</p>
                  <p class="text-[10px] font-medium mt-1" [class]="getStatusTextColor(metric.status)">{{ getStatusLabel(metric.status) }}</p>
                </div>
              }
            </div>
          </div>
        } @else {
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-6 flex items-center justify-between bg-primary-50 border-primary-100">
            <div class="flex items-center gap-3">
              <span class="text-2xl">⌚</span>
              <div>
                <p class="text-sm font-semibold text-gray-800">No data for today</p>
                <p class="text-xs text-gray-500">Log your daily health data to see today's snapshot</p>
              </div>
            </div>
            <button (click)="startEntry()" class="px-4 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700">
              Quick Log
            </button>
          </div>
        }

        <!-- ======================== -->
        <!-- SLEEP DETAIL PANEL       -->
        <!-- ======================== -->
        @if (latestSleepEntry(); as sleep) {
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-6">
            <div class="flex items-center justify-between mb-3">
              <h2 class="text-sm font-semibold text-gray-800 flex items-center gap-2">
                🌙 Last Night's Sleep
              </h2>
              @if (sleep.sleep_score) {
                <span class="text-xs font-semibold px-2.5 py-1 rounded-full" [class]="sleep.sleep_score >= 80 ? 'bg-green-50 text-green-700' : sleep.sleep_score >= 60 ? 'bg-amber-50 text-amber-700' : 'bg-red-50 text-red-700'">
                  Score: {{ sleep.sleep_score }}/100
                </span>
              }
            </div>

            <!-- Sleep Duration -->
            <div class="flex items-center gap-3 mb-4">
              <p class="text-2xl font-bold text-gray-900">{{ formatSleepDuration(sleep.sleep_duration_minutes ?? 0) }}</p>
              @if (sleep.sleep_start && sleep.sleep_end) {
                <p class="text-xs text-gray-400">{{ sleep.sleep_start }} → {{ sleep.sleep_end }}</p>
              }
            </div>

            <!-- Sleep Stage Bar -->
            @if (sleep.deep_sleep_minutes || sleep.light_sleep_minutes || sleep.rem_sleep_minutes) {
              <div class="mb-4">
                <div class="flex rounded-lg overflow-hidden h-6">
                  @if (sleep.deep_sleep_minutes) {
                    <div class="bg-indigo-500 flex items-center justify-center text-[9px] text-white font-medium"
                         [style.width.%]="getSleepStagePercent(sleep, 'deep')">
                      {{ sleep.deep_sleep_minutes }}m
                    </div>
                  }
                  @if (sleep.light_sleep_minutes) {
                    <div class="bg-blue-300 flex items-center justify-center text-[9px] text-blue-900 font-medium"
                         [style.width.%]="getSleepStagePercent(sleep, 'light')">
                      {{ sleep.light_sleep_minutes }}m
                    </div>
                  }
                  @if (sleep.rem_sleep_minutes) {
                    <div class="bg-purple-400 flex items-center justify-center text-[9px] text-white font-medium"
                         [style.width.%]="getSleepStagePercent(sleep, 'rem')">
                      {{ sleep.rem_sleep_minutes }}m
                    </div>
                  }
                  @if (sleep.awake_minutes) {
                    <div class="bg-gray-200 flex items-center justify-center text-[9px] text-gray-600 font-medium"
                         [style.width.%]="getSleepStagePercent(sleep, 'awake')">
                      {{ sleep.awake_minutes }}m
                    </div>
                  }
                </div>
                <div class="flex gap-4 mt-2 flex-wrap">
                  @if (sleep.deep_sleep_minutes) {
                    <span class="flex items-center gap-1.5 text-[10px] text-gray-500">
                      <span class="w-2 h-2 rounded-full bg-indigo-500"></span> Deep {{ sleep.deep_sleep_minutes }}m
                    </span>
                  }
                  @if (sleep.light_sleep_minutes) {
                    <span class="flex items-center gap-1.5 text-[10px] text-gray-500">
                      <span class="w-2 h-2 rounded-full bg-blue-300"></span> Light {{ sleep.light_sleep_minutes }}m
                    </span>
                  }
                  @if (sleep.rem_sleep_minutes) {
                    <span class="flex items-center gap-1.5 text-[10px] text-gray-500">
                      <span class="w-2 h-2 rounded-full bg-purple-400"></span> REM {{ sleep.rem_sleep_minutes }}m
                    </span>
                  }
                  @if (sleep.awake_minutes) {
                    <span class="flex items-center gap-1.5 text-[10px] text-gray-500">
                      <span class="w-2 h-2 rounded-full bg-gray-200"></span> Awake {{ sleep.awake_minutes }}m
                    </span>
                  }
                </div>
              </div>
            }

            <!-- Sleep Details Row -->
            <div class="flex gap-6 text-xs text-gray-500 flex-wrap">
              @if (sleep.sleep_latency_minutes != null) {
                <span>Latency: {{ sleep.sleep_latency_minutes }} min</span>
              }
              @if (sleep.snoring_minutes != null) {
                <span>Snoring: {{ sleep.snoring_minutes }} min</span>
              }
              @if (sleep.sleep_apnea_events != null) {
                <span class="font-medium" [class.text-red-600]="(sleep.sleep_apnea_events ?? 0) > 5">Apnea: {{ sleep.sleep_apnea_events }} events</span>
              }
              @if (sleep.sleep_breathing_rate != null) {
                <span>Breathing: {{ sleep.sleep_breathing_rate }} br/min</span>
              }
            </div>
          </div>
        }

        <!-- ======================== -->
        <!-- 7-DAY TREND CHARTS       -->
        <!-- ======================== -->
        <div class="mb-6">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-semibold text-gray-800">7-Day Trends</h2>
            <select [(ngModel)]="trendMetric" (ngModelChange)="renderTrendChart()" class="text-xs border border-gray-200 rounded-lg px-2 py-1 text-gray-600">
              <option value="sleep_duration_minutes">Sleep Duration</option>
              <option value="resting_heart_rate">Resting Heart Rate</option>
              <option value="heart_rate_variability">HRV</option>
              <option value="steps">Steps</option>
              <option value="spo2_avg">SpO2</option>
              <option value="stress_score">Stress Score</option>
              <option value="water_intake_ml">Water Intake</option>
              <option value="active_minutes">Active Minutes</option>
              <option value="energy_level">Energy Level</option>
            </select>
          </div>
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
            <canvas #trendCanvas height="200"></canvas>
          </div>
        </div>

        <!-- ======================== -->
        <!-- WEEKLY AVERAGES TABLE     -->
        <!-- ======================== -->
        @if (weeklyAverages().length > 0) {
          <div class="mb-6">
            <h2 class="text-sm font-semibold text-gray-800 mb-3">Weekly Averages</h2>
            <div class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
              <table class="w-full text-xs">
                <thead>
                  <tr class="border-b border-gray-100">
                    <th class="text-left p-3 text-gray-500 font-medium">Week</th>
                    <th class="text-right p-3 text-gray-500 font-medium">Sleep</th>
                    <th class="text-right p-3 text-gray-500 font-medium">RHR</th>
                    <th class="text-right p-3 text-gray-500 font-medium">Steps</th>
                    <th class="text-right p-3 text-gray-500 font-medium">SpO2</th>
                    <th class="text-right p-3 text-gray-500 font-medium">Stress</th>
                    <th class="text-right p-3 text-gray-500 font-medium">Water</th>
                  </tr>
                </thead>
                <tbody>
                  @for (week of weeklyAverages(); track week.week) {
                    <tr class="border-b border-gray-50 hover:bg-gray-50/50">
                      <td class="p-3 text-gray-700 font-medium">{{ formatWeekLabel(week.week) }}</td>
                      <td class="p-3 text-right text-gray-600">{{ week.averages['sleep_duration_minutes'] ? (week.averages['sleep_duration_minutes'] / 60).toFixed(1) + 'h' : '—' }}</td>
                      <td class="p-3 text-right text-gray-600">{{ week.averages['resting_heart_rate'] ? week.averages['resting_heart_rate'].toFixed(0) + ' bpm' : '—' }}</td>
                      <td class="p-3 text-right text-gray-600">{{ week.averages['steps'] ? formatNumber(week.averages['steps']) : '—' }}</td>
                      <td class="p-3 text-right text-gray-600">{{ week.averages['spo2_avg'] ? week.averages['spo2_avg'].toFixed(1) + '%' : '—' }}</td>
                      <td class="p-3 text-right text-gray-600">{{ week.averages['stress_score'] ? week.averages['stress_score'].toFixed(0) : '—' }}</td>
                      <td class="p-3 text-right text-gray-600">{{ week.averages['water_intake_ml'] ? (week.averages['water_intake_ml'] / 1000).toFixed(1) + 'L' : '—' }}</td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          </div>
        }

        <!-- ======================== -->
        <!-- HISTORY TABLE             -->
        <!-- ======================== -->
        <div class="mb-6">
          <div class="flex items-center justify-between mb-3">
            <h2 class="text-sm font-semibold text-gray-800">History</h2>
          </div>
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
            <table class="w-full text-xs">
              <thead>
                <tr class="border-b border-gray-100">
                  <th class="text-left p-3 text-gray-500 font-medium">Date</th>
                  <th class="text-right p-3 text-gray-500 font-medium">Sleep</th>
                  <th class="text-right p-3 text-gray-500 font-medium">RHR</th>
                  <th class="text-right p-3 text-gray-500 font-medium">Steps</th>
                  <th class="text-right p-3 text-gray-500 font-medium">SpO2</th>
                  <th class="text-right p-3 text-gray-500 font-medium">Stress</th>
                  <th class="text-right p-3 text-gray-500 font-medium">Energy</th>
                  <th class="text-center p-3 text-gray-500 font-medium">Source</th>
                  <th class="text-center p-3 text-gray-500 font-medium">Actions</th>
                </tr>
              </thead>
              <tbody>
                @for (entry of entries(); track entry.id) {
                  <tr class="border-b border-gray-50 hover:bg-gray-50/50">
                    <td class="p-3 text-gray-700 font-medium whitespace-nowrap">{{ formatDate(entry.date) }}</td>
                    <td class="p-3 text-right text-gray-600">{{ entry.sleep_duration_minutes ? formatSleepDuration(entry.sleep_duration_minutes) : '—' }}</td>
                    <td class="p-3 text-right text-gray-600">{{ entry.resting_heart_rate ?? '—' }}</td>
                    <td class="p-3 text-right text-gray-600">{{ entry.steps ? formatNumber(entry.steps) : '—' }}</td>
                    <td class="p-3 text-right text-gray-600">{{ entry.spo2_avg ? entry.spo2_avg + '%' : '—' }}</td>
                    <td class="p-3 text-right text-gray-600">{{ entry.stress_score ?? '—' }}</td>
                    <td class="p-3 text-right text-gray-600">{{ entry.energy_level ? entry.energy_level + '/10' : '—' }}</td>
                    <td class="p-3 text-center">
                      <span class="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{{ getSourceLabel(entry.source) }}</span>
                    </td>
                    <td class="p-3 text-center">
                      <div class="flex items-center justify-center gap-1">
                        <button (click)="editEntry(entry)" class="p-1.5 text-gray-400 hover:text-primary-600 rounded-md hover:bg-primary-50" title="Edit">
                          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                        </button>
                        <button (click)="deleteEntry(entry)" class="p-1.5 text-gray-400 hover:text-red-600 rounded-md hover:bg-red-50" title="Delete">
                          <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                        </button>
                      </div>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      }
    }

    <!-- ======================== -->
    <!-- ENTRY FORM VIEW          -->
    <!-- ======================== -->
    @if (viewState() === 'form') {
      <div class="mb-6">
        <!-- Form Header -->
        <div class="flex items-center gap-3 mb-5">
          <button (click)="cancelForm()" class="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg">
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>
          </button>
          <h2 class="text-lg font-bold text-gray-900">{{ editingId ? 'Edit Entry' : "Log Today's Data" }}</h2>
        </div>

        <!-- Date & Source -->
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-4">
          <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label class="block text-xs font-medium text-gray-600 mb-1.5">Date</label>
              <input type="date" [(ngModel)]="formDate" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-100 focus:border-primary-400">
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-600 mb-1.5">Source</label>
              <select [(ngModel)]="formSource" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-100 focus:border-primary-400">
                <option value="manual">Manual</option>
                <option value="apple_health">Apple Health</option>
                <option value="google_health">Google Health</option>
                <option value="fitbit">Fitbit</option>
                <option value="samsung">Samsung Health</option>
                <option value="garmin">Garmin</option>
                <option value="noise">Noise</option>
                <option value="boat">boAt</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label class="block text-xs font-medium text-gray-600 mb-1.5">Device Name</label>
              <input type="text" [(ngModel)]="formDeviceName" placeholder="e.g. Apple Watch Series 9" class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-100 focus:border-primary-400">
            </div>
          </div>
        </div>

        <!-- Category Tabs -->
        <div class="flex gap-1.5 mb-4 overflow-x-auto pb-1 no-scrollbar">
          @for (cat of categories; track cat.key) {
            <button (click)="activeCategory = cat.key"
              class="px-3.5 py-2 rounded-lg text-xs font-medium whitespace-nowrap transition-colors flex items-center gap-1.5"
              [class.bg-primary-600]="activeCategory === cat.key"
              [class.text-white]="activeCategory === cat.key"
              [class.bg-gray-100]="activeCategory !== cat.key"
              [class.text-gray-600]="activeCategory !== cat.key"
              [class.hover:bg-gray-200]="activeCategory !== cat.key"
            >
              <span>{{ cat.icon }}</span>
              {{ cat.label }}
            </button>
          }
        </div>

        <!-- Category Fields -->
        @for (cat of categories; track cat.key) {
          @if (activeCategory === cat.key) {
            <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-4 animate-fade-in">
              <h3 class="text-sm font-semibold text-gray-800 mb-4 flex items-center gap-2">
                {{ cat.icon }} {{ cat.label }}
              </h3>
              <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                @for (field of cat.fields; track field.key) {
                  <div>
                    <label class="block text-xs font-medium text-gray-600 mb-1.5">
                      {{ field.label }}
                      @if (field.unit) {
                        <span class="text-gray-400 font-normal">({{ field.unit }})</span>
                      }
                    </label>
                    @if (field.type === 'number') {
                      <input type="number"
                        [ngModel]="getFormValue(field.key)"
                        (ngModelChange)="setFormValue(field.key, $event)"
                        [min]="field.min ?? null"
                        [max]="field.max ?? null"
                        [step]="field.step ?? 1"
                        [placeholder]="field.placeholder || ''"
                        class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-100 focus:border-primary-400">
                    } @else if (field.type === 'time') {
                      <input type="time"
                        [ngModel]="getFormValue(field.key)"
                        (ngModelChange)="setFormValue(field.key, $event)"
                        class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-100 focus:border-primary-400">
                    } @else if (field.type === 'select') {
                      <select
                        [ngModel]="getFormValue(field.key)"
                        (ngModelChange)="setFormValue(field.key, $event)"
                        class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-100 focus:border-primary-400">
                        <option value="">Select...</option>
                        @for (opt of field.options ?? []; track opt.value) {
                          <option [value]="opt.value">{{ opt.label }}</option>
                        }
                      </select>
                    } @else if (field.type === 'range') {
                      <div class="flex items-center gap-3">
                        <input type="range"
                          [ngModel]="getFormValue(field.key) || field.min"
                          (ngModelChange)="setFormValue(field.key, $event)"
                          [min]="field.min ?? 1"
                          [max]="field.max ?? 10"
                          class="flex-1 accent-primary-600">
                        <span class="text-sm font-semibold text-gray-700 w-8 text-center">{{ getFormValue(field.key) || field.min }}</span>
                      </div>
                    }
                  </div>
                }
              </div>
            </div>
          }
        }

        <!-- Notes -->
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-4">
          <label class="block text-xs font-medium text-gray-600 mb-1.5">Notes</label>
          <textarea [(ngModel)]="formNotes" rows="2" placeholder="Any additional notes..." class="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:ring-2 focus:ring-primary-100 focus:border-primary-400 resize-none"></textarea>
        </div>

        <!-- Form Actions -->
        <div class="flex gap-3">
          <button (click)="saveEntry()" [disabled]="saving()" class="px-6 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 disabled:opacity-50 flex items-center gap-2">
            @if (saving()) {
              <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            }
            {{ editingId ? 'Update Entry' : 'Save Entry' }}
          </button>
          <button (click)="cancelForm()" class="px-6 py-2.5 bg-gray-100 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-200">
            Cancel
          </button>
        </div>
      </div>
    }
  `,
})
export class WearableDataComponent implements OnInit, OnDestroy {
  @ViewChild('trendCanvas') trendCanvas!: ElementRef<HTMLCanvasElement>;

  loading = signal(true);
  saving = signal(false);
  viewState = signal<ViewState>('dashboard');
  showScanCamera = signal(false);

  entries = signal<WearableData[]>([]);
  references = signal<WearableReference[]>([]);
  weeklyAverages = signal<{ week: string; averages: Record<string, number> }[]>([]);

  // Form state
  formDate = '';
  formSource: WearableSource = 'manual';
  formDeviceName = '';
  formNotes = '';
  formValues: Record<string, any> = {};
  editingId: string | null = null;
  activeCategory = 'sleep';

  // Trend chart
  trendMetric = 'sleep_duration_minutes';
  private trendChart: Chart | null = null;

  // Categories from model
  categories = WEARABLE_CATEGORIES;

  // Computed: today's entry
  todayEntry = computed(() => {
    const today = todayIST();
    return this.entries().find(e => e.date === today) ?? null;
  });

  // Computed: latest entry with sleep data
  latestSleepEntry = computed(() => {
    return this.entries().find(e => e.sleep_duration_minutes != null) ?? null;
  });

  // Computed: snapshot cards from today's entry
  snapshotCards = computed(() => {
    const entry = this.todayEntry();
    if (!entry) return [];

    const refs = this.references();
    const cards: { key: string; label: string; icon: string; displayValue: string; unit: string; status: WearableMetricStatus }[] = [];

    for (const metric of SNAPSHOT_METRICS) {
      const raw = (entry as any)[metric.key] as number | undefined;
      if (raw == null) continue;

      const displayValue = metric.format ? metric.format(raw) : raw.toLocaleString();
      const status = this.wearableService.getMetricStatus(metric.key, raw, refs);

      cards.push({
        key: metric.key,
        label: metric.label,
        icon: metric.icon,
        displayValue,
        unit: metric.unit,
        status,
      });
    }
    return cards;
  });

  constructor(
    private wearableService: WearableService,
    private profileService: ProfileService,
    private notify: NotificationService,
    private router: Router,
  ) {}

  async ngOnInit() {
    await this.loadData();
  }

  onCameraSaved(event: any): void {
    // Reload data to show newly saved entry
    this.showScanCamera.set(false);
    this.loadData();
  }

  ngOnDestroy() {
    this.trendChart?.destroy();
  }

  async loadData() {
    try {
      this.loading.set(true);

      // Load profile for references
      const profile = await this.profileService.loadProfile();
      const gender = profile?.sex === 'female' ? 'female' : 'male';
      let age = 30;
      if (profile?.date_of_birth) {
        const dob = new Date(profile.date_of_birth);
        age = Math.floor((Date.now() - dob.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
      }

      const [entriesData, refs, weekly] = await Promise.all([
        this.wearableService.getEntries(30),
        this.wearableService.getReferences(gender, age),
        this.wearableService.getWeeklyAverages(4),
      ]);

      this.entries.set(entriesData);
      this.references.set(refs);
      this.weeklyAverages.set(weekly);

      // Render trend chart after data load
      setTimeout(() => this.renderTrendChart(), 100);
    } catch (err) {
      console.error('[WearableData] loadData error:', err);
      this.notify.error('Failed to load wearable data');
    } finally {
      this.loading.set(false);
    }
  }

  // ============================
  // Form Management
  // ============================

  async startEntry() {
    // Check if today's entry exists — load it for editing
    try {
      const todayEntry = this.todayEntry();
      if (todayEntry) {
        this.editEntry(todayEntry);
        return;
      }
    } catch { /* proceed to new entry */ }

    this.editingId = null;
    this.formDate = todayIST();
    this.formSource = 'manual';
    this.formDeviceName = '';
    this.formNotes = '';
    this.formValues = {};
    this.activeCategory = 'sleep';
    this.viewState.set('form');
  }

  editEntry(entry: WearableData) {
    this.editingId = entry.id ?? null;
    this.formDate = entry.date;
    this.formSource = entry.source;
    this.formDeviceName = entry.device_name ?? '';
    this.formNotes = entry.notes ?? '';
    this.activeCategory = 'sleep';

    // Populate all form values from entry
    this.formValues = {};
    for (const cat of WEARABLE_CATEGORIES) {
      for (const field of cat.fields) {
        const val = (entry as any)[field.key];
        if (val != null) {
          this.formValues[field.key] = val;
        }
      }
    }

    this.viewState.set('form');
  }

  cancelForm() {
    this.viewState.set('dashboard');
    this.editingId = null;
    this.formValues = {};
  }

  getFormValue(key: string): any {
    return this.formValues[key] ?? null;
  }

  setFormValue(key: string, value: any) {
    if (value === '' || value == null) {
      delete this.formValues[key];
    } else {
      // Convert numeric strings to numbers for number fields
      const field = WEARABLE_CATEGORIES.flatMap(c => c.fields).find(f => f.key === key);
      if (field && (field.type === 'number' || field.type === 'range')) {
        this.formValues[key] = Number(value);
      } else {
        this.formValues[key] = value;
      }
    }
  }

  async saveEntry() {
    this.saving.set(true);
    try {
      const entryData: Partial<WearableData> = {
        date: this.formDate,
        source: this.formSource,
        device_name: this.formDeviceName || undefined,
        notes: this.formNotes || undefined,
        ...this.formValues,
      };

      if (this.editingId) {
        await this.wearableService.updateEntry(this.editingId, entryData);
        this.notify.success('Entry updated');
      } else {
        await this.wearableService.addEntry(entryData);
        this.notify.success('Entry saved');
      }

      this.viewState.set('dashboard');
      this.editingId = null;
      this.formValues = {};
      await this.loadData();
    } catch (err: any) {
      console.error('[WearableData] saveEntry error:', err);
      this.notify.error(err?.message || 'Failed to save entry');
    } finally {
      this.saving.set(false);
    }
  }

  async deleteEntry(entry: WearableData) {
    if (!entry.id) return;
    if (!confirm('Delete this entry? This cannot be undone.')) return;

    try {
      await this.wearableService.deleteEntry(entry.id);
      this.notify.success('Entry deleted');
      await this.loadData();
    } catch (err: any) {
      this.notify.error(err?.message || 'Failed to delete');
    }
  }

  // ============================
  // Trend Chart
  // ============================

  renderTrendChart() {
    if (!this.trendCanvas?.nativeElement) return;

    this.trendChart?.destroy();
    const ctx = this.trendCanvas.nativeElement.getContext('2d');
    if (!ctx) return;

    // Last 7 days of data
    const last7 = this.entries()
      .filter(e => (e as any)[this.trendMetric] != null)
      .slice(0, 7)
      .reverse();

    if (last7.length === 0) {
      this.trendChart = null;
      return;
    }

    const labels = last7.map(e => {
      const d = new Date(e.date);
      return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric' });
    });
    const values = last7.map(e => (e as any)[this.trendMetric] as number);

    // Find reference band
    const ref = this.references().find(r => r.metric === this.trendMetric);

    const datasets: any[] = [
      {
        label: this.getTrendMetricLabel(),
        data: values,
        borderColor: '#2563eb',
        backgroundColor: 'rgba(37, 99, 235, 0.1)',
        fill: true,
        tension: 0.3,
        pointRadius: 4,
        pointBackgroundColor: '#2563eb',
      },
    ];

    // Add reference bands if available
    if (ref) {
      datasets.push({
        label: 'Optimal Range',
        data: labels.map(() => ref.optimal_max),
        borderColor: 'rgba(34, 197, 94, 0.3)',
        borderDash: [4, 4],
        pointRadius: 0,
        fill: false,
      });
      datasets.push({
        label: 'Optimal Min',
        data: labels.map(() => ref.optimal_min),
        borderColor: 'rgba(34, 197, 94, 0.3)',
        borderDash: [4, 4],
        pointRadius: 0,
        fill: { target: '-1', above: 'rgba(34, 197, 94, 0.08)' },
      });
    }

    this.trendChart = new Chart(ctx, {
      type: 'line',
      data: { labels, datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: '#1f2937',
            titleFont: { size: 11 },
            bodyFont: { size: 11 },
            padding: 8,
            cornerRadius: 6,
          },
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { font: { size: 10 }, color: '#9ca3af' },
          },
          y: {
            grid: { color: '#f3f4f6' },
            ticks: { font: { size: 10 }, color: '#9ca3af' },
          },
        },
      },
    });
  }

  // ============================
  // Helper Methods
  // ============================

  formatSleepDuration(minutes: number): string {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h}h ${m}m`;
  }

  getSleepStagePercent(entry: WearableData, stage: string): number {
    const total = (entry.deep_sleep_minutes ?? 0) + (entry.light_sleep_minutes ?? 0)
      + (entry.rem_sleep_minutes ?? 0) + (entry.awake_minutes ?? 0);
    if (total === 0) return 0;

    const val = stage === 'deep' ? (entry.deep_sleep_minutes ?? 0)
      : stage === 'light' ? (entry.light_sleep_minutes ?? 0)
      : stage === 'rem' ? (entry.rem_sleep_minutes ?? 0)
      : (entry.awake_minutes ?? 0);

    return (val / total) * 100;
  }

  formatDate(dateStr: string): string {
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }

  formatWeekLabel(weekStr: string): string {
    try {
      const d = new Date(weekStr);
      return `Week of ${d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
    } catch {
      return weekStr;
    }
  }

  formatNumber(n: number): string {
    return Math.round(n).toLocaleString('en-IN');
  }

  getSourceLabel(source: string): string {
    return SOURCE_LABELS[source as WearableSource] ?? source;
  }

  getStatusBorder(status: WearableMetricStatus): string {
    switch (status) {
      case 'optimal': return 'border-green-200';
      case 'normal': return 'border-blue-200';
      case 'concern': return 'border-amber-200';
      case 'warning': return 'border-red-200';
      default: return 'border-gray-200';
    }
  }

  getStatusDot(status: WearableMetricStatus): string {
    return WEARABLE_STATUS_DOTS[status] ?? 'bg-gray-400';
  }

  getStatusTextColor(status: WearableMetricStatus): string {
    switch (status) {
      case 'optimal': return 'text-green-600';
      case 'normal': return 'text-blue-600';
      case 'concern': return 'text-amber-600';
      case 'warning': return 'text-red-600';
      default: return 'text-gray-500';
    }
  }

  getStatusLabel(status: WearableMetricStatus): string {
    return WEARABLE_STATUS_LABELS[status] ?? 'Unknown';
  }

  getTrendMetricLabel(): string {
    const labelMap: Record<string, string> = {
      sleep_duration_minutes: 'Sleep (min)',
      resting_heart_rate: 'Resting HR (bpm)',
      heart_rate_variability: 'HRV (ms)',
      steps: 'Steps',
      spo2_avg: 'SpO2 (%)',
      stress_score: 'Stress Score',
      water_intake_ml: 'Water (ml)',
      active_minutes: 'Active Minutes',
      energy_level: 'Energy Level',
    };
    return labelMap[this.trendMetric] ?? this.trendMetric;
  }
}
