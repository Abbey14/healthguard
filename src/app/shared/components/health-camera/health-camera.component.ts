// ============================
// Health Camera Component
// Reusable: capture/pick → classify → review/edit → save
// Usage: <app-health-camera [contextHint]="'wearable'" [mode]="'inline'" (saved)="onSaved($event)" (dismissed)="onDismissed()" />
// ============================

import {
  Component, signal, computed, Input, Output, EventEmitter,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  HealthCameraService, ClassificationResult, RoutingResult,
  ImageType, RoutingTarget,
  IMAGE_TYPE_LABELS, IMAGE_TYPE_ICONS, ROUTING_TARGET_LABELS,
} from '../../../core/services/health-camera.service';
import { NotificationService } from '../../../core/services/notification.service';
import { MedicationsService } from '../../../core/services/medications.service';
import { MedicationCategory } from '../../../core/models/medication.model';

type CameraState = 'capture' | 'processing' | 'results' | 'editing' | 'saving' | 'saved' | 'error';

// Wearable field definitions for the edit form
interface EditField {
  key: string;
  label: string;
  unit: string;
  type: 'number' | 'text' | 'time' | 'date';
}

const WEARABLE_EDIT_FIELDS: EditField[] = [
  { key: 'date', label: 'Date', unit: '', type: 'date' },
  { key: 'device_name', label: 'Device', unit: '', type: 'text' },
  { key: 'sleep_duration_minutes', label: 'Sleep Duration', unit: 'min', type: 'number' },
  { key: 'sleep_score', label: 'Sleep Score', unit: '/100', type: 'number' },
  { key: 'deep_sleep_minutes', label: 'Deep Sleep', unit: 'min', type: 'number' },
  { key: 'light_sleep_minutes', label: 'Light Sleep', unit: 'min', type: 'number' },
  { key: 'rem_sleep_minutes', label: 'REM Sleep', unit: 'min', type: 'number' },
  { key: 'awake_minutes', label: 'Awake Time', unit: 'min', type: 'number' },
  { key: 'sleep_start', label: 'Bedtime', unit: '', type: 'time' },
  { key: 'sleep_end', label: 'Wake Time', unit: '', type: 'time' },
  { key: 'resting_heart_rate', label: 'Resting HR', unit: 'bpm', type: 'number' },
  { key: 'avg_heart_rate', label: 'Avg HR', unit: 'bpm', type: 'number' },
  { key: 'max_heart_rate', label: 'Max HR', unit: 'bpm', type: 'number' },
  { key: 'heart_rate_variability', label: 'HRV', unit: 'ms', type: 'number' },
  { key: 'spo2_avg', label: 'SpO2 Avg', unit: '%', type: 'number' },
  { key: 'spo2_min', label: 'SpO2 Min', unit: '%', type: 'number' },
  { key: 'steps', label: 'Steps', unit: '', type: 'number' },
  { key: 'distance_km', label: 'Distance', unit: 'km', type: 'number' },
  { key: 'active_minutes', label: 'Active Minutes', unit: 'min', type: 'number' },
  { key: 'calories_burned', label: 'Calories', unit: 'kcal', type: 'number' },
  { key: 'exercise_minutes', label: 'Exercise', unit: 'min', type: 'number' },
  { key: 'stress_score', label: 'Stress Score', unit: '/100', type: 'number' },
  { key: 'respiratory_rate', label: 'Resp Rate', unit: 'br/min', type: 'number' },
  { key: 'systolic_bp', label: 'Systolic BP', unit: 'mmHg', type: 'number' },
  { key: 'diastolic_bp', label: 'Diastolic BP', unit: 'mmHg', type: 'number' },
  { key: 'water_intake_ml', label: 'Water Intake', unit: 'ml', type: 'number' },
];

const BODY_COMP_EDIT_FIELDS: EditField[] = [
  { key: 'weight_kg', label: 'Weight', unit: 'kg', type: 'number' },
  { key: 'height_cm', label: 'Height', unit: 'cm', type: 'number' },
  { key: 'bmi', label: 'BMI', unit: '', type: 'number' },
  { key: 'body_fat_percent', label: 'Body Fat', unit: '%', type: 'number' },
  { key: 'visceral_fat_level', label: 'Visceral Fat', unit: '', type: 'number' },
  { key: 'muscle_mass_kg', label: 'Muscle Mass', unit: 'kg', type: 'number' },
  { key: 'basal_metabolic_rate', label: 'BMR', unit: 'kcal', type: 'number' },
  { key: 'body_age', label: 'Body Age', unit: 'yrs', type: 'number' },
  { key: 'body_water_percent', label: 'Body Water', unit: '%', type: 'number' },
  { key: 'bone_mass_kg', label: 'Bone Mass', unit: 'kg', type: 'number' },
  { key: 'metabolic_age', label: 'Metabolic Age', unit: 'yrs', type: 'number' },
  { key: 'protein_percent', label: 'Protein', unit: '%', type: 'number' },
  { key: 'subcutaneous_fat_percent', label: 'Subcutaneous Fat', unit: '%', type: 'number' },
];

@Component({
  selector: 'app-health-camera',
  standalone: true,
  imports: [FormsModule],
  template: `
    <!-- Modal backdrop (only in modal mode) -->
    @if (mode === 'modal') {
      <div class="fixed inset-0 bg-black/50 z-40" (click)="dismiss()"></div>
    }

    <!-- Main container: modal or inline -->
    <div [class]="mode === 'modal' ? 'fixed inset-x-0 bottom-0 sm:inset-auto sm:top-1/2 sm:left-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 z-50 bg-white w-full sm:max-w-lg sm:rounded-2xl rounded-t-2xl max-h-[90vh] overflow-y-auto shadow-xl' : ''">
      <div class="p-5">

        <!-- Header -->
        <div class="flex items-center justify-between mb-4">
          <h3 class="text-lg font-semibold text-gray-900 flex items-center gap-2">
            📸 Health Camera
          </h3>
          @if (mode === 'modal') {
            <button (click)="dismiss()" class="text-gray-400 hover:text-gray-600 p-1">
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
            </button>
          }
        </div>

        <!-- ===================== CAPTURE STATE ===================== -->
        @if (state() === 'capture') {
          <div class="space-y-4">
            <p class="text-sm text-gray-500">Take a photo or select from gallery to extract health data automatically.</p>

            <!-- Capture buttons -->
            <div class="grid grid-cols-2 gap-3">
              <label class="flex flex-col items-center gap-2 p-6 border-2 border-dashed border-gray-200 rounded-xl hover:border-primary-300 hover:bg-primary-50/50 cursor-pointer transition-colors">
                <svg class="w-8 h-8 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z"/>
                  <path stroke-linecap="round" stroke-linejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z"/>
                </svg>
                <span class="text-sm font-medium text-gray-700">Camera</span>
                <input type="file" accept="image/*" capture="environment" class="hidden" (change)="onFileSelected($event)">
              </label>

              <label class="flex flex-col items-center gap-2 p-6 border-2 border-dashed border-gray-200 rounded-xl hover:border-primary-300 hover:bg-primary-50/50 cursor-pointer transition-colors">
                <svg class="w-8 h-8 text-primary-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 15.75l5.159-5.159a2.25 2.25 0 013.182 0l5.159 5.159m-1.5-1.5l1.409-1.409a2.25 2.25 0 013.182 0l2.909 2.909M3.75 21h16.5A2.25 2.25 0 0022.5 18.75V5.25A2.25 2.25 0 0020.25 3H3.75A2.25 2.25 0 001.5 5.25v13.5A2.25 2.25 0 003.75 21z"/>
                </svg>
                <span class="text-sm font-medium text-gray-700">Gallery</span>
                <input type="file" accept="image/*" class="hidden" (change)="onFileSelected($event)">
              </label>
            </div>

            @if (contextHint) {
              <p class="text-xs text-gray-400 text-center">Optimized for {{ getContextLabel() }} images</p>
            }
          </div>
        }

        <!-- ===================== PROCESSING STATE ===================== -->
        @if (state() === 'processing') {
          <div class="flex flex-col items-center py-10 gap-4">
            <div class="relative">
              <div class="w-16 h-16 border-4 border-primary-100 rounded-full"></div>
              <div class="absolute inset-0 w-16 h-16 border-4 border-primary-600 border-t-transparent rounded-full animate-spin"></div>
            </div>
            <div class="text-center">
              <p class="text-sm font-medium text-gray-800">Analyzing image...</p>
              <p class="text-xs text-gray-500 mt-1">AI is classifying and extracting health data</p>
            </div>
            <!-- Preview thumbnail -->
            @if (capturedImage()) {
              <img [src]="capturedImage()" alt="Captured" class="w-32 h-32 object-cover rounded-lg opacity-75 mt-2">
            }
          </div>
        }

        <!-- ===================== RESULTS STATE ===================== -->
        @if (state() === 'results' && classification()) {
          <div class="space-y-4">
            <!-- Classification badge -->
            <div class="flex items-center gap-3 p-3 rounded-xl" [class]="getConfidenceBg()">
              <span class="text-2xl">{{ getTypeIcon() }}</span>
              <div class="flex-1 min-w-0">
                <p class="text-sm font-semibold text-gray-800">{{ getTypeLabel() }}</p>
                <p class="text-xs text-gray-500 truncate">{{ classification()!.summary }}</p>
              </div>
              <span class="px-2 py-0.5 text-xs font-medium rounded-full" [class]="getConfidenceBadge()">
                {{ classification()!.classification_confidence }}%
              </span>
            </div>

            <!-- Extracted data preview (key values) -->
            @if (extractedPreviewFields().length > 0) {
              <div class="bg-gray-50 rounded-xl p-4">
                <h4 class="text-xs font-semibold text-gray-500 uppercase tracking-wide mb-2">Extracted Data</h4>
                <div class="grid grid-cols-2 gap-2">
                  @for (field of extractedPreviewFields(); track field.key) {
                    <div class="flex justify-between items-baseline">
                      <span class="text-xs text-gray-500">{{ field.label }}</span>
                      <span class="text-sm font-semibold text-gray-800">{{ field.displayValue }} <span class="text-[10px] text-gray-400 font-normal">{{ field.unit }}</span></span>
                    </div>
                  }
                </div>
              </div>
            }

            <!-- Routing info -->
            <div class="flex items-center gap-2 text-xs text-gray-500">
              <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 7l5 5m0 0l-5 5m5-5H6"/></svg>
              Will save to: <span class="font-medium text-gray-700">{{ getRoutingLabel() }}</span>
            </div>

            <!-- Medical report advisory -->
            @if (classification()!.routing_suggestion === 'medical_records') {
              <div class="p-3 bg-amber-50 border border-amber-200 rounded-xl">
                <p class="text-xs font-semibold text-amber-800 mb-1">📋 Medical Report Detected</p>
                <p class="text-[11px] text-amber-700">For full analysis with reference ranges and abnormal flags, upload this report on the Medical Records page.</p>
              </div>
            }

            <!-- Medicine Confirmation Dialog -->
            @if (classification()!.routing_suggestion === 'medications_tracker') {
              <div class="p-4 bg-blue-50 border border-blue-200 rounded-xl space-y-3">
                <p class="text-xs font-semibold text-blue-800 flex items-center gap-1.5">💊 Medicine Identified</p>
                <!-- Medicine details card -->
                <div class="bg-white rounded-lg p-3 border border-blue-100 space-y-1.5">
                  @if (classification()!.extracted_data['brand_name']) {
                    <p class="text-sm font-semibold text-gray-800">{{ classification()!.extracted_data['brand_name'] }}</p>
                  }
                  @if (classification()!.extracted_data['generic_name']) {
                    <p class="text-xs text-gray-500">{{ classification()!.extracted_data['generic_name'] }}</p>
                  }
                  <div class="flex flex-wrap gap-1.5">
                    @if (classification()!.extracted_data['strength']) {
                      <span class="text-[10px] px-1.5 py-0.5 bg-blue-100 text-blue-700 rounded-full">{{ classification()!.extracted_data['strength'] }}</span>
                    }
                    @if (classification()!.extracted_data['dosage_form']) {
                      <span class="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-600 rounded-full">{{ classification()!.extracted_data['dosage_form'] }}</span>
                    }
                    @if (classification()!.extracted_data['manufacturer']) {
                      <span class="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-500 rounded-full">{{ classification()!.extracted_data['manufacturer'] }}</span>
                    }
                  </div>
                </div>
                <p class="text-[11px] text-blue-600">What would you like to do?</p>
              </div>
            }

            <!-- Action buttons -->
            <div class="flex gap-2">
              @if (classification()!.routing_suggestion === 'medical_records') {
                <button (click)="navigateTo('/records')" class="flex-1 px-4 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors">
                  📤 Go to Medical Records
                </button>
                <button (click)="confirmSave()" class="px-4 py-2.5 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors">
                  📋 Save Preview
                </button>
              } @else if (classification()!.routing_suggestion === 'medications_tracker') {
                <button (click)="addToMedications()" class="flex-1 px-4 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors">
                  💊 Add to Medications
                </button>
                <button (click)="confirmSave()" class="px-4 py-2.5 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors">
                  📝 Just Log
                </button>
              } @else {
                <button (click)="confirmSave()" class="flex-1 px-4 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700 transition-colors">
                  ✓ {{ getConfirmButtonText() }}
                </button>
                <button (click)="startEditing()" class="px-4 py-2.5 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors">
                  Edit
                </button>
              }
              <button (click)="retake()" class="px-4 py-2.5 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50 transition-colors">
                Retake
              </button>
            </div>

            <!-- Reclassify option -->
            @if (classification()!.classification_confidence < 85) {
              <div class="text-center">
                <button (click)="showReclassify.set(!showReclassify())" class="text-xs text-primary-600 hover:underline">
                  Wrong classification? Change type
                </button>
                @if (showReclassify()) {
                  <div class="mt-2 grid grid-cols-3 gap-1.5">
                    @for (type of allImageTypes; track type) {
                      <button (click)="reclassify(type)" class="px-2 py-1.5 text-[11px] rounded-lg border hover:bg-primary-50 transition-colors"
                              [class]="classification()!.image_type === type ? 'border-primary-300 bg-primary-50 text-primary-700 font-medium' : 'border-gray-200 text-gray-600'">
                        {{ getTypeIconFor(type) }} {{ getTypeLabelFor(type) }}
                      </button>
                    }
                  </div>
                }
              </div>
            }
          </div>
        }

        <!-- ===================== EDITING STATE ===================== -->
        @if (state() === 'editing') {
          <div class="space-y-4">
            <div class="flex items-center justify-between">
              <h4 class="text-sm font-semibold text-gray-800">Edit Extracted Data</h4>
              <span class="text-xs text-gray-400">{{ getTypeIcon() }} {{ getTypeLabel() }}</span>
            </div>

            <div class="space-y-2 max-h-[50vh] overflow-y-auto pr-1">
              @for (field of editFields(); track field.key) {
                <div class="flex items-center gap-2">
                  <label class="text-xs text-gray-500 w-28 shrink-0 text-right">{{ field.label }}</label>
                  @if (field.type === 'number') {
                    <input type="number" [step]="field.key.includes('km') || field.key.includes('percent') || field.key.includes('ratio') ? '0.1' : '1'"
                           [ngModel]="editData()[field.key]"
                           (ngModelChange)="updateEditField(field.key, $event)"
                           class="flex-1 px-2.5 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-primary-400 focus:ring-1 focus:ring-primary-200">
                  } @else if (field.type === 'time') {
                    <input type="time"
                           [ngModel]="editData()[field.key]"
                           (ngModelChange)="updateEditField(field.key, $event)"
                           class="flex-1 px-2.5 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-primary-400 focus:ring-1 focus:ring-primary-200">
                  } @else if (field.type === 'date') {
                    <input type="date"
                           [ngModel]="editData()[field.key]"
                           (ngModelChange)="updateEditField(field.key, $event)"
                           class="flex-1 px-2.5 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-primary-400 focus:ring-1 focus:ring-primary-200">
                  } @else {
                    <input type="text"
                           [ngModel]="editData()[field.key]"
                           (ngModelChange)="updateEditField(field.key, $event)"
                           class="flex-1 px-2.5 py-1.5 border border-gray-200 rounded-lg text-sm focus:outline-none focus:border-primary-400 focus:ring-1 focus:ring-primary-200">
                  }
                  @if (field.unit) {
                    <span class="text-[10px] text-gray-400 w-10 shrink-0">{{ field.unit }}</span>
                  }
                </div>
              }
            </div>

            <div class="flex gap-2 pt-2 border-t border-gray-100">
              <button (click)="saveEditedData()" class="flex-1 px-4 py-2.5 bg-primary-600 text-white rounded-lg text-sm font-medium hover:bg-primary-700">
                ✓ Save Edited Data
              </button>
              <button (click)="state.set('results')" class="px-4 py-2.5 border border-gray-200 text-gray-700 rounded-lg text-sm font-medium hover:bg-gray-50">
                Cancel
              </button>
            </div>
          </div>
        }

        <!-- ===================== SAVING STATE ===================== -->
        @if (state() === 'saving') {
          <div class="flex flex-col items-center py-8 gap-3">
            <div class="w-10 h-10 border-3 border-primary-600 border-t-transparent rounded-full animate-spin"></div>
            <p class="text-sm font-medium text-gray-700">Saving to {{ getRoutingLabel() }}...</p>
          </div>
        }

        <!-- ===================== SAVED STATE ===================== -->
        @if (state() === 'saved') {
          <div class="text-center py-8">
            <div class="w-14 h-14 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-3">
              <svg class="w-7 h-7 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
              </svg>
            </div>
            <p class="text-sm font-semibold text-gray-800">Data Saved Successfully!</p>
            <p class="text-xs text-gray-500 mt-1">{{ routingResult()?.summary || classification()?.summary }}</p>
            @if (routingResult()?.diaryText && routingResult()?.target !== 'diary_entries') {
              <p class="text-[10px] text-green-600 mt-1">📝 Diary note also added</p>
            }
            <div class="flex flex-wrap gap-2 mt-5 justify-center">
              @if (routingResult()?.target === 'wearable_data') {
                <button (click)="navigateTo('/wearable-data')" class="px-4 py-2 text-sm font-medium text-primary-600 hover:bg-primary-50 rounded-lg transition-colors">
                  View Wearable Data →
                </button>
              }
              @if (routingResult()?.target === 'body_composition') {
                <button (click)="navigateTo('/body-composition')" class="px-4 py-2 text-sm font-medium text-primary-600 hover:bg-primary-50 rounded-lg transition-colors">
                  View Body Composition →
                </button>
              }
              @if (routingResult()?.target === 'diary_entries') {
                <button (click)="navigateTo('/diary')" class="px-4 py-2 text-sm font-medium text-primary-600 hover:bg-primary-50 rounded-lg transition-colors">
                  View Diary →
                </button>
              }
              <button (click)="retake()" class="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-lg transition-colors">
                Scan Another
              </button>
              @if (mode === 'modal') {
                <button (click)="dismiss()" class="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-lg transition-colors">
                  Done
                </button>
              }
            </div>
          </div>
        }

        <!-- ===================== ERROR STATE ===================== -->
        @if (state() === 'error') {
          <div class="text-center py-8">
            <div class="w-14 h-14 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-3">
              <svg class="w-7 h-7 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v3.75m9-.75a9 9 0 11-18 0 9 9 0 0118 0zm-9 3.75h.008v.008H12v-.008z"/>
              </svg>
            </div>
            <p class="text-sm font-semibold text-gray-800">Something went wrong</p>
            <p class="text-xs text-red-500 mt-1">{{ errorMessage() }}</p>
            <div class="flex gap-2 mt-5 justify-center">
              <button (click)="retake()" class="px-4 py-2 text-sm font-medium text-primary-600 hover:bg-primary-50 rounded-lg">
                Try Again
              </button>
              @if (mode === 'modal') {
                <button (click)="dismiss()" class="px-4 py-2 text-sm font-medium text-gray-600 hover:bg-gray-50 rounded-lg">
                  Cancel
                </button>
              }
            </div>
          </div>
        }

      </div>
    </div>
  `,
})
export class HealthCameraComponent {
  @Input() contextHint?: string;
  @Input() mode: 'modal' | 'inline' = 'inline';

  @Output() saved = new EventEmitter<{
    classification: ClassificationResult;
    routing: RoutingResult;
    imageDataUrl?: string;         // Original captured image for display
    imageThumbnail?: string;       // Small base64 thumbnail (for diary inline display)
  }>();
  @Output() dismissed = new EventEmitter<void>();

  // State
  state = signal<CameraState>('capture');
  capturedImage = signal<string | null>(null);
  classification = signal<ClassificationResult | null>(null);
  routingResult = signal<RoutingResult | null>(null);
  editData = signal<Record<string, unknown>>({});
  errorMessage = signal('');
  showReclassify = signal(false);

  // All image types for reclassification
  allImageTypes: ImageType[] = [
    'wearable_screenshot', 'medical_report', 'body_composition',
    'food_photo', 'medicine_photo', 'prescription',
    'exercise_screenshot', 'skin_condition', 'unknown',
  ];

  // Computed: preview fields from extracted data
  extractedPreviewFields = computed(() => {
    const cls = this.classification();
    if (!cls) return [];

    const data = cls.extracted_data;
    const fields: { key: string; label: string; displayValue: string; unit: string }[] = [];

    const addField = (key: string, label: string, unit: string, formatter?: (v: unknown) => string) => {
      if (data[key] != null) {
        const val = formatter ? formatter(data[key]) : String(data[key]);
        fields.push({ key, label, displayValue: val, unit });
      }
    };

    switch (cls.image_type) {
      case 'wearable_screenshot':
      case 'exercise_screenshot':
        addField('sleep_duration_minutes', 'Sleep', 'h', (v) => (Number(v) / 60).toFixed(1));
        addField('sleep_score', 'Sleep Score', '/100');
        addField('deep_sleep_minutes', 'Deep Sleep', 'min');
        addField('resting_heart_rate', 'RHR', 'bpm');
        addField('heart_rate_variability', 'HRV', 'ms');
        addField('spo2_avg', 'SpO2', '%');
        addField('steps', 'Steps', '');
        addField('active_minutes', 'Active', 'min');
        addField('calories_burned', 'Calories', 'kcal');
        addField('distance_km', 'Distance', 'km');
        addField('stress_score', 'Stress', '/100');
        addField('exercise_minutes', 'Exercise', 'min');
        addField('systolic_bp', 'BP', 'mmHg', (v) => `${v}/${data['diastolic_bp'] || '?'}`);
        addField('water_intake_ml', 'Water', 'L', (v) => (Number(v) / 1000).toFixed(1));
        break;

      case 'body_composition':
        addField('weight_kg', 'Weight', 'kg');
        addField('bmi', 'BMI', '');
        addField('body_fat_percent', 'Body Fat', '%');
        addField('muscle_mass_kg', 'Muscle', 'kg');
        addField('visceral_fat_level', 'Visceral Fat', '');
        addField('basal_metabolic_rate', 'BMR', 'kcal');
        addField('body_age', 'Body Age', 'yrs');
        addField('body_water_percent', 'Water', '%');
        addField('bone_mass_kg', 'Bone', 'kg');
        break;

      case 'food_photo':
        addField('total_calories_est', 'Est. Calories', 'kcal');
        addField('meal_type', 'Meal Type', '');
        if (data['food_items'] && Array.isArray(data['food_items'])) {
          fields.push({ key: 'items', label: 'Items', displayValue: String((data['food_items'] as any[]).length), unit: '' });
        }
        break;

      case 'medical_report':
        if (data['tests'] && Array.isArray(data['tests'])) {
          fields.push({ key: 'tests', label: 'Tests Found', displayValue: String((data['tests'] as any[]).length), unit: '' });
        }
        addField('report_name', 'Lab', '');
        addField('report_date', 'Date', '');
        break;

      case 'medicine_photo':
        addField('brand_name', 'Medicine', '');
        addField('strength', 'Strength', '');
        addField('dosage_form', 'Form', '');
        break;
    }

    return fields.slice(0, 8); // Max 8 preview fields
  });

  // Computed: edit fields based on image type
  editFields = computed(() => {
    const cls = this.classification();
    if (!cls) return [];

    switch (cls.image_type) {
      case 'wearable_screenshot':
      case 'exercise_screenshot':
        return WEARABLE_EDIT_FIELDS;
      case 'body_composition':
        return BODY_COMP_EDIT_FIELDS;
      default:
        // For other types, generate fields from extracted data keys
        return Object.keys(cls.extracted_data)
          .filter(k => typeof cls.extracted_data[k] !== 'object')
          .map(k => ({
            key: k,
            label: k.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
            unit: '',
            type: (typeof cls.extracted_data[k] === 'number' ? 'number' : 'text') as 'number' | 'text',
          }));
    }
  });

  constructor(
    private healthCameraService: HealthCameraService,
    private notification: NotificationService,
    private medicationsService: MedicationsService,
    private router: Router,
  ) {}

  // ============================
  // File Selection
  // ============================

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input?.files?.[0];
    if (!file) return;

    try {
      // Read file as data URL
      const dataUrl = await this.healthCameraService.fileToDataUrl(file);
      this.capturedImage.set(dataUrl);

      // Start processing
      this.state.set('processing');
      const result = await this.healthCameraService.classifyImage(dataUrl, this.contextHint);
      this.classification.set(result);
      this.editData.set({ ...result.extracted_data });

      // Auto-enter edit mode for wearable/body_comp so user can review values before saving
      if (result.image_type === 'wearable_screenshot' || result.image_type === 'exercise_screenshot' || result.image_type === 'body_composition') {
        this.state.set('editing');
      } else {
        this.state.set('results');
      }
    } catch (err) {
      console.error('[HealthCamera] classification error:', err);
      this.errorMessage.set((err as Error).message || 'Failed to classify image');
      this.state.set('error');
    }

    // Reset input so same file can be re-selected
    input.value = '';
  }

  // ============================
  // Actions
  // ============================

  async confirmSave(): Promise<void> {
    const cls = this.classification();
    if (!cls) return;

    this.state.set('saving');
    try {
      // Generate thumbnail for food photos
      let thumbnail: string | undefined;
      if (cls.image_type === 'food_photo' && this.capturedImage()) {
        try {
          thumbnail = await this.healthCameraService.generateThumbnail(this.capturedImage()!);
        } catch { /* non-fatal */ }
      }

      const result = await this.healthCameraService.routeToModule(cls, undefined, thumbnail);
      this.routingResult.set(result);

      if (result.success) {
        // For diary context: also cross-post diary note if routed elsewhere
        if (this.contextHint === 'diary' && result.target !== 'diary_entries' && result.diaryText) {
          this.healthCameraService.saveDiaryNote(result.diaryText).catch(() => {});
        }

        this.state.set('saved');
        this.saved.emit({
          classification: cls,
          routing: result,
          imageDataUrl: this.capturedImage() || undefined,
          imageThumbnail: thumbnail || result.imageThumbnail,
        });
        this.notification.show('Health data saved successfully!', 'success');
      } else {
        this.errorMessage.set(result.error || 'Failed to save data');
        this.state.set('error');
      }
    } catch (err) {
      this.errorMessage.set((err as Error).message || 'Save failed');
      this.state.set('error');
    }
  }

  async saveEditedData(): Promise<void> {
    const cls = this.classification();
    if (!cls) return;

    this.state.set('saving');
    try {
      let thumbnail: string | undefined;
      if (cls.image_type === 'food_photo' && this.capturedImage()) {
        try {
          thumbnail = await this.healthCameraService.generateThumbnail(this.capturedImage()!);
        } catch { /* non-fatal */ }
      }

      const result = await this.healthCameraService.routeToModule(cls, this.editData(), thumbnail);
      this.routingResult.set(result);

      if (result.success) {
        if (this.contextHint === 'diary' && result.target !== 'diary_entries' && result.diaryText) {
          this.healthCameraService.saveDiaryNote(result.diaryText).catch(() => {});
        }

        this.state.set('saved');
        this.saved.emit({
          classification: cls,
          routing: result,
          imageDataUrl: this.capturedImage() || undefined,
          imageThumbnail: thumbnail || result.imageThumbnail,
        });
        this.notification.show('Edited data saved successfully!', 'success');
      } else {
        this.errorMessage.set(result.error || 'Failed to save data');
        this.state.set('error');
      }
    } catch (err) {
      this.errorMessage.set((err as Error).message || 'Save failed');
      this.state.set('error');
    }
  }

  async addToMedications(): Promise<void> {
    const cls = this.classification();
    if (!cls) return;

    this.state.set('saving');
    try {
      const data = cls.extracted_data;
      const brandName = (data['brand_name'] as string) || 'Unknown Medicine';
      const genericName = (data['generic_name'] as string) || null;
      const strength = (data['strength'] as string) || null;
      const dosageForm = (data['dosage_form'] as string) || null;
      const category = ((data['category'] as string) || 'other') as MedicationCategory;
      const isSupplement = ['supplement', 'vitamin', 'herbal'].includes((data['product_type'] as string) || '');

      await this.medicationsService.addMedication({
        medication_name: brandName,
        generic_name: genericName,
        medication_type: isSupplement ? 'supplement' : 'medication',
        category,
        dosage: strength || (dosageForm ? dosageForm : null),
        source: 'photo_scan',
        notes: [
          dosageForm ? `Form: ${dosageForm}` : '',
          data['manufacturer'] ? `By: ${data['manufacturer']}` : '',
          data['common_usage'] ? `Usage: ${data['common_usage']}` : '',
        ].filter(Boolean).join('. ') || null,
      });

      // Also cross-post to diary if in diary context
      const diaryText = `📸 Medicine captured — ${brandName}${strength ? ' ' + strength : ''}. Added to Medications tracker.`;
      if (this.contextHint === 'diary') {
        this.healthCameraService.saveDiaryNote(diaryText).catch(() => {});
      }

      this.routingResult.set({
        success: true,
        target: 'medications_tracker',
        summary: `${brandName} added to your medications`,
        diaryText,
      });

      this.state.set('saved');
      this.saved.emit({
        classification: cls,
        routing: this.routingResult()!,
        imageDataUrl: this.capturedImage() || undefined,
      });
      this.notification.show(`${brandName} added to medications!`, 'success');
    } catch (err) {
      this.errorMessage.set((err as Error).message || 'Failed to add medication');
      this.state.set('error');
    }
  }

  startEditing(): void {
    const cls = this.classification();
    if (cls) {
      this.editData.set({ ...cls.extracted_data });
    }
    this.state.set('editing');
  }

  updateEditField(key: string, value: unknown): void {
    const current = { ...this.editData() };
    current[key] = value;
    this.editData.set(current);
  }

  retake(): void {
    this.state.set('capture');
    this.capturedImage.set(null);
    this.classification.set(null);
    this.routingResult.set(null);
    this.editData.set({});
    this.errorMessage.set('');
    this.showReclassify.set(false);
  }

  dismiss(): void {
    this.dismissed.emit();
  }

  reclassify(newType: ImageType): void {
    const cls = this.classification();
    if (!cls) return;

    // Map type to routing
    const routingMap: Record<ImageType, RoutingTarget> = {
      wearable_screenshot: 'wearable_data',
      medical_report: 'medical_records',
      body_composition: 'body_composition',
      food_photo: 'diary_entries',
      medicine_photo: 'medications_tracker',
      prescription: 'medical_records',
      exercise_screenshot: 'wearable_data',
      skin_condition: 'none',
      unknown: 'none',
    };

    this.classification.set({
      ...cls,
      image_type: newType,
      routing_suggestion: routingMap[newType],
      user_confirmed: true,
    } as ClassificationResult);

    this.showReclassify.set(false);
  }

  navigateTo(path: string): void {
    this.router.navigate([path]);
    if (this.mode === 'modal') this.dismiss();
  }

  // ============================
  // Display helpers
  // ============================

  getContextLabel(): string {
    const labels: Record<string, string> = {
      wearable: 'wearable/smartwatch',
      body_composition: 'body composition',
      medical_report: 'medical report',
      food: 'food/meal',
      medicine: 'medicine',
      exercise: 'exercise/workout',
    };
    return labels[this.contextHint || ''] || this.contextHint || '';
  }

  getTypeIcon(): string {
    return IMAGE_TYPE_ICONS[this.classification()?.image_type || 'unknown'];
  }

  getTypeLabel(): string {
    return IMAGE_TYPE_LABELS[this.classification()?.image_type || 'unknown'];
  }

  getTypeIconFor(type: ImageType): string {
    return IMAGE_TYPE_ICONS[type];
  }

  getTypeLabelFor(type: ImageType): string {
    return IMAGE_TYPE_LABELS[type];
  }

  getRoutingLabel(): string {
    return ROUTING_TARGET_LABELS[this.classification()?.routing_suggestion || 'none'];
  }

  getConfidenceBg(): string {
    const conf = this.classification()?.classification_confidence || 0;
    if (conf >= 85) return 'bg-green-50 border border-green-200';
    if (conf >= 60) return 'bg-amber-50 border border-amber-200';
    return 'bg-gray-50 border border-gray-200';
  }

  getConfidenceBadge(): string {
    const conf = this.classification()?.classification_confidence || 0;
    if (conf >= 85) return 'bg-green-100 text-green-700';
    if (conf >= 60) return 'bg-amber-100 text-amber-700';
    return 'bg-gray-100 text-gray-600';
  }

  getConfirmButtonText(): string {
    const cls = this.classification();
    if (!cls) return 'Save Data';

    const target = cls.routing_suggestion;

    // Context-aware button text
    if (this.contextHint === 'diary') {
      if (target === 'diary_entries') return 'Add to Diary';
      const targetLabel = ROUTING_TARGET_LABELS[target] || target;
      return `Save to ${targetLabel} + Diary`;
    }

    // Module-specific labels
    switch (target) {
      case 'wearable_data': return 'Save to Wearable Data';
      case 'body_composition': return 'Save to Body Composition';
      case 'diary_entries': return 'Add to Diary';
      default: return 'Save Data';
    }
  }
}
