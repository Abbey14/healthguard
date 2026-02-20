import { Component, OnInit, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MedicinesDatabaseService } from '../../core/services/medicines-database.service';
import { MedicationsService } from '../../core/services/medications.service';
import { NotificationService } from '../../core/services/notification.service';
import { todayIST } from '../../shared/utils/date.utils';
import { SupabaseService } from '../../core/services/supabase.service';
import { Medicine, SaltComposition, DrugInteraction, formatComposition } from '../../core/models/medicine.model';
import {
  MedicationCategory,
  MEDICATION_CATEGORY_LABELS,
  MedicationType,
  MEDICATION_TYPE_LABELS,
  MedicationRecord,
  FREQUENCY_OPTIONS,
  TIMING_OPTIONS,
} from '../../core/models/medication.model';

type FilterTab = 'all' | 'medicines' | 'supplements' | 'ayurvedic' | 'verified';
type SortOption = 'name_asc' | 'most_scanned' | 'recently_added';
type ViewMode = 'list' | 'detail' | 'edit';

@Component({
  selector: 'app-medicine-database',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="max-w-6xl mx-auto animate-fade-in">

      <!-- ============================================ -->
      <!-- HEADER                                       -->
      <!-- ============================================ -->
      <div class="mb-6">
        <div class="bg-gradient-to-r from-primary-600 to-purple-600 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 class="font-display text-2xl font-bold text-white">Medicine Database</h1>
            <p class="text-sm text-white/80 mt-1">Community-powered, AI-verified reference database</p>
          </div>
          <button (click)="openAddNewModal()" class="min-h-[44px] px-5 py-2.5 bg-white/20 backdrop-blur-sm text-white rounded-xl text-sm font-semibold hover:bg-white/30 transition-colors shrink-0 flex items-center gap-2 border border-white/20">
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/>
            </svg>
            Add New
          </button>
        </div>
      </div>

      <!-- ============================================ -->
      <!-- SEARCH BAR                                   -->
      <!-- ============================================ -->
      <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 mb-5">
        <div class="relative">
          <svg class="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400 pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
          </svg>
          <input
            type="text"
            [ngModel]="searchTerm()"
            (ngModelChange)="onSearchInput($event)"
            placeholder="Search by brand name, salt composition, or manufacturer..."
            class="w-full pl-12 pr-10 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent bg-gray-50"
          />
          @if (searchTerm()) {
            <button
              (click)="clearSearch()"
              class="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors min-w-[44px] min-h-[44px] flex items-center justify-center -mr-2"
            >
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
              </svg>
            </button>
          }
        </div>
      </div>

      <!-- ============================================ -->
      <!-- FILTER TABS + SORT                           -->
      <!-- ============================================ -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div class="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
          @for (tab of filterTabs; track tab.id) {
            <button
              (click)="activeFilter.set(tab.id)"
              [class]="'min-h-[44px] px-4 py-2.5 rounded-full text-xs font-medium transition-all whitespace-nowrap ' +
                (activeFilter() === tab.id
                  ? 'bg-primary-600 text-white shadow-md font-semibold'
                  : 'bg-white text-gray-600 border border-gray-200 hover:border-primary-300 hover:text-primary-600')"
            >
              {{ tab.label }}
              @if (tab.id === 'all') {
                <span class="ml-1 opacity-70">({{ allMedicines().length }})</span>
              }
            </button>
          }
        </div>
        <div class="flex items-center gap-2 shrink-0">
          <label class="text-xs text-gray-500 font-medium">Sort:</label>
          <select
            [ngModel]="sortOption()"
            (ngModelChange)="sortOption.set($event)"
            class="min-h-[44px] px-3 py-2 border border-gray-200 rounded-xl text-xs text-gray-600 focus:outline-none focus:ring-2 focus:ring-primary-500 bg-white"
          >
            <option value="name_asc">Name A-Z</option>
            <option value="most_scanned">Most Scanned</option>
            <option value="recently_added">Recently Added</option>
          </select>
        </div>
      </div>

      <!-- ============================================ -->
      <!-- STATS BAR                                    -->
      <!-- ============================================ -->
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 text-center">
          <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-50 to-primary-100 flex items-center justify-center mx-auto mb-2">
            <svg class="w-5 h-5 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"/></svg>
          </div>
          <p class="text-xl font-bold text-primary-600">{{ stats().total }}</p>
          <p class="text-[11px] text-gray-500 font-medium mt-0.5">Total Medicines</p>
        </div>
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 text-center">
          <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-green-50 to-green-100 flex items-center justify-center mx-auto mb-2">
            <svg class="w-5 h-5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
          </div>
          <p class="text-xl font-bold text-accent-600">{{ stats().verified }}</p>
          <p class="text-[11px] text-gray-500 font-medium mt-0.5">Verified</p>
        </div>
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 text-center">
          <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-50 to-blue-100 flex items-center justify-center mx-auto mb-2">
            <svg class="w-5 h-5 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/></svg>
          </div>
          <p class="text-xl font-bold text-blue-600">{{ stats().aiIdentified }}</p>
          <p class="text-[11px] text-gray-500 font-medium mt-0.5">AI Identified</p>
        </div>
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 text-center">
          <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-purple-50 to-purple-100 flex items-center justify-center mx-auto mb-2">
            <svg class="w-5 h-5 text-purple-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/><path stroke-linecap="round" stroke-linejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
          </div>
          <p class="text-xl font-bold text-purple-600">{{ stats().totalScans }}</p>
          <p class="text-[11px] text-gray-500 font-medium mt-0.5">Total Scans</p>
        </div>
      </div>

      <!-- ============================================ -->
      <!-- LOADING STATE                                -->
      <!-- ============================================ -->
      @if (loading()) {
        <div class="space-y-3">
          @for (i of [1,2,3,4,5]; track i) {
            <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
              <div class="flex items-start gap-4">
                <div class="w-12 h-12 bg-gray-100 rounded-xl animate-pulse"></div>
                <div class="flex-1 space-y-2.5">
                  <div class="h-4 w-48 bg-gray-100 rounded animate-pulse"></div>
                  <div class="h-3 w-72 bg-gray-50 rounded animate-pulse"></div>
                  <div class="flex gap-2">
                    <div class="h-5 w-20 bg-gray-50 rounded-full animate-pulse"></div>
                    <div class="h-5 w-16 bg-gray-50 rounded-full animate-pulse"></div>
                    <div class="h-5 w-24 bg-gray-50 rounded-full animate-pulse"></div>
                  </div>
                </div>
              </div>
            </div>
          }
        </div>
      } @else {

        <!-- ============================================ -->
        <!-- MEDICINE CARDS LIST                          -->
        <!-- ============================================ -->
        @if (filteredMedicines().length === 0) {
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm text-center py-16 px-6">
            <div class="w-16 h-16 mx-auto mb-4 bg-gradient-to-br from-gray-100 to-gray-200 rounded-2xl flex items-center justify-center">
              <svg class="w-8 h-8 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                <path stroke-linecap="round" stroke-linejoin="round" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"/>
              </svg>
            </div>
            <h3 class="text-base font-bold text-gray-900 mb-1.5">No medicines found</h3>
            <p class="text-sm text-gray-500 mb-5">
              @if (searchTerm()) {
                No results for "{{ searchTerm() }}". Try a different search term or add a new medicine.
              } @else {
                The database is empty. Start by adding your first medicine.
              }
            </p>
            <button (click)="openAddNewModal()" class="btn-primary">
              <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
              Add New Medicine
            </button>
          </div>
        } @else {
          <div class="space-y-3">
            @for (med of filteredMedicines(); track med.id) {
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md hover:border-primary-100 transition-all p-5 animate-fade-in">
                <div class="flex items-start gap-4">
                  <!-- Icon -->
                  <div [class]="'w-12 h-12 rounded-xl flex items-center justify-center shrink-0 text-xl bg-gradient-to-br ' + getMedIconBg(med)">
                    {{ getMedEmoji(med) }}
                  </div>

                  <!-- Content -->
                  <div class="flex-1 min-w-0">
                    <!-- Row 1: Name + Manufacturer -->
                    <div class="flex items-start justify-between gap-2">
                      <div class="min-w-0">
                        <h3 class="text-sm font-bold text-gray-900 truncate">{{ med.brand_name }}</h3>
                        @if (med.manufacturer) {
                          <p class="text-xs text-gray-400 mt-0.5">{{ med.manufacturer }}</p>
                        }
                      </div>
                      <!-- Verified / Unverified Badge -->
                      <div class="shrink-0">
                        @if (med.verified) {
                          <span class="badge badge-green text-[10px]">Verified</span>
                        } @else {
                          <span class="badge badge-amber text-[10px]">Unverified</span>
                        }
                      </div>
                    </div>

                    <!-- Row 2: Generic Composition -->
                    @if (med.generic_composition && med.generic_composition.length > 0) {
                      <p class="text-xs text-gray-500 mt-1 font-medium leading-relaxed">
                        {{ getCompositionLine(med) }}
                      </p>
                    }

                    <!-- Row 3: Badges -->
                    <div class="flex flex-wrap items-center gap-1.5 mt-2">
                      <!-- Category -->
                      @if (med.drug_category) {
                        <span class="badge badge-purple text-[10px]">{{ getCategoryLabel(med.drug_category) }}</span>
                      }
                      <!-- Medication Type -->
                      @if (med.medication_type) {
                        <span class="badge badge-blue text-[10px]">{{ getTypeLabel(med.medication_type) }}</span>
                      }
                      <!-- OTC / Rx -->
                      @if (med.is_otc) {
                        <span class="badge badge-green text-[10px]">OTC</span>
                      } @else if (med.prescription_required) {
                        <span class="badge badge-red text-[10px]">Rx</span>
                      }
                      <!-- Source -->
                      @switch (med.source) {
                        @case ('seed') {
                          <span class="badge badge-gray text-[10px]">Seed</span>
                        }
                        @case ('ai_identified') {
                          <span class="badge badge-blue text-[10px]">AI Identified</span>
                        }
                        @case ('user_contributed') {
                          <span class="badge badge-green text-[10px]">User Contributed</span>
                        }
                      }
                    </div>

                    <!-- Row 4: Scan count -->
                    @if (med.scan_count && med.scan_count > 0) {
                      <p class="text-[11px] text-gray-400 mt-2">
                        <svg class="w-3 h-3 inline -mt-0.5 mr-0.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                          <path stroke-linecap="round" stroke-linejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/>
                          <path stroke-linecap="round" stroke-linejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/>
                        </svg>
                        Scanned {{ med.scan_count }} time{{ med.scan_count !== 1 ? 's' : '' }}
                      </p>
                    }

                    <!-- Row 5: Action Buttons -->
                    <div class="flex flex-wrap items-center gap-2 mt-3 pt-3 border-t border-gray-100">
                      <button (click)="openDetail(med)" class="min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium text-gray-600 hover:bg-gray-50 transition-colors flex items-center gap-1.5">
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/><path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/></svg>
                        View Details
                      </button>
                      <button (click)="startAddToMyMedications(med)" class="min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium text-accent-700 hover:bg-accent-50 transition-colors flex items-center gap-1.5">
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
                        Add to My Medications
                      </button>
                      <button (click)="aiEnrich(med)" class="min-h-[44px] px-4 py-2 rounded-xl text-xs font-medium text-blue-600 hover:bg-blue-50 transition-colors flex items-center gap-1.5">
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/></svg>
                        AI Enrich
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            }
          </div>

          <!-- Load More / Count -->
          <div class="text-center mt-6">
            <p class="text-xs text-gray-400">
              Showing {{ filteredMedicines().length }} of {{ allMedicines().length }} medicines
            </p>
          </div>
        }
      }

      <!-- ============================================ -->
      <!-- DETAIL PANEL (Slide-in from right)           -->
      <!-- ============================================ -->
      @if (selectedMedicine()) {
        <div class="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex justify-end" (click)="closeDetail()">
          <div
            class="bg-white w-full max-w-2xl h-full overflow-y-auto shadow-2xl animate-slide-in"
            (click)="$event.stopPropagation()"
          >
            <!-- Detail Header -->
            <div class="sticky top-0 bg-gradient-to-r from-primary-600 to-purple-600 px-6 py-5 z-10">
              <div class="flex items-center justify-between">
                <div class="flex items-center gap-3 min-w-0">
                  <div [class]="'w-11 h-11 rounded-xl flex items-center justify-center text-lg shrink-0 bg-white/20 backdrop-blur-sm'">
                    {{ getMedEmoji(selectedMedicine()!) }}
                  </div>
                  <div class="min-w-0">
                    <h2 class="text-base font-bold text-white truncate">{{ selectedMedicine()!.brand_name }}</h2>
                    @if (selectedMedicine()!.manufacturer) {
                      <p class="text-xs text-white/70">{{ selectedMedicine()!.manufacturer }}</p>
                    }
                  </div>
                </div>
                <button (click)="closeDetail()" class="min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl text-white/80 hover:text-white hover:bg-white/10 transition-colors">
                  <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
                  </svg>
                </button>
              </div>
            </div>

            <!-- Detail Body -->
            <div class="p-6 space-y-6">

              @if (viewMode() === 'edit') {
                <!-- ========================== -->
                <!-- EDIT MODE                  -->
                <!-- ========================== -->
                <div class="space-y-4">
                  <h3 class="text-sm font-bold text-gray-700 uppercase tracking-wide flex items-center gap-2">
                    <div class="w-7 h-7 rounded-lg bg-primary-50 flex items-center justify-center flex-shrink-0">
                      <svg class="w-3.5 h-3.5 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                    </div>
                    Edit Medicine
                  </h3>

                  <div>
                    <label class="form-label">Brand Name *</label>
                    <input
                      type="text"
                      [ngModel]="editForm().brand_name"
                      (ngModelChange)="updateEditForm('brand_name', $event)"
                      class="form-input"
                    />
                  </div>

                  <div>
                    <label class="form-label">Manufacturer</label>
                    <input
                      type="text"
                      [ngModel]="editForm().manufacturer"
                      (ngModelChange)="updateEditForm('manufacturer', $event)"
                      class="form-input"
                    />
                  </div>

                  <!-- Generic Composition (editable list) -->
                  <div>
                    <label class="form-label">Generic Composition (Salts)</label>
                    <div class="space-y-2">
                      @for (comp of editComposition(); track $index) {
                        <div class="flex items-center gap-2">
                          <input
                            type="text"
                            [value]="comp.salt"
                            (input)="updateComposition($index, 'salt', $any($event.target).value)"
                            placeholder="Salt name"
                            class="form-input !w-auto flex-1 min-w-0"
                          />
                          <input
                            type="text"
                            [value]="comp.strength"
                            (input)="updateComposition($index, 'strength', $any($event.target).value)"
                            placeholder="Strength"
                            class="form-input !w-28 shrink-0"
                          />
                          <button (click)="removeComposition($index)" class="btn-ghost !p-1.5 !text-danger-500 hover:!bg-danger-50 shrink-0">
                            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                          </button>
                        </div>
                      }
                      <button (click)="addComposition()" class="btn-ghost text-xs !text-primary-600">
                        <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
                        Add Salt
                      </button>
                    </div>
                  </div>

                  <div class="grid grid-cols-2 gap-4">
                    <div>
                      <label class="form-label">Category</label>
                      <select
                        [ngModel]="editForm().drug_category"
                        (ngModelChange)="updateEditForm('drug_category', $event)"
                        class="form-select"
                      >
                        <option value="">Select</option>
                        @for (c of categoryOptions; track c.value) {
                          <option [value]="c.value">{{ c.label }}</option>
                        }
                      </select>
                    </div>
                    <div>
                      <label class="form-label">Medication Type</label>
                      <select
                        [ngModel]="editForm().medication_type"
                        (ngModelChange)="updateEditForm('medication_type', $event)"
                        class="form-select"
                      >
                        @for (t of typeOptions; track t.value) {
                          <option [value]="t.value">{{ t.label }}</option>
                        }
                      </select>
                    </div>
                  </div>

                  <div>
                    <label class="form-label">Dosage Form</label>
                    <input
                      type="text"
                      [ngModel]="editDosageForms()"
                      (ngModelChange)="updateEditForm('dosage_forms_str', $event)"
                      placeholder="e.g., Tablet, Capsule, Syrup (comma-separated)"
                      class="form-input"
                    />
                  </div>

                  <div class="grid grid-cols-3 gap-4">
                    <label class="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        [ngModel]="editForm().is_otc"
                        (ngModelChange)="updateEditForm('is_otc', $event)"
                        class="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      OTC
                    </label>
                    <label class="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        [ngModel]="editForm().is_supplement"
                        (ngModelChange)="updateEditForm('is_supplement', $event)"
                        class="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      Supplement
                    </label>
                    <label class="flex items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        [ngModel]="editForm().prescription_required"
                        (ngModelChange)="updateEditForm('prescription_required', $event)"
                        class="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                      />
                      Rx Required
                    </label>
                  </div>

                  <div>
                    <label class="form-label">Common Usage</label>
                    <textarea
                      [ngModel]="editForm().common_usage"
                      (ngModelChange)="updateEditForm('common_usage', $event)"
                      rows="3"
                      class="form-input resize-none"
                      placeholder="Describe common uses..."
                    ></textarea>
                  </div>

                  <div>
                    <label class="form-label">Food Interactions</label>
                    <textarea
                      [ngModel]="editForm().food_interactions"
                      (ngModelChange)="updateEditForm('food_interactions', $event)"
                      rows="2"
                      class="form-input resize-none"
                      placeholder="Any food interaction notes..."
                    ></textarea>
                  </div>

                  <div>
                    <label class="form-label">Common Side Effects (comma-separated)</label>
                    <input
                      type="text"
                      [ngModel]="editSideEffects()"
                      (ngModelChange)="updateEditForm('common_side_effects_str', $event)"
                      placeholder="e.g., Nausea, Headache, Dizziness"
                      class="form-input"
                    />
                  </div>

                  <div>
                    <label class="form-label">Contraindications (comma-separated)</label>
                    <input
                      type="text"
                      [ngModel]="editContraindications()"
                      (ngModelChange)="updateEditForm('contraindications_str', $event)"
                      placeholder="e.g., Liver disease, Pregnancy"
                      class="form-input"
                    />
                  </div>

                  <div>
                    <label class="form-label">Max Daily Dose</label>
                    <input
                      type="text"
                      [ngModel]="editForm().max_daily_dose"
                      (ngModelChange)="updateEditForm('max_daily_dose', $event)"
                      placeholder="e.g., 4000mg"
                      class="form-input"
                    />
                  </div>

                  <div>
                    <label class="form-label">Key Claims (comma-separated)</label>
                    <input
                      type="text"
                      [ngModel]="editKeyClaims()"
                      (ngModelChange)="updateEditForm('key_claims_str', $event)"
                      placeholder="e.g., Fast pain relief, Anti-inflammatory"
                      class="form-input"
                    />
                  </div>

                  <!-- Edit Actions -->
                  <div class="flex items-center gap-3 pt-4 border-t border-gray-100">
                    <button (click)="saveEdit()" [disabled]="saving()" class="btn-primary">
                      @if (saving()) {
                        <svg class="animate-spin h-4 w-4" viewBox="0 0 24 24">
                          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                        </svg>
                      }
                      Save Changes
                    </button>
                    <button (click)="cancelEdit()" class="btn-secondary">Cancel</button>
                  </div>
                </div>

              } @else {
                <!-- ========================== -->
                <!-- VIEW MODE (read-only)      -->
                <!-- ========================== -->

                <!-- Status Badges Row -->
                <div class="flex flex-wrap items-center gap-2">
                  @if (selectedMedicine()!.verified) {
                    <span class="inline-flex items-center gap-1 badge badge-green">Verified</span>
                  } @else {
                    <span class="inline-flex items-center gap-1 badge badge-amber">Unverified</span>
                  }
                  @if (selectedMedicine()!.is_otc) {
                    <span class="badge badge-green">OTC</span>
                  } @else if (selectedMedicine()!.prescription_required) {
                    <span class="badge badge-red">Rx Required</span>
                  }
                  @if (selectedMedicine()!.medication_type) {
                    <span class="badge badge-blue">{{ getTypeLabel(selectedMedicine()!.medication_type!) }}</span>
                  }
                  @if (selectedMedicine()!.drug_category) {
                    <span class="badge badge-purple">{{ getCategoryLabel(selectedMedicine()!.drug_category!) }}</span>
                  }
                  @switch (selectedMedicine()!.source) {
                    @case ('seed') {
                      <span class="badge badge-gray">Seed Data</span>
                    }
                    @case ('ai_identified') {
                      <span class="badge badge-blue">AI Identified</span>
                    }
                    @case ('user_contributed') {
                      <span class="badge badge-green">User Contributed</span>
                    }
                  }
                </div>

                <!-- COMPOSITION SECTION -->
                @if (selectedMedicine()!.generic_composition && selectedMedicine()!.generic_composition.length > 0) {
                  <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                    <h4 class="text-xs font-bold text-gray-700 uppercase tracking-wide mb-3 flex items-center gap-2">
                      <div class="w-7 h-7 rounded-lg bg-blue-50 flex items-center justify-center flex-shrink-0">
                        <svg class="w-3.5 h-3.5 text-blue-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z"/></svg>
                      </div>
                      Composition
                    </h4>
                    <div class="overflow-x-auto">
                      <table class="w-full text-sm">
                        <thead>
                          <tr class="text-left text-xs text-gray-400 uppercase">
                            <th class="pb-2 font-semibold">Salt / Ingredient</th>
                            <th class="pb-2 font-semibold">Strength</th>
                          </tr>
                        </thead>
                        <tbody>
                          @for (comp of selectedMedicine()!.generic_composition; track $index) {
                            <tr class="border-t border-gray-50">
                              <td class="py-2 font-medium text-gray-800">{{ comp.salt }}</td>
                              <td class="py-2 text-gray-600">{{ comp.strength }}</td>
                            </tr>
                          }
                        </tbody>
                      </table>
                    </div>
                  </div>
                }

                <!-- DETAILS SECTION -->
                <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                  <h4 class="text-xs font-bold text-gray-700 uppercase tracking-wide mb-3 flex items-center gap-2">
                    <div class="w-7 h-7 rounded-lg bg-purple-50 flex items-center justify-center flex-shrink-0">
                      <svg class="w-3.5 h-3.5 text-purple-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/></svg>
                    </div>
                    Details
                  </h4>
                  <div class="grid grid-cols-2 gap-3 text-sm">
                    @if (selectedMedicine()!.medication_type) {
                      <div>
                        <p class="text-xs text-gray-400">Type</p>
                        <p class="font-medium text-gray-800">{{ getTypeLabel(selectedMedicine()!.medication_type!) }}</p>
                      </div>
                    }
                    @if (selectedMedicine()!.drug_category) {
                      <div>
                        <p class="text-xs text-gray-400">Category</p>
                        <p class="font-medium text-gray-800">{{ getCategoryLabel(selectedMedicine()!.drug_category!) }}</p>
                      </div>
                    }
                    @if (selectedMedicine()!.drug_class) {
                      <div>
                        <p class="text-xs text-gray-400">Drug Class</p>
                        <p class="font-medium text-gray-800">{{ selectedMedicine()!.drug_class }}</p>
                      </div>
                    }
                    @if (selectedMedicine()!.dosage_forms && selectedMedicine()!.dosage_forms!.length > 0) {
                      <div>
                        <p class="text-xs text-gray-400">Dosage Forms</p>
                        <p class="font-medium text-gray-800">{{ selectedMedicine()!.dosage_forms!.join(', ') }}</p>
                      </div>
                    }
                    @if (selectedMedicine()!.available_strengths && selectedMedicine()!.available_strengths!.length > 0) {
                      <div>
                        <p class="text-xs text-gray-400">Available Strengths</p>
                        <p class="font-medium text-gray-800">{{ selectedMedicine()!.available_strengths!.join(', ') }}</p>
                      </div>
                    }
                    @if (selectedMedicine()!.route) {
                      <div>
                        <p class="text-xs text-gray-400">Route</p>
                        <p class="font-medium text-gray-800">{{ selectedMedicine()!.route }}</p>
                      </div>
                    }
                    @if (selectedMedicine()!.manufacturer) {
                      <div>
                        <p class="text-xs text-gray-400">Manufacturer</p>
                        <p class="font-medium text-gray-800">{{ selectedMedicine()!.manufacturer }}</p>
                      </div>
                    }
                    <div>
                      <p class="text-xs text-gray-400">OTC</p>
                      <p class="font-medium text-gray-800">{{ selectedMedicine()!.is_otc ? 'Yes' : 'No' }}</p>
                    </div>
                    @if (selectedMedicine()!.pregnancy_category) {
                      <div>
                        <p class="text-xs text-gray-400">Pregnancy Category</p>
                        <p class="font-medium text-gray-800">{{ selectedMedicine()!.pregnancy_category }}</p>
                      </div>
                    }
                    @if (selectedMedicine()!.storage_instructions) {
                      <div class="col-span-2">
                        <p class="text-xs text-gray-400">Storage</p>
                        <p class="font-medium text-gray-800">{{ selectedMedicine()!.storage_instructions }}</p>
                      </div>
                    }
                  </div>
                </div>

                <!-- USAGE & SAFETY SECTION -->
                <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                  <h4 class="text-xs font-bold text-gray-700 uppercase tracking-wide mb-3 flex items-center gap-2">
                    <div class="w-7 h-7 rounded-lg bg-green-50 flex items-center justify-center flex-shrink-0">
                      <svg class="w-3.5 h-3.5 text-green-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>
                    </div>
                    Usage & Safety
                  </h4>
                  <div class="space-y-3 text-sm">
                    @if (selectedMedicine()!.common_usage) {
                      <div>
                        <p class="text-xs text-gray-400 mb-1">Common Usage</p>
                        <p class="text-gray-800 leading-relaxed">{{ selectedMedicine()!.common_usage }}</p>
                      </div>
                    }
                    @if (selectedMedicine()!.mechanism) {
                      <div>
                        <p class="text-xs text-gray-400 mb-1">Mechanism of Action</p>
                        <p class="text-gray-800 leading-relaxed">{{ selectedMedicine()!.mechanism }}</p>
                      </div>
                    }
                    @if (selectedMedicine()!.typical_dosage_adult) {
                      <div>
                        <p class="text-xs text-gray-400 mb-1">Typical Adult Dosage</p>
                        <p class="text-gray-800">{{ selectedMedicine()!.typical_dosage_adult }}</p>
                      </div>
                    }
                    @if (selectedMedicine()!.max_daily_dose) {
                      <div>
                        <p class="text-xs text-gray-400 mb-1">Max Daily Dose</p>
                        <p class="text-gray-800 font-semibold text-danger-600">{{ selectedMedicine()!.max_daily_dose }}</p>
                      </div>
                    }
                    @if (selectedMedicine()!.contraindications && selectedMedicine()!.contraindications!.length > 0) {
                      <div>
                        <p class="text-xs text-gray-400 mb-1.5">Contraindications</p>
                        <div class="flex flex-wrap gap-1.5">
                          @for (c of selectedMedicine()!.contraindications!; track c) {
                            <span class="badge badge-red text-[10px]">{{ c }}</span>
                          }
                        </div>
                      </div>
                    }
                    @if (selectedMedicine()!.common_side_effects && selectedMedicine()!.common_side_effects!.length > 0) {
                      <div>
                        <p class="text-xs text-gray-400 mb-1.5">Common Side Effects</p>
                        <div class="flex flex-wrap gap-1.5">
                          @for (se of selectedMedicine()!.common_side_effects!; track se) {
                            <span class="badge badge-amber text-[10px]">{{ se }}</span>
                          }
                        </div>
                      </div>
                    }
                    @if (selectedMedicine()!.serious_side_effects && selectedMedicine()!.serious_side_effects!.length > 0) {
                      <div>
                        <p class="text-xs text-gray-400 mb-1.5">Serious Side Effects</p>
                        <div class="flex flex-wrap gap-1.5">
                          @for (se of selectedMedicine()!.serious_side_effects!; track se) {
                            <span class="badge badge-red text-[10px]">{{ se }}</span>
                          }
                        </div>
                      </div>
                    }
                    @if (selectedMedicine()!.food_interactions) {
                      <div>
                        <p class="text-xs text-gray-400 mb-1">Food Interactions</p>
                        <p class="text-gray-800 leading-relaxed">{{ selectedMedicine()!.food_interactions }}</p>
                      </div>
                    }
                    @if (selectedMedicine()!.key_claims && selectedMedicine()!.key_claims!.length > 0) {
                      <div>
                        <p class="text-xs text-gray-400 mb-1.5">Key Claims</p>
                        <div class="flex flex-wrap gap-1.5">
                          @for (claim of selectedMedicine()!.key_claims!; track claim) {
                            <span class="badge badge-gray text-[10px]">{{ claim }}</span>
                          }
                        </div>
                      </div>
                    }
                  </div>
                </div>

                <!-- DRUG INTERACTIONS SECTION -->
                @if (selectedMedicine()!.drug_interactions && selectedMedicine()!.drug_interactions!.length > 0) {
                  <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                    <h4 class="text-xs font-bold text-gray-700 uppercase tracking-wide mb-3 flex items-center gap-2">
                      <div class="w-7 h-7 rounded-lg bg-red-50 flex items-center justify-center flex-shrink-0">
                        <svg class="w-3.5 h-3.5 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"/></svg>
                      </div>
                      Drug Interactions
                    </h4>
                    <div class="space-y-2">
                      @for (interaction of selectedMedicine()!.drug_interactions!; track $index) {
                        <div [class]="'rounded-lg border p-3 ' + getInteractionColor(interaction.severity)">
                          <div class="flex items-center gap-2 mb-1">
                            <span class="text-sm font-semibold">{{ interaction.drug }}</span>
                            <span class="badge text-[9px] font-bold uppercase"
                              [class]="interaction.severity === 'severe' || interaction.severity === 'contraindicated' ? 'badge-red' :
                                        interaction.severity === 'moderate' ? 'badge-amber' : 'badge-gray'">
                              {{ interaction.severity }}
                            </span>
                          </div>
                          <p class="text-xs text-gray-600">{{ interaction.description }}</p>
                        </div>
                      }
                    </div>
                  </div>
                }

                <!-- LAB EFFECTS SECTION -->
                @if (selectedMedicine()!.lab_effects && hasLabEffects(selectedMedicine()!)) {
                  <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                    <h4 class="text-xs font-bold text-gray-700 uppercase tracking-wide mb-3 flex items-center gap-2">
                      <div class="w-7 h-7 rounded-lg bg-amber-50 flex items-center justify-center flex-shrink-0">
                        <svg class="w-3.5 h-3.5 text-amber-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"/></svg>
                      </div>
                      Lab Effects
                    </h4>
                    <div class="grid grid-cols-2 gap-2">
                      @for (entry of getLabEffectEntries(selectedMedicine()!); track entry.key) {
                        <div class="flex items-center gap-2 rounded-lg bg-amber-50 border border-amber-200 px-3 py-2">
                          <span class="text-sm font-medium text-amber-800">{{ entry.key }}</span>
                          <span [class]="'text-xs font-bold ' +
                            (entry.value.toLowerCase().includes('increase') ? 'text-red-600' :
                             entry.value.toLowerCase().includes('decrease') ? 'text-blue-600' : 'text-gray-600')">
                            {{ entry.value.toLowerCase().includes('increase') ? 'Increase' : entry.value.toLowerCase().includes('decrease') ? 'Decrease' : entry.value }}
                          </span>
                        </div>
                      }
                    </div>
                  </div>
                }

                <!-- META SECTION -->
                <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                  <h4 class="text-xs font-bold text-gray-700 uppercase tracking-wide mb-3 flex items-center gap-2">
                    <div class="w-7 h-7 rounded-lg bg-gray-100 flex items-center justify-center flex-shrink-0">
                      <svg class="w-3.5 h-3.5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                    </div>
                    Meta Information
                  </h4>
                  <div class="grid grid-cols-2 gap-3 text-sm">
                    @if (selectedMedicine()!.source) {
                      <div>
                        <p class="text-xs text-gray-400">Source</p>
                        <p class="font-medium text-gray-800">{{ formatSource(selectedMedicine()!.source!) }}</p>
                      </div>
                    }
                    <div>
                      <p class="text-xs text-gray-400">Scan Count</p>
                      <p class="font-medium text-gray-800">{{ selectedMedicine()!.scan_count ?? 0 }}</p>
                    </div>
                    <div>
                      <p class="text-xs text-gray-400">Verified</p>
                      <p class="font-medium" [class]="selectedMedicine()!.verified ? 'text-accent-600' : 'text-amber-600'">
                        {{ selectedMedicine()!.verified ? 'Yes' : 'No' }}
                      </p>
                    </div>
                    @if (selectedMedicine()!.id) {
                      <div>
                        <p class="text-xs text-gray-400">ID</p>
                        <p class="font-medium text-gray-500 text-xs truncate">{{ selectedMedicine()!.id }}</p>
                      </div>
                    }
                    @if (selectedMedicine()!.created_at) {
                      <div>
                        <p class="text-xs text-gray-400">Created</p>
                        <p class="font-medium text-gray-800">{{ formatDate(selectedMedicine()!.created_at!) }}</p>
                      </div>
                    }
                    @if (selectedMedicine()!.updated_at) {
                      <div>
                        <p class="text-xs text-gray-400">Updated</p>
                        <p class="font-medium text-gray-800">{{ formatDate(selectedMedicine()!.updated_at!) }}</p>
                      </div>
                    }
                    @if (selectedMedicine()!.aliases && selectedMedicine()!.aliases!.length > 0) {
                      <div class="col-span-2">
                        <p class="text-xs text-gray-400 mb-1">Aliases</p>
                        <div class="flex flex-wrap gap-1.5">
                          @for (alias of selectedMedicine()!.aliases!; track alias) {
                            <span class="badge badge-gray text-[10px]">{{ alias }}</span>
                          }
                        </div>
                      </div>
                    }
                  </div>
                </div>

                <!-- Detail Action Buttons -->
                <div class="flex flex-wrap items-center gap-2 pt-4 border-t border-gray-100">
                  <button (click)="startAddToMyMedications(selectedMedicine()!)" class="min-h-[44px] px-5 py-2.5 bg-primary-600 text-white rounded-xl text-sm font-semibold hover:bg-primary-700 transition-colors shadow-sm flex items-center gap-2">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
                    Add to My Medications
                  </button>
                  <button (click)="startEdit()" class="min-h-[44px] px-5 py-2.5 bg-gray-100 text-gray-700 rounded-xl text-sm font-medium hover:bg-gray-200 transition-colors flex items-center gap-2">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                    Edit
                  </button>
                  <button (click)="aiEnrich(selectedMedicine()!)" class="min-h-[44px] px-5 py-2.5 rounded-xl text-sm font-medium text-blue-600 hover:bg-blue-50 transition-colors flex items-center gap-2">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z"/></svg>
                    AI Enrich
                  </button>
                  <button (click)="closeDetail()" class="min-h-[44px] px-4 py-2.5 rounded-xl text-sm font-medium text-gray-500 hover:bg-gray-50 transition-colors ml-auto">Close</button>
                </div>
              }
            </div>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- ADD NEW MEDICINE MODAL                       -->
      <!-- ============================================ -->
      @if (showAddModal()) {
        <div class="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" (click)="showAddModal.set(false)">
          <div
            class="bg-white rounded-2xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-xl animate-slide-in"
            (click)="$event.stopPropagation()"
          >
            <div class="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 rounded-t-2xl z-10">
              <h2 class="text-base font-bold text-gray-900">Add New Medicine</h2>
              <p class="text-xs text-gray-500 mt-0.5">Contribute a new medicine to the community database</p>
            </div>

            <!-- Method Selector -->
            <div class="px-6 pt-4 pb-2">
              <div class="flex items-center gap-1.5 bg-gray-100 rounded-lg p-1">
                <button
                  (click)="addNewMethod.set('manual')"
                  [class]="'flex-1 py-2 px-3 rounded-md text-xs font-medium transition-all ' + (addNewMethod() === 'manual' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700')"
                >
                  <span class="flex items-center justify-center gap-1.5">
                    <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"/></svg>
                    Manual
                  </span>
                </button>
                <button
                  (click)="addNewMethod.set('scan')"
                  [class]="'flex-1 py-2 px-3 rounded-md text-xs font-medium transition-all ' + (addNewMethod() === 'scan' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700')"
                >
                  <span class="flex items-center justify-center gap-1.5">
                    <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/><path stroke-linecap="round" stroke-linejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                    Scan Photo
                  </span>
                </button>
                <button
                  (click)="addNewMethod.set('weblink')"
                  [class]="'flex-1 py-2 px-3 rounded-md text-xs font-medium transition-all ' + (addNewMethod() === 'weblink' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-700')"
                >
                  <span class="flex items-center justify-center gap-1.5">
                    <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"/></svg>
                    Web Link
                  </span>
                </button>
              </div>
            </div>

            @if (addNewMethod() === 'scan') {
              <div class="p-6 space-y-4">
                @if (!scanningNewMedicine()) {
                  <div class="border-2 border-dashed border-gray-200 rounded-xl p-8 text-center">
                    <div class="w-14 h-14 bg-primary-50 rounded-xl flex items-center justify-center mx-auto mb-3">
                      <svg class="w-7 h-7 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/><path stroke-linecap="round" stroke-linejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                    </div>
                    <h3 class="text-sm font-semibold text-gray-800 mb-1">Scan Medicine Package</h3>
                    <p class="text-xs text-gray-500 mb-4">Take a photo or upload an image of the medicine packaging. AI will extract all details automatically.</p>
                    <div class="flex items-center justify-center gap-3">
                      <label class="btn-primary cursor-pointer">
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M3 9a2 2 0 012-2h.93a2 2 0 001.664-.89l.812-1.22A2 2 0 0110.07 4h3.86a2 2 0 011.664.89l.812 1.22A2 2 0 0018.07 7H19a2 2 0 012 2v9a2 2 0 01-2 2H5a2 2 0 01-2-2V9z"/><path stroke-linecap="round" stroke-linejoin="round" d="M15 13a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                        Take Photo
                        <input type="file" accept="image/*" capture="environment" (change)="onScanNewMedicinePhoto($event)" class="hidden" />
                      </label>
                      <label class="btn-secondary cursor-pointer">
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z"/></svg>
                        Upload Image
                        <input type="file" accept="image/*" (change)="onScanNewMedicinePhoto($event)" class="hidden" />
                      </label>
                    </div>
                  </div>
                } @else {
                  <div class="text-center py-12">
                    <svg class="animate-spin h-10 w-10 text-primary-600 mx-auto mb-4" viewBox="0 0 24 24">
                      <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                      <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                    </svg>
                    <h3 class="text-sm font-semibold text-gray-800 mb-1">Analyzing medicine...</h3>
                    <p class="text-xs text-gray-500">AI is extracting details from the photo</p>
                  </div>
                }
              </div>
            }

            @if (addNewMethod() === 'weblink') {
              <div class="p-6 space-y-4">
                <div class="border-2 border-dashed border-gray-200 rounded-xl p-6 text-center">
                  <div class="w-14 h-14 bg-blue-50 rounded-xl flex items-center justify-center mx-auto mb-3">
                    <svg class="w-7 h-7 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5"><path stroke-linecap="round" stroke-linejoin="round" d="M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1"/></svg>
                  </div>
                  <h3 class="text-sm font-semibold text-gray-800 mb-1">Extract from Web Link</h3>
                  <p class="text-xs text-gray-500 mb-4">Paste a link to the medicine page (1mg, PharmEasy, Netmeds, etc.) and AI will extract all details.</p>
                  <div class="max-w-sm mx-auto space-y-3">
                    <input
                      type="url"
                      [ngModel]="webLinkUrl()"
                      (ngModelChange)="webLinkUrl.set($event)"
                      placeholder="https://www.1mg.com/drugs/..."
                      class="form-input text-center"
                    />
                    <button
                      (click)="extractFromWebLink()"
                      [disabled]="extractingFromUrl() || !webLinkUrl().trim()"
                      class="btn-primary w-full"
                    >
                      @if (extractingFromUrl()) {
                        <svg class="animate-spin h-4 w-4" viewBox="0 0 24 24">
                          <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                          <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                        </svg>
                        Extracting...
                      } @else {
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"/></svg>
                        Extract Medicine Details
                      }
                    </button>
                  </div>
                </div>
              </div>
            }

            @if (addNewMethod() === 'manual') {
            <div class="p-6 space-y-4">
              <div>
                <label class="form-label">Brand Name *</label>
                <input
                  type="text"
                  [ngModel]="newMedForm().brand_name"
                  (ngModelChange)="updateNewMedForm('brand_name', $event)"
                  placeholder="e.g., Dolo 650, Crocin Advance"
                  class="form-input"
                />
              </div>

              <div>
                <label class="form-label">Manufacturer</label>
                <input
                  type="text"
                  [ngModel]="newMedForm().manufacturer"
                  (ngModelChange)="updateNewMedForm('manufacturer', $event)"
                  placeholder="e.g., Micro Labs, GSK"
                  class="form-input"
                />
              </div>

              <!-- Generic Composition -->
              <div>
                <label class="form-label">Generic Composition (Salts)</label>
                <div class="space-y-2">
                  @for (comp of newMedComposition(); track $index) {
                    <div class="flex items-center gap-2">
                      <input
                        type="text"
                        [value]="comp.salt ?? ''"
                        (input)="updateNewComposition($index, 'salt', $any($event.target).value)"
                        placeholder="Salt name"
                        class="form-input !w-auto flex-1 min-w-0"
                      />
                      <input
                        type="text"
                        [value]="comp.strength ?? ''"
                        (input)="updateNewComposition($index, 'strength', $any($event.target).value)"
                        placeholder="Strength"
                        class="form-input !w-28 shrink-0"
                      />
                      <button (click)="removeNewComposition($index)" class="btn-ghost !p-1.5 !text-danger-500 hover:!bg-danger-50 shrink-0">
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                      </button>
                    </div>
                  }
                  <button (click)="addNewComposition()" class="btn-ghost text-xs !text-primary-600">
                    <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
                    Add Salt
                  </button>
                </div>
              </div>

              <div>
                <label class="form-label">Dosage Form</label>
                <input
                  type="text"
                  [ngModel]="newMedForm().dosage_form_str"
                  (ngModelChange)="updateNewMedForm('dosage_form_str', $event)"
                  placeholder="e.g., Tablet, Capsule"
                  class="form-input"
                />
              </div>

              <div class="grid grid-cols-2 gap-4">
                <div>
                  <label class="form-label">Category</label>
                  <select
                    [ngModel]="newMedForm().drug_category"
                    (ngModelChange)="updateNewMedForm('drug_category', $event)"
                    class="form-select"
                  >
                    <option value="">Select</option>
                    @for (c of categoryOptions; track c.value) {
                      <option [value]="c.value">{{ c.label }}</option>
                    }
                  </select>
                </div>
                <div>
                  <label class="form-label">Medication Type</label>
                  <select
                    [ngModel]="newMedForm().medication_type"
                    (ngModelChange)="updateNewMedForm('medication_type', $event)"
                    class="form-select"
                  >
                    @for (t of typeOptions; track t.value) {
                      <option [value]="t.value">{{ t.label }}</option>
                    }
                  </select>
                </div>
              </div>

              <div class="grid grid-cols-3 gap-4">
                <label class="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    [ngModel]="newMedForm().is_otc"
                    (ngModelChange)="updateNewMedForm('is_otc', $event)"
                    class="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  />
                  OTC
                </label>
                <label class="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    [ngModel]="newMedForm().is_supplement"
                    (ngModelChange)="updateNewMedForm('is_supplement', $event)"
                    class="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  />
                  Supplement
                </label>
                <label class="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    [ngModel]="newMedForm().prescription_required"
                    (ngModelChange)="updateNewMedForm('prescription_required', $event)"
                    class="rounded border-gray-300 text-primary-600 focus:ring-primary-500"
                  />
                  Rx
                </label>
              </div>

              <div>
                <label class="form-label">Common Usage</label>
                <textarea
                  [ngModel]="newMedForm().common_usage"
                  (ngModelChange)="updateNewMedForm('common_usage', $event)"
                  rows="3"
                  class="form-input resize-none"
                  placeholder="What is this medicine commonly used for?"
                ></textarea>
              </div>

              <div>
                <label class="form-label">Food Interactions</label>
                <textarea
                  [ngModel]="newMedForm().food_interactions"
                  (ngModelChange)="updateNewMedForm('food_interactions', $event)"
                  rows="2"
                  class="form-input resize-none"
                  placeholder="Any food interaction notes..."
                ></textarea>
              </div>

              <div>
                <label class="form-label">Key Claims (comma-separated)</label>
                <input
                  type="text"
                  [ngModel]="newMedForm().key_claims_str"
                  (ngModelChange)="updateNewMedForm('key_claims_str', $event)"
                  placeholder="e.g., Fast acting, Liver protective"
                  class="form-input"
                />
              </div>
            </div>
            }

            <div class="sticky bottom-0 bg-white border-t border-gray-100 px-6 py-4 rounded-b-2xl flex items-center justify-end gap-3">
              <button (click)="showAddModal.set(false)" class="btn-secondary">Cancel</button>
              <button
                (click)="saveNewMedicine()"
                [disabled]="saving() || !newMedForm().brand_name?.trim()"
                class="btn-primary"
              >
                @if (saving()) {
                  <svg class="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                  </svg>
                }
                Contribute Medicine
              </button>
            </div>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- ADD TO MY MEDICATIONS MODAL                  -->
      <!-- ============================================ -->
      @if (showAddToMyMedsModal()) {
        <div class="fixed inset-0 bg-black/40 backdrop-blur-sm z-50 flex items-center justify-center p-4" (click)="showAddToMyMedsModal.set(false)">
          <div
            class="bg-white rounded-2xl w-full max-w-md max-h-[90vh] overflow-y-auto shadow-xl animate-slide-in"
            (click)="$event.stopPropagation()"
          >
            <div class="sticky top-0 bg-white border-b border-gray-100 px-6 py-4 rounded-t-2xl z-10">
              <h2 class="text-base font-bold text-gray-900">Add to My Medications</h2>
              <p class="text-xs text-gray-500 mt-0.5">
                Adding <span class="font-semibold text-gray-700">{{ myMedForm().medication_name }}</span> to your tracker
              </p>
            </div>

            <div class="p-6 space-y-4">
              <!-- Pre-filled info (read-only) -->
              <div class="bg-gray-50 rounded-xl p-3 space-y-1.5">
                <div class="flex items-center gap-2">
                  <span class="text-xs text-gray-400 w-20">Name:</span>
                  <span class="text-sm font-medium text-gray-800">{{ myMedForm().medication_name }}</span>
                </div>
                @if (myMedForm().generic_name) {
                  <div class="flex items-center gap-2">
                    <span class="text-xs text-gray-400 w-20">Generic:</span>
                    <span class="text-sm text-gray-600">{{ myMedForm().generic_name }}</span>
                  </div>
                }
                @if (myMedForm().category) {
                  <div class="flex items-center gap-2">
                    <span class="text-xs text-gray-400 w-20">Category:</span>
                    <span class="badge badge-purple text-[10px]">{{ getCategoryLabel(myMedForm().category!) }}</span>
                  </div>
                }
              </div>

              <!-- User fills in these fields -->
              <div>
                <label class="form-label">Dosage *</label>
                <select
                  [ngModel]="myMedForm().dosage"
                  (ngModelChange)="updateMyMedForm('dosage', $event)"
                  class="form-select"
                >
                  <option value="">Select dosage</option>
                  @for (opt of dosageOptionsForMyMed(); track opt) {
                    <option [value]="opt">{{ opt }}</option>
                  }
                  <option value="__other__">Other (custom)</option>
                </select>
                @if (myMedForm().dosage === '__other__') {
                  <input
                    type="text"
                    [ngModel]="customDosage()"
                    (ngModelChange)="customDosage.set($event)"
                    placeholder="Enter custom dosage"
                    class="form-input mt-2"
                  />
                }
              </div>

              <div>
                <label class="form-label">Frequency</label>
                <select
                  [ngModel]="myMedForm().frequency"
                  (ngModelChange)="updateMyMedForm('frequency', $event)"
                  class="form-select"
                >
                  <option value="">Select frequency</option>
                  @for (f of frequencyOptions; track f) {
                    <option [value]="f">{{ f }}</option>
                  }
                </select>
              </div>

              <div>
                <label class="form-label">Timing</label>
                <select
                  [ngModel]="myMedForm().timing_instructions"
                  (ngModelChange)="updateMyMedForm('timing_instructions', $event)"
                  class="form-select"
                >
                  <option value="">Select timing</option>
                  @for (t of timingOptions; track t) {
                    <option [value]="t">{{ t }}</option>
                  }
                </select>
              </div>

              <div>
                <label class="form-label">Start Date</label>
                <input
                  type="date"
                  [ngModel]="myMedForm().start_date"
                  (ngModelChange)="updateMyMedForm('start_date', $event)"
                  class="form-input"
                />
              </div>

              <div>
                <label class="form-label">Reason / Purpose</label>
                <input
                  type="text"
                  [ngModel]="myMedForm().reason_purpose"
                  (ngModelChange)="updateMyMedForm('reason_purpose', $event)"
                  placeholder="e.g., for headache, blood sugar control"
                  class="form-input"
                />
              </div>

              <div>
                <label class="form-label">Prescribed by Doctor?</label>
                <div class="flex gap-4 mt-1">
                  <label class="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="radio" name="mymed_prescribed" [checked]="myMedForm().prescribed_by_doctor === true" (change)="updateMyMedForm('prescribed_by_doctor', true)" class="text-primary-600 focus:ring-primary-500"/>
                    Yes
                  </label>
                  <label class="flex items-center gap-2 text-sm cursor-pointer">
                    <input type="radio" name="mymed_prescribed" [checked]="myMedForm().prescribed_by_doctor === false" (change)="updateMyMedForm('prescribed_by_doctor', false)" class="text-primary-600 focus:ring-primary-500"/>
                    No
                  </label>
                </div>
              </div>
            </div>

            <div class="sticky bottom-0 bg-white border-t border-gray-100 px-6 py-4 rounded-b-2xl flex items-center justify-end gap-3">
              <button (click)="showAddToMyMedsModal.set(false)" class="btn-secondary">Cancel</button>
              <button
                (click)="saveToMyMedications()"
                [disabled]="saving() || !myMedForm().medication_name?.trim()"
                class="btn-primary"
              >
                @if (saving()) {
                  <svg class="animate-spin h-4 w-4" viewBox="0 0 24 24">
                    <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                    <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                  </svg>
                }
                Add to My Medications
              </button>
            </div>
          </div>
        </div>
      }

    </div>
  `,
})
export class MedicineDatabaseComponent implements OnInit {

  // ============================
  // Services
  // ============================
  constructor(
    private medicinesDb: MedicinesDatabaseService,
    private medicationsService: MedicationsService,
    private notification: NotificationService,
    private supabase: SupabaseService,
  ) {}

  // ============================
  // State Signals
  // ============================
  loading = signal(true);
  saving = signal(false);
  allMedicines = signal<Medicine[]>([]);
  searchTerm = signal('');
  activeFilter = signal<FilterTab>('all');
  sortOption = signal<SortOption>('name_asc');
  selectedMedicine = signal<Medicine | null>(null);
  viewMode = signal<ViewMode>('list');
  showAddModal = signal(false);
  showAddToMyMedsModal = signal(false);
  private searchTimeout: any = null;

  // Smart dosage dropdown
  customDosage = signal('');
  DOSAGE_OPTIONS_BY_FORM: Record<string, string[]> = {
    tablet: ['½ tablet', '1 tablet', '1½ tablets', '2 tablets', '3 tablets'],
    capsule: ['1 capsule', '2 capsules', '3 capsules'],
    syrup: ['2.5 ml', '5 ml', '10 ml', '15 ml', '20 ml', '30 ml'],
    liquid: ['2.5 ml', '5 ml', '10 ml', '15 ml', '20 ml', '30 ml'],
    drops: ['1 drop', '2 drops', '3 drops', '5 drops', '10 drops'],
    injection: ['0.5 ml', '1 ml', '2 ml', '5 ml'],
    cream: ['Pea-sized amount', 'Thin layer', 'As directed'],
    ointment: ['Pea-sized amount', 'Thin layer', 'As directed'],
    gel: ['Pea-sized amount', 'Thin layer', 'As directed'],
    inhaler: ['1 puff', '2 puffs', '3 puffs', '4 puffs'],
    powder: ['1 sachet', '½ sachet', '1 scoop', '2 scoops'],
    patch: ['1 patch', '½ patch'],
    suppository: ['1 suppository'],
    spray: ['1 spray', '2 sprays', '3 sprays'],
    default: ['1 tablet', '2 tablets', '½ tablet', '5 ml', '10 ml', 'As directed'],
  };

  dosageOptionsForMyMed = computed(() => {
    const med = this.selectedMedicine();
    if (!med) return this.DOSAGE_OPTIONS_BY_FORM['default'];

    const dosageForms = med.dosage_forms ?? [];
    const medType = (med.medication_type || '').toLowerCase();

    // If supplement/vitamin and no dosage forms, default to tablet/capsule
    if (dosageForms.length === 0 && (medType.includes('supplement') || medType.includes('vitamin'))) {
      return this.DOSAGE_OPTIONS_BY_FORM['tablet'];
    }

    if (dosageForms.length === 0) {
      return this.DOSAGE_OPTIONS_BY_FORM['default'];
    }

    if (dosageForms.length === 1) {
      const formKey = dosageForms[0].toLowerCase();
      return this.DOSAGE_OPTIONS_BY_FORM[formKey] ?? this.DOSAGE_OPTIONS_BY_FORM['default'];
    }

    // Multiple dosage forms - combine unique values
    const combined: string[] = [];
    const seen = new Set<string>();
    for (const form of dosageForms) {
      const formKey = form.toLowerCase();
      const options = this.DOSAGE_OPTIONS_BY_FORM[formKey] ?? [];
      for (const opt of options) {
        if (!seen.has(opt)) {
          seen.add(opt);
          combined.push(opt);
        }
      }
    }
    return combined.length > 0 ? combined : this.DOSAGE_OPTIONS_BY_FORM['default'];
  });

  // Add New Medicine method signals
  addNewMethod = signal<'manual' | 'scan' | 'weblink'>('manual');
  scanningNewMedicine = signal(false);
  webLinkUrl = signal('');
  extractingFromUrl = signal(false);

  // ============================
  // Filter Tabs Config
  // ============================
  filterTabs: { id: FilterTab; label: string }[] = [
    { id: 'all', label: 'All' },
    { id: 'medicines', label: 'Medicines' },
    { id: 'supplements', label: 'Supplements' },
    { id: 'ayurvedic', label: 'Ayurvedic / Herbal' },
    { id: 'verified', label: 'Verified Only' },
  ];

  // ============================
  // Dropdown Options
  // ============================
  typeOptions = Object.entries(MEDICATION_TYPE_LABELS).map(([value, label]) => ({ value, label }));
  categoryOptions = Object.entries(MEDICATION_CATEGORY_LABELS).map(([value, label]) => ({ value, label }));
  frequencyOptions = [...FREQUENCY_OPTIONS];
  timingOptions = [...TIMING_OPTIONS];

  // ============================
  // Computed Signals
  // ============================
  stats = computed(() => {
    const meds = this.allMedicines();
    return {
      total: meds.length,
      verified: meds.filter(m => m.verified).length,
      aiIdentified: meds.filter(m => m.source === 'ai_identified').length,
      totalScans: meds.reduce((sum, m) => sum + (m.scan_count ?? 0), 0),
    };
  });

  filteredMedicines = computed(() => {
    let meds = this.allMedicines();

    // Apply filter tab
    const filter = this.activeFilter();
    switch (filter) {
      case 'medicines':
        meds = meds.filter(m =>
          m.medication_type === 'medication' || m.medication_type === 'otc' ||
          (!m.is_supplement && !m.medication_type?.match(/supplement|vitamin|herbal/))
        );
        break;
      case 'supplements':
        meds = meds.filter(m =>
          m.is_supplement || m.medication_type === 'supplement' || m.medication_type === 'vitamin'
        );
        break;
      case 'ayurvedic':
        meds = meds.filter(m =>
          m.medication_type === 'herbal' ||
          m.drug_category?.toLowerCase().includes('herbal') ||
          m.drug_category?.toLowerCase().includes('ayurvedic') ||
          m.brand_name?.toLowerCase().includes('ayurvedic')
        );
        break;
      case 'verified':
        meds = meds.filter(m => m.verified);
        break;
    }

    // Apply search term
    const term = this.searchTerm().toLowerCase().trim();
    if (term) {
      meds = meds.filter(m => {
        const brandMatch = m.brand_name?.toLowerCase().includes(term);
        const mfgMatch = m.manufacturer?.toLowerCase().includes(term);
        const saltMatch = m.generic_composition?.some(
          c => c.salt?.toLowerCase().includes(term) || c.strength?.toLowerCase().includes(term)
        );
        const aliasMatch = m.aliases?.some(a => a.toLowerCase().includes(term));
        const classMatch = m.drug_class?.toLowerCase().includes(term);
        return brandMatch || mfgMatch || saltMatch || aliasMatch || classMatch;
      });
    }

    // Apply sort
    const sort = this.sortOption();
    switch (sort) {
      case 'name_asc':
        meds = [...meds].sort((a, b) => (a.brand_name ?? '').localeCompare(b.brand_name ?? ''));
        break;
      case 'most_scanned':
        meds = [...meds].sort((a, b) => (b.scan_count ?? 0) - (a.scan_count ?? 0));
        break;
      case 'recently_added':
        meds = [...meds].sort((a, b) => {
          const dateA = a.created_at ? new Date(a.created_at).getTime() : 0;
          const dateB = b.created_at ? new Date(b.created_at).getTime() : 0;
          return dateB - dateA;
        });
        break;
    }

    return meds;
  });

  // ============================
  // Edit Form Signals
  // ============================
  editForm = signal<{
    brand_name?: string;
    manufacturer?: string;
    drug_category?: string;
    medication_type?: string;
    is_otc?: boolean;
    is_supplement?: boolean;
    prescription_required?: boolean;
    common_usage?: string;
    food_interactions?: string;
    max_daily_dose?: string;
    dosage_forms?: string[];
    common_side_effects?: string[];
    contraindications?: string[];
    key_claims?: string[];
    [key: string]: any;
  }>({});
  editComposition = signal<SaltComposition[]>([]);

  editDosageForms = computed(() =>
    (this.editForm()['dosage_forms'] as string[] ?? []).join(', ')
  );
  editSideEffects = computed(() =>
    (this.editForm()['common_side_effects'] as string[] ?? []).join(', ')
  );
  editContraindications = computed(() =>
    (this.editForm()['contraindications'] as string[] ?? []).join(', ')
  );
  editKeyClaims = computed(() =>
    (this.editForm()['key_claims'] as string[] ?? []).join(', ')
  );

  // ============================
  // Add New Form Signals
  // ============================
  newMedForm = signal<{
    brand_name: string;
    manufacturer: string;
    drug_category: string;
    medication_type: string;
    is_otc: boolean;
    is_supplement: boolean;
    prescription_required: boolean;
    common_usage: string;
    food_interactions: string;
    dosage_form_str: string;
    key_claims_str: string;
    max_daily_dose?: string;
    [key: string]: any;
  }>({
    brand_name: '',
    manufacturer: '',
    drug_category: '',
    medication_type: 'medication',
    is_otc: false,
    is_supplement: false,
    prescription_required: false,
    common_usage: '',
    food_interactions: '',
    dosage_form_str: '',
    key_claims_str: '',
  });
  newMedComposition = signal<SaltComposition[]>([{ salt: '', strength: '' }]);

  // ============================
  // "Add to My Medications" Form
  // ============================
  myMedForm = signal<{
    medication_name: string;
    generic_name: string;
    medicine_id: string;
    category: string;
    medication_type: string;
    dosage: string;
    frequency: string;
    timing_instructions: string;
    start_date: string;
    reason_purpose: string;
    prescribed_by_doctor: boolean;
    [key: string]: any;
  }>({
    medication_name: '',
    generic_name: '',
    medicine_id: '',
    category: '',
    medication_type: 'medication',
    dosage: '',
    frequency: '',
    timing_instructions: '',
    start_date: todayIST(),
    reason_purpose: '',
    prescribed_by_doctor: false,
  });

  // ============================
  // Lifecycle
  // ============================
  async ngOnInit() {
    await this.loadAllMedicines();
  }

  // ============================
  // Data Loading
  // ============================
  async loadAllMedicines() {
    this.loading.set(true);
    try {
      const { data, error } = await this.supabase
        .from('medicines')
        .select('*')
        .order('brand_name')
        .limit(500);

      if (error) {
        console.error('[MedicineDB] Load error:', error.message);
        this.notification.error('Failed to load medicines database');
        return;
      }

      this.allMedicines.set(data ?? []);
    } catch (err) {
      console.error('[MedicineDB] Load exception:', err);
      this.notification.error('Failed to load medicines database');
    } finally {
      this.loading.set(false);
    }
  }

  // ============================
  // Search
  // ============================
  onSearchInput(term: string) {
    this.searchTerm.set(term);

    // Debounced server search for more results if term is long enough
    if (this.searchTimeout) clearTimeout(this.searchTimeout);

    if (term.trim().length >= 3) {
      this.searchTimeout = setTimeout(async () => {
        try {
          const results = await this.medicinesDb.searchMedicines(term, 50);
          // Merge server results with local
          const existingIds = new Set(this.allMedicines().map(m => m.id));
          const newResults = results.filter(r => r.id && !existingIds.has(r.id));
          if (newResults.length > 0) {
            this.allMedicines.update(prev => [...prev, ...newResults]);
          }
        } catch (err) {
          console.warn('[MedicineDB] Server search failed, using local data:', err);
        }
      }, 300);
    }
  }

  clearSearch() {
    this.searchTerm.set('');
    if (this.searchTimeout) clearTimeout(this.searchTimeout);
  }

  // ============================
  // Detail Panel
  // ============================
  openDetail(med: Medicine) {
    this.selectedMedicine.set(med);
    this.viewMode.set('detail');
  }

  closeDetail() {
    this.selectedMedicine.set(null);
    this.viewMode.set('list');
  }

  // ============================
  // Edit Mode
  // ============================
  startEdit() {
    const med = this.selectedMedicine();
    if (!med) return;

    this.editForm.set({
      brand_name: med.brand_name ?? '',
      manufacturer: med.manufacturer ?? '',
      drug_category: med.drug_category ?? '',
      medication_type: med.medication_type ?? 'medication',
      drug_class: med.drug_class ?? '',
      is_otc: med.is_otc ?? false,
      is_supplement: med.is_supplement ?? false,
      prescription_required: med.prescription_required ?? false,
      common_usage: med.common_usage ?? '',
      food_interactions: med.food_interactions ?? '',
      max_daily_dose: med.max_daily_dose ?? '',
      typical_dosage_adult: med.typical_dosage_adult ?? '',
      pregnancy_category: med.pregnancy_category ?? '',
      storage_instructions: med.storage_instructions ?? '',
      dosage_forms: [...(med.dosage_forms ?? [])],
      common_side_effects: [...(med.common_side_effects ?? [])],
      contraindications: [...(med.contraindications ?? [])],
      key_claims: [...(med.key_claims ?? [])],
    });
    this.editComposition.set(
      (med.generic_composition ?? []).map(c => ({ ...c }))
    );
    this.viewMode.set('edit');
  }

  cancelEdit() {
    this.viewMode.set('detail');
  }

  updateEditForm(field: string, value: any) {
    // Handle comma-separated string -> array conversions
    if (field === 'dosage_forms_str') {
      this.editForm.update(f => ({
        ...f,
        dosage_forms: value.split(',').map((s: string) => s.trim()).filter(Boolean),
      }));
      return;
    }
    if (field === 'common_side_effects_str') {
      this.editForm.update(f => ({
        ...f,
        common_side_effects: value.split(',').map((s: string) => s.trim()).filter(Boolean),
      }));
      return;
    }
    if (field === 'contraindications_str') {
      this.editForm.update(f => ({
        ...f,
        contraindications: value.split(',').map((s: string) => s.trim()).filter(Boolean),
      }));
      return;
    }
    if (field === 'key_claims_str') {
      this.editForm.update(f => ({
        ...f,
        key_claims: value.split(',').map((s: string) => s.trim()).filter(Boolean),
      }));
      return;
    }

    this.editForm.update(f => ({ ...f, [field]: value }));
  }

  updateComposition(index: number, field: 'salt' | 'strength', value: string) {
    this.editComposition.update(comps => {
      const updated = [...comps];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  }

  addComposition() {
    this.editComposition.update(comps => [...comps, { salt: '', strength: '' }]);
  }

  removeComposition(index: number) {
    this.editComposition.update(comps => comps.filter((_, i) => i !== index));
  }

  async saveEdit() {
    const med = this.selectedMedicine();
    if (!med) return;

    this.saving.set(true);
    try {
      const form = this.editForm();
      const composition = this.editComposition().filter(c => c.salt.trim());

      const updatedData: Partial<Medicine> = {
        id: med.id,
        brand_name: form['brand_name'],
        manufacturer: form['manufacturer'] || null,
        generic_composition: composition,
        drug_category: form['drug_category'] || null,
        medication_type: form['medication_type'] || null,
        drug_class: form['drug_class'] || null,
        is_otc: form['is_otc'] ?? false,
        is_supplement: form['is_supplement'] ?? false,
        prescription_required: form['prescription_required'] ?? false,
        common_usage: form['common_usage'] || null,
        food_interactions: form['food_interactions'] || null,
        max_daily_dose: form['max_daily_dose'] || null,
        typical_dosage_adult: form['typical_dosage_adult'] || null,
        pregnancy_category: form['pregnancy_category'] || null,
        storage_instructions: form['storage_instructions'] || null,
        dosage_forms: form['dosage_forms'] ?? [],
        common_side_effects: form['common_side_effects'] ?? [],
        contraindications: form['contraindications'] ?? [],
        key_claims: form['key_claims'] ?? [],
      };

      await this.medicinesDb.contributeMedicine(updatedData);

      // Update local state
      const updatedMed: Medicine = { ...med, ...updatedData };
      this.selectedMedicine.set(updatedMed);
      this.allMedicines.update(list =>
        list.map(m => m.id === med.id ? updatedMed : m)
      );

      this.viewMode.set('detail');
      this.notification.success('Medicine updated successfully');
    } catch (err) {
      console.error('[MedicineDB] Save edit error:', err);
      this.notification.error('Failed to save changes');
    } finally {
      this.saving.set(false);
    }
  }

  // ============================
  // Add New Medicine
  // ============================
  openAddNewModal() {
    this.newMedForm.set({
      brand_name: '',
      manufacturer: '',
      drug_category: '',
      medication_type: 'medication',
      is_otc: false,
      is_supplement: false,
      prescription_required: false,
      common_usage: '',
      food_interactions: '',
      dosage_form_str: '',
      key_claims_str: '',
    });
    this.newMedComposition.set([{ salt: '', strength: '' }]);
    this.showAddModal.set(true);
    this.addNewMethod.set('manual');
    this.scanningNewMedicine.set(false);
    this.webLinkUrl.set('');
    this.extractingFromUrl.set(false);
  }

  updateNewMedForm(field: string, value: any) {
    this.newMedForm.update(f => ({ ...f, [field]: value }));
  }

  updateNewComposition(index: number, field: 'salt' | 'strength', value: string) {
    this.newMedComposition.update(comps => {
      const updated = [...comps];
      updated[index] = { ...updated[index], [field]: value };
      return updated;
    });
  }

  addNewComposition() {
    this.newMedComposition.update(comps => [...comps, { salt: '', strength: '' }]);
  }

  removeNewComposition(index: number) {
    this.newMedComposition.update(comps => comps.filter((_, i) => i !== index));
  }

  async saveNewMedicine() {
    const form = this.newMedForm();
    if (!form['brand_name']?.trim()) return;

    this.saving.set(true);
    try {
      const composition = this.newMedComposition().filter(c => c.salt.trim());
      const dosageForms = (form['dosage_form_str'] || '')
        .split(',').map((s: string) => s.trim()).filter(Boolean);
      const keyClaims = (form['key_claims_str'] || '')
        .split(',').map((s: string) => s.trim()).filter(Boolean);

      const medicineData: Partial<Medicine> = {
        brand_name: form['brand_name'].trim(),
        manufacturer: form['manufacturer'] || null,
        generic_composition: composition,
        drug_category: form['drug_category'] || null,
        medication_type: form['medication_type'] || 'medication',
        is_otc: form['is_otc'] ?? false,
        is_supplement: form['is_supplement'] ?? false,
        prescription_required: form['prescription_required'] ?? false,
        common_usage: form['common_usage'] || null,
        food_interactions: form['food_interactions'] || null,
        dosage_forms: dosageForms.length > 0 ? dosageForms : undefined,
        key_claims: keyClaims.length > 0 ? keyClaims : undefined,
        source: 'user_contributed',
        verified: false,
        scan_count: 0,
      };

      await this.medicinesDb.contributeMedicine(medicineData);

      this.showAddModal.set(false);
      this.notification.success('Medicine contributed successfully! It will be reviewed and verified.');

      // Reload the database
      await this.loadAllMedicines();
    } catch (err) {
      console.error('[MedicineDB] Contribute error:', err);
      this.notification.error('Failed to contribute medicine');
    } finally {
      this.saving.set(false);
    }
  }

  // ============================
  // Scan / Web Link Extraction
  // ============================

  async onScanNewMedicinePhoto(event: Event) {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;

    this.scanningNewMedicine.set(true);
    try {
      // Upload photo
      const storagePath = await this.medicinesDb.uploadMedicinePhoto(file);
      // Identify via AI
      const result = await this.medicinesDb.identifyMedicine(storagePath, file.name);

      const ext = result?.extracted_data;
      if (result && ext?.brand_name) {
        // Auto-fill the new medicine form with AI results
        this.newMedForm.set({
          brand_name: ext.brand_name || '',
          manufacturer: ext.manufacturer || '',
          drug_category: ext.category || '',
          medication_type: ext.product_type || 'medication',
          is_otc: ext.is_otc ?? false,
          is_supplement: ext.product_type === 'supplement',
          prescription_required: !(ext.is_otc ?? true),
          common_usage: ext.common_usage || '',
          food_interactions: ext.food_interactions || '',
          dosage_form_str: ext.dosage_form || '',
          key_claims_str: (ext.key_claims ?? []).join(', '),
        });
        // Switch to manual view FIRST so the form DOM is created
        this.addNewMethod.set('manual');

        // Set composition after a tick so Angular renders the @for loop fresh
        if (ext.generic_composition?.length) {
          const compositionData = ext.generic_composition.map((c: any) => ({
            salt: c.salt || '',
            strength: c.strength || '',
          }));
          this.newMedComposition.set([]);
          setTimeout(() => {
            this.newMedComposition.set(compositionData);
          }, 0);
        }
        this.notification.success('Medicine details extracted! Review and save.');
      } else {
        this.notification.error('Could not identify medicine from the photo. Try a clearer image.');
      }
    } catch (err) {
      console.error('[MedicineDB] Scan new error:', err);
      this.notification.error('Failed to scan medicine. Please try again.');
    } finally {
      this.scanningNewMedicine.set(false);
      // Reset file input
      if (input) input.value = '';
    }
  }

  async extractFromWebLink() {
    const url = this.webLinkUrl().trim();
    if (!url) return;

    this.extractingFromUrl.set(true);
    try {
      const data = await this.medicinesDb.extractFromWebUrl(url);

      const ext = data?.extracted_data;
      if (data && ext?.brand_name) {
        // Auto-fill the new medicine form
        this.newMedForm.set({
          brand_name: ext.brand_name || '',
          manufacturer: ext.manufacturer || '',
          drug_category: ext.category || '',
          medication_type: ext.product_type || 'medication',
          is_otc: ext.is_otc ?? false,
          is_supplement: ext.product_type === 'supplement',
          prescription_required: !(ext.is_otc ?? true),
          common_usage: ext.common_usage || '',
          food_interactions: ext.food_interactions || '',
          dosage_form_str: ext.dosage_form || '',
          key_claims_str: (ext.key_claims ?? []).join(', '),
        });
        // Switch to manual view FIRST so the form DOM is created
        this.addNewMethod.set('manual');

        // Then set composition after a tick so Angular renders the @for loop fresh
        if (ext.generic_composition?.length) {
          const compositionData = ext.generic_composition.map((c: any) => ({
            salt: c.salt || '',
            strength: c.strength || '',
          }));
          // Reset first, then set after DOM is ready
          this.newMedComposition.set([]);
          setTimeout(() => {
            this.newMedComposition.set(compositionData);
          }, 50);
        }
        this.notification.success('Medicine details extracted from link! Review and save.');
      } else {
        this.notification.error('Could not extract medicine details from this URL.');
      }
    } catch (err) {
      console.error('[MedicineDB] Web extract error:', err);
      this.notification.error('Failed to extract from URL. Please check the link.');
    } finally {
      this.extractingFromUrl.set(false);
    }
  }

  // ============================
  // Add to My Medications
  // ============================
  startAddToMyMedications(med: Medicine) {
    const compositionStr = formatComposition(med.generic_composition ?? []);

    this.myMedForm.set({
      medication_name: med.brand_name,
      generic_name: compositionStr || med.drug_class || '',
      medicine_id: med.id || '',
      category: med.drug_category || 'other',
      medication_type: med.medication_type || 'medication',
      dosage: '',
      frequency: '',
      timing_instructions: '',
      start_date: todayIST(),
      reason_purpose: med.common_usage || '',
      prescribed_by_doctor: !med.is_otc,
    });
    this.showAddToMyMedsModal.set(true);
  }

  updateMyMedForm(field: string, value: any) {
    this.myMedForm.update(f => ({ ...f, [field]: value }));
  }

  async saveToMyMedications() {
    const form = this.myMedForm();
    if (!form['medication_name']?.trim()) return;

    this.saving.set(true);
    try {
      // If user selected "Other (custom)", use the custom dosage value
      const dosageValue = form['dosage'] === '__other__'
        ? (this.customDosage().trim() || null)
        : (form['dosage'] || null);

      // Sanitize medication_type and category to match DB CHECK constraints
      const validMedTypes: string[] = ['medication', 'supplement', 'vitamin', 'herbal', 'otc'];
      const validCategories: string[] = [
        'pain_relief', 'antibiotic', 'antidiabetic', 'antihypertensive',
        'thyroid', 'cholesterol', 'vitamin', 'mineral', 'probiotic',
        'antacid', 'antiallergic', 'antidepressant', 'anxiolytic',
        'cardiac', 'respiratory', 'gastrointestinal', 'dermatological',
        'hormonal', 'immunosuppressant', 'anticoagulant',
        'liver_support', 'joint_support', 'heart_health', 'immunity',
        'digestive', 'protein', 'herbal', 'other',
      ];

      const rawMedType = (form['medication_type'] || 'medication').toLowerCase();
      const sanitizedMedType = validMedTypes.includes(rawMedType) ? rawMedType : 'medication';

      const rawCategory = (form['category'] || 'other').toLowerCase();
      const sanitizedCategory = validCategories.includes(rawCategory) ? rawCategory : 'other';

      await this.medicationsService.addMedication({
        medication_name: form['medication_name'],
        generic_name: form['generic_name'] || null,
        medicine_id: form['medicine_id'] || null,
        category: sanitizedCategory as MedicationCategory,
        medication_type: sanitizedMedType as MedicationType,
        dosage: dosageValue,
        frequency: form['frequency'] || null,
        timing_instructions: form['timing_instructions'] || null,
        start_date: form['start_date'] || todayIST(),
        reason_purpose: form['reason_purpose'] || null,
        prescribed_by_doctor: form['prescribed_by_doctor'] ?? false,
        status: 'current',
        route: 'oral',
        side_effects: [],
        source: 'manual',
      });

      this.showAddToMyMedsModal.set(false);
      this.notification.success(`${form['medication_name']} added to your medications`);
    } catch (err) {
      console.error('[MedicineDB] Add to meds error:', err);
      this.notification.error('Failed to add medication');
    } finally {
      this.saving.set(false);
    }
  }

  // ============================
  // AI Enrich
  // ============================
  async aiEnrich(med: Medicine) {
    this.notification.show('AI enrichment is processing... This may take a moment.', 'info');
    try {
      // Upload a "virtual" identification request using the contribute endpoint
      // with enrichment flag to trigger AI enrichment via edge function
      await this.medicinesDb.contributeMedicine({
        id: med.id,
        brand_name: med.brand_name,
        source: med.source || 'seed',
      });
      this.notification.success('AI enrichment request submitted. Data will be updated shortly.');
      // Reload after a small delay
      setTimeout(() => this.loadAllMedicines(), 2000);
    } catch (err) {
      console.error('[MedicineDB] AI enrich error:', err);
      this.notification.error('AI enrichment failed');
    }
  }

  // ============================
  // Display Helpers
  // ============================
  getMedEmoji(med: Medicine): string {
    if (med.is_supplement || med.medication_type === 'supplement' ||
        med.medication_type === 'vitamin' || med.medication_type === 'herbal') {
      return '\uD83C\uDF3F'; // herb emoji
    }
    return '\uD83D\uDC8A'; // pill emoji
  }

  getMedIconBg(med: Medicine): string {
    if (med.is_supplement || med.medication_type === 'supplement' ||
        med.medication_type === 'vitamin' || med.medication_type === 'herbal') {
      return 'bg-accent-50';
    }
    return 'bg-primary-50';
  }

  getCompositionLine(med: Medicine): string {
    return formatComposition(med.generic_composition ?? []);
  }

  getTypeLabel(type: string): string {
    return (MEDICATION_TYPE_LABELS as Record<string, string>)[type] || type || 'Unknown';
  }

  getCategoryLabel(category: string): string {
    return (MEDICATION_CATEGORY_LABELS as Record<string, string>)[category] || category || 'Other';
  }

  formatSource(source: string): string {
    switch (source) {
      case 'seed': return 'Seed Data';
      case 'ai_identified': return 'AI Identified';
      case 'user_contributed': return 'User Contributed';
      default: return source;
    }
  }

  formatDate(dateStr: string): string {
    try {
      return new Date(dateStr).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
    } catch {
      return dateStr;
    }
  }

  hasLabEffects(med: Medicine): boolean {
    return !!med.lab_effects && Object.keys(med.lab_effects).length > 0;
  }

  getLabEffectEntries(med: Medicine): { key: string; value: string }[] {
    if (!med.lab_effects) return [];
    return Object.entries(med.lab_effects).map(([key, value]) => ({ key, value }));
  }

  getInteractionColor(severity: string): string {
    switch (severity) {
      case 'severe':
      case 'contraindicated':
        return 'bg-red-50 border-red-200';
      case 'moderate':
        return 'bg-amber-50 border-amber-200';
      case 'mild':
        return 'bg-yellow-50 border-yellow-200';
      default:
        return 'bg-gray-50 border-gray-200';
    }
  }
}
