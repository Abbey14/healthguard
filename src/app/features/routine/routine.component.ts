import { Component, OnInit, signal, computed, inject } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { TitleCasePipe, DecimalPipe } from '@angular/common';
import { RoutineService, Blueprint, TimeSlot, TimeSlotDetails, Checkin, SlotStatus, RoutineReview, AutoData, AutoLogEntry, AutoLogConfig } from '../../core/services/routine.service';
import { HealthProfileService } from '../../core/services/health-profile.service';
import { DiaryCategoriesService } from '../../core/services/diary-categories.service';
import { RoutineAutoLogService } from '../../core/services/routine-auto-log.service';
import { SupabaseService } from '../../core/services/supabase.service';
import { MedicationsService } from '../../core/services/medications.service';

// ============================
// Category Config
// ============================
const CATEGORY_CONFIG: Record<string, { emoji: string; label: string; color: string }> = {
  wake:       { emoji: '☀️', label: 'Wake Up', color: '#f59e0b' },
  meal:       { emoji: '🍽️', label: 'Meal', color: '#22c55e' },
  supplement: { emoji: '💊', label: 'Supplement', color: '#8b5cf6' },
  exercise:   { emoji: '🏃', label: 'Exercise', color: '#3b82f6' },
  work:       { emoji: '💼', label: 'Work', color: '#64748b' },
  rest:       { emoji: '☕', label: 'Rest / Break', color: '#f97316' },
  sleep:      { emoji: '😴', label: 'Sleep', color: '#6366f1' },
  water:      { emoji: '💧', label: 'Water', color: '#06b6d4' },
  custom:     { emoji: '📝', label: 'Custom', color: '#ec4899' },
};

const STATUS_CONFIG: Record<string, { emoji: string; label: string; color: string }> = {
  done:     { emoji: '✅', label: 'Done', color: '#22c55e' },
  skipped:  { emoji: '⏭️', label: 'Skipped', color: '#ef4444' },
  modified: { emoji: '✏️', label: 'Modified', color: '#f59e0b' },
  partial:  { emoji: '🔶', label: 'Partial', color: '#f97316' },
  pending:  { emoji: '⏳', label: 'Pending', color: '#94a3b8' },
};

const SKIP_REASONS = ['Rain', 'Busy', 'Forgot', 'Not feeling well', 'Holiday'];

@Component({
  selector: 'app-routine',
  standalone: true,
  imports: [FormsModule, RouterLink, TitleCasePipe, DecimalPipe],
  template: `
    <div class="space-y-4 animate-fade-in pb-24">
      <!-- Header -->
      <div class="flex items-center justify-between">
        <div>
          <h1 class="font-display text-xl font-bold" style="color: var(--hg-text-primary);">🔄 My Routine</h1>
          <p class="text-xs mt-0.5" style="color: var(--hg-text-tertiary);">Build, track, and optimize your daily routine</p>
        </div>
      </div>

      <!-- Tab Bar -->
      <div class="flex gap-1 p-1 rounded-xl" style="background: var(--hg-bg-secondary);">
        @for (tab of tabs; track tab.id) {
          <button
            class="flex-1 py-2 px-3 rounded-lg text-xs font-semibold text-center transition-all"
            [style.background]="activeTab() === tab.id ? 'white' : 'transparent'"
            [style.color]="activeTab() === tab.id ? 'var(--hg-brand)' : 'var(--hg-text-tertiary)'"
            [style.box-shadow]="activeTab() === tab.id ? '0 1px 3px rgba(0,0,0,0.1)' : 'none'"
            (click)="activeTab.set(tab.id)"
          >
            {{ tab.emoji }} {{ tab.label }}
          </button>
        }
      </div>

      <!-- ============================================ -->
      <!-- TAB 1: BLUEPRINT                             -->
      <!-- ============================================ -->
      @if (activeTab() === 'blueprint') {
        @if (loadingBlueprint()) {
          <div class="flex justify-center py-12">
            <div class="w-6 h-6 border-2 border-t-transparent rounded-full animate-spin" style="border-color: var(--hg-brand); border-top-color: transparent;"></div>
          </div>
        } @else if (!blueprint() && !editMode()) {
          <!-- Empty state — no blueprint yet -->
          <div class="rounded-2xl p-6 text-center" style="background: var(--hg-bg-secondary); border: 1px solid var(--hg-border-light);">
            <div class="text-4xl mb-3">📋</div>
            <h3 class="text-sm font-bold mb-1" style="color: var(--hg-text-primary);">No Routine Yet</h3>
            <p class="text-xs mb-4" style="color: var(--hg-text-tertiary);">Build your daily routine blueprint to start tracking adherence.</p>

            <!-- AI generate option -->
            <div class="rounded-xl p-4 mb-3" style="background: linear-gradient(135deg, #ede9fe 0%, #dbeafe 100%); border: 1px solid #c4b5fd;">
              <div class="text-sm font-semibold mb-1" style="color: #5b21b6;">🤖 AI-Generated Routine</div>
              <p class="text-xs mb-3" style="color: #6d28d9;">I can build a routine based on your diary history</p>
              <button
                class="w-full py-2.5 rounded-xl text-xs font-bold text-white transition-all active:scale-[0.97]"
                style="background: linear-gradient(135deg, #7c3aed, #3b82f6);"
                [disabled]="generatingBlueprint()"
                (click)="generateAIBlueprint()"
              >
                @if (generatingBlueprint()) {
                  <span class="flex items-center justify-center gap-2">
                    <span class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    Analyzing your data...
                  </span>
                } @else {
                  ✨ Generate My Routine
                }
              </button>
            </div>

            <div class="text-xs mb-3" style="color: var(--hg-text-muted);">— or —</div>

            <button
              class="w-full py-2.5 rounded-xl text-xs font-bold transition-all active:scale-[0.97]"
              style="background: var(--hg-brand-bg); color: var(--hg-brand);"
              (click)="startManualBuild()"
            >
              📝 Build Manually
            </button>
          </div>

          <!-- AI Generation observations -->
          @if (aiObservations().length > 0) {
            <div class="rounded-2xl p-4" style="background: #f0fdf4; border: 1px solid #bbf7d0;">
              <div class="text-xs font-bold mb-2" style="color: #166534;">🔍 AI Observations</div>
              @for (obs of aiObservations(); track $index) {
                <div class="text-xs mb-1" style="color: #15803d;">• {{ obs }}</div>
              }
            </div>
          }
        } @else {
          <!-- Blueprint View / Edit Mode -->
          <div class="space-y-3">
            <!-- Routine name + type -->
            <div class="rounded-2xl p-4" style="background: var(--hg-bg-secondary); border: 1px solid var(--hg-border-light);">
              <div class="flex items-center justify-between mb-3">
                @if (editMode()) {
                  <input
                    type="text"
                    class="text-sm font-bold border-none outline-none bg-transparent flex-1"
                    style="color: var(--hg-text-primary);"
                    [ngModel]="blueprintName()"
                    (ngModelChange)="blueprintName.set($event)"
                    placeholder="Routine name..."
                  />
                } @else {
                  <div class="text-sm font-bold" style="color: var(--hg-text-primary);">
                    {{ blueprint()?.name || 'My Daily Routine' }}
                  </div>
                }
                <button
                  class="text-xs font-semibold px-3 py-1 rounded-lg"
                  [style.background]="editMode() ? 'var(--hg-brand)' : 'var(--hg-brand-bg)'"
                  [style.color]="editMode() ? 'white' : 'var(--hg-brand)'"
                  (click)="editMode() ? saveBlueprint() : enterEditMode()"
                >
                  {{ editMode() ? '💾 Save' : '✏️ Edit' }}
                </button>
              </div>

              <!-- Routine type selector (edit mode only) -->
              @if (editMode()) {
                <div class="flex gap-2">
                  @for (rt of routineTypes; track rt.value) {
                    <button
                      class="flex-1 py-1.5 rounded-lg text-xs font-medium text-center transition-all"
                      [style.background]="blueprintType() === rt.value ? 'var(--hg-brand-bg)' : 'transparent'"
                      [style.color]="blueprintType() === rt.value ? 'var(--hg-brand)' : 'var(--hg-text-tertiary)'"
                      [style.border]="'1px solid ' + (blueprintType() === rt.value ? 'var(--hg-brand-light)' : 'var(--hg-border-light)')"
                      (click)="blueprintType.set(rt.value)"
                    >
                      {{ rt.label }}
                    </button>
                  }
                </div>
              }
            </div>

            <!-- Timeline -->
            @if (groupedSlots().length > 0) {
              @for (group of groupedSlots(); track group.label) {
                <div class="text-[10px] font-bold uppercase tracking-wider px-1" style="color: var(--hg-text-muted);">
                  ── {{ group.label }} ──
                </div>

                @for (slot of group.slots; track slot.id) {
                  <div
                    class="rounded-xl p-3 transition-all"
                    style="background: var(--hg-bg-secondary); border: 1px solid var(--hg-border-light);"
                  >
                    <div class="flex items-start gap-3">
                      <!-- Time -->
                      <div class="text-xs font-mono font-bold shrink-0 pt-0.5" style="color: var(--hg-text-secondary); min-width: 42px;">
                        {{ slot.time }}
                      </div>
                      <!-- Icon -->
                      <div class="text-base shrink-0">{{ getCategoryEmoji(slot.category) }}</div>
                      <!-- Content -->
                      <div class="flex-1 min-w-0">
                        <div class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ slot.label }}</div>
                        @if (slot.details?.supplements?.length) {
                          <div class="text-[10px] mt-0.5" style="color: var(--hg-text-tertiary);">
                            {{ slot.details.supplements?.join(', ') }}
                          </div>
                        }
                        @if (slot.details?.exercise_type) {
                          <div class="text-[10px] mt-0.5" style="color: var(--hg-text-tertiary);">
                            {{ slot.details.exercise_type }} — {{ slot.details.exercise_duration || '?' }}min
                            @if (slot.details.exercise_intensity) { · {{ slot.details.exercise_intensity }} }
                          </div>
                        }
                        @if (slot.details?.food_items?.length) {
                          <div class="text-[10px] mt-0.5" style="color: var(--hg-text-tertiary);">
                            {{ slot.details.food_items?.join(', ') }}
                          </div>
                        }
                        @if (slot.details?.drink) {
                          <div class="text-[10px] mt-0.5" style="color: var(--hg-text-tertiary);">💧 {{ slot.details.drink }}</div>
                        }
                        @if (slot.details?.notes) {
                          <div class="text-[10px] mt-0.5 italic" style="color: var(--hg-text-muted);">{{ slot.details.notes }}</div>
                        }
                        @if (slot.is_optional) {
                          <span class="text-[9px] px-1.5 py-0.5 rounded-full mt-1 inline-block" style="background: #fef3c7; color: #92400e;">Optional</span>
                        }
                        @if (slot.is_auto_log) {
                          <span class="text-[9px] px-1.5 py-0.5 rounded-full mt-1 inline-block ml-1" style="background: #dcfce7; color: #166534;">🔄 Auto-log</span>
                        }
                      </div>
                      <!-- Edit actions -->
                      @if (editMode()) {
                        <div class="flex gap-1 shrink-0">
                          <button
                            class="w-6 h-6 flex items-center justify-center rounded-lg text-xs hover:bg-gray-100"
                            (click)="openEditSlot(slot)"
                            title="Edit"
                          >✏️</button>
                          <button
                            class="w-6 h-6 flex items-center justify-center rounded-lg text-xs hover:bg-red-50"
                            (click)="removeSlot(slot.id)"
                            title="Remove"
                          >🗑️</button>
                        </div>
                      }
                    </div>
                  </div>
                }
              }
            } @else if (editMode()) {
              <div class="text-center py-8 text-xs" style="color: var(--hg-text-muted);">
                No time slots yet. Add your first slot below!
              </div>
            }

            <!-- Add slot button (edit mode) -->
            @if (editMode()) {
              <!-- Natural Language Input -->
              <div class="rounded-2xl p-4" style="background: linear-gradient(135deg, #ede9fe 0%, #dbeafe 100%); border: 1px solid #c4b5fd;">
                <div class="text-[11px] font-bold mb-2" style="color: #5b21b6;">🤖 Quick Add with AI</div>
                <div class="text-[10px] mb-2" style="color: #6d28d9;">
                  Describe what you want to add in natural language
                </div>
                <div class="flex gap-2">
                  <input
                    type="text"
                    class="flex-1 p-2 rounded-lg border text-xs"
                    style="border-color: #c4b5fd; background: white;"
                    placeholder="e.g. Morning meds at 8am, walk for 30 min at 7am, oats with milk for breakfast"
                    [ngModel]="nlInput()"
                    (ngModelChange)="nlInput.set($event)"
                    (keydown.enter)="nlInput() && interpretNLInput()"
                  />
                  <button
                    class="px-3 py-2 rounded-lg text-xs font-bold text-white shrink-0 transition-all active:scale-[0.95]"
                    style="background: #7c3aed;"
                    [disabled]="nlInterpreting() || !nlInput()"
                    [style.opacity]="nlInterpreting() || !nlInput() ? '0.5' : '1'"
                    (click)="interpretNLInput()"
                  >
                    @if (nlInterpreting()) {
                      <span class="flex items-center gap-1">
                        <span class="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                      </span>
                    } @else {
                      🤖 Add
                    }
                  </button>
                </div>
              </div>

              <!-- AI Interpreted Slots Confirmation -->
              @if (nlInterpretedSlots().length > 0) {
                <div class="rounded-2xl p-4 space-y-2" style="background: #f0fdf4; border: 1px solid #bbf7d0;">
                  <div class="text-[11px] font-bold" style="color: #166534;">✨ AI interpreted {{ nlInterpretedSlots().length }} slot(s)</div>
                  @if (nlAssumptions().length > 0) {
                    <div class="text-[9px] mb-1" style="color: #15803d;">
                      Assumptions: {{ nlAssumptions().join(', ') }}
                    </div>
                  }
                  @for (slot of nlInterpretedSlots(); track slot.id) {
                    <div class="flex items-center gap-2 p-2 rounded-lg bg-white" style="border: 1px solid #bbf7d0;">
                      <span class="text-xs font-mono font-bold" style="color: var(--hg-text-secondary);">{{ slot.time }}</span>
                      <span class="text-sm">{{ getCategoryEmoji(slot.category) }}</span>
                      <div class="flex-1 min-w-0">
                        <div class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ slot.label }}</div>
                        @if (slot.is_auto_log) {
                          <span class="text-[8px] px-1 py-0.5 rounded-full" style="background: #dcfce7; color: #166534;">🔄 Auto-log</span>
                        }
                      </div>
                      <button
                        class="text-xs px-2 py-1 rounded-lg"
                        style="background: #fee2e2; color: #dc2626;"
                        (click)="removeNLSlot(slot.id)"
                      >✕</button>
                    </div>
                  }
                  <div class="flex gap-2 pt-1">
                    <button
                      class="flex-1 py-2 rounded-xl text-xs font-bold"
                      style="background: #f1f5f9; color: #64748b;"
                      (click)="nlInterpretedSlots.set([]); nlAssumptions.set([])"
                    >Discard</button>
                    <button
                      class="flex-1 py-2 rounded-xl text-xs font-bold text-white"
                      style="background: #16a34a;"
                      (click)="acceptNLSlots()"
                    >✅ Add All to Routine</button>
                  </div>
                </div>
              }

              <!-- AI Clarification -->
              @if (nlClarification()) {
                <div class="rounded-2xl p-4" style="background: #fefce8; border: 1px solid #fde047;">
                  <div class="text-[11px] font-bold mb-2" style="color: #854d0e;">❓ {{ nlClarification()!.question }}</div>
                  <div class="flex flex-wrap gap-1.5">
                    @for (opt of nlClarification()!.options; track opt) {
                      <button
                        class="px-3 py-1.5 rounded-lg text-[10px] font-medium"
                        style="background: white; border: 1px solid #fde047; color: #854d0e;"
                        (click)="answerClarification(opt)"
                      >{{ opt }}</button>
                    }
                  </div>
                </div>
              }

              <div class="text-[10px] text-center font-medium" style="color: var(--hg-text-muted);">— or add manually —</div>

              <button
                class="w-full py-3 rounded-xl text-xs font-bold border-2 border-dashed transition-all active:scale-[0.98]"
                style="color: var(--hg-brand); border-color: var(--hg-brand-light); background: var(--hg-brand-bg);"
                (click)="openAddSlot()"
              >
                + Add Time Slot
              </button>
            }

            <!-- Daily targets -->
            <div class="rounded-2xl p-4" style="background: var(--hg-bg-secondary); border: 1px solid var(--hg-border-light);">
              <div class="text-xs font-bold mb-2" style="color: var(--hg-text-primary);">Daily Targets</div>
              <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
                @for (target of targetsList(); track target.key) {
                  <div class="flex items-center gap-2 p-2 rounded-lg" style="background: var(--hg-bg-primary);">
                    <span class="text-sm">{{ target.emoji }}</span>
                    <div class="min-w-0">
                      <div class="text-[10px]" style="color: var(--hg-text-muted);">{{ target.label }}</div>
                      @if (editMode()) {
                        <input
                          type="number"
                          class="text-xs font-bold w-16 border-none outline-none bg-transparent"
                          style="color: var(--hg-text-primary);"
                          [ngModel]="target.value"
                          (ngModelChange)="updateTarget(target.key, $event)"
                        />
                      } @else {
                        <div class="text-xs font-bold" style="color: var(--hg-text-primary);">{{ target.value }} {{ target.unit }}</div>
                      }
                    </div>
                  </div>
                }
              </div>
            </div>

            <!-- Save button (edit mode) -->
            @if (editMode()) {
              <button
                class="w-full py-3 rounded-xl text-sm font-bold text-white transition-all active:scale-[0.97]"
                style="background: var(--hg-brand);"
                [disabled]="savingBlueprint()"
                (click)="saveBlueprint()"
              >
                @if (savingBlueprint()) {
                  <span class="flex items-center justify-center gap-2">
                    <span class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                    Saving...
                  </span>
                } @else {
                  💾 Save Routine
                }
              </button>
            }
          </div>
        }
      }

      <!-- ============================================ -->
      <!-- TAB 2: CHECK-IN                              -->
      <!-- ============================================ -->
      @if (activeTab() === 'checkin') {
        @if (loadingCheckin()) {
          <div class="flex justify-center py-12">
            <div class="w-6 h-6 border-2 border-t-transparent rounded-full animate-spin" style="border-color: var(--hg-brand); border-top-color: transparent;"></div>
          </div>
        } @else if (!blueprint()) {
          <div class="rounded-2xl p-6 text-center" style="background: var(--hg-bg-secondary); border: 1px solid var(--hg-border-light);">
            <div class="text-3xl mb-2">📋</div>
            <p class="text-xs" style="color: var(--hg-text-tertiary);">Create a routine blueprint first to start checking in.</p>
            <button
              class="mt-3 px-4 py-2 rounded-lg text-xs font-bold"
              style="background: var(--hg-brand-bg); color: var(--hg-brand);"
              (click)="activeTab.set('blueprint')"
            >Go to Blueprint</button>
          </div>
        } @else {
          <div class="space-y-3">
            <!-- Date header -->
            <div class="flex items-center justify-between">
              <div class="text-sm font-bold" style="color: var(--hg-text-primary);">
                📋 Today's Check-in
              </div>
              <div class="text-xs" style="color: var(--hg-text-tertiary);">{{ todayFormatted() }}</div>
            </div>

            <!-- Quick action -->
            <div class="flex gap-2">
              <button
                class="flex-1 py-2 rounded-xl text-xs font-semibold transition-all active:scale-[0.97]"
                style="background: #f0fdf4; color: #16a34a; border: 1px solid #bbf7d0;"
                (click)="markAllDone()"
              >
                ✅ Followed Routine
              </button>
              <button
                class="flex-1 py-2 rounded-xl text-xs font-semibold transition-all active:scale-[0.97]"
                style="background: #fef3c7; color: #92400e; border: 1px solid #fde68a;"
                (click)="markPendingAsModified()"
              >
                ⚡ Had Some Changes
              </button>
            </div>

            <!-- Slot list -->
            @for (group of checkinGroupedSlots(); track group.label) {
              <div class="text-[10px] font-bold uppercase tracking-wider px-1" style="color: var(--hg-text-muted);">
                ── {{ group.label }} ──
              </div>

              @for (slot of group.slots; track slot.id) {
                <div
                  class="rounded-xl p-3 transition-all"
                  [style.background]="getSlotStatusBg(getCheckinSlotStatus(slot.id))"
                  [style.border]="'1px solid ' + getSlotStatusBorder(getCheckinSlotStatus(slot.id))"
                >
                  <div class="flex items-center gap-3">
                    <!-- Status toggle -->
                    <button
                      class="w-8 h-8 rounded-lg flex items-center justify-center text-base shrink-0 transition-all active:scale-90"
                      [style.background]="getStatusBg(getCheckinSlotStatus(slot.id))"
                      (click)="cycleSlotStatus(slot.id)"
                    >
                      {{ getStatusEmoji(getCheckinSlotStatus(slot.id)) }}
                    </button>

                    <!-- Slot info -->
                    <div class="flex-1 min-w-0">
                      <div class="flex items-center gap-2">
                        <span class="text-xs font-mono" style="color: var(--hg-text-muted);">{{ slot.time }}</span>
                        <span class="text-xs">{{ getCategoryEmoji(slot.category) }}</span>
                        <span class="text-xs font-semibold" style="color: var(--hg-text-primary);">{{ slot.label }}</span>
                      </div>
                      @if (slot.details?.supplements?.length) {
                        <div class="text-[10px] mt-0.5" style="color: var(--hg-text-tertiary);">
                          {{ slot.details.supplements?.join(', ') }}
                        </div>
                      }
                    </div>

                    <!-- Status label -->
                    <span class="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
                      [style.background]="getStatusChipBg(getCheckinSlotStatus(slot.id))"
                      [style.color]="getStatusChipColor(getCheckinSlotStatus(slot.id))"
                    >
                      {{ getStatusLabel(getCheckinSlotStatus(slot.id)) }}
                    </span>
                  </div>

                  <!-- Auto-log actions -->
                  @if (slot.is_auto_log) {
                    <div class="flex items-center gap-1.5 mt-2 pt-2" style="border-top: 1px solid rgba(0,0,0,0.05);">
                      <span class="text-[9px] px-1.5 py-0.5 rounded-full" style="background: #dcfce7; color: #166534;">🔄 Auto-logged</span>
                      <button
                        class="text-[9px] px-2 py-0.5 rounded-full font-medium"
                        style="background: #fef3c7; color: #92400e;"
                        (click)="undoSlotAutoLog(slot.id)"
                      >↩️ Undo</button>
                      <button
                        class="text-[9px] px-2 py-0.5 rounded-full font-medium"
                        style="background: #fee2e2; color: #dc2626;"
                        (click)="skipSlotAutoLog(slot.id)"
                      >⏭️ Skip Today</button>
                      <button
                        class="text-[9px] px-2 py-0.5 rounded-full font-medium"
                        style="background: #f1f5f9; color: #64748b;"
                        (click)="disableSlotAutoLog(slot.id)"
                      >🚫 Stop Auto-log</button>
                    </div>
                  }

                  <!-- Reason/modification input for skipped/modified -->
                  @if (getCheckinSlotStatus(slot.id) === 'skipped') {
                    <div class="mt-2 pt-2" style="border-top: 1px solid rgba(0,0,0,0.05);">
                      <div class="flex flex-wrap gap-1 mb-1.5">
                        @for (reason of skipReasons; track reason) {
                          <button
                            class="text-[10px] px-2 py-0.5 rounded-full"
                            [style.background]="getSlotReason(slot.id) === reason ? '#fee2e2' : '#f1f5f9'"
                            [style.color]="getSlotReason(slot.id) === reason ? '#dc2626' : '#64748b'"
                            (click)="setSlotReason(slot.id, reason)"
                          >{{ reason }}</button>
                        }
                      </div>
                    </div>
                  }
                  @if (getCheckinSlotStatus(slot.id) === 'modified') {
                    <div class="mt-2 pt-2" style="border-top: 1px solid rgba(0,0,0,0.05);">
                      <input
                        type="text"
                        class="w-full text-[11px] p-1.5 rounded-lg border outline-none"
                        style="border-color: var(--hg-border-light); background: white;"
                        placeholder="What changed?"
                        [ngModel]="getSlotModification(slot.id)"
                        (ngModelChange)="setSlotModification(slot.id, $event)"
                      />
                    </div>
                  }
                </div>
              }
            }

            <!-- Auto-detected data -->
            @if (autoData()) {
              <div class="rounded-2xl p-4" style="background: linear-gradient(135deg, #f0f9ff 0%, #ede9fe 100%); border: 1px solid #bfdbfe;">
                <div class="text-xs font-bold mb-2" style="color: #1e40af;">📊 Auto-detected Today</div>
                <div class="grid grid-cols-3 gap-2 text-center">
                  <div>
                    <div class="text-sm font-bold" style="color: #1e40af;">{{ autoData()!.water_logged }}/{{ blueprint()!.water_target_glasses }}</div>
                    <div class="text-[9px]" style="color: #3b82f6;">💧 Glasses</div>
                  </div>
                  <div>
                    <div class="text-sm font-bold" style="color: #1e40af;">{{ autoData()!.steps | number }}</div>
                    <div class="text-[9px]" style="color: #3b82f6;">👣 Steps</div>
                  </div>
                  <div>
                    <div class="text-sm font-bold" style="color: #1e40af;">{{ autoData()!.medications_taken }}/{{ autoData()!.medications_total }}</div>
                    <div class="text-[9px]" style="color: #3b82f6;">💊 Meds</div>
                  </div>
                  <div>
                    <div class="text-sm font-bold" style="color: #1e40af;">{{ autoData()!.exercise_minutes }}</div>
                    <div class="text-[9px]" style="color: #3b82f6;">🏃 Min</div>
                  </div>
                  <div>
                    <div class="text-sm font-bold" style="color: #1e40af;">{{ autoData()!.calories_logged }}</div>
                    <div class="text-[9px]" style="color: #3b82f6;">🔥 Cal</div>
                  </div>
                  <div>
                    <div class="text-sm font-bold" style="color: #1e40af;">{{ autoData()!.sleep_hours }}h</div>
                    <div class="text-[9px]" style="color: #3b82f6;">😴 Sleep</div>
                  </div>
                </div>
                @if (autoData()!.symptoms.length > 0) {
                  <div class="mt-2 text-[10px]" style="color: #6b21a8;">
                    🩺 Symptoms: {{ autoData()!.symptoms.join(', ') }}
                  </div>
                }
              </div>
            }

            <!-- Energy & Mood -->
            <div class="rounded-2xl p-4" style="background: var(--hg-bg-secondary); border: 1px solid var(--hg-border-light);">
              <div class="text-xs font-bold mb-3" style="color: var(--hg-text-primary);">How's your energy?</div>
              <div class="space-y-2">
                @for (period of energyPeriods; track period.key) {
                  <div class="flex items-center gap-3">
                    <span class="text-[10px] font-medium w-16" style="color: var(--hg-text-secondary);">{{ period.label }}:</span>
                    <div class="flex gap-1.5">
                      @for (level of energyLevels; track level) {
                        <button
                          class="px-3 py-1 rounded-lg text-[10px] font-semibold transition-all"
                          [style.background]="getEnergy(period.key) === level ? '#dbeafe' : '#f1f5f9'"
                          [style.color]="getEnergy(period.key) === level ? '#1d4ed8' : '#94a3b8'"
                          (click)="setEnergy(period.key, level)"
                        >{{ level | titlecase }}</button>
                      }
                    </div>
                  </div>
                }
              </div>
              <div class="mt-3 pt-3" style="border-top: 1px solid var(--hg-border-subtle);">
                <div class="text-[10px] font-medium mb-1.5" style="color: var(--hg-text-secondary);">Overall mood:</div>
                <div class="flex gap-2">
                  @for (mood of moods; track mood.value) {
                    <button
                      class="flex-1 py-1.5 rounded-lg text-xs font-semibold text-center transition-all"
                      [style.background]="overallMood() === mood.value ? '#dbeafe' : '#f1f5f9'"
                      [style.color]="overallMood() === mood.value ? '#1d4ed8' : '#94a3b8'"
                      (click)="overallMood.set(mood.value)"
                    >{{ mood.emoji }} {{ mood.label }}</button>
                  }
                </div>
              </div>
            </div>

            <!-- Adherence summary -->
            @if (checkinAdherence() > 0) {
              <div class="rounded-2xl p-4" style="background: var(--hg-bg-secondary); border: 1px solid var(--hg-border-light);">
                <div class="flex items-center justify-between mb-2">
                  <span class="text-xs font-bold" style="color: var(--hg-text-primary);">Today's Adherence</span>
                  <span class="text-lg font-bold" [style.color]="checkinAdherence() >= 80 ? '#16a34a' : checkinAdherence() >= 60 ? '#f59e0b' : '#ef4444'">
                    {{ checkinAdherence() }}%
                  </span>
                </div>
                <div class="w-full h-2 rounded-full overflow-hidden" style="background: #e2e8f0;">
                  <div class="h-full rounded-full transition-all duration-500"
                    [style.width.%]="checkinAdherence()"
                    [style.background]="checkinAdherence() >= 80 ? '#22c55e' : checkinAdherence() >= 60 ? '#f59e0b' : '#ef4444'"
                  ></div>
                </div>
                <div class="text-[10px] mt-1" style="color: var(--hg-text-muted);">
                  {{ checkinCompleted() }}/{{ checkinTotal() }} slots completed
                </div>
              </div>
            }

            <!-- Save check-in -->
            <button
              class="w-full py-3 rounded-xl text-sm font-bold text-white transition-all active:scale-[0.97]"
              style="background: var(--hg-brand);"
              [disabled]="savingCheckin()"
              (click)="saveCheckin()"
            >
              @if (savingCheckin()) {
                <span class="flex items-center justify-center gap-2">
                  <span class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  Saving...
                </span>
              } @else {
                💾 Save Check-in
              }
            </button>
          </div>
        }
      }

      <!-- ============================================ -->
      <!-- TAB 3: AI REVIEW                             -->
      <!-- ============================================ -->
      @if (activeTab() === 'review') {
        @if (loadingReview()) {
          <div class="flex justify-center py-12">
            <div class="w-6 h-6 border-2 border-t-transparent rounded-full animate-spin" style="border-color: var(--hg-brand); border-top-color: transparent;"></div>
          </div>
        } @else if (!latestReview()) {
          <!-- Empty state -->
          <div class="rounded-2xl p-6 text-center" style="background: var(--hg-bg-secondary); border: 1px solid var(--hg-border-light);">
            <div class="text-4xl mb-3">🧠</div>
            <h3 class="text-sm font-bold mb-1" style="color: var(--hg-text-primary);">No AI Review Yet</h3>
            <p class="text-xs mb-4" style="color: var(--hg-text-tertiary);">
              Generate an AI review to get personalized optimizations based on all your health data.
            </p>
            <button
              class="w-full py-3 rounded-xl text-xs font-bold text-white transition-all active:scale-[0.97]"
              style="background: linear-gradient(135deg, #7c3aed, #3b82f6);"
              [disabled]="generatingReview()"
              (click)="generateReview()"
            >
              @if (generatingReview()) {
                <span class="flex items-center justify-center gap-2">
                  <span class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  Analyzing all your data...
                </span>
              } @else {
                🔄 Generate Weekly Review
              }
            </button>
          </div>
        } @else {
          <!-- Review content -->
          <div class="space-y-3">
            <!-- Review header -->
            <div class="rounded-2xl p-4" style="background: linear-gradient(135deg, #ede9fe 0%, #dbeafe 100%); border: 1px solid #c4b5fd;">
              <div class="flex items-center justify-between mb-1">
                <span class="text-xs font-bold" style="color: #5b21b6;">🧠 AI Routine Review</span>
                <span class="text-[10px]" style="color: #7c3aed;">
                  {{ latestReview()!.review_type | titlecase }} · {{ formatReviewDate(latestReview()!.review_date) }}
                </span>
              </div>
              <p class="text-xs" style="color: #4c1d95;">{{ getAnalysis()?.summary || 'No summary available' }}</p>
            </div>

            <!-- Adherence overview -->
            @if (getAnalysis()?.adherence_score != null) {
              <div class="rounded-2xl p-4" style="background: var(--hg-bg-secondary); border: 1px solid var(--hg-border-light);">
                <div class="text-xs font-bold mb-2" style="color: var(--hg-text-primary);">📊 Adherence</div>
                <div class="flex items-center gap-3 mb-2">
                  <div class="text-2xl font-bold" [style.color]="getAnalysis()!.adherence_score >= 80 ? '#16a34a' : getAnalysis()!.adherence_score >= 60 ? '#f59e0b' : '#ef4444'">
                    {{ getAnalysis()!.adherence_score }}%
                  </div>
                  <div class="flex-1">
                    <div class="w-full h-2.5 rounded-full overflow-hidden" style="background: #e2e8f0;">
                      <div class="h-full rounded-full transition-all"
                        [style.width.%]="getAnalysis()!.adherence_score"
                        [style.background]="getAnalysis()!.adherence_score >= 80 ? '#22c55e' : getAnalysis()!.adherence_score >= 60 ? '#f59e0b' : '#ef4444'"
                      ></div>
                    </div>
                    @if (getAnalysis()!.adherence_trend) {
                      <div class="text-[10px] mt-0.5" style="color: var(--hg-text-muted);">
                        Trend: {{ getAnalysis()!.adherence_trend === 'improving' ? '↑ Improving' : getAnalysis()!.adherence_trend === 'declining' ? '↓ Declining' : '→ Stable' }}
                      </div>
                    }
                  </div>
                </div>

                @if (getAnalysis()?.routine_patterns) {
                  <div class="grid grid-cols-2 gap-2 text-[10px]">
                    @if (getAnalysis()!.routine_patterns.best_adherence_day) {
                      <div class="p-2 rounded-lg" style="background: #f0fdf4;">
                        <span style="color: #16a34a;">🏆 Best: {{ getAnalysis()!.routine_patterns.best_adherence_day }}</span>
                      </div>
                    }
                    @if (getAnalysis()!.routine_patterns.worst_adherence_day) {
                      <div class="p-2 rounded-lg" style="background: #fef2f2;">
                        <span style="color: #dc2626;">📉 Worst: {{ getAnalysis()!.routine_patterns.worst_adherence_day }}</span>
                      </div>
                    }
                    @if (getAnalysis()!.routine_patterns.most_skipped_slot) {
                      <div class="p-2 rounded-lg" style="background: #fefce8;">
                        <span style="color: #a16207;">⏭️ Skipped: {{ getAnalysis()!.routine_patterns.most_skipped_slot }}</span>
                      </div>
                    }
                    @if (getAnalysis()!.routine_patterns.most_consistent_slot) {
                      <div class="p-2 rounded-lg" style="background: #f0f9ff;">
                        <span style="color: #0369a1;">⭐ Best slot: {{ getAnalysis()!.routine_patterns.most_consistent_slot }}</span>
                      </div>
                    }
                  </div>
                }
              </div>
            }

            <!-- Optimizations -->
            @if (getAnalysis()?.optimizations?.length > 0) {
              <div class="text-xs font-bold px-1" style="color: var(--hg-text-primary);">🎯 Top Optimizations</div>
              @for (opt of getAnalysis()!.optimizations; track opt.id || $index) {
                <div class="rounded-2xl p-4" style="background: var(--hg-bg-secondary); border: 1px solid var(--hg-border-light);">
                  <div class="flex items-start gap-2 mb-2">
                    <span class="text-xs px-2 py-0.5 rounded-full font-bold shrink-0"
                      [style.background]="opt.priority === 'high' ? '#fee2e2' : opt.priority === 'moderate' ? '#fef3c7' : '#f0fdf4'"
                      [style.color]="opt.priority === 'high' ? '#dc2626' : opt.priority === 'moderate' ? '#b45309' : '#16a34a'"
                    >
                      {{ opt.priority === 'high' ? '🔴' : opt.priority === 'moderate' ? '🟡' : '🟢' }} {{ opt.priority | titlecase }}
                    </span>
                    <span class="text-[10px] px-2 py-0.5 rounded-full" style="background: #f1f5f9; color: #64748b;">
                      {{ opt.effort === 'minimal' ? '⚡' : opt.effort === 'low' ? '💪' : '🏋️' }} {{ opt.effort | titlecase }} effort
                    </span>
                  </div>

                  <div class="text-xs font-bold mb-1" style="color: var(--hg-text-primary);">{{ opt.suggestion }}</div>

                  @if (opt.current) {
                    <div class="text-[10px] mb-1" style="color: var(--hg-text-tertiary);">
                      <span class="font-semibold">Currently:</span> {{ opt.current }}
                    </div>
                  }

                  @if (opt.reasoning) {
                    <div class="text-[10px] mb-2 p-2 rounded-lg" style="background: #f8fafc; color: var(--hg-text-secondary);">
                      {{ opt.reasoning }}
                    </div>
                  }

                  <div class="flex items-center justify-between">
                    @if (opt.health_pillars_affected?.length) {
                      <div class="flex gap-1">
                        @for (pillar of opt.health_pillars_affected; track pillar) {
                          <span class="text-[9px] px-1.5 py-0.5 rounded-full" style="background: #ede9fe; color: #6d28d9;">
                            {{ pillar }}
                          </span>
                        }
                      </div>
                    }
                    <button
                      class="text-[10px] font-bold px-3 py-1 rounded-lg transition-all active:scale-95"
                      style="background: var(--hg-brand-bg); color: var(--hg-brand);"
                      (click)="applyOptimization(opt)"
                    >
                      ✅ Apply
                    </button>
                  </div>
                </div>
              }
            }

            <!-- Health correlations -->
            @if (getAnalysis()?.health_correlations?.length > 0) {
              <div class="rounded-2xl p-4" style="background: var(--hg-bg-secondary); border: 1px solid var(--hg-border-light);">
                <div class="text-xs font-bold mb-2" style="color: var(--hg-text-primary);">🔗 Health Correlations</div>
                @for (corr of getAnalysis()!.health_correlations; track $index) {
                  <div class="p-2 rounded-lg mb-2" style="background: var(--hg-bg-primary);">
                    <div class="text-[11px] font-medium" style="color: var(--hg-text-primary);">{{ corr.observation }}</div>
                    <div class="flex items-center gap-2 mt-1">
                      <span class="text-[9px] px-1.5 py-0.5 rounded-full" style="background: #dbeafe; color: #1d4ed8;">
                        {{ corr.data_points }} data points
                      </span>
                      <span class="text-[9px] px-1.5 py-0.5 rounded-full"
                        [style.background]="corr.confidence === 'high' ? '#dcfce7' : corr.confidence === 'moderate' ? '#fef3c7' : '#f1f5f9'"
                        [style.color]="corr.confidence === 'high' ? '#16a34a' : corr.confidence === 'moderate' ? '#b45309' : '#64748b'"
                      >{{ corr.confidence }} confidence</span>
                    </div>
                    @if (corr.suggestion) {
                      <div class="text-[10px] mt-1 italic" style="color: var(--hg-text-tertiary);">💡 {{ corr.suggestion }}</div>
                    }
                  </div>
                }
              </div>
            }

            <!-- Nutrition analysis -->
            @if (getAnalysis()?.nutrition_analysis) {
              <div class="rounded-2xl p-4" style="background: var(--hg-bg-secondary); border: 1px solid var(--hg-border-light);">
                <div class="text-xs font-bold mb-2" style="color: var(--hg-text-primary);">🥗 Nutrition Analysis</div>
                <div class="grid grid-cols-2 gap-2 mb-2">
                  <div class="text-[11px]" style="color: var(--hg-text-secondary);">
                    Avg calories: <span class="font-bold">{{ getAnalysis()!.nutrition_analysis.avg_daily_calories }}</span>
                  </div>
                  <div class="text-[11px]" style="color: var(--hg-text-secondary);">
                    Avg protein: <span class="font-bold">{{ getAnalysis()!.nutrition_analysis.avg_daily_protein }}g</span>
                  </div>
                </div>
                @if (getAnalysis()!.nutrition_analysis.deficiency_risks?.length > 0) {
                  <div class="text-[10px] font-semibold mb-1" style="color: #dc2626;">⚠️ Deficiency Risks:</div>
                  @for (risk of getAnalysis()!.nutrition_analysis.deficiency_risks; track risk.nutrient) {
                    <div class="p-2 rounded-lg mb-1" style="background: #fef2f2;">
                      <div class="text-[11px] font-medium" style="color: #991b1b;">{{ risk.nutrient }}: {{ risk.status }}</div>
                      <div class="text-[10px]" style="color: #b91c1c;">{{ risk.suggestion }}</div>
                    </div>
                  }
                }
                @if (getAnalysis()!.nutrition_analysis.excess_risks?.length > 0) {
                  <div class="text-[10px] font-semibold mb-1 mt-2" style="color: #b45309;">⚠️ Excess Risks:</div>
                  @for (risk of getAnalysis()!.nutrition_analysis.excess_risks; track risk.nutrient) {
                    <div class="p-2 rounded-lg mb-1" style="background: #fefce8;">
                      <div class="text-[11px] font-medium" style="color: #92400e;">{{ risk.nutrient }}: {{ risk.status }}</div>
                      <div class="text-[10px]" style="color: #a16207;">{{ risk.suggestion }}</div>
                    </div>
                  }
                }
              </div>
            }

            <!-- Sleep analysis -->
            @if (getAnalysis()?.sleep_analysis) {
              <div class="rounded-2xl p-4" style="background: var(--hg-bg-secondary); border: 1px solid var(--hg-border-light);">
                <div class="text-xs font-bold mb-2" style="color: var(--hg-text-primary);">😴 Sleep Analysis</div>
                <div class="flex items-center gap-4 mb-2">
                  <div class="text-center">
                    <div class="text-lg font-bold" style="color: var(--hg-text-primary);">{{ getAnalysis()!.sleep_analysis.avg_sleep_hours }}h</div>
                    <div class="text-[9px]" style="color: var(--hg-text-muted);">Average</div>
                  </div>
                  <div class="text-center">
                    <div class="text-lg font-bold" style="color: var(--hg-text-tertiary);">{{ getAnalysis()!.sleep_analysis.target }}h</div>
                    <div class="text-[9px]" style="color: var(--hg-text-muted);">Target</div>
                  </div>
                  @if (getAnalysis()!.sleep_analysis.gap) {
                    <div class="text-center">
                      <div class="text-lg font-bold" style="color: #dc2626;">-{{ getAnalysis()!.sleep_analysis.gap }}h</div>
                      <div class="text-[9px]" style="color: var(--hg-text-muted);">Gap</div>
                    </div>
                  }
                </div>
                @if (getAnalysis()!.sleep_analysis.observation) {
                  <div class="text-[10px]" style="color: var(--hg-text-secondary);">{{ getAnalysis()!.sleep_analysis.observation }}</div>
                }
                @if (getAnalysis()!.sleep_analysis.suggestion) {
                  <div class="text-[10px] mt-1 italic" style="color: var(--hg-brand);">💡 {{ getAnalysis()!.sleep_analysis.suggestion }}</div>
                }
              </div>
            }

            <!-- Weekly goals -->
            @if (getAnalysis()?.weekly_goals?.length > 0) {
              <div class="rounded-2xl p-4" style="background: linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%); border: 1px solid #bbf7d0;">
                <div class="text-xs font-bold mb-2" style="color: #166534;">🎯 This Week's Goals</div>
                @for (goal of getAnalysis()!.weekly_goals; track $index) {
                  <div class="flex items-center gap-2 mb-1.5">
                    <span class="text-[10px]">{{ goal.effort === 'minimal' ? '⚡' : goal.effort === 'low' ? '💪' : '🏋️' }}</span>
                    <span class="text-[11px] font-medium" style="color: #15803d;">{{ goal.goal }}</span>
                  </div>
                }
              </div>
            }

            <!-- Generate new review -->
            <button
              class="w-full py-3 rounded-xl text-xs font-bold transition-all active:scale-[0.97]"
              [style.background]="canGenerateReview() ? 'linear-gradient(135deg, #7c3aed, #3b82f6)' : '#e2e8f0'"
              [style.color]="canGenerateReview() ? 'white' : '#94a3b8'"
              [disabled]="!canGenerateReview() || generatingReview()"
              (click)="generateReview()"
            >
              @if (generatingReview()) {
                <span class="flex items-center justify-center gap-2">
                  <span class="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                  Analyzing...
                </span>
              } @else if (canGenerateReview()) {
                🔄 Generate New Review
              } @else {
                ⏳ Available in {{ daysUntilReview() }} days
              }
            </button>
          </div>
        }
      }

      <!-- ============================================ -->
      <!-- ADD/EDIT SLOT MODAL                          -->
      <!-- ============================================ -->
      @if (showSlotModal()) {
        <div class="fixed inset-0 z-50 flex items-end sm:items-center justify-center">
          <div class="fixed inset-0 bg-black/40 backdrop-blur-sm" (click)="closeSlotModal()"></div>
          <div class="relative z-10 w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl p-5 max-h-[80vh] overflow-y-auto"
               style="box-shadow: 0 -8px 30px rgba(0,0,0,0.12);">
            <div class="text-sm font-bold mb-4" style="color: var(--hg-text-primary);">
              {{ editingSlot() ? 'Edit Slot' : 'Add to your routine' }}
            </div>

            <!-- Time -->
            <div class="mb-3">
              <label class="text-[10px] font-semibold block mb-1" style="color: var(--hg-text-secondary);">Time</label>
              <input
                type="time"
                class="w-full p-2 rounded-lg border text-xs"
                style="border-color: var(--hg-border-light);"
                [ngModel]="slotTime()"
                (ngModelChange)="slotTime.set($event)"
              />
            </div>

            <!-- Category -->
            <div class="mb-3">
              <label class="text-[10px] font-semibold block mb-1" style="color: var(--hg-text-secondary);">Category</label>
              <div class="grid grid-cols-3 gap-1.5">
                @for (cat of categories; track cat.key) {
                  <button
                    class="py-2 rounded-lg text-[10px] font-semibold text-center transition-all"
                    [style.background]="slotCategory() === cat.key ? cat.color + '20' : '#f1f5f9'"
                    [style.color]="slotCategory() === cat.key ? cat.color : '#64748b'"
                    [style.border]="'1px solid ' + (slotCategory() === cat.key ? cat.color + '40' : 'transparent')"
                    (click)="slotCategory.set(cat.key)"
                  >
                    {{ cat.emoji }} {{ cat.label }}
                  </button>
                }
              </div>
            </div>

            <!-- Label -->
            <div class="mb-3">
              <label class="text-[10px] font-semibold block mb-1" style="color: var(--hg-text-secondary);">Label</label>
              <input
                type="text"
                class="w-full p-2 rounded-lg border text-xs"
                style="border-color: var(--hg-border-light);"
                [ngModel]="slotLabel()"
                (ngModelChange)="slotLabel.set($event)"
                [placeholder]="getCategoryLabel(slotCategory())"
              />
            </div>

            <!-- Category-specific fields -->
            @if (slotCategory() === 'meal') {
              <div class="mb-3">
                <label class="text-[10px] font-semibold block mb-1" style="color: var(--hg-text-secondary);">Food items</label>
                <input
                  type="text"
                  class="w-full p-2 rounded-lg border text-xs"
                  style="border-color: var(--hg-border-light);"
                  placeholder="e.g. Dal rice, protein shake"
                  [ngModel]="slotFoodItems()"
                  (ngModelChange)="slotFoodItems.set($event)"
                />
              </div>
              <div class="mb-3">
                <label class="text-[10px] font-semibold block mb-1" style="color: var(--hg-text-secondary);">Include drink?</label>
                <div class="flex gap-2">
                  @for (drink of ['water', 'tea', 'coffee', 'none']; track drink) {
                    <button
                      class="px-3 py-1 rounded-lg text-[10px] font-medium"
                      [style.background]="slotDrink() === drink ? '#dbeafe' : '#f1f5f9'"
                      [style.color]="slotDrink() === drink ? '#1d4ed8' : '#64748b'"
                      (click)="slotDrink.set(drink === 'none' ? '' : drink)"
                    >{{ drink === 'none' ? 'None' : ('💧 ' + drink) }}</button>
                  }
                </div>
              </div>
            }

            @if (slotCategory() === 'supplement') {
              <div class="mb-3">
                <label class="text-[10px] font-semibold block mb-1" style="color: var(--hg-text-secondary);">Supplements</label>
                <input
                  type="text"
                  class="w-full p-2 rounded-lg border text-xs"
                  style="border-color: var(--hg-border-light);"
                  placeholder="e.g. Omega 3, Vitamin D, Ashwagandha"
                  [ngModel]="slotSupplements()"
                  (ngModelChange)="slotSupplements.set($event)"
                />
                <div class="text-[9px] mt-0.5" style="color: var(--hg-text-muted);">Comma-separated</div>
              </div>
            }

            @if (slotCategory() === 'exercise') {
              <div class="grid grid-cols-2 gap-2 mb-3">
                <div>
                  <label class="text-[10px] font-semibold block mb-1" style="color: var(--hg-text-secondary);">Type</label>
                  <input
                    type="text"
                    class="w-full p-2 rounded-lg border text-xs"
                    style="border-color: var(--hg-border-light);"
                    placeholder="e.g. Walking"
                    [ngModel]="slotExerciseType()"
                    (ngModelChange)="slotExerciseType.set($event)"
                  />
                </div>
                <div>
                  <label class="text-[10px] font-semibold block mb-1" style="color: var(--hg-text-secondary);">Duration (min)</label>
                  <input
                    type="number"
                    class="w-full p-2 rounded-lg border text-xs"
                    style="border-color: var(--hg-border-light);"
                    [ngModel]="slotExerciseDuration()"
                    (ngModelChange)="slotExerciseDuration.set($event)"
                  />
                </div>
              </div>
              <div class="mb-3">
                <label class="text-[10px] font-semibold block mb-1" style="color: var(--hg-text-secondary);">Intensity</label>
                <div class="flex gap-2">
                  @for (intensity of ['light', 'moderate', 'intense']; track intensity) {
                    <button
                      class="flex-1 py-1.5 rounded-lg text-[10px] font-medium text-center"
                      [style.background]="slotExerciseIntensity() === intensity ? '#dbeafe' : '#f1f5f9'"
                      [style.color]="slotExerciseIntensity() === intensity ? '#1d4ed8' : '#64748b'"
                      (click)="slotExerciseIntensity.set(intensity)"
                    >{{ intensity | titlecase }}</button>
                  }
                </div>
              </div>
            }

            <!-- Notes -->
            <div class="mb-3">
              <label class="text-[10px] font-semibold block mb-1" style="color: var(--hg-text-secondary);">Notes (optional)</label>
              <input
                type="text"
                class="w-full p-2 rounded-lg border text-xs"
                style="border-color: var(--hg-border-light);"
                placeholder="Any notes..."
                [ngModel]="slotNotes()"
                (ngModelChange)="slotNotes.set($event)"
              />
            </div>

            <!-- Optional toggle -->
            <div class="flex items-center gap-2 mb-3">
              <button
                class="w-5 h-5 rounded border flex items-center justify-center text-xs"
                [style.background]="slotOptional() ? 'var(--hg-brand)' : 'white'"
                [style.border-color]="slotOptional() ? 'var(--hg-brand)' : 'var(--hg-border-light)'"
                [style.color]="slotOptional() ? 'white' : 'transparent'"
                (click)="slotOptional.set(!slotOptional())"
              >✓</button>
              <span class="text-xs" style="color: var(--hg-text-secondary);">Mark as optional</span>
            </div>

            <!-- Auto-log to diary toggle -->
            @if (['meal', 'supplement', 'exercise', 'water'].includes(slotCategory())) {
              <div class="flex items-center gap-2 mb-4 p-2.5 rounded-xl" style="background: #f0fdf4; border: 1px solid #bbf7d0;">
                <button
                  class="w-5 h-5 rounded border flex items-center justify-center text-xs"
                  [style.background]="slotAutoLog() ? '#16a34a' : 'white'"
                  [style.border-color]="slotAutoLog() ? '#16a34a' : 'var(--hg-border-light)'"
                  [style.color]="slotAutoLog() ? 'white' : 'transparent'"
                  (click)="slotAutoLog.set(!slotAutoLog())"
                >✓</button>
                <div>
                  <span class="text-xs font-medium" style="color: #166534;">🔄 Auto-log to diary daily</span>
                  <div class="text-[9px]" style="color: #15803d;">This slot will auto-create diary entries at its scheduled time</div>
                </div>
              </div>
            }

            <!-- Actions -->
            <div class="flex gap-2">
              <button
                class="flex-1 py-2.5 rounded-xl text-xs font-bold"
                style="background: #f1f5f9; color: #64748b;"
                (click)="closeSlotModal()"
              >Cancel</button>
              <button
                class="flex-1 py-2.5 rounded-xl text-xs font-bold text-white"
                style="background: var(--hg-brand);"
                (click)="confirmSlot()"
              >
                {{ editingSlot() ? 'Update Slot' : 'Add to Routine' }}
              </button>
            </div>
          </div>
        </div>
      }

      <!-- Toast notification -->
      @if (toastMessage()) {
        <div class="fixed bottom-20 left-4 right-4 z-50 flex justify-center animate-fade-in">
          <div class="px-4 py-2.5 rounded-xl text-xs font-semibold text-white shadow-lg"
               style="background: #1e293b;">
            {{ toastMessage() }}
          </div>
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; }
    .animate-fade-in {
      animation: fadeIn 0.3s ease;
    }
    @keyframes fadeIn {
      from { opacity: 0; transform: translateY(8px); }
      to { opacity: 1; transform: translateY(0); }
    }
  `],
})
export class RoutineComponent implements OnInit {
  private routineService = inject(RoutineService);
  private profileService = inject(HealthProfileService);
  private router = inject(Router);
  private supabase = inject(SupabaseService);
  private medsService = inject(MedicationsService);
  private autoLogService = inject(RoutineAutoLogService);

  // ============================
  // Tab State
  // ============================
  tabs = [
    { id: 'blueprint', emoji: '📋', label: 'Blueprint' },
    { id: 'checkin', emoji: '📊', label: 'Check-in' },
    { id: 'review', emoji: '🧠', label: 'AI Review' },
  ];
  activeTab = signal<string>('blueprint');

  // ============================
  // Blueprint State
  // ============================
  blueprint = signal<Blueprint | null>(null);
  loadingBlueprint = signal(true);
  editMode = signal(false);
  savingBlueprint = signal(false);
  generatingBlueprint = signal(false);
  aiObservations = signal<string[]>([]);

  blueprintName = signal('My Daily Routine');
  blueprintType = signal<'daily' | 'weekday' | 'weekend'>('daily');
  editSlots = signal<TimeSlot[]>([]);

  // Targets
  waterTarget = signal(8);
  sleepTarget = signal(7.5);
  exerciseTarget = signal(30);
  calorieTarget = signal<number | null>(null);
  proteinTarget = signal<number | null>(null);

  routineTypes = [
    { value: 'daily' as const, label: 'Same every day' },
    { value: 'weekday' as const, label: 'Weekday' },
    { value: 'weekend' as const, label: 'Weekend' },
  ];

  // ============================
  // Slot Modal State
  // ============================
  showSlotModal = signal(false);
  editingSlot = signal<TimeSlot | null>(null);
  slotTime = signal('08:00');
  slotCategory = signal<string>('meal');
  slotLabel = signal('');
  slotFoodItems = signal('');
  slotDrink = signal('');
  slotSupplements = signal('');
  slotExerciseType = signal('');
  slotExerciseDuration = signal(30);
  slotExerciseIntensity = signal('moderate');
  slotNotes = signal('');
  slotOptional = signal(false);
  slotAutoLog = signal(true);

  categories = Object.entries(CATEGORY_CONFIG).map(([key, cfg]) => ({
    key, ...cfg,
  }));

  // ============================
  // Natural Language Input State
  // ============================
  nlInput = signal('');
  nlInterpreting = signal(false);
  nlInterpretedSlots = signal<TimeSlot[]>([]);
  nlAssumptions = signal<string[]>([]);
  nlClarification = signal<{ question: string; options: string[] } | null>(null);

  // ============================
  // Check-in State
  // ============================
  loadingCheckin = signal(true);
  savingCheckin = signal(false);
  checkinSlotStatus = signal<Record<string, SlotStatus>>({});
  autoData = signal<AutoData | null>(null);
  morningEnergy = signal<string | null>(null);
  afternoonEnergy = signal<string | null>(null);
  eveningEnergy = signal<string | null>(null);
  overallMood = signal<string | null>(null);

  skipReasons = SKIP_REASONS;
  energyPeriods = [
    { key: 'morning', label: 'Morning' },
    { key: 'afternoon', label: 'Afternoon' },
    { key: 'evening', label: 'Evening' },
  ];
  energyLevels = ['low', 'medium', 'high'];
  moods = [
    { value: 'poor', emoji: '😞', label: 'Poor' },
    { value: 'okay', emoji: '😐', label: 'Okay' },
    { value: 'good', emoji: '😊', label: 'Good' },
    { value: 'great', emoji: '😁', label: 'Great' },
  ];

  // ============================
  // Review State
  // ============================
  latestReview = signal<RoutineReview | null>(null);
  loadingReview = signal(true);
  generatingReview = signal(false);

  // ============================
  // Toast
  // ============================
  toastMessage = signal('');

  // ============================
  // Computed
  // ============================

  groupedSlots = computed(() => {
    const slots = this.editMode() ? this.editSlots() : (this.blueprint()?.time_slots || []);
    return this.groupSlotsByPeriod(slots);
  });

  checkinGroupedSlots = computed(() => {
    const slots = this.blueprint()?.time_slots || [];
    return this.groupSlotsByPeriod(slots);
  });

  targetsList = computed(() => {
    const bp = this.blueprint();
    return [
      { key: 'water', emoji: '💧', label: 'Water', value: this.editMode() ? this.waterTarget() : (bp?.water_target_glasses || 8), unit: 'glasses' },
      { key: 'sleep', emoji: '😴', label: 'Sleep', value: this.editMode() ? this.sleepTarget() : (bp?.sleep_target_hours || 7.5), unit: 'hrs' },
      { key: 'exercise', emoji: '🏃', label: 'Exercise', value: this.editMode() ? this.exerciseTarget() : (bp?.exercise_target_minutes || 30), unit: 'min' },
      { key: 'calories', emoji: '🔥', label: 'Calories', value: this.editMode() ? this.calorieTarget() : bp?.calorie_target, unit: 'cal' },
      { key: 'protein', emoji: '💪', label: 'Protein', value: this.editMode() ? this.proteinTarget() : bp?.protein_target_g, unit: 'g' },
    ].filter(t => t.value != null);
  });

  checkinAdherence = computed(() => {
    const statuses = Object.values(this.checkinSlotStatus());
    if (statuses.length === 0) return 0;
    const completed = statuses.filter(s => s.status === 'done' || s.status === 'modified').length;
    return Math.round((completed / statuses.length) * 100);
  });

  checkinCompleted = computed(() => {
    return Object.values(this.checkinSlotStatus()).filter(s => s.status === 'done' || s.status === 'modified').length;
  });

  checkinTotal = computed(() => {
    return Object.values(this.checkinSlotStatus()).length;
  });

  todayFormatted = computed(() => {
    return new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'short', year: 'numeric' });
  });

  // ============================
  // Lifecycle
  // ============================

  async ngOnInit() {
    await this.loadBlueprint();
    this.loadCheckin();
    this.loadReview();
  }

  // ============================
  // Blueprint Methods
  // ============================

  async loadBlueprint() {
    this.loadingBlueprint.set(true);
    try {
      const bp = await this.routineService.getActiveBlueprint();
      this.blueprint.set(bp);
      if (bp) {
        this.blueprintName.set(bp.name);
        this.blueprintType.set(bp.routine_type);
        this.editSlots.set([...bp.time_slots]);
        this.waterTarget.set(bp.water_target_glasses);
        this.sleepTarget.set(bp.sleep_target_hours);
        this.exerciseTarget.set(bp.exercise_target_minutes);
        this.calorieTarget.set(bp.calorie_target);
        this.proteinTarget.set(bp.protein_target_g);
      }
    } catch (e) {
      console.error('Failed to load blueprint:', e);
    } finally {
      this.loadingBlueprint.set(false);
    }
  }

  enterEditMode() {
    const bp = this.blueprint();
    if (bp) {
      this.editSlots.set([...bp.time_slots]);
      this.blueprintName.set(bp.name);
      this.blueprintType.set(bp.routine_type);
      this.waterTarget.set(bp.water_target_glasses);
      this.sleepTarget.set(bp.sleep_target_hours);
      this.exerciseTarget.set(bp.exercise_target_minutes);
      this.calorieTarget.set(bp.calorie_target);
      this.proteinTarget.set(bp.protein_target_g);
    }
    this.editMode.set(true);
  }

  startManualBuild() {
    this.editSlots.set([]);
    this.blueprintName.set('My Daily Routine');
    this.blueprintType.set('daily');
    this.waterTarget.set(8);
    this.sleepTarget.set(7.5);
    this.exerciseTarget.set(30);
    this.calorieTarget.set(null);
    this.proteinTarget.set(null);
    this.editMode.set(true);
  }

  async saveBlueprint() {
    this.savingBlueprint.set(true);
    try {
      const bp = this.blueprint();
      if (bp) {
        // Update existing
        const updated = await this.routineService.updateBlueprint(bp.id, {
          name: this.blueprintName(),
          time_slots: this.editSlots(),
          water_target_glasses: this.waterTarget(),
          sleep_target_hours: this.sleepTarget(),
          exercise_target_minutes: this.exerciseTarget(),
          calorie_target: this.calorieTarget(),
          protein_target_g: this.proteinTarget(),
        });
        this.blueprint.set(updated);
      } else {
        // Create new
        const created = await this.routineService.saveBlueprint({
          name: this.blueprintName(),
          routineType: this.blueprintType(),
          timeSlots: this.editSlots(),
          waterTarget: this.waterTarget(),
          sleepTarget: this.sleepTarget(),
          exerciseTarget: this.exerciseTarget(),
          calorieTarget: this.calorieTarget(),
          proteinTarget: this.proteinTarget(),
        });
        this.blueprint.set(created);
      }
      this.editMode.set(false);
      this.showToast('✅ Routine saved!');
    } catch (e) {
      console.error('Failed to save blueprint:', e);
      this.showToast('❌ Failed to save routine');
    } finally {
      this.savingBlueprint.set(false);
    }
  }

  async generateAIBlueprint() {
    this.generatingBlueprint.set(true);
    try {
      const result = await this.routineService.generateBlueprint();
      if (result?.blueprint) {
        const bp = result.blueprint;
        this.editSlots.set(
          (bp.time_slots || []).map((s: any) => ({
            id: s.id || this.routineService.generateSlotId(),
            time: s.time,
            label: s.label,
            category: s.category || 'custom',
            details: s.details || {},
            is_optional: s.is_optional || false,
          }))
        );
        this.blueprintName.set(bp.suggested_name || 'My Daily Routine');
        this.blueprintType.set(bp.routine_type || 'daily');
        if (bp.targets) {
          this.waterTarget.set(bp.targets.water_glasses || 8);
          this.sleepTarget.set(bp.targets.sleep_hours || 7.5);
          this.exerciseTarget.set(bp.targets.exercise_minutes || 30);
          this.calorieTarget.set(bp.targets.calories || null);
          this.proteinTarget.set(bp.targets.protein_g || null);
        }
        this.aiObservations.set(bp.observations || []);
        this.editMode.set(true);
        this.showToast('✨ AI generated your routine! Review and save.');
      }
    } catch (e) {
      console.error('Failed to generate blueprint:', e);
      this.showToast('❌ Failed to generate routine');
    } finally {
      this.generatingBlueprint.set(false);
    }
  }

  // ============================
  // Slot Modal Methods
  // ============================

  openAddSlot() {
    this.editingSlot.set(null);
    this.slotTime.set('08:00');
    this.slotCategory.set('meal');
    this.slotLabel.set('');
    this.slotFoodItems.set('');
    this.slotDrink.set('');
    this.slotSupplements.set('');
    this.slotExerciseType.set('');
    this.slotExerciseDuration.set(30);
    this.slotExerciseIntensity.set('moderate');
    this.slotNotes.set('');
    this.slotOptional.set(false);
    this.slotAutoLog.set(true);
    this.showSlotModal.set(true);
  }

  openEditSlot(slot: TimeSlot) {
    this.editingSlot.set(slot);
    this.slotTime.set(slot.time);
    this.slotCategory.set(slot.category);
    this.slotLabel.set(slot.label);
    this.slotFoodItems.set(slot.details?.food_items?.join(', ') || '');
    this.slotDrink.set(slot.details?.drink || '');
    this.slotSupplements.set(slot.details?.supplements?.join(', ') || '');
    this.slotExerciseType.set(slot.details?.exercise_type || '');
    this.slotExerciseDuration.set(slot.details?.exercise_duration || 30);
    this.slotExerciseIntensity.set(slot.details?.exercise_intensity || 'moderate');
    this.slotNotes.set(slot.details?.notes || '');
    this.slotOptional.set(slot.is_optional);
    this.slotAutoLog.set(slot.is_auto_log ?? false);
    this.showSlotModal.set(true);
  }

  closeSlotModal() {
    this.showSlotModal.set(false);
    this.editingSlot.set(null);
  }

  confirmSlot() {
    const details: TimeSlotDetails = {};
    const cat = this.slotCategory();

    if (cat === 'meal') {
      const items = this.slotFoodItems().split(',').map(s => s.trim()).filter(Boolean);
      if (items.length) details.food_items = items;
      if (this.slotDrink()) details.drink = this.slotDrink();
    }
    if (cat === 'supplement') {
      const supps = this.slotSupplements().split(',').map(s => s.trim()).filter(Boolean);
      if (supps.length) details.supplements = supps;
    }
    if (cat === 'exercise') {
      details.exercise_type = this.slotExerciseType() || 'Exercise';
      details.exercise_duration = this.slotExerciseDuration();
      details.exercise_intensity = this.slotExerciseIntensity();
    }
    if (this.slotNotes()) details.notes = this.slotNotes();

    // Build auto-log config from slot details
    const isAutoLogCategory = ['meal', 'supplement', 'exercise', 'water'].includes(cat);
    const shouldAutoLog = isAutoLogCategory && this.slotAutoLog();
    let autoLogConfig: AutoLogConfig | undefined;

    if (shouldAutoLog) {
      autoLogConfig = this.buildAutoLogConfigFromSlot(cat, details, this.slotLabel() || this.getCategoryLabel(cat), this.slotTime());
    }

    // Preserve existing auto_log_config if editing and slot already had one
    const existingSlot = this.editingSlot();
    if (shouldAutoLog && existingSlot?.auto_log_config && !autoLogConfig?.diary_entries?.length) {
      autoLogConfig = existingSlot.auto_log_config;
    }

    const slot: TimeSlot = {
      id: existingSlot?.id || this.routineService.generateSlotId(),
      time: this.slotTime(),
      label: this.slotLabel() || this.getCategoryLabel(cat),
      category: cat as any,
      details,
      is_optional: this.slotOptional(),
      is_auto_log: shouldAutoLog,
      auto_log_config: shouldAutoLog ? autoLogConfig : undefined,
    };

    const existing = this.editingSlot();
    if (existing) {
      // Update existing slot
      this.editSlots.update(slots =>
        slots.map(s => s.id === existing.id ? slot : s).sort((a, b) => a.time.localeCompare(b.time))
      );
    } else {
      // Add new
      this.editSlots.update(slots =>
        [...slots, slot].sort((a, b) => a.time.localeCompare(b.time))
      );
    }

    this.closeSlotModal();
  }

  removeSlot(slotId: string) {
    this.editSlots.update(slots => slots.filter(s => s.id !== slotId));
  }

  updateTarget(key: string, value: number) {
    switch (key) {
      case 'water': this.waterTarget.set(value); break;
      case 'sleep': this.sleepTarget.set(value); break;
      case 'exercise': this.exerciseTarget.set(value); break;
      case 'calories': this.calorieTarget.set(value || null); break;
      case 'protein': this.proteinTarget.set(value || null); break;
    }
  }

  // ============================
  // Check-in Methods
  // ============================

  async loadCheckin() {
    this.loadingCheckin.set(true);
    try {
      const bp = this.blueprint();
      if (!bp) {
        this.loadingCheckin.set(false);
        return;
      }

      const today = new Date().toISOString().split('T')[0];
      const [existing, autoPopulated, autoDataResult] = await Promise.all([
        this.routineService.getTodayCheckin(),
        this.routineService.autoPopulateCheckin(today, bp),
        this.routineService.getAutoData(today),
      ]);

      if (existing) {
        // Use existing check-in data, merged with auto-population for pending slots
        const merged: Record<string, SlotStatus> = { ...autoPopulated };
        for (const [key, val] of Object.entries(existing.slot_status)) {
          if ((val as SlotStatus).status !== 'pending') {
            merged[key] = val as SlotStatus;
          }
        }
        this.checkinSlotStatus.set(merged);
        this.morningEnergy.set(existing.morning_energy);
        this.afternoonEnergy.set(existing.afternoon_energy);
        this.eveningEnergy.set(existing.evening_energy);
        this.overallMood.set(existing.overall_mood);
      } else {
        this.checkinSlotStatus.set(autoPopulated);
      }
      this.autoData.set(autoDataResult);
    } catch (e) {
      console.error('Failed to load check-in:', e);
    } finally {
      this.loadingCheckin.set(false);
    }
  }

  getCheckinSlotStatus(slotId: string): string {
    return this.checkinSlotStatus()[slotId]?.status || 'pending';
  }

  cycleSlotStatus(slotId: string) {
    const order = ['pending', 'done', 'skipped', 'modified'];
    const current = this.getCheckinSlotStatus(slotId);
    const nextIdx = (order.indexOf(current) + 1) % order.length;
    this.checkinSlotStatus.update(statuses => ({
      ...statuses,
      [slotId]: { ...statuses[slotId], status: order[nextIdx] as any },
    }));
  }

  markAllDone() {
    const bp = this.blueprint();
    if (!bp) return;
    const updated: Record<string, SlotStatus> = {};
    for (const slot of bp.time_slots) {
      updated[slot.id] = { status: 'done' };
    }
    this.checkinSlotStatus.set(updated);
  }

  markPendingAsModified() {
    this.checkinSlotStatus.update(statuses => {
      const updated = { ...statuses };
      for (const [key, val] of Object.entries(updated)) {
        if (val.status === 'pending') {
          updated[key] = { ...val, status: 'modified' };
        }
      }
      return updated;
    });
  }

  getSlotReason(slotId: string): string {
    return this.checkinSlotStatus()[slotId]?.reason || '';
  }

  setSlotReason(slotId: string, reason: string) {
    this.checkinSlotStatus.update(statuses => ({
      ...statuses,
      [slotId]: { ...statuses[slotId], reason },
    }));
  }

  getSlotModification(slotId: string): string {
    return this.checkinSlotStatus()[slotId]?.modification || '';
  }

  setSlotModification(slotId: string, modification: string) {
    this.checkinSlotStatus.update(statuses => ({
      ...statuses,
      [slotId]: { ...statuses[slotId], modification },
    }));
  }

  // ============================
  // Auto-Log Undo / Skip / Disable
  // ============================

  async undoSlotAutoLog(slotId: string): Promise<void> {
    const pid = this.profileService.activeProfileId();
    if (!pid) return;
    const today = new Date().toISOString().split('T')[0];
    try {
      await this.autoLogService.undoAutoLog(pid, slotId, today);
      this.showToast('↩️ Auto-logged entries removed');
    } catch (err) {
      console.error('[Routine] Undo auto-log failed:', err);
      this.showToast('❌ Failed to undo auto-log');
    }
  }

  async skipSlotAutoLog(slotId: string): Promise<void> {
    const pid = this.profileService.activeProfileId();
    const bp = this.blueprint();
    if (!pid || !bp) return;
    try {
      await this.autoLogService.skipSlotToday(pid, bp.id, slotId);
      this.showToast('⏭️ Slot skipped for today');
    } catch (err) {
      console.error('[Routine] Skip auto-log failed:', err);
      this.showToast('❌ Failed to skip slot');
    }
  }

  async disableSlotAutoLog(slotId: string): Promise<void> {
    const bp = this.blueprint();
    if (!bp) return;
    try {
      await this.autoLogService.disableAutoLogForSlot(bp.id, slotId);
      // Update local state
      const updatedSlots = bp.time_slots.map(s =>
        s.id === slotId ? { ...s, is_auto_log: false, auto_log_config: undefined } : s
      );
      this.blueprint.set({ ...bp, time_slots: updatedSlots });
      this.showToast('🚫 Auto-log disabled for this slot');
    } catch (err) {
      console.error('[Routine] Disable auto-log failed:', err);
      this.showToast('❌ Failed to disable auto-log');
    }
  }

  getEnergy(period: string): string | null {
    switch (period) {
      case 'morning': return this.morningEnergy();
      case 'afternoon': return this.afternoonEnergy();
      case 'evening': return this.eveningEnergy();
      default: return null;
    }
  }

  setEnergy(period: string, level: string) {
    switch (period) {
      case 'morning': this.morningEnergy.set(level); break;
      case 'afternoon': this.afternoonEnergy.set(level); break;
      case 'evening': this.eveningEnergy.set(level); break;
    }
  }

  async saveCheckin() {
    this.savingCheckin.set(true);
    try {
      const today = new Date().toISOString().split('T')[0];
      const bp = this.blueprint();
      await this.routineService.saveCheckin({
        date: today,
        blueprintId: bp?.id || null,
        slotStatus: this.checkinSlotStatus(),
        deviations: [],
        morningEnergy: this.morningEnergy(),
        afternoonEnergy: this.afternoonEnergy(),
        eveningEnergy: this.eveningEnergy(),
        overallMood: this.overallMood(),
        autoData: this.autoData() || {},
      });
      this.showToast('✅ Check-in saved!');
    } catch (e) {
      console.error('Failed to save check-in:', e);
      this.showToast('❌ Failed to save check-in');
    } finally {
      this.savingCheckin.set(false);
    }
  }

  // ============================
  // Review Methods
  // ============================

  async loadReview() {
    this.loadingReview.set(true);
    try {
      const review = await this.routineService.getLatestReview();
      this.latestReview.set(review);
    } catch (e) {
      console.error('Failed to load review:', e);
    } finally {
      this.loadingReview.set(false);
    }
  }

  getAnalysis(): any {
    return this.latestReview()?.analysis || null;
  }

  canGenerateReview(): boolean {
    return this.routineService.canGenerateReview(this.latestReview());
  }

  daysUntilReview(): number {
    const review = this.latestReview();
    if (!review) return 0;
    const lastDate = new Date(review.created_at);
    const daysSince = (Date.now() - lastDate.getTime()) / (1000 * 60 * 60 * 24);
    return Math.max(0, Math.ceil(7 - daysSince));
  }

  async generateReview() {
    this.generatingReview.set(true);
    try {
      const result = await this.routineService.generateReview('weekly');
      if (result) {
        this.latestReview.set(result);
        this.showToast('🧠 AI Review generated!');
      }
    } catch (e) {
      console.error('Failed to generate review:', e);
      this.showToast('❌ Failed to generate review');
    } finally {
      this.generatingReview.set(false);
    }
  }

  async applyOptimization(opt: any) {
    const bp = this.blueprint();
    if (!bp) return;
    try {
      const updated = await this.routineService.applyOptimization(bp, opt);
      this.blueprint.set(updated);
      this.showToast(`✅ Applied: ${opt.suggestion?.substring(0, 50)}...`);
    } catch (e) {
      console.error('Failed to apply optimization:', e);
      this.showToast('❌ Failed to apply optimization');
    }
  }

  formatReviewDate(date: string): string {
    return new Date(date + 'T00:00:00').toLocaleDateString('en-IN', {
      day: 'numeric', month: 'short', year: 'numeric',
    });
  }

  // ============================
  // Helpers
  // ============================

  getCategoryEmoji(category: string): string {
    return CATEGORY_CONFIG[category]?.emoji || '📝';
  }

  getCategoryLabel(category: string): string {
    return CATEGORY_CONFIG[category]?.label || 'Custom';
  }

  getStatusEmoji(status: string): string {
    return STATUS_CONFIG[status]?.emoji || '⏳';
  }

  getStatusLabel(status: string): string {
    return STATUS_CONFIG[status]?.label || 'Pending';
  }

  getStatusBg(status: string): string {
    const colors: Record<string, string> = {
      done: '#dcfce7', skipped: '#fee2e2', modified: '#fef3c7', partial: '#ffedd5', pending: '#f1f5f9',
    };
    return colors[status] || '#f1f5f9';
  }

  getSlotStatusBg(status: string): string {
    const colors: Record<string, string> = {
      done: '#f0fdf4', skipped: '#fef2f2', modified: '#fffbeb', partial: '#fff7ed', pending: 'var(--hg-bg-secondary)',
    };
    return colors[status] || 'var(--hg-bg-secondary)';
  }

  getSlotStatusBorder(status: string): string {
    const colors: Record<string, string> = {
      done: '#bbf7d0', skipped: '#fecaca', modified: '#fde68a', partial: '#fed7aa', pending: 'var(--hg-border-light)',
    };
    return colors[status] || 'var(--hg-border-light)';
  }

  getStatusChipBg(status: string): string {
    const colors: Record<string, string> = {
      done: '#dcfce7', skipped: '#fee2e2', modified: '#fef3c7', partial: '#ffedd5', pending: '#f1f5f9',
    };
    return colors[status] || '#f1f5f9';
  }

  getStatusChipColor(status: string): string {
    const colors: Record<string, string> = {
      done: '#16a34a', skipped: '#dc2626', modified: '#b45309', partial: '#ea580c', pending: '#94a3b8',
    };
    return colors[status] || '#94a3b8';
  }

  private groupSlotsByPeriod(slots: TimeSlot[]): { label: string; slots: TimeSlot[] }[] {
    const morning: TimeSlot[] = [];
    const afternoon: TimeSlot[] = [];
    const evening: TimeSlot[] = [];
    const night: TimeSlot[] = [];

    for (const slot of slots) {
      const hour = parseInt(slot.time.split(':')[0], 10);
      if (hour < 12) morning.push(slot);
      else if (hour < 17) afternoon.push(slot);
      else if (hour < 21) evening.push(slot);
      else night.push(slot);
    }

    const groups: { label: string; slots: TimeSlot[] }[] = [];
    if (morning.length) groups.push({ label: 'Morning', slots: morning });
    if (afternoon.length) groups.push({ label: 'Afternoon', slots: afternoon });
    if (evening.length) groups.push({ label: 'Evening', slots: evening });
    if (night.length) groups.push({ label: 'Night', slots: night });

    return groups;
  }

  private showToast(message: string) {
    this.toastMessage.set(message);
    setTimeout(() => this.toastMessage.set(''), 3000);
  }

  // ============================
  // Natural Language Interpretation
  // ============================

  async interpretNLInput(): Promise<void> {
    const input = this.nlInput().trim();
    if (!input || this.nlInterpreting()) return;

    this.nlInterpreting.set(true);
    this.nlInterpretedSlots.set([]);
    this.nlAssumptions.set([]);
    this.nlClarification.set(null);

    try {
      // Gather context for the AI
      const meds = await this.medsService.loadCurrentMedications().catch(() => []);
      const existingSlots = this.editSlots();

      const { data, error } = await this.supabase.functions().invoke('interpret-routine-item', {
        body: {
          profile_id: this.profileService.activeProfileId(),
          input_text: input,
          existing_medications: meds.map(m => ({
            id: m.id,
            name: m.medication_name,
            dosage: m.dosage,
            frequency: m.frequency,
          })),
          existing_custom_meals: [],
          existing_slots: existingSlots.map(s => ({
            time: s.time, category: s.category, label: s.label,
          })),
        },
      });

      if (error) throw error;

      const result = data as any;

      if (result.clarification_needed) {
        this.nlClarification.set(result.clarification_needed);
        return;
      }

      if (result.interpreted_slots?.length) {
        const slots: TimeSlot[] = result.interpreted_slots.map((s: any) => ({
          id: this.routineService.generateSlotId(),
          time: s.time || '08:00',
          label: s.label || 'Untitled',
          category: s.category || 'custom',
          details: s.details || {},
          is_optional: s.is_optional || false,
          is_auto_log: s.is_auto_log ?? true,
          auto_log_config: s.auto_log_config || undefined,
        }));
        this.nlInterpretedSlots.set(slots);
        this.nlAssumptions.set(result.assumptions_made || []);
      } else {
        this.showToast('🤔 Could not interpret input. Try being more specific.');
      }
    } catch (err) {
      console.error('[Routine] NL interpretation error:', err);
      this.showToast('❌ AI interpretation failed');
    } finally {
      this.nlInterpreting.set(false);
    }
  }

  acceptNLSlots(): void {
    const slots = this.nlInterpretedSlots();
    if (!slots.length) return;

    this.editSlots.update(existing =>
      [...existing, ...slots].sort((a, b) => a.time.localeCompare(b.time))
    );

    this.nlInterpretedSlots.set([]);
    this.nlAssumptions.set([]);
    this.nlInput.set('');
    this.showToast(`✅ Added ${slots.length} slot(s) to routine`);
  }

  removeNLSlot(slotId: string): void {
    this.nlInterpretedSlots.update(slots => slots.filter(s => s.id !== slotId));
  }

  answerClarification(answer: string): void {
    this.nlClarification.set(null);
    // Re-run interpretation with the answer appended
    const originalInput = this.nlInput();
    this.nlInput.set(`${originalInput} (${answer})`);
    this.interpretNLInput();
  }

  // ============================
  // Auto-Log Config Builder
  // ============================

  private buildAutoLogConfigFromSlot(category: string, details: TimeSlotDetails, label: string, time: string): AutoLogConfig {
    const entries: AutoLogEntry[] = [];

    switch (category) {
      case 'meal': {
        const foodItems = details.food_items || [];
        if (foodItems.length) {
          // Create one food entry for the meal
          entries.push({
            type: 'food',
            name: foodItems.join(', '),
            meal_slot: this.inferMealSlot(time),
          });
        }
        if (details.drink && details.drink !== 'none') {
          entries.push({
            type: 'drink',
            name: details.drink,
            quantity_ml: 250,
            glasses: 1,
          });
        }
        break;
      }
      case 'supplement': {
        const supps = details.supplements || [];
        for (const supp of supps) {
          entries.push({
            type: 'supplement',
            name: supp,
          });
        }
        break;
      }
      case 'exercise': {
        entries.push({
          type: 'exercise',
          name: details.exercise_type || label,
          duration_minutes: details.exercise_duration || 30,
          intensity: details.exercise_intensity || 'moderate',
        });
        break;
      }
      case 'water': {
        entries.push({
          type: 'drink',
          name: 'Water',
          quantity_ml: 250,
          glasses: 1,
        });
        break;
      }
    }

    return { diary_entries: entries };
  }

  private inferMealSlot(time: string): string {
    const hour = parseInt(time.split(':')[0], 10);
    if (hour >= 5 && hour < 11) return 'breakfast';
    if (hour >= 11 && hour < 15) return 'lunch';
    if (hour >= 15 && hour < 18) return 'snack';
    if (hour >= 18 && hour <= 23) return 'dinner';
    return 'snack';
  }
}
