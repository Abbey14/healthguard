import { Injectable, signal } from '@angular/core';
import { SupabaseService } from './supabase.service';
import { CameraMode, ImageCategory } from '../models/chat.model';

@Injectable({ providedIn: 'root' })
export class CameraService {
  // State
  cameraMode = signal<CameraMode>('off');
  capturedImage = signal<string | null>(null);
  selectedCategory = signal<ImageCategory>('skin_condition');
  isUploading = signal(false);

  constructor(private supabase: SupabaseService) {}

  // ============================
  // Image Compression
  // ============================

  async compressImage(dataUrl: string, maxWidth = 1280, quality = 0.85): Promise<Blob> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;

        // Scale down if needed
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context unavailable'));
          return;
        }

        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          (blob) => {
            if (blob) {
              resolve(blob);
            } else {
              reject(new Error('Failed to compress image'));
            }
          },
          'image/jpeg',
          quality,
        );
      };
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = dataUrl;
    });
  }

  // ============================
  // Upload to Supabase Storage
  // ============================

  async uploadImage(imageDataUrl: string, userId: string, category: ImageCategory): Promise<string> {
    this.isUploading.set(true);
    try {
      // Compress image
      const blob = await this.compressImage(imageDataUrl);

      // Generate filename
      const fileName = `${userId}/${Date.now()}_${category}.jpg`;

      const { data, error } = await this.supabase
        .storage('chat-attachments')
        .upload(fileName, blob, {
          contentType: 'image/jpeg',
          cacheControl: '3600',
        });

      if (error) {
        console.error('[CameraService] Upload error:', error);
        throw new Error('Failed to upload image');
      }

      // Get public URL
      const { data: urlData } = this.supabase
        .storage('chat-attachments')
        .getPublicUrl(data.path);

      return urlData.publicUrl;
    } finally {
      this.isUploading.set(false);
    }
  }

  // ============================
  // Data URL to Base64 (for vision API)
  // ============================

  dataUrlToBase64(dataUrl: string): { base64: string; mimeType: string } {
    const parts = dataUrl.split(',');
    const mimeMatch = parts[0].match(/:(.*?);/);
    const mimeType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const base64 = parts[1];
    return { base64, mimeType };
  }

  // ============================
  // Check camera availability
  // ============================

  hasCameraAccess(): boolean {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  }
}
