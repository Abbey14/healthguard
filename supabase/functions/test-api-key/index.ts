// ============================
// Test API Key Edge Function
// Tests API keys, fetches balance, discovers available models
// Supports: openrouter, google_ai, anthropic, deepgram, elevenlabs
// Deploy: npx supabase functions deploy test-api-key --no-verify-jwt
// ============================

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";

const VALID_KEYS = ["openrouter", "google_ai", "anthropic", "deepgram", "elevenlabs"];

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
      case "openrouter":
        return await testOpenRouter(testKeyValue);
      case "google_ai":
        return await testGoogleAI(testKeyValue);
      case "anthropic":
        return await testAnthropic(testKeyValue);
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

// ============================
// Test Functions
// ============================

async function testOpenRouter(apiKey: string): Promise<Response> {
  try {
    // Use /auth/key for balance info + validation
    const response = await fetch("https://openrouter.ai/api/v1/auth/key", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    if (response.ok) {
      const data = await response.json();
      return jsonResponse({
        success: true,
        message: "OpenRouter key is valid",
        details: {
          balance: data.data?.limit_remaining ?? null,
          usage: data.data?.usage ?? null,
          limit: data.data?.limit ?? null,
        },
      });
    }

    // Fallback: try /models endpoint
    const modelRes = await fetch("https://openrouter.ai/api/v1/models", {
      headers: { Authorization: `Bearer ${apiKey}` },
    });

    if (modelRes.ok) {
      const data = await modelRes.json();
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

async function testGoogleAI(apiKey: string): Promise<Response> {
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}&pageSize=1`,
    );

    if (res.ok) {
      return jsonResponse({
        success: true,
        message: "Google AI key is valid",
        details: {},
      });
    }

    const errData = await res.json().catch(() => ({}));
    return jsonResponse({
      success: false,
      message: errData?.error?.message || `Invalid Google AI key (HTTP ${res.status})`,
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
    // Use a minimal messages call with haiku (cheapest)
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "Content-Type": "application/json",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-haiku-4-5-20251001",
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
      return jsonResponse({
        success: false,
        message: "Invalid Anthropic API key",
      });
    }

    // 429 (rate limit) or 529 (overloaded) = key works
    if (res.status === 429 || res.status === 529) {
      return jsonResponse({
        success: true,
        message: "Anthropic key is valid (rate limited)",
        details: {},
      });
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

    if (provider === "openrouter") {
      const res = await fetch("https://openrouter.ai/api/v1/models", {
        headers: { Authorization: `Bearer ${api_key}` },
      });
      if (!res.ok) throw new Error(`Failed to fetch models: HTTP ${res.status}`);
      const data = await res.json();

      models = (data.data || [])
        .filter((m: any) => {
          const id = m.id?.toLowerCase() || "";
          return (
            id.includes("claude") || id.includes("gemini") || id.includes("gpt") ||
            id.includes("deepseek") || id.includes("llama") || id.includes("mistral") ||
            id.includes("qwen") || id.includes("command")
          );
        })
        .map((m: any) => ({
          model_id: m.id,
          model_name: m.name || m.id,
          provider: extractProvider(m.id),
          provider_route: "openrouter",
          cost_input_per_m: m.pricing?.prompt ? parseFloat(m.pricing.prompt) * 1_000_000 : null,
          cost_output_per_m: m.pricing?.completion ? parseFloat(m.pricing.completion) * 1_000_000 : null,
          context_window: m.context_length || null,
          supports_vision: m.architecture?.modality?.includes("image") || false,
          supports_tools: m.supported_parameters?.includes("tools") || false,
        }))
        .sort((a: any, b: any) => (a.model_name || "").localeCompare(b.model_name || ""));
    } else if (provider === "google_ai") {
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
    }

    return jsonResponse({ models });
  } catch (err) {
    return errorResponse(`Failed to fetch models: ${(err as Error).message}`, 500);
  }
}

// ============================
// Balance Check
// ============================

async function handleCheckBalance(body: any): Promise<Response> {
  const { provider, api_key } = body;

  if (provider === "openrouter" && api_key) {
    try {
      const res = await fetch("https://openrouter.ai/api/v1/auth/key", {
        headers: { Authorization: `Bearer ${api_key}` },
      });
      if (res.ok) {
        const data = await res.json();
        return jsonResponse({
          balance: data.data?.limit_remaining ?? null,
          usage: data.data?.usage ?? null,
          limit: data.data?.limit ?? null,
        });
      }
    } catch {
      // fall through
    }
  }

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
