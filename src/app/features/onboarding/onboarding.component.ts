// ============================
// Onboarding Component — Guided First-Time Setup
// ============================
// Mobile-first onboarding wizard with 6 steps:
// 0: Welcome, 1: Profile, 2: Conditions, 3: Medications, 4: Blood Report, 5: Complete
// Standalone, signal-based, inline template. Saves per step.

import {
  Component, OnInit, signal, computed, inject, ViewChild, ElementRef, ChangeDetectorRef,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { SupabaseService } from '../../core/services/supabase.service';
import { HealthProfileService } from '../../core/services/health-profile.service';
import { SettingsService } from '../../core/services/settings.service';
import { NotificationService } from '../../core/services/notification.service';
import { MedicationsService } from '../../core/services/medications.service';
import { MedicinesDatabaseService } from '../../core/services/medicines-database.service';
import { RecordsService } from '../../core/services/records.service';
import { MASTER_CONDITIONS, BLOOD_TYPES } from '../../core/constants/conditions';
import { Medicine } from '../../core/models/medicine.model';

type OnboardingStep = 0 | 1 | 2 | 3 | 4 | 5;

interface MedEntry {
  name: string;
  dosage: string;
  frequency: string;
  medicine_id?: string;
}

@Component({
  selector: 'app-onboarding',
  standalone: true,
  imports: [FormsModule],
  template: `
    <!-- Full-screen onboarding (no sidebar/header) -->
    <div class="min-h-screen bg-gradient-to-br from-primary-800 via-primary-700 to-primary-900 flex flex-col">

      <!-- Top bar with progress -->
      @if (step() > 0 && step() < 5) {
        <div class="px-4 pt-4 pb-2 sm:px-6">
          <div class="max-w-lg mx-auto">
            <!-- Step indicator -->
            <div class="flex items-center justify-between mb-2">
              <button (click)="prevStep()" class="text-white/70 hover:text-white transition-colors p-1 -ml-1">
                <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/>
                </svg>
              </button>
              <span class="text-white/60 text-xs font-medium">Step {{ step() }} of 4</span>
              <button (click)="skipStep()" class="text-white/60 hover:text-white text-xs font-medium transition-colors px-2 py-1">
                Skip
              </button>
            </div>
            <!-- Progress bar -->
            <div class="h-1.5 bg-white/10 rounded-full overflow-hidden">
              <div class="h-full bg-white/80 rounded-full transition-all duration-500 ease-out"
                   [style.width.%]="progressPercent()"></div>
            </div>
          </div>
        </div>
      }

      <!-- Main content area -->
      <div class="flex-1 flex items-start justify-center px-4 py-6 sm:px-6 overflow-y-auto">
        <div class="w-full max-w-lg">

          <!-- ==================== STEP 0: Welcome ==================== -->
          @if (step() === 0) {
            <div class="text-center animate-fade-in">
              <!-- Logo / Icon -->
              <div class="inline-flex items-center justify-center w-20 h-20 bg-white/10 backdrop-blur-sm rounded-3xl mb-6 border border-white/10 shadow-xl">
                <svg class="w-10 h-10 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733-.715-1.607-2.377-2.733-4.313-2.733C5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"/>
                </svg>
              </div>

              <h1 class="text-2xl sm:text-3xl font-bold text-white mb-3">Welcome to HealthGuard</h1>
              <p class="text-primary-200 text-sm sm:text-base mb-8 max-w-sm mx-auto leading-relaxed">
                Let's set up your health profile in under 5 minutes.
                You can skip any step and come back later.
              </p>

              <!-- Pre-filled info from Google -->
              @if (userName()) {
                <div class="bg-white/10 backdrop-blur-sm rounded-xl p-4 mb-8 border border-white/10 max-w-xs mx-auto">
                  <div class="flex items-center gap-3">
                    @if (userAvatar()) {
                      <img [src]="userAvatar()" alt="" class="w-10 h-10 rounded-full">
                    } @else {
                      <div class="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center text-white font-bold text-lg">
                        {{ userName()!.charAt(0).toUpperCase() }}
                      </div>
                    }
                    <div class="text-left">
                      <p class="text-white font-semibold text-sm">{{ userName() }}</p>
                      <p class="text-primary-300 text-xs">{{ userEmail() }}</p>
                    </div>
                  </div>
                </div>
              }

              <button (click)="nextStep()"
                      class="w-full max-w-xs mx-auto px-6 py-3.5 bg-white text-primary-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-all shadow-lg hover:shadow-xl active:scale-[0.98]">
                Let's Get Started
              </button>

              <button (click)="skipAll()"
                      class="mt-4 text-white/50 hover:text-white/80 text-xs transition-colors block mx-auto">
                I'll do this later
              </button>
            </div>
          }

          <!-- ==================== STEP 1: Profile ==================== -->
          @if (step() === 1) {
            <div class="animate-fade-in">
              <div class="text-center mb-6">
                <div class="inline-flex items-center justify-center w-12 h-12 bg-white/10 rounded-2xl mb-3 border border-white/10">
                  <svg class="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M15.75 6a3.75 3.75 0 11-7.5 0 3.75 3.75 0 017.5 0zM4.501 20.118a7.5 7.5 0 0114.998 0A17.933 17.933 0 0112 21.75c-2.676 0-5.216-.584-7.499-1.632z"/>
                  </svg>
                </div>
                <h2 class="text-xl font-bold text-white mb-1">Basic Profile</h2>
                <p class="text-primary-200 text-xs">Helps personalize health insights for you</p>
              </div>

              <div class="bg-white rounded-2xl shadow-xl p-5 space-y-4">
                <!-- Name -->
                <div>
                  <label class="block text-xs font-semibold text-gray-600 mb-1">Full Name</label>
                  <input type="text" [(ngModel)]="profileName"
                         class="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                         placeholder="Your name">
                </div>

                <!-- Date of Birth -->
                <div>
                  <label class="block text-xs font-semibold text-gray-600 mb-1">Date of Birth</label>
                  <input type="date" [(ngModel)]="profileDob"
                         class="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none">
                </div>

                <!-- Gender -->
                <div>
                  <label class="block text-xs font-semibold text-gray-600 mb-1">Gender</label>
                  <div class="grid grid-cols-3 gap-2">
                    @for (g of genderOptions; track g.value) {
                      <button type="button"
                              (click)="profileGender = g.value"
                              class="px-3 py-2.5 rounded-lg text-sm font-medium border transition-all"
                              [class]="profileGender === g.value
                                ? 'bg-primary-50 border-primary-500 text-primary-700'
                                : 'bg-white border-gray-200 text-gray-600 hover:border-gray-300'">
                        {{ g.label }}
                      </button>
                    }
                  </div>
                </div>

                <!-- Blood Type -->
                <div>
                  <label class="block text-xs font-semibold text-gray-600 mb-1">Blood Type <span class="text-gray-400 font-normal">(optional)</span></label>
                  <div class="flex flex-wrap gap-1.5">
                    @for (bt of bloodTypes; track bt) {
                      <button type="button"
                              (click)="profileBloodType = profileBloodType === bt ? '' : bt"
                              class="px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-all"
                              [class]="profileBloodType === bt
                                ? 'bg-primary-50 border-primary-500 text-primary-700'
                                : 'bg-white border-gray-200 text-gray-500 hover:border-gray-300'">
                        {{ bt }}
                      </button>
                    }
                  </div>
                </div>

                <!-- Height & Weight -->
                <div class="grid grid-cols-2 gap-3">
                  <div>
                    <label class="block text-xs font-semibold text-gray-600 mb-1">Height (cm)</label>
                    <input type="number" [(ngModel)]="profileHeight" min="50" max="250"
                           class="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                           placeholder="170">
                  </div>
                  <div>
                    <label class="block text-xs font-semibold text-gray-600 mb-1">Weight (kg)</label>
                    <input type="number" [(ngModel)]="profileWeight" min="10" max="300"
                           class="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                           placeholder="70">
                  </div>
                </div>
              </div>

              <!-- Continue button -->
              <button (click)="saveProfile()" [disabled]="saving()"
                      class="w-full mt-5 px-6 py-3.5 bg-white text-primary-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-all shadow-lg disabled:opacity-50 active:scale-[0.98]">
                @if (saving()) {
                  <span class="inline-flex items-center gap-2">
                    <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                    </svg>
                    Saving...
                  </span>
                } @else {
                  Continue
                }
              </button>
            </div>
          }

          <!-- ==================== STEP 2: Conditions ==================== -->
          @if (step() === 2) {
            <div class="animate-fade-in">
              <div class="text-center mb-6">
                <div class="inline-flex items-center justify-center w-12 h-12 bg-white/10 rounded-2xl mb-3 border border-white/10">
                  <svg class="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9 12h3.75M9 15h3.75M9 18h3.75m3 .75H18a2.25 2.25 0 002.25-2.25V6.108c0-1.135-.845-2.098-1.976-2.192a48.424 48.424 0 00-1.123-.08m-5.801 0c-.065.21-.1.433-.1.664 0 .414.336.75.75.75h4.5a.75.75 0 00.75-.75 2.25 2.25 0 00-.1-.664m-5.8 0A2.251 2.251 0 0113.5 2.25H15a2.25 2.25 0 012.15 1.586m-5.8 0c-.376.023-.75.05-1.124.08C9.095 4.01 8.25 4.973 8.25 6.108V8.25m0 0H4.875c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75c.621 0 1.125-.504 1.125-1.125V9.375c0-.621-.504-1.125-1.125-1.125H8.25zM6.75 12h.008v.008H6.75V12zm0 3h.008v.008H6.75V15zm0 3h.008v.008H6.75V18z"/>
                  </svg>
                </div>
                <h2 class="text-xl font-bold text-white mb-1">Health Conditions</h2>
                <p class="text-primary-200 text-xs">Select any diagnosed conditions — helps our AI give safer advice</p>
              </div>

              <div class="bg-white rounded-2xl shadow-xl p-5">
                <!-- Common conditions as chips -->
                <div class="flex flex-wrap gap-2 mb-4">
                  @for (cond of masterConditions; track cond) {
                    <button type="button"
                            (click)="toggleCondition(cond)"
                            class="px-3 py-1.5 rounded-full text-xs font-medium border transition-all"
                            [class]="isConditionSelected(cond)
                              ? 'bg-primary-100 border-primary-400 text-primary-700'
                              : 'bg-gray-50 border-gray-200 text-gray-600 hover:border-gray-300'">
                      @if (isConditionSelected(cond)) {
                        <span class="mr-0.5">✓</span>
                      }
                      {{ cond }}
                    </button>
                  }
                </div>

                <!-- Custom condition input -->
                <div class="border-t border-gray-100 pt-3">
                  <label class="block text-xs font-semibold text-gray-600 mb-1.5">Other condition</label>
                  <div class="flex gap-2">
                    <input type="text" [(ngModel)]="customCondition"
                           (keydown.enter)="addCustomCondition()"
                           class="flex-1 px-3 py-2 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none"
                           placeholder="Type condition name...">
                    <button (click)="addCustomCondition()" [disabled]="!customCondition.trim()"
                            class="px-3 py-2 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 disabled:opacity-40 transition-colors">
                      Add
                    </button>
                  </div>
                </div>

                <!-- Selected count -->
                @if (selectedConditions().length > 0) {
                  <div class="mt-3 text-xs text-gray-500">
                    {{ selectedConditions().length }} condition{{ selectedConditions().length > 1 ? 's' : '' }} selected
                  </div>
                }
              </div>

              <button (click)="saveConditions()" [disabled]="saving()"
                      class="w-full mt-5 px-6 py-3.5 bg-white text-primary-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-all shadow-lg disabled:opacity-50 active:scale-[0.98]">
                @if (saving()) {
                  <span class="inline-flex items-center gap-2">
                    <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                    </svg>
                    Saving...
                  </span>
                } @else {
                  {{ selectedConditions().length > 0 ? 'Continue' : 'None — Continue' }}
                }
              </button>
            </div>
          }

          <!-- ==================== STEP 3: Medications ==================== -->
          @if (step() === 3) {
            <div class="animate-fade-in">
              <div class="text-center mb-6">
                <div class="inline-flex items-center justify-center w-12 h-12 bg-white/10 rounded-2xl mb-3 border border-white/10">
                  <svg class="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M9.75 3.104v5.714a2.25 2.25 0 01-.659 1.591L5 14.5M9.75 3.104c-.251.023-.501.05-.75.082m.75-.082a24.301 24.301 0 014.5 0m0 0v5.714c0 .597.237 1.17.659 1.591L19.8 15.3M14.25 3.104c.251.023.501.05.75.082M19.8 15.3l-1.57.393A9.065 9.065 0 0112 15a9.065 9.065 0 00-6.23.693L5 14.5m14.8.8l1.402 1.402c1.232 1.232.65 3.318-1.067 3.611A48.309 48.309 0 0112 21c-2.773 0-5.491-.235-8.135-.687-1.718-.293-2.3-2.379-1.067-3.61L5 14.5"/>
                  </svg>
                </div>
                <h2 class="text-xl font-bold text-white mb-1">Current Medications</h2>
                <p class="text-primary-200 text-xs">Add any medicines you take regularly</p>
              </div>

              <div class="bg-white rounded-2xl shadow-xl p-5">
                <!-- Medicine search -->
                <div class="mb-4">
                  <label class="block text-xs font-semibold text-gray-600 mb-1.5">Search medicine</label>
                  <div class="relative">
                    <input type="text" [(ngModel)]="medSearchTerm"
                           (ngModelChange)="onMedSearch($event)"
                           (focus)="showMedResults.set(true)"
                           class="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-primary-500 focus:border-primary-500 outline-none pr-8"
                           placeholder="Type medicine name (e.g., Metformin)">
                    @if (medSearching()) {
                      <svg class="absolute right-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                      </svg>
                    }
                  </div>

                  <!-- Search results dropdown -->
                  @if (showMedResults() && medResults().length > 0) {
                    <div class="mt-1 max-h-[180px] overflow-y-auto bg-white border border-gray-200 rounded-lg shadow-lg z-50 relative">
                      @for (med of medResults(); track med.id) {
                        <button type="button"
                                (click)="selectMedicine(med)"
                                class="w-full text-left px-3 py-2 text-sm hover:bg-primary-50 transition-colors border-b border-gray-50 last:border-0">
                          <span class="font-medium text-gray-800">{{ med.brand_name }}</span>
                          @if (med.generic_composition?.length) {
                            <span class="text-gray-400 text-xs ml-1">
                              ({{ med.generic_composition[0].salt }}{{ med.generic_composition.length > 1 ? ' +' + (med.generic_composition.length - 1) : '' }})
                            </span>
                          }
                        </button>
                      }
                    </div>
                  }

                  <!-- No results + custom -->
                  @if (showMedResults() && medResults().length === 0 && medSearchTerm.length >= 2 && !medSearching()) {
                    <div class="mt-1 bg-white border border-gray-200 rounded-lg shadow-lg p-3">
                      <p class="text-xs text-gray-500 mb-1">No matches found</p>
                      <button type="button" (click)="addCustomMedicine()"
                              class="text-xs text-primary-600 hover:text-primary-700 font-medium">
                        + Add "{{ medSearchTerm }}" manually
                      </button>
                    </div>
                  }
                </div>

                <!-- Dosage + Frequency quick inputs (visible when a medicine is selected) -->
                @if (pendingMedName()) {
                  <div class="bg-primary-50 rounded-lg p-3 mb-4 border border-primary-100">
                    <p class="text-xs font-semibold text-primary-700 mb-2">{{ pendingMedName() }}</p>
                    <div class="grid grid-cols-2 gap-2">
                      <input type="text" [(ngModel)]="pendingMedDosage"
                             class="px-2.5 py-2 text-xs border border-primary-200 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none bg-white"
                             placeholder="Dosage (e.g., 500mg)">
                      <select [(ngModel)]="pendingMedFreq"
                              class="px-2.5 py-2 text-xs border border-primary-200 rounded-lg focus:ring-2 focus:ring-primary-500 outline-none bg-white">
                        <option value="">Frequency</option>
                        <option value="Once daily">Once daily</option>
                        <option value="Twice daily">Twice daily</option>
                        <option value="Three times daily">Three times daily</option>
                        <option value="Once weekly">Once weekly</option>
                        <option value="As needed">As needed</option>
                      </select>
                    </div>
                    <div class="flex gap-2 mt-2">
                      <button (click)="confirmAddMed()"
                              class="flex-1 px-3 py-1.5 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700 transition-colors">
                        Add
                      </button>
                      <button (click)="cancelPendingMed()"
                              class="px-3 py-1.5 bg-white text-gray-600 rounded-lg text-xs font-medium border border-gray-200 hover:bg-gray-50 transition-colors">
                        Cancel
                      </button>
                    </div>
                  </div>
                }

                <!-- Added medications list -->
                @if (addedMeds().length > 0) {
                  <div class="space-y-2">
                    <p class="text-xs font-semibold text-gray-600">Added ({{ addedMeds().length }})</p>
                    @for (med of addedMeds(); track med.name; let i = $index) {
                      <div class="flex items-center gap-2 bg-gray-50 rounded-lg px-3 py-2">
                        <div class="flex-1 min-w-0">
                          <p class="text-sm font-medium text-gray-800 truncate">{{ med.name }}</p>
                          <p class="text-xs text-gray-500">
                            {{ med.dosage || 'No dosage' }}
                            @if (med.frequency) { · {{ med.frequency }} }
                          </p>
                        </div>
                        <button (click)="removeMed(i)" class="p-1 text-gray-400 hover:text-red-500 transition-colors shrink-0">
                          <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                            <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                          </svg>
                        </button>
                      </div>
                    }
                  </div>
                } @else {
                  <div class="text-center py-4">
                    <p class="text-xs text-gray-400">No medications added yet</p>
                  </div>
                }
              </div>

              <button (click)="saveMedications()" [disabled]="saving()"
                      class="w-full mt-5 px-6 py-3.5 bg-white text-primary-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-all shadow-lg disabled:opacity-50 active:scale-[0.98]">
                @if (saving()) {
                  <span class="inline-flex items-center gap-2">
                    <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                    </svg>
                    Saving...
                  </span>
                } @else {
                  {{ addedMeds().length > 0 ? 'Continue' : 'None — Continue' }}
                }
              </button>
            </div>
          }

          <!-- ==================== STEP 4: Blood Report ==================== -->
          @if (step() === 4) {
            <div class="animate-fade-in">
              <div class="text-center mb-6">
                <div class="inline-flex items-center justify-center w-12 h-12 bg-white/10 rounded-2xl mb-3 border border-white/10">
                  <svg class="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 00-3.375-3.375h-1.5A1.125 1.125 0 0113.5 7.125v-1.5a3.375 3.375 0 00-3.375-3.375H8.25m2.25 0H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 00-9-9z"/>
                  </svg>
                </div>
                <h2 class="text-xl font-bold text-white mb-1">Upload Blood Report</h2>
                <p class="text-primary-200 text-xs">Our AI will extract and analyze your results</p>
              </div>

              <div class="bg-white rounded-2xl shadow-xl p-5">
                @if (!uploadedFile()) {
                  <!-- Upload area -->
                  <div class="border-2 border-dashed border-gray-200 rounded-xl p-6 text-center cursor-pointer hover:border-primary-300 hover:bg-primary-50/30 transition-all"
                       (click)="fileInput.click()"
                       (dragover)="onDragOver($event)"
                       (drop)="onFileDrop($event)">
                    <input #fileInput type="file" class="hidden" accept=".pdf,.jpg,.jpeg,.png"
                           (change)="onFileSelected($event)">
                    <svg class="w-10 h-10 text-gray-300 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5"/>
                    </svg>
                    <p class="text-sm font-medium text-gray-600 mb-1">Tap to upload or drag file here</p>
                    <p class="text-xs text-gray-400">PDF, JPG, PNG — Max 10MB</p>
                  </div>
                } @else {
                  <!-- Uploaded file preview -->
                  <div class="flex items-center gap-3 bg-green-50 rounded-xl p-4 border border-green-100">
                    <div class="w-10 h-10 rounded-lg bg-green-100 flex items-center justify-center shrink-0">
                      <svg class="w-5 h-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5"/>
                      </svg>
                    </div>
                    <div class="flex-1 min-w-0">
                      <p class="text-sm font-medium text-gray-800 truncate">{{ uploadedFileName() }}</p>
                      <p class="text-xs text-green-600">Ready to upload</p>
                    </div>
                    <button (click)="clearUploadedFile()" class="p-1 text-gray-400 hover:text-red-500 transition-colors">
                      <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                      </svg>
                    </button>
                  </div>

                  @if (uploading()) {
                    <div class="mt-4 text-center">
                      <svg class="w-8 h-8 text-primary-600 animate-spin mx-auto mb-2" fill="none" viewBox="0 0 24 24">
                        <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                        <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                      </svg>
                      <p class="text-sm text-gray-600">Uploading and processing...</p>
                      <p class="text-xs text-gray-400 mt-1">This may take 30-60 seconds</p>
                    </div>
                  }
                }
              </div>

              <button (click)="saveBloodReport()" [disabled]="saving() || uploading()"
                      class="w-full mt-5 px-6 py-3.5 bg-white text-primary-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-all shadow-lg disabled:opacity-50 active:scale-[0.98]">
                @if (saving() || uploading()) {
                  <span class="inline-flex items-center gap-2">
                    <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                    </svg>
                    Processing...
                  </span>
                } @else {
                  {{ uploadedFile() ? 'Upload & Continue' : 'Skip — Continue' }}
                }
              </button>
            </div>
          }

          <!-- ==================== STEP 5: Complete ==================== -->
          @if (step() === 5) {
            <div class="text-center animate-fade-in">
              <!-- Celebration icon -->
              <div class="inline-flex items-center justify-center w-20 h-20 bg-green-500/20 backdrop-blur-sm rounded-3xl mb-6 border border-green-400/20 shadow-xl">
                <svg class="w-10 h-10 text-green-300" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M9 12.75L11.25 15 15 9.75M21 12c0 1.268-.63 2.39-1.593 3.068a3.745 3.745 0 01-1.043 3.296 3.745 3.745 0 01-3.296 1.043A3.745 3.745 0 0112 21c-1.268 0-2.39-.63-3.068-1.593a3.746 3.746 0 01-3.296-1.043 3.745 3.745 0 01-1.043-3.296A3.745 3.745 0 013 12c0-1.268.63-2.39 1.593-3.068a3.745 3.745 0 011.043-3.296 3.746 3.746 0 013.296-1.043A3.746 3.746 0 0112 3c1.268 0 2.39.63 3.068 1.593a3.746 3.746 0 013.296 1.043 3.746 3.746 0 011.043 3.296A3.745 3.745 0 0121 12z"/>
                </svg>
              </div>

              <h1 class="text-2xl sm:text-3xl font-bold text-white mb-3">You're All Set!</h1>
              <p class="text-primary-200 text-sm sm:text-base mb-2 max-w-sm mx-auto leading-relaxed">
                Your health profile is ready. HealthGuard will now personalize insights based on your data.
              </p>

              <!-- Summary of what was added -->
              <div class="bg-white/10 backdrop-blur-sm rounded-xl p-4 mb-8 border border-white/10 max-w-xs mx-auto text-left">
                <div class="space-y-2">
                  @if (profileSaved()) {
                    <div class="flex items-center gap-2 text-sm text-white/80">
                      <svg class="w-4 h-4 text-green-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5"/>
                      </svg>
                      Profile saved
                    </div>
                  }
                  @if (conditionsSaved()) {
                    <div class="flex items-center gap-2 text-sm text-white/80">
                      <svg class="w-4 h-4 text-green-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5"/>
                      </svg>
                      {{ selectedConditions().length }} condition{{ selectedConditions().length !== 1 ? 's' : '' }} added
                    </div>
                  }
                  @if (medsSaved()) {
                    <div class="flex items-center gap-2 text-sm text-white/80">
                      <svg class="w-4 h-4 text-green-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5"/>
                      </svg>
                      {{ addedMeds().length }} medication{{ addedMeds().length !== 1 ? 's' : '' }} added
                    </div>
                  }
                  @if (reportSaved()) {
                    <div class="flex items-center gap-2 text-sm text-white/80">
                      <svg class="w-4 h-4 text-green-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5"/>
                      </svg>
                      Blood report uploaded
                    </div>
                  }
                  @if (!profileSaved() && !conditionsSaved() && !medsSaved() && !reportSaved()) {
                    <p class="text-sm text-white/60">You can add your health data anytime from the dashboard.</p>
                  }
                </div>
              </div>

              <button (click)="goToDashboard()"
                      class="w-full max-w-xs mx-auto px-6 py-3.5 bg-white text-primary-700 rounded-xl text-sm font-bold hover:bg-gray-50 transition-all shadow-lg hover:shadow-xl active:scale-[0.98]">
                Go to Dashboard
              </button>
            </div>
          }

        </div>
      </div>
    </div>
  `,
  styles: [`
    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(12px); }
      to { opacity: 1; transform: translateY(0); }
    }
    .animate-fade-in {
      animation: fadeIn 0.35s ease-out;
    }
  `],
})
export class OnboardingComponent implements OnInit {
  // ============================
  // Injected services
  // ============================
  private supabase = inject(SupabaseService);
  private healthProfileService = inject(HealthProfileService);
  private settingsService = inject(SettingsService);
  private notifications = inject(NotificationService);
  private medicationsService = inject(MedicationsService);
  private medicinesDb = inject(MedicinesDatabaseService);
  private recordsService = inject(RecordsService);
  private router = inject(Router);
  private cdr = inject(ChangeDetectorRef);

  @ViewChild('fileInput') fileInputRef!: ElementRef<HTMLInputElement>;

  // ============================
  // Step state
  // ============================
  step = signal<OnboardingStep>(0);
  saving = signal(false);
  uploading = signal(false);

  // Progress: 4 content steps (1-4) plus welcome (0) and complete (5)
  progressPercent = computed(() => (this.step() / 4) * 100);

  // ============================
  // User metadata from Google auth
  // ============================
  userName = signal<string | null>(null);
  userEmail = signal<string | null>(null);
  userAvatar = signal<string | null>(null);

  // ============================
  // Step 1: Profile
  // ============================
  profileName = '';
  profileDob = '';
  profileGender = '';
  profileBloodType = '';
  profileHeight: number | null = null;
  profileWeight: number | null = null;
  profileSaved = signal(false);

  genderOptions = [
    { label: 'Male', value: 'male' },
    { label: 'Female', value: 'female' },
    { label: 'Other', value: 'other' },
  ];
  bloodTypes = BLOOD_TYPES.filter(b => b !== 'unknown');

  // ============================
  // Step 2: Conditions
  // ============================
  masterConditions = MASTER_CONDITIONS;
  selectedConditions = signal<string[]>([]);
  customCondition = '';
  conditionsSaved = signal(false);

  // ============================
  // Step 3: Medications
  // ============================
  medSearchTerm = '';
  medResults = signal<Medicine[]>([]);
  medSearching = signal(false);
  showMedResults = signal(false);
  addedMeds = signal<MedEntry[]>([]);
  pendingMedName = signal<string>('');
  pendingMedId = signal<string>('');
  pendingMedDosage = '';
  pendingMedFreq = '';
  medsSaved = signal(false);
  private medSearchTimeout: any;

  // ============================
  // Step 4: Blood Report
  // ============================
  uploadedFile = signal<File | null>(null);
  uploadedFileName = signal('');
  reportSaved = signal(false);

  // ============================
  // Lifecycle
  // ============================

  async ngOnInit() {
    // Load user metadata from auth (Google)
    try {
      const { data } = await this.supabase.getSession();
      const user = data.session?.user;
      if (user) {
        const meta = user.user_metadata;
        this.userName.set(meta?.['full_name'] || meta?.['name'] || null);
        this.userEmail.set(user.email || null);
        this.userAvatar.set(meta?.['avatar_url'] || meta?.['picture'] || null);

        // Pre-fill profile name from Google
        if (meta?.['full_name'] || meta?.['name']) {
          this.profileName = meta['full_name'] || meta['name'];
        }
      }

      // Ensure health profile service is initialized
      if (!this.healthProfileService.initialized()) {
        await this.healthProfileService.initialize();
      }

      // Pre-fill profile fields from existing profile
      const profile = this.healthProfileService.activeProfile();
      if (profile) {
        if (profile.name && profile.name !== 'Self') {
          this.profileName = profile.name;
        }
        if (profile.date_of_birth) this.profileDob = profile.date_of_birth;
        if (profile.gender) this.profileGender = profile.gender;
        if (profile.blood_type) this.profileBloodType = profile.blood_type;
        if (profile.height_cm) this.profileHeight = profile.height_cm;
        if (profile.weight_kg) this.profileWeight = profile.weight_kg;
      }

      // Check if already completed onboarding — resume from last step
      const settings = await this.settingsService.getSettings() as any;
      if (settings?.onboarding_completed) {
        // Already done — redirect to dashboard
        this.router.navigate(['/dashboard']);
        return;
      }
      if (settings?.onboarding_step && settings.onboarding_step > 0) {
        // Resume from where they left off
        this.step.set(Math.min(settings.onboarding_step, 4) as OnboardingStep);
      }
    } catch (err) {
      console.error('[Onboarding] init error:', err);
    }
  }

  // ============================
  // Navigation
  // ============================

  nextStep(): void {
    const next = Math.min(this.step() + 1, 5) as OnboardingStep;
    this.step.set(next);
    this.saveOnboardingStep(next);
  }

  prevStep(): void {
    const prev = Math.max(this.step() - 1, 0) as OnboardingStep;
    this.step.set(prev);
  }

  skipStep(): void {
    this.nextStep();
    this.markSkipped();
  }

  skipAll(): void {
    this.markOnboardingComplete(true);
    this.router.navigate(['/dashboard']);
  }

  goToDashboard(): void {
    this.markOnboardingComplete(false);
    this.router.navigate(['/dashboard']);
  }

  // ============================
  // Step 1: Save Profile
  // ============================

  async saveProfile(): Promise<void> {
    this.saving.set(true);
    try {
      const profileId = this.healthProfileService.activeProfileId();
      if (!profileId) {
        this.notifications.error('No active profile found');
        return;
      }

      // Calculate age from DOB
      let age: number | null = null;
      if (this.profileDob) {
        const dob = new Date(this.profileDob);
        const now = new Date();
        age = now.getFullYear() - dob.getFullYear();
        const m = now.getMonth() - dob.getMonth();
        if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) {
          age--;
        }
      }

      await this.healthProfileService.updateProfile(profileId, {
        name: this.profileName.trim() || 'Self',
        date_of_birth: this.profileDob || null,
        age: age,
        gender: (this.profileGender || null) as any,
        blood_type: this.profileBloodType || null,
        height_cm: this.profileHeight,
        weight_kg: this.profileWeight,
      });

      this.profileSaved.set(true);
      this.nextStep();
    } catch (err: any) {
      console.error('[Onboarding] saveProfile error:', err);
      this.notifications.error('Failed to save profile');
    } finally {
      this.saving.set(false);
    }
  }

  // ============================
  // Step 2: Conditions
  // ============================

  toggleCondition(cond: string): void {
    this.selectedConditions.update(list => {
      if (list.includes(cond)) {
        return list.filter(c => c !== cond);
      }
      return [...list, cond];
    });
  }

  isConditionSelected(cond: string): boolean {
    return this.selectedConditions().includes(cond);
  }

  addCustomCondition(): void {
    const trimmed = this.customCondition.trim();
    if (!trimmed) return;
    if (!this.selectedConditions().includes(trimmed)) {
      this.selectedConditions.update(list => [...list, trimmed]);
      // Also add to master list for display
      if (!this.masterConditions.includes(trimmed)) {
        this.masterConditions = [...this.masterConditions, trimmed];
      }
    }
    this.customCondition = '';
  }

  async saveConditions(): Promise<void> {
    this.saving.set(true);
    try {
      const userId = await this.getUserId();
      const profileId = this.healthProfileService.activeProfileId();
      if (!userId || !profileId) {
        this.nextStep();
        return;
      }

      if (this.selectedConditions().length > 0) {
        // Load existing conditions to avoid duplicates
        const { data: existing } = await this.supabase
          .from('medical_conditions')
          .select('condition_name')
          .eq('user_id', userId)
          .eq('profile_id', profileId)
          .eq('is_active', true);

        const existingNames = new Set((existing ?? []).map((c: any) => c.condition_name.toLowerCase()));

        // Insert only new conditions
        const newConditions = this.selectedConditions()
          .filter(c => !existingNames.has(c.toLowerCase()));

        if (newConditions.length > 0) {
          const inserts = newConditions.map(c => ({
            user_id: userId,
            profile_id: profileId,
            condition_name: c,
            is_custom: !MASTER_CONDITIONS.includes(c),
            is_active: true,
          }));

          const { error } = await this.supabase
            .from('medical_conditions')
            .insert(inserts);

          if (error) {
            console.error('[Onboarding] saveConditions error:', error);
            this.notifications.error('Failed to save some conditions');
          }
        }

        this.conditionsSaved.set(true);
      }

      this.nextStep();
    } catch (err: any) {
      console.error('[Onboarding] saveConditions error:', err);
      this.notifications.error('Failed to save conditions');
    } finally {
      this.saving.set(false);
    }
  }

  // ============================
  // Step 3: Medications
  // ============================

  async onMedSearch(term: string): Promise<void> {
    clearTimeout(this.medSearchTimeout);
    if (term.length < 2) {
      this.medResults.set([]);
      this.showMedResults.set(false);
      return;
    }

    this.showMedResults.set(true);
    this.medSearching.set(true);

    this.medSearchTimeout = setTimeout(async () => {
      try {
        const results = await this.medicinesDb.searchMedicines(term, 10);
        this.medResults.set(results);
      } catch (err) {
        console.error('[Onboarding] medSearch error:', err);
        this.medResults.set([]);
      } finally {
        this.medSearching.set(false);
      }
    }, 300);
  }

  selectMedicine(med: Medicine): void {
    this.pendingMedName.set(med.brand_name);
    this.pendingMedId.set(med.id || '');
    this.pendingMedDosage = '';
    this.pendingMedFreq = '';
    this.medSearchTerm = '';
    this.medResults.set([]);
    this.showMedResults.set(false);
  }

  addCustomMedicine(): void {
    this.pendingMedName.set(this.medSearchTerm.trim());
    this.pendingMedId.set('');
    this.pendingMedDosage = '';
    this.pendingMedFreq = '';
    this.medSearchTerm = '';
    this.medResults.set([]);
    this.showMedResults.set(false);
  }

  confirmAddMed(): void {
    const name = this.pendingMedName();
    if (!name) return;

    // Check for duplicate
    if (this.addedMeds().some(m => m.name.toLowerCase() === name.toLowerCase())) {
      this.notifications.warning('This medication is already added');
      this.cancelPendingMed();
      return;
    }

    this.addedMeds.update(list => [...list, {
      name,
      dosage: this.pendingMedDosage.trim(),
      frequency: this.pendingMedFreq,
      medicine_id: this.pendingMedId() || undefined,
    }]);

    this.cancelPendingMed();
  }

  cancelPendingMed(): void {
    this.pendingMedName.set('');
    this.pendingMedId.set('');
    this.pendingMedDosage = '';
    this.pendingMedFreq = '';
  }

  removeMed(index: number): void {
    this.addedMeds.update(list => list.filter((_, i) => i !== index));
  }

  async saveMedications(): Promise<void> {
    this.saving.set(true);
    try {
      if (this.addedMeds().length > 0) {
        for (const med of this.addedMeds()) {
          await this.medicationsService.addMedication({
            medication_name: med.name,
            dosage: med.dosage || undefined,
            frequency: med.frequency || undefined,
            status: 'current' as any,
            source: 'manual' as any,
            medicine_id: med.medicine_id || undefined,
          });
        }
        this.medsSaved.set(true);
      }
      this.nextStep();
    } catch (err: any) {
      console.error('[Onboarding] saveMedications error:', err);
      this.notifications.error('Failed to save medications');
    } finally {
      this.saving.set(false);
    }
  }

  // ============================
  // Step 4: Blood Report
  // ============================

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) {
      this.setFile(input.files[0]);
    }
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
  }

  onFileDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    const files = event.dataTransfer?.files;
    if (files?.length) {
      this.setFile(files[0]);
    }
  }

  private setFile(file: File): void {
    const maxSize = 10 * 1024 * 1024; // 10MB
    if (file.size > maxSize) {
      this.notifications.error('File is too large. Maximum size is 10MB.');
      return;
    }

    const allowedTypes = ['application/pdf', 'image/jpeg', 'image/png', 'image/jpg'];
    if (!allowedTypes.includes(file.type)) {
      this.notifications.error('Invalid file type. Please upload PDF, JPG, or PNG.');
      return;
    }

    this.uploadedFile.set(file);
    this.uploadedFileName.set(file.name);
  }

  clearUploadedFile(): void {
    this.uploadedFile.set(null);
    this.uploadedFileName.set('');
    if (this.fileInputRef?.nativeElement) {
      this.fileInputRef.nativeElement.value = '';
    }
  }

  async saveBloodReport(): Promise<void> {
    const file = this.uploadedFile();
    if (!file) {
      // No file — skip to complete
      this.nextStep();
      return;
    }

    this.saving.set(true);
    this.uploading.set(true);
    try {
      // Upload file
      const storagePath = await this.recordsService.uploadFile(file);

      // Create record
      const record = await this.recordsService.createRecord({
        original_file_name: file.name,
        storage_path: storagePath,
      });

      // Trigger AI processing (fire-and-forget)
      await this.recordsService.triggerProcessing(record);

      this.reportSaved.set(true);
      this.nextStep();
    } catch (err: any) {
      console.error('[Onboarding] saveBloodReport error:', err);
      this.notifications.error('Failed to upload report. You can try again from Records.');
      // Still move forward
      this.nextStep();
    } finally {
      this.saving.set(false);
      this.uploading.set(false);
    }
  }

  // ============================
  // Onboarding tracking helpers
  // ============================

  private async saveOnboardingStep(stepNum: number): Promise<void> {
    try {
      await this.settingsService.saveSettings({
        onboarding_step: stepNum,
      } as any);
    } catch (err) {
      // Non-critical — don't block user flow
      console.warn('[Onboarding] saveOnboardingStep error:', err);
    }
  }

  private async markSkipped(): Promise<void> {
    try {
      await this.settingsService.saveSettings({
        onboarding_skipped: true,
      } as any);
    } catch (err) {
      console.warn('[Onboarding] markSkipped error:', err);
    }
  }

  private async markOnboardingComplete(skipped: boolean): Promise<void> {
    try {
      await this.settingsService.saveSettings({
        onboarding_completed: true,
        onboarding_skipped: skipped,
        onboarding_completed_at: new Date().toISOString(),
      } as any);
    } catch (err) {
      console.warn('[Onboarding] markComplete error:', err);
    }
  }

  private async getUserId(): Promise<string> {
    const { data } = await this.supabase.getSession();
    return data.session?.user?.id ?? '';
  }
}
