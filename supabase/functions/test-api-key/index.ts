// ============================
// Test API Key Edge Function
// Tests API keys, fetches balance, discovers available models
// Supports: google_ai, anthropic, openai, sarvam
// Deploy: npx supabase functions deploy test-api-key --no-verify-jwt
// ============================

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";

const VALID_KEYS = ["google_ai", "anthropic", "openai", "sarvam"];

Deno.serve(async (req: Request) => {
  const cors = handleCors(req);
  if (cors) return cors;

  try {
    const body = await req.json();
    const { key_name, key_value, action } = body;

    // New action-based API for model discovery
    if (action === "fetch_models") {
      return await handleFetchModels(body);
    }
    if (action === "check_balance") {
      return await handleCheckBalance(body);
    }

    // Legacy + new test flow
    if (!key_name || !VALID_KEYS.includes(key_name)) {
      return errorResponse(`Invalid key_name. Must be: ${VALID_KEYS.join(", ")}`, 400);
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
      case "google_ai":
        return await testGoogleAI(testKeyValue);
      case "anthropic":
        return await testAnthropic(testKeyValue);
      case "openai":
        return await testOpenAI(testKeyValue);
      case "sarvam":
        return await testSarvam(testKeyValue);
      default:
        return errorResponse("Unknown service", 400);
    }
  } catch (err) {
    console.error("[test-api-key] Error:", err);
    return errorResponse(`Internal error: ${(err as Error).message}`, 500);
  }
});

// ============================
// Test Functions
// ============================

async function testGoogleAI(apiKey: string): Promise<Response> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}&pageSize=50`,
    );

    if (res.ok) {
      const data = await res.json().catch(() => ({}));
      const models = data?.models || [];
      const geminiModels = models.filter((m: any) =>
        (m.name || "").includes("gemini")
      );
      return jsonResponse({
        success: true,
        message: `Google AI key is valid — ${geminiModels.length} Gemini models available`,
        details: {
          models_available: models.length,
          gemini_models: geminiModels.length,
        },
      });
    }

    if (res.status === 400 || res.status === 403) {
      const errData = await res.json().catch(() => ({}));
      return jsonResponse({
        success: false,
        message: errData?.error?.message || "Invalid Google AI API key",
      });
    }

    const errData = await res.json().catch(() => ({}));
    return jsonResponse({
      success: false,
      message: errData?.error?.message || `Google AI test failed (HTTP ${res.status})`,
    });
  } catch (err) {
    return jsonResponse({
      success: false,
      message: `Connection failed: ${(err as Error).message}`,
    });
  }
}

async function testAnthropic(apiKey: string): Promise<Response> {
  try {
    // Use a minimal messages call with the cheapest CURRENT model.
    // (claude-3-haiku-20240307 was retired and 404s — the 404 fell through to the
    //  "model name issue = key is valid" branch, so this passed without validating.)
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "Content-Type": "application/json",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5",
        max_tokens: 5,
        messages: [{ role: "user", content: "Hi" }],
      }),
    });

    if (res.ok || res.status === 200) {
      return jsonResponse({
        success: true,
        message: "Anthropic key is valid",
        details: {},
      });
    }

    if (res.status === 401) {
      const errBody = await res.json().catch(() => ({}));
      return jsonResponse({
        success: false,
        message: errBody?.error?.message || "Invalid Anthropic API key",
      });
    }

    // 429 (rate limit) or 529 (overloaded) = key works, just busy
    if (res.status === 429 || res.status === 529) {
      return jsonResponse({
        success: true,
        message: "Anthropic key is valid (rate limited — try again shortly)",
        details: {},
      });
    }

    // 400/404 with "invalid model" / "not found" means key is valid but model name issue — key itself works
    if (res.status === 400 || res.status === 404) {
      const errBody = await res.json().catch(() => ({}));
      const errMsg = errBody?.error?.message || errBody?.error?.type || "";
      if (errMsg.includes("model") || errMsg.includes("not_found") || errMsg.includes("not found")) {
        return jsonResponse({
          success: true,
          message: "Anthropic key is valid",
          details: { note: "Key validated successfully" },
        });
      }
    }

    const errText = await res.text().catch(() => "");
    return jsonResponse({
      success: false,
      message: `Anthropic test failed (HTTP ${res.status}): ${errText.substring(0, 200)}`,
    });
  } catch (err) {
    return jsonResponse({
      success: false,
      message: `Connection failed: ${(err as Error).message}`,
    });
  }
}

async function testOpenAI(apiKey: string): Promise<Response> {
  try {
    // Use the /models endpoint to validate the key without making a completion call
    const res = await fetch("https://api.openai.com/v1/models", {
      headers: {
        "Authorization": `Bearer ${apiKey}`,
      },
    });

    if (res.ok) {
      const data = await res.json();
      const models = data?.data || [];
      const gptModels = models.filter((m: any) =>
        (m.id || "").includes("gpt") || (m.id || "").includes("o1") || (m.id || "").includes("o3") || (m.id || "").includes("o4")
      );
      return jsonResponse({
        success: true,
        message: `OpenAI key is valid — ${gptModels.length} GPT/o-series models available`,
        details: {
          models_available: models.length,
          gpt_models: gptModels.length,
        },
      });
    }

    if (res.status === 401) {
      const errBody = await res.json().catch(() => ({}));
      return jsonResponse({
        success: false,
        message: errBody?.error?.message || "Invalid OpenAI API key",
      });
    }

    // 429 (rate limit) = key works, just busy
    if (res.status === 429) {
      return jsonResponse({
        success: true,
        message: "OpenAI key is valid (rate limited — try again shortly)",
        details: {},
      });
    }

    const errText = await res.text().catch(() => "");
    return jsonResponse({
      success: false,
      message: `OpenAI test failed (HTTP ${res.status}): ${errText.substring(0, 200)}`,
    });
  } catch (err) {
    return jsonResponse({
      success: false,
      message: `Connection failed: ${(err as Error).message}`,
    });
  }
}

async function testSarvam(apiKey: string): Promise<Response> {
  try {
    // Test TTS with a minimal request (bulbul:v3)
    const ttsRes = await fetch("https://api.sarvam.ai/text-to-speech", {
      method: "POST",
      headers: {
        "api-subscription-key": apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        inputs: ["Hello"],
        target_language_code: "en-IN",
        model: "bulbul:v3",
        speaker: "anand",
        speech_sample_rate: 8000,
        output_audio_codec: "mp3",
      }),
    });

    if (ttsRes.ok) {
      const ttsData = await ttsRes.json().catch(() => ({}));
      const hasAudio = ttsData?.audios?.length > 0 && ttsData.audios[0].length > 0;
      return jsonResponse({
        success: true,
        message: `Sarvam API key is valid — TTS (bulbul:v3) ${hasAudio ? "working" : "responded"}, STT (saaras:v3) ready`,
        details: {
          tts_model: "bulbul:v3",
          stt_model: "saaras:v3",
          tts_test: hasAudio ? "audio_generated" : "no_audio",
          request_id: ttsData?.request_id ?? null,
        },
      });
    }

    if (ttsRes.status === 403 || ttsRes.status === 401) {
      return jsonResponse({
        success: false,
        message: "Invalid Sarvam API key — authentication failed",
      });
    }

    if (ttsRes.status === 429) {
      return jsonResponse({
        success: true,
        message: "Sarvam API key is valid (rate limited — try again shortly)",
        details: { tts_model: "bulbul:v3", stt_model: "saaras:v3" },
      });
    }

    const errText = await ttsRes.text().catch(() => "");
    return jsonResponse({
      success: false,
      message: `Sarvam test failed (HTTP ${ttsRes.status}): ${errText.substring(0, 300)}`,
    });
  } catch (err) {
    return jsonResponse({
      success: false,
      message: `Connection failed: ${(err as Error).message}`,
    });
  }
}

// ============================
// Model Discovery
// ============================

async function handleFetchModels(body: any): Promise<Response> {
  const { provider, api_key } = body;

  if (!provider || !api_key) {
    return errorResponse("provider and api_key required for fetch_models", 400);
  }

  try {
    let models: any[] = [];

    if (provider === "google_ai") {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models?key=${api_key}&pageSize=50`,
      );
      if (!res.ok) throw new Error(`Failed to fetch models: HTTP ${res.status}`);
      const data = await res.json();

      models = (data.models || [])
        .filter((m: any) => {
          const name = m.name || "";
          return (
            m.supportedGenerationMethods?.includes("generateContent") &&
            (name.includes("gemini") || name.includes("flash") || name.includes("pro"))
          );
        })
        .map((m: any) => {
          const modelId = m.name?.replace("models/", "") || "";
          return {
            model_id: modelId,
            model_name: m.displayName || modelId,
            provider: "google",
            provider_route: "google_ai",
            cost_input_per_m: null,
            cost_output_per_m: null,
            context_window: m.inputTokenLimit || null,
            supports_vision: true,
            supports_tools: true,
          };
        });
    } else if (provider === "openai") {
      const res = await fetch("https://api.openai.com/v1/models", {
        headers: { Authorization: `Bearer ${api_key}` },
      });
      if (!res.ok) throw new Error(`Failed to fetch models: HTTP ${res.status}`);
      const data = await res.json();

      models = (data.data || [])
        .filter((m: any) => {
          const id = m.id || "";
          return (
            id.includes("gpt-4") || id.includes("gpt-3.5") ||
            id.startsWith("o1") || id.startsWith("o3") || id.startsWith("o4") ||
            id.includes("chatgpt")
          );
        })
        .map((m: any) => ({
          model_id: m.id,
          model_name: m.id,
          provider: "openai",
          provider_route: "openai_direct",
          cost_input_per_m: null,
          cost_output_per_m: null,
          context_window: null,
          supports_vision: m.id.includes("gpt-4o") || m.id.includes("gpt-4-turbo"),
          supports_tools: true,
        }))
        .sort((a: any, b: any) => (a.model_name || "").localeCompare(b.model_name || ""));
    }

    return jsonResponse({ models });
  } catch (err) {
    return errorResponse(`Failed to fetch models: ${(err as Error).message}`, 500);
  }
}

// ============================
// Balance Check
// ============================

async function handleCheckBalance(_body: any): Promise<Response> {
  // Direct provider APIs don't have a unified balance check endpoint
  return jsonResponse({ balance: null });
}

// ============================
// Helpers
// ============================

function extractProvider(modelId: string): string {
  if (modelId.includes("claude") || modelId.includes("anthropic")) return "anthropic";
  if (modelId.includes("gemini") || modelId.includes("google")) return "google";
  if (modelId.includes("gpt") || modelId.includes("openai")) return "openai";
  if (modelId.includes("deepseek")) return "deepseek";
  if (modelId.includes("llama") || modelId.includes("meta")) return "meta";
  if (modelId.includes("mistral")) return "mistral";
  if (modelId.includes("qwen")) return "qwen";
  if (modelId.includes("command")) return "cohere";
  return "other";
}
