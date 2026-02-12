import { Component, signal, OnInit, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DiaryService } from '../../../core/services/diary.service';

@Component({
  selector: 'app-diary-fab',
  standalone: true,
  imports: [FormsModule],
  template: `
    <!-- FAB Button (collapsed) -->
    @if (!isExpanded()) {
      <button (click)="toggle()"
        class="fixed bottom-6 right-6 w-14 h-14 rounded-full bg-primary-600 text-white border-none cursor-pointer text-2xl z-[1000] flex items-center justify-center shadow-lg hover:bg-primary-700 hover:scale-105 transition-all"
        title="Log your day">
        <span>📝</span>
      </button>
    }

    <!-- Expanded diary input -->
    @if (isExpanded()) {
      <!-- Backdrop -->
      <div (click)="toggle()" class="fixed inset-0 bg-black/10 z-[999]"></div>

      <div class="fixed bottom-6 right-6 w-[340px] bg-white rounded-2xl shadow-2xl z-[1000] overflow-hidden animate-fade-in">
        <!-- Header -->
        <div class="px-4 py-3 bg-primary-600 text-white flex justify-between items-center">
          <span class="font-semibold text-sm">📝 How's your day?</span>
          <button (click)="toggle()" class="bg-transparent border-none text-white cursor-pointer text-lg leading-none opacity-80 hover:opacity-100">✕</button>
        </div>

        <!-- Saved confirmation -->
        @if (saved()) {
          <div class="py-8 text-center">
            <div class="text-5xl mb-2">✓</div>
            <p class="text-green-600 font-semibold text-sm m-0">Saved!</p>
            @if (diaryText()) {
              <p class="text-xs text-gray-400 mt-2 px-4">{{ diaryText().length > 60 ? diaryText().substring(0, 60) + '...' : diaryText() }}</p>
            }
          </div>
        } @else {
          <!-- Text input -->
          <div class="px-4 pt-3 pb-1">
            <textarea [(ngModel)]="diaryText"
              placeholder="Woke up at 7, had poha and chai for breakfast..."
              rows="4"
              [disabled]="isRecording() || isSaving()"
              class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm resize-none font-sans focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent">
            </textarea>
            <p class="mt-1 mb-0 text-[11px] text-gray-400">
              English, Hindi, or Hinglish. Ctrl+Enter to save.
            </p>
          </div>

          <!-- Recording indicator -->
          @if (isRecording()) {
            <div class="px-4 py-2 bg-red-50 text-center">
              <span class="text-red-600 font-semibold text-sm">
                🔴 Recording... {{ recordingSeconds() }}s
              </span>
            </div>
          }

          <!-- Error message -->
          @if (errorMsg()) {
            <div class="px-4 py-1.5">
              <p class="text-xs text-red-500 m-0">{{ errorMsg() }}</p>
            </div>
          }

          <!-- Actions -->
          <div class="px-4 py-3 flex justify-between items-center">
            @if (isRecording()) {
              <button (click)="stopRecording()"
                class="px-4 py-2 bg-red-600 text-white border-none rounded-lg cursor-pointer text-xs font-medium hover:bg-red-700 transition-colors">
                ⏹ Stop & Save
              </button>
            } @else {
              <button (click)="startRecording()" [disabled]="isSaving()"
                class="px-4 py-2 bg-gray-100 text-gray-600 border border-gray-200 rounded-lg cursor-pointer text-xs font-medium hover:bg-gray-200 transition-colors disabled:opacity-40">
                🎤 Voice
              </button>
            }

            <button (click)="save()"
              [disabled]="!diaryText().trim() || isSaving() || isRecording()"
              class="px-5 py-2 bg-primary-600 text-white border-none rounded-lg cursor-pointer text-xs font-medium hover:bg-primary-700 transition-colors disabled:opacity-40">
              @if (isSaving()) {
                Saving...
              } @else {
                Save ✓
              }
            </button>
          </div>
        }
      </div>
    }
  `,
})
export class DiaryFabComponent implements OnInit, OnDestroy {
  isExpanded = signal(false);
  diaryText = signal('');
  isSaving = signal(false);
  saved = signal(false);
  isRecording = signal(false);
  recordingSeconds = signal(0);
  errorMsg = signal('');

  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private recordingInterval: any;
  private openHandler = () => this.isExpanded.set(true);

  constructor(private diaryService: DiaryService) {}

  ngOnInit(): void {
    document.addEventListener('open-diary-fab', this.openHandler);
  }

  ngOnDestroy(): void {
    document.removeEventListener('open-diary-fab', this.openHandler);
  }

  toggle(): void {
    this.isExpanded.update(v => !v);
    if (!this.isExpanded()) {
      this.reset();
    }
  }

  async save(): Promise<void> {
    const text = this.diaryText().trim();
    if (!text) return;

    this.isSaving.set(true);
    this.errorMsg.set('');
    try {
      await this.diaryService.saveEntry(text, 'text');
      this.saved.set(true);
      setTimeout(() => {
        this.isExpanded.set(false);
        this.reset();
      }, 1500);
    } catch (err: any) {
      console.error('[DiaryFab] Save failed:', err);
      this.errorMsg.set('Failed to save. Try again.');
    } finally {
      this.isSaving.set(false);
    }
  }

  async startRecording(): Promise<void> {
    this.errorMsg.set('');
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
      this.isRecording.set(true);
      this.recordingSeconds.set(0);

      this.recordingInterval = setInterval(() => {
        this.recordingSeconds.update(s => s + 1);
      }, 1000);
    } catch (err: any) {
      console.error('[DiaryFab] Microphone access denied:', err);
      this.errorMsg.set('Microphone access denied. Please allow mic permission.');
    }
  }

  async stopRecording(): Promise<void> {
    if (!this.mediaRecorder) return;

    this.mediaRecorder.stop();
    this.isRecording.set(false);
    clearInterval(this.recordingInterval);

    // Wait for final data
    await new Promise<void>(resolve => {
      this.mediaRecorder!.onstop = () => resolve();
    });

    // Stop all tracks
    this.mediaRecorder.stream.getTracks().forEach(t => t.stop());

    const audioBlob = new Blob(this.audioChunks, { type: this.mediaRecorder.mimeType || 'audio/webm' });
    const duration = this.recordingSeconds();

    this.isSaving.set(true);
    this.errorMsg.set('');
    try {
      const result = await this.diaryService.transcribeAudio(audioBlob);

      if (result.transcript) {
        await this.diaryService.saveEntry(result.transcript, 'voice', result.audioUrl, duration);
        this.saved.set(true);
        this.diaryText.set(result.transcript);
        setTimeout(() => {
          this.isExpanded.set(false);
          this.reset();
        }, 2000);
      } else {
        this.errorMsg.set('Could not transcribe audio. Try typing instead.');
      }
    } catch (err: any) {
      console.error('[DiaryFab] Transcription failed:', err);
      this.errorMsg.set('Transcription failed. Try typing instead.');
    } finally {
      this.isSaving.set(false);
    }
  }

  reset(): void {
    this.diaryText.set('');
    this.saved.set(false);
    this.isRecording.set(false);
    this.recordingSeconds.set(0);
    this.errorMsg.set('');
  }
}
