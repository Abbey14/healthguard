import { Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MedicalRecordResult } from '../../../core/models/medical-record.model';

@Component({
  selector: 'app-record-results-table',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="overflow-x-auto">
      <table class="w-full text-sm">
        <thead>
          <tr class="border-b border-gray-200">
            <th class="text-left py-3 px-3 font-semibold text-gray-600">Test Name</th>
            <th class="text-right py-3 px-3 font-semibold text-gray-600">Value</th>
            <th class="text-left py-3 px-3 font-semibold text-gray-600">Unit</th>
            <th class="text-left py-3 px-3 font-semibold text-gray-600">Reference Range</th>
            <th class="text-center py-3 px-3 font-semibold text-gray-600">Status</th>
            @if (editable()) {
              <th class="text-center py-3 px-3 font-semibold text-gray-600 w-20">Verified</th>
            }
          </tr>
        </thead>
        <tbody>
          @for (result of results(); track result.id) {
            <tr class="border-b border-gray-50 hover:bg-gray-50/50 transition-colors">
              <!-- Test Name -->
              <td class="py-2.5 px-3">
                <span class="font-medium text-gray-800">
                  {{ result.test_name_standardized ?? result.test_name_original }}
                </span>
                @if (result.test_name_standardized && result.test_name_standardized !== result.test_name_original) {
                  <span class="block text-[10px] text-gray-400 mt-0.5" [title]="result.test_name_original">
                    ({{ result.test_name_original }})
                  </span>
                }
              </td>

              <!-- Value -->
              <td class="py-2.5 px-3 text-right">
                @if (editingId() === result.id) {
                  <input
                    type="text"
                    [ngModel]="editValue"
                    (ngModelChange)="editValue = $event"
                    (blur)="saveEdit(result)"
                    (keydown.enter)="saveEdit(result)"
                    (keydown.escape)="cancelEdit()"
                    class="w-20 px-2 py-1 text-sm text-right border border-primary-300 rounded focus:outline-none focus:ring-1 focus:ring-primary-400"
                    autofocus
                  />
                } @else {
                  <span
                    class="font-mono text-gray-800"
                    [class.cursor-pointer]="editable()"
                    [class.hover:bg-primary-50]="editable()"
                    [class.rounded]="editable()"
                    [class.px-1]="editable()"
                    (click)="editable() ? startEdit(result) : null"
                    [title]="editable() ? 'Click to edit' : ''"
                  >
                    {{ result.value ?? result.value_text ?? '-' }}
                  </span>
                }
              </td>

              <!-- Unit -->
              <td class="py-2.5 px-3 text-gray-500">
                {{ result.unit ?? '' }}
              </td>

              <!-- Reference Range -->
              <td class="py-2.5 px-3 text-gray-500 text-xs">
                @if (result.reference_range_text) {
                  {{ result.reference_range_text }}
                } @else if (result.reference_range_low != null && result.reference_range_high != null) {
                  {{ result.reference_range_low }} - {{ result.reference_range_high }}
                } @else {
                  -
                }
              </td>

              <!-- Status -->
              <td class="py-2.5 px-3 text-center">
                @if (result.status_flag) {
                  <span
                    class="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full"
                    [class]="getStatusClasses(result.status_flag)"
                  >
                    {{ formatStatus(result.status_flag) }}
                  </span>
                } @else {
                  <span class="text-xs text-gray-300">-</span>
                }
              </td>

              <!-- Verified -->
              @if (editable()) {
                <td class="py-2.5 px-3 text-center">
                  @if (result.user_verified) {
                    <svg class="w-5 h-5 text-green-500 mx-auto" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  } @else {
                    <button
                      (click)="resultVerified.emit(result.id!)"
                      class="w-5 h-5 border-2 border-gray-300 rounded hover:border-green-400 transition-colors mx-auto block"
                    ></button>
                  }
                </td>
              }
            </tr>
          }
        </tbody>
      </table>

      @if (results().length === 0) {
        <div class="text-center py-8 text-sm text-gray-400">
          No test results extracted
        </div>
      }
    </div>
  `,
})
export class RecordResultsTableComponent {
  results = input.required<MedicalRecordResult[]>();
  editable = input(false);

  resultVerified = output<string>();
  resultEdited = output<MedicalRecordResult>();

  editingId = signal<string | null>(null);
  editValue = '';

  startEdit(result: MedicalRecordResult) {
    this.editingId.set(result.id!);
    this.editValue = String(result.value ?? result.value_text ?? '');
  }

  cancelEdit() {
    this.editingId.set(null);
    this.editValue = '';
  }

  saveEdit(result: MedicalRecordResult) {
    if (this.editingId() !== result.id) return;

    const newVal = this.editValue.trim();
    const numVal = parseFloat(newVal);

    const updated: MedicalRecordResult = {
      ...result,
      user_verified: true,
    };

    if (!isNaN(numVal)) {
      updated.value = numVal;
      updated.value_text = null;
    } else {
      updated.value = null;
      updated.value_text = newVal;
    }

    this.resultEdited.emit(updated);
    this.editingId.set(null);
    this.editValue = '';
  }

  getStatusClasses(status: string): string {
    switch (status) {
      case 'excellent': return 'bg-emerald-100 text-emerald-800 font-semibold';
      case 'good': return 'bg-green-50 text-green-700';
      case 'normal': return 'bg-gray-100 text-gray-600';
      case 'low': return 'bg-blue-50 text-blue-700';
      case 'high': return 'bg-red-50 text-red-700';
      case 'critical_low': return 'bg-blue-100 text-blue-800 font-semibold';
      case 'critical_high': return 'bg-red-100 text-red-800 font-semibold';
      case 'borderline_low': return 'bg-yellow-50 text-yellow-700';
      case 'borderline_high': return 'bg-yellow-50 text-yellow-700';
      case 'unknown': return 'bg-gray-50 text-gray-500';
      default: return 'bg-gray-50 text-gray-600';
    }
  }

  formatStatus(status: string): string {
    switch (status) {
      case 'excellent': return 'Excellent';
      case 'good': return 'Good';
      case 'normal': return 'Normal';
      case 'low': return 'Low';
      case 'high': return 'High';
      case 'critical_low': return 'Critical Low';
      case 'critical_high': return 'Critical High';
      case 'borderline_low': return 'Borderline Low';
      case 'borderline_high': return 'Borderline High';
      case 'unknown': return 'Unknown';
      default: return status;
    }
  }
}
