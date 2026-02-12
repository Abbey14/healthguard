import { Component, OnInit, output, signal } from '@angular/core';
import { ProfileService, FullProfile } from '../../../core/services/profile.service';
import { NotificationService } from '../../../core/services/notification.service';
import { FAMILY_RELATION_LABELS } from '../../../core/models/family-history.model';

@Component({
  selector: 'app-review-step',
  standalone: true,
  template: `
    <div>
      <h2 class="text-lg font-semibold text-gray-900 mb-1">Review & Summary</h2>
      <p class="text-sm text-gray-500 mb-6">Review all your health information before completing</p>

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
          <div class="border border-gray-200 rounded-lg p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold text-gray-800">Basic Information</h3>
              <button (click)="editStep.emit(1)" class="text-xs text-primary-600 hover:text-primary-800 font-medium">Edit</button>
            </div>
            @if (data()!.profile; as p) {
              <div class="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                <div><span class="text-gray-500">Name:</span> <span class="ml-1 font-medium">{{ p.full_name || '—' }}</span></div>
                <div><span class="text-gray-500">DOB:</span> <span class="ml-1 font-medium">{{ p.date_of_birth || '—' }}</span></div>
                <div><span class="text-gray-500">Sex:</span> <span class="ml-1 font-medium capitalize">{{ p.sex || '—' }}</span></div>
                <div><span class="text-gray-500">Blood Type:</span> <span class="ml-1 font-medium">{{ p.blood_type || '—' }}</span></div>
                <div><span class="text-gray-500">Height:</span> <span class="ml-1 font-medium">{{ p.height_cm ? p.height_cm + ' cm' : '—' }}</span></div>
                <div><span class="text-gray-500">Weight:</span> <span class="ml-1 font-medium">{{ p.weight_kg ? p.weight_kg + ' kg' : '—' }}</span></div>
                <div><span class="text-gray-500">BMI:</span> <span class="ml-1 font-medium">{{ p.bmi || '—' }}</span></div>
                <div><span class="text-gray-500">Waist:</span> <span class="ml-1 font-medium">{{ p.waist_circumference_cm ? p.waist_circumference_cm + ' cm' : '—' }}</span></div>
              </div>
            } @else {
              <p class="text-sm text-gray-400">Not provided</p>
            }
          </div>

          <!-- Medical History -->
          <div class="border border-gray-200 rounded-lg p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold text-gray-800">Medical History</h3>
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
              <p class="text-sm text-gray-400">No conditions recorded</p>
            }
          </div>

          <!-- Surgical History -->
          <div class="border border-gray-200 rounded-lg p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold text-gray-800">Surgical History</h3>
              <button (click)="editStep.emit(3)" class="text-xs text-primary-600 hover:text-primary-800 font-medium">Edit</button>
            </div>
            @if (data()!.surgeries.length > 0) {
              <div class="space-y-1.5">
                @for (s of data()!.surgeries; track s.id) {
                  <div class="text-sm">
                    <span class="font-medium">{{ s.surgery_name }}</span>
                    @if (s.year) { <span class="text-gray-500"> — {{ s.year }}</span> }
                    @if (s.had_complications) { <span class="text-amber-600"> (complications)</span> }
                  </div>
                }
              </div>
            } @else {
              <p class="text-sm text-gray-400">No surgeries recorded</p>
            }
          </div>

          <!-- Family History -->
          <div class="border border-gray-200 rounded-lg p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold text-gray-800">Family History</h3>
              <button (click)="editStep.emit(4)" class="text-xs text-primary-600 hover:text-primary-800 font-medium">Edit</button>
            </div>
            @if (data()!.familyMembers.length > 0) {
              <div class="space-y-2">
                @for (fm of data()!.familyMembers; track fm.id) {
                  @if (fm.conditions && fm.conditions.length > 0) {
                    <div class="text-sm">
                      <span class="font-medium">{{ getRelationLabel(fm.relation) }}</span>
                      <span class="text-gray-500">
                        ({{ fm.is_alive ? 'Alive' : 'Deceased' }})
                      </span>
                      <span class="text-gray-400"> — </span>
                      @for (c of fm.conditions; track c.condition_name; let last = $last) {
                        <span class="text-gray-600">{{ c.condition_name }}{{ !last ? ', ' : '' }}</span>
                      }
                    </div>
                  }
                }
              </div>
            } @else {
              <p class="text-sm text-gray-400">No family history recorded</p>
            }
          </div>

          <!-- Lifestyle -->
          <div class="border border-gray-200 rounded-lg p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold text-gray-800">Lifestyle</h3>
              <button (click)="editStep.emit(5)" class="text-xs text-primary-600 hover:text-primary-800 font-medium">Edit</button>
            </div>
            @if (data()!.lifestyle; as l) {
              <div class="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                <div><span class="text-gray-500">Diet:</span> <span class="ml-1 font-medium">{{ formatEnum(l.diet_type) }}</span></div>
                <div><span class="text-gray-500">Smoking:</span> <span class="ml-1 font-medium capitalize">{{ formatEnum(l.smoking_status) }}</span></div>
                <div><span class="text-gray-500">Alcohol:</span> <span class="ml-1 font-medium capitalize">{{ formatEnum(l.alcohol_status) }}</span></div>
                <div><span class="text-gray-500">Exercise:</span> <span class="ml-1 font-medium">{{ l.exercise_frequency || '—' }}</span></div>
                <div><span class="text-gray-500">Sleep:</span> <span class="ml-1 font-medium">{{ l.sleep_hours_avg ? l.sleep_hours_avg + ' hrs' : '—' }}</span></div>
                <div><span class="text-gray-500">Stress:</span> <span class="ml-1 font-medium">{{ l.stress_level ? l.stress_level + '/5' : '—' }}</span></div>
                <div><span class="text-gray-500">Occupation:</span> <span class="ml-1 font-medium capitalize">{{ formatEnum(l.occupation_type) }}</span></div>
                <div><span class="text-gray-500">Screen Time:</span> <span class="ml-1 font-medium">{{ l.screen_time_hours ? l.screen_time_hours + ' hrs' : '—' }}</span></div>
              </div>
            } @else {
              <p class="text-sm text-gray-400">Not provided</p>
            }
          </div>

          <!-- Women's Health -->
          @if (data()!.profile?.sex === 'female') {
            <div class="border border-gray-200 rounded-lg p-4">
              <div class="flex items-center justify-between mb-3">
                <h3 class="text-sm font-semibold text-gray-800">Women's Health</h3>
                <button (click)="editStep.emit(6)" class="text-xs text-primary-600 hover:text-primary-800 font-medium">Edit</button>
              </div>
              @if (data()!.womensHealth; as w) {
                <div class="grid grid-cols-2 md:grid-cols-3 gap-3 text-sm">
                  <div><span class="text-gray-500">Regular Cycles:</span> <span class="ml-1 font-medium">{{ w.menstrual_regular === true ? 'Yes' : w.menstrual_regular === false ? 'No' : '—' }}</span></div>
                  <div><span class="text-gray-500">Cycle Length:</span> <span class="ml-1 font-medium">{{ w.cycle_length_days ? w.cycle_length_days + ' days' : '—' }}</span></div>
                  <div><span class="text-gray-500">Pregnancies:</span> <span class="ml-1 font-medium">{{ w.pregnancies_count ?? '—' }}</span></div>
                  <div><span class="text-gray-500">PCOD:</span> <span class="ml-1 font-medium">{{ w.pcod_diagnosed === true ? 'Yes' : w.pcod_diagnosed === false ? 'No' : '—' }}</span></div>
                  <div><span class="text-gray-500">Menopause:</span> <span class="ml-1 font-medium capitalize">{{ formatEnum(w.menopause_status) }}</span></div>
                  <div><span class="text-gray-500">Contraceptive:</span> <span class="ml-1 font-medium">{{ w.contraceptive_use || '—' }}</span></div>
                </div>
              } @else {
                <p class="text-sm text-gray-400">Not provided</p>
              }
            </div>
          }

          <!-- Medications -->
          <div class="border border-gray-200 rounded-lg p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold text-gray-800">Medicines & Supplements</h3>
              <button (click)="editStep.emit(7)" class="text-xs text-primary-600 hover:text-primary-800 font-medium">Edit</button>
            </div>
            @if (data()!.medications.length > 0) {
              <div class="space-y-1.5">
                @for (m of data()!.medications; track m.id) {
                  <div class="text-sm">
                    <span class="font-medium">{{ m.medicine_name }}</span>
                    @if (m.dosage) { <span class="text-gray-500"> — {{ m.dosage }}</span> }
                    @if (m.frequency) { <span class="text-gray-400"> ({{ m.frequency }})</span> }
                  </div>
                }
              </div>
            } @else {
              <p class="text-sm text-gray-400">No medicines or supplements recorded</p>
            }
          </div>

          <!-- Allergies -->
          <div class="border border-gray-200 rounded-lg p-4">
            <div class="flex items-center justify-between mb-3">
              <h3 class="text-sm font-semibold text-gray-800">Allergies</h3>
              <button (click)="editStep.emit(8)" class="text-xs text-primary-600 hover:text-primary-800 font-medium">Edit</button>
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
              <p class="text-sm text-gray-400">No allergies recorded</p>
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
