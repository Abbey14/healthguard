import { Component, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ProfileService } from '../../../core/services/profile.service';
import { NotificationService } from '../../../core/services/notification.service';
import { MedicalCondition } from '../../../core/models/medical-condition.model';
import { COMMON_CONDITIONS } from '../../../core/data/common-health-options';

interface ConditionEntry {
  condition_name: string;
  selected: boolean;
  isCustom: boolean;
  year_diagnosed?: number;
  notes?: string;
  status?: 'active' | 'managed' | 'resolved';
}

@Component({
  selector: 'app-medical-history-step',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div>
      <h2 class="text-lg font-semibold font-display mb-1" style="color: var(--hg-text-primary);">Medical History</h2>
      <p class="text-sm mb-6" style="color: var(--hg-text-secondary);">Select any conditions you have been diagnosed with</p>

      <!-- Search -->
      <div class="mb-4">
        <input
          [(ngModel)]="searchTerm"
          (ngModelChange)="updateFiltered()"
          type="text"
          placeholder="Search conditions..."
          class="form-input"
        />
      </div>

      <!-- Conditions list -->
      <div class="space-y-2 max-h-[400px] overflow-y-auto pr-1">
        @for (entry of filteredConditions(); track entry.condition_name) {
          <div class="border rounded-lg transition-colors"
            [class]="entry.selected ? 'border-primary-300 bg-primary-50/50' : 'border-[var(--hg-border-light)] hover:border-[var(--hg-border-light)]'">
            <!-- Checkbox row -->
            <label class="flex items-center gap-3 px-4 py-3 cursor-pointer">
              <input type="checkbox" [(ngModel)]="entry.selected" (ngModelChange)="onToggle(entry)"
                class="w-4 h-4 text-primary-600 rounded border-gray-300 focus:ring-primary-500" />
              <span class="text-sm font-medium" style="color: var(--hg-text-primary);">{{ entry.condition_name }}</span>
              @if (entry.isCustom) {
                <span class="text-xs bg-[var(--hg-bg-tertiary)] px-2 py-0.5 rounded-full" style="color: var(--hg-text-secondary);">Custom</span>
              }
            </label>

            <!-- Details (shown when selected) -->
            @if (entry.selected) {
              <div class="px-4 pb-3 pt-0 grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label class="form-label text-xs">Year Diagnosed</label>
                  <input type="number" [(ngModel)]="entry.year_diagnosed" placeholder="e.g. 2020" (ngModelChange)="onDetailChange()"
                    class="form-input text-sm" />
                </div>
                <div>
                  <label class="form-label text-xs">Status</label>
                  <select [(ngModel)]="entry.status" (ngModelChange)="onDetailChange()"
                    class="form-select text-sm">
                    <option value="active">Active</option>
                    <option value="managed">Managed</option>
                    <option value="resolved">Resolved</option>
                  </select>
                </div>
                <div>
                  <label class="form-label text-xs">Notes</label>
                  <input type="text" [(ngModel)]="entry.notes" placeholder="Any details..." (ngModelChange)="onDetailChange()"
                    class="form-input text-sm" />
                </div>
              </div>
            }
          </div>
        }
      </div>

      <!-- Add Custom Condition -->
      <div class="mt-4 flex gap-2">
        <input
          [(ngModel)]="customCondition"
          type="text"
          placeholder="Add other condition..."
          class="form-input flex-1 text-sm"
          (keyup.enter)="addCustomCondition()"
        />
        <button (click)="addCustomCondition()"
          [disabled]="!customCondition.trim()"
          class="btn-primary btn-md disabled:opacity-40">
          + Add
        </button>
      </div>

      <!-- Selected count -->
      <div class="mt-4 text-sm" style="color: var(--hg-text-secondary);">
        {{ selectedCount() }} condition{{ selectedCount() !== 1 ? 's' : '' }} selected
      </div>
    </div>
  `,
})
export class MedicalHistoryStepComponent implements OnInit {
  saved = output();

  conditions: ConditionEntry[] = [];
  searchTerm = '';
  customCondition = '';
  private loaded = false;

  filteredConditions = signal<ConditionEntry[]>([]);
  selectedCount = signal(0);

  constructor(
    private profileService: ProfileService,
    private notifications: NotificationService,
  ) {}

  ngOnInit() {
    // Initialize with master list
    this.conditions = COMMON_CONDITIONS.map((name) => ({
      condition_name: name,
      selected: false,
      isCustom: false,
      status: 'active' as const,
    }));
    this.loadData();
  }

  private async loadData() {
    try {
      const saved = await this.profileService.loadConditions();
      for (const c of saved) {
        const existing = this.conditions.find(
          (e) => e.condition_name.toLowerCase() === c.condition_name.toLowerCase(),
        );
        if (existing) {
          existing.selected = true;
          existing.year_diagnosed = c.year_diagnosed;
          existing.notes = c.notes;
          existing.status = c.status ?? 'active';
        } else {
          this.conditions.push({
            condition_name: c.condition_name,
            selected: true,
            isCustom: true,
            year_diagnosed: c.year_diagnosed,
            notes: c.notes,
            status: c.status ?? 'active',
          });
        }
      }
    } catch {
      this.notifications.error('Failed to load medical history');
    } finally {
      this.loaded = true;
      this.updateFiltered();
    }
  }

  updateFiltered() {
    const term = this.searchTerm.toLowerCase();
    const filtered = this.conditions.filter((c) => c.condition_name.toLowerCase().includes(term));
    this.filteredConditions.set(filtered);
    this.selectedCount.set(this.conditions.filter((c) => c.selected).length);
  }

  onToggle(_entry: ConditionEntry) {
    this.updateFiltered();
    if (this.loaded) this.autoSave();
  }

  onDetailChange() {
    if (this.loaded) this.autoSave();
  }

  addCustomCondition() {
    const name = this.customCondition.trim();
    if (!name) return;
    const exists = this.conditions.some((c) => c.condition_name.toLowerCase() === name.toLowerCase());
    if (exists) {
      const entry = this.conditions.find((c) => c.condition_name.toLowerCase() === name.toLowerCase());
      if (entry) entry.selected = true;
    } else {
      this.conditions.push({
        condition_name: name,
        selected: true,
        isCustom: true,
        status: 'active',
      });
    }
    this.customCondition = '';
    this.updateFiltered();
    this.autoSave();
  }

  // Debounced auto-save
  private saveTimeout: any;
  private autoSave() {
    clearTimeout(this.saveTimeout);
    this.saveTimeout = setTimeout(() => this.save(), 600);
  }

  async save() {
    try {
      const selected = this.conditions
        .filter((c) => c.selected)
        .map((c) => ({
          condition_name: c.condition_name,
          year_diagnosed: c.year_diagnosed || undefined,
          notes: c.notes?.trim() || undefined,
          status: c.status || 'active',
        }));
      await this.profileService.saveConditions(selected);
      this.saved.emit();
    } catch (err) {
      console.error('[MedicalHistoryStep] save error:', err);
      this.notifications.error('Failed to save medical history');
    }
  }
}
