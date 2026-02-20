import { Component, OnInit, output, signal } from '@angular/core';
import { ProfileService, FullProfile } from '../../../core/services/profile.service';
import { NotificationService } from '../../../core/services/notification.service';
import { FAMILY_RELATION_LABELS } from '../../../core/models/family-history.model';

@Component({
  selector: 'app-review-step',
  standalone: true,
  template: `
    <div>
      <h2 class="text-lg font-semibold font-display mb-1" style="color: var(--hg-text-primary);">Review & Summary</h2>
      <p class="text-sm mb-6" style="color: var(--hg-text-secondary);">Review all your health information before completing</p>

      @if (loading()) {
        <div class="flex items-center justify-center py-10">
          <svg class="animate-spin h-8 w-8 text-primary-600" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
          </svg>
        </div>
      } @else if (data()) {
        <div class="space-y-4">

          <!-- Basic Info -->
          <div class="card card-p-md">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold" style="color: var(--hg-text-primary);">Basic Information</h3>
              <button (click)="editStep.emit(1)" class="text-xs text-primary-600 hover:text-primary-800 font-medium">Edit</button>
            </div>
            @if (data()!.profile; as p) {
              <div class="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                <div><span style="color: var(--hg-text-secondary);">Name:</span> <span class="ml-1 font-medium">{{ p.full_name || '—' }}</span></div>
                <div><span style="color: var(--hg-text-secondary);">DOB:</span> <span class="ml-1 font-medium">{{ p.date_of_birth || '—' }}</span></div>
                <div><span style="color: var(--hg-text-secondary);">Sex:</span> <span class="ml-1 font-medium capitalize">{{ p.sex || '—' }}</span></div>
                <div><span style="color: var(--hg-text-secondary);">Blood Type:</span> <span class="ml-1 font-medium">{{ p.blood_type || '—' }}</span></div>
                <div><span style="color: var(--hg-text-secondary);">Height:</span> <span class="ml-1 font-medium">{{ p.height_cm ? p.height_cm + ' cm' : '—' }}</span></div>
                <div><span style="color: var(--hg-text-secondary);">Weight:</span> <span class="ml-1 font-medium">{{ p.weight_kg ? p.weight_kg + ' kg' : '—' }}</span></div>
                <div><span style="color: var(--hg-text-secondary);">BMI:</span> <span class="ml-1 font-medium">{{ p.bmi || '—' }}</span></div>
                <div><span style="color: var(--hg-text-secondary);">Waist:</span> <span class="ml-1 font-medium">{{ p.waist_circumference_cm ? p.waist_circumference_cm + ' cm' : '—' }}</span></div>
              </div>
            } @else {
              <p class="text-sm" style="color: var(--hg-text-tertiary);">Not provided</p>
            }
          </div>

          <!-- Medical History -->
          <div class="card card-p-md">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold" style="color: var(--hg-text-primary);">Medical History</h3>
              <button (click)="editStep.emit(2)" class="text-xs text-primary-600 hover:text-primary-800 font-medium">Edit</button>
            </div>
            @if (data()!.conditions.length > 0) {
              <div class="flex flex-wrap gap-2">
                @for (c of data()!.conditions; track c.id) {
                  <span class="text-xs bg-primary-50 text-primary-700 px-2.5 py-1 rounded-full">
                    {{ c.condition_name }}
                    @if (c.year_diagnosed) { <span class="text-primary-400">({{ c.year_diagnosed }})</span> }
                    @if (c.status && c.status !== 'active') { <span class="text-primary-400"> [{{ c.status }}]</span> }
                  </span>
                }
              </div>
            } @else {
              <p class="text-sm" style="color: var(--hg-text-tertiary);">No conditions recorded</p>
            }
          </div>

          <!-- Surgical History -->
          <div class="card card-p-md">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold" style="color: var(--hg-text-primary);">Surgical History</h3>
              <button (click)="editStep.emit(3)" class="text-xs text-primary-600 hover:text-primary-800 font-medium">Edit</button>
            </div>
            @if (data()!.surgeries.length > 0) {
              <div class="space-y-1.5">
                @for (s of data()!.surgeries; track s.id) {
                  <div class="text-sm">
                    <span class="font-medium">{{ s.surgery_name }}</span>
                    @if (s.year) { <span style="color: var(--hg-text-secondary);"> — {{ s.year }}</span> }
                    @if (s.had_complications) { <span class="text-amber-600"> (complications)</span> }
                  </div>
                }
              </div>
            } @else {
              <p class="text-sm" style="color: var(--hg-text-tertiary);">No surgeries recorded</p>
            }
          </div>

          <!-- Family History -->
          <div class="card card-p-md">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold" style="color: var(--hg-text-primary);">Family History</h3>
              <button (click)="editStep.emit(4)" class="text-xs text-primary-600 hover:text-primary-800 font-medium">Edit</button>
            </div>
            @if (data()!.familyMembers.length > 0) {
              <div class="space-y-2">
                @for (fm of data()!.familyMembers; track fm.id) {
                  @if (fm.conditions && fm.conditions.length > 0) {
                    <div class="text-sm">
                      <span class="font-medium">{{ getRelationLabel(fm.relation) }}</span>
                      <span style="color: var(--hg-text-secondary);">
                        ({{ fm.is_alive ? 'Alive' : 'Deceased' }})
                      </span>
                      <span style="color: var(--hg-text-tertiary);"> — </span>
                      @for (c of fm.conditions; track c.condition_name; let last = $last) {
                        <span style="color: var(--hg-text-secondary);">{{ c.condition_name }}{{ !last ? ', ' : '' }}</span>
                      }
                    </div>
                  }
                }
              </div>
            } @else {
              <p class="text-sm" style="color: var(--hg-text-tertiary);">No family history recorded</p>
            }
          </div>

          <!-- Lifestyle -->
          <div class="card card-p-md">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold" style="color: var(--hg-text-primary);">Lifestyle</h3>
              <button (click)="editStep.emit(5)" class="text-xs text-primary-600 hover:text-primary-800 font-medium">Edit</button>
            </div>
            @if (data()!.lifestyle; as l) {
              <div class="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                <div><span style="color: var(--hg-text-secondary);">Diet:</span> <span class="ml-1 font-medium">{{ formatEnum(l.diet_type) }}</span></div>
                <div><span style="color: var(--hg-text-secondary);">Smoking:</span> <span class="ml-1 font-medium capitalize">{{ formatEnum(l.smoking_status) }}</span></div>
                <div><span style="color: var(--hg-text-secondary);">Alcohol:</span> <span class="ml-1 font-medium capitalize">{{ formatEnum(l.alcohol_status) }}</span></div>
                <div><span style="color: var(--hg-text-secondary);">Exercise:</span> <span class="ml-1 font-medium">{{ l.exercise_frequency || '—' }}</span></div>
                <div><span style="color: var(--hg-text-secondary);">Sleep:</span> <span class="ml-1 font-medium">{{ l.sleep_hours_avg ? l.sleep_hours_avg + ' hrs' : '—' }}</span></div>
                <div><span style="color: var(--hg-text-secondary);">Stress:</span> <span class="ml-1 font-medium">{{ l.stress_level ? l.stress_level + '/5' : '—' }}</span></div>
                <div><span style="color: var(--hg-text-secondary);">Occupation:</span> <span class="ml-1 font-medium capitalize">{{ formatEnum(l.occupation_type) }}</span></div>
                <div><span style="color: var(--hg-text-secondary);">Screen Time:</span> <span class="ml-1 font-medium">{{ l.screen_time_hours ? l.screen_time_hours + ' hrs' : '—' }}</span></div>
              </div>
            } @else {
              <p class="text-sm" style="color: var(--hg-text-tertiary);">Not provided</p>
            }
          </div>

          <!-- Women's Health -->
          @if (data()!.profile?.sex === 'female') {
            <div class="card card-p-md">
              <div class="flex items-center justify-between mb-3">
                <h3 class="text-sm font-semibold" style="color: var(--hg-text-primary);">Women's Health</h3>
                <button (click)="editStep.emit(6)" class="text-xs text-primary-600 hover:text-primary-800 font-medium">Edit</button>
              </div>
              @if (data()!.womensHealth; as w) {
                <div class="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                  <div><span style="color: var(--hg-text-secondary);">Regular Cycles:</span> <span class="ml-1 font-medium">{{ w.menstrual_regular === true ? 'Yes' : w.menstrual_regular === false ? 'No' : '—' }}</span></div>
                  <div><span style="color: var(--hg-text-secondary);">Cycle Length:</span> <span class="ml-1 font-medium">{{ w.cycle_length_days ? w.cycle_length_days + ' days' : '—' }}</span></div>
                  <div><span style="color: var(--hg-text-secondary);">Pregnancies:</span> <span class="ml-1 font-medium">{{ w.pregnancies_count ?? '—' }}</span></div>
                  <div><span style="color: var(--hg-text-secondary);">PCOD:</span> <span class="ml-1 font-medium">{{ w.pcod_diagnosed === true ? 'Yes' : w.pcod_diagnosed === false ? 'No' : '—' }}</span></div>
                  <div><span style="color: var(--hg-text-secondary);">Menopause:</span> <span class="ml-1 font-medium capitalize">{{ formatEnum(w.menopause_status) }}</span></div>
                  <div><span style="color: var(--hg-text-secondary);">Contraceptive:</span> <span class="ml-1 font-medium">{{ w.contraceptive_use || '—' }}</span></div>
                </div>
              } @else {
                <p class="text-sm" style="color: var(--hg-text-tertiary);">Not provided</p>
              }
            </div>
          }

          <!-- Medications (info note) -->
          <div class="card card-p-md bg-[var(--hg-brand-bg)]">
            <div class="flex items-start gap-3">
              <span class="text-lg shrink-0">&#x1F48A;</span>
              <div>
                <h3 class="text-sm font-semibold" style="color: var(--hg-text-primary);">Medicines & Supplements</h3>
                <p class="text-sm mt-1" style="color: var(--hg-text-secondary);">
                  Manage your current medicines and supplements from the dedicated
                  <a href="/medications" class="font-semibold text-primary-600 hover:text-primary-800 underline">Medications & Supplements</a>
                  module, which includes interaction checking, reminders, and detailed tracking.
                </p>
              </div>
            </div>
          </div>

          <!-- Allergies -->
          <div class="card card-p-md">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold" style="color: var(--hg-text-primary);">Allergies</h3>
              <button (click)="editStep.emit(7)" class="text-xs text-primary-600 hover:text-primary-800 font-medium">Edit</button>
            </div>
            @if (data()!.allergies.length > 0) {
              <div class="flex flex-wrap gap-2">
                @for (a of data()!.allergies; track a.id) {
                  <span class="text-xs px-2.5 py-1 rounded-full"
                    [class]="a.severity === 'severe'
                      ? 'bg-red-50 text-red-700'
                      : 'bg-amber-50 text-amber-700'">
                    {{ a.allergen }}
                    @if (a.severity) { <span class="opacity-70">({{ a.severity }})</span> }
                  </span>
                }
              </div>
            } @else {
              <p class="text-sm" style="color: var(--hg-text-tertiary);">No allergies recorded</p>
            }
          </div>

        </div>
      }
    </div>
  `,
})
export class ReviewStepComponent implements OnInit {
  editStep = output<number>();

  loading = signal(true);
  data = signal<FullProfile | null>(null);

  constructor(
    private profileService: ProfileService,
    private notifications: NotificationService,
  ) {}

  async ngOnInit() {
    try {
      const fullProfile = await this.profileService.loadFullProfile();
      this.data.set(fullProfile);
    } catch {
      this.notifications.error('Failed to load profile summary');
    } finally {
      this.loading.set(false);
    }
  }

  getRelationLabel(relation: string): string {
    return FAMILY_RELATION_LABELS[relation] ?? relation;
  }

  formatEnum(value?: string | null): string {
    if (!value) return '—';
    return value.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase());
  }
}
