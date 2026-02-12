import { Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DiaryService, DiaryEntry, DailySummary } from '../../core/services/diary.service';
import { HealthCameraComponent } from '../../shared/components/health-camera/health-camera.component';
import { HealthCameraService, ClassificationResult, RoutingResult, IMAGE_TYPE_ICONS } from '../../core/services/health-camera.service';

@Component({
  selector: 'app-diary',
  standalone: true,
  imports: [FormsModule, HealthCameraComponent],
  template: `
    <div class="space-y-6 animate-fade-in">

      <!-- Header -->
      <div class="flex items-center justify-between">
        <div>
          <h1 class="text-xl font-bold text-gray-900">Lifestyle Diary</h1>
          <p class="text-xs text-gray-500 mt-0.5">Your daily health journal — text or voice, zero judgement</p>
        </div>
      </div>

      <!-- ========== Today's Entry ========== -->
      <div class="card p-5">
        <h2 class="text-sm font-semibold text-gray-800 mb-3 flex items-center gap-2">
          <span class="text-base">📝</span> Today
          <span class="text-[10px] text-gray-400 font-normal ml-auto">{{ todayDate }}</span>
        </h2>

        <!-- Input area -->
        <div class="flex gap-2 mb-4">
          <textarea [(ngModel)]="newEntry"
            placeholder="Had poha and chai for breakfast, went for a 20 min walk in the park..."
            rows="3"
            [disabled]="savingEntry() || recording() || showCamera()"
            class="flex-1 border border-gray-200 rounded-lg px-3 py-2.5 text-sm resize-none font-sans focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            (keydown)="$any($event).ctrlKey && $any($event).key === 'Enter' && saveEntry()">
          </textarea>
          <div class="flex flex-col gap-1.5 shrink-0">
            <button (click)="saveEntry()"
              [disabled]="!newEntry.trim() || savingEntry() || recording() || showCamera()"
              class="px-3 py-2 bg-primary-600 text-white rounded-lg text-xs font-medium hover:bg-primary-700 transition-colors disabled:opacity-40">
              @if (savingEntry()) { Saving... } @else { Save }
            </button>
            @if (recording()) {
              <button (click)="stopRecording()"
                class="px-3 py-2 bg-red-600 text-white rounded-lg text-xs font-medium hover:bg-red-700 transition-colors">
                ⏹ {{ recordingSec() }}s
              </button>
            } @else {
              <button (click)="startRecording()" [disabled]="savingEntry() || showCamera()"
                class="px-3 py-2 bg-gray-100 text-gray-600 rounded-lg text-xs font-medium hover:bg-gray-200 transition-colors border border-gray-200 disabled:opacity-40">
                🎤 Voice
              </button>
            }
            <button (click)="showCamera.set(!showCamera())" [disabled]="savingEntry() || recording()"
              class="px-3 py-2 rounded-lg text-xs font-medium transition-colors border disabled:opacity-40"
              [class]="showCamera() ? 'bg-primary-100 text-primary-700 border-primary-300' : 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'">
              📸 Photo
            </button>
          </div>
        </div>

        <!-- Camera Panel -->
        @if (showCamera()) {
          <div class="mb-4 p-3 bg-gray-50 rounded-xl border border-gray-200">
            <app-health-camera
              contextHint="diary"
              mode="inline"
              (saved)="onCameraSaved($event)"
              (dismissed)="showCamera.set(false)"
            />
          </div>
        }

        @if (entryError()) {
          <p class="text-xs text-red-500 mb-3">{{ entryError() }}</p>
        }

        <!-- Today's entries -->
        @if (todayEntries().length > 0) {
          <div class="space-y-2">
            @for (entry of todayEntries(); track entry.id) {
              <div class="p-3 bg-gray-50 rounded-lg border border-gray-100">
                <div class="flex items-start gap-2">
                  <!-- Photo thumbnail (if available) -->
                  @if (getEntryThumbnail(entry)) {
                    <div class="shrink-0">
                      <img [src]="'data:image/jpeg;base64,' + getEntryThumbnail(entry)" alt="Photo"
                        class="w-14 h-14 rounded-lg object-cover border border-gray-200 cursor-pointer hover:opacity-80 transition-opacity"
                        (click)="toggleFullImage(entry.id)">
                    </div>
                  }
                  <div class="flex-1 min-w-0">
                    <p class="text-sm text-gray-800 leading-relaxed">{{ entry.raw_text }}</p>
                    <div class="flex items-center gap-3 mt-1.5 text-[10px] text-gray-400">
                      <span>{{ formatTime(entry.entry_time) }}</span>
                      <span class="flex items-center gap-0.5">
                        @if (isPhotoEntry(entry)) {
                          📸
                        } @else if (entry.input_source === 'voice') {
                          🎤
                        } @else {
                          ⌨️
                        }
                        {{ isPhotoEntry(entry) ? 'photo' : entry.input_source }}
                      </span>
                      @if (getPhotoType(entry)) {
                        <span class="px-1.5 py-0.5 bg-primary-50 text-primary-600 rounded-full text-[10px] font-medium">
                          {{ getPhotoTypeIcon(entry) }} {{ getPhotoType(entry) }}
                        </span>
                      }
                      <span [class]="entry.extraction_status === 'completed' ? 'text-green-500' : entry.extraction_status === 'failed' ? 'text-red-400' : 'text-yellow-500'">
                        {{ entry.extraction_status === 'completed' ? '✅ Processed' : entry.extraction_status === 'pending' ? '⏳ Processing' : entry.extraction_status === 'processing' ? '⏳ Processing' : '❌ Failed' }}
                      </span>
                    </div>
                  </div>
                </div>

                <!-- Full image overlay -->
                @if (expandedImageId() === entry.id && getEntryThumbnail(entry)) {
                  <div class="mt-2 pt-2 border-t border-gray-100">
                    <img [src]="'data:image/jpeg;base64,' + getEntryThumbnail(entry)" alt="Full photo"
                      class="w-full max-w-xs rounded-lg border border-gray-200">
                  </div>
                }

                <!-- Extracted data preview -->
                @if (entry.extraction_status === 'completed' && entry.extracted_data) {
                  <div class="mt-2 pt-2 border-t border-gray-100">
                    <div class="flex flex-wrap gap-1.5">
                      @if (entry.extracted_data.wake_time) {
                        <span class="text-[10px] px-1.5 py-0.5 bg-blue-50 text-blue-600 rounded-full">⏰ Wake {{ entry.extracted_data.wake_time }}</span>
                      }
                      @for (meal of entry.extracted_data.meals || []; track $index) {
                        <span class="text-[10px] px-1.5 py-0.5 bg-green-50 text-green-600 rounded-full">🍽 {{ meal.type }}: {{ meal.items?.join(', ') }}</span>
                      }
                      @for (act of entry.extracted_data.activity || []; track $index) {
                        <span class="text-[10px] px-1.5 py-0.5 bg-purple-50 text-purple-600 rounded-full">🏃 {{ act.type }} {{ act.duration_min }}min</span>
                      }
                      @if (entry.extracted_data.beverages?.chai?.count) {
                        <span class="text-[10px] px-1.5 py-0.5 bg-amber-50 text-amber-600 rounded-full">☕ Chai x{{ entry.extracted_data.beverages.chai.count }}</span>
                      }
                      @for (sym of entry.extracted_data.symptoms || []; track $index) {
                        <span class="text-[10px] px-1.5 py-0.5 bg-red-50 text-red-600 rounded-full">🤒 {{ sym.symptom }}</span>
                      }
                      @for (tag of entry.extracted_data.day_tags || []; track tag) {
                        <span class="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-500 rounded-full">#{{ tag }}</span>
                      }
                      <!-- Food photo calories badge -->
                      @if (getPhotoCalories(entry)) {
                        <span class="text-[10px] px-1.5 py-0.5 bg-orange-50 text-orange-600 rounded-full">🔥 ~{{ getPhotoCalories(entry) }} cal</span>
                      }
                    </div>
                  </div>
                }
              </div>
            }
          </div>
        } @else if (!loading()) {
          <div class="text-center py-6">
            <p class="text-sm text-gray-400">No entries today yet. How's your day going?</p>
          </div>
        }

        <!-- Today's Summary -->
        @if (todaySummary()) {
          <div class="mt-4 p-3 bg-blue-50 rounded-lg border border-blue-100">
            <p class="text-[10px] font-semibold text-blue-700 mb-1">📊 Today's Summary</p>
            <p class="text-xs text-blue-800">{{ todaySummary()!.day_summary }}</p>
            <div class="flex gap-3 mt-2 text-[10px] text-blue-600">
              @if (todaySummary()!.total_meals) { <span>🍽 {{ todaySummary()!.total_meals }} meals</span> }
              @if (todaySummary()!.total_activity_minutes) { <span>🏃 {{ todaySummary()!.total_activity_minutes }}min activity</span> }
              @if (todaySummary()!.beverages?.chai) { <span>☕ {{ todaySummary()!.beverages.chai }} chai</span> }
            </div>
          </div>
        }
      </div>

      <!-- ========== History (Last 30 Days) ========== -->
      <div class="card p-5">
        <h2 class="text-sm font-semibold text-gray-800 mb-3 flex items-center gap-2">
          <span class="text-base">📅</span> Recent History
        </h2>

        @if (recentSummaries().length > 0) {
          <div class="space-y-2">
            @for (summary of recentSummaries(); track summary.date) {
              <div class="p-3 bg-gray-50 rounded-lg border border-gray-100 cursor-pointer hover:bg-gray-100 transition-colors"
                (click)="toggleDayExpand(summary.date)">
                <div class="flex items-center justify-between">
                  <div class="flex items-center gap-3">
                    <div class="w-10 h-10 bg-white rounded-lg border border-gray-200 flex flex-col items-center justify-center shrink-0">
                      <span class="text-[9px] text-gray-400 uppercase leading-none">{{ getDayName(summary.date) }}</span>
                      <span class="text-sm font-bold text-gray-800 leading-tight">{{ getDayNumber(summary.date) }}</span>
                    </div>
                    <div class="flex-1 min-w-0">
                      <p class="text-xs text-gray-700 line-clamp-1">{{ summary.day_summary || 'No summary' }}</p>
                      <div class="flex items-center gap-2 mt-1">
                        @if (summary.total_meals) {
                          <span class="text-[10px] text-gray-400">🍽 {{ summary.total_meals }}</span>
                        }
                        @if (summary.total_activity_minutes) {
                          <span class="text-[10px] text-green-500">🏃 {{ summary.total_activity_minutes }}m</span>
                        }
                        @if (summary.stress_level === 'high') {
                          <span class="text-[10px] text-red-400">😰 stressed</span>
                        }
                        @if (summary.beverages?.chai) {
                          <span class="text-[10px] text-amber-500">☕{{ summary.beverages.chai }}</span>
                        }
                      </div>
                    </div>
                  </div>
                  <svg class="w-4 h-4 text-gray-300 shrink-0 transition-transform"
                    [class.rotate-180]="expandedDay() === summary.date"
                    fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M19 9l-7 7-7-7"/>
                  </svg>
                </div>

                <!-- Expanded day view -->
                @if (expandedDay() === summary.date) {
                  <div class="mt-3 pt-3 border-t border-gray-200 space-y-2" (click)="$event.stopPropagation()">
                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[10px]">
                      @if (summary.wake_time) {
                        <div class="bg-white p-2 rounded border border-gray-100">
                          <div class="text-gray-400">Wake</div>
                          <div class="font-semibold text-gray-700">{{ summary.wake_time }}</div>
                        </div>
                      }
                      @if (summary.sleep_time) {
                        <div class="bg-white p-2 rounded border border-gray-100">
                          <div class="text-gray-400">Sleep</div>
                          <div class="font-semibold text-gray-700">{{ summary.sleep_time }}</div>
                        </div>
                      }
                      @if (summary.estimated_sleep_hours) {
                        <div class="bg-white p-2 rounded border border-gray-100">
                          <div class="text-gray-400">Sleep Hours</div>
                          <div class="font-semibold text-gray-700">{{ summary.estimated_sleep_hours }}h</div>
                        </div>
                      }
                      @if (summary.total_activity_minutes) {
                        <div class="bg-white p-2 rounded border border-gray-100">
                          <div class="text-gray-400">Activity</div>
                          <div class="font-semibold text-gray-700">{{ summary.total_activity_minutes }}min</div>
                        </div>
                      }
                    </div>
                    <!-- Day tags -->
                    @if (summary.day_tags?.length) {
                      <div class="flex flex-wrap gap-1">
                        @for (tag of summary.day_tags; track tag) {
                          <span class="text-[10px] px-1.5 py-0.5 bg-gray-100 text-gray-500 rounded-full">#{{ tag }}</span>
                        }
                      </div>
                    }
                    <!-- Symptoms -->
                    @if (summary.symptoms?.length) {
                      <div class="flex flex-wrap gap-1">
                        @for (sym of summary.symptoms; track $index) {
                          <span class="text-[10px] px-1.5 py-0.5 bg-red-50 text-red-500 rounded-full">{{ sym.symptom || sym }}</span>
                        }
                      </div>
                    }
                  </div>
                }
              </div>
            }
          </div>
        } @else if (!loading()) {
          <div class="text-center py-6">
            <p class="text-sm text-gray-400">No history yet. Start logging your day!</p>
          </div>
        }
      </div>

      <!-- ========== Patterns (if 7+ days) ========== -->
      @if (recentSummaries().length >= 7) {
        <div class="card p-5">
          <h2 class="text-sm font-semibold text-gray-800 mb-3 flex items-center gap-2">
            <span class="text-base">📊</span> Your Patterns (last {{ recentSummaries().length }} days)
          </h2>

          <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
            @if (patterns().avgWake) {
              <div class="p-3 bg-blue-50 rounded-lg">
                <div class="text-[10px] text-blue-500">Avg Wake Time</div>
                <div class="text-lg font-bold text-blue-700">{{ patterns().avgWake }}</div>
              </div>
            }
            @if (patterns().avgSleep) {
              <div class="p-3 bg-indigo-50 rounded-lg">
                <div class="text-[10px] text-indigo-500">Avg Sleep Time</div>
                <div class="text-lg font-bold text-indigo-700">{{ patterns().avgSleep }}</div>
              </div>
            }
            <div class="p-3 bg-green-50 rounded-lg">
              <div class="text-[10px] text-green-500">Exercise Days</div>
              <div class="text-lg font-bold text-green-700">{{ patterns().exerciseDays }}/{{ recentSummaries().length }}</div>
            </div>
            @if (patterns().avgChaiPerDay > 0) {
              <div class="p-3 bg-amber-50 rounded-lg">
                <div class="text-[10px] text-amber-500">Avg Chai/Day</div>
                <div class="text-lg font-bold text-amber-700">{{ patterns().avgChaiPerDay.toFixed(1) }}</div>
              </div>
            }
            <div class="p-3 bg-purple-50 rounded-lg">
              <div class="text-[10px] text-purple-500">Home-Cooked</div>
              <div class="text-lg font-bold text-purple-700">{{ patterns().homeCookedPct.toFixed(0) }}%</div>
            </div>
            @if (patterns().stressDays > 0) {
              <div class="p-3 bg-red-50 rounded-lg">
                <div class="text-[10px] text-red-500">Stress Days</div>
                <div class="text-lg font-bold text-red-700">{{ patterns().stressDays }}</div>
              </div>
            }
          </div>

          <!-- Top foods -->
          @if (patterns().topFoods.length > 0) {
            <div class="mt-4">
              <h3 class="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">Most Common Foods</h3>
              <div class="flex flex-wrap gap-1.5">
                @for (food of patterns().topFoods; track food[0]) {
                  <span class="text-xs px-2 py-0.5 bg-gray-100 rounded-full text-gray-600">{{ food[0] }} <span class="text-gray-400">({{ food[1] }}x)</span></span>
                }
              </div>
            </div>
          }

          <!-- Common symptoms -->
          @if (patterns().commonSymptoms.length > 0) {
            <div class="mt-3">
              <h3 class="text-[10px] font-bold text-gray-500 uppercase tracking-wider mb-2">Recurring Symptoms</h3>
              <div class="flex flex-wrap gap-1.5">
                @for (sym of patterns().commonSymptoms; track sym[0]) {
                  <span class="text-xs px-2 py-0.5 bg-red-50 rounded-full text-red-600">{{ sym[0] }} <span class="text-red-300">({{ sym[1] }}x)</span></span>
                }
              </div>
            </div>
          }
        </div>
      }

      <!-- Loading -->
      @if (loading()) {
        <div class="flex items-center justify-center py-12">
          <div class="animate-spin rounded-full h-8 w-8 border-b-2 border-primary-600"></div>
        </div>
      }
    </div>
  `,
})
export class DiaryComponent implements OnInit {

  loading = signal(true);
  todayEntries = signal<DiaryEntry[]>([]);
  todaySummary = signal<DailySummary | null>(null);
  recentSummaries = signal<DailySummary[]>([]);
  expandedDay = signal<string | null>(null);
  savingEntry = signal(false);
  entryError = signal('');
  recording = signal(false);
  recordingSec = signal(0);
  showCamera = signal(false);
  expandedImageId = signal<string | null>(null);

  newEntry = '';
  todayDate = new Date().toISOString().split('T')[0];

  patterns = signal<{
    avgWake: string | null;
    avgSleep: string | null;
    exerciseDays: number;
    avgChaiPerDay: number;
    homeCookedPct: number;
    stressDays: number;
    topFoods: [string, number][];
    commonSymptoms: [string, number][];
  }>({
    avgWake: null, avgSleep: null, exerciseDays: 0, avgChaiPerDay: 0,
    homeCookedPct: 0, stressDays: 0, topFoods: [], commonSymptoms: [],
  });

  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private recordingInterval: any;

  constructor(
    private diaryService: DiaryService,
    private healthCameraService: HealthCameraService,
  ) {}

  ngOnInit(): void {
    this.loadAll();
  }

  async loadAll(): Promise<void> {
    this.loading.set(true);
    try {
      const [entries, summary, summaries] = await Promise.all([
        this.diaryService.getTodayEntries(),
        this.diaryService.getDailySummary(this.todayDate),
        this.diaryService.getRecentSummaries(30),
      ]);
      this.todayEntries.set(entries);
      this.todaySummary.set(summary);
      this.recentSummaries.set(summaries);
      this.computePatterns(summaries);
    } catch (err) {
      console.error('[Diary] Load error:', err);
    } finally {
      this.loading.set(false);
    }
  }

  async saveEntry(): Promise<void> {
    const text = this.newEntry.trim();
    if (!text) return;

    this.savingEntry.set(true);
    this.entryError.set('');
    try {
      await this.diaryService.saveEntry(text, 'text');
      this.newEntry = '';
      // Reload entries
      const entries = await this.diaryService.getTodayEntries();
      this.todayEntries.set(entries);
    } catch (err: any) {
      this.entryError.set('Failed to save entry. Try again.');
      console.error('[Diary] Save error:', err);
    } finally {
      this.savingEntry.set(false);
    }
  }

  async startRecording(): Promise<void> {
    this.entryError.set('');
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.mediaRecorder = new MediaRecorder(stream, {
        mimeType: MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/ogg',
      });
      this.audioChunks = [];
      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) this.audioChunks.push(e.data);
      };
      this.mediaRecorder.start();
      this.recording.set(true);
      this.recordingSec.set(0);
      this.recordingInterval = setInterval(() => this.recordingSec.update(s => s + 1), 1000);
    } catch {
      this.entryError.set('Microphone access denied.');
    }
  }

  async stopRecording(): Promise<void> {
    if (!this.mediaRecorder) return;
    this.mediaRecorder.stop();
    this.recording.set(false);
    clearInterval(this.recordingInterval);

    await new Promise<void>(resolve => { this.mediaRecorder!.onstop = () => resolve(); });
    this.mediaRecorder.stream.getTracks().forEach(t => t.stop());

    const audioBlob = new Blob(this.audioChunks, { type: this.mediaRecorder.mimeType || 'audio/webm' });
    const duration = this.recordingSec();

    this.savingEntry.set(true);
    try {
      const result = await this.diaryService.transcribeAudio(audioBlob);
      if (result.transcript) {
        await this.diaryService.saveEntry(result.transcript, 'voice', result.audioUrl, duration);
        const entries = await this.diaryService.getTodayEntries();
        this.todayEntries.set(entries);
      } else {
        this.entryError.set('Could not transcribe. Try typing instead.');
      }
    } catch {
      this.entryError.set('Transcription failed. Try typing instead.');
    } finally {
      this.savingEntry.set(false);
    }
  }

  toggleDayExpand(date: string): void {
    this.expandedDay.update(d => d === date ? null : date);
  }

  formatTime(time: string): string {
    if (!time) return '';
    const [h, m] = time.split(':').map(Number);
    const ampm = h >= 12 ? 'PM' : 'AM';
    const h12 = h % 12 || 12;
    return `${h12}:${m.toString().padStart(2, '0')} ${ampm}`;
  }

  getDayName(dateStr: string): string {
    return new Date(dateStr + 'T00:00:00').toLocaleDateString('en', { weekday: 'short' });
  }

  getDayNumber(dateStr: string): string {
    return new Date(dateStr + 'T00:00:00').getDate().toString();
  }

  // ============================
  // Camera integration
  // ============================

  async onCameraSaved(event: {
    classification: ClassificationResult;
    routing: RoutingResult;
    imageDataUrl?: string;
    imageThumbnail?: string;
  }): Promise<void> {
    this.showCamera.set(false);

    // Reload diary entries to pick up any newly created entries
    try {
      const entries = await this.diaryService.getTodayEntries();
      this.todayEntries.set(entries);
    } catch {
      // non-fatal
    }
  }

  // ============================
  // Photo entry display helpers
  // ============================

  /** Check if a diary entry came from a photo capture */
  isPhotoEntry(entry: DiaryEntry): boolean {
    return entry.raw_text?.startsWith('📸') || entry.raw_text?.includes('photo captured') || false;
  }

  /** Get thumbnail base64 from entry's extracted_data */
  getEntryThumbnail(entry: DiaryEntry): string | null {
    const ed = entry.extracted_data as any;
    return ed?._photo_thumbnail || null;
  }

  /** Get photo type label if this is a photo entry */
  getPhotoType(entry: DiaryEntry): string | null {
    const ed = entry.extracted_data as any;
    return ed?._photo_type || null;
  }

  /** Get photo type icon */
  getPhotoTypeIcon(entry: DiaryEntry): string {
    const ed = entry.extracted_data as any;
    const type = ed?._photo_type_key;
    return type ? (IMAGE_TYPE_ICONS[type as keyof typeof IMAGE_TYPE_ICONS] || '📸') : '📸';
  }

  /** Get calorie estimate from photo entry */
  getPhotoCalories(entry: DiaryEntry): number | null {
    const ed = entry.extracted_data as any;
    return ed?._photo_calories || null;
  }

  /** Toggle full-size image display */
  toggleFullImage(entryId: string): void {
    this.expandedImageId.update(id => id === entryId ? null : entryId);
  }

  private computePatterns(summaries: DailySummary[]): void {
    if (summaries.length < 2) return;

    const n = summaries.length;
    const wakeTimes = summaries.map(s => s.wake_time).filter(Boolean) as string[];
    const sleepTimes = summaries.map(s => s.sleep_time).filter(Boolean) as string[];
    const exerciseDays = summaries.filter(s => (s.total_activity_minutes || 0) > 0).length;
    const totalChai = summaries.reduce((s, d) => s + (d.beverages?.chai || 0), 0);
    const totalMeals = summaries.reduce((s, d) => s + (d.total_meals || 0), 0);
    const homeCooked = summaries.reduce((s, d) => s + (d.home_cooked_meals || 0), 0);
    const stressDays = summaries.filter(s => s.stress_level === 'high' || s.stress_level === 'moderate').length;

    const foodFreq: Record<string, number> = {};
    summaries.forEach(s => {
      (s.meals || []).forEach((m: any) => {
        (m.items || []).forEach((item: string) => { foodFreq[item] = (foodFreq[item] || 0) + 1; });
      });
    });

    const symptomFreq: Record<string, number> = {};
    summaries.forEach(s => {
      (s.symptoms || []).forEach((sym: any) => {
        const name = sym.symptom || String(sym);
        symptomFreq[name] = (symptomFreq[name] || 0) + 1;
      });
    });

    this.patterns.set({
      avgWake: this.averageTime(wakeTimes),
      avgSleep: this.averageTime(sleepTimes),
      exerciseDays,
      avgChaiPerDay: totalChai / n,
      homeCookedPct: totalMeals > 0 ? (homeCooked / totalMeals) * 100 : 0,
      stressDays,
      topFoods: Object.entries(foodFreq).sort((a, b) => b[1] - a[1]).slice(0, 10) as [string, number][],
      commonSymptoms: Object.entries(symptomFreq).sort((a, b) => b[1] - a[1]).slice(0, 5) as [string, number][],
    });
  }

  private averageTime(times: string[]): string | null {
    if (!times.length) return null;
    const mins = times.map(t => { const [h, m] = t.split(':').map(Number); return h * 60 + (m || 0); });
    const avg = mins.reduce((s, m) => s + m, 0) / mins.length;
    return `${Math.floor(avg / 60).toString().padStart(2, '0')}:${Math.round(avg % 60).toString().padStart(2, '0')}`;
  }
}
