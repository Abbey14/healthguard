import { Component, input, output, signal, ElementRef, ViewChild, AfterViewChecked, OnDestroy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ChatMessage, VoiceMode, CameraMode, ImageCategory } from '../../../core/models/chat.model';
import { AudioService } from '../../../core/services/audio.service';
import { MessageBubbleComponent } from './message-bubble.component';
import { TypingIndicatorComponent } from './typing-indicator.component';

@Component({
  selector: 'app-chat-area',
  standalone: true,
  imports: [FormsModule, MessageBubbleComponent, TypingIndicatorComponent],
  template: `
    <div class="flex flex-col h-full bg-white">
      <!-- Header -->
      <div class="flex items-center gap-3 px-5 py-3 border-b border-gray-100 shrink-0 bg-white">
        <!-- Mobile menu toggle -->
        <button
          (click)="toggleSidebar.emit()"
          class="lg:hidden p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors"
        >
          <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
            <path stroke-linecap="round" stroke-linejoin="round" d="M4 6h16M4 12h16M4 18h16" />
          </svg>
        </button>

        <div class="w-12 h-12 rounded-xl bg-gradient-to-br from-primary-500 to-primary-600 flex items-center justify-center shadow-sm">
          <span class="text-sm font-bold text-white">{{ initials() }}</span>
        </div>
        <div class="flex-1">
          <h2 class="font-display font-semibold text-gray-900">{{ doctorName() }}</h2>
          <div class="flex items-center gap-1.5 mt-0.5">
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-success-50">
              <span class="w-1.5 h-1.5 rounded-full bg-success-500 animate-pulse"></span>
              <span class="text-[10px] text-success-700 font-medium">Online</span>
            </span>
          </div>
        </div>

        <!-- Voice call button -->
        <button
          (click)="onVoiceCallToggle()"
          class="p-2 rounded-xl transition-all"
          [class]="voiceCallActive() ? 'bg-red-100 text-red-600 hover:bg-red-200' : 'hover:bg-gray-100 text-gray-400 hover:text-gray-600'"
          [title]="voiceCallActive() ? 'End voice call' : 'Start voice call'"
        >
          @if (voiceCallActive()) {
            <!-- Phone off icon -->
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M15.536 8.464a5 5 0 010 7.072M18.364 5.636a9 9 0 010 12.728M3 3l18 18M10.586 10.586l-4.293 4.293a1 1 0 01-.614.292H4.5a1 1 0 01-.707-.293l-1.5-1.5a1 1 0 010-1.414l2.366-2.366a12.07 12.07 0 01.397-.39" />
            </svg>
          } @else {
            <!-- Phone icon -->
            <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
            </svg>
          }
        </button>
      </div>

      <!-- Voice call bar (visible during active call) -->
      @if (voiceCallActive()) {
        <div class="flex items-center gap-3 px-5 py-2.5 bg-gradient-to-r from-green-50 to-emerald-50 border-b border-green-100 shrink-0">
          <div class="flex items-center gap-2">
            <span class="w-2 h-2 rounded-full bg-green-500 animate-pulse"></span>
            <span class="text-xs font-semibold text-green-700">Voice Call Active</span>
          </div>
          <span class="text-xs text-green-600 font-mono">{{ formatCallDuration() }}</span>
          <div class="flex-1"></div>
          @if (liveTranscript()) {
            <span class="text-xs text-gray-500 italic truncate max-w-[200px]">{{ liveTranscript() }}</span>
          }
          <button
            (click)="onVoiceCallToggle()"
            class="px-3 py-1 rounded-full bg-red-500 text-white text-xs font-semibold hover:bg-red-600 transition-colors"
          >
            End Call
          </button>
        </div>
      }

      <!-- Image preview overlay -->
      @if (imagePreviewUrl()) {
        <div class="absolute inset-0 z-50 bg-black/80 flex items-center justify-center p-4" (click)="imagePreviewUrl.set(null)">
          <div class="relative max-w-2xl max-h-full">
            <img [src]="imagePreviewUrl()" class="max-w-full max-h-[80vh] object-contain rounded-lg shadow-2xl" />
            <button
              (click)="imagePreviewUrl.set(null)"
              class="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70"
            >
              <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>
        </div>
      }

      <!-- Camera capture overlay -->
      @if (cameraMode() !== 'off') {
        <div class="absolute inset-0 z-40 bg-black flex flex-col">
          <!-- Camera header -->
          <div class="flex items-center justify-between px-4 py-3 bg-black/80">
            <button (click)="closeCamera()" class="text-white p-2">
              <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
            <span class="text-white text-sm font-semibold">
              {{ cameraMode() === 'capture' ? 'Take Photo' : 'Preview' }}
            </span>
            <div class="w-10"></div>
          </div>

          @if (cameraMode() === 'capture') {
            <!-- Live camera view -->
            <div class="flex-1 flex items-center justify-center">
              <video #cameraVideo autoplay playsinline class="max-w-full max-h-full object-contain"></video>
            </div>
            <!-- Image category selector -->
            <div class="flex items-center justify-center gap-3 px-4 py-3 bg-black/80">
              @for (cat of imageCategories; track cat.value) {
                <button
                  (click)="selectedImageCategory.set(cat.value)"
                  class="px-3 py-1.5 rounded-full text-xs font-semibold transition-all"
                  [class]="selectedImageCategory() === cat.value ? 'bg-white text-black' : 'bg-white/20 text-white hover:bg-white/30'"
                >
                  {{ cat.emoji }} {{ cat.label }}
                </button>
              }
            </div>
            <!-- Capture button -->
            <div class="flex items-center justify-center py-6 bg-black/80">
              <button
                (click)="capturePhoto()"
                class="w-16 h-16 rounded-full border-4 border-white bg-transparent hover:bg-white/10 transition-colors flex items-center justify-center"
              >
                <div class="w-12 h-12 rounded-full bg-white"></div>
              </button>
            </div>
          } @else if (cameraMode() === 'preview') {
            <!-- Preview captured image -->
            <div class="flex-1 flex items-center justify-center">
              <img [src]="capturedImageDataUrl()" class="max-w-full max-h-full object-contain" />
            </div>
            <!-- Preview actions -->
            <div class="flex items-center justify-center gap-4 px-4 py-6 bg-black/80">
              <button
                (click)="retakePhoto()"
                class="px-5 py-2.5 rounded-xl bg-white/20 text-white text-sm font-semibold hover:bg-white/30 transition-colors"
              >
                Retake
              </button>
              <button
                (click)="sendCapturedImage()"
                class="px-5 py-2.5 rounded-xl bg-primary-600 text-white text-sm font-semibold hover:bg-primary-700 transition-colors flex items-center gap-2"
              >
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
                </svg>
                Send to {{ doctorName() }}
              </button>
            </div>
          }
        </div>
      }

      <!-- Messages area -->
      <div #messagesContainer class="flex-1 overflow-y-auto py-4 bg-gray-50/50">
        @if (messages().length === 0 && !loading()) {
          <!-- Empty state -->
          <div class="flex flex-col items-center justify-center h-full text-center px-6">
            <div class="w-20 h-20 rounded-2xl bg-gradient-to-br from-primary-50 to-primary-100 flex items-center justify-center mb-5 shadow-sm">
              <div class="w-14 h-14 rounded-xl bg-gradient-to-br from-primary-500 to-primary-600 flex items-center justify-center shadow-sm">
                <span class="text-lg font-bold text-white">{{ initials() }}</span>
              </div>
            </div>
            <h3 class="text-lg font-display font-semibold text-gray-900 mb-1.5">{{ doctorName() }}</h3>
            <p class="text-sm text-gray-500 max-w-sm leading-relaxed">
              Your personal AI health assistant. Ask me anything about your health, symptoms, medications, or test results.
            </p>
            <!-- Quick actions with icons -->
            <div class="grid grid-cols-2 gap-2 mt-5 max-w-sm w-full">
              @for (suggestion of quickSuggestions; track suggestion.text) {
                <button
                  (click)="sendQuickMessage(suggestion.text)"
                  class="flex items-center gap-2 px-3 py-2.5 text-xs font-medium text-primary-700 bg-primary-50 hover:bg-primary-100 rounded-xl border border-primary-100 transition-colors text-left"
                >
                  <span>{{ suggestion.emoji }}</span>
                  <span>{{ suggestion.text }}</span>
                </button>
              }
            </div>
            <!-- Voice, Camera & Attach quick start -->
            <div class="flex items-center gap-3 mt-4">
              <button
                (click)="openFileAttachment()"
                class="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded-xl transition-colors"
              >
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M18.375 12.739l-7.693 7.693a4.5 4.5 0 01-6.364-6.364l10.94-10.94A3 3 0 1119.5 7.372L8.552 18.32m.009-.01l-.01.01m5.699-9.941l-7.81 7.81a1.5 1.5 0 002.112 2.13" />
                </svg>
                Attach file
              </button>
              <button
                (click)="openCamera()"
                class="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded-xl transition-colors"
              >
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                  <path stroke-linecap="round" stroke-linejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" />
                </svg>
                Snap a photo
              </button>
              <button
                (click)="onVoiceCallToggle()"
                class="flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-gray-500 hover:text-primary-600 hover:bg-primary-50 rounded-xl transition-colors"
              >
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
                </svg>
                Voice call
              </button>
            </div>
          </div>
        } @else {
          <div class="max-w-3xl mx-auto">
            @for (msg of messages(); track msg.id ?? $index) {
              <app-message-bubble
                [message]="msg"
                [initials]="initials()"
                [isPlaying]="audioService.isPlayingMessage(msg.id ?? '')"
                (playTTS)="onPlayTTS(msg)"
                (stopTTS)="onStopTTS()"
                (imageClicked)="imagePreviewUrl.set($event)"
              />
            }

            @if (loading()) {
              <app-typing-indicator [doctorName]="doctorName()" [initials]="initials()" />
            }
          </div>
        }
      </div>

      <!-- Recording indicator -->
      @if (audioService.voiceMode() === 'recording' && !voiceCallActive()) {
        <div class="flex items-center gap-3 px-5 py-2.5 bg-gradient-to-r from-red-50 to-rose-50 border-t border-red-100 shrink-0">
          <span class="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse"></span>
          <span class="text-xs font-semibold text-red-600">Recording...</span>
          <div class="flex-1"></div>
          <button
            (click)="cancelRecording()"
            class="px-3 py-1 rounded-full text-xs font-semibold text-red-600 hover:bg-red-100 transition-colors"
          >
            Cancel
          </button>
          <button
            (click)="stopAndSendRecording()"
            class="px-3 py-1 rounded-full bg-red-500 text-white text-xs font-semibold hover:bg-red-600 transition-colors"
          >
            Send
          </button>
        </div>
      }

      <!-- Processing indicator -->
      @if (audioService.voiceMode() === 'processing') {
        <div class="flex items-center gap-3 px-5 py-2.5 bg-gradient-to-r from-blue-50 to-indigo-50 border-t border-blue-100 shrink-0">
          <svg class="animate-spin h-4 w-4 text-blue-600" viewBox="0 0 24 24">
            <circle class="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" stroke-width="4" fill="none"></circle>
            <path class="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"></path>
          </svg>
          <span class="text-xs font-semibold text-blue-600">Transcribing audio...</span>
        </div>
      }

      <!-- File attachment preview -->
      @if (fileAttachmentPreview()) {
        <div class="border-t border-gray-100 bg-gray-50 px-4 py-2 shrink-0">
          <div class="flex items-center gap-3 max-w-3xl mx-auto">
            <div class="relative">
              <img [src]="fileAttachmentPreview()" class="w-14 h-14 rounded-lg object-cover border border-gray-200 shadow-sm" />
              <button
                (click)="clearFileAttachment()"
                class="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-gray-700 text-white flex items-center justify-center hover:bg-red-500 transition-colors shadow"
              >
                <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="3">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div class="flex-1 min-w-0">
              <p class="text-xs text-gray-600 font-medium truncate">{{ fileAttachmentName() }}</p>
              <!-- Category selector for attached file -->
              <div class="flex items-center gap-1.5 mt-1">
                @for (cat of imageCategories; track cat.value) {
                  <button
                    (click)="selectedImageCategory.set(cat.value)"
                    class="px-2 py-0.5 rounded-full text-[10px] font-semibold transition-all"
                    [class]="selectedImageCategory() === cat.value ? 'bg-primary-100 text-primary-700 ring-1 ring-primary-300' : 'bg-gray-100 text-gray-500 hover:bg-gray-200'"
                  >
                    {{ cat.emoji }} {{ cat.label }}
                  </button>
                }
              </div>
            </div>
          </div>
        </div>
      }

      <!-- Input bar -->
      <div class="border-t border-gray-100 bg-white px-4 py-3 shrink-0">
        <div class="flex items-end gap-2 max-w-3xl mx-auto">
          <!-- Attachment button (file from device) -->
          <button
            (click)="openFileAttachment()"
            class="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-gray-400 hover:text-primary-600 hover:bg-primary-50 transition-all"
            title="Attach file from device"
          >
            <svg class="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M18.375 12.739l-7.693 7.693a4.5 4.5 0 01-6.364-6.364l10.94-10.94A3 3 0 1119.5 7.372L8.552 18.32m.009-.01l-.01.01m5.699-9.941l-7.81 7.81a1.5 1.5 0 002.112 2.13" />
            </svg>
          </button>

          <!-- Camera button -->
          <button
            (click)="openCamera()"
            class="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center text-gray-400 hover:text-primary-600 hover:bg-primary-50 transition-all"
            title="Take a photo"
          >
            <svg class="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
              <path stroke-linecap="round" stroke-linejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" />
            </svg>
          </button>

          <!-- Text input -->
          <div class="flex-1 relative">
            <textarea
              #messageInput
              [(ngModel)]="inputText"
              (keydown)="onKeyDown($event)"
              placeholder="Type your message..."
              rows="1"
              class="w-full resize-none rounded-xl border border-gray-200 bg-gray-50 px-4 py-2.5 text-sm text-gray-800 placeholder-gray-400 focus:outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-100 focus:bg-white transition-all max-h-32 overflow-y-auto"
              [disabled]="loading() || audioService.voiceMode() === 'recording'"
              (input)="autoResize($event)"
            ></textarea>
          </div>

          <!-- Mic / Send toggle -->
          @if (inputText.trim() || fileAttachmentPreview()) {
            <!-- Send button (shown when there's text or a file attached) -->
            <button
              (click)="send()"
              [disabled]="loading()"
              class="shrink-0 w-9 h-9 rounded-xl bg-primary-600 text-white flex items-center justify-center hover:bg-primary-700 disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-sm hover:shadow"
            >
              <svg class="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                <path stroke-linecap="round" stroke-linejoin="round" d="M6 12L3.269 3.126A59.768 59.768 0 0121.485 12 59.77 59.77 0 013.27 20.876L5.999 12zm0 0h7.5" />
              </svg>
            </button>
          } @else {
            <!-- Mic button (shown when no text) -->
            <button
              (mousedown)="startPushToTalk($event)"
              (mouseup)="stopPushToTalk()"
              (mouseleave)="stopPushToTalk()"
              (touchstart)="startPushToTalk($event)"
              (touchend)="stopPushToTalk()"
              [disabled]="loading()"
              class="shrink-0 w-9 h-9 rounded-xl flex items-center justify-center transition-all"
              [class]="audioService.voiceMode() === 'recording' ? 'bg-red-500 text-white shadow-md scale-110' : 'bg-gray-100 text-gray-500 hover:bg-primary-50 hover:text-primary-600'"
              title="Hold to record voice message"
            >
              <svg class="w-[18px] h-[18px]" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z" />
              </svg>
            </button>
          }
        </div>
        <p class="text-[10px] text-gray-400 text-center mt-1.5 max-w-3xl mx-auto">
          AI responses are for informational purposes only. Always consult a real doctor for medical advice.
        </p>
      </div>
    </div>
  `,
})
export class ChatAreaComponent implements AfterViewChecked, OnDestroy {
  messages = input.required<ChatMessage[]>();
  loading = input(false);
  doctorName = input('Dr. Arjun');
  initials = input('DA');

  messageSent = output<string>();
  imageMessageSent = output<{ imageDataUrl: string; category: ImageCategory; caption: string }>();
  voiceCallToggled = output<void>();
  toggleSidebar = output<void>();

  inputText = '';
  private shouldScroll = true;
  private pushToTalkActive = false;
  private cameraStream: MediaStream | null = null;
  private callDurationSeconds = 0;
  private callDurationTimer: any = null;

  // UI state signals
  voiceCallActive = signal(false);
  imagePreviewUrl = signal<string | null>(null);
  cameraMode = signal<CameraMode>('off');
  capturedImageDataUrl = signal<string | null>(null);
  selectedImageCategory = signal<ImageCategory>('skin_condition');
  liveTranscript = signal('');

  // File attachment signals
  fileAttachmentPreview = signal<string | null>(null);
  fileAttachmentName = signal<string>('');
  private fileAttachmentDataUrl: string | null = null;

  imageCategories: { value: ImageCategory; label: string; emoji: string }[] = [
    { value: 'skin_condition', emoji: '🔍', label: 'Skin' },
    { value: 'medical_report', emoji: '📋', label: 'Report' },
    { value: 'medicine', emoji: '💊', label: 'Medicine' },
  ];

  quickSuggestions = [
    { emoji: '🤒', text: 'I have a headache' },
    { emoji: '💊', text: 'Review my medications' },
    { emoji: '🔬', text: 'Explain my test results' },
    { emoji: '🩺', text: 'What screenings do I need?' },
  ];

  @ViewChild('messagesContainer') private messagesContainer!: ElementRef<HTMLDivElement>;
  @ViewChild('messageInput') private messageInput!: ElementRef<HTMLTextAreaElement>;
  @ViewChild('cameraVideo') private cameraVideo!: ElementRef<HTMLVideoElement>;

  constructor(public audioService: AudioService) {}

  ngAfterViewChecked() {
    if (this.shouldScroll) {
      this.scrollToBottom();
      this.shouldScroll = false;
    }
  }

  ngOnDestroy() {
    this.closeCamera();
    this.audioService.cancelRecording();
    if (this.callDurationTimer) {
      clearInterval(this.callDurationTimer);
    }
  }

  // ============================
  // Text Messaging
  // ============================

  send() {
    const text = this.inputText.trim();
    const hasAttachment = !!this.fileAttachmentDataUrl;

    if (!text && !hasAttachment) return;

    // If there's a file attachment, send as image message
    if (hasAttachment && this.fileAttachmentDataUrl) {
      this.imageMessageSent.emit({
        imageDataUrl: this.fileAttachmentDataUrl,
        category: this.selectedImageCategory(),
        caption: text,
      });
      this.clearFileAttachment();
      this.inputText = '';
      this.shouldScroll = true;
      if (this.messageInput?.nativeElement) {
        this.messageInput.nativeElement.style.height = 'auto';
      }
      return;
    }

    // Regular text message
    this.messageSent.emit(text);
    this.inputText = '';
    this.shouldScroll = true;

    // Reset textarea height
    if (this.messageInput?.nativeElement) {
      this.messageInput.nativeElement.style.height = 'auto';
    }
  }

  sendQuickMessage(message: string) {
    this.messageSent.emit(message);
    this.shouldScroll = true;
  }

  onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      this.send();
    }
  }

  autoResize(event: Event) {
    const textarea = event.target as HTMLTextAreaElement;
    textarea.style.height = 'auto';
    textarea.style.height = Math.min(textarea.scrollHeight, 128) + 'px';
  }

  // ============================
  // Push-to-Talk (STT)
  // ============================

  async startPushToTalk(event: Event) {
    event.preventDefault();
    if (this.pushToTalkActive || this.loading()) return;
    this.pushToTalkActive = true;

    try {
      await this.audioService.startRecording();
    } catch (err) {
      console.error('[ChatArea] Push-to-talk start error:', err);
      this.pushToTalkActive = false;
    }
  }

  async stopPushToTalk() {
    if (!this.pushToTalkActive) return;
    this.pushToTalkActive = false;

    try {
      const blob = await this.audioService.stopRecording();
      if (!blob || blob.size < 1000) {
        // Too short — ignore
        return;
      }

      // Transcribe
      const transcript = await this.audioService.transcribeAudio(blob);
      if (transcript.trim()) {
        this.messageSent.emit(transcript.trim());
        this.shouldScroll = true;
      }
    } catch (err) {
      console.error('[ChatArea] Push-to-talk transcription error:', err);
    }
  }

  cancelRecording() {
    this.pushToTalkActive = false;
    this.audioService.cancelRecording();
  }

  async stopAndSendRecording() {
    this.pushToTalkActive = false;
    try {
      const blob = await this.audioService.stopRecording();
      if (!blob) return;

      const transcript = await this.audioService.transcribeAudio(blob);
      if (transcript.trim()) {
        this.messageSent.emit(transcript.trim());
        this.shouldScroll = true;
      }
    } catch (err) {
      console.error('[ChatArea] Stop and send error:', err);
    }
  }

  // ============================
  // TTS Playback
  // ============================

  async onPlayTTS(msg: ChatMessage) {
    try {
      await this.audioService.playTTS(msg.content, msg.id ?? '');
    } catch (err) {
      console.error('[ChatArea] TTS playback error:', err);
    }
  }

  onStopTTS() {
    this.audioService.stopPlayback();
  }

  // ============================
  // Voice Call Mode
  // ============================

  onVoiceCallToggle() {
    if (this.voiceCallActive()) {
      // End call
      this.voiceCallActive.set(false);
      this.callDurationSeconds = 0;
      if (this.callDurationTimer) {
        clearInterval(this.callDurationTimer);
        this.callDurationTimer = null;
      }
      this.liveTranscript.set('');
      this.audioService.cancelRecording();
    } else {
      // Start call
      this.voiceCallActive.set(true);
      this.callDurationSeconds = 0;
      this.callDurationTimer = setInterval(() => {
        this.callDurationSeconds++;
      }, 1000);
    }
    this.voiceCallToggled.emit();
  }

  formatCallDuration(): string {
    const mins = Math.floor(this.callDurationSeconds / 60);
    const secs = this.callDurationSeconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  // ============================
  // Camera
  // ============================

  async openCamera() {
    try {
      this.cameraStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 960 } },
      });
      this.cameraMode.set('capture');

      // Wait for view to render, then attach stream to video
      setTimeout(() => {
        if (this.cameraVideo?.nativeElement) {
          this.cameraVideo.nativeElement.srcObject = this.cameraStream;
        }
      }, 100);
    } catch (err) {
      console.error('[ChatArea] Camera access error:', err);
      // Fallback: open file picker
      this.openFilePicker();
    }
  }

  private openFilePicker() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.capture = 'environment';
    input.onchange = (event: Event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (file) {
        const reader = new FileReader();
        reader.onload = () => {
          this.capturedImageDataUrl.set(reader.result as string);
          this.cameraMode.set('preview');
        };
        reader.readAsDataURL(file);
      }
    };
    input.click();
  }

  capturePhoto() {
    if (!this.cameraVideo?.nativeElement) return;

    const video = this.cameraVideo.nativeElement;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    this.capturedImageDataUrl.set(dataUrl);
    this.cameraMode.set('preview');

    // Stop camera stream in capture mode
    this.stopCameraStream();
  }

  retakePhoto() {
    this.capturedImageDataUrl.set(null);
    this.openCamera();
  }

  sendCapturedImage() {
    const dataUrl = this.capturedImageDataUrl();
    if (!dataUrl) return;

    this.imageMessageSent.emit({
      imageDataUrl: dataUrl,
      category: this.selectedImageCategory(),
      caption: '',
    });

    this.closeCamera();
    this.shouldScroll = true;
  }

  closeCamera() {
    this.stopCameraStream();
    this.cameraMode.set('off');
    this.capturedImageDataUrl.set(null);
  }

  // ============================
  // File Attachment (from device gallery/files)
  // ============================

  openFileAttachment() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*,.pdf';
    input.onchange = (event: Event) => {
      const file = (event.target as HTMLInputElement).files?.[0];
      if (!file) return;

      // Auto-detect category based on file name/type
      const nameLower = file.name.toLowerCase();
      if (nameLower.includes('report') || nameLower.includes('lab') || nameLower.includes('test') || file.type === 'application/pdf') {
        this.selectedImageCategory.set('medical_report');
      } else if (nameLower.includes('medicine') || nameLower.includes('med') || nameLower.includes('tablet') || nameLower.includes('prescription')) {
        this.selectedImageCategory.set('medicine');
      } else {
        this.selectedImageCategory.set('skin_condition');
      }

      this.fileAttachmentName.set(file.name);

      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result as string;
        this.fileAttachmentDataUrl = dataUrl;
        this.fileAttachmentPreview.set(dataUrl);
      };
      reader.readAsDataURL(file);
    };
    input.click();
  }

  clearFileAttachment() {
    this.fileAttachmentDataUrl = null;
    this.fileAttachmentPreview.set(null);
    this.fileAttachmentName.set('');
  }

  private stopCameraStream() {
    if (this.cameraStream) {
      this.cameraStream.getTracks().forEach(t => t.stop());
      this.cameraStream = null;
    }
  }

  // ============================
  // Scroll
  // ============================

  scrollToBottom() {
    try {
      if (this.messagesContainer?.nativeElement) {
        const el = this.messagesContainer.nativeElement;
        el.scrollTop = el.scrollHeight;
      }
    } catch (err) {
      // Silent — ViewChild may not be initialized
    }
  }

  // Called externally when new messages arrive
  triggerScroll() {
    this.shouldScroll = true;
  }
}
