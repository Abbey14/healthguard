import { Component, OnInit, output, signal, computed } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ProfileService } from '../../../core/services/profile.service';
import { NotificationService } from '../../../core/services/notification.service';
import { BLOOD_TYPES } from '../../../core/constants/conditions';

@Component({
  selector: 'app-basic-info-step',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div>
      <h2 class="text-lg font-semibold text-gray-900 mb-1">Basic Information</h2>
      <p class="text-sm text-gray-500 mb-6">Your personal and physical details</p>

      <form [formGroup]="form" class="space-y-5">
        <!-- Full Name -->
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Full Name</label>
          <input formControlName="full_name" type="text" placeholder="e.g. Abhishek Garg"
            class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-colors" />
        </div>

        <!-- DOB & Sex -->
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Date of Birth</label>
            <input formControlName="date_of_birth" type="date"
              class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-colors" />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Sex</label>
            <select formControlName="sex"
              class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-colors bg-white">
              <option value="">Select</option>
              <option value="male">Male</option>
              <option value="female">Female</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>

        <!-- Blood Type -->
        <div>
          <label class="block text-sm font-medium text-gray-700 mb-1">Blood Type</label>
          <select formControlName="blood_type"
            class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-colors bg-white">
            <option value="">Select</option>
            @for (bt of bloodTypes; track bt) {
              <option [value]="bt">{{ bt === 'unknown' ? 'Unknown' : bt }}</option>
            }
          </select>
        </div>

        <!-- Height, Weight, Waist -->
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Height (cm)</label>
            <input formControlName="height_cm" type="number" placeholder="e.g. 170"
              class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-colors" />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Weight (kg)</label>
            <input formControlName="weight_kg" type="number" placeholder="e.g. 72"
              class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-colors" />
          </div>
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Waist Circumference (cm)</label>
            <input formControlName="waist_circumference_cm" type="number" placeholder="e.g. 85"
              class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none transition-colors" />
          </div>
        </div>

        <!-- BMI Display -->
        @if (bmiValue() !== null) {
          <div class="rounded-lg p-4 border" [class]="bmiContainerClass()">
            <div class="flex items-center justify-between">
              <div>
                <span class="text-sm font-medium">BMI</span>
                <span class="text-2xl font-bold ml-3">{{ bmiValue()?.toFixed(1) }}</span>
              </div>
              <span class="text-sm font-semibold px-3 py-1 rounded-full" [class]="bmiBadgeClass()">
                {{ bmiCategory() }}
              </span>
            </div>
          </div>
        }
      </form>
    </div>
  `,
})
export class BasicInfoStepComponent implements OnInit {
  saved = output();
  sexChanged = output<string>();

  form!: FormGroup;
  bloodTypes = BLOOD_TYPES;
  private loaded = false;

  // Signals to drive reactive BMI
  heightSignal = signal<number | null>(null);
  weightSignal = signal<number | null>(null);
  dbBmi = signal<number | null>(null);

  bmiValue = computed(() => {
    const h = this.heightSignal();
    const w = this.weightSignal();
    if (h && w && h > 0) {
      const hm = h / 100;
      return w / (hm * hm);
    }
    return this.dbBmi();
  });

  bmiCategory = computed(() => {
    const bmi = this.bmiValue();
    if (bmi === null) return '';
    if (bmi < 18.5) return 'Underweight';
    if (bmi < 25) return 'Normal';
    if (bmi < 30) return 'Overweight';
    return 'Obese';
  });

  bmiContainerClass = computed(() => {
    const cat = this.bmiCategory();
    switch (cat) {
      case 'Underweight': return 'bg-amber-50 border-amber-200';
      case 'Normal': return 'bg-green-50 border-green-200';
      case 'Overweight': return 'bg-amber-50 border-amber-200';
      case 'Obese': return 'bg-red-50 border-red-200';
      default: return 'bg-gray-50 border-gray-200';
    }
  });

  bmiBadgeClass = computed(() => {
    const cat = this.bmiCategory();
    switch (cat) {
      case 'Underweight': return 'bg-amber-100 text-amber-700';
      case 'Normal': return 'bg-green-100 text-green-700';
      case 'Overweight': return 'bg-amber-100 text-amber-700';
      case 'Obese': return 'bg-red-100 text-red-700';
      default: return 'bg-gray-100 text-gray-700';
    }
  });

  constructor(
    private fb: FormBuilder,
    private profileService: ProfileService,
    private notifications: NotificationService,
  ) {}

  ngOnInit() {
    this.form = this.fb.group({
      full_name: [''],
      date_of_birth: [''],
      sex: [''],
      blood_type: [''],
      height_cm: [null],
      weight_kg: [null],
      waist_circumference_cm: [null],
    });

    // Subscribe to height/weight changes for live BMI
    this.form.get('height_cm')!.valueChanges.subscribe((v) => this.heightSignal.set(v));
    this.form.get('weight_kg')!.valueChanges.subscribe((v) => this.weightSignal.set(v));

    // Emit sex changes to parent
    this.form.get('sex')!.valueChanges.subscribe((v) => {
      if (this.loaded) this.sexChanged.emit(v);
    });

    // Auto-save on blur/change
    this.form.valueChanges.subscribe(() => {
      if (this.loaded) this.autoSave();
    });

    this.loadData();
  }

  private async loadData() {
    try {
      const profile = await this.profileService.loadProfile();
      if (profile) {
        this.form.patchValue({
          full_name: profile.full_name ?? '',
          date_of_birth: profile.date_of_birth ?? '',
          sex: profile.sex ?? '',
          blood_type: profile.blood_type ?? '',
          height_cm: profile.height_cm ?? null,
          weight_kg: profile.weight_kg ?? null,
          waist_circumference_cm: profile.waist_circumference_cm ?? null,
        }, { emitEvent: false });
        this.heightSignal.set(profile.height_cm ?? null);
        this.weightSignal.set(profile.weight_kg ?? null);
        this.dbBmi.set(profile.bmi ?? null);
        this.sexChanged.emit(profile.sex ?? '');
      }
    } catch {
      this.notifications.error('Failed to load basic info');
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
      // Do NOT send bmi — it's a GENERATED column in the DB
      const result = await this.profileService.saveProfile(values);
      if (result) {
        // Update DB BMI from the returned row
        if (result.bmi != null) {
          this.dbBmi.set(result.bmi);
        }
        this.saved.emit();
      }
      // If result is null, the save was skipped (missing required fields) — no error needed
    } catch (err) {
      console.error('[BasicInfoStep] save error:', err);
      this.notifications.error('Failed to save basic info');
    }
  }
}
