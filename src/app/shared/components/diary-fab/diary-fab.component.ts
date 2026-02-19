import { Component, signal, OnInit, OnDestroy, HostListener } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { DiaryService } from '../../../core/services/diary.service';
import { ScreenService } from '../../../core/services/screen.service';

interface FabPosition {
  x: number; // right offset in px
  y: number; // bottom offset in px (or top for mobile chat)
}

const STORAGE_KEY_DIARY = 'hg-fab-diary-pos';
const STORAGE_KEY_CHAT_MOBILE = 'hg-fab-chat-mobile-pos';
const DRAG_THRESHOLD = 6; // px movement before we consider it a drag

@Component({
  selector: 'app-diary-fab',
  standalone: true,
  imports: [FormsModule],
  template: `
    <!-- ================================================ -->
    <!-- FLOATING ACTION BUTTONS — DRAGGABLE              -->
    <!-- Desktop: bottom-right stacked vertically         -->
    <!-- Mobile: diary bottom-right, chat top-right       -->
    <!-- ================================================ -->

    <!-- ===== CHAT WITH DOCTOR BUTTON (mobile only) ===== -->
    @if (screen.isMobile() && !isExpanded()) {
      <button
        (pointerdown)="onPointerDown($event, 'chatMobile')"
        class="fixed z-[990] w-11 h-11 rounded-full flex items-center justify-center shadow-lg transition-shadow duration-200 hover:shadow-xl group select-none touch-none"
        style="background: linear-gradient(135deg, #16a34a 0%, #15803d 100%);"
        [style.right.px]="chatMobilePos().x"
        [style.top.px]="chatMobilePos().y"
        [class.cursor-grabbing]="dragging() === 'chatMobile'"
        [class.cursor-grab]="dragging() !== 'chatMobile'"
        title="Chat with Dr. Arjun">
        <!-- Chat bubble icon -->
        <svg class="w-[22px] h-[22px] text-white pointer-events-none" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0z"/>
          <path stroke-linecap="round" stroke-linejoin="round" d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3-3c-1.354 0-2.694-.055-4.02-.163a2.115 2.115 0 01-.825-.242m9.345-8.334a2.126 2.126 0 00-.476-.095 48.64 48.64 0 00-8.048 0c-1.131.094-1.976 1.057-1.976 2.192v4.286c0 .837.46 1.58 1.155 1.951m9.345-8.334V6.637c0-1.621-1.152-3.026-2.76-3.235A48.455 48.455 0 0011.25 3c-2.115 0-4.198.137-6.24.402-1.608.209-2.76 1.614-2.76 3.235v6.226c0 1.621 1.152 3.026 2.76 3.235.577.075 1.157.14 1.74.194V21l4.155-4.155"/>
        </svg>
        <!-- Pulse ring -->
        @if (dragging() !== 'chatMobile') {
          <span class="absolute inset-0 rounded-full animate-ping opacity-20 pointer-events-none" style="background: #16a34a;"></span>
        }
      </button>
    }

    <!-- ===== FLOATING BUTTONS STACK (desktop: both; mobile: diary only) ===== -->
    @if (!isExpanded()) {
      <div
        (pointerdown)="onPointerDown($event, 'diary')"
        class="fixed z-[990] flex flex-col items-end gap-3 select-none touch-none"
        [style.right.px]="diaryPos().x"
        [style.bottom.px]="diaryPos().y"
        [class.cursor-grabbing]="dragging() === 'diary'"
        [class.cursor-grab]="dragging() !== 'diary'">

        <!-- Chat with Doctor (desktop only — on mobile it's top-right) -->
        @if (!screen.isMobile()) {
          <button (pointerdown)="onButtonPointerDown($event, 'chat')"
            class="group relative flex items-center gap-2.5 h-12 rounded-full shadow-lg transition-shadow duration-200 hover:shadow-xl pr-4 pl-3 pointer-events-auto"
            style="background: linear-gradient(135deg, #16a34a 0%, #15803d 100%);"
            title="Chat with Dr. Arjun">
            <div class="w-8 h-8 rounded-full flex items-center justify-center shrink-0 pointer-events-none" style="background: rgba(255,255,255,0.2);">
              <svg class="w-[18px] h-[18px] text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                <path stroke-linecap="round" stroke-linejoin="round" d="M20.25 8.511c.884.284 1.5 1.128 1.5 2.097v4.286c0 1.136-.847 2.1-1.98 2.193-.34.027-.68.052-1.02.072v3.091l-3-3c-1.354 0-2.694-.055-4.02-.163a2.115 2.115 0 01-.825-.242m9.345-8.334a2.126 2.126 0 00-.476-.095 48.64 48.64 0 00-8.048 0c-1.131.094-1.976 1.057-1.976 2.192v4.286c0 .837.46 1.58 1.155 1.951m9.345-8.334V6.637c0-1.621-1.152-3.026-2.76-3.235A48.455 48.455 0 0011.25 3c-2.115 0-4.198.137-6.24.402-1.608.209-2.76 1.614-2.76 3.235v6.226c0 1.621 1.152 3.026 2.76 3.235.577.075 1.157.14 1.74.194V21l4.155-4.155"/>
              </svg>
            </div>
            <span class="text-[13px] font-semibold text-white whitespace-nowrap pointer-events-none">Dr. Arjun</span>
          </button>
        }

        <!-- Health Diary FAB — primary action -->
        <button (pointerdown)="onButtonPointerDown($event, 'diary')"
          class="group relative flex items-center h-14 rounded-full shadow-lg transition-shadow duration-200 hover:shadow-xl pointer-events-auto"
          [class]="screen.isMobile() ? 'w-14 justify-center' : 'gap-2.5 pr-5 pl-3.5'"
          style="background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);"
          title="Log your day">
          <div class="flex items-center justify-center shrink-0 pointer-events-none"
               [class]="screen.isMobile() ? '' : 'w-8 h-8 rounded-full'"
               [style.background]="screen.isMobile() ? 'transparent' : 'rgba(255,255,255,0.2)'">
            <svg class="w-6 h-6 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10"/>
            </svg>
          </div>
          @if (!screen.isMobile()) {
            <span class="text-[13px] font-semibold text-white whitespace-nowrap pointer-events-none">Health Diary</span>
          }
        </button>
      </div>
    }

    <!-- ===== EXPANDED DIARY INPUT PANEL ===== -->
    @if (isExpanded()) {
      <!-- Backdrop -->
      <div (click)="toggle()" class="fixed inset-0 bg-black/30 z-[999] backdrop-blur-[2px]"></div>

      <!-- Panel -->
      <div
        class="fixed z-[1000] bg-white overflow-hidden animate-fade-in"
        [class]="screen.isMobile()
          ? 'bottom-[76px] left-3 right-3 rounded-2xl shadow-2xl'
          : 'bottom-6 right-6 w-[380px] rounded-2xl shadow-2xl'"
      >
        <!-- Header -->
        <div class="px-4 py-3.5 flex justify-between items-center"
             style="background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);">
          <div class="flex items-center gap-2">
            <svg class="w-5 h-5 text-white/90" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M16.862 4.487l1.687-1.688a1.875 1.875 0 112.652 2.652L10.582 16.07a4.5 4.5 0 01-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 011.13-1.897l8.932-8.931zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0115.75 21H5.25A2.25 2.25 0 013 18.75V8.25A2.25 2.25 0 015.25 6H10"/>
            </svg>
            <span class="font-semibold text-sm text-white">How's your day?</span>
          </div>
          <button (click)="toggle()" class="w-7 h-7 rounded-full flex items-center justify-center text-white/80 hover:text-white hover:bg-white/20 transition-colors cursor-pointer border-none bg-transparent">
            <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
              <path stroke-linecap="round" stroke-linejoin="round" d="M6 18L18 6M6 6l12 12"/>
            </svg>
          </button>
        </div>

        <!-- Saved confirmation -->
        @if (saved()) {
          <div class="py-10 text-center">
            <div class="w-14 h-14 mx-auto rounded-full flex items-center justify-center mb-3" style="background: #dcfce7;">
              <svg class="w-7 h-7" style="color: #16a34a;" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5"/>
              </svg>
            </div>
            <p class="text-sm font-semibold" style="color: #16a34a;">Saved to diary!</p>
            @if (diaryText()) {
              <p class="text-[11px] text-gray-400 mt-2 px-6 line-clamp-2">{{ diaryText().length > 80 ? diaryText().substring(0, 80) + '...' : diaryText() }}</p>
            }
          </div>
        } @else {
          <!-- Text input -->
          <div class="px-4 pt-4 pb-1">
            <textarea [(ngModel)]="diaryText"
              placeholder="Woke up at 7, had poha and chai for breakfast, walked 3km..."
              rows="4"
              [disabled]="isRecording() || isSaving()"
              (keydown.control.enter)="save()"
              (keydown.meta.enter)="save()"
              class="w-full border border-gray-200 rounded-xl px-3.5 py-3 text-sm resize-none font-sans focus:outline-none focus:ring-2 focus:border-transparent transition-shadow"
              style="focus:ring-color: #f59e0b;"
              [style.--tw-ring-color]="'#f59e0b'">
            </textarea>
            <div class="flex items-center justify-between mt-1.5 mb-1">
              <p class="text-[10px] text-gray-400 m-0">
                English, Hindi, or Hinglish &middot; Ctrl+Enter to save
              </p>
              <span class="text-[10px] font-medium" [style.color]="diaryText().length > 500 ? '#ef4444' : '#94a3b8'">{{ diaryText().length }}</span>
            </div>
          </div>

          <!-- Recording indicator -->
          @if (isRecording()) {
            <div class="px-4 py-2.5 mx-4 mb-2 rounded-lg flex items-center justify-center gap-2" style="background: #fef2f2;">
              <span class="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse"></span>
              <span class="text-red-600 font-semibold text-sm">
                Recording... {{ recordingSeconds() }}s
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
          <div class="px-4 py-3 flex justify-between items-center gap-2 border-t" style="border-color: #f1f5f9;">
            @if (isRecording()) {
              <button (click)="stopRecording()"
                class="px-4 py-2.5 bg-red-600 text-white border-none rounded-xl cursor-pointer text-xs font-semibold hover:bg-red-700 active:bg-red-800 transition-colors min-h-[44px] flex items-center gap-2">
                <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>
                Stop Recording
              </button>
            } @else {
              <button (click)="startRecording()" [disabled]="isSaving()"
                class="px-4 py-2.5 border rounded-xl cursor-pointer text-xs font-semibold transition-colors disabled:opacity-40 min-h-[44px] flex items-center gap-2"
                style="background: #fefce8; color: #92400e; border-color: #fde68a;">
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M12 18.75a6 6 0 006-6v-1.5m-6 7.5a6 6 0 01-6-6v-1.5m6 7.5v3.75m-3.75 0h7.5M12 15.75a3 3 0 01-3-3V4.5a3 3 0 116 0v8.25a3 3 0 01-3 3z"/>
                </svg>
                Voice
              </button>
            }

            <button (click)="save()"
              [disabled]="!diaryText().trim() || isSaving() || isRecording()"
              class="px-5 py-2.5 text-white border-none rounded-xl cursor-pointer text-xs font-semibold transition-all disabled:opacity-40 min-h-[44px] flex items-center gap-2 hover:shadow-md"
              style="background: linear-gradient(135deg, #f59e0b 0%, #d97706 100%);">
              @if (isSaving()) {
                <svg class="w-4 h-4 animate-spin" fill="none" viewBox="0 0 24 24"><circle cx="12" cy="12" r="10" stroke="currentColor" stroke-width="3" class="opacity-25"/><path fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" class="opacity-75"/></svg>
                Saving...
              } @else {
                <svg class="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2.5">
                  <path stroke-linecap="round" stroke-linejoin="round" d="M4.5 12.75l6 6 9-13.5"/>
                </svg>
                Save Entry
              }
            </button>
          </div>
        }
      </div>
    }
  `,
})
export class DiaryFabComponent implements OnInit, OnDestroy {
  // --- Diary panel state ---
  isExpanded = signal(false);
  diaryText = signal('');
  isSaving = signal(false);
  saved = signal(false);
  isRecording = signal(false);
  recordingSeconds = signal(0);
  errorMsg = signal('');

  // --- Drag state ---
  /** Which element is currently being dragged */
  dragging = signal<'diary' | 'chatMobile' | null>(null);

  /** Position of the diary stack (right, bottom offsets in px) */
  diaryPos = signal<FabPosition>({ x: 24, y: 24 });

  /** Position of mobile chat button (right offset, top offset in px) */
  chatMobilePos = signal<FabPosition>({ x: 12, y: 62 });

  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private recordingInterval: any;
  private openHandler = () => this.isExpanded.set(true);

  // Drag tracking
  private dragTarget: 'diary' | 'chatMobile' | null = null;
  private dragStartX = 0;
  private dragStartY = 0;
  private dragStartPosX = 0;
  private dragStartPosY = 0;
  private hasDragged = false;
  private pendingClick: 'chat' | 'diary' | null = null;

  constructor(
    private diaryService: DiaryService,
    private router: Router,
    public screen: ScreenService,
  ) {}

  ngOnInit(): void {
    document.addEventListener('open-diary-fab', this.openHandler);
    this.loadPositions();
  }

  ngOnDestroy(): void {
    document.removeEventListener('open-diary-fab', this.openHandler);
  }

  // =====================
  // Drag Handlers
  // =====================

  /**
   * Called on the container/button pointerdown.
   * Starts tracking a potential drag.
   */
  onPointerDown(event: PointerEvent, target: 'diary' | 'chatMobile'): void {
    // Only handle primary button (left click / single touch)
    if (event.button !== 0) return;

    this.dragTarget = target;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.hasDragged = false;
    this.pendingClick = null;

    // Record current position
    const pos = target === 'chatMobile' ? this.chatMobilePos() : this.diaryPos();
    this.dragStartPosX = pos.x;
    this.dragStartPosY = pos.y;

    // Capture pointer for reliable tracking
    (event.target as HTMLElement).setPointerCapture?.(event.pointerId);
  }

  /**
   * Called on individual child buttons to track which action to fire on click.
   */
  onButtonPointerDown(event: PointerEvent, buttonType: 'chat' | 'diary'): void {
    this.pendingClick = buttonType;
    // Don't stop propagation — let the container's onPointerDown handle drag tracking
  }

  @HostListener('document:pointermove', ['$event'])
  onPointerMove(event: PointerEvent): void {
    if (!this.dragTarget) return;

    const dx = event.clientX - this.dragStartX;
    const dy = event.clientY - this.dragStartY;

    // Check threshold to distinguish click from drag
    if (!this.hasDragged && Math.hypot(dx, dy) < DRAG_THRESHOLD) return;

    this.hasDragged = true;
    this.dragging.set(this.dragTarget);

    // Prevent text selection while dragging
    event.preventDefault();

    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (this.dragTarget === 'chatMobile') {
      // Mobile chat: uses right + top positioning
      const newRight = this.clamp(this.dragStartPosX - dx, 0, vw - 56);
      const newTop = this.clamp(this.dragStartPosY + dy, 4, vh - 56);
      this.chatMobilePos.set({ x: newRight, y: newTop });
    } else {
      // Diary stack: uses right + bottom positioning
      const newRight = this.clamp(this.dragStartPosX - dx, 0, vw - 200);
      const newBottom = this.clamp(this.dragStartPosY - dy, 0, vh - 120);
      this.diaryPos.set({ x: newRight, y: newBottom });
    }
  }

  @HostListener('document:pointerup', ['$event'])
  onPointerUp(_event: PointerEvent): void {
    if (!this.dragTarget) return;

    const target = this.dragTarget;
    const wasDragged = this.hasDragged;
    const pendingClick = this.pendingClick;

    // Reset drag state
    this.dragTarget = null;
    this.hasDragged = false;
    this.dragging.set(null);
    this.pendingClick = null;

    if (wasDragged) {
      // Save final position
      this.savePositions();
    } else {
      // It was a click, not a drag — fire the appropriate action
      if (target === 'chatMobile') {
        this.goToChat();
      } else if (pendingClick === 'chat') {
        this.goToChat();
      } else if (pendingClick === 'diary') {
        this.toggle();
      }
    }
  }

  // =====================
  // Position Persistence
  // =====================

  private getDefaultDiaryPos(): FabPosition {
    return this.screen.isMobile() ? { x: 12, y: 76 } : { x: 24, y: 24 };
  }

  private getDefaultChatMobilePos(): FabPosition {
    return { x: 12, y: 62 };
  }

  private loadPositions(): void {
    try {
      const diaryRaw = localStorage.getItem(STORAGE_KEY_DIARY);
      const chatRaw = localStorage.getItem(STORAGE_KEY_CHAT_MOBILE);

      if (diaryRaw) {
        const parsed = JSON.parse(diaryRaw);
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          this.diaryPos.set(this.clampPosition(parsed, 'diary'));
        }
      } else {
        this.diaryPos.set(this.getDefaultDiaryPos());
      }

      if (chatRaw) {
        const parsed = JSON.parse(chatRaw);
        if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
          this.chatMobilePos.set(this.clampPosition(parsed, 'chatMobile'));
        }
      } else {
        this.chatMobilePos.set(this.getDefaultChatMobilePos());
      }
    } catch {
      this.diaryPos.set(this.getDefaultDiaryPos());
      this.chatMobilePos.set(this.getDefaultChatMobilePos());
    }
  }

  private savePositions(): void {
    try {
      localStorage.setItem(STORAGE_KEY_DIARY, JSON.stringify(this.diaryPos()));
      localStorage.setItem(STORAGE_KEY_CHAT_MOBILE, JSON.stringify(this.chatMobilePos()));
    } catch {
      // localStorage full or unavailable — silently ignore
    }
  }

  /** Ensure position stays within viewport bounds */
  private clampPosition(pos: FabPosition, target: 'diary' | 'chatMobile'): FabPosition {
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    if (target === 'chatMobile') {
      return {
        x: this.clamp(pos.x, 0, vw - 56),
        y: this.clamp(pos.y, 4, vh - 56),
      };
    } else {
      return {
        x: this.clamp(pos.x, 0, vw - 200),
        y: this.clamp(pos.y, 0, vh - 120),
      };
    }
  }

  private clamp(value: number, min: number, max: number): number {
    return Math.max(min, Math.min(max, value));
  }

  /** Re-clamp positions on window resize */
  @HostListener('window:resize')
  onResize(): void {
    this.diaryPos.set(this.clampPosition(this.diaryPos(), 'diary'));
    this.chatMobilePos.set(this.clampPosition(this.chatMobilePos(), 'chatMobile'));
    this.savePositions();
  }

  // =====================
  // Existing Logic
  // =====================

  toggle(): void {
    this.isExpanded.update(v => !v);
    if (!this.isExpanded()) {
      this.reset();
    }
  }

  goToChat(): void {
    this.router.navigate(['/chat']);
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
