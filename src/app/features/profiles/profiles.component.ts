import { Component, OnInit, signal, computed } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { HealthProfileService } from '../../core/services/health-profile.service';
import {
  HealthProfile,
  ProfileRelationship,
  RELATIONSHIP_LABELS,
  RELATIONSHIP_OPTIONS,
  PROFILE_AVATARS,
  PROFILE_COLORS,
  GENDER_OPTIONS,
  BLOOD_TYPE_OPTIONS,
} from '../../core/models/health-profile.model';

interface FormData {
  name: string;
  relationship: ProfileRelationship;
  avatar_emoji: string;
  color: string;
  date_of_birth: string;
  gender: string;
  blood_type: string;
  height_cm: number | null;
  weight_kg: number | null;
}

@Component({
  selector: 'app-profiles',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-6 animate-fade-in max-w-4xl">

      <!-- ============================================ -->
      <!-- Header                                       -->
      <!-- ============================================ -->
      <div>
        <h1 class="text-xl font-bold text-gray-900 flex items-center gap-2">
          <svg class="w-6 h-6 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
            <path stroke-linecap="round" stroke-linejoin="round" d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z" />
          </svg>
          Family Profiles
        </h1>
        <p class="text-xs text-gray-500 mt-0.5">
          Manage health profiles for yourself and your family members
        </p>
      </div>

      <!-- ============================================ -->
      <!-- Section A: Active Profiles Grid              -->
      <!-- ============================================ -->
      <div class="card p-5">
        <h2 class="text-sm font-semibold text-gray-800 mb-4">Active Profiles</h2>
        <div class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
          @for (profile of profileService.activeProfiles(); track profile.id) {
            <div
              class="relative p-4 rounded-xl border-2 transition-all cursor-pointer hover:shadow-md"
              [class.border-blue-300]="profile.id === profileService.activeProfileId()"
              [class.bg-blue-50]="profile.id === profileService.activeProfileId()"
              [class.border-gray-200]="profile.id !== profileService.activeProfileId()"
              [class.bg-white]="profile.id !== profileService.activeProfileId()"
              [style.border-left-color]="profile.color"
              style="border-left-width: 4px;"
            >
              <!-- Avatar -->
              <div class="flex flex-col items-center text-center">
                <div
                  class="w-14 h-14 rounded-full flex items-center justify-center text-2xl mb-2"
                  [style.background]="profile.color + '20'"
                >
                  {{ profile.avatar_emoji }}
                </div>
                <div class="text-sm font-semibold text-gray-800 truncate w-full">{{ profile.name }}</div>
                <div class="text-[10px] text-gray-400 mt-0.5">{{ getRelationshipLabel(profile.relationship) }}</div>

                <!-- Badges -->
                <div class="flex items-center gap-1 mt-2">
                  @if (profile.is_default) {
                    <span class="text-[9px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full font-medium">Default</span>
                  }
                  @if (profile.id === profileService.activeProfileId()) {
                    <span class="text-[9px] bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded-full font-medium">Active</span>
                  }
                </div>

                <!-- Actions -->
                <div class="flex items-center gap-1.5 mt-3 w-full">
                  @if (profile.id !== profileService.activeProfileId()) {
                    <button
                      (click)="switchTo(profile.id)"
                      class="flex-1 text-[11px] font-medium text-primary-600 bg-primary-50 hover:bg-primary-100 px-2 py-1.5 rounded-lg transition-colors"
                    >Switch</button>
                  }
                  <button
                    (click)="openEditForm(profile)"
                    class="flex-1 text-[11px] font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 px-2 py-1.5 rounded-lg transition-colors"
                  >Edit</button>
                </div>
              </div>
            </div>
          }

          <!-- Add New Card -->
          <button
            (click)="openAddForm()"
            class="p-4 rounded-xl border-2 border-dashed border-gray-200 hover:border-primary-300 hover:bg-primary-50/30 transition-all flex flex-col items-center justify-center gap-2 min-h-[180px] cursor-pointer group"
          >
            <div class="w-14 h-14 rounded-full bg-gray-50 group-hover:bg-primary-50 flex items-center justify-center transition-colors">
              <svg class="w-6 h-6 text-gray-400 group-hover:text-primary-500 transition-colors" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
              </svg>
            </div>
            <span class="text-xs font-medium text-gray-500 group-hover:text-primary-600 transition-colors">Add Family Member</span>
          </button>
        </div>
      </div>

      <!-- ============================================ -->
      <!-- Section B: Add/Edit Profile Form             -->
      <!-- ============================================ -->
      @if (showForm()) {
        <div class="card p-5 border-2 border-primary-100">
          <div class="flex items-center justify-between mb-5">
            <h2 class="text-sm font-semibold text-gray-800">
              {{ editingProfile() ? 'Edit: ' + editingProfile()!.name : 'Add Family Member' }}
            </h2>
            <button
              (click)="showForm.set(false)"
              class="text-gray-400 hover:text-gray-600 p-1 rounded-lg hover:bg-gray-100 transition-colors"
            >
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div class="space-y-5">
            <!-- Name & Relationship row -->
            <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">Name *</label>
                <input
                  type="text"
                  [ngModel]="formData().name"
                  (ngModelChange)="updateForm('name', $event)"
                  placeholder="e.g. Mom, Dad, Arjun..."
                  class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                />
              </div>
              <div>
                <label class="block text-xs font-medium text-gray-600 mb-1">Relationship *</label>
                <select
                  [ngModel]="formData().relationship"
                  (ngModelChange)="updateForm('relationship', $event)"
                  class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none bg-white"
                >
                  @for (opt of relationshipOptions; track opt.value) {
                    <option [value]="opt.value">{{ opt.label }}</option>
                  }
                </select>
              </div>
            </div>

            <!-- Avatar Picker -->
            <div>
              <label class="block text-xs font-medium text-gray-600 mb-2">Avatar</label>
              <div class="flex flex-wrap gap-2">
                @for (emoji of avatarOptions; track emoji) {
                  <button
                    (click)="updateForm('avatar_emoji', emoji)"
                    class="w-10 h-10 rounded-full flex items-center justify-center text-xl border-2 transition-all hover:scale-110"
                    [class.border-primary-500]="formData().avatar_emoji === emoji"
                    [class.bg-primary-50]="formData().avatar_emoji === emoji"
                    [class.border-gray-200]="formData().avatar_emoji !== emoji"
                    [class.bg-white]="formData().avatar_emoji !== emoji"
                  >
                    {{ emoji }}
                  </button>
                }
              </div>
            </div>

            <!-- Color Picker -->
            <div>
              <label class="block text-xs font-medium text-gray-600 mb-2">Color</label>
              <div class="flex flex-wrap gap-2.5">
                @for (c of colorOptions; track c.value) {
                  <button
                    (click)="updateForm('color', c.value)"
                    class="w-8 h-8 rounded-full flex items-center justify-center border-2 transition-all hover:scale-110"
                    [style.background]="c.value"
                    [class.border-gray-800]="formData().color === c.value"
                    [class.ring-2]="formData().color === c.value"
                    [class.ring-offset-2]="formData().color === c.value"
                    [class.ring-gray-300]="formData().color === c.value"
                    [class.border-transparent]="formData().color !== c.value"
                    [title]="c.label"
                  >
                    @if (formData().color === c.value) {
                      <svg class="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    }
                  </button>
                }
              </div>
            </div>

            <!-- Health Details (optional) -->
            <div>
              <button
                (click)="toggleHealthDetails()"
                class="text-xs font-medium text-gray-500 hover:text-gray-700 flex items-center gap-1 transition-colors"
              >
                <svg
                  class="w-3.5 h-3.5 transition-transform"
                  [class.rotate-90]="showHealthDetails()"
                  fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"
                >
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
                </svg>
                Health Details (optional)
              </button>

              @if (showHealthDetails()) {
                <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mt-3 pt-3 border-t border-gray-100">
                  <div>
                    <label class="block text-xs font-medium text-gray-600 mb-1">Date of Birth</label>
                    <input
                      type="date"
                      [ngModel]="formData().date_of_birth"
                      (ngModelChange)="updateForm('date_of_birth', $event)"
                      class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <div>
                    <label class="block text-xs font-medium text-gray-600 mb-1">Gender</label>
                    <select
                      [ngModel]="formData().gender"
                      (ngModelChange)="updateForm('gender', $event)"
                      class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none bg-white"
                    >
                      <option value="">Not specified</option>
                      @for (opt of genderOptions; track opt.value) {
                        <option [value]="opt.value">{{ opt.label }}</option>
                      }
                    </select>
                  </div>
                  <div>
                    <label class="block text-xs font-medium text-gray-600 mb-1">Blood Type</label>
                    <select
                      [ngModel]="formData().blood_type"
                      (ngModelChange)="updateForm('blood_type', $event)"
                      class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none bg-white"
                    >
                      <option value="">Not specified</option>
                      @for (bt of bloodTypeOptions; track bt) {
                        <option [value]="bt">{{ bt }}</option>
                      }
                    </select>
                  </div>
                  <div>
                    <label class="block text-xs font-medium text-gray-600 mb-1">Height (cm)</label>
                    <input
                      type="number"
                      [ngModel]="formData().height_cm"
                      (ngModelChange)="updateForm('height_cm', $event)"
                      placeholder="e.g. 165"
                      class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                    />
                  </div>
                  <div>
                    <label class="block text-xs font-medium text-gray-600 mb-1">Weight (kg)</label>
                    <input
                      type="number"
                      [ngModel]="formData().weight_kg"
                      (ngModelChange)="updateForm('weight_kg', $event)"
                      placeholder="e.g. 70"
                      class="w-full px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-transparent outline-none"
                    />
                  </div>
                </div>
              }
            </div>

            <!-- Save / Cancel buttons -->
            <div class="flex items-center gap-3 pt-2">
              <button
                (click)="saveProfile()"
                [disabled]="isSaving() || !formData().name.trim()"
                class="px-5 py-2 text-sm font-medium text-white bg-primary-600 hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors flex items-center gap-2"
              >
                @if (isSaving()) {
                  <div class="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                }
                {{ editingProfile() ? 'Save Changes' : 'Create Profile' }}
              </button>
              <button
                (click)="showForm.set(false)"
                class="px-5 py-2 text-sm font-medium text-gray-600 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
              >Cancel</button>
            </div>

            @if (saveError()) {
              <div class="text-xs text-red-600 bg-red-50 px-3 py-2 rounded-lg">{{ saveError() }}</div>
            }
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- Section C: Profile Management (Deactivate)   -->
      <!-- ============================================ -->
      @if (nonDefaultActive().length > 0) {
        <div class="card p-5">
          <h2 class="text-sm font-semibold text-gray-800 mb-1 flex items-center gap-1.5">
            <svg class="w-4 h-4 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
            </svg>
            Profile Management
          </h2>
          <p class="text-[11px] text-gray-400 mb-4">
            Deactivating a profile hides it from the switcher but preserves all health data. You can reactivate it anytime.
          </p>

          <div class="space-y-2">
            @for (profile of nonDefaultActive(); track profile.id) {
              <div class="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                <div class="flex items-center gap-2.5">
                  <span class="text-lg">{{ profile.avatar_emoji }}</span>
                  <div>
                    <span class="text-sm font-medium text-gray-700">{{ profile.name }}</span>
                    <span class="text-xs text-gray-400 ml-1.5">({{ getRelationshipLabel(profile.relationship) }})</span>
                  </div>
                </div>
                @if (profile.id === profileService.activeProfileId()) {
                  <span class="text-[10px] text-gray-400 italic">Switch profile first</span>
                } @else {
                  @if (confirmDeactivateId() === profile.id) {
                    <div class="flex items-center gap-2">
                      <span class="text-[11px] text-red-600 font-medium">Confirm?</span>
                      <button
                        (click)="confirmDeactivate(profile.id)"
                        class="text-[11px] text-white bg-red-500 hover:bg-red-600 px-2.5 py-1 rounded-md font-medium transition-colors"
                      >Yes, Deactivate</button>
                      <button
                        (click)="confirmDeactivateId.set(null)"
                        class="text-[11px] text-gray-500 hover:text-gray-700 px-2 py-1 rounded-md transition-colors"
                      >Cancel</button>
                    </div>
                  } @else {
                    <button
                      (click)="confirmDeactivateId.set(profile.id)"
                      class="text-[11px] text-red-500 hover:text-red-700 font-medium px-3 py-1.5 border border-red-200 hover:bg-red-50 rounded-lg transition-colors"
                    >Deactivate</button>
                  }
                }
              </div>
            }
          </div>

          <p class="text-[10px] text-gray-400 mt-3 italic">
            Note: The default "Self" profile cannot be deactivated.
          </p>
        </div>
      }

      <!-- ============================================ -->
      <!-- Section D: Deactivated Profiles              -->
      <!-- ============================================ -->
      @if (deactivatedProfiles().length > 0) {
        <div class="card p-5">
          <h2 class="text-sm font-semibold text-gray-800 mb-3 flex items-center gap-1.5">
            <svg class="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
            </svg>
            Deactivated Profiles
          </h2>

          <div class="space-y-2">
            @for (profile of deactivatedProfiles(); track profile.id) {
              <div class="flex items-center justify-between p-3 bg-gray-50 rounded-lg opacity-70">
                <div class="flex items-center gap-2.5">
                  <span class="text-lg grayscale">{{ profile.avatar_emoji }}</span>
                  <div>
                    <span class="text-sm font-medium text-gray-500">{{ profile.name }}</span>
                    <span class="text-xs text-gray-400 ml-1.5">({{ getRelationshipLabel(profile.relationship) }})</span>
                  </div>
                </div>
                <button
                  (click)="reactivate(profile.id)"
                  class="text-[11px] text-primary-600 hover:text-primary-700 font-medium px-3 py-1.5 border border-primary-200 hover:bg-primary-50 rounded-lg transition-colors"
                >Reactivate</button>
              </div>
            }
          </div>
        </div>
      }

    </div>
  `,
})
export class ProfilesComponent implements OnInit {
  // Constants
  relationshipOptions = RELATIONSHIP_OPTIONS;
  avatarOptions = PROFILE_AVATARS;
  colorOptions = PROFILE_COLORS;
  genderOptions = GENDER_OPTIONS;
  bloodTypeOptions = BLOOD_TYPE_OPTIONS;

  // Form state
  showForm = signal(false);
  showHealthDetails = signal(false);
  editingProfile = signal<HealthProfile | null>(null);
  formData = signal<FormData>(this.emptyFormData());
  isSaving = signal(false);
  saveError = signal('');
  confirmDeactivateId = signal<string | null>(null);

  // Computed
  nonDefaultActive = computed(() =>
    this.profileService.activeProfiles().filter(p => !p.is_default)
  );

  deactivatedProfiles = computed(() =>
    this.profileService.profiles().filter(p => !p.is_active)
  );

  constructor(
    public profileService: HealthProfileService,
    private route: ActivatedRoute,
  ) {}

  ngOnInit(): void {
    // Handle ?action=add query param from header dropdown
    this.route.queryParams.subscribe(params => {
      if (params['action'] === 'add') {
        this.openAddForm();
      }
    });
  }

  getRelationshipLabel(rel: string): string {
    return RELATIONSHIP_LABELS[rel as ProfileRelationship] || rel;
  }

  switchTo(profileId: string): void {
    this.profileService.switchProfile(profileId);
  }

  toggleHealthDetails(): void {
    this.showHealthDetails.set(!this.showHealthDetails());
  }

  // ============================
  // Form methods
  // ============================

  openAddForm(): void {
    this.editingProfile.set(null);
    const activeCount = this.profileService.activeProfiles().length;
    this.formData.set({
      name: '',
      relationship: 'other',
      avatar_emoji: '\u{1F464}',
      color: PROFILE_COLORS[activeCount % PROFILE_COLORS.length].value,
      date_of_birth: '',
      gender: '',
      blood_type: '',
      height_cm: null,
      weight_kg: null,
    });
    this.saveError.set('');
    this.showHealthDetails.set(false);
    this.showForm.set(true);
  }

  openEditForm(profile: HealthProfile): void {
    this.editingProfile.set(profile);
    this.formData.set({
      name: profile.name,
      relationship: profile.relationship,
      avatar_emoji: profile.avatar_emoji,
      color: profile.color,
      date_of_birth: profile.date_of_birth || '',
      gender: profile.gender || '',
      blood_type: profile.blood_type || '',
      height_cm: profile.height_cm || null,
      weight_kg: profile.weight_kg || null,
    });
    this.saveError.set('');
    this.showHealthDetails.set(!!(profile.date_of_birth || profile.gender || profile.blood_type || profile.height_cm || profile.weight_kg));
    this.showForm.set(true);
  }

  updateForm(key: string, value: any): void {
    this.formData.update(d => ({ ...d, [key]: value }));
  }

  async saveProfile(): Promise<void> {
    this.isSaving.set(true);
    this.saveError.set('');

    try {
      const data = this.formData();
      const editing = this.editingProfile();

      if (editing) {
        await this.profileService.updateProfile(editing.id, {
          name: data.name,
          relationship: data.relationship,
          avatar_emoji: data.avatar_emoji,
          color: data.color,
          date_of_birth: data.date_of_birth || null,
          gender: (data.gender || null) as any,
          blood_type: data.blood_type || null,
          height_cm: data.height_cm,
          weight_kg: data.weight_kg,
        });
      } else {
        await this.profileService.createProfile({
          name: data.name,
          relationship: data.relationship,
          avatar_emoji: data.avatar_emoji,
          color: data.color,
          date_of_birth: data.date_of_birth || null,
          gender: data.gender || null,
          blood_type: data.blood_type || null,
          height_cm: data.height_cm,
          weight_kg: data.weight_kg,
        });
      }

      this.showForm.set(false);
    } catch (err: any) {
      console.error('[Profiles] Save error:', err);
      this.saveError.set(err?.message || 'Failed to save profile. Please try again.');
    } finally {
      this.isSaving.set(false);
    }
  }

  // ============================
  // Deactivate / Reactivate
  // ============================

  async confirmDeactivate(profileId: string): Promise<void> {
    try {
      await this.profileService.deactivateProfile(profileId);
      this.confirmDeactivateId.set(null);
    } catch (err: any) {
      console.error('[Profiles] Deactivate error:', err);
    }
  }

  async reactivate(profileId: string): Promise<void> {
    try {
      await this.profileService.reactivateProfile(profileId);
    } catch (err: any) {
      console.error('[Profiles] Reactivate error:', err);
    }
  }

  // ============================
  // Helpers
  // ============================

  private emptyFormData(): FormData {
    return {
      name: '',
      relationship: 'other',
      avatar_emoji: '\u{1F464}',
      color: '#3b82f6',
      date_of_birth: '',
      gender: '',
      blood_type: '',
      height_cm: null,
      weight_kg: null,
    };
  }
}
