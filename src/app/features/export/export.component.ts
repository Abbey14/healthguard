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
    <div class="space-y-5 animate-fade-in">

      <!-- ============================================ -->
      <!-- Header                                        -->
      <!-- ============================================ -->
      <div>
        <h1 class="font-display text-2xl font-bold text-gray-900 flex items-center gap-2.5">
          <div class="w-10 h-10 rounded-xl bg-gradient-to-br from-primary-500 to-primary-700 flex items-center justify-center shadow-md">
            <svg class="w-5 h-5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3m2 8H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"/>
            </svg>
          </div>
          Export Data
        </h1>
        <p class="text-sm text-gray-500 mt-1 ml-[52px]">
          Download your health data as a PDF report
        </p>
      </div>

      <!-- ============================================ -->
      <!-- Your Data, Your Control Card                  -->
      <!-- ============================================ -->
      <div class="rounded-2xl p-5 relative overflow-hidden" style="background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 50%, #c7d2fe 100%);">
        <div class="absolute top-0 right-0 w-32 h-32 rounded-full opacity-20" style="background: radial-gradient(circle, #818cf8 0%, transparent 70%); transform: translate(30%, -30%);"></div>
        <div class="flex items-start gap-4 relative z-10">
          <div class="w-12 h-12 rounded-2xl bg-white/80 backdrop-blur flex items-center justify-center shadow-sm shrink-0">
            <svg class="w-6 h-6 text-primary-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17v3a2 2 0 002 2h14a2 2 0 002-2v-3"/>
            </svg>
          </div>
          <div class="flex-1 min-w-0">
            <h3 class="text-base font-bold text-gray-900">Your Data, Your Control</h3>
            <p class="text-sm text-gray-600 mt-1 leading-relaxed">
              Export your health data as a comprehensive PDF. Share it with your doctor or keep it for your personal records. Everything is processed on your device.
            </p>
          </div>
        </div>
      </div>

      <!-- ============================================ -->
      <!-- Loading State                                 -->
      <!-- ============================================ -->
      @if (isLoading()) {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-6">
          <div class="flex items-center gap-4">
            <div class="w-12 h-12 rounded-xl bg-primary-50 flex items-center justify-center shrink-0">
              <div class="w-7 h-7 border-3 border-primary-200 border-t-primary-600 rounded-full animate-spin"></div>
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-sm font-semibold text-gray-800">{{ loadingStep() }}</p>
              <div class="mt-2.5 h-2.5 bg-gray-100 rounded-full overflow-hidden">
                <div class="h-full bg-gradient-to-r from-primary-400 to-primary-600 rounded-full transition-all duration-500"
                  [style.width.%]="loadingProgress()"></div>
              </div>
              <p class="text-xs text-gray-400 mt-1.5">{{ loadingProgress() }}% complete</p>
            </div>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- Report Sections (Selectable Cards)            -->
      <!-- ============================================ -->
      @if (!isLoading() && reportData()) {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <h2 class="text-base font-bold text-gray-900 mb-1">Report Sections</h2>
          <p class="text-sm text-gray-500 mb-4">Your report will include the following data</p>

          <div class="space-y-2.5">
            @for (section of sections(); track section.name) {
              <div class="flex items-center gap-3.5 p-3.5 rounded-xl border-2 transition-all"
                [class]="section.available
                  ? 'bg-white border-primary-200 ring-1 ring-primary-100 shadow-sm'
                  : 'bg-gray-50/60 border-gray-100 opacity-60'">
                <div class="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
                  [class]="section.available ? 'bg-primary-50' : 'bg-gray-100'">
                  <span class="text-lg">{{ section.icon }}</span>
                </div>
                <div class="flex-1 min-w-0">
                  <div class="text-sm font-semibold"
                    [class]="section.available ? 'text-gray-900' : 'text-gray-400'">
                    {{ section.name }}
                  </div>
                  @if (section.count) {
                    <div class="text-xs text-gray-500 mt-0.5">{{ section.count }}</div>
                  }
                </div>
                <div class="shrink-0">
                  @if (section.available) {
                    <div class="w-6 h-6 rounded-full bg-green-100 flex items-center justify-center">
                      <svg class="w-3.5 h-3.5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M5 13l4 4L19 7"/>
                      </svg>
                    </div>
                  } @else {
                    <div class="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center">
                      <svg class="w-3.5 h-3.5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                        <path stroke-linecap="round" stroke-linejoin="round" d="M20 12H4"/>
                      </svg>
                    </div>
                  }
                </div>
              </div>
            }
          </div>

          <div class="flex items-start gap-3 mt-5 p-3.5 bg-blue-50/80 rounded-xl border border-blue-100">
            <div class="w-8 h-8 rounded-lg bg-blue-100 flex items-center justify-center shrink-0">
              <svg class="w-4 h-4 text-blue-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"/>
              </svg>
            </div>
            <p class="text-xs text-blue-700 leading-relaxed">
              Sections with no data will be automatically skipped. The PDF is generated entirely on your device -- no data is sent to external servers.
            </p>
          </div>
        </div>

        <!-- ============================================ -->
        <!-- Action Buttons                                -->
        <!-- ============================================ -->
        <button (click)="downloadPdf()"
          [disabled]="isGenerating()"
          class="w-full flex items-center justify-center gap-2.5 px-6 py-4 rounded-2xl text-white text-base font-bold shadow-lg disabled:opacity-50 transition-all active:scale-[0.98]"
          style="background: linear-gradient(135deg, #4f46e5 0%, #7c3aed 100%); min-height: 52px;">
          @if (isGenerating() && generatingMode() === 'download') {
            <div class="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
            Generating PDF...
          } @else {
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17v3a2 2 0 002 2h14a2 2 0 002-2v-3"/>
            </svg>
            Export {{ availableSectionCount() }} Sections as PDF
          }
        </button>

        <button (click)="previewPdf()"
          [disabled]="isGenerating()"
          class="w-full flex items-center justify-center gap-2.5 px-6 py-3.5 bg-white border-2 border-gray-200 text-gray-700 rounded-2xl text-sm font-semibold hover:bg-gray-50 disabled:opacity-50 transition-all active:scale-[0.98]"
          style="min-height: 48px;">
          @if (isGenerating() && generatingMode() === 'preview') {
            <div class="w-4 h-4 border-2 border-primary-400 border-t-transparent rounded-full animate-spin"></div>
            Generating Preview...
          } @else {
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/>
              <path stroke-linecap="round" stroke-linejoin="round" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"/>
            </svg>
            Preview PDF
          }
        </button>
      }

      <!-- ============================================ -->
      <!-- Error State                                   -->
      <!-- ============================================ -->
      @if (!isLoading() && loadError()) {
        <div class="bg-white rounded-2xl border border-red-100 shadow-sm p-6 text-center">
          <div class="w-12 h-12 rounded-2xl bg-red-50 flex items-center justify-center mx-auto mb-3">
            <svg class="w-6 h-6 text-red-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-2.5L13.732 4c-.77-.833-1.964-.833-2.732 0L4.082 16.5c-.77.833.192 2.5 1.732 2.5z"/>
            </svg>
          </div>
          <p class="text-sm font-semibold text-gray-900 mb-1">Failed to load report data</p>
          <p class="text-xs text-gray-500 mb-4">{{ loadError() }}</p>
          <button (click)="loadReportData()"
            class="px-6 py-3 bg-primary-600 text-white rounded-xl text-sm font-semibold hover:bg-primary-700 transition-colors"
            style="min-height: 44px;">
            Try Again
          </button>
        </div>
      }

      <!-- ============================================ -->
      <!-- PDF Preview Modal                             -->
      <!-- ============================================ -->
      @if (previewUrl()) {
        <div class="fixed inset-0 bg-black/70 backdrop-blur-sm z-50 flex flex-col p-4 lg:p-6">
          <div class="flex items-center justify-between mb-4">
            <span class="text-white text-base font-bold">PDF Preview</span>
            <div class="flex gap-2.5">
              <button (click)="downloadPdf()"
                class="px-4 py-2.5 bg-primary-600 text-white rounded-xl text-sm font-semibold hover:bg-primary-700 flex items-center gap-2 transition-colors"
                style="min-height: 44px;">
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 10v6m0 0l-3-3m3 3l3-3M3 17v3a2 2 0 002 2h14a2 2 0 002-2v-3"/>
                </svg>
                Download
              </button>
              <button (click)="closePreview()"
                class="px-4 py-2.5 bg-white/20 text-white rounded-xl text-sm font-semibold hover:bg-white/30 transition-colors"
                style="min-height: 44px;">
                Close
              </button>
            </div>
          </div>
          <iframe
            [src]="previewUrl()! | safe:'resourceUrl'"
            class="flex-1 border-0 rounded-2xl bg-white shadow-2xl"
          ></iframe>
        </div>
      }

      <!-- ============================================ -->
      <!-- Share With Doctor Card                        -->
      <!-- ============================================ -->
      @if (!isLoading() && reportData()) {
        <div class="bg-white rounded-2xl border border-gray-100 shadow-sm p-5">
          <div class="flex items-start gap-3.5">
            <div class="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center shrink-0">
              <svg class="w-5 h-5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z"/>
              </svg>
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-sm font-bold text-gray-900">Share with your doctor</p>
              <p class="text-xs text-gray-500 mt-1 leading-relaxed">
                This PDF includes biomarker trends, diagnosis findings, treatment plans, and adherence statistics. Print it or email it to your healthcare provider.
              </p>
            </div>
          </div>
        </div>
      }

      <!-- ============================================ -->
      <!-- Privacy Note                                  -->
      <!-- ============================================ -->
      <div class="flex items-center justify-center gap-2 py-3">
        <svg class="w-4 h-4 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/>
        </svg>
        <p class="text-xs text-gray-400">
          Your data stays on your device. Nothing is uploaded to external servers.
        </p>
      </div>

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

  availableSectionCount = computed(() => this.sections().filter(s => s.available).length);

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
