import { Component, signal, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { CycleTrackingService } from '../../core/services/cycle-tracking.service';
import { NotificationService } from '../../core/services/notification.service';
import {
  PerimenopauseTracking, PerimenopauseStage,
  CycleRegularity, SymptomFrequency,
  REGULARITY_OPTIONS, SYMPTOM_FREQUENCY_LABELS, PERIMENOPAUSE_STAGE_LABELS,
} from '../../core/models/cycle-tracking.model';

const FREQ_OPTIONS: { value: SymptomFrequency; label: string }[] = [
  { value: 'none', label: 'None' },
  { value: 'rare', label: 'Rarely' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'daily', label: 'Daily' },
  { value: 'multiple_daily', label: 'Multiple×/day' },
];

@Component({
  selector: 'app-perimenopause-assessment',
  standalone: true,
  imports: [FormsModule, RouterLink],
  template: `
    <!-- Header -->
    <div class="flex items-center justify-between mb-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">Perimenopause Assessment</h1>
        <p class="text-xs text-gray-500 mt-1">Monthly check-in on perimenopause indicators</p>
      </div>
      <a routerLink="/womens-health" class="text-sm font-medium hover:underline" style="color: #e11d48;">← Back</a>
    </div>

    <div class="bg-white rounded-2xl border border-gray-100 p-5 sm:p-6 space-y-6 max-w-lg">

      <!-- Date -->
      <div>
        <label class="block text-xs font-medium text-gray-600 mb-1.5">Assessment Date</label>
        <input type="date" [(ngModel)]="formDate"
          class="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2"
          style="focus:ring-color: #e11d48;">
      </div>

      <!-- Cycle Regularity -->
      <div>
        <label class="block text-xs font-medium text-gray-600 mb-2">How regular have your cycles been?</label>
        <div class="space-y-2">
          @for (opt of regularityOptions; track opt.value) {
            <label class="flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-all hover:bg-rose-50/50"
              [class]="formRegularity === opt.value ? 'border-rose-300 bg-rose-50' : 'border-gray-200'">
              <input type="radio" name="regularity" [value]="opt.value" [(ngModel)]="formRegularity"
                class="mt-0.5" style="accent-color: #e11d48;">
              <div>
                <span class="text-sm font-medium text-gray-800">{{ opt.label }}</span>
                <p class="text-[11px] text-gray-500">{{ opt.description }}</p>
              </div>
            </label>
          }
        </div>
      </div>

      <!-- Months since last period -->
      @if (formRegularity === 'absent' || formRegularity === 'very_irregular') {
        <div>
          <label class="block text-xs font-medium text-gray-600 mb-1.5">Months since last period</label>
          <input type="number" min="0" [(ngModel)]="formMonthsSincePeriod"
            class="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2"
            style="focus:ring-color: #e11d48;">
        </div>
      }

      <!-- Symptom frequencies -->
      <div class="space-y-4">
        <p class="text-xs font-semibold text-gray-700 uppercase tracking-wide">Symptom Frequency (Past Month)</p>

        <!-- Hot flashes -->
        <div>
          <label class="block text-xs text-gray-600 mb-1.5">Hot flashes</label>
          <div class="flex flex-wrap gap-1.5">
            @for (f of freqOptions; track f.value) {
              <button (click)="formHotFlash = f.value"
                class="px-3 py-1.5 rounded-lg border text-[11px] font-medium transition-all"
                [class]="formHotFlash === f.value ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-gray-200 text-gray-500 hover:border-gray-300'">
                {{ f.label }}
              </button>
            }
          </div>
        </div>

        <!-- Night sweats -->
        <div>
          <label class="block text-xs text-gray-600 mb-1.5">Night sweats</label>
          <div class="flex flex-wrap gap-1.5">
            @for (f of freqOptions; track f.value) {
              <button (click)="formNightSweat = f.value"
                class="px-3 py-1.5 rounded-lg border text-[11px] font-medium transition-all"
                [class]="formNightSweat === f.value ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-gray-200 text-gray-500 hover:border-gray-300'">
                {{ f.label }}
              </button>
            }
          </div>
        </div>

        <!-- Mood changes -->
        <div>
          <label class="block text-xs text-gray-600 mb-1.5">Mood changes / irritability</label>
          <div class="flex flex-wrap gap-1.5">
            @for (f of freqOptions; track f.value) {
              <button (click)="formMoodChange = f.value"
                class="px-3 py-1.5 rounded-lg border text-[11px] font-medium transition-all"
                [class]="formMoodChange === f.value ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-gray-200 text-gray-500 hover:border-gray-300'">
                {{ f.label }}
              </button>
            }
          </div>
        </div>

        <!-- Sleep disruption -->
        <div>
          <label class="block text-xs text-gray-600 mb-1.5">Sleep disruption</label>
          <div class="flex flex-wrap gap-1.5">
            @for (f of freqOptions; track f.value) {
              <button (click)="formSleepDisruption = f.value"
                class="px-3 py-1.5 rounded-lg border text-[11px] font-medium transition-all"
                [class]="formSleepDisruption === f.value ? 'border-rose-300 bg-rose-50 text-rose-700' : 'border-gray-200 text-gray-500 hover:border-gray-300'">
                {{ f.label }}
              </button>
            }
          </div>
        </div>
      </div>

      <!-- Hormone Levels (optional) -->
      <div>
        <button (click)="showHormones = !showHormones" class="flex items-center gap-2 text-xs font-semibold text-gray-700 uppercase tracking-wide">
          <svg class="w-3 h-3 transition-transform" [class.rotate-90]="showHormones" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
          Hormone Levels (Optional)
        </button>
        @if (showHormones) {
          <div class="grid grid-cols-2 gap-3 mt-3">
            <div>
              <label class="block text-[10px] text-gray-500 mb-1">FSH (mIU/mL)</label>
              <input type="number" step="0.1" [(ngModel)]="formFSH" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-rose-400">
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-1">LH (mIU/mL)</label>
              <input type="number" step="0.1" [(ngModel)]="formLH" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-rose-400">
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-1">Estradiol (pg/mL)</label>
              <input type="number" step="0.1" [(ngModel)]="formEstradiol" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-rose-400">
            </div>
            <div>
              <label class="block text-[10px] text-gray-500 mb-1">AMH (ng/mL)</label>
              <input type="number" step="0.01" [(ngModel)]="formAMH" class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-rose-400">
            </div>
          </div>
        }
      </div>

      <!-- Notes -->
      <div>
        <label class="block text-xs font-medium text-gray-600 mb-1.5">Notes</label>
        <textarea [(ngModel)]="formNotes" rows="2" placeholder="Any additional observations..."
          class="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:ring-2 resize-none"
          style="focus:ring-color: #e11d48;">
        </textarea>
      </div>

      <!-- Save -->
      <button (click)="save()" [disabled]="saving()"
        class="w-full py-3 text-white text-sm font-semibold rounded-xl transition-all hover:shadow-lg disabled:opacity-50"
        style="background: linear-gradient(135deg, #e11d48, #be123c);">
        @if (saving()) {
          <span class="flex items-center justify-center gap-2">
            <span class="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></span>
            Saving...
          </span>
        } @else {
          Save Assessment
        }
      </button>

      <!-- Previous Assessment (if exists) -->
      @if (latestAssessment()) {
        <div class="p-4 rounded-xl border" style="background: #fff1f2; border-color: #fecdd3;">
          <p class="text-xs font-semibold text-gray-700 mb-1">Latest Assessment</p>
          <p class="text-xs text-gray-600">
            Date: {{ formatDate(latestAssessment()!.assessment_date) }}
          </p>
          <p class="text-xs text-gray-600">
            Estimated Stage: <strong style="color: #e11d48;">{{ stageLabel(latestAssessment()!.estimated_stage) }}</strong>
          </p>
        </div>
      }
    </div>
  `,
  styles: [`:host { display: block; padding: 24px; max-width: 900px; margin: 0 auto; }`],
})
export class PerimenopauseAssessmentComponent implements OnInit {
  saving = signal(false);
  latestAssessment = signal<PerimenopauseTracking | null>(null);

  // Form
  formDate = new Date().toISOString().split('T')[0];
  formRegularity: CycleRegularity | null = null;
  formMonthsSincePeriod: number | null = null;
  formHotFlash: SymptomFrequency = 'none';
  formNightSweat: SymptomFrequency = 'none';
  formMoodChange: SymptomFrequency = 'none';
  formSleepDisruption: SymptomFrequency = 'none';
  formFSH: number | null = null;
  formLH: number | null = null;
  formEstradiol: number | null = null;
  formAMH: number | null = null;
  formNotes = '';
  showHormones = false;

  // Constants
  regularityOptions = REGULARITY_OPTIONS;
  freqOptions = FREQ_OPTIONS;

  constructor(
    private cycleService: CycleTrackingService,
    private notifications: NotificationService,
    private router: Router,
  ) {}

  async ngOnInit(): Promise<void> {
    try {
      const latest = await this.cycleService.getLatestAssessment();
      this.latestAssessment.set(latest);
    } catch {}
  }

  async save(): Promise<void> {
    this.saving.set(true);
    try {
      await this.cycleService.savePerimenopauseAssessment({
        assessment_date: this.formDate,
        cycle_regularity: this.formRegularity,
        months_since_last_period: this.formMonthsSincePeriod,
        hot_flash_frequency: this.formHotFlash,
        night_sweat_frequency: this.formNightSweat,
        mood_change_frequency: this.formMoodChange,
        sleep_disruption_frequency: this.formSleepDisruption,
        fsh_level: this.formFSH,
        lh_level: this.formLH,
        estradiol_level: this.formEstradiol,
        amh_level: this.formAMH,
        notes: this.formNotes || null,
      });
      this.notifications.success('Assessment saved');
      this.router.navigate(['/womens-health']);
    } catch (err) {
      console.error('[Perimenopause] save error:', err);
      this.notifications.error('Failed to save assessment');
    } finally {
      this.saving.set(false);
    }
  }

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }

  stageLabel(stage?: string | null): string {
    return PERIMENOPAUSE_STAGE_LABELS[stage as PerimenopauseStage] || stage || 'Unknown';
  }
}
