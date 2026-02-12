import { Component, input, output, signal, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  TestCatalogEntry,
  CATEGORY_ORDER,
  CATEGORY_LABELS,
  MedicalRecordResult,
} from '../../../core/models/medical-record.model';

export interface ManualEntryData {
  test_catalog_id: string;
  test_name_standardized: string;
  value: number | null;
  value_text: string | null;
  unit: string;
  report_date: string;
  notes: string;
}

@Component({
  selector: 'app-manual-entry',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="space-y-6">
      <div class="bg-white rounded-xl border border-gray-100 p-6">
        <h3 class="text-base font-semibold text-gray-800 mb-1">Add Test Result Manually</h3>
        <p class="text-sm text-gray-500 mb-5">
          Add a test result when you don't have a document — such as a verbal result from your doctor or a simple paper slip.
        </p>

        <div class="space-y-4">
          <!-- Category filter -->
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Category</label>
            <select
              [(ngModel)]="selectedCategory"
              class="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400 bg-white"
            >
              <option value="">All Categories</option>
              @for (cat of availableCategories(); track cat) {
                <option [value]="cat">{{ getCategoryLabel(cat) }}</option>
              }
            </select>
          </div>

          <!-- Test selector with search -->
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Test Name <span class="text-red-400">*</span></label>
            <div class="relative">
              <input
                type="text"
                [(ngModel)]="testSearch"
                placeholder="Search for a test (e.g., HbA1c, TSH, Vitamin D)..."
                class="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400"
                (focus)="showDropdown = true"
                (blur)="onBlur()"
              />

              @if (showDropdown && filteredTests().length > 0) {
                <div class="absolute z-10 w-full mt-1 bg-white border border-gray-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
                  @for (test of filteredTests(); track test.id) {
                    <button
                      (mousedown)="selectTest(test)"
                      class="w-full text-left px-3 py-2.5 text-sm hover:bg-primary-50 transition-colors flex items-center justify-between"
                      [class.bg-primary-50]="selectedTest()?.id === test.id"
                    >
                      <div>
                        <span class="font-medium text-gray-800">{{ test.standardized_name }}</span>
                        <span class="text-xs text-gray-400 ml-2">{{ getCategoryLabel(test.category) }}</span>
                      </div>
                      @if (test.unit) {
                        <span class="text-xs text-gray-400">{{ test.unit }}</span>
                      }
                    </button>
                  }
                </div>
              }
            </div>

            @if (selectedTest()) {
              <div class="mt-2 flex items-center gap-2">
                <span class="text-xs bg-primary-50 text-primary-700 px-2 py-1 rounded-full font-medium">
                  {{ selectedTest()!.standardized_name }}
                </span>
                <button
                  (click)="clearTestSelection()"
                  class="text-xs text-gray-400 hover:text-red-500"
                >
                  ✕
                </button>
              </div>
            }
          </div>

          <!-- Value + Unit row -->
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Value <span class="text-red-400">*</span></label>
              <input
                type="text"
                [(ngModel)]="entryValue"
                placeholder="e.g., 5.4, Positive, Reactive"
                class="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400"
              />
              @if (selectedTest()?.reference_range) {
                <p class="text-[10px] text-gray-400 mt-1">
                  Normal: {{ formatRefRange(selectedTest()!.reference_range) }}
                  {{ selectedTest()!.unit ?? '' }}
                </p>
              }
            </div>
            <div>
              <label class="block text-sm font-medium text-gray-700 mb-1">Unit</label>
              <input
                type="text"
                [(ngModel)]="entryUnit"
                [placeholder]="selectedTest()?.unit ?? 'e.g., mg/dL'"
                class="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400"
              />
            </div>
          </div>

          <!-- Date -->
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Date <span class="text-red-400">*</span></label>
            <input
              type="date"
              [(ngModel)]="entryDate"
              [max]="todayDate"
              class="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400"
            />
          </div>

          <!-- Notes -->
          <div>
            <label class="block text-sm font-medium text-gray-700 mb-1">Notes (optional)</label>
            <textarea
              [(ngModel)]="entryNotes"
              placeholder="e.g., Fasting sample, taken at home lab..."
              rows="2"
              class="w-full px-3 py-2.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:border-primary-400 resize-none"
            ></textarea>
          </div>

          <!-- Submit -->
          <div class="flex items-center justify-between pt-2">
            <p class="text-xs text-gray-400">Results saved without a linked report document.</p>
            <button
              (click)="submit()"
              [disabled]="!canSubmit() || submitting()"
              class="flex items-center gap-2 px-5 py-2.5 bg-primary-700 text-white rounded-lg text-sm font-medium hover:bg-primary-800 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              @if (submitting()) {
                <svg class="w-4 h-4 animate-spin" viewBox="0 0 24 24">
                  <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
                  <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
                </svg>
                Saving...
              } @else {
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 4v16m8-8H4" />
                </svg>
                Save Result
              }
            </button>
          </div>
        </div>
      </div>

      <!-- Success message -->
      @if (successMessage()) {
        <div class="flex items-center gap-3 p-4 bg-green-50 rounded-xl border border-green-200">
          <svg class="w-5 h-5 text-green-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <p class="text-sm text-green-700">{{ successMessage() }}</p>
        </div>
      }
    </div>
  `,
})
export class ManualEntryComponent {
  testCatalog = input<TestCatalogEntry[]>([]);

  entrySubmitted = output<ManualEntryData>();

  selectedCategory = '';
  testSearch = '';
  showDropdown = false;
  selectedTest = signal<TestCatalogEntry | null>(null);
  entryValue = '';
  entryUnit = '';
  entryDate = '';
  entryNotes = '';
  submitting = signal(false);
  successMessage = signal('');
  todayDate = new Date().toISOString().substring(0, 10);

  availableCategories = computed(() => {
    const cats = new Set<string>();
    for (const test of this.testCatalog()) {
      cats.add(test.category);
    }
    return [...cats].sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a);
      const ib = CATEGORY_ORDER.indexOf(b);
      return (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
    });
  });

  filteredTests = computed(() => {
    let tests = this.testCatalog();

    if (this.selectedCategory) {
      tests = tests.filter(t => t.category === this.selectedCategory);
    }

    if (this.testSearch.trim()) {
      const q = this.testSearch.toLowerCase();
      tests = tests.filter(t =>
        t.standardized_name.toLowerCase().includes(q) ||
        t.aliases.some(a => a.toLowerCase().includes(q)),
      );
    }

    // Sort by category order, then name
    return [...tests].sort((a, b) => {
      const ia = CATEGORY_ORDER.indexOf(a.category);
      const ib = CATEGORY_ORDER.indexOf(b.category);
      const catCompare = (ia === -1 ? 999 : ia) - (ib === -1 ? 999 : ib);
      if (catCompare !== 0) return catCompare;
      return a.standardized_name.localeCompare(b.standardized_name);
    });
  });

  canSubmit = () => {
    return !!this.selectedTest() && !!this.entryValue.trim() && !!this.entryDate;
  };

  selectTest(test: TestCatalogEntry) {
    this.selectedTest.set(test);
    this.testSearch = test.standardized_name;
    this.showDropdown = false;
    // Pre-fill unit from catalog
    if (test.unit) {
      this.entryUnit = test.unit;
    }
  }

  clearTestSelection() {
    this.selectedTest.set(null);
    this.testSearch = '';
    this.entryUnit = '';
  }

  onBlur() {
    // Delay to allow click events on dropdown items
    setTimeout(() => {
      this.showDropdown = false;
    }, 200);
  }

  async submit() {
    const test = this.selectedTest();
    if (!test || !this.entryValue.trim() || !this.entryDate) return;

    this.submitting.set(true);
    this.successMessage.set('');

    const valStr = this.entryValue.trim();
    const numVal = parseFloat(valStr);

    const data: ManualEntryData = {
      test_catalog_id: test.id,
      test_name_standardized: test.standardized_name,
      value: !isNaN(numVal) ? numVal : null,
      value_text: isNaN(numVal) ? valStr : null,
      unit: this.entryUnit || test.unit || '',
      report_date: this.entryDate,
      notes: this.entryNotes,
    };

    this.entrySubmitted.emit(data);

    // Wait a bit then clear and show success
    setTimeout(() => {
      this.successMessage.set(`${test.standardized_name} result saved for ${this.formatDate(this.entryDate)}`);
      // Reset form
      this.selectedTest.set(null);
      this.testSearch = '';
      this.entryValue = '';
      this.entryUnit = '';
      this.entryDate = '';
      this.entryNotes = '';
      this.submitting.set(false);

      // Clear success after 5s
      setTimeout(() => this.successMessage.set(''), 5000);
    }, 500);
  }

  getCategoryLabel(cat: string): string {
    return CATEGORY_LABELS[cat] ?? cat;
  }

  formatRefRange(ref: any): string {
    const r = ref?.default ?? ref?.male ?? ref?.female;
    if (!r) return '-';
    return `${r.low} - ${r.high}`;
  }

  formatDate(dateStr: string): string {
    try {
      const date = new Date(dateStr + 'T00:00:00');
      return date.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
    } catch {
      return dateStr;
    }
  }
}
