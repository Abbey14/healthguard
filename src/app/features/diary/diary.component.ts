import { Component, OnInit, signal, computed, ViewChild, ElementRef, AfterViewChecked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TitleCasePipe, DecimalPipe } from '@angular/common';

import { DiaryService, DiaryEntry, DailySummary, ExtractedData } from '../../core/services/diary.service';
import { QuickTapService, QuickTapPattern, QuickTapCategory, TimeOfDay, CATEGORY_ICONS, TIME_OF_DAY_CONFIG } from '../../core/services/quick-tap.service';
import { HealthCameraComponent } from '../../shared/components/health-camera/health-camera.component';
import { HealthCameraService, ClassificationResult, RoutingResult, IMAGE_TYPE_ICONS } from '../../core/services/health-camera.service';
import { CameraService } from '../../core/services/camera.service';
import { NotificationService } from '../../core/services/notification.service';
import { DiaryCategoriesService } from '../../core/services/diary-categories.service';
import {
  FoodEntry, DrinkEntry, SupplementEntry, ExerciseEntry, HealthLogEntry,
  CustomMeal, CustomMealType, MealIngredient, DiaryCategorySummary, MealSlot, Intensity, Severity, SupplementTimeOfDay,
} from '../../core/models/diary-categories.model';
import { todayIST } from '../../shared/utils/date.utils';
import { CgmService, MealCorrelation } from '../../core/services/cgm.service';
import { RoutineAutoLogService } from '../../core/services/routine-auto-log.service';

type DiaryTab = 'quick_log' | 'food' | 'drinks' | 'supplements' | 'exercise' | 'health';

interface ConversationMessage {
  role: 'user' | 'assistant';
  content: string;
}

interface PhotoRecognitionResult {
  items: { food_name: string; quantity: string; meal_slot_guess: string; calories: number; protein_g: number; carbs_g: number; fat_g: number; fiber_g: number; confidence: number; notes?: string }[];
  drinks_visible: { drink_name: string; drink_type: string; quantity_ml: number; quantity_count: number; quantity_unit: string }[];
  overall_description: string;
  overall_confidence: number;
  meal_slot_guess: string;
  total_estimated_calories: number;
  total_estimated_protein: number;
  suggestions?: string;
}

@Component({
  selector: 'app-diary',
  standalone: true,
  imports: [FormsModule, HealthCameraComponent, TitleCasePipe, DecimalPipe],
  template: `
    <div class="space-y-4 animate-fade-in">

      <!-- Header -->
      <div class="flex items-center justify-between">
        <div>
          <h1 class="font-display text-2xl font-bold text-gray-900">Lifestyle Diary</h1>
          <p class="text-sm text-gray-500 mt-1">Track your daily habits</p>
        </div>
      </div>

      <!-- Date Picker -->
      <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-3">
        <div class="flex items-center justify-between">
          <button (click)="shiftDate(-1)" [disabled]="selectedDate() <= minDate"
            class="w-8 h-8 flex items-center justify-center rounded-lg bg-gray-100 text-gray-500 hover:bg-gray-200 text-sm disabled:opacity-30 transition-colors">&larr;</button>
          <div class="flex items-center gap-2">
            <span class="text-sm font-semibold text-gray-800">{{ selectedDateLabel }}</span>
            <input type="date" [value]="selectedDate()" [min]="minDate" [max]="maxDate"
              (change)="onDateChange($any($event.target).value)"
              class="text-[11px] text-gray-500 border border-gray-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary-400 w-[130px]" />
          </div>
          <button (click)="shiftDate(1)" [disabled]="isToday"
            class="w-8 h-8 flex items-center justify-center rounded-lg bg-gray-100 text-gray-500 hover:bg-gray-200 text-sm disabled:opacity-30 transition-colors">&rarr;</button>
        </div>
      </div>

      <!-- Tab Bar -->
      <div class="overflow-x-auto -mx-4 px-4 scrollbar-hide">
        <div class="flex gap-1 min-w-max">
          @for (tab of tabs; track tab.id) {
            <button (click)="switchTab(tab.id)"
              class="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-all whitespace-nowrap"
              [class]="activeTab() === tab.id
                ? 'bg-primary-100 text-primary-700 border border-primary-300'
                : 'bg-gray-50 text-gray-600 border border-gray-200 hover:bg-gray-100'">
              <span>{{ tab.icon }}</span>
              <span>{{ tab.label }}</span>
              @if (tab.id !== 'quick_log' && getTabBadge(tab.id)) {
                <span class="ml-0.5 px-1.5 py-0.5 text-[10px] rounded-full font-semibold"
                  [class]="activeTab() === tab.id ? 'bg-primary-200 text-primary-800' : 'bg-gray-200 text-gray-600'">
                  {{ getTabBadge(tab.id) }}
                </span>
              }
            </button>
          }
        </div>
      </div>

      <!-- Loading -->
      @if (loading()) {
        <div class="flex items-center justify-center py-12">
          <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
        </div>
      }

      <!-- ==================== QUICK LOG TAB ==================== -->
      @if (!loading() && activeTab() === 'quick_log') {
        <!-- Quick Tap Buttons -->
        @if (!quickTapService.loading() && quickTapService.patterns().length > 0) {
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
            <div class="flex items-center justify-between mb-3">
              <h2 class="text-sm font-semibold text-gray-800 flex items-center gap-1.5">
                <span class="text-base">\u{26A1}</span> Quick Log
              </h2>
              <div class="flex items-center gap-2">
                <button (click)="sameAsYesterday()" [disabled]="tapping()"
                  class="text-[10px] text-gray-500 hover:text-primary-600 font-medium px-2 py-1 rounded-lg hover:bg-primary-50 transition-colors disabled:opacity-40">
                  \u{1F504} Same as yesterday
                </button>
                <button (click)="showQuickTapSettings.set(!showQuickTapSettings())"
                  class="text-[10px] text-gray-400 hover:text-gray-600 transition-colors">
                  \u{2699}\u{FE0F}
                </button>
              </div>
            </div>
            @for (group of quickTapService.patternsByTime(); track group.time) {
              <div class="mb-2.5">
                <div class="text-[10px] text-gray-400 font-medium mb-1.5 flex items-center gap-1">
                  <span>{{ group.config.icon }}</span> {{ group.config.label }}
                </div>
                <div class="flex flex-wrap gap-1.5">
                  @for (pattern of group.patterns; track pattern.id) {
                    <button (click)="tapPattern(pattern)" [disabled]="tapping()"
                      class="inline-flex items-center gap-1 px-3 py-1.5 bg-white border border-gray-200 rounded-full text-xs font-medium text-gray-700 hover:bg-primary-50 hover:border-primary-300 hover:text-primary-700 transition-all disabled:opacity-40 active:scale-95">
                      <span>{{ pattern.emoji }}</span>
                      <span>{{ pattern.label }}</span>
                    </button>
                  }
                </div>
              </div>
            }
            @if (showQuickTapSettings()) {
              <div class="mt-3 pt-3 border-t border-gray-100">
                <div class="flex items-center gap-2 mb-3">
                  <button (click)="learnPatterns()" [disabled]="quickTapService.learning()"
                    class="px-3 py-1.5 bg-primary-50 text-primary-700 border border-primary-200 rounded-lg text-xs font-medium hover:bg-primary-100 transition-colors disabled:opacity-50">
                    @if (quickTapService.learning()) {
                      <span class="inline-flex items-center gap-1"><span class="w-3 h-3 border-2 border-primary-400 border-t-transparent rounded-full animate-spin"></span> Learning...</span>
                    } @else {
                      \u{1F9E0} Re-learn from diary
                    }
                  </button>
                  <button (click)="showAddPatternModal.set(true)"
                    class="px-3 py-1.5 bg-gray-50 text-gray-700 border border-gray-200 rounded-lg text-xs font-medium hover:bg-gray-100 transition-colors">
                    + Add custom
                  </button>
                </div>
                <div class="flex flex-wrap gap-1.5">
                  @for (pattern of quickTapService.patterns(); track pattern.id) {
                    <div class="inline-flex items-center gap-1 px-2 py-1 bg-gray-50 border border-gray-200 rounded-full text-[11px] text-gray-600">
                      {{ pattern.emoji }} {{ pattern.label }}
                      <button (click)="deletePattern(pattern.id)" class="text-gray-400 hover:text-red-500 ml-0.5">\u{2715}</button>
                    </div>
                  }
                </div>
              </div>
            }
          </div>
        } @else if (!quickTapService.loading() && quickTapService.patterns().length === 0) {
          <div class="bg-gradient-to-r from-primary-50 to-blue-50 border border-primary-200 rounded-xl p-4 text-center">
            <p class="text-xs text-primary-800 mb-2">\u{26A1} Generate quick-tap buttons from your diary history</p>
            <button (click)="learnPatterns()" [disabled]="quickTapService.learning()"
              class="px-4 py-1.5 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700 transition-colors disabled:opacity-50">
              @if (quickTapService.learning()) { Learning... } @else { Generate Buttons }
            </button>
          </div>
        }

        <!-- Add Pattern Modal -->
        @if (showAddPatternModal()) {
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
            <h3 class="text-sm font-semibold text-gray-800 mb-3">Add Custom Quick-Tap</h3>
            <div class="grid grid-cols-2 gap-3 mb-3">
              <div>
                <label class="text-[10px] text-gray-500 mb-1 block">Label</label>
                <input [(ngModel)]="newPatternLabel" placeholder="e.g. Poha + Chai"
                  class="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500">
              </div>
              <div>
                <label class="text-[10px] text-gray-500 mb-1 block">Emoji</label>
                <input [(ngModel)]="newPatternEmoji" placeholder="\u{1F373}"
                  class="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500">
              </div>
              <div>
                <label class="text-[10px] text-gray-500 mb-1 block">Category</label>
                <select [(ngModel)]="newPatternCategory"
                  class="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500">
                  <option value="meal">Meal</option><option value="snack">Snack</option><option value="beverage">Beverage</option>
                  <option value="activity">Activity</option><option value="sleep">Sleep</option><option value="symptom">Symptom</option>
                  <option value="medication">Medication</option><option value="mood">Mood</option><option value="custom">Custom</option>
                </select>
              </div>
              <div>
                <label class="text-[10px] text-gray-500 mb-1 block">Time of Day</label>
                <select [(ngModel)]="newPatternTime"
                  class="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500">
                  <option value="morning">Morning</option><option value="afternoon">Afternoon</option>
                  <option value="evening">Evening</option><option value="night">Night</option><option value="anytime">Anytime</option>
                </select>
              </div>
            </div>
            <div class="mb-3">
              <label class="text-[10px] text-gray-500 mb-1 block">Diary Text (what gets logged)</label>
              <input [(ngModel)]="newPatternText" placeholder="e.g. Had poha and chai for breakfast"
                class="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500">
            </div>
            <div class="flex gap-2">
              <button (click)="addCustomPattern()" [disabled]="!newPatternLabel().trim() || !newPatternText().trim()"
                class="px-4 py-2 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700 transition-colors disabled:opacity-40">
                Add Button
              </button>
              <button (click)="showAddPatternModal.set(false)"
                class="px-4 py-2 bg-gray-100 text-gray-600 rounded-lg text-xs font-medium hover:bg-gray-200 transition-colors">
                Cancel
              </button>
            </div>
          </div>
        }

        <!-- Text/Voice Input Area -->
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <div class="mb-3">
            <textarea [(ngModel)]="newEntry"
              placeholder="What did you eat, drink, or do today?"
              rows="3"
              [disabled]="savingEntry() || recording() || showCamera()"
              class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm resize-none font-sans focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
              (keydown.control.Enter)="saveEntry()"
              (keydown.meta.Enter)="saveEntry()">
            </textarea>
          </div>
          <div class="flex items-center gap-2 mb-3">
            @if (recording()) {
              <button (click)="stopRecording()"
                class="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 bg-red-600 text-white rounded-lg text-xs font-medium hover:bg-red-700 transition-colors">
                \u{23F9} Stop {{ recordingSec() }}s
              </button>
            } @else {
              <button (click)="startRecording()" [disabled]="savingEntry() || showCamera()"
                class="flex items-center gap-1 px-3 py-2.5 bg-gray-100 text-gray-600 rounded-lg text-xs font-medium hover:bg-gray-200 transition-colors border border-gray-200 disabled:opacity-40">
                \u{1F3A4} Voice
              </button>
            }
            <button (click)="showCamera.set(!showCamera())" [disabled]="savingEntry() || recording()"
              class="flex items-center gap-1 px-3 py-2.5 rounded-lg text-xs font-medium transition-colors border disabled:opacity-40"
              [class]="showCamera() ? 'bg-primary-100 text-primary-700 border-primary-300' : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'">
              \u{1F4F7} Camera
            </button>
            <button (click)="saveEntry()"
              [disabled]="!newEntry().trim() || savingEntry() || recording() || showCamera()"
              class="flex-1 flex items-center justify-center gap-1.5 px-3 py-2.5 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700 transition-colors disabled:opacity-40">
              @if (savingEntry()) {
                <span class="inline-flex items-center gap-1"><span class="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span> Saving...</span>
              } @else {
                \u{1F4E4} Send
              }
            </button>
          </div>

          @if (showCamera()) {
            <div class="mb-3 p-3 bg-gray-50 rounded-xl border border-gray-200">
              <app-health-camera contextHint="diary" mode="inline"
                (saved)="onCameraSaved($event)" (dismissed)="showCamera.set(false)" />
            </div>
          }

          @if (entryError()) {
            <p class="text-xs text-red-500 mb-3">{{ entryError() }}</p>
          }

          <!-- Photo Food Recognition -->
          <div class="mb-3">
            <label class="flex items-center gap-1.5 px-3 py-2 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-lg cursor-pointer hover:border-amber-300 transition-colors">
              <span class="text-sm">\u{1F4F8}</span>
              <span class="text-xs font-medium text-amber-700">Snap food photo for instant logging</span>
              <input type="file" accept="image/*" capture="environment" (change)="onPhotoSelected($event)" class="hidden">
            </label>
          </div>

          <!-- Photo Recognition Loading -->
          @if (photoRecognizing()) {
            <div class="mb-3 p-4 bg-white rounded-xl border border-amber-200 text-center">
              @if (photoPreview()) {
                <img [src]="photoPreview()" alt="Food photo" class="w-full h-32 object-cover rounded-lg mb-3">
              }
              <div class="flex items-center justify-center gap-2">
                <div class="w-4 h-4 border-2 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
                <span class="text-xs text-amber-700 font-medium">Analyzing food photo...</span>
              </div>
            </div>
          }

          <!-- Photo Matched Custom Meal -->
          @if (photoMatchedMeal() && photoResult()) {
            <div class="mb-3 p-4 bg-gradient-to-r from-purple-50 to-indigo-50 rounded-xl border border-purple-200 shadow-sm">
              <div class="flex items-center gap-3 mb-2">
                @if (photoMatchedMeal()!.meal.photo_url) {
                  <img [src]="photoMatchedMeal()!.meal.photo_url" alt="Saved meal" class="w-12 h-12 object-cover rounded-lg border border-purple-200">
                } @else {
                  <span class="text-2xl">{{ photoMatchedMeal()!.meal.icon || '\u{1F37D}\u{FE0F}' }}</span>
                }
                <div class="flex-1 min-w-0">
                  <h4 class="text-xs font-bold text-purple-800">\u{2728} Matches your saved meal!</h4>
                  <p class="text-sm font-semibold text-gray-800">{{ photoMatchedMeal()!.meal.name }}</p>
                  <p class="text-[10px] text-purple-500">{{ Math.round(photoMatchedMeal()!.matchScore * 100) }}% match \u{00B7} {{ photoMatchedMeal()!.meal.total_calories || 0 }} cal</p>
                </div>
              </div>
              <div class="flex gap-2">
                <button (click)="logCustomMealToday(photoMatchedMeal()!.meal); discardPhotoResults(); photoMatchedMeal.set(null)"
                  class="flex-1 px-3 py-2 bg-purple-600 text-white rounded-lg text-xs font-medium hover:bg-purple-700 transition-colors">
                  \u{2705} Log This Meal
                </button>
                <button (click)="photoMatchedMeal.set(null)"
                  class="px-3 py-2 bg-white text-purple-600 border border-purple-200 rounded-lg text-xs font-medium hover:bg-purple-50 transition-colors">
                  Not this one
                </button>
              </div>
            </div>
          }

          <!-- Photo Recognition Results -->
          @if (photoResult()) {
            <div class="mb-3 p-4 bg-white rounded-xl border border-green-200 shadow-sm">
              @if (photoPreview()) {
                <img [src]="photoPreview()" alt="Food photo" class="w-full h-28 object-cover rounded-lg mb-3">
              }
              <div class="flex items-center justify-between mb-2">
                <h4 class="text-xs font-semibold text-green-800">\u{2705} Food Recognized</h4>
                <span class="text-[10px] text-green-600 bg-green-50 px-2 py-0.5 rounded-full">{{ photoResult()!.overall_confidence }}% confident</span>
              </div>
              <p class="text-[10px] text-gray-500 mb-2">{{ photoResult()!.overall_description }}</p>
              <div class="space-y-1.5 mb-3">
                @for (item of photoResult()!.items; track $index) {
                  <div class="flex items-center justify-between py-1 px-2 bg-gray-50 rounded-lg">
                    <div class="min-w-0">
                      <span class="text-xs text-gray-800">{{ item.food_name }}</span>
                      @if (item.quantity) {
                        <span class="text-[10px] text-gray-400 ml-1">({{ item.quantity }})</span>
                      }
                    </div>
                    <div class="flex items-center gap-2 text-[10px] text-gray-500 shrink-0">
                      <span>{{ item.calories }} cal</span>
                      <span>{{ item.protein_g }}g P</span>
                    </div>
                  </div>
                }
                @for (drink of photoResult()!.drinks_visible; track $index) {
                  <div class="flex items-center justify-between py-1 px-2 bg-blue-50 rounded-lg">
                    <span class="text-xs text-blue-800">\u{1F4A7} {{ drink.drink_name }}</span>
                    <span class="text-[10px] text-blue-500">{{ drink.quantity_ml ? drink.quantity_ml + 'ml' : drink.quantity_count + ' ' + drink.quantity_unit }}</span>
                  </div>
                }
              </div>
              <div class="flex items-center justify-between mb-3 pt-2 border-t border-gray-100">
                <span class="text-xs font-semibold text-gray-600">Total: {{ photoResult()!.total_estimated_calories }} cal</span>
                <span class="text-[10px] text-gray-400">{{ photoResult()!.meal_slot_guess }}</span>
              </div>
              @if (photoResult()!.suggestions) {
                <p class="text-[10px] text-gray-400 italic mb-3">\u{1F4A1} {{ photoResult()!.suggestions }}</p>
              }
              <div class="flex gap-2">
                <button (click)="savePhotoResults()"
                  class="flex-1 px-3 py-2 bg-green-600 text-white rounded-lg text-xs font-medium hover:bg-green-700 transition-colors">
                  \u{2705} Save All
                </button>
                <button (click)="discardPhotoResults()"
                  class="px-3 py-2 bg-gray-100 text-gray-600 rounded-lg text-xs font-medium hover:bg-gray-200 transition-colors">
                  Discard
                </button>
              </div>
            </div>
          }

          <!-- Pattern Suggestion Banner -->
          @if (patternSuggestion()) {
            <div class="mb-3 p-3 bg-gradient-to-r from-purple-50 to-indigo-50 rounded-xl border border-purple-200">
              <div class="flex items-start gap-2">
                <span class="text-lg">\u{1F4A1}</span>
                <div class="flex-1 min-w-0">
                  <p class="text-xs font-medium text-purple-800 mb-1">You eat this combo often!</p>
                  <div class="flex flex-wrap gap-1 mb-2">
                    @for (item of patternSuggestion()!.items; track $index) {
                      <span class="text-[10px] px-1.5 py-0.5 bg-white rounded-full text-purple-600 border border-purple-100">{{ item }}</span>
                    }
                  </div>
                  <p class="text-[10px] text-purple-600 mb-2">Logged {{ patternSuggestion()!.count }} times for {{ patternSuggestion()!.slot }}. Save as a custom meal for one-tap logging!</p>
                  <div class="flex gap-2">
                    <button (click)="savePatternAsMeal()"
                      class="px-3 py-1.5 bg-purple-600 text-white rounded-lg text-[10px] font-medium hover:bg-purple-700 transition-colors">
                      \u{2B50} Save as Meal
                    </button>
                    <button (click)="dismissPattern()"
                      class="px-3 py-1.5 bg-white text-purple-600 border border-purple-200 rounded-lg text-[10px] font-medium hover:bg-purple-50 transition-colors">
                      Dismiss
                    </button>
                  </div>
                </div>
              </div>
            </div>
          }

          <!-- Today's Quick Log Entries -->
          @if (todayEntries().length > 0) {
            <div class="space-y-2">
              @for (entry of todayEntries(); track entry.id) {
                <div class="p-3 bg-gray-50 rounded-lg border border-gray-100 group relative">
                  <div class="flex items-start gap-2">
                    @if (getEntryThumbnail(entry)) {
                      <img [src]="'data:image/jpeg;base64,' + getEntryThumbnail(entry)" alt="Photo"
                        class="w-12 h-12 rounded-lg object-cover border border-gray-200 shrink-0 cursor-pointer"
                        (click)="toggleFullImage(entry.id)">
                    }
                    <div class="flex-1 min-w-0">
                      <p class="text-sm text-gray-800 leading-relaxed">{{ entry.raw_text }}</p>
                      <div class="flex items-center gap-2 mt-1 text-[10px] text-gray-400 flex-wrap">
                        <span>{{ formatTime(entry.entry_time) }}</span>
                        <span [class]="entry.extraction_status === 'completed' ? 'text-green-500' : entry.extraction_status === 'failed' ? 'text-red-400' : 'text-yellow-500'">
                          {{ entry.extraction_status === 'completed' ? '\u{2705}' : entry.extraction_status === 'failed' ? '\u{274C}' : '\u{23F3}' }}
                        </span>
                        @if (entry.extraction_status === 'failed' || isStuckProcessing(entry)) {
                          <button (click)="retryExtraction(entry)" class="text-primary-500 hover:text-primary-700 font-medium">\u{1F504} Retry</button>
                        }
                      </div>
                    </div>
                    <button (click)="deleteEntry(entry)" [disabled]="deletingId() === entry.id"
                      class="opacity-0 group-hover:opacity-100 p-1 rounded-lg hover:bg-red-50 text-gray-300 hover:text-red-500 transition-all shrink-0">
                      @if (deletingId() === entry.id) {
                        <div class="w-4 h-4 border-2 border-red-300 border-t-transparent rounded-full animate-spin"></div>
                      } @else {
                        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                      }
                    </button>
                  </div>
                  <!-- Extracted data chips -->
                  @if (entry.extraction_status === 'completed' && entry.extracted_data) {
                    <div class="mt-2 pt-2 border-t border-gray-100 flex flex-wrap gap-1.5">
                      @for (meal of entry.extracted_data.meals || []; track $index) {
                        <span class="text-[10px] px-1.5 py-0.5 bg-green-50 text-green-600 rounded-full">\u{1F37D}\u{FE0F} {{ meal.items?.join(', ') }}</span>
                      }
                      @for (act of entry.extracted_data.activity || []; track $index) {
                        <span class="text-[10px] px-1.5 py-0.5 bg-purple-50 text-purple-600 rounded-full">\u{1F3C3} {{ act.type }} {{ act.duration_min }}min</span>
                      }
                      @if (entry.extracted_data.beverages?.chai?.count) {
                        <span class="text-[10px] px-1.5 py-0.5 bg-amber-50 text-amber-600 rounded-full">\u{2615} Chai x{{ entry.extracted_data.beverages.chai.count }}</span>
                      }
                      @if (entry.extracted_data.beverages?.water?.glasses) {
                        <span class="text-[10px] px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded-full">\u{1F4A7} {{ entry.extracted_data.beverages.water.glasses }} glasses</span>
                      }
                      @for (sym of entry.extracted_data.symptoms || []; track $index) {
                        <span class="text-[10px] px-1.5 py-0.5 bg-red-50 text-red-600 rounded-full">\u{1F912} {{ sym.symptom }}</span>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          } @else {
            <div class="text-center py-4">
              <p class="text-xs text-gray-400">No entries for this date. Type or use voice above!</p>
            </div>
          }
        </div>

        <!-- Today's Summary -->
        @if (todaySummary()) {
          <div class="p-3 bg-blue-50 rounded-lg border border-blue-100">
            <p class="text-[10px] font-semibold text-blue-700 mb-1">\u{1F4CA} Summary</p>
            <p class="text-xs text-blue-800">{{ todaySummary()!.day_summary }}</p>
          </div>
        }
      }

      <!-- ==================== FOOD TAB ==================== -->
      @if (!loading() && activeTab() === 'food') {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <!-- My Meals Section -->
          <div class="mb-4">
            <div class="flex items-center justify-between mb-2">
              <h3 class="text-xs font-semibold text-gray-700 flex items-center gap-1">\u{2B50} My Meals</h3>
              <button (click)="openMealBuilder('meal')"
                class="text-[10px] text-primary-600 font-medium hover:text-primary-700 px-2 py-1 rounded-lg hover:bg-primary-50 transition-colors">
                + New Meal
              </button>
            </div>
            @if (customMeals().length > 0) {
              <div class="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                @for (meal of customMeals(); track meal.id) {
                  <div class="min-w-[130px] max-w-[150px] p-3 bg-gradient-to-b from-white to-gray-50 rounded-xl border border-gray-200 text-center shrink-0 cursor-pointer hover:border-primary-300 hover:shadow-sm transition-all"
                    (click)="openMealDetail(meal)">
                    @if (meal.photo_url) {
                      <img [src]="meal.photo_url" alt="" class="w-10 h-10 object-cover rounded-lg border border-gray-200 mb-1">
                    } @else {
                      <div class="text-xl mb-1">{{ meal.icon || '\u{1F37D}\u{FE0F}' }}</div>
                    }
                    <div class="text-xs font-medium text-gray-800 line-clamp-1">{{ meal.name }}</div>
                    <div class="flex items-center justify-center gap-1.5 mt-0.5">
                      @if (meal.total_calories) {
                        <span class="text-[10px] text-gray-400">{{ meal.total_calories }} cal</span>
                      }
                      @if (meal.total_protein_g) {
                        <span class="text-[10px] text-gray-400">\u{00B7} {{ meal.total_protein_g }}g P</span>
                      }
                    </div>
                    @if (meal.confidence > 0) {
                      <div class="mt-1 h-1 bg-gray-100 rounded-full overflow-hidden">
                        <div class="h-full rounded-full transition-all"
                          [class]="meal.confidence >= 80 ? 'bg-green-400' : meal.confidence >= 50 ? 'bg-yellow-400' : 'bg-red-400'"
                          [style.width.%]="meal.confidence"></div>
                      </div>
                    }
                    @if ((meal.linked_supplements || []).length > 0) {
                      <div class="mt-1 text-[9px] text-purple-500 flex items-center gap-0.5 justify-center">
                        <span>\u{1F48A}</span> {{ meal.linked_supplements.length }} suppl.
                      </div>
                    }
                    <button (click)="$event.stopPropagation(); logCustomMealToday(meal)"
                      class="mt-2 w-full px-3 py-1 bg-primary-50 text-primary-600 rounded-full text-[10px] font-medium hover:bg-primary-100 transition-colors">
                      + Log
                    </button>
                  </div>
                }
              </div>
            } @else {
              <div class="p-3 bg-gradient-to-r from-primary-50 to-blue-50 rounded-lg border border-primary-100 text-center">
                <p class="text-xs text-primary-700 mb-2">\u{2728} Build custom meals with AI nutritional estimates</p>
                <button (click)="openMealBuilder('meal')"
                  class="px-4 py-1.5 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700 transition-colors">
                  Create First Meal
                </button>
              </div>
            }
          </div>

          <!-- Meal Slot Sections -->
          @for (slot of mealSlots; track slot.id) {
            <div class="mb-4">
              <div class="flex items-center justify-between mb-2">
                <h3 class="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                  <span>{{ slot.icon }}</span> {{ slot.label }}
                </h3>
                <button (click)="openFoodInput(slot.id)"
                  class="text-[10px] text-primary-600 font-medium hover:text-primary-700 px-2 py-1 rounded-lg hover:bg-primary-50 transition-colors">
                  + Add
                </button>
              </div>

              <!-- Inline add input -->
              @if (addingFoodSlot() === slot.id) {
                <div class="mb-2 p-2 bg-gray-50 rounded-lg border border-gray-200">
                  <input [(ngModel)]="newFoodName" placeholder="Food name..." autofocus
                    class="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500 mb-2"
                    (keydown.enter)="addFoodManual(slot.id)">
                  <!-- Frequent foods as chips -->
                  @if (frequentFoods().length > 0) {
                    <div class="flex flex-wrap gap-1 mb-2">
                      @for (f of frequentFoods(); track f.food_name) {
                        <button (click)="quickAddFood(slot.id, f.food_name)"
                          class="px-2 py-0.5 bg-white border border-gray-200 rounded-full text-[10px] text-gray-600 hover:bg-primary-50 hover:border-primary-300 transition-colors">
                          {{ f.food_name }}
                        </button>
                      }
                    </div>
                  }
                  <div class="flex gap-1.5">
                    <button (click)="addFoodManual(slot.id)" [disabled]="!newFoodName().trim()"
                      class="px-3 py-1.5 bg-primary-600 text-white rounded-lg text-[10px] font-medium hover:bg-primary-700 disabled:opacity-40 transition-colors">
                      Add
                    </button>
                    <button (click)="addingFoodSlot.set(null)"
                      class="px-3 py-1.5 bg-gray-100 text-gray-600 rounded-lg text-[10px] font-medium hover:bg-gray-200 transition-colors">
                      Cancel
                    </button>
                  </div>
                </div>
              }

              <!-- Food items -->
              @for (food of getFoodBySlot(slot.id); track food.id) {
                <div class="flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-gray-50 group">
                  <div class="flex items-center gap-2 min-w-0">
                    <span class="text-sm">{{ slot.icon }}</span>
                    <span class="text-xs text-gray-800">{{ food.food_name }}</span>
                    @if (food.quantity) {
                      <span class="text-[10px] text-gray-400">({{ food.quantity }})</span>
                    }
                  </div>
                  <div class="flex items-center gap-2">
                    @if (food.source === 'routine_auto') {
                      <span class="text-[9px] font-medium px-1.5 py-0.5 rounded-full bg-green-100 text-green-800">🔄 Routine</span>
                    }
                    @if (food.calories) {
                      <span class="text-[10px] text-gray-400">{{ food.calories }} cal</span>
                    }
                    @if (getGlucoseCorrelation(food.id); as gc) {
                      <span class="inline-flex items-center gap-0.5 text-[9px] font-medium px-1.5 py-0.5 rounded-full" [style.background]="getGlucoseBadgeColor(gc.glucose_rise) + '18'" [style.color]="getGlucoseBadgeColor(gc.glucose_rise)">
                        ↑{{ gc.glucose_rise }}
                      </span>
                    }
                    <button (click)="deleteFoodEntry(food.id)"
                      class="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-all">
                      <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                    </button>
                  </div>
                </div>
              }
              @if (getFoodBySlot(slot.id).length === 0 && addingFoodSlot() !== slot.id) {
                <p class="text-[10px] text-gray-300 italic pl-2">Nothing logged</p>
              }
            </div>
          }

          <!-- Daily Total -->
          @if (foodEntries().length > 0) {
            <div class="pt-3 border-t border-gray-100 flex items-center justify-between">
              <span class="text-xs font-semibold text-gray-600">Today's Total</span>
              <div class="flex gap-3 text-xs">
                <span class="text-gray-700 font-medium">{{ totalCalories() }} cal</span>
                <span class="text-gray-500">{{ totalProtein() }}g protein</span>
              </div>
            </div>
          }
        </div>
      }

      <!-- ==================== DRINKS TAB ==================== -->
      @if (!loading() && activeTab() === 'drinks') {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <!-- Water Counter -->
          <div class="mb-4 p-4 bg-blue-50 rounded-xl border border-blue-100">
            <div class="flex items-center justify-between mb-2">
              <h3 class="text-sm font-semibold text-blue-800 flex items-center gap-1.5">\u{1F4A7} Water</h3>
              <span class="text-xs text-blue-600 font-medium">{{ waterCount() }} / 8 glasses</span>
            </div>
            <!-- Progress bar -->
            <div class="h-3 bg-blue-100 rounded-full overflow-hidden mb-3">
              <div class="h-full bg-blue-500 rounded-full transition-all duration-300"
                [style.width.%]="Math.min((waterCount() / 8) * 100, 100)"></div>
            </div>
            <div class="flex items-center justify-center gap-4">
              <button (click)="removeWaterGlass()" [disabled]="waterCount() <= 0"
                class="w-10 h-10 flex items-center justify-center rounded-full bg-white border border-blue-200 text-blue-600 text-lg font-bold hover:bg-blue-100 disabled:opacity-30 transition-colors">
                -
              </button>
              <div class="text-2xl font-bold text-blue-700">{{ waterCount() }}</div>
              <button (click)="addWaterGlass()"
                class="w-10 h-10 flex items-center justify-center rounded-full bg-blue-500 text-white text-lg font-bold hover:bg-blue-600 transition-colors">
                +
              </button>
            </div>
          </div>

          <!-- My Custom Drinks -->
          @if (getCustomDrinks().length > 0) {
            <div class="mb-4">
              <div class="flex items-center justify-between mb-2">
                <h3 class="text-xs font-semibold text-gray-700 flex items-center gap-1">\u{2B50} My Drinks</h3>
                <button (click)="openMealBuilder('drink')"
                  class="text-[10px] text-primary-600 font-medium hover:text-primary-700 px-2 py-1 rounded-lg hover:bg-primary-50 transition-colors">
                  + New Drink
                </button>
              </div>
              <div class="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
                @for (meal of getCustomDrinks(); track meal.id) {
                  <div class="min-w-[110px] max-w-[130px] p-2.5 bg-gradient-to-b from-white to-gray-50 rounded-xl border border-gray-200 text-center shrink-0 cursor-pointer hover:border-primary-300 transition-all"
                    (click)="openMealDetail(meal)">
                    <div class="text-lg mb-0.5">{{ meal.icon || '\u{1F964}' }}</div>
                    <div class="text-[11px] font-medium text-gray-800 line-clamp-1">{{ meal.name }}</div>
                    @if (meal.total_calories) {
                      <div class="text-[10px] text-gray-400">{{ meal.total_calories }} cal</div>
                    }
                    <button (click)="$event.stopPropagation(); logCustomMealToday(meal)"
                      class="mt-1.5 w-full px-2 py-0.5 bg-primary-50 text-primary-600 rounded-full text-[10px] font-medium hover:bg-primary-100 transition-colors">
                      + Log
                    </button>
                  </div>
                }
              </div>
            </div>
          }

          <!-- Quick-add drink chips -->
          <div class="mb-4">
            <div class="flex items-center justify-between mb-2">
              <h3 class="text-xs font-semibold text-gray-700 flex items-center gap-1.5">\u{1F964} Other Drinks</h3>
              @if (getCustomDrinks().length === 0) {
                <button (click)="openMealBuilder('drink')"
                  class="text-[10px] text-primary-600 font-medium hover:text-primary-700 px-2 py-1 rounded-lg hover:bg-primary-50 transition-colors">
                  + Custom Drink
                </button>
              }
            </div>
            <div class="flex flex-wrap gap-1.5 mb-3">
              @for (chip of drinkChips; track chip.type) {
                <button (click)="quickAddDrink(chip.type, chip.name)"
                  class="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-gray-200 rounded-full text-xs text-gray-700 hover:bg-primary-50 hover:border-primary-300 transition-colors">
                  <span>{{ chip.icon }}</span> {{ chip.name }}
                </button>
              }
            </div>
          </div>

          <!-- Today's drinks -->
          @if (nonWaterDrinks().length > 0) {
            <div>
              <h4 class="text-[10px] font-semibold text-gray-500 uppercase mb-2">Today's Drinks</h4>
              @for (drink of nonWaterDrinks(); track drink.id) {
                <div class="flex items-center justify-between py-1.5 px-2 rounded-lg hover:bg-gray-50 group">
                  <div class="flex items-center gap-2">
                    <span class="text-sm">{{ getDrinkIcon(drink.drink_type) }}</span>
                    <span class="text-xs text-gray-800">{{ drink.drink_name || drink.drink_type }}</span>
                    @if (drink.quantity_count > 1) {
                      <span class="text-[10px] text-gray-400">x{{ drink.quantity_count }}</span>
                    }
                    @if (drink.source === 'routine_auto') {
                      <span class="text-[9px] font-medium px-1.5 py-0.5 rounded-full bg-green-100 text-green-800">🔄 Routine</span>
                    }
                  </div>
                  <button (click)="deleteDrinkEntry(drink.id)"
                    class="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-all">
                    <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                  </button>
                </div>
              }
            </div>
          } @else {
            <p class="text-xs text-gray-300 text-center py-2">No drinks logged yet today</p>
          }
        </div>
      }

      <!-- ==================== SUPPLEMENTS TAB ==================== -->
      @if (!loading() && activeTab() === 'supplements') {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-sm font-semibold text-gray-800 flex items-center gap-1.5">\u{1F48A} Today's Supplements</h3>
            <button (click)="showAddSupplement.set(!showAddSupplement())"
              class="text-[10px] text-primary-600 font-medium hover:text-primary-700 px-2 py-1 rounded-lg hover:bg-primary-50 transition-colors">
              + Add
            </button>
          </div>

          <!-- Add supplement form -->
          @if (showAddSupplement()) {
            <div class="mb-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
              <div class="grid grid-cols-2 gap-2 mb-2">
                <input [(ngModel)]="newSupplementName" placeholder="Supplement name"
                  class="border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500">
                <input [(ngModel)]="newSupplementDosage" placeholder="Dosage (e.g. 1000 IU)"
                  class="border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500">
              </div>
              <div class="flex gap-2 mb-2">
                <select [(ngModel)]="newSupplementTime"
                  class="flex-1 border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500">
                  <option value="morning">Morning</option><option value="afternoon">Afternoon</option>
                  <option value="evening">Evening</option><option value="night">Night</option>
                </select>
                <button (click)="addSupplement()" [disabled]="!newSupplementName().trim()"
                  class="px-4 py-2 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700 disabled:opacity-40 transition-colors">
                  Add
                </button>
              </div>
            </div>
          }

          <!-- Supplements grouped by time of day -->
          @for (timeGroup of supplementTimeGroups; track timeGroup.key) {
            @if (getSupplementsByTime(timeGroup.key).length > 0) {
              <div class="mb-3">
                <h4 class="text-[10px] font-semibold text-gray-500 uppercase mb-1.5">{{ timeGroup.label }}</h4>
                @for (supp of getSupplementsByTime(timeGroup.key); track supp.id) {
                  <div class="flex items-center gap-3 py-2 px-2 rounded-lg hover:bg-gray-50 group">
                    <button (click)="toggleSupplementTaken(supp)"
                      class="w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors"
                      [class]="supp.taken ? 'bg-green-500 border-green-500 text-white' : 'border-gray-300 hover:border-primary-400'">
                      @if (supp.taken) {
                        <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
                      }
                    </button>
                    <div class="flex-1 min-w-0">
                      <span class="text-xs font-medium" [class]="supp.taken ? 'text-gray-800' : 'text-gray-500'">{{ supp.supplement_name }}</span>
                      @if (supp.dosage) {
                        <span class="text-[10px] text-gray-400 ml-2">{{ supp.dosage }}</span>
                      }
                      @if (supp.source === 'routine_auto') {
                        <span class="text-[9px] font-medium px-1.5 py-0.5 rounded-full ml-1 bg-green-100 text-green-800">🔄 Routine</span>
                      }
                    </div>
                    <button (click)="deleteSupplementEntry(supp.id)"
                      class="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-all">
                      <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                    </button>
                  </div>
                }
              </div>
            }
          }

          @if (supplementEntries().length === 0) {
            <div class="text-center py-4">
              <p class="text-xs text-gray-400">No supplements logged. Use Quick Log or tap + to add.</p>
            </div>
          } @else {
            <div class="pt-3 border-t border-gray-100 flex items-center justify-between">
              <span class="text-xs text-gray-500">{{ supplementsTaken() }} of {{ supplementEntries().length }} taken</span>
              @if (supplementsTaken() < supplementEntries().length) {
                <button (click)="markAllSupplementsTaken()"
                  class="text-[10px] text-primary-600 font-medium hover:text-primary-700 px-2 py-1 rounded-lg hover:bg-primary-50 transition-colors">
                  \u{2705} Mark All Taken
                </button>
              }
            </div>
          }

          <p class="text-[10px] text-gray-300 mt-3 italic">For prescribed medications, use the Medications page.</p>
        </div>
      }

      <!-- ==================== EXERCISE TAB ==================== -->
      @if (!loading() && activeTab() === 'exercise') {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-sm font-semibold text-gray-800 flex items-center gap-1.5">\u{1F3C3} Today's Exercise</h3>
            <button (click)="showAddExercise.set(!showAddExercise())"
              class="text-[10px] text-primary-600 font-medium hover:text-primary-700 px-2 py-1 rounded-lg hover:bg-primary-50 transition-colors">
              + Add
            </button>
          </div>

          <!-- Quick-add exercise chips -->
          <div class="flex flex-wrap gap-1.5 mb-3">
            @for (chip of exerciseChips; track chip.type) {
              <button (click)="quickAddExercise(chip.type, chip.name)"
                class="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-gray-200 rounded-full text-xs text-gray-700 hover:bg-purple-50 hover:border-purple-300 transition-colors">
                <span>{{ chip.icon }}</span> {{ chip.name }}
              </button>
            }
          </div>

          <!-- Samsung Health Exercises -->
          @if (samsungExercises().length > 0) {
            <div class="mb-4 p-3 bg-blue-50 rounded-xl border border-blue-100">
              <h4 class="text-[10px] font-semibold text-blue-700 uppercase mb-2 flex items-center gap-1">
                <span>\u{231A}</span> Samsung Health
              </h4>
              <div class="space-y-2">
                @for (ex of samsungExercises(); track ex.id) {
                  <div class="flex items-center justify-between py-1.5 px-2 bg-white rounded-lg border border-blue-100">
                    <div class="min-w-0">
                      <span class="text-xs font-medium text-gray-800">{{ ex.exercise_type_name || ex.exercise_type || 'Exercise' }}</span>
                      <div class="flex items-center gap-2 text-[10px] text-gray-400">
                        @if (ex.duration_minutes || ex.duration_ms) {
                          <span>{{ ex.duration_minutes || (ex.duration_ms / 60000 | number:'1.0-0') }} min</span>
                        }
                        @if (ex.calorie || ex.calories_burned) {
                          <span>~{{ ex.calorie || ex.calories_burned }} cal</span>
                        }
                        @if (ex.start_time) {
                          <span>{{ formatSamsungTime(ex.start_time) }}</span>
                        }
                      </div>
                    </div>
                    @if (addedSamsungIds().has(ex.id)) {
                      <span class="text-[10px] text-green-600 font-medium px-2 py-1 bg-green-50 rounded-full">\u{2705} Added</span>
                    } @else {
                      <button (click)="addSamsungExerciseToDiary(ex)"
                        class="text-[10px] text-blue-600 font-medium px-2 py-1 bg-blue-50 rounded-full hover:bg-blue-100 transition-colors">
                        + Add
                      </button>
                    }
                  </div>
                }
              </div>
            </div>
          }

          <!-- Add exercise form -->
          @if (showAddExercise() || pendingExerciseType()) {
            <div class="mb-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
              @if (!pendingExerciseType()) {
                <input [(ngModel)]="newExerciseName" placeholder="Exercise name..."
                  class="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500 mb-2">
              } @else {
                <p class="text-xs font-medium text-gray-700 mb-2">{{ pendingExerciseType() }}</p>
              }
              <div class="grid grid-cols-2 gap-2 mb-2">
                <div>
                  <label class="text-[10px] text-gray-500 mb-0.5 block">Duration (min)</label>
                  <input type="number" [(ngModel)]="newExerciseDuration" placeholder="30"
                    class="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500">
                </div>
                <div>
                  <label class="text-[10px] text-gray-500 mb-0.5 block">Intensity</label>
                  <select [(ngModel)]="newExerciseIntensity"
                    class="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500">
                    <option value="light">Light</option><option value="moderate">Moderate</option><option value="intense">Intense</option>
                  </select>
                </div>
              </div>
              <div class="flex gap-1.5">
                <button (click)="confirmAddExercise()" [disabled]="!pendingExerciseType() && !newExerciseName().trim()"
                  class="px-4 py-1.5 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700 disabled:opacity-40 transition-colors">
                  Add
                </button>
                <button (click)="cancelExerciseAdd()"
                  class="px-4 py-1.5 bg-gray-100 text-gray-600 rounded-lg text-xs font-medium hover:bg-gray-200 transition-colors">
                  Cancel
                </button>
              </div>
            </div>
          }

          <!-- Logged exercises -->
          @if (exerciseEntries().length > 0) {
            <div class="space-y-2 mb-3">
              @for (ex of exerciseEntries(); track ex.id) {
                <div class="flex items-center justify-between py-2 px-2 rounded-lg hover:bg-gray-50 group">
                  <div class="flex items-center gap-2">
                    <span class="text-sm">{{ getExerciseIcon(ex.exercise_type) }}</span>
                    <div>
                      <span class="text-xs font-medium text-gray-800">{{ ex.exercise_name || ex.exercise_type }}</span>
                      <div class="flex items-center gap-2 text-[10px] text-gray-400">
                        @if (ex.duration_minutes) { <span>{{ ex.duration_minutes }} min</span> }
                        <span class="capitalize">{{ ex.intensity }}</span>
                        @if (ex.calories_burned) { <span>~{{ ex.calories_burned }} cal</span> }
                        @if (ex.source === 'samsung_health') { <span class="text-blue-400">(auto)</span> }
                        @if (ex.source === 'routine_auto') { <span class="text-[9px] font-medium px-1 py-0.5 rounded-full bg-green-100 text-green-800">🔄 Routine</span> }
                      </div>
                    </div>
                  </div>
                  <button (click)="deleteExerciseEntry(ex.id)"
                    class="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-all">
                    <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                  </button>
                </div>
              }
            </div>

            <div class="pt-3 border-t border-gray-100 flex gap-4 text-xs text-gray-600">
              <span class="font-medium">{{ totalExerciseMinutes() }} min active</span>
              @if (totalExerciseCalories() > 0) {
                <span>~{{ totalExerciseCalories() }} cal burned</span>
              }
            </div>
          } @else {
            <div class="text-center py-4">
              <p class="text-xs text-gray-400">No exercise logged. Tap a chip above or use Quick Log.</p>
            </div>
          }
        </div>
      }

      <!-- ==================== HEALTH LOG TAB ==================== -->
      @if (!loading() && activeTab() === 'health') {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-4">
          <div class="flex items-center justify-between mb-3">
            <h3 class="text-sm font-semibold text-gray-800 flex items-center gap-1.5">\u{1FA7A} Health Log</h3>
            <button (click)="showAddSymptom.set(!showAddSymptom())"
              class="text-[10px] text-primary-600 font-medium hover:text-primary-700 px-2 py-1 rounded-lg hover:bg-primary-50 transition-colors">
              + Add
            </button>
          </div>

          <!-- Symptom quick-tap chips -->
          <div class="flex flex-wrap gap-1.5 mb-3">
            @for (chip of symptomChips; track chip.name) {
              <button (click)="quickAddSymptom(chip.name)"
                class="inline-flex items-center gap-1 px-2.5 py-1.5 bg-white border border-gray-200 rounded-full text-xs text-gray-700 hover:bg-red-50 hover:border-red-300 transition-colors">
                <span>{{ chip.icon }}</span> {{ chip.name }}
              </button>
            }
          </div>

          <!-- Add symptom form -->
          @if (showAddSymptom() || pendingSymptomName()) {
            <div class="mb-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
              @if (!pendingSymptomName()) {
                <input [(ngModel)]="newSymptomName" placeholder="Symptom name..."
                  class="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500 mb-2">
              } @else {
                <p class="text-xs font-medium text-gray-700 mb-2">{{ pendingSymptomName() }}</p>
              }
              <div class="grid grid-cols-2 gap-2 mb-2">
                <div>
                  <label class="text-[10px] text-gray-500 mb-0.5 block">Severity</label>
                  <select [(ngModel)]="newSymptomSeverity"
                    class="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500">
                    <option value="mild">Mild</option><option value="moderate">Moderate</option><option value="severe">Severe</option>
                  </select>
                </div>
                <div>
                  <label class="text-[10px] text-gray-500 mb-0.5 block">Time of day</label>
                  <select [(ngModel)]="newSymptomTime"
                    class="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500">
                    <option value="morning">Morning</option><option value="afternoon">Afternoon</option>
                    <option value="evening">Evening</option><option value="night">Night</option>
                  </select>
                </div>
              </div>
              <input [(ngModel)]="newSymptomTrigger" placeholder="Possible trigger (optional)"
                class="w-full border border-gray-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500 mb-2">
              <div class="flex gap-1.5">
                <button (click)="confirmAddSymptom()" [disabled]="!pendingSymptomName() && !newSymptomName().trim()"
                  class="px-4 py-1.5 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700 disabled:opacity-40 transition-colors">
                  Log
                </button>
                <button (click)="cancelSymptomAdd()"
                  class="px-4 py-1.5 bg-gray-100 text-gray-600 rounded-lg text-xs font-medium hover:bg-gray-200 transition-colors">
                  Cancel
                </button>
              </div>
            </div>
          }

          <!-- Today's log -->
          @if (healthLogEntries().length > 0) {
            <div class="space-y-2 mb-3">
              @for (h of healthLogEntries(); track h.id) {
                <div class="flex items-start justify-between py-2 px-2 rounded-lg hover:bg-gray-50 group">
                  <div>
                    <div class="flex items-center gap-2">
                      <span class="text-xs font-medium text-gray-800">{{ h.symptom }}</span>
                      <span class="text-[10px] px-1.5 py-0.5 rounded-full"
                        [class]="h.severity === 'severe' ? 'bg-red-100 text-red-600' : h.severity === 'moderate' ? 'bg-amber-100 text-amber-600' : 'bg-gray-100 text-gray-500'">
                        {{ h.severity }}
                      </span>
                    </div>
                    <div class="text-[10px] text-gray-400 mt-0.5">
                      @if (h.started_at) { <span class="capitalize">{{ h.started_at }}</span> }
                      @if (h.possible_trigger) { <span> \u{2022} Trigger: {{ h.possible_trigger }}</span> }
                    </div>
                  </div>
                  <button (click)="deleteHealthLogEntry(h.id)"
                    class="opacity-0 group-hover:opacity-100 text-gray-300 hover:text-red-500 transition-all shrink-0">
                    <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                  </button>
                </div>
              }
            </div>
          } @else {
            <div class="text-center py-4">
              <p class="text-xs text-gray-400">No symptoms logged today. Tap a chip above if you need to log one.</p>
            </div>
          }

          <!-- Pattern warning -->
          @for (pattern of symptomPatterns(); track pattern.symptom) {
            <div class="mt-2 p-2 bg-amber-50 rounded-lg border border-amber-100 flex items-center gap-2">
              <span class="text-sm">\u{26A0}\u{FE0F}</span>
              <span class="text-[10px] text-amber-700">{{ pattern.symptom }} logged {{ pattern.count }} times this week. Consider mentioning to your doctor.</span>
            </div>
          }
        </div>
      }

      <!-- ==================== CUSTOM MEAL BUILDER OVERLAY (Phase 5B+) ==================== -->
      @if (showMealBuilder()) {
        <div class="fixed inset-0 z-50 bg-white flex flex-col">
          <!-- Header -->
          <div class="flex items-center justify-between px-4 py-3 border-b border-gray-200 bg-white shrink-0">
            <div class="flex items-center gap-2">
              <button (click)="closeMealBuilder()" class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-500">
                <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
              </button>
              <div>
                <h2 class="text-sm font-bold text-gray-900">{{ editingMealId() ? 'Edit' : 'New' }} Custom {{ mealBuilderType() | titlecase }}</h2>
                <p class="text-[10px] text-gray-400">{{ mealBuilderPhotoMode() ? 'Photo + AI analysis' : 'AI-powered meal builder' }}</p>
              </div>
            </div>
            @if (mealBuilderStatus() === 'chatting' && mealBuilderIngredients().length > 0) {
              <button (click)="finalizeMealBuilder()" [disabled]="mealBuilderLoading()"
                class="px-3 py-1.5 bg-green-600 text-white rounded-lg text-xs font-medium hover:bg-green-700 disabled:opacity-50 transition-colors">
                \u{2705} Finalize
              </button>
            }
          </div>

          <!-- Start Screen: Photo + Text entry points (only for new, before conversation) -->
          @if (!editingMealId() && mealConversation().length === 0 && !mealBuilderPhotoAnalyzing()) {
            <div class="px-4 py-4 space-y-4">
              <p class="text-sm text-gray-600 font-medium text-center">How would you like to start?</p>

              <!-- Photo entry buttons -->
              <div class="grid grid-cols-2 gap-3">
                <label class="flex flex-col items-center justify-center gap-2 p-5 bg-gradient-to-b from-amber-50 to-orange-50 border-2 border-dashed border-amber-300 rounded-xl cursor-pointer hover:border-amber-400 hover:shadow-sm transition-all">
                  <span class="text-3xl">\u{1F4F7}</span>
                  <span class="text-xs font-semibold text-amber-700">Take a Photo</span>
                  <span class="text-[10px] text-amber-500">of your meal</span>
                  <input type="file" accept="image/*" capture="environment" (change)="onMealBuilderPhotoSelected($event)" class="hidden">
                </label>
                <label class="flex flex-col items-center justify-center gap-2 p-5 bg-gradient-to-b from-blue-50 to-indigo-50 border-2 border-dashed border-blue-300 rounded-xl cursor-pointer hover:border-blue-400 hover:shadow-sm transition-all">
                  <span class="text-3xl">\u{1F5BC}\u{FE0F}</span>
                  <span class="text-xs font-semibold text-blue-700">Choose from</span>
                  <span class="text-[10px] text-blue-500">Gallery</span>
                  <input type="file" accept="image/*" (change)="onMealBuilderPhotoSelected($event)" class="hidden">
                </label>
              </div>

              <div class="flex items-center gap-3">
                <div class="flex-1 h-px bg-gray-200"></div>
                <span class="text-[10px] text-gray-400">or describe it</span>
                <div class="flex-1 h-px bg-gray-200"></div>
              </div>

              <!-- Type selector -->
              <div class="flex gap-2 justify-center">
                @for (t of ['meal', 'drink', 'snack']; track t) {
                  <button (click)="mealBuilderType.set($any(t))"
                    class="px-3 py-1.5 rounded-full text-xs font-medium transition-colors"
                    [class]="mealBuilderType() === t
                      ? 'bg-primary-100 text-primary-700 border border-primary-300'
                      : 'bg-gray-50 text-gray-500 border border-gray-200 hover:bg-gray-100'">
                    {{ t === 'meal' ? '\u{1F37D}\u{FE0F} Meal' : t === 'drink' ? '\u{1F964} Drink' : '\u{1F34C} Snack' }}
                  </button>
                }
              </div>

              <!-- Text input -->
              <div class="flex gap-2">
                <input [(ngModel)]="mealBuilderInput" placeholder="Describe your meal..."
                  class="flex-1 border border-gray-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  (keydown.enter)="sendMealBuilderMessage()">
                <button (click)="sendMealBuilderMessage()" [disabled]="!mealBuilderInput().trim()"
                  class="px-4 py-2.5 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700 disabled:opacity-40 transition-colors">
                  Send \u{2192}
                </button>
              </div>
            </div>
          }

          <!-- Photo analyzing overlay -->
          @if (mealBuilderPhotoAnalyzing()) {
            <div class="flex-1 flex flex-col items-center justify-center px-4 gap-4">
              @if (mealBuilderPhotoPreview()) {
                <img [src]="mealBuilderPhotoPreview()" alt="Your meal" class="w-48 h-48 object-cover rounded-2xl shadow-lg">
              }
              <div class="flex items-center gap-2">
                <div class="w-5 h-5 border-2 border-amber-500 border-t-transparent rounded-full animate-spin"></div>
                <span class="text-sm text-amber-700 font-medium">Analyzing your meal...</span>
              </div>
              <p class="text-[10px] text-gray-400 text-center">Using AI vision to identify food items</p>
            </div>
          }

          <!-- Conversation Messages (polished chat UI) -->
          @if (mealConversation().length > 0 && !mealBuilderPhotoAnalyzing()) {
            <div #conversationContainer class="flex-1 overflow-y-auto px-4 py-3 space-y-3">
              <!-- Photo preview as first message (if photo mode) -->
              @if (mealBuilderPhotoPreview()) {
                <div class="flex justify-end">
                  <div class="max-w-[75%]">
                    <img [src]="mealBuilderPhotoPreview()" alt="Your meal"
                      class="w-full max-h-[200px] object-cover rounded-2xl rounded-br-sm border border-gray-200 shadow-sm">
                  </div>
                </div>
              }

              @for (msg of mealConversation(); track $index) {
                <div [class]="msg.role === 'user' ? 'flex justify-end' : 'flex justify-start gap-2'">
                  <!-- Robot icon for AI messages -->
                  @if (msg.role === 'assistant') {
                    <div class="w-7 h-7 bg-gray-100 rounded-full flex items-center justify-center shrink-0 mt-0.5">
                      <span class="text-sm">\u{1F916}</span>
                    </div>
                  }
                  <div class="max-w-[80%] px-3.5 py-2.5 text-[13px] leading-[1.6] whitespace-pre-wrap"
                    [class]="msg.role === 'user'
                      ? 'bg-green-100 text-gray-800 rounded-2xl rounded-br-sm'
                      : 'bg-gray-100 text-gray-800 rounded-2xl rounded-tl-sm'">
                    {{ msg.content }}
                  </div>
                </div>
              }

              <!-- Typing indicator -->
              @if (mealBuilderLoading()) {
                <div class="flex justify-start gap-2">
                  <div class="w-7 h-7 bg-gray-100 rounded-full flex items-center justify-center shrink-0">
                    <span class="text-sm">\u{1F916}</span>
                  </div>
                  <div class="px-4 py-3 bg-gray-100 rounded-2xl rounded-tl-sm">
                    <div class="flex gap-1.5">
                      <div class="w-2 h-2 bg-gray-400 rounded-full animate-bounce [animation-delay:0ms]"></div>
                      <div class="w-2 h-2 bg-gray-400 rounded-full animate-bounce [animation-delay:150ms]"></div>
                      <div class="w-2 h-2 bg-gray-400 rounded-full animate-bounce [animation-delay:300ms]"></div>
                    </div>
                  </div>
                </div>
              }
            </div>
          }

          <!-- Building Your Meal Card (sticky) -->
          @if (mealBuilderIngredients().length > 0 && mealBuilderStatus() === 'chatting') {
            <div class="px-4 py-2.5 border-t border-gray-100 bg-gradient-to-r from-gray-50 to-blue-50 shrink-0">
              <div class="flex items-center justify-between mb-1.5">
                <span class="text-[10px] font-bold text-gray-700 uppercase tracking-wider">\u{1F4CA} Building Your {{ mealBuilderType() | titlecase }}</span>
                @if (mealBuilderConfidence() > 0) {
                  <span class="text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    [class]="mealBuilderConfidence() >= 80 ? 'bg-green-100 text-green-700' : mealBuilderConfidence() >= 50 ? 'bg-yellow-100 text-yellow-700' : 'bg-red-100 text-red-700'">
                    {{ mealBuilderConfidence() }}%
                  </span>
                }
              </div>
              <div class="space-y-1 max-h-20 overflow-y-auto">
                @for (ing of mealBuilderIngredients(); track $index) {
                  <div class="flex items-center justify-between text-[11px]">
                    <span class="text-gray-700 flex items-center gap-1">
                      <span class="text-green-500">\u{2705}</span> {{ ing.name || ing.food_name }}
                      @if (ing.quantity) { <span class="text-gray-400">({{ ing.quantity }})</span> }
                    </span>
                    <span class="text-gray-500 font-medium">{{ ing.calories || 0 }} cal</span>
                  </div>
                }
              </div>
              <div class="mt-1.5 pt-1.5 border-t border-gray-200 flex items-center justify-between">
                <span class="text-xs font-bold text-gray-800">
                  {{ getMealBuilderTotalCalories() }} cal \u{00B7} {{ getMealBuilderTotalProtein() }}g protein
                </span>
                @if (mealBuilderConfidence() > 0) {
                  <div class="w-20 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                    <div class="h-full rounded-full transition-all duration-500"
                      [class]="mealBuilderConfidence() >= 80 ? 'bg-green-400' : mealBuilderConfidence() >= 50 ? 'bg-yellow-400' : 'bg-red-400'"
                      [style.width.%]="mealBuilderConfidence()"></div>
                  </div>
                }
              </div>
            </div>
          }

          <!-- Finalization Form (enhanced with extended nutrition) -->
          @if (mealBuilderStatus() === 'finalized' || mealBuilderStatus() === 'ready') {
            <div class="flex-1 overflow-y-auto px-4 py-3 space-y-3 bg-gradient-to-b from-green-50 to-white">
              <!-- Photo + Name -->
              <div class="flex items-start gap-3">
                @if (mealBuilderPhotoPreview()) {
                  <img [src]="mealBuilderPhotoPreview()" alt="Meal" class="w-16 h-16 object-cover rounded-xl border border-gray-200">
                }
                <div class="flex-1">
                  <h4 class="text-sm font-bold text-green-800">\u{2705} Ready to save!</h4>
                  <p class="text-[10px] text-gray-500">Review and edit details below</p>
                </div>
              </div>

              <!-- Ingredients list with extended nutrition -->
              @if (mealBuilderIngredients().length > 0) {
                <div class="space-y-1.5">
                  @for (ing of mealBuilderIngredients(); track $index) {
                    <div class="p-2.5 bg-white rounded-lg border border-gray-100">
                      <div class="flex items-center justify-between mb-0.5">
                        <span class="text-xs font-medium text-gray-800">{{ ing.name || ing.food_name }}</span>
                        <span class="text-[10px] text-gray-400">{{ ing.quantity }}</span>
                      </div>
                      <div class="flex items-center gap-2 text-[10px] text-gray-500">
                        <span>{{ ing.calories || 0 }} cal</span>
                        <span>\u{00B7} {{ ing.protein_g || ing.protein || 0 }}g P</span>
                        <span>\u{00B7} {{ ing.carbs_g || ing.carbs || 0 }}g C</span>
                        <span>\u{00B7} {{ ing.fat_g || ing.fat || 0 }}g F</span>
                      </div>
                      @if (ing.sodium_mg || ing.sugar_g || ing.saturated_fat_g || ing.trans_fat_g) {
                        <div class="flex items-center gap-2 mt-0.5 text-[9px]">
                          @if (ing.sugar_g) { <span class="text-amber-500">\u{1F36C} {{ ing.sugar_g }}g sugar</span> }
                          @if (ing.sodium_mg && ing.sodium_mg > 300) { <span class="text-red-500">\u{26A0}\u{FE0F} {{ ing.sodium_mg }}mg sodium</span> }
                          @if (ing.trans_fat_g && ing.trans_fat_g > 0) { <span class="text-red-500">\u{26A0}\u{FE0F} {{ ing.trans_fat_g }}g trans fat</span> }
                        </div>
                      }
                    </div>
                  }
                </div>
              }

              <!-- Totals -->
              @if (mealBuilderResult()) {
                <div class="p-3 bg-white rounded-xl border border-gray-200">
                  <div class="grid grid-cols-3 gap-2 mb-2">
                    <div class="text-center">
                      <div class="text-base font-bold text-gray-800">\u{1F525} {{ mealBuilderResult()!.total?.calories || getMealBuilderTotalCalories() }}</div>
                      <div class="text-[10px] text-gray-400">calories</div>
                    </div>
                    <div class="text-center">
                      <div class="text-base font-bold text-blue-600">\u{1F4AA} {{ mealBuilderResult()!.total?.protein_g || mealBuilderResult()!.total?.protein || getMealBuilderTotalProtein() }}g</div>
                      <div class="text-[10px] text-gray-400">protein</div>
                    </div>
                    <div class="text-center">
                      <div class="text-base font-bold text-amber-600">\u{1F35E} {{ mealBuilderResult()!.total?.carbs_g || mealBuilderResult()!.total?.carbs || 0 }}g</div>
                      <div class="text-[10px] text-gray-400">carbs</div>
                    </div>
                  </div>
                  <div class="grid grid-cols-3 gap-2">
                    <div class="text-center">
                      <div class="text-sm font-bold text-red-500">{{ mealBuilderResult()!.total?.fat_g || mealBuilderResult()!.total?.fat || 0 }}g</div>
                      <div class="text-[10px] text-gray-400">fat</div>
                    </div>
                    <div class="text-center">
                      <div class="text-sm font-bold text-green-600">{{ mealBuilderResult()!.total?.fiber_g || mealBuilderResult()!.total?.fiber || 0 }}g</div>
                      <div class="text-[10px] text-gray-400">fiber</div>
                    </div>
                    <div class="text-center">
                      <div class="text-sm font-bold text-orange-500">{{ mealBuilderResult()!.total?.sugar_g || 0 }}g</div>
                      <div class="text-[10px] text-gray-400">sugar</div>
                    </div>
                  </div>
                </div>
              }

              <!-- Health notes -->
              @if (mealBuilderResult()?.health_notes?.length) {
                <div class="space-y-1">
                  @for (note of mealBuilderResult()!.health_notes; track $index) {
                    <p class="text-[10px] text-gray-500 flex items-start gap-1">
                      <span class="shrink-0">{{ $index === 0 ? '\u{26A0}\u{FE0F}' : '\u{1F4A1}' }}</span> {{ note }}
                    </p>
                  }
                </div>
              }

              <!-- Editable fields -->
              <div class="grid grid-cols-2 gap-2">
                <div>
                  <label class="text-[10px] text-gray-500 mb-0.5 block">Name</label>
                  <input [(ngModel)]="mealBuilderName" placeholder="Meal name"
                    class="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-green-400">
                </div>
                <div>
                  <label class="text-[10px] text-gray-500 mb-0.5 block">Category</label>
                  <select [(ngModel)]="mealBuilderCategory"
                    class="w-full border border-gray-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-green-400">
                    <option value="breakfast">Breakfast</option><option value="lunch">Lunch</option>
                    <option value="dinner">Dinner</option><option value="snack">Snack</option><option value="anytime">Anytime</option>
                  </select>
                </div>
              </div>
              <div>
                <label class="text-[10px] text-gray-500 mb-0.5 block">Icon (emoji)</label>
                <input [(ngModel)]="mealBuilderIcon" placeholder="\u{1F37D}\u{FE0F}"
                  class="w-24 border border-gray-200 rounded-lg px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-green-400">
              </div>
              <div class="flex gap-2 pt-1">
                <button (click)="saveCustomMeal()"
                  class="flex-1 px-4 py-2.5 bg-green-600 text-white rounded-lg text-xs font-semibold hover:bg-green-700 transition-colors">
                  \u{1F4BE} Save {{ mealBuilderType() | titlecase }}
                </button>
                <button (click)="keepEditingMeal()"
                  class="px-3 py-2.5 bg-gray-100 text-gray-600 rounded-lg text-xs font-medium hover:bg-gray-200 transition-colors">
                  \u{270F}\u{FE0F} Keep Editing
                </button>
              </div>
            </div>
          }

          <!-- Input Bar (only during chatting, after conversation started) -->
          @if (mealBuilderStatus() === 'chatting' && mealConversation().length > 0) {
            <div class="px-4 py-3 border-t border-gray-200 bg-white shrink-0 space-y-2">
              <!-- Quick Reply Chips -->
              @if (mealBuilderQuickReplies().length > 0 && !mealBuilderLoading()) {
                <div class="flex flex-wrap gap-1.5">
                  @for (chip of mealBuilderQuickReplies(); track $index) {
                    <button (click)="sendMealBuilderMessage(chip)"
                      class="px-3 py-1.5 bg-primary-50 text-primary-700 border border-primary-200 rounded-full text-[11px] font-medium hover:bg-primary-100 transition-colors">
                      {{ chip }}
                    </button>
                  }
                </div>
              }
              <div class="flex gap-2">
                <input [(ngModel)]="mealBuilderInput" placeholder="Type your answer..."
                  class="flex-1 border border-gray-200 rounded-full px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  [disabled]="mealBuilderLoading()"
                  (keydown.enter)="sendMealBuilderMessage()">
                <button (click)="sendMealBuilderMessage()" [disabled]="!mealBuilderInput().trim() || mealBuilderLoading()"
                  class="w-10 h-10 flex items-center justify-center bg-primary-600 text-white rounded-full hover:bg-primary-700 disabled:opacity-40 transition-colors">
                  <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M5 12h14M12 5l7 7-7 7"/></svg>
                </button>
              </div>
            </div>
          }
        </div>
      }

      <!-- ==================== MEAL DETAIL OVERLAY (Phase 5B+ Enhanced) ==================== -->
      @if (viewingMeal()) {
        <div class="fixed inset-0 z-50 bg-black/50 flex items-end justify-center" (click)="closeMealDetail()">
          <div class="w-full max-w-lg bg-white rounded-t-2xl max-h-[85vh] overflow-y-auto animate-slide-up" (click)="$event.stopPropagation()">
            <div class="p-5">
              <!-- Photo + Header -->
              <div class="flex items-center justify-between mb-4">
                <div class="flex items-center gap-3">
                  @if (viewingMeal()!.photo_url) {
                    <img [src]="viewingMeal()!.photo_url" alt="Meal" class="w-14 h-14 object-cover rounded-xl border border-gray-200">
                  } @else {
                    <span class="text-3xl">{{ viewingMeal()!.icon || '\u{1F37D}\u{FE0F}' }}</span>
                  }
                  <div>
                    <h3 class="text-base font-bold text-gray-900">{{ viewingMeal()!.name }}</h3>
                    <div class="flex items-center gap-2 text-[10px] text-gray-400">
                      <span class="capitalize">{{ viewingMeal()!.meal_type }}</span>
                      <span>\u{00B7}</span>
                      <span class="capitalize">{{ viewingMeal()!.category }}</span>
                      @if (viewingMeal()!.times_used > 0) {
                        <span>\u{00B7}</span>
                        <span>Used {{ viewingMeal()!.times_used }}x</span>
                      }
                    </div>
                  </div>
                </div>
                <button (click)="closeMealDetail()" class="w-8 h-8 flex items-center justify-center rounded-full hover:bg-gray-100 text-gray-400">
                  <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                </button>
              </div>

              <!-- Core Nutrition -->
              <div class="grid grid-cols-5 gap-2 mb-3 p-3 bg-gray-50 rounded-xl">
                <div class="text-center">
                  <div class="text-sm font-bold text-gray-800">\u{1F525} {{ viewingMeal()!.total_calories || 0 }}</div>
                  <div class="text-[10px] text-gray-400">cal</div>
                </div>
                <div class="text-center">
                  <div class="text-sm font-bold text-blue-600">\u{1F4AA} {{ viewingMeal()!.total_protein_g || 0 }}g</div>
                  <div class="text-[10px] text-gray-400">protein</div>
                </div>
                <div class="text-center">
                  <div class="text-sm font-bold text-amber-600">\u{1F35E} {{ viewingMeal()!.total_carbs_g || 0 }}g</div>
                  <div class="text-[10px] text-gray-400">carbs</div>
                </div>
                <div class="text-center">
                  <div class="text-sm font-bold text-red-500">\u{1F9C8} {{ viewingMeal()!.total_fat_g || 0 }}g</div>
                  <div class="text-[10px] text-gray-400">fat</div>
                </div>
                <div class="text-center">
                  <div class="text-sm font-bold text-green-600">\u{1F33E} {{ viewingMeal()!.total_fiber_g || 0 }}g</div>
                  <div class="text-[10px] text-gray-400">fiber</div>
                </div>
              </div>

              <!-- Extended Nutrition (if available) -->
              @if (hasExtendedNutrition(viewingMeal()!)) {
                <div class="mb-4 p-3 bg-gray-50 rounded-xl">
                  <h4 class="text-[10px] font-semibold text-gray-600 uppercase mb-2">Detailed Nutrition</h4>
                  <div class="space-y-1.5">
                    @for (nutrient of getExtendedNutrients(viewingMeal()!); track nutrient.key) {
                      @if (nutrient.value !== null && nutrient.value !== undefined) {
                        <div class="flex items-center gap-2">
                          <span class="text-[10px] text-gray-600 w-20">{{ nutrient.label }}</span>
                          <div class="flex-1 h-1.5 bg-gray-200 rounded-full overflow-hidden">
                            <div class="h-full rounded-full transition-all"
                              [class]="nutrient.level === 'high' ? 'bg-red-400' : nutrient.level === 'moderate' ? 'bg-yellow-400' : 'bg-green-400'"
                              [style.width.%]="Math.min(nutrient.dvPercent, 100)"></div>
                          </div>
                          <span class="text-[10px] w-16 text-right"
                            [class]="nutrient.level === 'high' ? 'text-red-500 font-semibold' : 'text-gray-500'">
                            {{ nutrient.value }}{{ nutrient.unit }}
                            @if (nutrient.level === 'high') { \u{26A0}\u{FE0F} }
                          </span>
                          <span class="text-[9px] text-gray-400 w-10 text-right">{{ nutrient.dvPercent }}%</span>
                        </div>
                      }
                    }
                  </div>
                </div>
              }

              <!-- Confidence bar -->
              @if (viewingMeal()!.confidence > 0) {
                <div class="mb-4">
                  <div class="flex items-center justify-between mb-1">
                    <span class="text-[10px] text-gray-500">AI Confidence</span>
                    <span class="text-[10px] font-medium"
                      [class]="viewingMeal()!.confidence >= 80 ? 'text-green-600' : viewingMeal()!.confidence >= 50 ? 'text-yellow-600' : 'text-red-500'">
                      {{ viewingMeal()!.confidence }}%
                    </span>
                  </div>
                  <div class="h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div class="h-full rounded-full transition-all"
                      [class]="viewingMeal()!.confidence >= 80 ? 'bg-green-400' : viewingMeal()!.confidence >= 50 ? 'bg-yellow-400' : 'bg-red-400'"
                      [style.width.%]="viewingMeal()!.confidence"></div>
                  </div>
                </div>
              }

              <!-- Ingredients -->
              @if ((viewingMeal()!.ingredients || []).length > 0) {
                <div class="mb-4">
                  <h4 class="text-xs font-semibold text-gray-700 mb-2">Ingredients</h4>
                  <div class="space-y-1.5">
                    @for (ing of viewingMeal()!.ingredients; track $index) {
                      <div class="py-1.5 px-3 bg-gray-50 rounded-lg">
                        <div class="flex items-center justify-between text-xs">
                          <span class="text-gray-700 font-medium">{{ ing.name }}</span>
                          <div class="flex items-center gap-2 text-[10px] text-gray-400">
                            @if (ing.quantity) { <span>{{ ing.quantity }}</span> }
                            @if (ing.calories) { <span>{{ ing.calories }} cal</span> }
                          </div>
                        </div>
                        <div class="flex items-center gap-2 text-[10px] text-gray-400 mt-0.5">
                          <span>{{ ing.protein_g || 0 }}g P</span>
                          <span>\u{00B7} {{ ing.carbs_g || 0 }}g C</span>
                          <span>\u{00B7} {{ ing.fat_g || 0 }}g F</span>
                        </div>
                      </div>
                    }
                  </div>
                </div>
              }

              <!-- Linked Supplements -->
              @if ((viewingMeal()!.linked_supplements || []).length > 0) {
                <div class="mb-4 p-3 bg-purple-50 rounded-xl border border-purple-100">
                  <h4 class="text-[10px] font-semibold text-purple-700 uppercase mb-1.5 flex items-center gap-1">
                    <span>\u{1F48A}</span> Linked Supplements
                  </h4>
                  <p class="text-[10px] text-purple-500 mb-2">Auto-marked as taken when you log this meal</p>
                  <div class="flex flex-wrap gap-1">
                    @for (suppName of viewingMeal()!.linked_supplements; track $index) {
                      <span class="text-[10px] px-2 py-0.5 bg-white border border-purple-200 rounded-full text-purple-600">\u{2705} {{ suppName }}</span>
                    }
                  </div>
                </div>
              }

              <!-- Actions -->
              <div class="flex gap-2 pt-2 border-t border-gray-100">
                <button (click)="logCustomMealToday(viewingMeal()!); closeMealDetail()"
                  class="flex-1 px-4 py-2.5 bg-primary-600 text-white rounded-lg text-xs font-semibold hover:bg-primary-700 transition-colors">
                  \u{2795} Log Today
                </button>
                <button (click)="closeMealDetail(); openMealBuilderForEdit(viewingMeal()!)"
                  class="px-3 py-2.5 bg-gray-100 text-gray-700 rounded-lg text-xs font-medium hover:bg-gray-200 transition-colors">
                  \u{270F}\u{FE0F} Edit
                </button>
                <button (click)="deleteCustomMeal(viewingMeal()!)"
                  class="px-3 py-2.5 bg-red-50 text-red-600 rounded-lg text-xs font-medium hover:bg-red-100 transition-colors">
                  \u{1F5D1}\u{FE0F}
                </button>
              </div>
            </div>
          </div>
        </div>
      }

    </div>
  `,
})
export class DiaryComponent implements OnInit, AfterViewChecked {

  // For template use
  Math = Math;

  @ViewChild('conversationContainer') conversationContainer!: ElementRef;
  private shouldScrollToBottom = false;

  // Tab configuration
  tabs: { id: DiaryTab; label: string; icon: string }[] = [
    { id: 'quick_log', label: 'Quick Log', icon: '\u{2728}' },
    { id: 'food', label: 'Food', icon: '\u{1F37D}\u{FE0F}' },
    { id: 'drinks', label: 'Drinks', icon: '\u{1F964}' },
    { id: 'supplements', label: 'Suppl.', icon: '\u{1F48A}' },
    { id: 'exercise', label: 'Exercise', icon: '\u{1F3C3}' },
    { id: 'health', label: 'Health', icon: '\u{1FA7A}' },
  ];

  mealSlots: { id: MealSlot; label: string; icon: string }[] = [
    { id: 'breakfast', label: 'Breakfast', icon: '\u{1F373}' },
    { id: 'lunch', label: 'Lunch', icon: '\u{1F35B}' },
    { id: 'dinner', label: 'Dinner', icon: '\u{1F372}' },
    { id: 'snack', label: 'Snacks', icon: '\u{1F34C}' },
  ];

  drinkChips = [
    { type: 'tea', name: 'Tea', icon: '\u{2615}' },
    { type: 'coffee', name: 'Coffee', icon: '\u{2615}' },
    { type: 'milk', name: 'Milk', icon: '\u{1F95B}' },
    { type: 'juice', name: 'Juice', icon: '\u{1F9C3}' },
    { type: 'coconut_water', name: 'Coconut Water', icon: '\u{1F965}' },
    { type: 'green_tea', name: 'Green Tea', icon: '\u{1F375}' },
    { type: 'buttermilk', name: 'Buttermilk', icon: '\u{1F95B}' },
    { type: 'smoothie', name: 'Smoothie', icon: '\u{1F964}' },
  ];

  exerciseChips = [
    { type: 'walking', name: 'Walk', icon: '\u{1F6B6}' },
    { type: 'gym', name: 'Gym', icon: '\u{1F3CB}\u{FE0F}' },
    { type: 'yoga', name: 'Yoga', icon: '\u{1F9D8}' },
    { type: 'running', name: 'Run', icon: '\u{1F3C3}' },
    { type: 'cycling', name: 'Cycle', icon: '\u{1F6B4}' },
    { type: 'swimming', name: 'Swim', icon: '\u{1F3CA}' },
    { type: 'dance', name: 'Dance', icon: '\u{1F483}' },
    { type: 'hiit', name: 'HIIT', icon: '\u{1F938}' },
  ];

  symptomChips = [
    { name: 'Headache', icon: '\u{1F915}' },
    { name: 'Fatigue', icon: '\u{1F634}' },
    { name: 'Nausea', icon: '\u{1F922}' },
    { name: 'Pain', icon: '\u{1F4A2}' },
    { name: 'Cold/Flu', icon: '\u{1F927}' },
    { name: 'Anxiety', icon: '\u{1F630}' },
    { name: 'Stomach', icon: '\u{1F92E}' },
    { name: 'Dizziness', icon: '\u{1F635}' },
    { name: 'Fever', icon: '\u{1F525}' },
    { name: 'Body Ache', icon: '\u{1F62B}' },
    { name: 'Joint Pain', icon: '\u{1F9B4}' },
    { name: 'Acidity', icon: '\u{1F975}' },
  ];

  supplementTimeGroups = [
    { key: 'morning' as const, label: 'Morning' },
    { key: 'afternoon' as const, label: 'Afternoon' },
    { key: 'evening' as const, label: 'Evening' },
    { key: 'night' as const, label: 'Night' },
  ];

  // ---- Core state ----
  activeTab = signal<DiaryTab>('quick_log');
  loading = signal(true);
  selectedDate = signal(todayIST());
  todayDate = todayIST();

  // ---- Quick Log state ----
  todayEntries = signal<DiaryEntry[]>([]);
  todaySummary = signal<DailySummary | null>(null);
  savingEntry = signal(false);
  entryError = signal('');
  recording = signal(false);
  recordingSec = signal(0);
  showCamera = signal(false);
  expandedImageId = signal<string | null>(null);
  deletingId = signal<string | null>(null);
  tapping = signal(false);
  newEntry = signal('');

  // Quick-tap settings
  showQuickTapSettings = signal(false);
  showAddPatternModal = signal(false);
  newPatternLabel = signal('');
  newPatternEmoji = signal('\u{1F37D}\u{FE0F}');
  newPatternCategory = signal<QuickTapCategory>('meal');
  newPatternTime = signal<TimeOfDay>('morning');
  newPatternText = signal('');

  // ---- Category data signals ----
  foodEntries = signal<FoodEntry[]>([]);
  drinkEntries = signal<DrinkEntry[]>([]);
  supplementEntries = signal<SupplementEntry[]>([]);
  exerciseEntries = signal<ExerciseEntry[]>([]);
  healthLogEntries = signal<HealthLogEntry[]>([]);
  customMeals = signal<CustomMeal[]>([]);
  frequentFoods = signal<{ food_name: string; count: number }[]>([]);
  categorySummary = signal<DiaryCategorySummary>({ foodCount: 0, waterGlasses: 0, drinkCount: 0, supplementsTaken: 0, supplementsTotal: 0, exerciseMinutes: 0, symptomsCount: 0 });
  symptomPatterns = signal<{ symptom: string; count: number }[]>([]);

  // Glucose correlation map: food_entry_id → MealCorrelation
  glucoseCorrelations = signal<Map<string, MealCorrelation>>(new Map());

  // ---- Computed ----
  waterCount = computed(() => {
    return this.drinkEntries()
      .filter(d => d.drink_type === 'water')
      .reduce((s, d) => s + (d.quantity_count || 0), 0);
  });

  nonWaterDrinks = computed(() => this.drinkEntries().filter(d => d.drink_type !== 'water'));

  supplementsTaken = computed(() => this.supplementEntries().filter(s => s.taken).length);

  totalCalories = computed(() => {
    return Math.round(this.foodEntries().reduce((s, f) => s + (f.calories || 0), 0));
  });

  totalProtein = computed(() => {
    return Math.round(this.foodEntries().reduce((s, f) => s + (f.protein_g || 0), 0));
  });

  totalExerciseMinutes = computed(() => {
    return this.exerciseEntries().reduce((s, e) => s + (e.duration_minutes || 0), 0);
  });

  totalExerciseCalories = computed(() => {
    return Math.round(this.exerciseEntries().reduce((s, e) => s + (e.calories_burned || 0), 0));
  });

  // ---- Food tab state ----
  addingFoodSlot = signal<MealSlot | null>(null);
  newFoodName = signal('');

  // ---- Supplement tab state ----
  showAddSupplement = signal(false);
  newSupplementName = signal('');
  newSupplementDosage = signal('');
  newSupplementTime = signal<SupplementTimeOfDay>('morning');

  // ---- Exercise tab state ----
  showAddExercise = signal(false);
  pendingExerciseType = signal<string | null>(null);
  newExerciseName = signal('');
  newExerciseDuration = signal<number | null>(null);
  newExerciseIntensity = signal<Intensity>('moderate');

  // ---- Health tab state ----
  showAddSymptom = signal(false);
  pendingSymptomName = signal<string | null>(null);
  newSymptomName = signal('');
  newSymptomSeverity = signal<Severity>('mild');
  newSymptomTime = signal('morning');
  newSymptomTrigger = signal('');

  // ---- Phase 5B: Custom Meal Builder state ----
  showMealBuilder = signal(false);
  mealBuilderType = signal<CustomMealType>('meal');
  mealConversation = signal<ConversationMessage[]>([]);
  mealBuilderInput = signal('');
  mealBuilderLoading = signal(false);
  mealBuilderIngredients = signal<any[]>([]);
  mealBuilderConfidence = signal(0);
  mealBuilderStatus = signal<'chatting' | 'ready' | 'finalized'>('chatting');
  mealBuilderResult = signal<any>(null);
  mealBuilderName = signal('');
  mealBuilderCategory = signal('anytime');
  mealBuilderIcon = signal('');
  editingMealId = signal<string | null>(null);

  // ---- Phase 5B: Meal Detail View ----
  viewingMeal = signal<CustomMeal | null>(null);

  // ---- Phase 5B+: Photo Meal Builder state ----
  mealBuilderPhotoMode = signal(false);           // true when started via photo
  mealBuilderPhotoPreview = signal<string | null>(null); // photo data URL
  mealBuilderPhotoIdentification = signal<any>(null);    // Gemini Stage 1 results
  mealBuilderPhotoAnalyzing = signal(false);       // Gemini analyzing photo
  mealBuilderQuickReplies = signal<string[]>([]);  // AI quick reply chips

  // ---- Phase 5B+: Quick Log Photo Matching ----
  photoMatchedMeal = signal<{ meal: CustomMeal; matchScore: number } | null>(null);

  // ---- Phase 5B: Photo Recognition state ----
  photoRecognizing = signal(false);
  photoResult = signal<PhotoRecognitionResult | null>(null);
  photoPreview = signal<string | null>(null);

  // ---- Phase 5B: Pattern Suggestion ----
  patternSuggestion = signal<{ items: string[]; count: number; slot: string; suggestion: string; signature: string } | null>(null);

  // ---- Phase 5B: Samsung Health ----
  samsungExercises = signal<any[]>([]);
  addedSamsungIds = signal<Set<string>>(new Set());

  // Date picker helpers
  get minDate(): string {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return d.toISOString().split('T')[0];
  }
  get maxDate(): string {
    return this.todayDate;
  }
  get isToday(): boolean {
    return this.selectedDate() === this.todayDate;
  }
  get selectedDateLabel(): string {
    if (this.isToday) return 'Today';
    const d = new Date(this.selectedDate() + 'T00:00:00');
    const now = new Date();
    const diff = Math.floor((now.getTime() - d.getTime()) / 86400000);
    if (diff === 1) return 'Yesterday';
    return d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  }

  // ---- Private recording state ----
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private recordingInterval: any;
  private tabDataLoaded: Set<DiaryTab> = new Set();

  constructor(
    private diaryService: DiaryService,
    public quickTapService: QuickTapService,
    private healthCameraService: HealthCameraService,
    private cameraService: CameraService,
    private notifications: NotificationService,
    private catService: DiaryCategoriesService,
    private cgmService: CgmService,
    private routineAutoLogService: RoutineAutoLogService,
  ) {}

  ngOnInit(): void {
    // Run routine auto-log before loading diary (ensures today's auto-entries exist)
    this.routineAutoLogService.processAutoLogForToday()
      .then(result => {
        if (result.logged > 0) {
          console.log(`[Diary] Auto-logged ${result.logged} routine slots before loading`);
        }
      })
      .catch(err => console.warn('[Diary] Auto-log failed:', err))
      .finally(() => this.loadAll());
    this.quickTapService.loadPatterns();
  }

  ngAfterViewChecked(): void {
    if (this.shouldScrollToBottom && this.conversationContainer) {
      try {
        this.conversationContainer.nativeElement.scrollTop =
          this.conversationContainer.nativeElement.scrollHeight;
      } catch {}
      this.shouldScrollToBottom = false;
    }
  }

  // ============================
  // Data Loading
  // ============================

  async loadAll(): Promise<void> {
    this.loading.set(true);
    this.tabDataLoaded.clear();
    try {
      const date = this.selectedDate();
      // Always load Quick Log + Food (most used tabs)
      const [entries, summary, food, drinks] = await Promise.all([
        this.diaryService.getEntriesForDate(date),
        this.diaryService.getDailySummary(date),
        this.catService.getFoodEntries(date),
        this.catService.getDrinkEntries(date),
      ]);
      this.todayEntries.set(entries);
      this.todaySummary.set(summary);
      this.foodEntries.set(food);
      this.drinkEntries.set(drinks);
      this.tabDataLoaded.add('quick_log');
      this.tabDataLoaded.add('food');
      this.tabDataLoaded.add('drinks');

      // Load custom meals (non-blocking)
      this.catService.getCustomMeals().then(m => this.customMeals.set(m)).catch(() => {});
      // Load glucose correlations for this date (non-blocking)
      this.loadGlucoseCorrelations(date);
      // Check for repeating patterns (non-blocking)
      this.checkPatterns();
    } catch (err) {
      console.error('[Diary] Load error:', err);
      this.notifications.error('Failed to load diary entries');
    } finally {
      this.loading.set(false);
    }
  }

  async loadTabData(tab: DiaryTab): Promise<void> {
    if (this.tabDataLoaded.has(tab)) return;
    const date = this.selectedDate();
    try {
      switch (tab) {
        case 'food':
          this.foodEntries.set(await this.catService.getFoodEntries(date));
          this.catService.getFrequentFoods().then(f => this.frequentFoods.set(f)).catch(() => {});
          break;
        case 'drinks':
          this.drinkEntries.set(await this.catService.getDrinkEntries(date));
          break;
        case 'supplements':
          this.supplementEntries.set(await this.catService.getSupplementEntries(date));
          // Pre-fill from regular supplements if empty for today
          if (this.supplementEntries().length === 0) {
            this.prefillRegularSupplements(date);
          }
          break;
        case 'exercise':
          this.exerciseEntries.set(await this.catService.getExerciseEntries(date));
          this.loadSamsungExercises();
          break;
        case 'health':
          this.healthLogEntries.set(await this.catService.getHealthLogEntries(date));
          this.checkSymptomPatterns();
          break;
      }
      this.tabDataLoaded.add(tab);
    } catch (err) {
      console.error(`[Diary] Failed to load ${tab} data:`, err);
    }
  }

  private async prefillRegularSupplements(date: string): Promise<void> {
    try {
      const regulars = await this.catService.getRegularSupplements();
      if (regulars.length > 0 && this.supplementEntries().length === 0) {
        const profileId = this.catService['getProfileId']();
        for (const s of regulars) {
          await this.catService.addSupplementEntry({
            profile_id: profileId,
            entry_date: date,
            supplement_name: s.supplement_name,
            brand: s.brand || undefined,
            dosage: s.dosage || undefined,
            time_of_day: s.time_of_day as SupplementTimeOfDay,
            taken: false,
          });
        }
        this.supplementEntries.set(await this.catService.getSupplementEntries(date));
      }
    } catch {
      // Non-critical
    }
  }

  private async checkSymptomPatterns(): Promise<void> {
    const entries = this.healthLogEntries();
    const uniqueSymptoms = [...new Set(entries.map(e => e.symptom))];
    const patterns: { symptom: string; count: number }[] = [];
    for (const sym of uniqueSymptoms) {
      const count = await this.catService.getRecentSymptomPatterns(sym);
      if (count >= 3) {
        patterns.push({ symptom: sym, count });
      }
    }
    this.symptomPatterns.set(patterns);
  }

  // ============================
  // Tab Navigation
  // ============================

  switchTab(tab: DiaryTab): void {
    this.activeTab.set(tab);
    this.loadTabData(tab);
  }

  onDateChange(dateStr: string): void {
    if (dateStr && dateStr <= this.todayDate && dateStr >= this.minDate) {
      this.selectedDate.set(dateStr);
      this.loadAll();
    }
  }

  shiftDate(delta: number): void {
    const d = new Date(this.selectedDate() + 'T00:00:00');
    d.setDate(d.getDate() + delta);
    const newDate = d.toISOString().split('T')[0];
    this.onDateChange(newDate);
  }

  getTabBadge(tab: DiaryTab): string {
    switch (tab) {
      case 'food': return this.foodEntries().length > 0 ? String(this.foodEntries().length) : '';
      case 'drinks': {
        const total = this.drinkEntries().length;
        return total > 0 ? String(total) : '';
      }
      case 'supplements': {
        const entries = this.supplementEntries();
        if (entries.length === 0) return '';
        const taken = entries.filter(s => s.taken).length;
        return `${taken}/${entries.length}`;
      }
      case 'exercise': return this.exerciseEntries().length > 0 ? String(this.exerciseEntries().length) : '';
      case 'health': return this.healthLogEntries().length > 0 ? String(this.healthLogEntries().length) : '';
      default: return '';
    }
  }

  // ============================
  // Quick Log Methods (preserved from original)
  // ============================

  async tapPattern(pattern: QuickTapPattern): Promise<void> {
    this.tapping.set(true);
    try {
      const success = await this.quickTapService.tap(pattern);
      if (success) {
        const entries = await this.diaryService.getEntriesForDate(this.selectedDate());
        this.todayEntries.set(entries);
        this.invalidateCategoryTabs();
        // Find the latest entry (just added) and poll for its extraction
        const latest = entries[0]; // entries are sorted desc by time
        if (latest) this.pollAndDistribute(latest.id);
        // Check for repeating meal patterns (non-blocking)
        this.checkPatterns();
      }
    } finally {
      this.tapping.set(false);
    }
  }

  async sameAsYesterday(): Promise<void> {
    this.tapping.set(true);
    try {
      const success = await this.quickTapService.logSameAsYesterday();
      if (success) {
        const entries = await this.diaryService.getEntriesForDate(this.selectedDate());
        this.todayEntries.set(entries);
        this.invalidateCategoryTabs();
        // Find the latest entry and poll for its extraction
        const latest = entries[0];
        if (latest) this.pollAndDistribute(latest.id);
      }
    } finally {
      this.tapping.set(false);
    }
  }

  async learnPatterns(): Promise<void> {
    await this.quickTapService.learnPatterns();
  }

  async addCustomPattern(): Promise<void> {
    const success = await this.quickTapService.addManualPattern(
      this.newPatternLabel().trim(),
      this.newPatternEmoji() || '\u{2B50}',
      this.newPatternCategory(),
      this.newPatternTime(),
      this.newPatternText().trim(),
    );
    if (success) {
      this.showAddPatternModal.set(false);
      this.newPatternLabel.set('');
      this.newPatternEmoji.set('\u{1F37D}\u{FE0F}');
      this.newPatternCategory.set('meal');
      this.newPatternTime.set('morning');
      this.newPatternText.set('');
    }
  }

  async deletePattern(id: string): Promise<void> {
    await this.quickTapService.deletePattern(id);
  }

  async saveEntry(): Promise<void> {
    const text = this.newEntry().trim();
    if (!text) return;

    this.savingEntry.set(true);
    this.entryError.set('');
    try {
      const savedEntry = await this.diaryService.saveEntry(text, 'text', undefined, undefined, this.selectedDate());
      this.newEntry.set('');
      const entries = await this.diaryService.getEntriesForDate(this.selectedDate());
      this.todayEntries.set(entries);
      // Invalidate category data caches so they reload on tab switch
      this.invalidateCategoryTabs();
      // Wait for extraction to complete, then distribute to category tabs
      this.pollAndDistribute(savedEntry.id);
      // Check for repeating meal patterns (non-blocking)
      this.checkPatterns();
    } catch (err: any) {
      this.entryError.set('Failed to save entry. Try again.');
      console.error('[Diary] Save error:', err);
    } finally {
      this.savingEntry.set(false);
    }
  }

  /**
   * Poll for extraction completion, then refresh category tab data.
   * Distribution to category tables is handled server-side by the edge function.
   */
  private async pollAndDistribute(entryId: string): Promise<void> {
    const maxAttempts = 20; // ~40 seconds max wait
    for (let i = 0; i < maxAttempts; i++) {
      await new Promise(r => setTimeout(r, 2000)); // wait 2s between polls
      try {
        const entries = await this.diaryService.getEntriesForDate(this.selectedDate());
        this.todayEntries.set(entries);
        const entry = entries.find(e => e.id === entryId);
        if (!entry) return;

        if (entry.extraction_status === 'completed') {
          // Server-side edge function handles distribution to category tables.
          // Just invalidate caches so tabs reload fresh data.
          this.invalidateCategoryTabs();
          // If user is already on a category tab, reload it
          if (this.activeTab() !== 'quick_log') {
            this.tabDataLoaded.delete(this.activeTab());
            this.loadTabData(this.activeTab());
          }
          return;
        }
        if (entry.extraction_status === 'failed') {
          return; // Extraction failed, nothing to distribute
        }
      } catch {
        // Non-fatal, continue polling
      }
    }
  }

  private invalidateCategoryTabs(): void {
    this.tabDataLoaded.delete('food');
    this.tabDataLoaded.delete('drinks');
    this.tabDataLoaded.delete('supplements');
    this.tabDataLoaded.delete('exercise');
    this.tabDataLoaded.delete('health');
  }

  async startRecording(): Promise<void> {
    this.entryError.set('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, sampleRate: 16000 },
      });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg';
      this.mediaRecorder = new MediaRecorder(stream, { mimeType });
      this.audioChunks = [];
      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) this.audioChunks.push(e.data);
      };
      this.mediaRecorder.start(250);
      this.recording.set(true);
      this.recordingSec.set(0);
      this.recordingInterval = setInterval(() => this.recordingSec.update(s => s + 1), 1000);
    } catch {
      this.entryError.set('Microphone access denied.');
    }
  }

  async stopRecording(): Promise<void> {
    if (!this.mediaRecorder) return;
    this.mediaRecorder.stop();
    this.recording.set(false);
    clearInterval(this.recordingInterval);

    await new Promise<void>(resolve => { this.mediaRecorder!.onstop = () => resolve(); });
    this.mediaRecorder.stream.getTracks().forEach(t => t.stop());

    const audioBlob = new Blob(this.audioChunks, { type: this.mediaRecorder.mimeType || 'audio/webm' });
    const duration = this.recordingSec();

    this.savingEntry.set(true);
    try {
      const result = await this.diaryService.transcribeAudio(audioBlob);
      if (result.transcript) {
        const savedEntry = await this.diaryService.saveEntry(result.transcript, 'voice', result.audioUrl, duration, this.selectedDate());
        const entries = await this.diaryService.getEntriesForDate(this.selectedDate());
        this.todayEntries.set(entries);
        this.invalidateCategoryTabs();
        // Wait for extraction to complete, then distribute to category tabs
        this.pollAndDistribute(savedEntry.id);
      } else {
        this.entryError.set('Could not transcribe. Try typing instead.');
      }
    } catch {
      this.entryError.set('Transcription failed. Try typing instead.');
    } finally {
      this.savingEntry.set(false);
    }
  }

  async deleteEntry(entry: DiaryEntry): Promise<void> {
    if (!confirm('Delete this diary entry? All related food, drink, supplement, exercise, and health entries will also be removed.')) return;
    this.deletingId.set(entry.id);
    try {
      await this.diaryService.deleteEntry(entry.id);
      this.todayEntries.update(entries => entries.filter(e => e.id !== entry.id));
      // CASCADE DELETE removes all child entries — refresh category tab data & badges
      this.invalidateCategoryTabs();
      // Reload data for currently visible tabs so badges update immediately
      const date = this.selectedDate();
      const [food, drinks] = await Promise.all([
        this.catService.getFoodEntries(date),
        this.catService.getDrinkEntries(date),
      ]);
      this.foodEntries.set(food);
      this.drinkEntries.set(drinks);
      this.tabDataLoaded.add('food');
      this.tabDataLoaded.add('drinks');
      // Reload the active tab if it's a category tab
      if (this.activeTab() !== 'quick_log') {
        this.tabDataLoaded.delete(this.activeTab());
        this.loadTabData(this.activeTab());
      }
      this.notifications.show('Entry deleted', 'success');
    } catch {
      this.notifications.error('Failed to delete entry');
    } finally {
      this.deletingId.set(null);
    }
  }

  async retryExtraction(entry: DiaryEntry): Promise<void> {
    try {
      this.notifications.show('Retrying extraction...', 'info');
      await this.diaryService.saveEntry(entry.raw_text, entry.input_source);
      await this.diaryService.deleteEntry(entry.id);
      const entries = await this.diaryService.getEntriesForDate(this.selectedDate());
      this.todayEntries.set(entries);
    } catch {
      this.notifications.error('Retry failed');
    }
  }

  async onCameraSaved(event: { classification: ClassificationResult; routing: RoutingResult }): Promise<void> {
    this.showCamera.set(false);
    try {
      const entries = await this.diaryService.getEntriesForDate(this.selectedDate());
      this.todayEntries.set(entries);
      this.invalidateCategoryTabs();
      // Find latest entry and poll for extraction
      const latest = entries[0];
      if (latest && latest.extraction_status !== 'completed') {
        this.pollAndDistribute(latest.id);
      }
    } catch { /* non-fatal */ }
  }

  // ============================
  // Food Tab Methods
  // ============================

  openFoodInput(slot: MealSlot): void {
    this.addingFoodSlot.set(slot);
    this.newFoodName.set('');
    this.catService.getFrequentFoods(slot).then(f => this.frequentFoods.set(f)).catch(() => {});
  }

  getFoodBySlot(slot: MealSlot): FoodEntry[] {
    return this.foodEntries().filter(f => f.meal_slot === slot);
  }

  async addFoodManual(slot: MealSlot): Promise<void> {
    const name = this.newFoodName().trim();
    if (!name) return;
    await this.quickAddFood(slot, name);
    this.newFoodName.set('');
  }

  async quickAddFood(slot: MealSlot, foodName: string): Promise<void> {
    const profileId = this.catService['getProfileId']();
    if (!profileId) return;
    try {
      await this.catService.addFoodEntry({
        profile_id: profileId,
        entry_date: this.selectedDate(),
        meal_slot: slot,
        food_name: foodName,
        source: 'manual',
      });
      this.foodEntries.set(await this.catService.getFoodEntries(this.selectedDate()));
      this.addingFoodSlot.set(null);
    } catch (err) {
      this.notifications.error('Failed to add food');
    }
  }

  async deleteFoodEntry(id: string): Promise<void> {
    try {
      await this.catService.deleteFoodEntry(id);
      this.foodEntries.update(entries => entries.filter(e => e.id !== id));
    } catch {
      this.notifications.error('Failed to delete');
    }
  }

  async logCustomMealToday(meal: CustomMeal): Promise<void> {
    try {
      await this.catService.logCustomMeal(meal, this.selectedDate(), meal.category === 'anytime' ? 'snack' : meal.category);
      this.foodEntries.set(await this.catService.getFoodEntries(this.selectedDate()));
      this.drinkEntries.set(await this.catService.getDrinkEntries(this.selectedDate()));

      // Auto-mark linked supplements as taken for today
      if (meal.linked_supplements?.length) {
        await this.autoMarkSupplementsTaken(meal.linked_supplements);
      }

      this.notifications.show(`${meal.name} logged!`, 'success');
    } catch {
      this.notifications.error('Failed to log custom meal');
    }
  }

  /**
   * When a custom meal is logged that contains supplements (e.g. protein shake with whey + creatine),
   * automatically mark those supplements as "taken" in today's supplement entries.
   * Uses fuzzy matching on supplement names.
   */
  private async autoMarkSupplementsTaken(linkedSupplements: string[]): Promise<void> {
    if (!linkedSupplements?.length) return;

    try {
      // Ensure supplement data is loaded for today
      const date = this.selectedDate();
      let supps = this.supplementEntries();
      if (supps.length === 0) {
        supps = await this.catService.getSupplementEntries(date);
        this.supplementEntries.set(supps);
      }

      // Fuzzy-match linked supplement names to supplement entries
      const linkedLower = linkedSupplements.map(s => s.toLowerCase().trim());
      let markedCount = 0;

      for (const supp of supps) {
        if (supp.taken) continue; // Already taken

        const suppName = supp.supplement_name.toLowerCase().trim();
        const isMatch = linkedLower.some(linked =>
          suppName.includes(linked) || linked.includes(suppName) ||
          this.fuzzySupplementMatch(suppName, linked)
        );

        if (isMatch) {
          await this.catService.toggleSupplement(supp.id, true);
          markedCount++;
        }
      }

      if (markedCount > 0) {
        // Refresh supplement entries to reflect changes
        this.supplementEntries.set(await this.catService.getSupplementEntries(date));
        this.tabDataLoaded.delete('supplements');
        this.notifications.show(`${markedCount} supplement${markedCount > 1 ? 's' : ''} auto-marked as taken`, 'info');
      }
    } catch (err) {
      console.warn('[Diary] Failed to auto-mark supplements:', err);
    }
  }

  /**
   * Fuzzy matching for supplement names — handles cases like:
   * "Whey Protein" matching "MuscleBlaze Whey Protein Isolate"
   * "Plant Protein" matching "Plant Protein (15g)"
   * "Creatine" matching "Creatine Monohydrate (3g)"
   */
  private fuzzySupplementMatch(suppName: string, linkedName: string): boolean {
    // Split into words and check if all words in the shorter name are found in the longer
    const suppWords = suppName.split(/[\s\-()]+/).filter(w => w.length > 2);
    const linkedWords = linkedName.split(/[\s\-()]+/).filter(w => w.length > 2);
    const shorter = suppWords.length <= linkedWords.length ? suppWords : linkedWords;
    const longer = suppWords.length <= linkedWords.length ? linkedWords : suppWords;
    const matchedWords = shorter.filter(w => longer.some(lw => lw.includes(w) || w.includes(lw)));
    return matchedWords.length >= Math.ceil(shorter.length * 0.6); // 60%+ word overlap
  }

  // ============================
  // Drinks Tab Methods
  // ============================

  async addWaterGlass(): Promise<void> {
    try {
      await this.catService.addWater(this.selectedDate());
      this.drinkEntries.set(await this.catService.getDrinkEntries(this.selectedDate()));
    } catch {
      this.notifications.error('Failed to add water');
    }
  }

  async removeWaterGlass(): Promise<void> {
    try {
      await this.catService.removeWater(this.selectedDate());
      this.drinkEntries.set(await this.catService.getDrinkEntries(this.selectedDate()));
    } catch {
      this.notifications.error('Failed to remove water');
    }
  }

  async quickAddDrink(type: string, name: string): Promise<void> {
    const profileId = this.catService['getProfileId']();
    if (!profileId) return;
    try {
      await this.catService.addDrinkEntry({
        profile_id: profileId,
        entry_date: this.selectedDate(),
        drink_type: type,
        drink_name: name,
        quantity_count: 1,
        quantity_unit: 'cup',
        source: 'manual',
      });
      this.drinkEntries.set(await this.catService.getDrinkEntries(this.selectedDate()));
      this.notifications.show(`${name} added`, 'success');
    } catch {
      this.notifications.error('Failed to add drink');
    }
  }

  async deleteDrinkEntry(id: string): Promise<void> {
    try {
      await this.catService.deleteDrinkEntry(id);
      this.drinkEntries.update(entries => entries.filter(e => e.id !== id));
    } catch {
      this.notifications.error('Failed to delete');
    }
  }

  getCustomDrinks(): CustomMeal[] {
    return this.customMeals().filter(m => m.meal_type === 'drink');
  }

  getDrinkIcon(type: string): string {
    const icons: Record<string, string> = {
      tea: '\u{2615}', coffee: '\u{2615}', milk: '\u{1F95B}', juice: '\u{1F9C3}',
      smoothie: '\u{1F964}', coconut_water: '\u{1F965}', green_tea: '\u{1F375}',
      buttermilk: '\u{1F95B}', soda: '\u{1F37A}', protein_shake: '\u{1F964}',
      energy_drink: '\u{26A1}', water: '\u{1F4A7}',
    };
    return icons[type] || '\u{1F964}';
  }

  // ============================
  // Supplements Tab Methods
  // ============================

  getSupplementsByTime(time: string): SupplementEntry[] {
    return this.supplementEntries().filter(s => s.time_of_day === time);
  }

  async toggleSupplementTaken(supp: SupplementEntry): Promise<void> {
    try {
      await this.catService.toggleSupplement(supp.id, !supp.taken);
      this.supplementEntries.update(entries =>
        entries.map(e => e.id === supp.id ? { ...e, taken: !e.taken } : e)
      );
    } catch {
      this.notifications.error('Failed to update');
    }
  }

  async addSupplement(): Promise<void> {
    const name = this.newSupplementName().trim();
    if (!name) return;
    const profileId = this.catService['getProfileId']();
    if (!profileId) return;
    try {
      await this.catService.addSupplementEntry({
        profile_id: profileId,
        entry_date: this.selectedDate(),
        supplement_name: name,
        dosage: this.newSupplementDosage().trim() || undefined,
        time_of_day: this.newSupplementTime(),
        taken: true,
      });
      this.supplementEntries.set(await this.catService.getSupplementEntries(this.selectedDate()));
      this.newSupplementName.set('');
      this.newSupplementDosage.set('');
      this.showAddSupplement.set(false);
    } catch {
      this.notifications.error('Failed to add supplement');
    }
  }

  async deleteSupplementEntry(id: string): Promise<void> {
    try {
      await this.catService.deleteSupplementEntry(id);
      this.supplementEntries.update(entries => entries.filter(e => e.id !== id));
    } catch {
      this.notifications.error('Failed to delete');
    }
  }

  async markAllSupplementsTaken(): Promise<void> {
    const untaken = this.supplementEntries().filter(s => !s.taken);
    for (const supp of untaken) {
      await this.catService.toggleSupplement(supp.id, true);
    }
    this.supplementEntries.update(entries => entries.map(e => ({ ...e, taken: true })));
    this.notifications.show('All supplements marked as taken', 'success');
  }

  // ============================
  // Exercise Tab Methods
  // ============================

  quickAddExercise(type: string, name: string): void {
    this.pendingExerciseType.set(name);
    this.newExerciseName.set(type);
    this.newExerciseDuration.set(30);
    this.newExerciseIntensity.set('moderate');
  }

  async confirmAddExercise(): Promise<void> {
    const type = this.newExerciseName().trim() || this.pendingExerciseType() || '';
    if (!type) return;
    const profileId = this.catService['getProfileId']();
    if (!profileId) return;
    try {
      await this.catService.addExerciseEntry({
        profile_id: profileId,
        entry_date: this.selectedDate(),
        exercise_type: type,
        exercise_name: this.pendingExerciseType() || this.newExerciseName().trim() || undefined,
        duration_minutes: this.newExerciseDuration() || undefined,
        intensity: this.newExerciseIntensity(),
      });
      this.exerciseEntries.set(await this.catService.getExerciseEntries(this.selectedDate()));
      this.cancelExerciseAdd();
      this.notifications.show('Exercise logged', 'success');
    } catch {
      this.notifications.error('Failed to add exercise');
    }
  }

  cancelExerciseAdd(): void {
    this.showAddExercise.set(false);
    this.pendingExerciseType.set(null);
    this.newExerciseName.set('');
    this.newExerciseDuration.set(null);
    this.newExerciseIntensity.set('moderate');
  }

  async deleteExerciseEntry(id: string): Promise<void> {
    try {
      await this.catService.deleteExerciseEntry(id);
      this.exerciseEntries.update(entries => entries.filter(e => e.id !== id));
    } catch {
      this.notifications.error('Failed to delete');
    }
  }

  getExerciseIcon(type: string): string {
    const icons: Record<string, string> = {
      walking: '\u{1F6B6}', running: '\u{1F3C3}', gym: '\u{1F3CB}\u{FE0F}', yoga: '\u{1F9D8}',
      cycling: '\u{1F6B4}', swimming: '\u{1F3CA}', sports: '\u{26BD}', stretching: '\u{1F938}',
      hiit: '\u{1F525}', dance: '\u{1F483}',
    };
    return icons[type] || '\u{1F3C3}';
  }

  // ============================
  // Health Log Tab Methods
  // ============================

  quickAddSymptom(name: string): void {
    this.pendingSymptomName.set(name);
    this.newSymptomSeverity.set('mild');
    this.newSymptomTime.set('morning');
    this.newSymptomTrigger.set('');
  }

  async confirmAddSymptom(): Promise<void> {
    const name = this.pendingSymptomName() || this.newSymptomName().trim();
    if (!name) return;
    const profileId = this.catService['getProfileId']();
    if (!profileId) return;
    try {
      await this.catService.addHealthLogEntry({
        profile_id: profileId,
        entry_date: this.selectedDate(),
        symptom: name,
        severity: this.newSymptomSeverity(),
        started_at: this.newSymptomTime(),
        possible_trigger: this.newSymptomTrigger().trim() || undefined,
      });
      this.healthLogEntries.set(await this.catService.getHealthLogEntries(this.selectedDate()));
      this.cancelSymptomAdd();
      this.checkSymptomPatterns();
      this.notifications.show('Symptom logged', 'success');
    } catch {
      this.notifications.error('Failed to log symptom');
    }
  }

  cancelSymptomAdd(): void {
    this.showAddSymptom.set(false);
    this.pendingSymptomName.set(null);
    this.newSymptomName.set('');
    this.newSymptomSeverity.set('mild');
    this.newSymptomTime.set('morning');
    this.newSymptomTrigger.set('');
  }

  async deleteHealthLogEntry(id: string): Promise<void> {
    try {
      await this.catService.deleteHealthLogEntry(id);
      this.healthLogEntries.update(entries => entries.filter(e => e.id !== id));
    } catch {
      this.notifications.error('Failed to delete');
    }
  }

  // ============================
  // Phase 5B: Custom Meal Builder
  // ============================

  openMealBuilder(type: CustomMealType = 'meal', preFillText?: string): void {
    this.showMealBuilder.set(true);
    this.mealBuilderType.set(type);
    this.mealConversation.set([]);
    this.mealBuilderIngredients.set([]);
    this.mealBuilderConfidence.set(0);
    this.mealBuilderStatus.set('chatting');
    this.mealBuilderResult.set(null);
    this.mealBuilderName.set('');
    this.mealBuilderCategory.set('anytime');
    this.mealBuilderIcon.set('');
    this.editingMealId.set(null);
    // Reset photo state
    this.mealBuilderPhotoMode.set(false);
    this.mealBuilderPhotoPreview.set(null);
    this.mealBuilderPhotoIdentification.set(null);
    this.mealBuilderPhotoAnalyzing.set(false);
    this.mealBuilderQuickReplies.set([]);

    // If preFillText provided, start conversation immediately; otherwise show start screen
    if (preFillText) {
      this.sendMealBuilderMessage(preFillText);
    }
    // Otherwise, the start screen with photo/text options will show
  }

  openMealBuilderForEdit(meal: CustomMeal): void {
    this.showMealBuilder.set(true);
    this.mealBuilderType.set(meal.meal_type);
    this.editingMealId.set(meal.id);
    this.mealBuilderName.set(meal.name);
    this.mealBuilderCategory.set(meal.category);
    this.mealBuilderIcon.set(meal.icon || '');
    this.mealBuilderStatus.set('chatting');
    this.mealBuilderResult.set(null);
    this.mealBuilderQuickReplies.set([]);

    // Restore photo state if meal had a photo
    this.mealBuilderPhotoMode.set(!!meal.photo_url);
    this.mealBuilderPhotoPreview.set(meal.photo_url || null);
    this.mealBuilderPhotoIdentification.set(null);
    this.mealBuilderPhotoAnalyzing.set(false);

    // Restore previous conversation
    const prevConv = meal.ai_conversation as ConversationMessage[] || [];
    this.mealConversation.set(prevConv);

    if (meal.ingredients?.length) {
      this.mealBuilderIngredients.set(meal.ingredients);
      this.mealBuilderConfidence.set(meal.confidence || 0);
    }
  }

  closeMealBuilder(): void {
    this.showMealBuilder.set(false);
    this.mealConversation.set([]);
    this.mealBuilderPhotoMode.set(false);
    this.mealBuilderPhotoPreview.set(null);
    this.mealBuilderPhotoIdentification.set(null);
    this.mealBuilderPhotoAnalyzing.set(false);
    this.mealBuilderQuickReplies.set([]);
  }

  async sendMealBuilderMessage(text?: string): Promise<void> {
    const msg = text || this.mealBuilderInput().trim();
    if (!msg) return;
    this.mealBuilderInput.set('');
    this.mealBuilderQuickReplies.set([]); // Clear quick replies on new message

    // Add user message
    this.mealConversation.update(c => [...c, { role: 'user' as const, content: msg }]);
    this.mealBuilderLoading.set(true);
    this.shouldScrollToBottom = true;

    try {
      let response: any;

      if (this.mealBuilderPhotoMode()) {
        // Photo mode: use two-stage AI (Claude Sonnet 4.5 for conversation)
        response = await this.catService.continuePhotoMealConversation(
          this.mealConversation(),
          this.mealBuilderType(),
          'continue',
          undefined, // photo only sent in initial call
          undefined, // identification only sent in initial call
        );
      } else {
        // Text mode: use Gemini Flash
        response = await this.catService.continueCustomMealConversation(
          this.mealConversation(),
          this.mealBuilderType(),
          'continue',
        );
      }

      // Add assistant response
      const assistantMsg = response.message || 'Something went wrong. Please try again.';
      this.mealConversation.update(c => [...c, { role: 'assistant' as const, content: assistantMsg }]);
      this.shouldScrollToBottom = true;

      // Update quick replies from AI
      if (response.quick_replies?.length) {
        this.mealBuilderQuickReplies.set(response.quick_replies);
      }

      // Update ingredients and confidence
      if (response.ingredients_so_far?.length) {
        this.mealBuilderIngredients.set(response.ingredients_so_far);
      }
      if (response.ingredients?.length) {
        this.mealBuilderIngredients.set(response.ingredients);
      }
      if (response.estimated_confidence) {
        this.mealBuilderConfidence.set(response.estimated_confidence);
      }
      if (response.confidence) {
        this.mealBuilderConfidence.set(response.confidence);
      }

      // Check status
      if (response.status === 'ready' || response.status === 'finalized') {
        this.mealBuilderStatus.set(response.status);
        this.mealBuilderResult.set(response);
        if (response.name_suggestion) this.mealBuilderName.set(response.name_suggestion);
        if (response.category_suggestion) this.mealBuilderCategory.set(response.category_suggestion);
        if (response.icon_suggestion) this.mealBuilderIcon.set(response.icon_suggestion);
      }
    } catch (err) {
      this.mealConversation.update(c => [...c, {
        role: 'assistant' as const,
        content: 'Sorry, there was an error. Please try again.',
      }]);
      console.error('[MealBuilder] Error:', err);
    } finally {
      this.mealBuilderLoading.set(false);
    }
  }

  async finalizeMealBuilder(): Promise<void> {
    this.mealBuilderLoading.set(true);
    try {
      let response: any;
      const finalConversation = [...this.mealConversation(), { role: 'user', content: 'Finalize and save this meal.' }];

      if (this.mealBuilderPhotoMode()) {
        response = await this.catService.continuePhotoMealConversation(
          finalConversation,
          this.mealBuilderType(),
          'finalize',
        );
      } else {
        response = await this.catService.continueCustomMealConversation(
          finalConversation,
          this.mealBuilderType(),
          'finalize',
        );
      }

      if (response.status === 'finalized' || response.status === 'ready') {
        this.mealBuilderResult.set(response);
        this.mealBuilderStatus.set('finalized');
        if (response.ingredients?.length) this.mealBuilderIngredients.set(response.ingredients);
        if (response.confidence) this.mealBuilderConfidence.set(response.confidence);
        if (response.name_suggestion) this.mealBuilderName.set(response.name_suggestion);
        if (response.category_suggestion) this.mealBuilderCategory.set(response.category_suggestion);
        if (response.icon_suggestion) this.mealBuilderIcon.set(response.icon_suggestion);
      }
    } catch (err) {
      console.error('[MealBuilder] Finalize error:', err);
      this.notifications.error('Failed to finalize meal');
    } finally {
      this.mealBuilderLoading.set(false);
    }
  }

  async saveCustomMeal(): Promise<void> {
    const result = this.mealBuilderResult();
    if (!result) return;

    try {
      const ingredients = result.ingredients || this.mealBuilderIngredients();
      const total = result.total || {
        calories: ingredients.reduce((s: number, i: any) => s + (i.calories || 0), 0),
        protein: ingredients.reduce((s: number, i: any) => s + (i.protein_g || i.protein || 0), 0),
        carbs: ingredients.reduce((s: number, i: any) => s + (i.carbs_g || i.carbs || 0), 0),
        fat: ingredients.reduce((s: number, i: any) => s + (i.fat_g || i.fat || 0), 0),
        fiber: ingredients.reduce((s: number, i: any) => s + (i.fiber_g || i.fiber || 0), 0),
      };

      // Compute extended nutrition totals from ingredients
      const sumField = (field: string) => {
        const val = ingredients.reduce((s: number, i: any) => s + (i[field] || 0), 0);
        return val > 0 ? Math.round(val * 10) / 10 : undefined;
      };
      const extNutrition = {
        totalSugar: total.sugar_g ?? sumField('sugar_g'),
        totalSodium: total.sodium_mg ?? sumField('sodium_mg'),
        totalIron: total.iron_mg ?? sumField('iron_mg'),
        totalCalcium: total.calcium_mg ?? sumField('calcium_mg'),
        totalVitaminA: total.vitamin_a_mcg ?? sumField('vitamin_a_mcg'),
        totalVitaminC: total.vitamin_c_mg ?? sumField('vitamin_c_mg'),
        totalVitaminD: total.vitamin_d_mcg ?? sumField('vitamin_d_mcg'),
        totalVitaminB12: total.vitamin_b12_mcg ?? sumField('vitamin_b12_mcg'),
        totalPotassium: total.potassium_mg ?? sumField('potassium_mg'),
        totalCholesterol: total.cholesterol_mg ?? sumField('cholesterol_mg'),
        totalSaturatedFat: total.saturated_fat_g ?? sumField('saturated_fat_g'),
        totalTransFat: total.trans_fat_g ?? sumField('trans_fat_g'),
      };

      // Extract linked supplements from AI response
      const linkedSupplements: string[] = result.linked_supplements || [];

      // Photo data
      const photoUrl = this.mealBuilderPhotoPreview() || undefined;
      const identification = this.mealBuilderPhotoIdentification();
      const photoTags: string[] = identification?.items?.map((i: any) => i.name?.toLowerCase()).filter(Boolean) || [];

      if (this.editingMealId()) {
        await this.catService.updateCustomMeal(this.editingMealId()!, {
          name: this.mealBuilderName(),
          category: this.mealBuilderCategory(),
          icon: this.mealBuilderIcon(),
          ingredients,
          total_calories: total.calories,
          total_protein_g: total.protein,
          total_carbs_g: total.carbs,
          total_fat_g: total.fat,
          total_fiber_g: total.fiber,
          total_sugar_g: extNutrition.totalSugar,
          total_sodium_mg: extNutrition.totalSodium,
          total_iron_mg: extNutrition.totalIron,
          total_calcium_mg: extNutrition.totalCalcium,
          total_vitamin_a_mcg: extNutrition.totalVitaminA,
          total_vitamin_c_mg: extNutrition.totalVitaminC,
          total_vitamin_d_mcg: extNutrition.totalVitaminD,
          total_vitamin_b12_mcg: extNutrition.totalVitaminB12,
          total_potassium_mg: extNutrition.totalPotassium,
          total_cholesterol_mg: extNutrition.totalCholesterol,
          total_saturated_fat_g: extNutrition.totalSaturatedFat,
          total_trans_fat_g: extNutrition.totalTransFat,
          ...(photoUrl ? { photo_url: photoUrl } : {}),
          ...(photoTags.length ? { photo_tags: photoTags } : {}),
          confidence: this.mealBuilderConfidence(),
          ai_conversation: this.mealConversation(),
          linked_supplements: linkedSupplements,
        });
        this.notifications.show('Custom meal updated!', 'success');
      } else {
        await this.catService.createCustomMeal({
          name: this.mealBuilderName(),
          mealType: this.mealBuilderType(),
          category: this.mealBuilderCategory(),
          icon: this.mealBuilderIcon(),
          ingredients,
          totalCalories: total.calories,
          totalProtein: total.protein,
          totalCarbs: total.carbs,
          totalFat: total.fat,
          totalFiber: total.fiber,
          ...extNutrition,
          photoUrl,
          photoTags: photoTags.length ? photoTags : undefined,
          confidence: this.mealBuilderConfidence(),
          aiConversation: this.mealConversation(),
          linkedSupplements,
        });
        this.notifications.show('Custom meal saved!', 'success');
      }

      // Refresh custom meals list
      this.customMeals.set(await this.catService.getCustomMeals());
      this.closeMealBuilder();
    } catch (err: any) {
      this.notifications.error(err.message || 'Failed to save');
    }
  }

  keepEditingMeal(): void {
    this.mealBuilderStatus.set('chatting');
  }

  // ============================
  // Phase 5B+: Photo Meal Builder Methods
  // ============================

  async onMealBuilderPhotoSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;
    const file = input.files[0];
    input.value = ''; // Reset for next selection

    try {
      // Convert and compress
      const dataUrl = await this.fileToDataUrl(file);
      const compressedBlob = await this.cameraService.compressImage(dataUrl, 800, 0.85);
      const compressedDataUrl = await this.blobToDataUrl(compressedBlob);

      this.mealBuilderPhotoMode.set(true);
      this.mealBuilderPhotoPreview.set(compressedDataUrl);
      this.mealBuilderPhotoAnalyzing.set(true);

      // Stage 1: Gemini Flash identifies the food
      const identificationResult = await this.catService.recognizeFoodPhoto(compressedDataUrl, 'meal builder photo');
      this.mealBuilderPhotoIdentification.set(identificationResult);
      this.mealBuilderPhotoAnalyzing.set(false);

      // Extract photo_base64 (strip the data:image/...;base64, prefix)
      const base64 = compressedDataUrl.split(',')[1] || compressedDataUrl;

      // Stage 2: Start conversation with Claude Sonnet 4.5
      const identifiedItems = identificationResult?.items?.map((i: any) => i.food_name || i.name).join(', ') || 'food items';
      const initialMsg = `I just took a photo of my meal. It contains: ${identifiedItems}`;
      this.mealConversation.set([{ role: 'user' as const, content: initialMsg }]);
      this.mealBuilderLoading.set(true);

      const response = await this.catService.continuePhotoMealConversation(
        this.mealConversation(),
        this.mealBuilderType(),
        'continue',
        base64,
        identificationResult,
      );

      // Add assistant response
      const assistantMsg = response.message || 'I can see your meal! Let me analyze it.';
      this.mealConversation.update(c => [...c, { role: 'assistant' as const, content: assistantMsg }]);
      this.shouldScrollToBottom = true;

      // Update quick replies
      if (response.quick_replies?.length) {
        this.mealBuilderQuickReplies.set(response.quick_replies);
      }

      // Update ingredients and confidence
      if (response.ingredients_so_far?.length) {
        this.mealBuilderIngredients.set(response.ingredients_so_far);
      }
      if (response.ingredients?.length) {
        this.mealBuilderIngredients.set(response.ingredients);
      }
      if (response.estimated_confidence) {
        this.mealBuilderConfidence.set(response.estimated_confidence);
      }
      if (response.confidence) {
        this.mealBuilderConfidence.set(response.confidence);
      }

      // Check if AI immediately finalized
      if (response.status === 'ready' || response.status === 'finalized') {
        this.mealBuilderStatus.set(response.status);
        this.mealBuilderResult.set(response);
        if (response.name_suggestion) this.mealBuilderName.set(response.name_suggestion);
        if (response.category_suggestion) this.mealBuilderCategory.set(response.category_suggestion);
        if (response.icon_suggestion) this.mealBuilderIcon.set(response.icon_suggestion);
      }
    } catch (err) {
      console.error('[MealBuilder Photo] Error:', err);
      this.notifications.error('Failed to analyze photo');
      this.mealBuilderPhotoAnalyzing.set(false);
      this.mealBuilderPhotoMode.set(false);
      this.mealBuilderPhotoPreview.set(null);
    } finally {
      this.mealBuilderLoading.set(false);
    }
  }

  getMealBuilderTotalCalories(): number {
    return Math.round(
      this.mealBuilderIngredients().reduce((s, i: any) => s + (i.calories || 0), 0)
    );
  }

  getMealBuilderTotalProtein(): number {
    return Math.round(
      this.mealBuilderIngredients().reduce((s, i: any) => s + (i.protein_g || i.protein || 0), 0)
    );
  }

  // ============================
  // Phase 5B+: Meal Detail Extended Nutrition
  // ============================

  hasExtendedNutrition(meal: CustomMeal): boolean {
    return !!(
      meal.total_sugar_g || meal.total_sodium_mg || meal.total_iron_mg ||
      meal.total_calcium_mg || meal.total_vitamin_a_mcg || meal.total_vitamin_c_mg ||
      meal.total_vitamin_d_mcg || meal.total_vitamin_b12_mcg || meal.total_potassium_mg ||
      meal.total_cholesterol_mg || meal.total_saturated_fat_g || meal.total_trans_fat_g
    );
  }

  getExtendedNutrients(meal: CustomMeal): { key: string; label: string; value: number | null; unit: string; dvPercent: number; level: 'low' | 'moderate' | 'high' }[] {
    // Daily Values based on a 2000-calorie diet (FDA reference)
    const nutrients = [
      { key: 'sugar', label: 'Sugar', value: meal.total_sugar_g, unit: 'g', dv: 50 },
      { key: 'sodium', label: 'Sodium', value: meal.total_sodium_mg, unit: 'mg', dv: 2300 },
      { key: 'iron', label: 'Iron', value: meal.total_iron_mg, unit: 'mg', dv: 18 },
      { key: 'calcium', label: 'Calcium', value: meal.total_calcium_mg, unit: 'mg', dv: 1300 },
      { key: 'vitA', label: 'Vitamin A', value: meal.total_vitamin_a_mcg, unit: 'mcg', dv: 900 },
      { key: 'vitC', label: 'Vitamin C', value: meal.total_vitamin_c_mg, unit: 'mg', dv: 90 },
      { key: 'vitD', label: 'Vitamin D', value: meal.total_vitamin_d_mcg, unit: 'mcg', dv: 20 },
      { key: 'vitB12', label: 'Vitamin B12', value: meal.total_vitamin_b12_mcg, unit: 'mcg', dv: 2.4 },
      { key: 'potassium', label: 'Potassium', value: meal.total_potassium_mg, unit: 'mg', dv: 4700 },
      { key: 'cholesterol', label: 'Cholesterol', value: meal.total_cholesterol_mg, unit: 'mg', dv: 300 },
      { key: 'satFat', label: 'Saturated Fat', value: meal.total_saturated_fat_g, unit: 'g', dv: 20 },
      { key: 'transFat', label: 'Trans Fat', value: meal.total_trans_fat_g, unit: 'g', dv: 2 },
    ];

    return nutrients
      .filter(n => n.value !== null && n.value !== undefined && n.value > 0)
      .map(n => {
        const dvPercent = Math.round(((n.value || 0) / n.dv) * 100);
        let level: 'low' | 'moderate' | 'high' = 'low';
        // Flag high values for concerning nutrients
        if (['sodium', 'sugar', 'cholesterol', 'satFat', 'transFat'].includes(n.key)) {
          if (dvPercent >= 40) level = 'high';
          else if (dvPercent >= 20) level = 'moderate';
        }
        // Trans fat: any amount > 0.5g is concerning
        if (n.key === 'transFat' && (n.value || 0) > 0.5) level = 'high';
        return {
          key: n.key,
          label: n.label,
          value: n.value,
          unit: n.unit,
          dvPercent,
          level,
        };
      });
  }

  // ============================
  // Phase 5B: Meal Detail View
  // ============================

  openMealDetail(meal: CustomMeal): void {
    this.viewingMeal.set(meal);
  }

  closeMealDetail(): void {
    this.viewingMeal.set(null);
  }

  async deleteCustomMeal(meal: CustomMeal): Promise<void> {
    if (!confirm(`Delete "${meal.name}"? This cannot be undone.`)) return;
    try {
      await this.catService.deactivateCustomMeal(meal.id);
      this.customMeals.set(await this.catService.getCustomMeals());
      this.viewingMeal.set(null);
      this.notifications.show('Custom meal removed', 'success');
    } catch {
      this.notifications.error('Failed to delete');
    }
  }

  // ============================
  // Phase 5B: Photo Food Recognition
  // ============================

  async onPhotoSelected(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (!input.files?.length) return;
    const file = input.files[0];
    input.value = ''; // Reset for next selection

    try {
      // Convert to data URL and compress
      const dataUrl = await this.fileToDataUrl(file);
      const compressedBlob = await this.cameraService.compressImage(dataUrl, 800, 0.85);
      // Convert Blob back to data URL for preview and API call
      const compressedDataUrl = await this.blobToDataUrl(compressedBlob);

      this.photoPreview.set(compressedDataUrl);
      this.photoRecognizing.set(true);
      this.photoResult.set(null);
      this.photoMatchedMeal.set(null);

      const result = await this.catService.recognizeFoodPhoto(compressedDataUrl);

      // Try to match against saved custom meals using photo_tags
      if (result?.items?.length) {
        try {
          const matchedItems = result.items.map((i: any) => ({ name: i.food_name || i.name || '' }));
          const match = await this.catService.matchPhotoToCustomMeals(matchedItems);
          if (match) {
            this.photoMatchedMeal.set(match);
          }
        } catch (matchErr) {
          console.warn('[PhotoMatch] Error:', matchErr);
        }
      }

      this.photoResult.set(result);
    } catch (err) {
      console.error('[PhotoRecognition] Error:', err);
      this.notifications.error('Failed to analyze photo');
      this.photoPreview.set(null);
    } finally {
      this.photoRecognizing.set(false);
    }
  }

  async savePhotoResults(): Promise<void> {
    const result = this.photoResult();
    if (!result) return;

    const profileId = this.catService['getProfileId']();
    if (!profileId) return;

    const date = this.selectedDate();

    try {
      // Save food items
      for (const item of result.items || []) {
        await this.catService.addFoodEntry({
          profile_id: profileId,
          entry_date: date,
          meal_slot: (item.meal_slot_guess || result.meal_slot_guess || 'snack') as MealSlot,
          food_name: item.food_name,
          quantity: item.quantity || undefined,
          calories: item.calories || undefined,
          protein_g: item.protein_g || undefined,
          carbs_g: item.carbs_g || undefined,
          fat_g: item.fat_g || undefined,
          fiber_g: item.fiber_g || undefined,
          source: 'photo',
          confidence: item.confidence || undefined,
        });
      }

      // Save drinks
      for (const drink of result.drinks_visible || []) {
        await this.catService.addDrinkEntry({
          profile_id: profileId,
          entry_date: date,
          drink_type: drink.drink_type || 'other',
          drink_name: drink.drink_name,
          quantity_ml: drink.quantity_ml || undefined,
          quantity_count: drink.quantity_count || 1,
          quantity_unit: drink.quantity_unit || 'glass',
          source: 'quick_log',
        });
      }

      // Refresh data
      this.foodEntries.set(await this.catService.getFoodEntries(date));
      this.drinkEntries.set(await this.catService.getDrinkEntries(date));
      this.invalidateCategoryTabs();

      this.photoResult.set(null);
      this.photoPreview.set(null);
      this.notifications.show('Photo items saved!', 'success');
    } catch (err) {
      this.notifications.error('Failed to save photo items');
    }
  }

  discardPhotoResults(): void {
    this.photoResult.set(null);
    this.photoPreview.set(null);
  }

  private fileToDataUrl(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }

  private blobToDataUrl(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  // ============================
  // Phase 5B: Pattern Detection
  // ============================

  private async checkPatterns(): Promise<void> {
    try {
      const pattern = await this.catService.checkForRepeatingPatterns();
      this.patternSuggestion.set(pattern);
    } catch { /* non-critical */ }
  }

  async dismissPattern(): Promise<void> {
    const pattern = this.patternSuggestion();
    if (!pattern) return;
    await this.catService.dismissPatternSuggestion(pattern.signature);
    this.patternSuggestion.set(null);
  }

  savePatternAsMeal(): void {
    const pattern = this.patternSuggestion();
    if (!pattern) return;
    const prefill = `I usually have: ${pattern.items.join(', ')} for ${pattern.slot}`;
    this.patternSuggestion.set(null);
    this.openMealBuilder('meal', prefill);
  }

  // ============================
  // Phase 5B: Samsung Health Exercise
  // ============================

  private async loadSamsungExercises(): Promise<void> {
    try {
      const exercises = await this.catService.getSamsungExercises(this.selectedDate());
      this.samsungExercises.set(exercises);

      // Check which are already added to diary
      const diaryExercises = this.exerciseEntries();
      const addedIds = new Set<string>();
      for (const ex of diaryExercises) {
        if (ex.samsung_exercise_id) addedIds.add(ex.samsung_exercise_id);
      }
      this.addedSamsungIds.set(addedIds);
    } catch { /* non-critical */ }
  }

  async addSamsungExerciseToDiary(exercise: any): Promise<void> {
    const profileId = this.catService['getProfileId']();
    if (!profileId) return;

    try {
      await this.catService.addExerciseEntry({
        profile_id: profileId,
        entry_date: this.selectedDate(),
        exercise_type: exercise.exercise_type_name || exercise.exercise_type || 'other',
        exercise_name: exercise.exercise_type_name || null,
        duration_minutes: exercise.duration_minutes || (exercise.duration_ms ? Math.round(exercise.duration_ms / 60000) : null),
        intensity: this.inferSamsungIntensity(exercise),
        calories_burned: exercise.calorie || exercise.calories_burned || null,
        source: 'samsung_health',
        samsung_exercise_id: exercise.id,
      });

      this.exerciseEntries.set(await this.catService.getExerciseEntries(this.selectedDate()));
      this.addedSamsungIds.update(ids => { const n = new Set(ids); n.add(exercise.id); return n; });
      this.notifications.show('Exercise added from Samsung Health', 'success');
    } catch {
      this.notifications.error('Failed to add exercise');
    }
  }

  private inferSamsungIntensity(exercise: any): Intensity {
    const hr = exercise.mean_heart_rate || 0;
    if (hr > 140) return 'intense';
    if (hr > 100) return 'moderate';
    const cal = exercise.calorie || exercise.calories_burned || 0;
    const dur = exercise.duration_minutes || (exercise.duration_ms ? exercise.duration_ms / 60000 : 30);
    const calPerMin = dur > 0 ? cal / dur : 0;
    if (calPerMin > 8) return 'intense';
    if (calPerMin > 4) return 'moderate';
    return 'light';
  }

  formatSamsungTime(time: string): string {
    if (!time) return '';
    try {
      const d = new Date(time);
      const h = d.getHours();
      const m = d.getMinutes();
      const ampm = h >= 12 ? 'PM' : 'AM';
      const h12 = h % 12 || 12;
      return `${h12}:${m.toString().padStart(2, '0')} ${ampm}`;
    } catch { return ''; }
  }

  // ============================
  // Helper Methods
  // ============================

  formatTime(time: string): string {
    if (!time) return '';
    const [h, m] = time.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${h12}:${m.toString().padStart(2, '0')} ${ampm}`;
  }

  getEntryThumbnail(entry: DiaryEntry): string | null {
    const ed = entry.extracted_data as any;
    return ed?._photo_thumbnail || null;
  }

  toggleFullImage(entryId: string): void {
    this.expandedImageId.update(id => id === entryId ? null : entryId);
  }

  isStuckProcessing(entry: DiaryEntry): boolean {
    if (entry.extraction_status !== 'pending' && entry.extraction_status !== 'processing') return false;
    const created = new Date(entry.created_at).getTime();
    return Date.now() - created > 2 * 60 * 1000;
  }

  // ============================
  // Glucose correlation helpers
  // ============================
  private async loadGlucoseCorrelations(date: string): Promise<void> {
    try {
      const correlations = await this.cgmService.getMealCorrelations(date, date);
      const map = new Map<string, MealCorrelation>();
      for (const c of correlations) {
        if (c.food_entry_id) map.set(c.food_entry_id, c);
      }
      this.glucoseCorrelations.set(map);
    } catch {
      // non-fatal — CGM data may not exist
    }
  }

  getGlucoseCorrelation(foodId: string): MealCorrelation | undefined {
    return this.glucoseCorrelations().get(foodId);
  }

  getGlucoseBadgeColor(rise: number): string {
    if (rise < 30) return '#16a34a';
    if (rise < 50) return '#22c55e';
    if (rise < 80) return '#eab308';
    if (rise < 120) return '#f97316';
    return '#ef4444';
  }
}
