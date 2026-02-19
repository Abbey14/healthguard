import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

Deno.serve(async () => {
  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // Update chat-attachments bucket: make public + allow PDF
  const { data, error } = await supabase.storage.updateBucket("chat-attachments", {
    public: true,
    allowedMimeTypes: [
      "image/jpeg", "image/png", "image/webp", "image/gif",
      "application/pdf",
      "audio/webm", "audio/mp4", "audio/ogg", "audio/wav",
    ],
    fileSizeLimit: 10485760, // 10MB (up from 5MB to allow larger PDFs)
  });

  return new Response(JSON.stringify({
    success: !error,
    data,
    error: error?.message ?? null,
  }), { headers: { "Content-Type": "application/json" } });
});
