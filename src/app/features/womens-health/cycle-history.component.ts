import { Component, signal, computed, OnInit, ViewChild, ElementRef } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Chart, registerables } from 'chart.js';
import { CycleTrackingService } from '../../core/services/cycle-tracking.service';
import { MenstrualCycle, CycleStats, CycleDailyLog, SYMPTOM_OPTIONS } from '../../core/models/cycle-tracking.model';

Chart.register(...registerables);

@Component({
  selector: 'app-cycle-history',
  standalone: true,
  imports: [RouterLink],
  template: `
    <!-- Header -->
    <div class="flex items-center justify-between mb-6">
      <div>
        <h1 class="text-2xl font-bold text-gray-900">Cycle History</h1>
        <p class="text-xs text-gray-500 mt-1">Track your cycle patterns over time</p>
      </div>
      <a routerLink="/womens-health" class="text-sm font-medium hover:underline" style="color: #e11d48;">← Back</a>
    </div>

    @if (loading()) {
      <div class="flex items-center justify-center py-20">
        <div class="animate-spin rounded-full h-8 w-8 border-b-2" style="border-color: #e11d48;"></div>
      </div>
    } @else {
      <div class="space-y-4">
        <!-- Cycle Length Trend Chart -->
        @if (cycles().length >= 2) {
          <div class="bg-white rounded-2xl border border-gray-100 p-5">
            <h3 class="text-sm font-bold text-gray-800 mb-3">Cycle Length Trend</h3>
            <canvas #cycleLengthCanvas height="180"></canvas>
          </div>
        }

        <!-- Period Length Trend Chart -->
        @if (cycles().length >= 2) {
          <div class="bg-white rounded-2xl border border-gray-100 p-5">
            <h3 class="text-sm font-bold text-gray-800 mb-3">Period Length Trend</h3>
            <canvas #periodLengthCanvas height="180"></canvas>
          </div>
        }

        <!-- Symptom Frequency Chart -->
        @if (symptomCounts().length > 0) {
          <div class="bg-white rounded-2xl border border-gray-100 p-5">
            <h3 class="text-sm font-bold text-gray-800 mb-3">Most Common Symptoms</h3>
            <canvas #symptomCanvas height="200"></canvas>
          </div>
        }

        <!-- History Table -->
        <div class="bg-white rounded-2xl border border-gray-100 overflow-hidden">
          <div class="px-5 py-3 border-b border-gray-50">
            <h3 class="text-sm font-bold text-gray-800">All Cycles</h3>
          </div>
          @if (cycles().length === 0) {
            <div class="py-10 text-center text-sm text-gray-400">No cycles tracked yet</div>
          } @else {
            <div class="overflow-x-auto">
              <table class="w-full text-sm">
                <thead>
                  <tr class="text-left text-[10px] text-gray-400 uppercase tracking-wider border-b border-gray-100">
                    <th class="px-4 py-2.5">#</th>
                    <th class="px-4 py-2.5">Start Date</th>
                    <th class="px-4 py-2.5">End Date</th>
                    <th class="px-4 py-2.5">Cycle Length</th>
                    <th class="px-4 py-2.5">Period Length</th>
                  </tr>
                </thead>
                <tbody>
                  @for (cycle of cycles(); track cycle.id) {
                    <tr class="border-b border-gray-50 hover:bg-gray-50/50">
                      <td class="px-4 py-2.5 text-gray-400">{{ cycle.cycle_number || '—' }}</td>
                      <td class="px-4 py-2.5 text-gray-700 font-medium">{{ formatDate(cycle.period_start) }}</td>
                      <td class="px-4 py-2.5 text-gray-600">{{ cycle.period_end ? formatDate(cycle.period_end) : 'Ongoing' }}</td>
                      <td class="px-4 py-2.5">
                        @if (cycle.cycle_length) {
                          <span class="font-medium text-gray-700">{{ cycle.cycle_length }}d</span>
                        } @else {
                          <span class="text-gray-400">—</span>
                        }
                      </td>
                      <td class="px-4 py-2.5">
                        @if (cycle.period_length) {
                          <span class="font-medium text-gray-700">{{ cycle.period_length }}d</span>
                        } @else {
                          <span class="text-gray-400">—</span>
                        }
                      </td>
                    </tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </div>
      </div>
    }
  `,
  styles: [`:host { display: block; padding: 24px; max-width: 900px; margin: 0 auto; }`],
})
export class CycleHistoryComponent implements OnInit {
  loading = signal(true);
  cycles = signal<MenstrualCycle[]>([]);
  symptomCounts = signal<{ symptom: string; count: number }[]>([]);

  @ViewChild('cycleLengthCanvas') cycleLengthCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('periodLengthCanvas') periodLengthCanvas!: ElementRef<HTMLCanvasElement>;
  @ViewChild('symptomCanvas') symptomCanvas!: ElementRef<HTMLCanvasElement>;

  private charts: Chart[] = [];

  constructor(private cycleService: CycleTrackingService) {}

  async ngOnInit(): Promise<void> {
    this.loading.set(true);
    try {
      const [cycles, logs] = await Promise.all([
        this.cycleService.getCycleHistory(24),
        this.loadAllSymptomLogs(),
      ]);
      this.cycles.set(cycles);
      this.buildSymptomCounts(logs);

      setTimeout(() => this.renderCharts(), 100);
    } catch (err) {
      console.error('[CycleHistory] load error:', err);
    } finally {
      this.loading.set(false);
    }
  }

  private async loadAllSymptomLogs(): Promise<CycleDailyLog[]> {
    // Get last 6 months of logs
    const end = new Date().toISOString().split('T')[0];
    const start = new Date();
    start.setMonth(start.getMonth() - 6);
    return this.cycleService.getDailyLogsRange(this.cycleService.formatDate(start), end);
  }

  private buildSymptomCounts(logs: CycleDailyLog[]): void {
    const counts = new Map<string, number>();
    for (const log of logs) {
      const symptoms = (log.symptoms as string[]) || [];
      for (const s of symptoms) {
        counts.set(s, (counts.get(s) || 0) + 1);
      }
    }
    const sorted = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([symptom, count]) => ({ symptom, count }));
    this.symptomCounts.set(sorted);
  }

  renderCharts(): void {
    this.charts.forEach(c => c.destroy());
    this.charts = [];

    const cycles = this.cycles().filter(c => c.cycle_length).reverse();

    // Cycle length chart
    if (this.cycleLengthCanvas && cycles.length >= 2) {
      const labels = cycles.map(c => new Date(c.period_start).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }));
      const data = cycles.map(c => c.cycle_length!);
      this.charts.push(new Chart(this.cycleLengthCanvas.nativeElement, {
        type: 'line',
        data: {
          labels,
          datasets: [{
            label: 'Cycle Length',
            data,
            borderColor: '#e11d48',
            backgroundColor: 'rgba(225, 29, 72, 0.1)',
            fill: true,
            tension: 0.3,
            pointRadius: 4,
            pointBackgroundColor: '#e11d48',
          }],
        },
        options: {
          responsive: true,
          scales: {
            y: { beginAtZero: false, grid: { color: 'rgba(0,0,0,0.04)' }, ticks: { font: { size: 10 } } },
            x: { grid: { display: false }, ticks: { font: { size: 10 } } },
          },
          plugins: { legend: { display: false } },
        },
      }));
    }

    // Period length chart
    const withPeriod = this.cycles().filter(c => c.period_length).reverse();
    if (this.periodLengthCanvas && withPeriod.length >= 2) {
      const labels = withPeriod.map(c => new Date(c.period_start).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }));
      const data = withPeriod.map(c => c.period_length!);
      this.charts.push(new Chart(this.periodLengthCanvas.nativeElement, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Period Length',
            data,
            backgroundColor: '#fda4af',
            borderColor: '#e11d48',
            borderWidth: 1,
            borderRadius: 4,
          }],
        },
        options: {
          responsive: true,
          scales: {
            y: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.04)' }, ticks: { font: { size: 10 } } },
            x: { grid: { display: false }, ticks: { font: { size: 10 } } },
          },
          plugins: { legend: { display: false } },
        },
      }));
    }

    // Symptom frequency chart
    const sc = this.symptomCounts();
    if (this.symptomCanvas && sc.length > 0) {
      const labels = sc.map(s => {
        const opt = SYMPTOM_OPTIONS.find(o => o.value === s.symptom);
        return opt?.label || s.symptom;
      });
      const data = sc.map(s => s.count);
      this.charts.push(new Chart(this.symptomCanvas.nativeElement, {
        type: 'bar',
        data: {
          labels,
          datasets: [{
            label: 'Occurrences',
            data,
            backgroundColor: '#fecdd3',
            borderColor: '#e11d48',
            borderWidth: 1,
            borderRadius: 4,
          }],
        },
        options: {
          indexAxis: 'y',
          responsive: true,
          scales: {
            x: { beginAtZero: true, grid: { color: 'rgba(0,0,0,0.04)' }, ticks: { font: { size: 10 } } },
            y: { grid: { display: false }, ticks: { font: { size: 10 } } },
          },
          plugins: { legend: { display: false } },
        },
      }));
    }
  }

  formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
  }
}
