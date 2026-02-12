import { Component, OnInit, output } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ProfileService } from '../../../core/services/profile.service';
import { NotificationService } from '../../../core/services/notification.service';
import { MEDICATION_FREQUENCIES } from '../../../core/constants/conditions';

@Component({
  selector: 'app-medications-step',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div>
      <h2 class="text-lg font-semibold text-gray-900 mb-1">Medicines & Supplements</h2>
      <p class="text-sm text-gray-500 mb-6">List all medicines and supplements you are currently taking</p>

      @if (medications.length === 0) {
        <div class="text-center py-10 bg-gray-50 rounded-lg border-2 border-dashed border-gray-200">
          <svg class="w-10 h-10 text-gray-300 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 3v2m6-2v2M9 19v2m6-2v2M5 9H3m2 6H3m18-6h-2m2 6h-2M7 19h10a2 2 0 002-2V7a2 2 0 00-2-2H7a2 2 0 00-2 2v10a2 2 0 002 2zM9 9h6v6H9V9z"/>
          </svg>
          <p class="text-sm text-gray-400">No medicines or supplements added</p>
          <p class="text-xs text-gray-400 mt-1">Click the button below to add one</p>
        </div>
      }

      <div class="space-y-3">
        @for (med of medications.controls; track med; let i = $index) {
          <div class="border border-gray-200 rounded-lg p-4 relative" [formGroup]="asMedGroup(med)">
            <button (click)="removeMedication(i)" type="button"
              class="absolute top-3 right-3 p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
              </svg>
            </button>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pr-8">
              <div>
                <label class="block text-xs font-medium text-gray-500 mb-1">Medicine / Supplement Name</label>
                <input formControlName="medicine_name" type="text" placeholder="e.g. Metformin 500mg, Vitamin D3"
                  class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none" />
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-500 mb-1">Dosage</label>
                <input formControlName="dosage" type="text" placeholder="e.g. 500mg"
                  class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none" />
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-500 mb-1">Frequency</label>
                <select formControlName="frequency"
                  class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none bg-white">
                  <option value="">Select</option>
                  @for (f of frequencies; track f) { <option [value]="f">{{ f }}</option> }
                </select>
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-500 mb-1">Purpose / For</label>
                <input formControlName="purpose" type="text" placeholder="e.g. Type 2 Diabetes, Bone Health"
                  class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none" />
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-500 mb-1">Started Date</label>
                <input formControlName="started_date" type="date"
                  class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none" />
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-500 mb-1">Prescribed by Doctor?</label>
                <select formControlName="prescribed_by_doctor"
                  class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none bg-white">
                  <option [ngValue]="null">Select</option>
                  <option [ngValue]="true">Yes</option>
                  <option [ngValue]="false">No (Self-medication / Supplement)</option>
                </select>
              </div>
            </div>
          </div>
        }
      </div>

      <button (click)="addMedication()" type="button"
        class="mt-4 w-full py-2.5 border-2 border-dashed border-gray-300 rounded-lg text-sm font-medium text-gray-500 hover:border-primary-400 hover:text-primary-600 transition-colors flex items-center justify-center gap-2">
        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/>
        </svg>
        Add Medicine / Supplement
      </button>

      <div class="mt-4 p-3 bg-blue-50 border border-blue-200 rounded-lg">
        <p class="text-xs text-blue-700">
          For detailed medication tracking with interaction checking, scheduling, and more — visit the
          <a href="/medications" class="font-semibold underline hover:text-blue-900">Medications & Supplements</a> module.
        </p>
      </div>
    </div>
  `,
})
export class MedicationsStepComponent implements OnInit {
  saved = output();

  form!: FormGroup;
  frequencies = MEDICATION_FREQUENCIES;
  private loaded = false;

  get medications(): FormArray {
    return this.form.get('medications') as FormArray;
  }

  constructor(
    private fb: FormBuilder,
    private profileService: ProfileService,
    private notifications: NotificationService,
  ) {}

  ngOnInit() {
    this.form = this.fb.group({
      medications: this.fb.array([]),
    });

    this.form.valueChanges.subscribe(() => {
      if (this.loaded) this.autoSave();
    });

    this.loadData();
  }

  asMedGroup(control: any): FormGroup {
    return control as FormGroup;
  }

  private createMedGroup(data?: any): FormGroup {
    return this.fb.group({
      medicine_name: [data?.medicine_name ?? ''],
      dosage: [data?.dosage ?? ''],
      frequency: [data?.frequency ?? ''],
      purpose: [data?.purpose ?? ''],
      started_date: [data?.started_date ?? ''],
      prescribed_by_doctor: [data?.prescribed_by_doctor ?? null],
    });
  }

  private async loadData() {
    try {
      const meds = await this.profileService.loadMedications();
      for (const m of meds) {
        this.medications.push(this.createMedGroup(m));
      }
    } catch (err) {
      console.error('[MedicationsStep] loadData error:', err);
      this.notifications.error('Failed to load medicines');
    } finally {
      this.loaded = true;
    }
  }

  addMedication() {
    this.medications.push(this.createMedGroup());
  }

  removeMedication(index: number) {
    this.medications.removeAt(index);
    this.autoSave();
  }

  private saveTimeout: any;
  private autoSave() {
    clearTimeout(this.saveTimeout);
    this.saveTimeout = setTimeout(() => this.save(), 800);
  }

  async save() {
    try {
      const meds = this.medications.value
        .filter((m: any) => m.medicine_name?.trim())
        .map((m: any) => ({
          medicine_name: m.medicine_name.trim(),
          dosage: m.dosage?.trim() || null,
          frequency: m.frequency || null,
          purpose: m.purpose?.trim() || null,
          started_date: m.started_date || null,
          prescribed_by_doctor: m.prescribed_by_doctor,
        }));
      await this.profileService.saveMedications(meds);
      this.saved.emit();
    } catch (err) {
      console.error('[MedicationsStep] save error:', err);
      this.notifications.error('Failed to save medicines');
    }
  }
}
