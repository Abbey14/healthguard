import { Component, OnInit, signal, computed } from '@angular/core';
import { ReportExportService, HealthReport } from '../../core/services/report-export.service';
import { PdfGeneratorService } from '../../core/services/pdf-generator.service';
import { NotificationService } from '../../core/services/notification.service';
import { SafePipe } from '../../shared/pipes/safe.pipe';

@Component({
  selector: 'app-export',
  standalone: true,
  imports: [SafePipe],
  template: `
    <div class="space-y-6 animate-fade-in">

      <!-- ============================================ -->
      <!-- Header                                        -->
      <!-- ============================================ -->
      <div>
        <h1 class="text-xl font-bold text-gray-900 flex items-center gap-2">
          <svg class="w-6 h-6 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
            <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
          </svg>
          Export Health Report
        </h1>
        <p class="text-xs text-gray-500 mt-0.5">
          Generate a comprehensive PDF to share with your doctor or keep for your records.
        </p>
      </div>

      <!-- ============================================ -->
      <!-- Loading State                                 -->
      <!-- ============================================ -->
      @if (isLoading()) {
        <div class="card p-6">
          <div class="flex items-center gap-4">
            <div class="w-10 h-10 flex items-center justify-center">
              <div class="w-8 h-8 border-3 border-primary-200 border-t-primary-600 rounded-full animate-spin"></div>
            </div>
            <div class="flex-1">
              <p class="text-sm font-medium text-gray-800">{{ loadingStep() }}</p>
              <div class="mt-2 h-2 bg-gray-100 rounded-full overflow-hidden">
                <div class="h-full bg-gradient-to-r from-primary-400 to-primary-600 rounded-full transition-all duration-500"
                  [style.width.%]="loadingProgress()"></div>
              </div>
              <p class="text-[10px] text-gray-400 mt-1">{{ loadingProgress() }}% complete</p>
            </div>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- Report Preview                                -->
      <!-- ============================================ -->
      @if (!isLoading() && reportData()) {
        <div class="card p-5">
          <h2 class="text-sm font-bold text-gray-800 mb-3">Your report will include:</h2>

          <div class="space-y-2">
            @for (section of sections(); track section.name) {
              <div class="flex items-center gap-3 py-1.5 px-2 rounded-lg"
                [class]="section.available ? 'bg-green-50/60' : 'bg-gray-50'">
                <span class="text-base">{{ section.icon }}</span>
                <span class="text-xs font-medium flex-1"
                  [class]="section.available ? 'text-gray-800' : 'text-gray-400'">
                  {{ section.name }}
                </span>
                @if (section.count) {
                  <span class="text-[10px] font-medium text-gray-500 bg-white px-2 py-0.5 rounded-full border border-gray-100">
                    {{ section.count }}
                  </span>
                }
                <span class="text-sm">
                  {{ section.available ? '\u2705' : '\u2796' }}
                </span>
              </div>
            }
          </div>

          <div class="flex items-start gap-2 mt-4 p-2.5 bg-blue-50 rounded-lg">
            <span class="text-xs shrink-0">ℹ️</span>
            <p class="text-[10px] text-blue-700 leading-relaxed">
              Sections with no data will be automatically skipped. The PDF is generated entirely on your device — no data is sent to external servers.
            </p>
          </div>
        </div>

        <!-- ============================================ -->
        <!-- Action Buttons                                -->
        <!-- ============================================ -->
        <div class="flex flex-col sm:flex-row gap-3">
          <button (click)="downloadPdf()"
            [disabled]="isGenerating()"
            class="flex-1 flex items-center justify-center gap-2 px-5 py-3 bg-primary-600 text-white rounded-xl text-sm font-semibold hover:bg-primary-700 disabled:opacity-50 transition-colors shadow-sm">
            @if (isGenerating() && generatingMode() === 'download') {
              <div class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
              Generating PDF...
            } @else {
              <svg class="w-4.5 h-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17v3a2 2 0 002 2h14a2 2 0 002-2v-3"/>
              </svg>
              Download PDF
            }
          </button>

          <button (click)="previewPdf()"
            [disabled]="isGenerating()"
            class="flex-1 flex items-center justify-center gap-2 px-5 py-3 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-semibold hover:bg-gray-50 disabled:opacity-50 transition-colors">
            @if (isGenerating() && generatingMode() === 'preview') {
              <div class="w-4 h-4 border-2 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
              Generating Preview...
            } @else {
              <svg class="w-4.5 h-4.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
                <path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
              </svg>
              Preview PDF
            }
          </button>
        </div>
      }

      <!-- ============================================ -->
      <!-- Error State                                   -->
      <!-- ============================================ -->
      @if (!isLoading() && loadError()) {
        <div class="card p-5 text-center">
          <p class="text-sm text-red-600 font-medium mb-3">\u274C Failed to load report data</p>
          <p class="text-xs text-gray-500 mb-4">{{ loadError() }}</p>
          <button (click)="loadReportData()" class="px-4 py-2 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700">
            Try Again
          </button>
        </div>
      }

      <!-- ============================================ -->
      <!-- PDF Preview Modal                             -->
      <!-- ============================================ -->
      @if (previewUrl()) {
        <div class="fixed inset-0 bg-black/70 z-50 flex flex-col p-4 lg:p-6">
          <div class="flex items-center justify-between mb-3">
            <span class="text-white text-sm font-semibold">PDF Preview</span>
            <div class="flex gap-2">
              <button (click)="downloadPdf()"
                class="px-3 py-1.5 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700 flex items-center gap-1.5">
                <svg class="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17v3a2 2 0 002 2h14a2 2 0 002-2v-3"/>
                </svg>
                Download
              </button>
              <button (click)="closePreview()"
                class="px-3 py-1.5 bg-gray-600 text-white rounded-lg text-xs font-medium hover:bg-gray-500">
                \u2715 Close
              </button>
            </div>
          </div>
          <iframe
            [src]="previewUrl()! | safe:'resourceUrl'"
            class="flex-1 border-0 rounded-lg bg-white"
          ></iframe>
        </div>
      }

      <!-- ============================================ -->
      <!-- Info Card                                     -->
      <!-- ============================================ -->
      @if (!isLoading() && reportData()) {
        <div class="card p-4">
          <div class="flex items-start gap-3">
            <span class="text-lg shrink-0">🩺</span>
            <div>
              <p class="text-xs font-semibold text-gray-700">Share with your doctor</p>
              <p class="text-[10px] text-gray-500 mt-0.5 leading-relaxed">
                This PDF report contains a comprehensive summary of your health data, including biomarker trends, diagnosis findings, treatment plans, and adherence statistics. Print it or email it to your healthcare provider for a thorough review.
              </p>
            </div>
          </div>
        </div>
      }

    </div>
  `,
})
export class ExportComponent implements OnInit {
  reportData = signal<HealthReport | null>(null);
  isLoading = signal(false);
  loadingStep = signal('');
  loadingProgress = signal(0);
  loadError = signal<string | null>(null);
  isGenerating = signal(false);
  generatingMode = signal<'download' | 'preview'>('download');
  previewUrl = signal<string | null>(null);

  sections = computed(() => {
    const r = this.reportData();
    if (!r) return [];
    return [
      { name: 'Patient profile', available: !!r.patient.name, count: '', icon: '👤' },
      { name: 'Medical conditions & medications', available: (r.profile_details?.conditions?.length || 0) > 0 || (r.profile_details?.medications?.length || 0) > 0, count: r.profile_details ? `${r.profile_details.conditions.length} conditions, ${r.profile_details.medications.length} meds` : '', icon: '🏥' },
      { name: 'Blood reports history', available: r.reports_summary.total_reports > 0, count: `${r.reports_summary.total_reports} reports`, icon: '🧪' },
      { name: 'Biomarker trends', available: !!r.longitudinal, count: r.longitudinal ? `${r.longitudinal.biomarkers.length} biomarkers` : '', icon: '📈' },
      { name: 'Treatment targets', available: (r.longitudinal?.targets?.length || 0) > 0, count: r.longitudinal?.targets ? `${r.longitudinal.targets.length} targets` : '', icon: '🎯' },
      { name: 'Latest diagnosis', available: !!r.diagnosis, count: r.diagnosis ? `${r.diagnosis.findings.length} findings` : '', icon: '🔬' },
      { name: 'Treatment plan', available: !!r.treatment, count: r.treatment ? `${r.treatment.findings_treated.length} items` : '', icon: '💊' },
      { name: 'Treatment adherence', available: !!r.adherence, count: r.adherence ? `${r.adherence.days_tracked} days, ${r.adherence.overall_pct}%` : '', icon: '✅' },
      { name: 'Wearable data', available: (r.wearable?.days_logged || 0) > 0, count: r.wearable ? `${r.wearable.days_logged} days` : '', icon: '⌚' },
      { name: 'Body composition', available: !!r.body_composition?.latest, count: r.body_composition ? `${r.body_composition.scans} scans` : '', icon: '⚖️' },
    ];
  });

  constructor(
    private reportExportService: ReportExportService,
    private pdfGeneratorService: PdfGeneratorService,
    private notification: NotificationService,
  ) {}

  ngOnInit(): void {
    this.loadReportData();
  }

  async loadReportData(): Promise<void> {
    this.isLoading.set(true);
    this.loadError.set(null);
    this.loadingProgress.set(0);

    try {
      this.loadingStep.set('Loading your profile...');
      this.loadingProgress.set(15);

      // Small delay to allow UI to update
      await new Promise(r => setTimeout(r, 100));

      this.loadingStep.set('Fetching reports, diagnosis & treatment...');
      this.loadingProgress.set(35);
      await new Promise(r => setTimeout(r, 100));

      this.loadingStep.set('Computing biomarker trends...');
      this.loadingProgress.set(55);
      await new Promise(r => setTimeout(r, 100));

      this.loadingStep.set('Gathering adherence & wearable data...');
      this.loadingProgress.set(75);

      const data = await this.reportExportService.aggregateReportData();
      this.reportData.set(data);

      this.loadingProgress.set(100);
      this.loadingStep.set('Ready!');
    } catch (err) {
      console.error('[Export] Failed to load report data:', err);
      this.loadError.set((err as Error).message || 'Unknown error');
    } finally {
      this.isLoading.set(false);
    }
  }

  async downloadPdf(): Promise<void> {
    const data = this.reportData();
    if (!data) return;

    this.isGenerating.set(true);
    this.generatingMode.set('download');
    try {
      await this.pdfGeneratorService.generateHealthReport(data);
      this.notification.show('PDF downloaded successfully!', 'success');
    } catch (err) {
      console.error('[Export] PDF generation failed:', err);
      this.notification.show('PDF generation failed. Please try again.', 'error');
    } finally {
      this.isGenerating.set(false);
    }
  }

  async previewPdf(): Promise<void> {
    const data = this.reportData();
    if (!data) return;

    this.isGenerating.set(true);
    this.generatingMode.set('preview');
    try {
      const blob = await this.pdfGeneratorService.generateHealthReportBlob(data);
      const url = URL.createObjectURL(blob);
      this.previewUrl.set(url);
    } catch (err) {
      console.error('[Export] PDF preview failed:', err);
      this.notification.show('PDF preview failed. Please try again.', 'error');
    } finally {
      this.isGenerating.set(false);
    }
  }

  closePreview(): void {
    const url = this.previewUrl();
    if (url) URL.revokeObjectURL(url);
    this.previewUrl.set(null);
  }
}
