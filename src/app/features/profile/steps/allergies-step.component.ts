import { Component, OnInit, output } from '@angular/core';
import { FormArray, FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ProfileService } from '../../../core/services/profile.service';
import { NotificationService } from '../../../core/services/notification.service';
import { SearchableSelectComponent } from '../../../shared/components/searchable-select/searchable-select.component';
import { ALL_ALLERGENS, suggestAllergenType } from '../../../core/data/common-health-options';

@Component({
  selector: 'app-allergies-step',
  standalone: true,
  imports: [ReactiveFormsModule, SearchableSelectComponent],
  template: `
    <div>
      <h2 class="text-lg font-semibold text-gray-900 mb-1">Allergies</h2>
      <p class="text-sm text-gray-500 mb-6">List any known allergies</p>

      @if (allergies.length === 0) {
        <div class="text-center py-10 bg-gray-50 rounded-lg border-2 border-dashed border-gray-200">
          <svg class="w-10 h-10 text-gray-300 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z"/>
          </svg>
          <p class="text-sm text-gray-400">No allergies added</p>
          <p class="text-xs text-gray-400 mt-1">Click below to add an allergy</p>
        </div>
      }

      <div class="space-y-3">
        @for (allergy of allergies.controls; track allergy; let i = $index) {
          <div class="border border-gray-200 rounded-lg p-4 relative" [formGroup]="asAllergyGroup(allergy)">
            <button (click)="removeAllergy(i)" type="button"
              class="absolute top-3 right-3 p-1.5 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
              </svg>
            </button>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pr-8">
              <div>
                <label class="block text-xs font-medium text-gray-500 mb-1">Allergen</label>
                <app-searchable-select
                  [options]="allergenOptions"
                  [value]="getAllergenName(i)"
                  placeholder="Search or type allergen..."
                  (selected)="onAllergenSelected(i, $event)"
                />
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-500 mb-1">Type</label>
                <select formControlName="allergy_type"
                  class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none bg-white">
                  <option value="">Select</option>
                  <option value="drug">Drug</option>
                  <option value="food">Food</option>
                  <option value="environmental">Environmental</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-500 mb-1">Severity</label>
                <select formControlName="severity"
                  class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none bg-white">
                  <option value="">Select</option>
                  <option value="mild">Mild</option>
                  <option value="moderate">Moderate</option>
                  <option value="severe">Severe</option>
                </select>
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-500 mb-1">Reaction Description</label>
                <input formControlName="reaction_description" type="text" placeholder="e.g. Rash, swelling"
                  class="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none" />
              </div>
            </div>
          </div>
        }
      </div>

      <button (click)="addAllergy()" type="button"
        class="mt-4 w-full py-2.5 border-2 border-dashed border-gray-300 rounded-lg text-sm font-medium text-gray-500 hover:border-primary-400 hover:text-primary-600 transition-colors flex items-center justify-center gap-2">
        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/>
        </svg>
        Add Allergy
      </button>
    </div>
  `,
})
export class AllergiesStepComponent implements OnInit {
  saved = output();

  form!: FormGroup;
  allergenOptions = ALL_ALLERGENS;
  private loaded = false;

  get allergies(): FormArray {
    return this.form.get('allergies') as FormArray;
  }

  constructor(
    private fb: FormBuilder,
    private profileService: ProfileService,
    private notifications: NotificationService,
  ) {}

  ngOnInit() {
    this.form = this.fb.group({
      allergies: this.fb.array([]),
    });

    this.form.valueChanges.subscribe(() => {
      if (this.loaded) this.autoSave();
    });

    this.loadData();
  }

  asAllergyGroup(control: any): FormGroup {
    return control as FormGroup;
  }

  getAllergenName(index: number): string {
    return this.allergies.at(index)?.get('allergen')?.value || '';
  }

  onAllergenSelected(index: number, value: string) {
    const group = this.allergies.at(index);
    group.get('allergen')?.setValue(value);
    // Auto-suggest type based on selected allergen
    const currentType = group.get('allergy_type')?.value;
    if (!currentType) {
      const suggested = suggestAllergenType(value);
      if (suggested) {
        group.get('allergy_type')?.setValue(suggested);
      }
    }
  }

  private createAllergyGroup(data?: any): FormGroup {
    return this.fb.group({
      allergen: [data?.allergen ?? ''],
      allergy_type: [data?.allergy_type ?? ''],
      severity: [data?.severity ?? ''],
      reaction_description: [data?.reaction_description ?? ''],
    });
  }

  private async loadData() {
    try {
      const allergies = await this.profileService.loadAllergies();
      for (const a of allergies) {
        this.allergies.push(this.createAllergyGroup(a));
      }
    } catch {
      this.notifications.error('Failed to load allergies');
    } finally {
      this.loaded = true;
    }
  }

  addAllergy() {
    this.allergies.push(this.createAllergyGroup());
  }

  removeAllergy(index: number) {
    this.allergies.removeAt(index);
    this.autoSave();
  }

  private saveTimeout: any;
  private autoSave() {
    clearTimeout(this.saveTimeout);
    this.saveTimeout = setTimeout(() => this.save(), 800);
  }

  async save() {
    try {
      const allergies = this.allergies.value
        .filter((a: any) => a.allergen?.trim())
        .map((a: any) => ({
          allergen: a.allergen.trim(),
          allergy_type: a.allergy_type || null,
          severity: a.severity || null,
          reaction_description: a.reaction_description?.trim() || null,
        }));
      await this.profileService.saveAllergies(allergies);
      this.saved.emit();
    } catch (err) {
      console.error('[AllergiesStep] save error:', err);
      this.notifications.error('Failed to save allergies');
    }
  }
}
