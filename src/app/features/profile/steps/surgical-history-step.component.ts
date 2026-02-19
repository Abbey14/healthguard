import { Component, OnInit, output, signal } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ProfileService } from '../../../core/services/profile.service';
import { NotificationService } from '../../../core/services/notification.service';
import { SearchableSelectComponent } from '../../../shared/components/searchable-select/searchable-select.component';
import { COMMON_SURGERIES } from '../../../core/data/common-health-options';

@Component({
  selector: 'app-surgical-history-step',
  standalone: true,
  imports: [ReactiveFormsModule, SearchableSelectComponent],
  template: `
    <div>
      <h2 class="text-lg font-semibold text-gray-900 mb-1">Surgical History</h2>
      <p class="text-sm text-gray-500 mb-6">List any surgeries or procedures you've had</p>

      @if (surgeries.length === 0) {
        <div class="text-center py-10 bg-gray-50 rounded-lg border-2 border-dashed border-gray-200">
          <svg class="w-10 h-10 text-gray-300 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
            <path stroke-linecap="round" stroke-linejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"/>
          </svg>
          <p class="text-sm text-gray-400">No surgeries added</p>
        </div>
      }

      <div class="space-y-3">
        @for (surgery of surgeries.controls; track surgery; let i = $index) {
          <div class="border border-gray-200 rounded-lg p-4 relative group" [formGroup]="asSurgeryGroup(surgery)">
            <button (click)="removeSurgery(i)" type="button"
              class="absolute top-3 right-3 p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
              </svg>
            </button>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pr-8">
              <div>
                <label class="block text-xs font-medium text-gray-500 mb-1">Surgery / Procedure Name</label>
                <app-searchable-select
                  [options]="surgeryOptions"
                  [value]="getSurgeryName(i)"
                  placeholder="Search or type surgery name..."
                  (selected)="onSurgerySelected(i, $event)"
                />
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-500 mb-1">Year</label>
                <input formControlName="year" type="number" placeholder="e.g. 2019"
                  class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none" />
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-500 mb-1">Had Complications?</label>
                <select formControlName="had_complications"
                  class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none bg-white">
                  <option [ngValue]="null">Select</option>
                  <option [ngValue]="true">Yes</option>
                  <option [ngValue]="false">No</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-500 mb-1">Complication Details</label>
                <input formControlName="complication_details" type="text" placeholder="Any details..."
                  class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none" />
              </div>
            </div>
          </div>
        }
      </div>

      <button (click)="addSurgery()" type="button"
        class="mt-4 w-full py-2.5 border-2 border-dashed border-gray-300 rounded-lg text-sm font-medium text-gray-500 hover:border-primary-400 hover:text-primary-600 transition-colors flex items-center justify-center gap-2">
        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/>
        </svg>
        Add Surgery
      </button>
    </div>
  `,
})
export class SurgicalHistoryStepComponent implements OnInit {
  saved = output();

  form!: FormGroup;
  surgeryOptions = COMMON_SURGERIES;
  private loaded = false;

  get surgeries(): FormArray {
    return this.form.get('surgeries') as FormArray;
  }

  constructor(
    private fb: FormBuilder,
    private profileService: ProfileService,
    private notifications: NotificationService,
  ) {}

  ngOnInit() {
    this.form = this.fb.group({
      surgeries: this.fb.array([]),
    });

    this.form.valueChanges.subscribe(() => {
      if (this.loaded) this.autoSave();
    });

    this.loadData();
  }

  asSurgeryGroup(control: any): FormGroup {
    return control as FormGroup;
  }

  getSurgeryName(index: number): string {
    return this.surgeries.at(index)?.get('surgery_name')?.value || '';
  }

  onSurgerySelected(index: number, value: string) {
    this.surgeries.at(index).get('surgery_name')?.setValue(value);
  }

  private createSurgeryGroup(data?: any): FormGroup {
    return this.fb.group({
      surgery_name: [data?.surgery_name ?? ''],
      year: [data?.year ?? null],
      had_complications: [data?.had_complications ?? null],
      complication_details: [data?.complication_details ?? ''],
    });
  }

  private async loadData() {
    try {
      const surgeries = await this.profileService.loadSurgeries();
      for (const s of surgeries) {
        this.surgeries.push(this.createSurgeryGroup(s));
      }
    } catch {
      this.notifications.error('Failed to load surgical history');
    } finally {
      this.loaded = true;
    }
  }

  addSurgery() {
    this.surgeries.push(this.createSurgeryGroup());
  }

  removeSurgery(index: number) {
    this.surgeries.removeAt(index);
    this.autoSave();
  }

  private saveTimeout: any;
  private autoSave() {
    clearTimeout(this.saveTimeout);
    this.saveTimeout = setTimeout(() => this.save(), 800);
  }

  async save() {
    try {
      const surgeries = this.surgeries.value
        .filter((s: any) => s.surgery_name?.trim())
        .map((s: any) => ({
          surgery_name: s.surgery_name.trim(),
          year: s.year || null,
          had_complications: s.had_complications ?? false,
          complication_details: s.complication_details?.trim() || null,
        }));
      await this.profileService.saveSurgeries(surgeries);
      this.saved.emit();
    } catch (err) {
      console.error('[SurgicalHistoryStep] save error:', err);
      this.notifications.error('Failed to save surgical history');
    }
  }
}
