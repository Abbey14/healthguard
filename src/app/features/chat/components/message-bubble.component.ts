import { Component, input, output } from '@angular/core';
import { ChatMessage } from '../../../core/models/chat.model';
import { HealthCardPipe } from '../../../shared/pipes/health-card.pipe';

@Component({
  selector: 'app-message-bubble',
  standalone: true,
  imports: [HealthCardPipe],
  template: `
    @if (message().role === 'doctor') {
      <!-- Doctor message -->
      <div class="flex items-start gap-2.5 px-4 py-2 message-slide-in">
        <div class="w-8 h-8 rounded-full bg-gradient-to-br from-primary-600 to-primary-700 flex items-center justify-center shrink-0 mt-0.5 shadow-sm">
          <span class="text-[10px] font-bold text-white">{{ initials() }}</span>
        </div>
        <div class="flex-1 min-w-0 max-w-[85%]">
          <div class="bg-white rounded-2xl rounded-tl-md px-4 py-3 shadow-sm border border-gray-100">
            <div class="prose prose-sm max-w-none text-gray-800 prose-p:my-1.5 prose-ul:my-1.5 prose-ol:my-1.5 prose-li:my-0.5 prose-headings:my-2 prose-headings:text-gray-900 prose-strong:text-gray-900 prose-a:text-primary-600"
              [innerHTML]="message().content | healthCard">
            </div>
          </div>
          <!-- Action bar: play button + timestamp -->
          <div class="flex items-center gap-2 mt-1 ml-2">
            <!-- TTS Play/Stop button -->
            <button
              (click)="onPlayTTS()"
              class="group flex items-center gap-1 px-2 py-0.5 rounded-full hover:bg-primary-50 transition-colors"
              [title]="isPlaying() ? 'Stop playback' : 'Listen to response'"
            >
              @if (isPlaying()) {
                <!-- Stop icon -->
                <svg class="w-3.5 h-3.5 text-primary-600" fill="currentColor" viewBox="0 0 24 24">
                  <rect x="6" y="6" width="12" height="12" rx="1" />
                </svg>
                <span class="text-[10px] text-primary-600 font-medium">Stop</span>
              } @else {
                <!-- Play icon -->
                <svg class="w-3.5 h-3.5 text-gray-400 group-hover:text-primary-600 transition-colors" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M8 5v14l11-7z" />
                </svg>
                <span class="text-[10px] text-gray-400 group-hover:text-primary-500 transition-colors font-medium">Listen</span>
              }
            </button>
            <span class="text-[10px] text-gray-400 font-medium">{{ formatTime(message().created_at) }}</span>
          </div>
        </div>
      </div>
    } @else if (message().role === 'user') {
      <!-- User message -->
      <div class="flex justify-end px-4 py-2 message-slide-in">
        <div class="max-w-[75%]">
          <!-- Image attachment (if present) -->
          @if (message().image_url) {
            <div class="mb-1.5">
              <div class="relative rounded-2xl rounded-tr-md overflow-hidden bg-gray-100 border border-gray-200 shadow-sm">
                <img
                  [src]="message().image_url"
                  [alt]="getImageAlt()"
                  class="max-w-full max-h-64 object-cover rounded-2xl rounded-tr-md cursor-pointer"
                  (click)="onImageClick()"
                  loading="lazy"
                />
                <!-- Image type badge -->
                @if (message().image_type) {
                  <span class="absolute top-2 left-2 px-2 py-0.5 rounded-full text-[9px] font-semibold uppercase tracking-wider shadow-sm"
                    [class]="getImageBadgeClass()">
                    {{ getImageLabel() }}
                  </span>
                }
              </div>
            </div>
          }

          <!-- Audio attachment (voice note) -->
          @if (message().audio_url) {
            <div class="mb-1.5">
              <div class="flex items-center gap-2 bg-primary-500 rounded-2xl rounded-tr-md px-3 py-2.5 shadow-sm">
                <button
                  (click)="onPlayAudio()"
                  class="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center hover:bg-white/30 transition-colors"
                >
                  <svg class="w-4 h-4 text-white" fill="currentColor" viewBox="0 0 24 24">
                    <path d="M8 5v14l11-7z" />
                  </svg>
                </button>
                <div class="flex-1">
                  <div class="flex gap-[2px] items-center h-4">
                    @for (i of waveformBars; track i) {
                      <div class="w-[3px] rounded-full bg-white/60" [style.height.px]="getWaveformHeight(i)"></div>
                    }
                  </div>
                </div>
                <span class="text-[10px] text-white/80 font-medium">Voice</span>
              </div>
            </div>
          }

          <!-- Text content -->
          @if (message().content) {
            <div class="bg-primary-600 text-white rounded-2xl rounded-tr-md px-4 py-3 shadow-sm">
              <p class="text-sm whitespace-pre-wrap leading-relaxed">{{ message().content }}</p>
            </div>
          }
          <p class="text-[10px] text-gray-400 mt-1 mr-2 text-right font-medium">{{ formatTime(message().created_at) }}</p>
        </div>
      </div>
    }
  `,
  styles: [`
    .message-slide-in {
      animation: msgSlideIn 0.25s ease-out;
    }
    @keyframes msgSlideIn {
      from { opacity: 0; transform: translateY(6px); }
      to { opacity: 1; transform: translateY(0); }
    }

    :host ::ng-deep .prose p:first-child { margin-top: 0; }
    :host ::ng-deep .prose p:last-child { margin-bottom: 0; }
    :host ::ng-deep .prose ul, :host ::ng-deep .prose ol { padding-left: 1.25rem; }
    :host ::ng-deep .prose li { font-size: 0.875rem; line-height: 1.5; }
    :host ::ng-deep .prose code {
      background-color: rgba(0,0,0,0.05);
      padding: 0.125rem 0.375rem;
      border-radius: 0.375rem;
      font-size: 0.8125rem;
      font-weight: 500;
    }
    :host ::ng-deep .prose h3,
    :host ::ng-deep .prose h4 {
      font-size: 0.875rem;
      font-weight: 600;
    }
    :host ::ng-deep .prose blockquote {
      border-left: 3px solid #3b82f6;
      padding-left: 0.75rem;
      color: #4b5563;
      font-style: normal;
    }
  `],
})
export class MessageBubbleComponent {
  message = input.required<ChatMessage>();
  initials = input('DA');
  isPlaying = input(false);

  playTTS = output<string>();
  stopTTS = output<void>();
  imageClicked = output<string>();
  audioClicked = output<string>();

  // Waveform visualization bars
  waveformBars = Array.from({ length: 24 }, (_, i) => i);

  onPlayTTS() {
    if (this.isPlaying()) {
      this.stopTTS.emit();
    } else {
      this.playTTS.emit(this.message().id ?? '');
    }
  }

  onImageClick() {
    const url = this.message().image_url;
    if (url) {
      this.imageClicked.emit(url);
    }
  }

  onPlayAudio() {
    const url = this.message().audio_url;
    if (url) {
      this.audioClicked.emit(url);
    }
  }

  getImageAlt(): string {
    const type = this.message().image_type;
    if (type === 'skin_condition') return 'Skin condition photo';
    if (type === 'medical_report') return 'Medical report scan';
    if (type === 'medicine') return 'Medicine photo';
    return 'Uploaded image';
  }

  getImageLabel(): string {
    const type = this.message().image_type;
    if (type === 'skin_condition') return 'Skin';
    if (type === 'medical_report') return 'Report';
    if (type === 'medicine') return 'Medicine';
    return 'Image';
  }

  getImageBadgeClass(): string {
    const type = this.message().image_type;
    if (type === 'skin_condition') return 'bg-amber-100 text-amber-700';
    if (type === 'medical_report') return 'bg-blue-100 text-blue-700';
    if (type === 'medicine') return 'bg-green-100 text-green-700';
    return 'bg-gray-100 text-gray-700';
  }

  getWaveformHeight(index: number): number {
    // Generate pseudo-random waveform heights
    const heights = [4, 8, 12, 6, 14, 10, 8, 16, 6, 12, 8, 14, 10, 6, 12, 16, 8, 10, 6, 14, 8, 12, 10, 6];
    return heights[index % heights.length];
  }

  formatTime(dateStr?: string): string {
    if (!dateStr) return '';
    const date = new Date(dateStr);
    return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
  }
}
