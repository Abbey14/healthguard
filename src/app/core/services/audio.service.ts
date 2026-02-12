import { Injectable, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { VoiceMode, AudioPlaybackState } from '../models/chat.model';

@Injectable({ providedIn: 'root' })
export class AudioService {
  // State
  voiceMode = signal<VoiceMode>('idle');
  currentPlayback = signal<AudioPlaybackState | null>(null);
  autoPlayEnabled = signal(false);

  // Private
  private mediaRecorder: MediaRecorder | null = null;
  private audioChunks: Blob[] = [];
  private currentAudio: HTMLAudioElement | null = null;
  private stream: MediaStream | null = null;

  constructor(private supabase: SupabaseService) {}

  // ============================
  // Push-to-Talk Recording
  // ============================

  async startRecording(): Promise<void> {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          sampleRate: 16000,
        },
      });

      this.audioChunks = [];
      this.mediaRecorder = new MediaRecorder(this.stream, {
        mimeType: this.getSupportedMimeType(),
      });

      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          this.audioChunks.push(e.data);
        }
      };

      this.mediaRecorder.start(250); // collect in 250ms chunks
      this.voiceMode.set('recording');
    } catch (err) {
      console.error('[AudioService] Failed to start recording:', err);
      throw new Error('Microphone access denied. Please allow microphone access.');
    }
  }

  async stopRecording(): Promise<Blob | null> {
    return new Promise((resolve) => {
      if (!this.mediaRecorder || this.mediaRecorder.state === 'inactive') {
        this.voiceMode.set('idle');
        resolve(null);
        return;
      }

      this.mediaRecorder.onstop = () => {
        const mimeType = this.mediaRecorder?.mimeType || 'audio/webm';
        const blob = new Blob(this.audioChunks, { type: mimeType });
        this.cleanup();
        this.voiceMode.set('idle');
        resolve(blob);
      };

      this.mediaRecorder.stop();
    });
  }

  cancelRecording(): void {
    if (this.mediaRecorder && this.mediaRecorder.state !== 'inactive') {
      this.mediaRecorder.stop();
    }
    this.audioChunks = [];
    this.cleanup();
    this.voiceMode.set('idle');
  }

  // ============================
  // Speech-to-Text (Deepgram)
  // ============================

  async transcribeAudio(audioBlob: Blob): Promise<string> {
    this.voiceMode.set('processing');
    try {
      // Convert blob to base64
      const base64 = await this.blobToBase64(audioBlob);

      const { data, error } = await this.supabase.functions().invoke('speech-to-text', {
        body: {
          audio: base64,
          mimeType: audioBlob.type || 'audio/webm',
        },
      });

      if (error) {
        console.error('[AudioService] STT error:', error);
        throw new Error('Failed to transcribe audio');
      }

      const result = typeof data === 'string' ? JSON.parse(data) : data;
      return result?.transcript ?? '';
    } finally {
      this.voiceMode.set('idle');
    }
  }

  // ============================
  // Text-to-Speech (ElevenLabs)
  // ============================

  async playTTS(text: string, messageId: string): Promise<void> {
    // Stop any current playback
    this.stopPlayback();

    this.voiceMode.set('playing');
    this.currentPlayback.set({ messageId, playing: true, progress: 0 });

    try {
      const { data, error } = await this.supabase.functions().invoke('text-to-speech', {
        body: { text },
      });

      if (error) {
        console.error('[AudioService] TTS error:', error);
        throw new Error('Failed to generate speech');
      }

      const result = typeof data === 'string' ? JSON.parse(data) : data;
      const audioBase64 = result?.audio;

      if (!audioBase64) {
        // Check if there's an error message from the API
        const errMsg = result?.error || 'No audio data received';
        console.warn('[AudioService] TTS unavailable:', errMsg);
        this.currentPlayback.set(null);
        this.voiceMode.set('idle');
        return; // Silently fail — TTS is optional
      }

      // Create audio from base64
      const audioBlob = this.base64ToBlob(audioBase64, 'audio/mpeg');
      const audioUrl = URL.createObjectURL(audioBlob);

      this.currentAudio = new Audio(audioUrl);

      this.currentAudio.onended = () => {
        URL.revokeObjectURL(audioUrl);
        this.currentPlayback.set(null);
        this.voiceMode.set('idle');
      };

      this.currentAudio.ontimeupdate = () => {
        if (this.currentAudio && this.currentAudio.duration) {
          const progress = (this.currentAudio.currentTime / this.currentAudio.duration) * 100;
          this.currentPlayback.set({ messageId, playing: true, progress });
        }
      };

      this.currentAudio.onerror = () => {
        URL.revokeObjectURL(audioUrl);
        this.currentPlayback.set(null);
        this.voiceMode.set('idle');
      };

      await this.currentAudio.play();
    } catch (err) {
      console.warn('[AudioService] TTS playback failed (non-critical):', err);
      this.currentPlayback.set(null);
      this.voiceMode.set('idle');
      // Don't rethrow — TTS is optional, chat should continue working
    }
  }

  stopPlayback(): void {
    if (this.currentAudio) {
      this.currentAudio.pause();
      this.currentAudio.currentTime = 0;
      this.currentAudio = null;
    }
    this.currentPlayback.set(null);
    if (this.voiceMode() === 'playing') {
      this.voiceMode.set('idle');
    }
  }

  isPlayingMessage(messageId: string): boolean {
    const pb = this.currentPlayback();
    return pb !== null && pb.messageId === messageId && pb.playing;
  }

  // ============================
  // Voice Note Recording
  // ============================

  async recordVoiceNote(): Promise<{ blob: Blob; duration: number } | null> {
    const startTime = Date.now();
    await this.startRecording();

    return new Promise((resolve) => {
      // Max 2 minutes
      const maxTimer = setTimeout(async () => {
        const blob = await this.stopRecording();
        resolve(blob ? { blob, duration: (Date.now() - startTime) / 1000 } : null);
      }, 120_000);

      // Store for external stop
      (this as any)._voiceNoteTimer = maxTimer;
      (this as any)._voiceNoteStartTime = startTime;
    });
  }

  async stopVoiceNote(): Promise<{ blob: Blob; duration: number } | null> {
    clearTimeout((this as any)._voiceNoteTimer);
    const startTime = (this as any)._voiceNoteStartTime ?? Date.now();
    const blob = await this.stopRecording();
    return blob ? { blob, duration: (Date.now() - startTime) / 1000 } : null;
  }

  // ============================
  // Upload audio to Supabase Storage
  // ============================

  async uploadAudio(audioBlob: Blob, userId: string): Promise<string> {
    const ext = audioBlob.type.includes('webm') ? 'webm' : audioBlob.type.includes('mp4') ? 'mp4' : 'ogg';
    const fileName = `${userId}/${Date.now()}_voice.${ext}`;

    const { data, error } = await this.supabase
      .storage('chat-attachments')
      .upload(fileName, audioBlob, {
        contentType: audioBlob.type,
        cacheControl: '3600',
      });

    if (error) {
      console.error('[AudioService] Upload error:', error);
      throw new Error('Failed to upload audio');
    }

    // Get public URL
    const { data: urlData } = this.supabase
      .storage('chat-attachments')
      .getPublicUrl(data.path);

    return urlData.publicUrl;
  }

  // ============================
  // Helpers
  // ============================

  private getSupportedMimeType(): string {
    const types = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus', 'audio/mp4'];
    for (const type of types) {
      if (MediaRecorder.isTypeSupported(type)) return type;
    }
    return 'audio/webm';
  }

  private cleanup(): void {
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    this.mediaRecorder = null;
  }

  private blobToBase64(blob: Blob): Promise<string> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = reader.result as string;
        // Remove data URL prefix
        const base64 = result.split(',')[1];
        resolve(base64);
      };
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
  }

  private base64ToBlob(base64: string, mimeType: string): Blob {
    const byteChars = atob(base64);
    const byteArrays: Uint8Array[] = [];

    for (let offset = 0; offset < byteChars.length; offset += 512) {
      const slice = byteChars.slice(offset, offset + 512);
      const byteNumbers = new Array(slice.length);
      for (let i = 0; i < slice.length; i++) {
        byteNumbers[i] = slice.charCodeAt(i);
      }
      byteArrays.push(new Uint8Array(byteNumbers));
    }

    return new Blob(byteArrays, { type: mimeType });
  }

  hasMicrophoneAccess(): boolean {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }
}
