// ============================
// API Key Resolver
// Priority: 1) User-specific key from user_api_keys 2) Environment variable
// ============================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

/**
 * Get API key for a service.
 * Checks user_api_keys table first, falls back to Deno.env.get().
 */
export async function getApiKey(
  keyName: "openrouter" | "deepgram" | "elevenlabs",
  userId?: string,
): Promise<string | null> {
  // Try user-specific key first
  if (userId) {
    try {
      const supabaseAdmin = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );

      const { data } = await supabaseAdmin
        .from("user_api_keys")
        .select("key_value")
        .eq("user_id", userId)
        .eq("key_name", keyName)
        .eq("is_active", true)
        .maybeSingle();

      if (data?.key_value) return data.key_value;
    } catch {
      // Fall through to env var
    }
  }

  // Fallback to environment variable
  const envMap: Record<string, string> = {
    openrouter: "OPENROUTER_API_KEY",
    deepgram: "DEEPGRAM_API_KEY",
    elevenlabs: "ELEVENLABS_API_KEY",
  };

  return Deno.env.get(envMap[keyName]) || null;
}
