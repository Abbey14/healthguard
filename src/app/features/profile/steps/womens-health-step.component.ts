import { Component, OnInit, output, signal } from '@angular/core';
import { FormBuilder, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ProfileService } from '../../../core/services/profile.service';
import { NotificationService } from '../../../core/services/notification.service';
import { CycleTrackingService } from '../../../core/services/cycle-tracking.service';

@Component({
  selector: 'app-womens-health-step',
  standalone: true,
  imports: [ReactiveFormsModule],
  template: `
    <div>
      <h2 class="text-lg font-semibold font-display mb-1" style="color: var(--hg-text-primary);">Women's Health</h2>
      <p class="text-sm mb-6" style="color: var(--hg-text-secondary);">Reproductive and gynecological health information</p>

      <!-- Cycle Tracking Toggle -->
      <div class="mb-6 border rounded-lg p-4" [class]="cycleTrackingEnabled() ? 'border-rose-200 bg-rose-50' : 'border-[var(--hg-border-light)] bg-[var(--hg-bg-tertiary)]'">
        <div class="flex items-center justify-between">
          <div class="flex items-start gap-3">
            <span class="text-xl mt-0.5">&#x1F338;</span>
            <div>
              <h3 class="text-sm font-semibold" style="color: var(--hg-text-primary);">Enable Cycle Tracking</h3>
              <p class="text-xs mt-0.5" style="color: var(--hg-text-secondary);">Track menstrual cycles, symptoms, and hormonal health</p>
            </div>
          </div>
          <button type="button" (click)="toggleCycleTracking()"
            [class]="cycleTrackingEnabled()
              ? 'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent bg-rose-500 transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-rose-500 focus:ring-offset-2'
              : 'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent bg-[var(--hg-border-light)] transition-colors duration-200 ease-in-out focus:outline-none focus:ring-2 focus:ring-[var(--hg-border-light)] focus:ring-offset-2'"
            role="switch"
            [attr.aria-checked]="cycleTrackingEnabled()">
            <span
              [class]="cycleTrackingEnabled()
                ? 'pointer-events-none inline-block h-5 w-5 translate-x-5 rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out'
                : 'pointer-events-none inline-block h-5 w-5 translate-x-0 rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out'">
            </span>
          </button>
        </div>
        @if (cycleTrackingEnabled()) {
          <p class="text-xs text-rose-600 mt-2 ml-8">
            The <strong>Women's Health</strong> module is now available in the sidebar.
          </p>
        }
        @if (showDisableConfirm()) {
          <div class="mt-3 ml-8 p-3 bg-white border border-amber-200 rounded-lg">
            <p class="text-xs text-amber-800 font-medium">This will hide the Women's Health section. Your data won't be deleted.</p>
            <div class="flex gap-2 mt-2">
              <button type="button" (click)="confirmDisable()"
                class="text-xs px-3 py-1 bg-amber-100 text-amber-800 rounded-md hover:bg-amber-200 font-medium transition-colors">
                Turn Off
              </button>
              <button type="button" (click)="showDisableConfirm.set(false)"
                class="text-xs px-3 py-1 bg-[var(--hg-bg-tertiary)] rounded-md hover:opacity-80 font-medium transition-colors" style="color: var(--hg-text-secondary);">
                Cancel
              </button>
            </div>
          </div>
        }
      </div>

      <form [formGroup]="form" class="space-y-6">
        <!-- Menstrual History -->
        <div class="space-y-4">
          <h3 class="text-sm font-semibold uppercase tracking-wide" style="color: var(--hg-text-primary);">Menstrual History</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="form-label">Regular Cycles?</label>
              <div class="flex items-center gap-4 mt-2">
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="radio" formControlName="menstrual_regular" [value]="true"
                    class="text-primary-600 focus:ring-primary-500" />
                  <span class="text-sm" style="color: var(--hg-text-primary);">Yes</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="radio" formControlName="menstrual_regular" [value]="false"
                    class="text-primary-600 focus:ring-primary-500" />
                  <span class="text-sm" style="color: var(--hg-text-primary);">No</span>
                </label>
              </div>
            </div>
            <div>
              <label class="form-label">Cycle Length (days)</label>
              <input formControlName="cycle_length_days" type="number" placeholder="e.g. 28"
                class="form-input text-sm" />
            </div>
          </div>
        </div>

        <hr class="border-[var(--hg-border-light)]" />

        <!-- Pregnancy -->
        <div class="space-y-4">
          <h3 class="text-sm font-semibold uppercase tracking-wide" style="color: var(--hg-text-primary);">Pregnancy</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="form-label">Number of Pregnancies</label>
              <input formControlName="pregnancies_count" type="number" min="0"
                class="form-input text-sm" />
            </div>
          </div>
        </div>

        <hr class="border-[var(--hg-border-light)]" />

        <!-- Conditions & Menopause -->
        <div class="space-y-4">
          <h3 class="text-sm font-semibold uppercase tracking-wide" style="color: var(--hg-text-primary);">Conditions & Menopause</h3>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="form-label">PCOD Diagnosed?</label>
              <div class="flex items-center gap-4 mt-2">
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="radio" formControlName="pcod_diagnosed" [value]="true"
                    class="text-primary-600 focus:ring-primary-500" />
                  <span class="text-sm" style="color: var(--hg-text-primary);">Yes</span>
                </label>
                <label class="flex items-center gap-2 cursor-pointer">
                  <input type="radio" formControlName="pcod_diagnosed" [value]="false"
                    class="text-primary-600 focus:ring-primary-500" />
                  <span class="text-sm" style="color: var(--hg-text-primary);">No</span>
                </label>
              </div>
            </div>
            <div>
              <label class="form-label">Menopause Status</label>
              <select formControlName="menopause_status"
                class="form-select text-sm">
                <option value="">Select</option>
                <option value="pre">Pre-menopausal</option>
                <option value="peri">Peri-menopausal</option>
                <option value="post">Post-menopausal</option>
                <option value="not_applicable">Not Applicable</option>
              </select>
            </div>
            <div>
              <label class="form-label">Contraceptive Use</label>
              <input formControlName="contraceptive_use" type="text" placeholder="e.g. Oral pills, IUD, None"
                class="form-input text-sm" />
            </div>
          </div>
        </div>

        <hr class="border-[var(--hg-border-light)]" />

        <!-- Additional Notes -->
        <div class="space-y-4">
          <h3 class="text-sm font-semibold uppercase tracking-wide" style="color: var(--hg-text-primary);">Additional Notes</h3>
          <div>
            <textarea formControlName="notes" rows="3" placeholder="Any additional information..."
              class="form-input text-sm resize-none"></textarea>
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

  // Cycle tracking toggle
  cycleTrackingEnabled = signal(false);
  showDisableConfirm = signal(false);

  constructor(
    private fb: FormBuilder,
    private profileService: ProfileService,
    private notifications: NotificationService,
    private cycleTrackingService: CycleTrackingService,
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
    this.loadCycleTrackingState();
  }

  private async loadCycleTrackingState() {
    try {
      const enabled = await this.cycleTrackingService.isCycleTrackingEnabled();
      this.cycleTrackingEnabled.set(enabled);
    } catch {
      // Silent
    }
  }

  toggleCycleTracking() {
    if (this.cycleTrackingEnabled()) {
      // Show confirmation before disabling
      this.showDisableConfirm.set(true);
    } else {
      // Enable directly
      this.enableCycleTracking();
    }
  }

  private async enableCycleTracking() {
    try {
      await this.cycleTrackingService.setCycleTrackingEnabled(true);
      this.cycleTrackingEnabled.set(true);
    } catch {
      this.notifications.error('Failed to enable cycle tracking');
    }
  }

  async confirmDisable() {
    try {
      await this.cycleTrackingService.setCycleTrackingEnabled(false);
      this.cycleTrackingEnabled.set(false);
      this.showDisableConfirm.set(false);
    } catch {
      this.notifications.error('Failed to disable cycle tracking');
    }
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
