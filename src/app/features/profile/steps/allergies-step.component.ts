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
      <h2 class="text-lg font-semibold font-display mb-1" style="color: var(--hg-text-primary);">Allergies</h2>
      <p class="text-sm mb-6" style="color: var(--hg-text-secondary);">List any known allergies</p>

      @if (allergies.length === 0) {
        <div class="empty-state">
          <svg class="empty-state-icon" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L3.34 16.5c-.77.833.192 2.5 1.732 2.5z"/>
          </svg>
          <p class="empty-state-title">No allergies added</p>
          <p class="empty-state-desc">Click below to add an allergy</p>
        </div>
      }

      <div class="space-y-3">
        @for (allergy of allergies.controls; track allergy; let i = $index) {
          <div class="border border-[var(--hg-border-light)] rounded-lg p-4 relative" [formGroup]="asAllergyGroup(allergy)">
            <button (click)="removeAllergy(i)" type="button"
              class="absolute top-3 right-3 p-1.5 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors" style="color: var(--hg-text-tertiary);">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
              </svg>
            </button>

            <div class="grid grid-cols-1 md:grid-cols-2 gap-4 pr-8">
              <div>
                <label class="form-label text-xs">Allergen</label>
                <app-searchable-select
                  [options]="allergenOptions"
                  [value]="getAllergenName(i)"
                  placeholder="Search or type allergen..."
                  (selected)="onAllergenSelected(i, $event)"
                />
              </div>
              <div>
                <label class="form-label text-xs">Type</label>
                <select formControlName="allergy_type"
                  class="form-select text-sm">
                  <option value="">Select</option>
                  <option value="drug">Drug</option>
                  <option value="food">Food</option>
                  <option value="environmental">Environmental</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label class="form-label text-xs">Severity</label>
                <select formControlName="severity"
                  class="form-select text-sm">
                  <option value="">Select</option>
                  <option value="mild">Mild</option>
                  <option value="moderate">Moderate</option>
                  <option value="severe">Severe</option>
                </select>
              </div>
              <div>
                <label class="form-label text-xs">Reaction Description</label>
                <input formControlName="reaction_description" type="text" placeholder="e.g. Rash, swelling"
                  class="form-input text-sm" />
              </div>
            </div>
          </div>
        }
      </div>

      <button (click)="addAllergy()" type="button"
        class="mt-4 w-full py-2.5 border-2 border-dashed border-[var(--hg-border-light)] rounded-lg text-sm font-medium hover:border-[var(--hg-brand)] transition-colors flex items-center justify-center gap-2" style="color: var(--hg-text-secondary);">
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
