import { Component, OnInit, OnDestroy, signal, computed, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Chart, registerables } from 'chart.js';
import { ChecklistService } from '../../core/services/checklist.service';
import { TreatmentService } from '../../core/services/treatment.service';
import { NotificationService } from '../../core/services/notification.service';
import { todayIST } from '../../shared/utils/date.utils';
import {
  ChecklistItem,
  ChecklistAdherence,
  ChecklistCategory,
  TimeSlot,
  TIME_SLOTS,
  CATEGORY_ICONS,
  TimeSlotConfig,
} from '../../core/models/checklist.model';

Chart.register(...registerables);

interface NewItemForm {
  title: string;
  category: ChecklistCategory;
  suggestedTime: string;
  description: string;
}

interface EditItemForm {
  title: string;
  description: string;
  time_slot: TimeSlot;
  suggested_time: string;
  category: ChecklistCategory;
}

interface CategoryRow {
  key: string;
  label: string;
  icon: string;
  totalKey: string;
  completedKey: string;
}

@Component({
  selector: 'app-checklist',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="max-w-4xl mx-auto animate-fade-in">

      <!-- =============================== -->
      <!-- A) HEADER SECTION               -->
      <!-- =============================== -->
      <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
        <div>
          <h1 class="text-xl font-bold text-gray-900">Daily Action Checklist</h1>
          <p class="text-sm text-gray-500 mt-0.5">Stay on track with your treatment plan</p>
        </div>

        <!-- Date selector + score + streak -->
        <div class="flex items-center gap-3">
          <!-- Date nav -->
          <div class="flex items-center gap-1 bg-white border border-gray-200 rounded-xl px-2 py-1.5 shadow-sm">
            <button (click)="changeDate(-1)" class="p-1 hover:bg-gray-100 rounded-lg transition-colors" [disabled]="!canGoBack()">
              <svg class="w-4 h-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15 19l-7-7 7-7"/></svg>
            </button>
            <span class="text-sm font-medium text-gray-700 px-2 min-w-[100px] text-center">
              @if (isToday()) {
                Today
              } @else {
                {{ formatDateLabel(selectedDate()) }}
              }
            </span>
            <button (click)="changeDate(1)" class="p-1 hover:bg-gray-100 rounded-lg transition-colors" [disabled]="isToday()">
              <svg class="w-4 h-4 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7"/></svg>
            </button>
          </div>

          <!-- Score ring -->
          @if (totalItems() > 0) {
            <div class="relative w-12 h-12 shrink-0">
              <svg class="w-12 h-12 -rotate-90" viewBox="0 0 48 48">
                <circle cx="24" cy="24" r="20" fill="none" stroke="#e5e7eb" stroke-width="3"/>
                <circle cx="24" cy="24" r="20" fill="none" [attr.stroke]="adherencePct() >= 80 ? '#22c55e' : adherencePct() >= 50 ? '#eab308' : '#ef4444'" stroke-width="3" stroke-linecap="round" [attr.stroke-dasharray]="scoreRingDash()" stroke-dashoffset="0"/>
              </svg>
              <div class="absolute inset-0 flex items-center justify-center">
                <span class="text-[10px] font-bold text-gray-700">{{ completedItems() }}/{{ totalItems() }}</span>
              </div>
            </div>
          }

          <!-- Streak badge -->
          @if (streakDays() > 0) {
            <div class="bg-amber-50 border border-amber-200 rounded-xl px-3 py-1.5 flex items-center gap-1.5 shrink-0">
              <span class="text-base">&#x1F525;</span>
              <span class="text-xs font-semibold text-amber-700">{{ streakDays() }} day streak</span>
            </div>
          }
        </div>
      </div>

      <!-- Loading -->
      @if (loading()) {
        <div class="flex items-center justify-center py-20">
          <div class="w-8 h-8 border-3 border-primary-200 border-t-primary-600 rounded-full animate-spin"></div>
        </div>
      } @else {

        <!-- Empty state: no items -->
        @if (totalItems() === 0 && !generating()) {
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-10 text-center">
            <div class="w-16 h-16 bg-primary-50 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <span class="text-3xl">&#x1F4CB;</span>
            </div>
            <h2 class="text-lg font-semibold text-gray-900 mb-2">No checklist yet</h2>
            <p class="text-sm text-gray-500 mb-4">Generate your daily action checklist from your treatment plan, or add custom items manually.</p>

            <!-- Primary: Generate from Treatment Plan -->
            <button (click)="regenerateChecklist()" class="btn-primary mx-auto mb-4" [disabled]="generating()">
              @if (generating()) {
                <div class="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                Generating...
              } @else {
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M13 10V3L4 14h7v7l9-11h-7z"/></svg>
                Generate from Treatment Plan
              }
            </button>

            <!-- Helpful links -->
            <div class="border-t border-gray-100 pt-4 mt-2">
              <p class="text-xs text-gray-400 mb-3">Or set up your health data first:</p>
              <div class="flex flex-wrap justify-center gap-2">
                <button (click)="router.navigate(['/treatment'])" class="text-xs px-3 py-1.5 bg-purple-50 text-purple-600 rounded-lg hover:bg-purple-100 transition-colors font-medium">
                  &#x1F4CA; Get Treatment Plan
                </button>
                <button (click)="router.navigate(['/medications'])" class="text-xs px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 transition-colors font-medium">
                  &#x1F48A; Add Medications
                </button>
                <button (click)="router.navigate(['/my-routine'])" class="text-xs px-3 py-1.5 bg-emerald-50 text-emerald-600 rounded-lg hover:bg-emerald-100 transition-colors font-medium">
                  &#x1F504; Set Up Routine
                </button>
              </div>
            </div>
          </div>
        }

        <!-- Generating state -->
        @if (generating()) {
          <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-10 text-center">
            <div class="w-12 h-12 border-3 border-primary-200 border-t-primary-600 rounded-full animate-spin mx-auto mb-4"></div>
            <h2 class="text-lg font-semibold text-gray-900 mb-2">Generating your checklist...</h2>
            <p class="text-sm text-gray-500">Analyzing your treatment plan and creating daily action items</p>
          </div>
        }

        <!-- =============================== -->
        <!-- B) TIME-SLOTTED CHECKLIST       -->
        <!-- =============================== -->
        @if (totalItems() > 0) {

          <!-- Past date read-only banner -->
          @if (!isToday() && !canEdit()) {
            <div class="bg-gray-50 border border-gray-200 rounded-xl p-3 mb-4 flex items-center gap-2">
              <svg class="w-4 h-4 text-gray-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
              <span class="text-xs text-gray-500">This date is read-only. You can only edit the last 2 days.</span>
            </div>
          }

          <div class="space-y-4 mb-8">
            @for (slot of timeSlots; track slot.key) {
              @if (getSlotItems(slot.key).length > 0) {
                <div class="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                  <!-- Slot header -->
                  <button
                    (click)="toggleSlotExpanded(slot.key)"
                    class="w-full flex items-center justify-between px-5 py-3.5 transition-colors hover:bg-gray-50"
                    [class]="getSlotHeaderClass(slot.key)"
                  >
                    <div class="flex items-center gap-3">
                      <span class="text-lg">{{ slot.icon }}</span>
                      <div class="text-left">
                        <span class="text-sm font-semibold text-gray-800">{{ slot.label }}</span>
                        <span class="text-xs text-gray-400 ml-2">{{ slot.timeRange }}</span>
                      </div>
                    </div>
                    <div class="flex items-center gap-3">
                      <span class="text-xs font-medium px-2.5 py-1 rounded-full"
                        [class]="getSlotCountClass(slot.key)">
                        {{ getSlotCompleted(slot.key) }}/{{ getSlotItems(slot.key).length }}
                      </span>
                      <svg class="w-4 h-4 text-gray-400 transition-transform" [class.rotate-180]="isSlotExpanded(slot.key)" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
                    </div>
                  </button>

                  <!-- Items list -->
                  @if (isSlotExpanded(slot.key)) {
                    <div class="border-t border-gray-50">
                      @for (item of getSlotItems(slot.key); track item.id) {
                        <div
                          class="flex items-start gap-3 px-5 py-3 border-b border-gray-50 last:border-b-0 transition-all duration-200"
                          [class.bg-green-50]="isItemChecked(item.id)"
                          [class.bg-white]="!isItemChecked(item.id)"
                        >
                          <!-- Checkbox -->
                          <button
                            (click)="onToggle(item.id)"
                            class="mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center shrink-0 transition-all duration-200"
                            [class]="isItemChecked(item.id) ? 'bg-green-500 border-green-500' : 'border-gray-300 hover:border-green-400'"
                            [disabled]="!canEdit() && !isToday()"
                          >
                            @if (isItemChecked(item.id)) {
                              <svg class="w-3.5 h-3.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3"><path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/></svg>
                            }
                          </button>

                          <!-- Content -->
                          <div class="flex-1 min-w-0">
                            <div class="flex items-center gap-2">
                              <span class="text-sm">{{ item.icon || getDefaultIcon(item.category) }}</span>
                              <span class="text-sm font-medium transition-all duration-200"
                                [class]="isItemChecked(item.id) ? 'text-gray-400 line-through' : 'text-gray-800'">
                                {{ item.title }}
                              </span>
                              @if (item.suggested_time) {
                                <span class="text-[11px] text-gray-300 shrink-0">{{ formatSuggestedTime(item.suggested_time) }}</span>
                              }
                            </div>
                            @if (item.description) {
                              <p class="text-xs text-gray-400 mt-0.5 truncate"
                                [class.line-through]="isItemChecked(item.id)"
                                (click)="toggleDescription(item.id)"
                                [class.whitespace-normal]="expandedDescriptions.has(item.id)"
                                [class.truncate]="!expandedDescriptions.has(item.id)">
                                {{ item.description }}
                              </p>
                            }
                            <!-- Note UI (show after checking) -->
                            @if (isItemChecked(item.id)) {
                              @if (notingItemId() === item.id) {
                                <div class="flex items-center gap-1.5 mt-1">
                                  <input
                                    type="text"
                                    [(ngModel)]="noteText"
                                    placeholder="Quick note (optional)"
                                    class="flex-1 text-xs border border-gray-200 rounded-lg px-2 py-1 focus:outline-none focus:ring-1 focus:ring-primary-400"
                                    (keydown)="$any($event).key === 'Enter' && saveNote(item.id)"
                                  />
                                  <button (click)="saveNote(item.id)" class="text-xs text-primary-600 hover:text-primary-700 px-1">Save</button>
                                  <button (click)="notingItemId.set(null)" class="text-xs text-gray-400 hover:text-gray-600 px-1">&#x2715;</button>
                                </div>
                              } @else if (!getItemNote(item.id)) {
                                <button (click)="startNote(item.id)" class="text-[10px] text-gray-300 hover:text-primary-500 mt-0.5 transition-colors">+ Add note</button>
                              } @else {
                                <p class="text-[10px] text-gray-400 italic mt-0.5">&#x1F4DD; {{ getItemNote(item.id) }}</p>
                              }
                            }
                          </div>
                        </div>
                      }

                      <!-- Add item link -->
                      @if (isToday()) {
                        @if (addingToSlot() !== slot.key) {
                          <button (click)="startAddItem(slot.key)" class="w-full px-5 py-2.5 text-xs text-primary-500 hover:text-primary-600 hover:bg-primary-50 transition-colors text-left flex items-center gap-1.5">
                            <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/></svg>
                            Add item
                          </button>
                        } @else {
                          <!-- Inline add form -->
                          <div class="px-5 py-3 bg-gray-50 border-t border-gray-100">
                            <div class="space-y-2">
                              <input
                                type="text"
                                [(ngModel)]="newItemForm.title"
                                placeholder="What needs to be done?"
                                class="w-full text-sm border border-gray-200 rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
                                (keydown)="$any($event).key === 'Enter' && newItemForm.title.trim() && saveNewItem(slot.key)"
                              />
                              <div class="flex items-center gap-2">
                                <select [(ngModel)]="newItemForm.category" class="text-xs border border-gray-200 rounded-lg px-2 py-1.5 text-gray-600">
                                  <option value="supplement">&#x1F48A; Supplement</option>
                                  <option value="medication">&#x1F489; Medication</option>
                                  <option value="lifestyle">&#x1F33F; Lifestyle</option>
                                  <option value="diet">&#x1F957; Diet</option>
                                  <option value="exercise">&#x1F3C3; Exercise</option>
                                  <option value="sleep">&#x1F634; Sleep</option>
                                  <option value="custom">&#x2705; Custom</option>
                                </select>
                                <input
                                  type="time"
                                  [(ngModel)]="newItemForm.suggestedTime"
                                  class="text-xs border border-gray-200 rounded-lg px-2 py-1.5 text-gray-600"
                                />
                                <div class="flex-1"></div>
                                <button (click)="cancelAddItem()" class="text-xs text-gray-400 hover:text-gray-600 px-2 py-1">Cancel</button>
                                <button
                                  (click)="saveNewItem(slot.key)"
                                  [disabled]="!newItemForm.title.trim() || saving()"
                                  class="text-xs bg-primary-600 text-white px-3 py-1.5 rounded-lg hover:bg-primary-700 disabled:opacity-50 transition-colors"
                                >
                                  @if (saving()) {
                                    Adding...
                                  } @else {
                                    Add
                                  }
                                </button>
                              </div>
                            </div>
                          </div>
                        }
                      }
                    </div>
                  }
                </div>
              }
            }
          </div>

          <!-- =============================== -->
          <!-- C) ADHERENCE TRENDS SECTION     -->
          <!-- =============================== -->
          @if (adherenceHistory().length >= 3) {
            <div class="mb-8">
              <h2 class="text-base font-semibold text-gray-900 mb-4 flex items-center gap-2">
                <span>&#x1F4CA;</span> Adherence Trends
              </h2>

              <!-- Weekly bar chart -->
              @if (weeklyAverages().length > 0) {
                <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 mb-4">
                  <h3 class="text-sm font-medium text-gray-700 mb-3">Weekly Adherence</h3>
                  <canvas #weeklyCanvas height="180"></canvas>
                </div>
              }

              <!-- Category breakdown table -->
              <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
                <h3 class="text-sm font-medium text-gray-700 mb-3">Category Breakdown</h3>
                <div class="space-y-3">
                  @for (cat of categoryRows; track cat.key) {
                    @if (getCategoryTotal(cat.key) > 0) {
                      <div class="flex items-center gap-3">
                        <span class="text-sm w-5 text-center">{{ cat.icon }}</span>
                        <span class="text-xs font-medium text-gray-700 w-24">{{ cat.label }}</span>
                        <div class="flex-1 h-5 bg-gray-100 rounded-full overflow-hidden relative">
                          <div class="h-full rounded-full transition-all duration-500"
                            [style.width.%]="getCategoryPct(cat.key)"
                            [class]="getCategoryPct(cat.key) >= 80 ? 'bg-green-500' : getCategoryPct(cat.key) >= 50 ? 'bg-yellow-500' : 'bg-red-500'">
                          </div>
                          <span class="absolute inset-0 flex items-center justify-center text-[10px] font-semibold"
                            [class]="getCategoryPct(cat.key) >= 50 ? 'text-white' : 'text-gray-600'">
                            {{ getCategoryPct(cat.key) }}%
                          </span>
                        </div>
                        <span class="text-sm w-5"
                          [class]="getCategoryTrend(cat.key) === 'up' ? 'text-green-500' : getCategoryTrend(cat.key) === 'down' ? 'text-red-500' : 'text-gray-400'">
                          {{ getCategoryTrend(cat.key) === 'up' ? '&#8593;' : getCategoryTrend(cat.key) === 'down' ? '&#8595;' : '&#8594;' }}
                        </span>
                        @if (isWeakestCategory(cat.key)) {
                          <span class="text-[10px] text-amber-600 font-medium whitespace-nowrap">&#8592; Focus</span>
                        }
                      </div>
                    }
                  }
                </div>
              </div>
            </div>
          }

          <!-- =============================== -->
          <!-- D) MANAGE ITEMS SECTION         -->
          <!-- =============================== -->
          <div class="mb-8">
            <button
              (click)="manageExpanded.set(!manageExpanded())"
              class="w-full flex items-center justify-between bg-white rounded-2xl border border-gray-100 shadow-sm px-5 py-4 hover:bg-gray-50 transition-colors"
            >
              <div class="flex items-center gap-2">
                <span>&#x2699;&#xFE0F;</span>
                <span class="text-sm font-semibold text-gray-800">Manage Checklist Items</span>
                <span class="text-xs text-gray-400">({{ allItems().length }} items)</span>
              </div>
              <svg class="w-4 h-4 text-gray-400 transition-transform" [class.rotate-180]="manageExpanded()" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/></svg>
            </button>

            @if (manageExpanded()) {
              <div class="mt-2 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                @for (item of allItems(); track item.id) {
                  <div class="flex items-center gap-3 px-5 py-3 border-b border-gray-50 last:border-b-0"
                    [class.opacity-50]="!item.is_active">

                    <!-- Active toggle -->
                    <button
                      (click)="toggleItemActive(item)"
                      class="w-9 h-5 rounded-full relative transition-colors shrink-0"
                      [class]="item.is_active ? 'bg-green-500' : 'bg-gray-300'"
                    >
                      <div class="absolute top-0.5 w-4 h-4 bg-white rounded-full shadow transition-transform"
                        [class]="item.is_active ? 'left-[18px]' : 'left-0.5'">
                      </div>
                    </button>

                    <!-- Icon + title -->
                    <span class="text-sm">{{ item.icon || getDefaultIcon(item.category) }}</span>
                    <div class="flex-1 min-w-0">
                      @if (editingItemId() === item.id) {
                        <!-- Edit form inline -->
                        <div class="space-y-2">
                          <input type="text" [(ngModel)]="editForm.title" class="w-full text-sm border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary-500"/>
                          <input type="text" [(ngModel)]="editForm.description" placeholder="Description (optional)" class="w-full text-xs border border-gray-200 rounded-lg px-2 py-1.5 focus:outline-none focus:ring-2 focus:ring-primary-500"/>
                          <div class="flex items-center gap-2">
                            <select [(ngModel)]="editForm.time_slot" class="text-xs border border-gray-200 rounded-lg px-2 py-1.5">
                              @for (s of timeSlots; track s.key) {
                                <option [value]="s.key">{{ s.icon }} {{ s.label }}</option>
                              }
                            </select>
                            <select [(ngModel)]="editForm.category" class="text-xs border border-gray-200 rounded-lg px-2 py-1.5">
                              <option value="supplement">&#x1F48A; Supplement</option>
                              <option value="medication">&#x1F489; Medication</option>
                              <option value="lifestyle">&#x1F33F; Lifestyle</option>
                              <option value="diet">&#x1F957; Diet</option>
                              <option value="exercise">&#x1F3C3; Exercise</option>
                              <option value="sleep">&#x1F634; Sleep</option>
                              <option value="custom">&#x2705; Custom</option>
                            </select>
                            <input type="time" [(ngModel)]="editForm.suggested_time" class="text-xs border border-gray-200 rounded-lg px-2 py-1.5"/>
                            <div class="flex-1"></div>
                            <button (click)="cancelEdit()" class="text-xs text-gray-400 hover:text-gray-600 px-2 py-1">Cancel</button>
                            <button (click)="saveEdit(item.id)" [disabled]="saving()" class="text-xs bg-primary-600 text-white px-3 py-1.5 rounded-lg hover:bg-primary-700 disabled:opacity-50">Save</button>
                          </div>
                        </div>
                      } @else {
                        <span class="text-sm font-medium text-gray-800">{{ item.title }}</span>
                        @if (item.description) {
                          <p class="text-xs text-gray-400 truncate">{{ item.description }}</p>
                        }
                      }
                    </div>

                    <!-- Badges -->
                    @if (editingItemId() !== item.id) {
                      <span class="text-[10px] font-medium px-2 py-0.5 rounded-full bg-gray-100 text-gray-500 shrink-0">{{ getSlotLabel(item.time_slot) }}</span>
                      <span class="text-[10px] font-medium px-2 py-0.5 rounded-full shrink-0"
                        [class]="getCategoryBadgeClass(item.category)">
                        {{ item.category }}
                      </span>
                      @if (item.source === 'custom') {
                        <span class="text-[10px] text-gray-300 shrink-0">custom</span>
                      }

                      <!-- Edit button -->
                      <button (click)="startEdit(item)" class="p-1.5 hover:bg-gray-100 rounded-lg transition-colors shrink-0">
                        <svg class="w-3.5 h-3.5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M15.232 5.232l3.536 3.536m-2.036-5.036a2.5 2.5 0 113.536 3.536L6.5 21.036H3v-3.572L16.732 3.732z"/></svg>
                      </button>
                      <!-- Delete button -->
                      <button (click)="deleteItem(item)" class="p-1.5 hover:bg-red-50 rounded-lg transition-colors shrink-0" title="Delete item">
                        <svg class="w-3.5 h-3.5 text-gray-300 hover:text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2"><path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/></svg>
                      </button>
                    }
                  </div>
                }

                <!-- Regenerate button -->
                <div class="px-5 py-4 bg-gray-50 border-t border-gray-100">
                  <button
                    (click)="regenerateChecklist()"
                    [disabled]="generating()"
                    class="text-sm text-primary-600 hover:text-primary-700 font-medium flex items-center gap-2 transition-colors"
                  >
                    @if (generating()) {
                      <div class="w-3.5 h-3.5 border-2 border-primary-200 border-t-primary-600 rounded-full animate-spin"></div>
                      Regenerating...
                    } @else {
                      <span>&#x1F504;</span>
                      Regenerate from Treatment Plan
                    }
                  </button>
                  <p class="text-[10px] text-gray-400 mt-1">Replaces treatment-plan items. Custom items are kept.</p>
                </div>
              </div>
            }
          </div>
        }
      }
    </div>
  `,
  styles: [`
    .btn-primary {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 8px 16px;
      background: linear-gradient(135deg, #2563eb, #1d4ed8);
      color: white;
      font-size: 13px;
      font-weight: 600;
      border-radius: 10px;
      border: none;
      cursor: pointer;
      transition: all 0.15s ease;
      box-shadow: 0 1px 3px rgba(37, 99, 235, 0.3);
    }
    .btn-primary:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(37, 99, 235, 0.3); }
    .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; transform: none; }
  `],
})
export class ChecklistComponent implements OnInit, OnDestroy, AfterViewInit {
  @ViewChild('weeklyCanvas') weeklyCanvas?: ElementRef<HTMLCanvasElement>;

  // --- Signals ---
  selectedDate = signal(this.todayStr());
  items = signal<ChecklistItem[]>([]);
  itemsBySlot = signal<Record<string, ChecklistItem[]>>({
    morning: [], midday: [], evening: [], night: [], anytime: [],
  });
  statusMap = signal<Map<string, boolean>>(new Map());
  adherenceHistory = signal<ChecklistAdherence[]>([]);
  weeklyAverages = signal<Array<{ week: string; avg_adherence: number; days_tracked: number }>>([]);
  allItems = signal<ChecklistItem[]>([]);
  loading = signal(true);
  saving = signal(false);
  generating = signal(false);
  manageExpanded = signal(false);
  editingItemId = signal<string | null>(null);
  addingToSlot = signal<string | null>(null);
  notingItemId = signal<string | null>(null);
  noteText = '';

  // Expanded slot tracking (mutable set, not signal-driven for perf)
  expandedSlots = new Set<string>();
  expandedDescriptions = new Set<string>();
  notesMap = new Map<string, string>(); // itemId -> note text

  // Forms
  newItemForm: NewItemForm = { title: '', category: 'supplement', suggestedTime: '', description: '' };
  editForm: EditItemForm = { title: '', description: '', time_slot: 'morning', suggested_time: '', category: 'supplement' };

  // Constants
  timeSlots = TIME_SLOTS;
  categoryRows: CategoryRow[] = [
    { key: 'supplement', label: 'Supplements', icon: '\uD83D\uDC8A', totalKey: 'supplement_total', completedKey: 'supplement_completed' },
    { key: 'medication', label: 'Medication', icon: '\uD83D\uDC8A', totalKey: 'medication_total', completedKey: 'medication_completed' },
    { key: 'exercise', label: 'Exercise', icon: '\uD83C\uDFC3', totalKey: 'exercise_total', completedKey: 'exercise_completed' },
    { key: 'diet', label: 'Diet', icon: '\uD83E\uDD57', totalKey: 'diet_total', completedKey: 'diet_completed' },
    { key: 'sleep', label: 'Sleep', icon: '\uD83D\uDE34', totalKey: 'sleep_total', completedKey: 'sleep_completed' },
    { key: 'lifestyle', label: 'Lifestyle', icon: '\uD83C\uDF3F', totalKey: 'lifestyle_total', completedKey: 'lifestyle_completed' },
  ];

  private weeklyChart: Chart | null = null;

  // --- Computed signals ---
  totalItems = computed(() => this.items().length);
  completedItems = computed(() => {
    const map = this.statusMap();
    let count = 0;
    for (const item of this.items()) {
      if (map.get(item.id)) count++;
    }
    return count;
  });
  adherencePct = computed(() => {
    const total = this.totalItems();
    return total > 0 ? Math.round((this.completedItems() / total) * 100) : 0;
  });
  streakDays = computed(() => {
    const hist = this.adherenceHistory();
    if (hist.length === 0) return 0;
    return hist[hist.length - 1].streak_days ?? 0;
  });
  scoreRingDash = computed(() => {
    const pct = this.adherencePct();
    const circumference = 2 * Math.PI * 20; // r=20
    const filled = (pct / 100) * circumference;
    return `${filled.toFixed(1)} ${circumference.toFixed(1)}`;
  });

  constructor(
    private checklistService: ChecklistService,
    private treatmentService: TreatmentService,
    private notifications: NotificationService,
    public router: Router,
  ) {}

  async ngOnInit() {
    this.initExpandedSlots();
    await this.loadData();
  }

  ngAfterViewInit() {
    // Chart rendering is triggered after loadData
  }

  ngOnDestroy() {
    this.weeklyChart?.destroy();
  }

  // --- Data loading ---
  async loadData() {
    this.loading.set(true);
    try {
      const date = this.selectedDate();
      const isToday = date === this.todayStr();

      const [slotted, status, historyData, avgData, allItemsData, notesData] = await Promise.all([
        this.checklistService.getItemsByTimeSlot(),
        isToday
          ? this.checklistService.getTodayStatus()
          : this.checklistService.getStatusForDate(date),
        this.checklistService.getAdherenceHistory(60).catch(() => []),
        this.checklistService.getWeeklyAverages(8).catch(() => []),
        this.checklistService.getAllItems().catch(() => []),
        this.checklistService.getNotesForDate(date).catch(() => new Map<string, string>()),
      ]);

      // Flatten active items from slotted
      const flatItems: ChecklistItem[] = [];
      for (const slot of Object.values(slotted)) {
        flatItems.push(...slot);
      }

      this.itemsBySlot.set(slotted);
      this.items.set(flatItems);
      this.statusMap.set(status);
      this.adherenceHistory.set(historyData);
      this.weeklyAverages.set(avgData);
      this.allItems.set(allItemsData);
      this.notesMap = notesData;

      // Render chart after data loads
      setTimeout(() => this.renderWeeklyChart(), 100);
    } catch (err) {
      console.error('[Checklist] loadData error:', err);
      this.notifications.error('Failed to load checklist');
    } finally {
      this.loading.set(false);
    }
  }

  // --- Date navigation ---
  todayStr(): string {
    return todayIST();
  }

  isToday(): boolean {
    return this.selectedDate() === this.todayStr();
  }

  canGoBack(): boolean {
    const sel = new Date(this.selectedDate());
    const limit = new Date();
    limit.setDate(limit.getDate() - 7);
    return sel > limit;
  }

  canEdit(): boolean {
    const sel = new Date(this.selectedDate());
    const limit = new Date();
    limit.setDate(limit.getDate() - 2);
    limit.setHours(0, 0, 0, 0);
    return sel >= limit;
  }

  changeDate(offset: number) {
    const d = new Date(this.selectedDate());
    d.setDate(d.getDate() + offset);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    if (d > today) return; // No future dates

    const limit = new Date();
    limit.setDate(limit.getDate() - 7);
    limit.setHours(0, 0, 0, 0);
    if (d < limit) return; // Max 7 days back

    this.selectedDate.set(d.toISOString().split('T')[0]);
    this.loadData();
  }

  formatDateLabel(date: string): string {
    const d = new Date(date + 'T00:00:00');
    return d.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric' });
  }

  // --- Time slot helpers ---
  initExpandedSlots() {
    const current = this.getCurrentTimeSlot();
    // Expand current + next slot by default
    const slotOrder: TimeSlot[] = ['morning', 'midday', 'evening', 'night', 'anytime'];
    const idx = slotOrder.indexOf(current);
    this.expandedSlots.add(current);
    if (idx < slotOrder.length - 1) {
      this.expandedSlots.add(slotOrder[idx + 1]);
    }
    // Also expand anytime
    this.expandedSlots.add('anytime');
  }

  getCurrentTimeSlot(): TimeSlot {
    const hour = new Date().getHours();
    if (hour >= 6 && hour < 10) return 'morning';
    if (hour >= 10 && hour < 15) return 'midday';
    if (hour >= 15 && hour < 20) return 'evening';
    return 'night';
  }

  getSlotItems(slotKey: string): ChecklistItem[] {
    return this.itemsBySlot()[slotKey] ?? [];
  }

  getSlotCompleted(slotKey: string): number {
    const slotItems = this.getSlotItems(slotKey);
    const map = this.statusMap();
    return slotItems.filter(i => map.get(i.id)).length;
  }

  isSlotExpanded(slotKey: string): boolean {
    return this.expandedSlots.has(slotKey);
  }

  toggleSlotExpanded(slotKey: string) {
    if (this.expandedSlots.has(slotKey)) {
      this.expandedSlots.delete(slotKey);
    } else {
      this.expandedSlots.add(slotKey);
    }
  }

  getSlotHeaderClass(slotKey: string): string {
    const base = 'w-full flex items-center justify-between px-5 py-3.5 transition-colors hover:bg-gray-50';
    switch (slotKey) {
      case 'morning': return base + ' border-l-4 border-l-amber-300';
      case 'midday': return base + ' border-l-4 border-l-sky-300';
      case 'evening': return base + ' border-l-4 border-l-orange-300';
      case 'night': return base + ' border-l-4 border-l-indigo-300';
      default: return base + ' border-l-4 border-l-gray-200';
    }
  }

  getSlotCountClass(slotKey: string): string {
    const slotItems = this.getSlotItems(slotKey);
    const completed = this.getSlotCompleted(slotKey);
    if (slotItems.length === 0) return 'bg-gray-100 text-gray-500';
    if (completed === slotItems.length) return 'bg-green-100 text-green-700';
    if (completed > 0) return 'bg-amber-100 text-amber-700';
    return 'bg-gray-100 text-gray-500';
  }

  getSlotLabel(slot: string): string {
    const found = TIME_SLOTS.find(s => s.key === slot);
    return found ? found.label : slot;
  }

  // --- Item checking ---
  isItemChecked(itemId: string): boolean {
    return this.statusMap().get(itemId) === true;
  }

  async onToggle(itemId: string) {
    if (!this.isToday() && !this.canEdit()) return;

    const currentState = this.isItemChecked(itemId);
    const newState = !currentState;

    // Optimistic update
    const newMap = new Map(this.statusMap());
    newMap.set(itemId, newState);
    this.statusMap.set(newMap);

    try {
      if (this.isToday()) {
        await this.checklistService.toggleItem(itemId, newState);
      } else {
        await this.checklistService.toggleItemForDate(itemId, newState, this.selectedDate());
      }
    } catch (err) {
      console.error('[Checklist] toggle error:', err);
      this.notifications.error('Failed to update checklist item');
      // Revert on error
      const revertMap = new Map(this.statusMap());
      revertMap.set(itemId, currentState);
      this.statusMap.set(revertMap);
    }
  }

  toggleDescription(itemId: string) {
    if (this.expandedDescriptions.has(itemId)) {
      this.expandedDescriptions.delete(itemId);
    } else {
      this.expandedDescriptions.add(itemId);
    }
  }

  // --- Notes ---
  startNote(itemId: string) {
    this.notingItemId.set(itemId);
    this.noteText = this.notesMap.get(itemId) ?? '';
  }

  getItemNote(itemId: string): string {
    return this.notesMap.get(itemId) ?? '';
  }

  async saveNote(itemId: string) {
    const text = this.noteText.trim();
    if (!text) {
      this.notingItemId.set(null);
      return;
    }
    try {
      const date = this.selectedDate();
      await this.checklistService.saveNote(itemId, date, text);
      this.notesMap.set(itemId, text);
      this.notingItemId.set(null);
    } catch (err) {
      console.error('[Checklist] saveNote error:', err);
      this.notifications.error('Failed to save note');
    }
  }

  formatSuggestedTime(time: string): string {
    if (!time) return '';
    // Convert HH:MM to 12-hour format
    const parts = time.split(':');
    if (parts.length < 2) return time;
    let h = parseInt(parts[0], 10);
    const m = parts[1];
    if (isNaN(h)) return time;
    const ampm = h >= 12 ? 'PM' : 'AM';
    if (h > 12) h -= 12;
    if (h === 0) h = 12;
    return `${h}:${m} ${ampm}`;
  }

  // --- Add item ---
  startAddItem(slotKey: string) {
    this.addingToSlot.set(slotKey);
    this.newItemForm = { title: '', category: 'supplement', suggestedTime: '', description: '' };
  }

  cancelAddItem() {
    this.addingToSlot.set(null);
  }

  async saveNewItem(slotKey: string) {
    if (!this.newItemForm.title.trim()) return;
    this.saving.set(true);
    try {
      await this.checklistService.addCustomItem(
        this.newItemForm.title.trim(),
        this.newItemForm.category,
        slotKey as TimeSlot,
        this.newItemForm.description || undefined,
        this.newItemForm.suggestedTime || undefined,
      );
      this.addingToSlot.set(null);
      await this.loadData();
    } catch (err) {
      console.error('[Checklist] addItem error:', err);
      this.notifications.error('Failed to add checklist item');
    } finally {
      this.saving.set(false);
    }
  }

  // --- Edit item ---
  startEdit(item: ChecklistItem) {
    this.editingItemId.set(item.id);
    this.editForm = {
      title: item.title,
      description: item.description ?? '',
      time_slot: item.time_slot,
      suggested_time: item.suggested_time ?? '',
      category: item.category,
    };
  }

  cancelEdit() {
    this.editingItemId.set(null);
  }

  async saveEdit(itemId: string) {
    this.saving.set(true);
    try {
      await this.checklistService.updateItem(itemId, {
        title: this.editForm.title,
        description: this.editForm.description || null,
        time_slot: this.editForm.time_slot,
        suggested_time: this.editForm.suggested_time || null,
        category: this.editForm.category,
        icon: this.checklistService.getDefaultIcon(this.editForm.category),
      } as Partial<ChecklistItem>);
      this.editingItemId.set(null);
      await this.loadData();
    } catch (err) {
      console.error('[Checklist] saveEdit error:', err);
      this.notifications.error('Failed to save changes');
    } finally {
      this.saving.set(false);
    }
  }

  // --- Delete item (hard) ---
  async deleteItem(item: ChecklistItem) {
    if (!confirm(`Delete "${item.title}"? This cannot be undone.`)) return;
    try {
      await this.checklistService.deleteItem(item.id);
      await this.loadData();
    } catch (err) {
      console.error('[Checklist] delete error:', err);
      this.notifications.error('Failed to delete checklist item');
    }
  }

  // --- Toggle active ---
  async toggleItemActive(item: ChecklistItem) {
    try {
      if (item.is_active) {
        await this.checklistService.deactivateItem(item.id);
      } else {
        await this.checklistService.reactivateItem(item.id);
      }
      await this.loadData();
    } catch (err) {
      console.error('[Checklist] toggleActive error:', err);
      this.notifications.error('Failed to update item');
    }
  }

  // --- Regenerate ---
  async regenerateChecklist() {
    if (this.totalItems() > 0) {
      const confirmed = confirm('This will replace all treatment-plan items. Custom items will be kept. Continue?');
      if (!confirmed) return;
    }

    this.generating.set(true);
    try {
      const plan = await this.treatmentService.getLatestCompletedPlan();
      if (!plan) {
        alert('No completed treatment plan found. Please complete a treatment plan first.');
        return;
      }
      await this.checklistService.generateFromPlan(plan.id);
      await this.loadData();
    } catch (err) {
      console.error('[Checklist] regenerate error:', err);
      this.notifications.error('Failed to generate checklist. Please try again.');
    } finally {
      this.generating.set(false);
    }
  }

  // --- Icon/badge helpers ---
  getDefaultIcon(category: string): string {
    return CATEGORY_ICONS[category as ChecklistCategory] ?? '\u2705';
  }

  getCategoryBadgeClass(category: string): string {
    switch (category) {
      case 'supplement':
      case 'medication': return 'bg-purple-100 text-purple-600';
      case 'lifestyle': return 'bg-emerald-100 text-emerald-600';
      case 'diet': return 'bg-amber-100 text-amber-600';
      case 'exercise': return 'bg-blue-100 text-blue-600';
      case 'sleep': return 'bg-indigo-100 text-indigo-600';
      default: return 'bg-gray-100 text-gray-600';
    }
  }

  // --- Category trend helpers ---
  getCategoryTotal(catKey: string): number {
    const hist = this.adherenceHistory();
    if (!hist.length) return 0;
    const totalKey = catKey + '_total';
    return hist.reduce((s, h) => s + ((h as any)[totalKey] || 0), 0);
  }

  getCategoryPct(catKey: string): number {
    const hist = this.adherenceHistory();
    if (!hist.length) return 0;
    const totalKey = catKey + '_total';
    const compKey = catKey + '_completed';
    const total = hist.reduce((s, h) => s + ((h as any)[totalKey] || 0), 0);
    const comp = hist.reduce((s, h) => s + ((h as any)[compKey] || 0), 0);
    return total > 0 ? Math.round((comp / total) * 100) : 0;
  }

  getCategoryTrend(catKey: string): 'up' | 'down' | 'stable' {
    const hist = this.adherenceHistory();
    if (hist.length < 14) return 'stable';

    const totalKey = catKey + '_total';
    const compKey = catKey + '_completed';

    const recent = hist.slice(-7);
    const prev = hist.slice(-14, -7);

    const recentTotal = recent.reduce((s, h) => s + ((h as any)[totalKey] || 0), 0);
    const recentComp = recent.reduce((s, h) => s + ((h as any)[compKey] || 0), 0);
    const prevTotal = prev.reduce((s, h) => s + ((h as any)[totalKey] || 0), 0);
    const prevComp = prev.reduce((s, h) => s + ((h as any)[compKey] || 0), 0);

    const recentPct = recentTotal > 0 ? (recentComp / recentTotal) * 100 : 0;
    const prevPct = prevTotal > 0 ? (prevComp / prevTotal) * 100 : 0;
    const diff = recentPct - prevPct;

    if (diff >= 5) return 'up';
    if (diff <= -5) return 'down';
    return 'stable';
  }

  isWeakestCategory(catKey: string): boolean {
    let minPct = Infinity;
    let weakestKey = '';

    for (const cat of this.categoryRows) {
      const total = this.getCategoryTotal(cat.key);
      if (total === 0) continue;
      const pct = this.getCategoryPct(cat.key);
      if (pct < minPct) {
        minPct = pct;
        weakestKey = cat.key;
      }
    }

    return catKey === weakestKey && minPct < 80;
  }

  // --- Chart rendering ---
  renderWeeklyChart() {
    if (!this.weeklyCanvas?.nativeElement) return;

    this.weeklyChart?.destroy();
    const ctx = this.weeklyCanvas.nativeElement.getContext('2d');
    if (!ctx) return;

    const data = this.weeklyAverages();
    if (!data.length) {
      this.weeklyChart = null;
      return;
    }

    const labels = data.map(d => {
      const date = new Date(d.week);
      return date.toLocaleDateString('en-IN', { month: 'short', day: 'numeric' });
    });
    const values = data.map(d => d.avg_adherence);
    const bgColors = values.map(v =>
      v >= 80 ? 'rgba(34, 197, 94, 0.8)' : v >= 50 ? 'rgba(234, 179, 8, 0.8)' : 'rgba(239, 68, 68, 0.8)'
    );
    const borderColors = values.map(v =>
      v >= 80 ? '#16a34a' : v >= 50 ? '#ca8a04' : '#dc2626'
    );

    this.weeklyChart = new Chart(ctx, {
      type: 'bar',
      data: {
        labels,
        datasets: [{
          label: 'Adherence %',
          data: values,
          backgroundColor: bgColors,
          borderColor: borderColors,
          borderWidth: 1,
          borderRadius: 6,
          barPercentage: 0.6,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => `${ctx.parsed.y}% adherence`,
            },
          },
        },
        scales: {
          y: {
            min: 0,
            max: 100,
            grid: { color: '#f3f4f6' },
            ticks: {
              callback: (val) => val + '%',
              font: { size: 11 },
              color: '#9ca3af',
            },
          },
          x: {
            grid: { display: false },
            ticks: {
              font: { size: 11 },
              color: '#9ca3af',
            },
          },
        },
      },
    });
  }
}
