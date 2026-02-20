import { Component, OnInit, signal, computed } from '@angular/core';
import { Router } from '@angular/router';
import { ProfileService } from '../../core/services/profile.service';
import { NotificationService } from '../../core/services/notification.service';
import { HealthEventsService } from '../../core/services/health-events.service';
import { ProfileAutoUpdate } from '../../core/models/health-event.model';
import { BasicInfoStepComponent } from './steps/basic-info-step.component';
import { MedicalHistoryStepComponent } from './steps/medical-history-step.component';
import { SurgicalHistoryStepComponent } from './steps/surgical-history-step.component';
import { FamilyHistoryStepComponent } from './steps/family-history-step.component';
import { LifestyleStepComponent } from './steps/lifestyle-step.component';
import { WomensHealthStepComponent } from './steps/womens-health-step.component';
import { AllergiesStepComponent } from './steps/allergies-step.component';
import { ReviewStepComponent } from './steps/review-step.component';

export interface WizardStep {
  id: number;
  label: string;
  key: string;
}

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [
    BasicInfoStepComponent,
    MedicalHistoryStepComponent,
    SurgicalHistoryStepComponent,
    FamilyHistoryStepComponent,
    LifestyleStepComponent,
    WomensHealthStepComponent,
    AllergiesStepComponent,
    ReviewStepComponent,
  ],
  template: `
    <div class="space-y-5 pb-8 animate-fade-in">

      <!-- ============================================ -->
      <!-- Header                                        -->
      <!-- ============================================ -->
      <header>
        <div class="flex items-center justify-between">
          <div>
            <h1 class="font-display text-2xl font-bold text-gray-900">Health Profile</h1>
            <p class="text-sm text-gray-500 mt-1">Complete your health information step by step</p>
          </div>
          <button
            (click)="saveAndExit()"
            class="btn-secondary btn-sm"
          >
            Save & Exit
          </button>
        </div>
      </header>

      <!-- ============================================ -->
      <!-- Auto-Update Notification Banner               -->
      <!-- ============================================ -->
      @if (unreviewedUpdates().length > 0) {
        <div class="rounded-2xl shadow-soft bg-primary-50 border border-primary-100 p-4">
          <div class="flex items-start gap-3">
            <div class="w-10 h-10 rounded-xl bg-primary-100 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
            </div>
            <div class="flex-1">
              <h3 class="font-semibold text-primary-700">
                Your doctor added {{ unreviewedUpdates().length }} item{{ unreviewedUpdates().length > 1 ? 's' : '' }} to your profile
              </h3>
              <p class="text-xs text-primary-600 mt-0.5">From recent conversations. Review to confirm or dismiss.</p>

              @if (showUpdateReview()) {
                <div class="mt-3 space-y-2">
                  @for (update of unreviewedUpdates(); track update.id) {
                    <div class="flex items-center justify-between bg-white rounded-xl p-3 border border-gray-100 shadow-soft">
                      <div>
                        <span class="text-sm font-medium text-gray-900">{{ update.summary }}</span>
                        <span class="text-xs text-gray-500 ml-2">({{ formatTable(update.target_table) }})</span>
                      </div>
                      <div class="flex gap-2 shrink-0">
                        <button
                          (click)="acceptUpdate(update)"
                          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-success-50 text-success-600 text-xs font-medium border border-success-200 hover:bg-success-100 transition-colors"
                        >
                          Accept
                        </button>
                        <button
                          (click)="dismissUpdate(update)"
                          class="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-danger-50 text-danger-600 text-xs font-medium border border-danger-200 hover:bg-danger-100 transition-colors"
                        >
                          Dismiss
                        </button>
                      </div>
                    </div>
                  }
                </div>
              } @else {
                <button
                  (click)="showUpdateReview.set(true)"
                  class="mt-2 text-xs font-medium text-primary-600 hover:underline"
                >
                  Review changes &rarr;
                </button>
              }
            </div>

            <button
              (click)="dismissAllUpdates()"
              class="shrink-0 text-gray-400 hover:text-gray-600 transition-colors"
            >
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
              </svg>
            </button>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- Progress Steps                                -->
      <!-- ============================================ -->
      <div class="rounded-2xl shadow-soft bg-white border border-gray-100 p-4">
        <div class="flex items-center gap-1.5 overflow-x-auto pb-2">
          @for (step of visibleSteps(); track step.id; let i = $index) {
            <button
              (click)="jumpToStep(step.id)"
              [disabled]="step.id > maxVisitedStep()"
              class="flex items-center gap-1.5 shrink-0 group"
            >
              <div
                [class]="step.id === currentStep()
                  ? 'w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold text-white shadow-md gradient-primary'
                  : step.id < currentStep()
                    ? 'w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold bg-success-500 text-white'
                    : step.id <= maxVisitedStep()
                      ? 'w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold bg-gray-100 text-gray-600 group-hover:bg-gray-200 transition-colors'
                      : 'w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold bg-gray-100 text-gray-400'"
              >
                @if (step.id < currentStep()) {
                  <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                } @else {
                  {{ getVisibleStepIndex(step.id) }}
                }
              </div>
              <span
                [class]="step.id === currentStep()
                  ? 'text-xs font-semibold text-primary-600 hidden sm:block'
                  : step.id < currentStep()
                    ? 'text-xs font-medium text-success-600 hidden sm:block'
                    : 'text-xs font-medium text-gray-400 hidden sm:block'"
              >
                {{ step.label }}
              </span>
            </button>
            @if (i < visibleSteps().length - 1) {
              <div class="w-6 h-px bg-gray-200 shrink-0"></div>
            }
          }
        </div>
        <div class="sm:hidden mt-2 text-center text-sm font-medium text-gray-500">
          Step {{ getVisibleStepIndex(currentStep()) }} of {{ visibleSteps().length }}: {{ currentStepLabel() }}
        </div>
      </div>

      <!-- ============================================ -->
      <!-- Step Content                                  -->
      <!-- ============================================ -->
      <div class="rounded-2xl shadow-soft bg-white border border-gray-100 p-5">
        @if (loading()) {
          <div class="flex items-center justify-center py-20">
            <div class="w-14 h-14 rounded-2xl gradient-primary flex items-center justify-center">
              <svg class="animate-spin h-6 w-6 text-white" viewBox="0 0 24 24">
                <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
              </svg>
            </div>
          </div>
        } @else {
          @switch (currentStep()) {
            @case (1) { <app-basic-info-step (saved)="onStepSaved()" (sexChanged)="onSexChanged($event)" /> }
            @case (2) { <app-medical-history-step (saved)="onStepSaved()" /> }
            @case (3) { <app-surgical-history-step (saved)="onStepSaved()" /> }
            @case (4) { <app-family-history-step (saved)="onStepSaved()" /> }
            @case (5) { <app-lifestyle-step (saved)="onStepSaved()" /> }
            @case (6) { <app-womens-health-step (saved)="onStepSaved()" /> }
            @case (7) { <app-allergies-step (saved)="onStepSaved()" /> }
            @case (8) { <app-review-step (editStep)="jumpToStep($event)" /> }
          }
        }
      </div>

      <!-- ============================================ -->
      <!-- Navigation Buttons                            -->
      <!-- ============================================ -->
      @if (!loading()) {
        <div class="flex items-center justify-between">
          <button
            (click)="previousStep()"
            [disabled]="currentStep() === 1"
            class="btn-secondary disabled:opacity-40 disabled:cursor-not-allowed"
          >
            &larr; Back
          </button>
          @if (currentStep() < getLastStepId()) {
            <button
              (click)="nextStep()"
              [disabled]="saving()"
              class="btn-primary"
            >
              @if (saving()) {
                <svg class="animate-spin h-4 w-4" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                </svg>
                Saving...
              } @else {
                Next &rarr;
              }
            </button>
          } @else {
            <button
              (click)="completeWizard()"
              [disabled]="saving()"
              class="btn-primary btn-md disabled:opacity-50"
            >
              Complete Profile
            </button>
          }
        </div>
      }
    </div>
  `,
})
export class ProfileComponent implements OnInit {
  currentStep = signal(1);
  maxVisitedStep = signal(1);
  loading = signal(true);
  saving = signal(false);
  sex = signal<string>('');

  // Profile auto-updates
  unreviewedUpdates = signal<ProfileAutoUpdate[]>([]);
  showUpdateReview = signal(false);

  allSteps: WizardStep[] = [
    { id: 1, label: 'Basic Info', key: 'basic' },
    { id: 2, label: 'Medical History', key: 'medical' },
    { id: 3, label: 'Surgical History', key: 'surgical' },
    { id: 4, label: 'Family History', key: 'family' },
    { id: 5, label: 'Lifestyle', key: 'lifestyle' },
    { id: 6, label: "Women's Health", key: 'womens' },
    { id: 7, label: 'Allergies', key: 'allergies' },
    { id: 8, label: 'Review', key: 'review' },
  ];

  visibleSteps = computed(() => {
    return this.allSteps.filter((s) => {
      if (s.id === 6) return this.sex() === 'female';
      return true;
    });
  });

  currentStepLabel = computed(() => {
    return this.allSteps.find((s) => s.id === this.currentStep())?.label ?? '';
  });

  constructor(
    private profileService: ProfileService,
    private notifications: NotificationService,
    private healthEventsService: HealthEventsService,
    private router: Router,
  ) {}

  async ngOnInit() {
    try {
      const profile = await this.profileService.loadProfile();
      if (profile) {
        const step = profile.wizard_current_step ?? 1;
        this.currentStep.set(step);
        this.maxVisitedStep.set(step);
        this.sex.set(profile.sex ?? '');
      }
    } catch {
      this.notifications.error('Failed to load profile');
    } finally {
      this.loading.set(false);
    }

    // Load unreviewed auto-updates (non-blocking)
    this.loadUnreviewedUpdates();
  }

  private async loadUnreviewedUpdates() {
    try {
      const updates = await this.healthEventsService.loadUnreviewedProfileUpdates();
      this.unreviewedUpdates.set(updates);
    } catch {
      // Silent — don't disrupt profile UX
    }
  }

  getVisibleStepIndex(stepId: number): number {
    const idx = this.visibleSteps().findIndex((s) => s.id === stepId);
    return idx + 1;
  }

  getLastStepId(): number {
    const steps = this.visibleSteps();
    return steps[steps.length - 1]?.id ?? 9;
  }

  onSexChanged(sex: string) {
    this.sex.set(sex);
  }

  getNextVisibleStepId(currentId: number): number {
    const steps = this.visibleSteps();
    const idx = steps.findIndex((s) => s.id === currentId);
    if (idx >= 0 && idx < steps.length - 1) return steps[idx + 1].id;
    return currentId;
  }

  getPreviousVisibleStepId(currentId: number): number {
    const steps = this.visibleSteps();
    const idx = steps.findIndex((s) => s.id === currentId);
    if (idx > 0) return steps[idx - 1].id;
    return currentId;
  }

  async nextStep() {
    this.saving.set(true);
    try {
      const nextId = this.getNextVisibleStepId(this.currentStep());
      await this.profileService.updateWizardStep(nextId);
      this.currentStep.set(nextId);
      if (nextId > this.maxVisitedStep()) {
        this.maxVisitedStep.set(nextId);
      }
    } catch {
      this.notifications.error('Failed to save progress');
    } finally {
      this.saving.set(false);
    }
  }

  previousStep() {
    const prevId = this.getPreviousVisibleStepId(this.currentStep());
    this.currentStep.set(prevId);
  }

  jumpToStep(stepId: number) {
    if (stepId <= this.maxVisitedStep() || stepId <= this.currentStep()) {
      this.currentStep.set(stepId);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  onStepSaved() {
    // Child step signals save success
  }

  async saveAndExit() {
    try {
      await this.profileService.updateWizardStep(this.currentStep());
      this.notifications.success('Progress saved');
      this.router.navigate(['/dashboard']);
    } catch {
      this.notifications.error('Failed to save progress');
    }
  }

  async completeWizard() {
    this.saving.set(true);
    try {
      await this.profileService.saveProfile({ profile_completed: true, wizard_current_step: 8 });
      this.notifications.success('Health profile completed!');
      this.router.navigate(['/dashboard']);
    } catch {
      this.notifications.error('Failed to complete profile');
    } finally {
      this.saving.set(false);
    }
  }

  // ============================
  // Profile Auto-Update Actions
  // ============================

  async acceptUpdate(update: ProfileAutoUpdate) {
    try {
      await this.healthEventsService.markProfileUpdateReviewed(update.id!);
      this.unreviewedUpdates.set(
        this.unreviewedUpdates().filter(u => u.id !== update.id)
      );
      this.notifications.success('Update accepted');
    } catch {
      this.notifications.error('Failed to accept update');
    }
  }

  async dismissUpdate(update: ProfileAutoUpdate) {
    try {
      // Delete the profile auto-update record and the associated profile record
      await this.healthEventsService.deleteProfileUpdate(update.id!);
      this.unreviewedUpdates.set(
        this.unreviewedUpdates().filter(u => u.id !== update.id)
      );
      this.notifications.success('Update dismissed');
    } catch {
      this.notifications.error('Failed to dismiss update');
    }
  }

  async dismissAllUpdates() {
    try {
      for (const update of this.unreviewedUpdates()) {
        await this.healthEventsService.markProfileUpdateReviewed(update.id!);
      }
      this.unreviewedUpdates.set([]);
    } catch {
      this.notifications.error('Failed to dismiss updates');
    }
  }

  formatTable(table: string): string {
    const map: Record<string, string> = {
      medical_conditions: 'Conditions',
      medications: 'Medications',
      medications_tracker: 'Medications',
      allergies: 'Allergies',
      surgical_history: 'Surgeries',
      user_lifestyle: 'Lifestyle',
      lifestyle: 'Lifestyle',
      family_history: 'Family History',
    };
    return map[table] ?? table;
  }
}
