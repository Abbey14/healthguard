import { Component, input, computed } from '@angular/core';
import {
  MedicalRecord,
  MedicalRecordResult,
  TestCatalogEntry,
} from '../../../../core/models/medical-record.model';
import { FullProfile } from '../../../../core/services/profile.service';
import { HealthOverviewComponent } from './health-overview.component';
import { NeedsAttentionComponent } from './needs-attention.component';
import { ImprovingDecliningComponent } from './improving-declining.component';
import { TestExplorerComponent } from './test-explorer.component';
import { DiscussResultsCtaComponent } from './discuss-results-cta.component';

@Component({
  selector: 'app-trends',
  standalone: true,
  imports: [
    HealthOverviewComponent,
    NeedsAttentionComponent,
    ImprovingDecliningComponent,
    TestExplorerComponent,
    DiscussResultsCtaComponent,
  ],
  template: `
    <div class="space-y-4">
      @if (!hasCompletedReports()) {
        <!-- Empty state -->
        <div class="bg-white rounded-xl border border-gray-100 p-12 text-center">
          <div class="w-16 h-16 bg-primary-50 rounded-full flex items-center justify-center mx-auto mb-4">
            <svg class="w-8 h-8 text-primary-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z" />
            </svg>
          </div>
          <h3 class="text-lg font-semibold text-gray-800 mb-1">No Reports Yet</h3>
          <p class="text-sm text-gray-500 max-w-md mx-auto">
            Upload a lab report to see your health overview, trends, and personalized insights.
          </p>
        </div>
      } @else {
        <!-- Section 1: Health Overview -->
        <app-health-overview
          [records]="records()"
          [allResults]="allResults()"
          [testCatalog]="testCatalog()"
        />

        <!-- Section 2: Needs Attention -->
        <app-needs-attention
          [records]="records()"
          [allResults]="allResults()"
          [testCatalog]="testCatalog()"
          [profile]="profile()"
        />

        <!-- Section 3: Improving & Declining (only with 2+ reports) -->
        @if (hasMultipleReports()) {
          <app-improving-declining
            [records]="records()"
            [allResults]="allResults()"
            [testCatalog]="testCatalog()"
          />
        }

        <!-- Section 4: Test Explorer (collapsible) -->
        <app-test-explorer
          [records]="records()"
          [allResults]="allResults()"
          [testCatalog]="testCatalog()"
        />

        <!-- Section 5: Discuss with Dr. Arjun CTA -->
        <app-discuss-results-cta />
      }
    </div>
  `,
})
export class TrendsComponent {
  records = input.required<MedicalRecord[]>();
  allResults = input.required<Map<string, MedicalRecordResult[]>>();
  testCatalog = input<TestCatalogEntry[]>([]);
  profile = input<FullProfile | null>(null);

  hasCompletedReports = computed(() =>
    this.records().some(r => r.processing_status === 'completed'),
  );

  hasMultipleReports = computed(() =>
    this.records().filter(r => r.processing_status === 'completed').length >= 2,
  );
}
