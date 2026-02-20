import { Component, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ProfileService } from '../../../core/services/profile.service';
import { NotificationService } from '../../../core/services/notification.service';
import {
  FamilyHistoryEntry,
  FamilyConditionJSON,
  FAMILY_RELATIONS,
  FAMILY_RELATION_LABELS,
} from '../../../core/models/family-history.model';
import { MASTER_CONDITIONS } from '../../../core/constants/conditions';

interface FamilyMemberUI {
  relation: string;
  relationLabel: string;
  is_alive: boolean;
  age_of_death?: number;
  cause_of_death?: string;
  conditions: { condition_name: string; selected: boolean; age_of_onset?: number }[];
  isOpen: boolean;
  isDynamic: boolean; // for siblings
}

@Component({
  selector: 'app-family-history-step',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div>
      <h2 class="text-lg font-semibold font-display mb-1" style="color: var(--hg-text-primary);">Family History</h2>
      <p class="text-sm mb-6" style="color: var(--hg-text-secondary);">Record health conditions of your family members</p>

      <div class="space-y-2">
        @for (member of members(); track member.relation; let i = $index) {
          <div class="border border-[var(--hg-border-light)] rounded-lg overflow-hidden">
            <!-- Accordion header -->
            <button (click)="toggleMember(i)" type="button"
              class="w-full flex items-center justify-between px-4 py-3 hover:bg-[var(--hg-bg-tertiary)] transition-colors">
              <div class="flex items-center gap-3">
                <span class="text-sm font-medium" style="color: var(--hg-text-primary);">{{ member.relationLabel }}</span>
                @if (getSelectedConditionCount(member) > 0) {
                  <span class="text-xs bg-primary-100 text-primary-700 px-2 py-0.5 rounded-full">
                    {{ getSelectedConditionCount(member) }} condition{{ getSelectedConditionCount(member) !== 1 ? 's' : '' }}
                  </span>
                }
              </div>
              <div class="flex items-center gap-2">
                @if (member.isDynamic) {
                  <button (click)="removeMember(i); $event.stopPropagation()" type="button"
                    class="p-1 hover:text-red-500 rounded" style="color: var(--hg-text-tertiary);">
                    <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16"/>
                    </svg>
                  </button>
                }
                <svg class="w-5 h-5 transition-transform" style="color: var(--hg-text-tertiary);"
                  [class.rotate-180]="member.isOpen"
                  fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>
                </svg>
              </div>
            </button>

            <!-- Accordion body -->
            @if (member.isOpen) {
              <div class="px-4 pb-4 border-t border-[var(--hg-border-light)] pt-3 space-y-4">
                <!-- Alive/Deceased toggle -->
                <div class="flex items-center gap-4">
                  <label class="flex items-center gap-2 cursor-pointer">
                    <input type="radio" [name]="'alive_' + i" [checked]="member.is_alive" (change)="member.is_alive = true; onDataChange()"
                      class="text-primary-600 focus:ring-primary-500" />
                    <span class="text-sm" style="color: var(--hg-text-primary);">Alive</span>
                  </label>
                  <label class="flex items-center gap-2 cursor-pointer">
                    <input type="radio" [name]="'alive_' + i" [checked]="!member.is_alive" (change)="member.is_alive = false; onDataChange()"
                      class="text-primary-600 focus:ring-primary-500" />
                    <span class="text-sm" style="color: var(--hg-text-primary);">Deceased</span>
                  </label>
                </div>

                @if (!member.is_alive) {
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
                    <div>
                      <label class="form-label text-xs">Age at Death</label>
                      <input type="number" [(ngModel)]="member.age_of_death" (ngModelChange)="onDataChange()" placeholder="e.g. 75"
                        class="form-input text-sm" />
                    </div>
                    <div>
                      <label class="form-label text-xs">Cause of Death</label>
                      <input type="text" [(ngModel)]="member.cause_of_death" (ngModelChange)="onDataChange()" placeholder="e.g. Heart attack"
                        class="form-input text-sm" />
                    </div>
                  </div>
                }

                <!-- Conditions -->
                <div>
                  <label class="form-label text-xs mb-2">Health Conditions</label>
                  <div class="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                    @for (cond of member.conditions; track cond.condition_name) {
                      <div class="flex items-center gap-2">
                        <label class="flex items-center gap-2 cursor-pointer flex-1">
                          <input type="checkbox" [(ngModel)]="cond.selected" (ngModelChange)="onDataChange()"
                            class="w-3.5 h-3.5 text-primary-600 rounded border-gray-300 focus:ring-primary-500" />
                          <span class="text-xs" style="color: var(--hg-text-primary);">{{ cond.condition_name }}</span>
                        </label>
                        @if (cond.selected) {
                          <input type="number" [(ngModel)]="cond.age_of_onset" (ngModelChange)="onDataChange()"
                            placeholder="Age"
                            class="w-16 px-2 py-1 text-xs border border-[var(--hg-border-light)] rounded focus:ring-1 focus:ring-primary-500 outline-none bg-[var(--hg-bg-secondary)]" />
                        }
                      </div>
                    }
                  </div>
                </div>
              </div>
            }
          </div>
        }
      </div>

      <!-- Add Sibling -->
      <button (click)="addSibling()" type="button"
        class="mt-4 w-full py-2.5 border-2 border-dashed border-[var(--hg-border-light)] rounded-lg text-sm font-medium hover:border-[var(--hg-brand)] transition-colors flex items-center justify-center gap-2" style="color: var(--hg-text-secondary);">
        <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4"/>
        </svg>
        Add Sibling
      </button>
    </div>
  `,
})
export class FamilyHistoryStepComponent implements OnInit {
  saved = output();

  members = signal<FamilyMemberUI[]>([]);
  private siblingCount = 0;
  private loaded = false;

  constructor(
    private profileService: ProfileService,
    private notifications: NotificationService,
  ) {}

  ngOnInit() {
    this.loadData();
  }

  private createMember(relation: string, isDynamic = false): FamilyMemberUI {
    return {
      relation,
      relationLabel: FAMILY_RELATION_LABELS[relation] ?? relation,
      is_alive: true,
      conditions: MASTER_CONDITIONS.map((c) => ({ condition_name: c, selected: false })),
      isOpen: false,
      isDynamic,
    };
  }

  private async loadData() {
    try {
      // Start with fixed relations
      const fixedMembers = FAMILY_RELATIONS.map((r) => this.createMember(r));
      const savedMembers = await this.profileService.loadFamilyMembers();

      for (const saved of savedMembers) {
        const fixed = fixedMembers.find((m) => m.relation === saved.relation);
        if (fixed) {
          fixed.is_alive = saved.is_alive ?? true;
          fixed.age_of_death = saved.age_of_death;
          fixed.cause_of_death = saved.cause_of_death;
          if (saved.conditions) {
            for (const sc of saved.conditions) {
              const cond = fixed.conditions.find((c) => c.condition_name === sc.condition_name);
              if (cond) {
                cond.selected = true;
                cond.age_of_onset = sc.age_of_onset;
              }
            }
          }
        } else {
          // Dynamic sibling
          const member = this.createMember(saved.relation, true);
          member.relationLabel = saved.relation_name || saved.relation;
          member.is_alive = saved.is_alive ?? true;
          member.age_of_death = saved.age_of_death;
          member.cause_of_death = saved.cause_of_death;
          if (saved.conditions) {
            for (const sc of saved.conditions) {
              const cond = member.conditions.find((c) => c.condition_name === sc.condition_name);
              if (cond) {
                cond.selected = true;
                cond.age_of_onset = sc.age_of_onset;
              }
            }
          }
          fixedMembers.push(member);
          this.siblingCount++;
        }
      }

      this.members.set(fixedMembers);
    } catch {
      this.notifications.error('Failed to load family history');
      this.members.set(FAMILY_RELATIONS.map((r) => this.createMember(r)));
    } finally {
      this.loaded = true;
    }
  }

  toggleMember(index: number) {
    this.members.update((m) => {
      const copy = [...m];
      copy[index] = { ...copy[index], isOpen: !copy[index].isOpen };
      return copy;
    });
  }

  addSibling() {
    this.siblingCount++;
    const count = this.siblingCount;
    const sibling = this.createMember(`sibling_${count}`, true);
    sibling.relationLabel = `Sibling ${count}`;
    sibling.isOpen = true;
    this.members.update((m) => [...m, sibling]);
  }

  removeMember(index: number) {
    this.members.update((m) => m.filter((_, i) => i !== index));
    this.autoSave();
  }

  getSelectedConditionCount(member: FamilyMemberUI): number {
    return member.conditions.filter((c) => c.selected).length;
  }

  onDataChange() {
    if (this.loaded) this.autoSave();
  }

  private saveTimeout: any;
  private autoSave() {
    clearTimeout(this.saveTimeout);
    this.saveTimeout = setTimeout(() => this.save(), 800);
  }

  async save() {
    try {
      const membersData: FamilyHistoryEntry[] = this.members().map((m) => ({
        user_id: '',
        relation: m.relation,
        relation_name: m.relationLabel,
        is_alive: m.is_alive,
        age_of_death: m.age_of_death,
        cause_of_death: m.cause_of_death,
        conditions: m.conditions
          .filter((c) => c.selected)
          .map((c) => ({
            condition_name: c.condition_name,
            age_of_onset: c.age_of_onset,
          })),
      }));
      await this.profileService.saveFamilyMembers(membersData);
      this.saved.emit();
    } catch {
      this.notifications.error('Failed to save family history');
    }
  }
}
