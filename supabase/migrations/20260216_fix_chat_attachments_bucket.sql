-- ============================================
-- Fix chat-attachments bucket: make public + allow PDF
-- ============================================
-- The bucket was created as private (public = false),
-- but getPublicUrl requires public buckets.
-- Also add application/pdf to allowed MIME types for report uploads.

UPDATE storage.buckets
SET
  public = true,
  allowed_mime_types = ARRAY[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif',
    'application/pdf',
    'audio/webm', 'audio/mp4', 'audio/ogg', 'audio/wav'
  ]
WHERE id = 'chat-attachments';
