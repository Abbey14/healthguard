import { Component, OnInit, output } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ProfileService } from '../../../core/services/profile.service';
import { NotificationService } from '../../../core/services/notification.service';
import { EXERCISE_TYPES } from '../../../core/constants/conditions';

@Component({
  selector: 'app-lifestyle-step',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div>
      <h2 class="text-lg font-semibold font-display mb-1" style="color: var(--hg-text-primary);">Lifestyle Assessment</h2>
      <p class="text-sm mb-6" style="color: var(--hg-text-secondary);">Your daily habits and lifestyle factors</p>

      <form [formGroup]="form" class="space-y-6">
        <!-- Diet -->
        <div class="space-y-4">
          <h3 class="text-sm font-semibold uppercase tracking-wide" style="color: var(--hg-text-primary);">Diet</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="form-label">Diet Type</label>
              <select formControlName="diet_type"
                class="form-select text-sm">
                <option value="">Select</option>
                <option value="vegetarian">Vegetarian</option>
                <option value="eggetarian">Eggetarian</option>
                <option value="non_vegetarian">Non-Vegetarian</option>
                <option value="vegan">Vegan</option>
              </select>
            </div>
            <div>
              <label class="form-label">Meals Per Day</label>
              <select formControlName="meals_per_day"
                class="form-select text-sm">
                <option [ngValue]="null">Select</option>
                @for (n of [1,2,3,4,5,6]; track n) { <option [ngValue]="n">{{ n }}</option> }
              </select>
            </div>
            <div>
              <label class="form-label">Water (glasses/day)</label>
              <input formControlName="water_glasses_per_day" type="number" placeholder="e.g. 8"
                class="form-input text-sm" />
            </div>
          </div>
        </div>

        <hr class="border-[var(--hg-border-light)]" />

        <!-- Smoking, Alcohol, Tobacco -->
        <div class="space-y-4">
          <h3 class="text-sm font-semibold uppercase tracking-wide" style="color: var(--hg-text-primary);">Habits</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="form-label">Smoking</label>
              <select formControlName="smoking_status"
                class="form-select text-sm">
                <option value="">Select</option>
                <option value="never">Never</option>
                <option value="former">Former Smoker</option>
                <option value="current">Current Smoker</option>
              </select>
            </div>
            @if (form.get('smoking_status')?.value === 'current') {
              <div>
                <label class="form-label">Smoking Quantity</label>
                <input formControlName="smoking_quantity" type="text" placeholder="e.g. 5 cigarettes/day"
                  class="form-input text-sm" />
              </div>
            }
            <div>
              <label class="form-label">Alcohol</label>
              <select formControlName="alcohol_status"
                class="form-select text-sm">
                <option value="">Select</option>
                <option value="never">Never</option>
                <option value="occasional">Occasional</option>
                <option value="regular">Regular</option>
              </select>
            </div>
            @if (form.get('alcohol_status')?.value && form.get('alcohol_status')?.value !== 'never') {
              <div>
                <label class="form-label">Alcohol Frequency</label>
                <input formControlName="alcohol_frequency" type="text" placeholder="e.g. 2-3 times/week"
                  class="form-input text-sm" />
              </div>
            }
            <div>
              <label class="form-label">Tobacco Chewing</label>
              <select formControlName="tobacco_chewing"
                class="form-select text-sm">
                <option [ngValue]="null">Select</option>
                <option [ngValue]="false">No</option>
                <option [ngValue]="true">Yes</option>
              </select>
            </div>
          </div>
        </div>

        <hr class="border-[var(--hg-border-light)]" />

        <!-- Exercise -->
        <div class="space-y-4">
          <h3 class="text-sm font-semibold uppercase tracking-wide" style="color: var(--hg-text-primary);">Exercise</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="form-label">Frequency</label>
              <input formControlName="exercise_frequency" type="text" placeholder="e.g. 3-4 times/week"
                class="form-input text-sm" />
            </div>
            <div>
              <label class="form-label">Type of Exercise</label>
              <select formControlName="exercise_type"
                class="form-select text-sm">
                <option value="">Select</option>
                @for (e of exerciseTypes; track e) { <option [value]="e">{{ e }}</option> }
              </select>
            </div>
            <div>
              <label class="form-label">Duration (minutes/session)</label>
              <input formControlName="exercise_duration_minutes" type="number" placeholder="e.g. 45"
                class="form-input text-sm" />
            </div>
          </div>
        </div>

        <hr class="border-[var(--hg-border-light)]" />

        <!-- Sleep & Stress -->
        <div class="space-y-4">
          <h3 class="text-sm font-semibold uppercase tracking-wide" style="color: var(--hg-text-primary);">Sleep & Stress</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="form-label">Avg Sleep Hours</label>
              <input formControlName="sleep_hours_avg" type="number" step="0.5" placeholder="e.g. 7"
                class="form-input text-sm" />
            </div>
            <div>
              <label class="form-label">Sleep Quality</label>
              <select formControlName="sleep_quality"
                class="form-select text-sm">
                <option [ngValue]="null">Select</option>
                <option [ngValue]="1">1 - Very Poor</option>
                <option [ngValue]="2">2 - Poor</option>
                <option [ngValue]="3">3 - Average</option>
                <option [ngValue]="4">4 - Good</option>
                <option [ngValue]="5">5 - Excellent</option>
              </select>
            </div>
            <div>
              <label class="form-label">Stress Level</label>
              <select formControlName="stress_level"
                class="form-select text-sm">
                <option [ngValue]="null">Select</option>
                <option [ngValue]="1">1 - Very Low</option>
                <option [ngValue]="2">2 - Low</option>
                <option [ngValue]="3">3 - Moderate</option>
                <option [ngValue]="4">4 - High</option>
                <option [ngValue]="5">5 - Very High</option>
              </select>
            </div>
          </div>
        </div>

        <hr class="border-[var(--hg-border-light)]" />

        <!-- Occupation & Screen Time -->
        <div class="space-y-4">
          <h3 class="text-sm font-semibold uppercase tracking-wide" style="color: var(--hg-text-primary);">Work</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="form-label">Occupation Type</label>
              <select formControlName="occupation_type"
                class="form-select text-sm">
                <option value="">Select</option>
                <option value="sedentary">Sedentary / Desk / Office</option>
                <option value="moderate">Moderate Activity</option>
                <option value="active">Active / Physical Labor</option>
              </select>
            </div>
            <div>
              <label class="form-label">Screen Time (hours/day)</label>
              <input formControlName="screen_time_hours" type="number" step="0.5" placeholder="e.g. 8"
                class="form-input text-sm" />
            </div>
          </div>
        </div>
      </form>
    </div>
  `,
})
export class LifestyleStepComponent implements OnInit {
  saved = output();

  form!: FormGroup;
  exerciseTypes = EXERCISE_TYPES;
  private loaded = false;

  constructor(
    private fb: FormBuilder,
    private profileService: ProfileService,
    private notifications: NotificationService,
  ) {}

  ngOnInit() {
    this.form = this.fb.group({
      diet_type: [''],
      meals_per_day: [null],
      water_glasses_per_day: [null],
      smoking_status: [''],
      smoking_quantity: [''],
      alcohol_status: [''],
      alcohol_frequency: [''],
      tobacco_chewing: [null],
      exercise_frequency: [''],
      exercise_type: [''],
      exercise_duration_minutes: [null],
      sleep_hours_avg: [null],
      sleep_quality: [null],
      stress_level: [null],
      occupation_type: [''],
      screen_time_hours: [null],
    });

    this.form.valueChanges.subscribe(() => {
      if (this.loaded) this.autoSave();
    });

    this.loadData();
  }

  private async loadData() {
    try {
      const data = await this.profileService.loadLifestyle();
      if (data) {
        this.form.patchValue({
          diet_type: data.diet_type ?? '',
          meals_per_day: data.meals_per_day ?? null,
          water_glasses_per_day: data.water_glasses_per_day ?? null,
          smoking_status: data.smoking_status ?? '',
          smoking_quantity: data.smoking_quantity ?? '',
          alcohol_status: data.alcohol_status ?? '',
          alcohol_frequency: data.alcohol_frequency ?? '',
          tobacco_chewing: data.tobacco_chewing ?? null,
          exercise_frequency: data.exercise_frequency ?? '',
          exercise_type: data.exercise_type ?? '',
          exercise_duration_minutes: data.exercise_duration_minutes ?? null,
          sleep_hours_avg: data.sleep_hours_avg ?? null,
          sleep_quality: data.sleep_quality ?? null,
          stress_level: data.stress_level ?? null,
          occupation_type: data.occupation_type ?? '',
          screen_time_hours: data.screen_time_hours ?? null,
        }, { emitEvent: false });
      }
    } catch {
      this.notifications.error('Failed to load lifestyle data');
    } finally {
      this.loaded = true;
    }
  }

  private saveTimeout: any;
  private autoSave() {
    clearTimeout(this.saveTimeout);
    this.saveTimeout = setTimeout(() => this.save(), 800);
  }

  async save() {
    try {
      const values = this.form.value;
      // Clean empty strings to nulls
      const cleaned: any = {};
      for (const key of Object.keys(values)) {
        cleaned[key] = values[key] === '' ? null : values[key];
      }
      await this.profileService.saveLifestyle(cleaned);
      this.saved.emit();
    } catch {
      this.notifications.error('Failed to save lifestyle data');
    }
  }
}
