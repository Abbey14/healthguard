import { Component, OnInit, output } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ProfileService } from '../../../core/services/profile.service';
import { NotificationService } from '../../../core/services/notification.service';

@Component({
  selector: 'app-womens-health-step',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div>
      <h2 class="text-lg font-semibold text-gray-900 mb-1">Women's Health</h2>
      <p class="text-sm text-gray-500 mb-6">Reproductive and gynecological health information</p>

      <form [formGroup]="form" class="space-y-6">
        <!-- Menstrual History -->
        <div class="space-y-4">
          <h3 class="text-sm font-semibold text-gray-800 uppercase tracking-wide">Menstrual History</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Regular Cycles?</label>
              <div class="flex items-center gap-4 mt-2">
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="radio" formControlName="menstrual_regular" [value]="true"
                    class="text-primary-600 focus:ring-primary-500" />
                  <span class="text-sm text-gray-700">Yes</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="radio" formControlName="menstrual_regular" [value]="false"
                    class="text-primary-600 focus:ring-primary-500" />
                  <span class="text-sm text-gray-700">No</span>
                </label>
              </div>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Cycle Length (days)</label>
              <input formControlName="cycle_length_days" type="number" placeholder="e.g. 28"
                class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none text-sm" />
            </div>
          </div>
        </div>

        <hr class="border-gray-100" />

        <!-- Pregnancy -->
        <div class="space-y-4">
          <h3 class="text-sm font-semibold text-gray-800 uppercase tracking-wide">Pregnancy</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Number of Pregnancies</label>
              <input formControlName="pregnancies_count" type="number" min="0"
                class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none text-sm" />
            </div>
          </div>
        </div>

        <hr class="border-gray-100" />

        <!-- Conditions & Menopause -->
        <div class="space-y-4">
          <h3 class="text-sm font-semibold text-gray-800 uppercase tracking-wide">Conditions & Menopause</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">PCOD Diagnosed?</label>
              <div class="flex items-center gap-4 mt-2">
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="radio" formControlName="pcod_diagnosed" [value]="true"
                    class="text-primary-600 focus:ring-primary-500" />
                  <span class="text-sm text-gray-700">Yes</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="radio" formControlName="pcod_diagnosed" [value]="false"
                    class="text-primary-600 focus:ring-primary-500" />
                  <span class="text-sm text-gray-700">No</span>
                </label>
              </div>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Menopause Status</label>
              <select formControlName="menopause_status"
                class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none bg-white text-sm">
                <option value="">Select</option>
                <option value="pre">Pre-menopausal</option>
                <option value="peri">Peri-menopausal</option>
                <option value="post">Post-menopausal</option>
                <option value="not_applicable">Not Applicable</option>
              </select>
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Contraceptive Use</label>
              <input formControlName="contraceptive_use" type="text" placeholder="e.g. Oral pills, IUD, None"
                class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none text-sm" />
            </div>
          </div>
        </div>

        <hr class="border-gray-100" />

        <!-- Additional Notes -->
        <div class="space-y-4">
          <h3 class="text-sm font-semibold text-gray-800 uppercase tracking-wide">Additional Notes</h3>
          <div>
            <textarea formControlName="notes" rows="3" placeholder="Any additional information..."
              class="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none text-sm resize-none"></textarea>
          </div>
        </div>
      </form>
    </div>
  `,
})
export class WomensHealthStepComponent implements OnInit {
  saved = output();

  form!: FormGroup;
  private loaded = false;

  constructor(
    private fb: FormBuilder,
    private profileService: ProfileService,
    private notifications: NotificationService,
  ) {}

  ngOnInit() {
    this.form = this.fb.group({
      menstrual_regular: [null],
      cycle_length_days: [null],
      pregnancies_count: [0],
      pcod_diagnosed: [null],
      menopause_status: [''],
      contraceptive_use: [''],
      notes: [''],
    });

    this.form.valueChanges.subscribe(() => {
      if (this.loaded) this.autoSave();
    });

    this.loadData();
  }

  private async loadData() {
    try {
      const data = await this.profileService.loadWomensHealth();
      if (data) {
        this.form.patchValue({
          menstrual_regular: data.menstrual_regular ?? null,
          cycle_length_days: data.cycle_length_days ?? null,
          pregnancies_count: data.pregnancies_count ?? 0,
          pcod_diagnosed: data.pcod_diagnosed ?? null,
          menopause_status: data.menopause_status ?? '',
          contraceptive_use: data.contraceptive_use ?? '',
          notes: data.notes ?? '',
        }, { emitEvent: false });
      }
    } catch {
      this.notifications.error("Failed to load women's health data");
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
      const cleaned: any = {};
      for (const key of Object.keys(values)) {
        cleaned[key] = values[key] === '' ? null : values[key];
      }
      await this.profileService.saveWomensHealth(cleaned);
      this.saved.emit();
    } catch {
      this.notifications.error("Failed to save women's health data");
    }
  }
}
