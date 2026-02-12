// ============================
// Test API Key Edge Function
// Tests whether an API key is valid by making a minimal API call
// Deploy: npx supabase functions deploy test-api-key --no-verify-jwt
// ============================

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    const body = await req.json();
    const { key_name, key_value } = body;

    if (!key_name || !["openrouter", "deepgram", "elevenlabs"].includes(key_name)) {
      return errorResponse("Invalid key_name. Must be: openrouter, deepgram, or elevenlabs", 400);
    }

    let testKeyValue = key_value;

    // Mode 2: Test a saved key (no key_value provided)
    if (!testKeyValue) {
      const authHeader = req.headers.get("Authorization");
      if (!authHeader) return errorResponse("No API key value provided and no auth for DB lookup", 400);

      const supabaseAdmin = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );

      const { data: { user }, error: authError } = await supabaseAdmin.auth.getUser(
        authHeader.replace("Bearer ", ""),
      );

      if (authError || !user) return errorResponse("Authentication failed", 401);

      const { data: keyRow } = await supabaseAdmin
        .from("user_api_keys")
        .select("key_value")
        .eq("user_id", user.id)
        .eq("key_name", key_name)
        .eq("is_active", true)
        .maybeSingle();

      if (!keyRow?.key_value) {
        return jsonResponse({ success: false, message: "No key saved for this service" });
      }

      testKeyValue = keyRow.key_value;
    }

    // Test the key based on service
    switch (key_name) {
      case "openrouter":
        return await testOpenRouter(testKeyValue);
      case "deepgram":
        return await testDeepgram(testKeyValue);
      case "elevenlabs":
        return await testElevenLabs(testKeyValue);
      default:
        return errorResponse("Unknown service", 400);
    }
  } catch (err) {
    console.error("[test-api-key] Error:", err);
    return errorResponse(`Internal error: ${(err as Error).message}`, 500);
  }
});

async function testOpenRouter(apiKey: string): Promise<Response> {
  try {
    const response = await fetch("https://openrouter.ai/api/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    if (response.ok) {
      const data = await response.json();
      const modelCount = Array.isArray(data?.data) ? data.data.length : 0;
      return jsonResponse({
        success: true,
        message: `API key is valid — ${modelCount} models available`,
        details: { models_available: modelCount },
      });
    }

    const errText = await response.text().catch(() => "");
    return jsonResponse({
      success: false,
      message: `Invalid API key (HTTP ${response.status})`,
      error: errText.substring(0, 300),
    });
  } catch (err) {
    return jsonResponse({
      success: false,
      message: `Connection failed: ${(err as Error).message}`,
    });
  }
}

async function testDeepgram(apiKey: string): Promise<Response> {
  try {
    const response = await fetch("https://api.deepgram.com/v1/projects", {
      headers: { Authorization: `Token ${apiKey}` },
    });

    if (response.ok) {
      const data = await response.json();
      const projects = Array.isArray(data?.projects) ? data.projects : [];
      return jsonResponse({
        success: true,
        message: `API key is valid — ${projects.length} project(s)`,
        details: { project_count: projects.length },
      });
    }

    const errText = await response.text().catch(() => "");
    return jsonResponse({
      success: false,
      message: `Invalid API key (HTTP ${response.status})`,
      error: errText.substring(0, 300),
    });
  } catch (err) {
    return jsonResponse({
      success: false,
      message: `Connection failed: ${(err as Error).message}`,
    });
  }
}

async function testElevenLabs(apiKey: string): Promise<Response> {
  try {
    const response = await fetch("https://api.elevenlabs.io/v1/user", {
      headers: { "xi-api-key": apiKey },
    });

    if (response.ok) {
      const data = await response.json();
      const sub = data?.subscription;
      return jsonResponse({
        success: true,
        message: "API key is valid",
        details: {
          character_limit: sub?.character_limit ?? null,
          characters_used: sub?.character_count ?? null,
          tier: sub?.tier ?? null,
        },
      });
    }

    const errText = await response.text().catch(() => "");
    return jsonResponse({
      success: false,
      message: `Invalid API key (HTTP ${response.status})`,
      error: errText.substring(0, 300),
    });
  } catch (err) {
    return jsonResponse({
      success: false,
      message: `Connection failed: ${(err as Error).message}`,
    });
  }
}
