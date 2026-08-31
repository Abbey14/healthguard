// ============================
// AI API Wrapper — Direct Provider Routing
// Routes to Anthropic, Google AI, or OpenAI directly based on model prefix.
// All calls go to provider APIs directly (Anthropic, Google AI, OpenAI).
// ============================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const DEFAULT_TIMEOUT_MS = 55_000; // 55 seconds per model call

// ============================
// Canonical interface names (new)
// ============================

export interface AIMessage {
  role: "system" | "user" | "assistant";
  content: string | any[]; // string or multimodal content array
}

export interface AICallOptions {
  model: string;
  messages: AIMessage[];
  temperature?: number;
  max_tokens?: number;
  timeout_ms?: number;
  api_key?: string; // Optional override — uses env var if not provided
  user_id?: string; // Used to look up direct API keys from DB
  /**
   * Anthropic only. The 5-series runs adaptive thinking by default, which adds
   * latency and consumes max_tokens. Pass "disabled" for long structured
   * extractions that just need the JSON out (matches 4.6-era behaviour).
   * Ignored for models where thinking is not on by default.
   */
  thinking?: "default" | "disabled";
  /**
   * Total attempts (not extra retries) for transient upstream failures —
   * 5xx and 429. Defaults to 3. All attempts share the `timeout_ms` budget.
   */
  max_attempts?: number;
}

export interface TokenUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface AIResult {
  success: boolean;
  content: string;
  model: string;
  usage: TokenUsage | null;
  error: string | null;
  error_type: ErrorType;
  http_status: number | null;
  latency_ms: number;
  provider_route?: string; // "anthropic_direct" | "google_ai" | "openai_direct" | "openai_responses"
}

// ============================
// Backward-compatible aliases (legacy names)
// ============================
export type OpenRouterMessage = AIMessage;
export type OpenRouterOptions = AICallOptions;
export type OpenRouterUsage = TokenUsage;
export type OpenRouterResult = AIResult;

export type ErrorType =
  | "success"
  | "rate_limit"
  | "timeout"
  | "model_not_found"
  | "json_parse_error"
  | "auth_error"
  | "empty_response"
  | "server_error"
  | "unknown";

// Cost per million tokens (input, output) for each model — updated Aug 2026
export const MODEL_COSTS: Record<string, { input: number; output: number }> = {
  // Anthropic
  "anthropic/claude-opus-5":       { input: 5.0,   output: 25.0 },
  "anthropic/claude-sonnet-5":     { input: 2.0,   output: 10.0 },
  "anthropic/claude-opus-4.6":     { input: 5.0,   output: 25.0 },  // Legacy
  "anthropic/claude-sonnet-4.6":   { input: 3.0,   output: 15.0 },  // Legacy
  "anthropic/claude-sonnet-4.5":   { input: 3.0,   output: 15.0 },  // Legacy
  "anthropic/claude-haiku-4.5":    { input: 1.0,   output: 5.0 },
  "anthropic/claude-sonnet-4":     { input: 3.0,   output: 15.0 },
  "anthropic/claude-opus-4.5":     { input: 5.0,   output: 25.0 },
  "anthropic/claude-opus-4":       { input: 15.0,  output: 75.0 },
  // OpenAI
  "openai/gpt-5.6-sol":            { input: 4.0,   output: 20.0 },
  "openai/gpt-5.2":               { input: 1.75,  output: 14.0 },  // Legacy
  "openai/gpt-5.2-pro":           { input: 21.0,  output: 168.0 },
  "openai/gpt-5":                  { input: 1.25,  output: 10.0 },
  "openai/o3":                     { input: 2.0,   output: 8.0 },
  "openai/o4-mini":                { input: 1.10,  output: 4.40 },
  "openai/gpt-4o":                 { input: 2.50,  output: 10.0 },
  // Google
  "google/gemini-3.1-pro-preview": { input: 2.0,   output: 12.0 },
  "google/gemini-3.7-flash":       { input: 1.50,  output: 7.50 },  // free until 2026-12-31
  "google/gemini-3-flash-preview": { input: 0.50,  output: 3.0 },   // Legacy
  "google/gemini-2.5-pro":         { input: 1.25,  output: 10.0 },
  "google/gemini-2.5-flash":       { input: 0.15,  output: 0.60 },
  // Z.ai
  "z-ai/glm-5":                   { input: 0.75,  output: 2.55 },
  "z-ai/glm-4.5v":                { input: 0.60,  output: 1.80 },
};

/**
 * Estimate cost in USD from token usage and model ID.
 */
export function estimateCost(
  modelId: string,
  usage: TokenUsage | null,
): number {
  if (!usage) return 0;
  const costs = MODEL_COSTS[modelId];
  if (!costs) return 0;
  const inputCost = (usage.prompt_tokens / 1_000_000) * costs.input;
  const outputCost = (usage.completion_tokens / 1_000_000) * costs.output;
  return Math.round((inputCost + outputCost) * 1_000_000) / 1_000_000;
}

/**
 * Get model-specific JSON instruction to prepend to the system prompt.
 * Different models need different instructions to reliably return JSON.
 */
export function getModelJsonInstruction(modelId: string): string {
  if (modelId.includes("openai") || modelId.includes("gpt")) {
    return "CRITICAL: Respond with ONLY valid JSON. No markdown code blocks. No text before or after. Start your response with { and end with }. Do NOT wrap in ```json.";
  }
  if (modelId.includes("google") || modelId.includes("gemini")) {
    return "CRITICAL: Your entire response must be a single JSON object. No code blocks, no markdown formatting, no explanatory text. Start with { and end with }. Output raw JSON only.";
  }
  // Claude handles JSON well with standard instructions
  return "Respond with valid JSON only. No markdown wrapping.";
}

/**
 * Get model-specific request body parameters.
 */
function getModelSpecificParams(modelId: string): Record<string, unknown> {
  // OpenAI models support response_format for JSON mode
  if (modelId.includes("openai") || modelId.includes("gpt")) {
    return { response_format: { type: "json_object" } };
  }
  return {};
}

/**
 * Classify an HTTP error status into an ErrorType.
 */
function classifyError(
  status: number | null,
  errorBody: string,
  isTimeout: boolean,
): ErrorType {
  if (isTimeout) return "timeout";
  if (status === 429) return "rate_limit";
  if (status === 401 || status === 403) return "auth_error";
  if (status === 404) return "model_not_found";
  if (status && status >= 500) return "server_error";
  if (errorBody.includes("empty") || errorBody.includes("no content")) return "empty_response";
  return "unknown";
}

/**
 * Log AI usage to ai_usage_log table. Fire-and-forget — never blocks callers.
 */
export async function logAIUsage(
  supabaseClient: { from: (table: string) => any },
  params: {
    user_id: string;
    profile_id: string;
    function_name: string;
    result: AIResult;
  },
): Promise<void> {
  try {
    const { user_id, profile_id, function_name, result } = params;
    const cost = estimateCost(result.model, result.usage);

    await supabaseClient.from("ai_usage_log").insert({
      user_id,
      profile_id,
      function_name,
      model_id: result.model,
      provider_route: result.provider_route || "unknown",
      input_tokens: result.usage?.prompt_tokens ?? 0,
      output_tokens: result.usage?.completion_tokens ?? 0,
      total_tokens: result.usage?.total_tokens ?? 0,
      cost_usd: cost,
      latency_ms: result.latency_ms,
      status: result.success ? "success" : "error",
      error_message: result.error ?? null,
    });
  } catch (err) {
    console.warn("[logAIUsage] Failed to log:", err);
  }
}

// ============================
// Direct API Key Cache (per-request lifecycle)
// Avoids multiple DB lookups within the same edge function invocation
// ============================
const _keyCache = new Map<string, string | null>();

async function getUserDirectKey(
  keyName: "google_ai" | "anthropic" | "openai",
  userId?: string,
): Promise<string | null> {
  if (!userId) {
    console.log(`[AI Router] getUserDirectKey(${keyName}): no userId, skipping DB lookup`);
    return null;
  }

  const cacheKey = `${userId}:${keyName}`;
  if (_keyCache.has(cacheKey)) return _keyCache.get(cacheKey)!;

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!supabaseUrl || !serviceKey) {
      console.error(`[AI Router] Missing SUPABASE_URL or SERVICE_ROLE_KEY for DB key lookup`);
      return null;
    }

    const supabaseAdmin = createClient(supabaseUrl, serviceKey);

    // 1. Try user-specific key
    const { data, error: userKeyError } = await supabaseAdmin
      .from("user_api_keys")
      .select("key_value")
      .eq("user_id", userId)
      .eq("key_name", keyName)
      .eq("is_active", true)
      .maybeSingle();

    if (userKeyError) {
      console.warn(`[AI Router] getUserDirectKey(${keyName}) user key lookup error:`, userKeyError.message);
    }

    if (data?.key_value) {
      console.log(`[AI Router] Found user-specific ${keyName} key for user ${userId.substring(0, 8)}`);
      _keyCache.set(cacheKey, data.key_value);
      return data.key_value;
    }

    // 2. Fallback: find ANY active key for this provider (family/shared account support)
    //    This allows family members who share profiles to use the primary account's API keys.
    const { data: fallbackKey, error: fallbackError } = await supabaseAdmin
      .from("user_api_keys")
      .select("key_value")
      .eq("key_name", keyName)
      .eq("is_active", true)
      .limit(1)
      .maybeSingle();

    if (fallbackError) {
      console.warn(`[AI Router] getUserDirectKey(${keyName}) fallback key lookup error:`, fallbackError.message);
    }

    const key = fallbackKey?.key_value || null;
    if (key) {
      console.log(`[AI Router] Using fallback ${keyName} key (family account) for user ${userId.substring(0, 8)}`);
    } else {
      console.log(`[AI Router] No ${keyName} key found in DB for user ${userId.substring(0, 8)} (no user key, no fallback)`);
    }
    _keyCache.set(cacheKey, key);
    return key;
  } catch (err) {
    console.error(`[AI Router] getUserDirectKey(${keyName}) exception:`, err instanceof Error ? err.message : String(err));
    _keyCache.set(cacheKey, null);
    return null;
  }
}

/**
 * Whether an Anthropic model is "next-gen": the 5-series (Opus 5, Sonnet 5,
 * Fable 5) or Opus 4.7/4.8. These differ from 4.6-and-older in two ways that
 * matter to this wrapper:
 *
 *  1. `temperature` was REMOVED. Sending it returns
 *     400 invalid_request_error — "`temperature` is deprecated for this model."
 *  2. Extended thinking is ON BY DEFAULT (adaptive). Thinking tokens count
 *     against max_tokens and can multiply latency on long generations.
 *
 * @param anthropicModel Post-conversion ID, e.g. "claude-sonnet-4-6", "claude-opus-5".
 */
function isAnthropicNextGen(anthropicModel: string): boolean {
  const m = anthropicModel.match(/^claude-[a-z]+-(\d+)(?:-(\d+))?/);
  if (!m) return false; // unrecognised shape (e.g. dated IDs) — preserve old behaviour
  const major = Number(m[1]);
  const minor = m[2] === undefined ? 0 : Number(m[2]);
  if (major >= 5) return true;                 // Opus 5 / Sonnet 5 / Fable 5
  if (major === 4 && minor >= 7) return true;  // Opus 4.7 / 4.8
  return false;
}

/** 4.6 and older still accept the `temperature` sampling parameter. */
function anthropicAcceptsTemperature(anthropicModel: string): boolean {
  return !isAnthropicNextGen(anthropicModel);
}

// ============================
// Anthropic Direct API Call
// ============================

async function callAnthropicDirect(
  options: AICallOptions,
  apiKey: string,
): Promise<AIResult> {
  const startTime = Date.now();
  const timeoutMs = options.timeout_ms ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // Convert model ID: "anthropic/claude-sonnet-4.6" → "claude-sonnet-4-6"
    // Our model IDs use dots in versions (4.6) but Anthropic API uses hyphens (4-6)
    const anthropicModel = options.model
      .replace("anthropic/", "")
      .replace(/(\d+)\.(\d+)/g, "$1-$2");

    // Separate system message from conversation messages
    let systemPrompt: string | undefined;
    const messages: Array<{ role: string; content: any }> = [];

    for (const msg of options.messages) {
      if (msg.role === "system") {
        // Anthropic uses a separate system field, not a system message
        systemPrompt = typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content);
      } else {
        // Handle multimodal content (images)
        if (Array.isArray(msg.content)) {
          const anthropicContent: any[] = [];
          for (const part of msg.content) {
            if (part.type === "text") {
              anthropicContent.push({ type: "text", text: part.text });
            } else if (part.type === "image_url" && part.image_url?.url) {
              // Convert standard image format to Anthropic format
              const url = part.image_url.url;
              if (url.startsWith("data:")) {
                const match = url.match(/^data:(.*?);base64,(.*)$/);
                if (match) {
                  const mimeType = match[1];
                  // PDFs use "document" type, images use "image" type
                  if (mimeType === "application/pdf") {
                    anthropicContent.push({
                      type: "document",
                      source: {
                        type: "base64",
                        media_type: mimeType,
                        data: match[2],
                      },
                    });
                  } else {
                    anthropicContent.push({
                      type: "image",
                      source: {
                        type: "base64",
                        media_type: mimeType,
                        data: match[2],
                      },
                    });
                  }
                }
              }
            }
          }
          messages.push({ role: msg.role, content: anthropicContent });
        } else {
          messages.push({ role: msg.role, content: msg.content });
        }
      }
    }

    const body: any = {
      model: anthropicModel,
      max_tokens: options.max_tokens ?? 4096,
      messages,
    };

    if (systemPrompt) {
      body.system = systemPrompt;
    }

    // Anthropic removed the `temperature` sampling parameter on the 5-series
    // (and Opus 4.7+). Sending it returns HTTP 400:
    //   "`temperature` is deprecated for this model."
    if (options.temperature !== undefined && anthropicAcceptsTemperature(anthropicModel)) {
      body.temperature = options.temperature;
    }

    // The 5-series thinks by default. On long extractions that pushes latency
    // past caller timeouts (a 32k-token PDF extract exceeded 120s), so callers
    // that just need structured output can opt out.
    if (options.thinking === "disabled" && isAnthropicNextGen(anthropicModel)) {
      body.thinking = { type: "disabled" };
    }

    const response = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "x-api-key": apiKey,
        "Content-Type": "application/json",
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "Unknown error");
      const errorType = classifyError(response.status, errorBody, false);
      return {
        success: false,
        content: "",
        model: options.model,
        usage: null,
        error: `Anthropic HTTP ${response.status}: ${errorBody.substring(0, 500)}`,
        error_type: errorType,
        http_status: response.status,
        latency_ms: Date.now() - startTime,
        provider_route: "anthropic_direct",
      };
    }

    const data = await response.json();
    const content = data.content?.map((c: any) => c.text || "").join("") || "";
    const usage: TokenUsage | null = data.usage
      ? {
          prompt_tokens: data.usage.input_tokens ?? 0,
          completion_tokens: data.usage.output_tokens ?? 0,
          total_tokens: (data.usage.input_tokens ?? 0) + (data.usage.output_tokens ?? 0),
        }
      : null;

    if (!content) {
      return {
        success: false,
        content: "",
        model: options.model,
        usage,
        error: "Empty response content",
        error_type: "empty_response",
        http_status: 200,
        latency_ms: Date.now() - startTime,
        provider_route: "anthropic_direct",
      };
    }

    return {
      success: true,
      content,
      model: options.model,
      usage,
      error: null,
      error_type: "success",
      http_status: 200,
      latency_ms: Date.now() - startTime,
      provider_route: "anthropic_direct",
    };
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    const isTimeout = err instanceof DOMException && err.name === "AbortError";
    return {
      success: false,
      content: "",
      model: options.model,
      usage: null,
      error: isTimeout
        ? `Timeout after ${timeoutMs}ms`
        : `${err instanceof Error ? err.message : String(err)}`,
      error_type: isTimeout ? "timeout" : "unknown",
      http_status: null,
      latency_ms: Date.now() - startTime,
      provider_route: "anthropic_direct",
    };
  }
}

// ============================
// Google AI Direct API Call
// ============================

async function callGoogleAIDirect(
  options: AICallOptions,
  apiKey: string,
): Promise<AIResult> {
  const startTime = Date.now();
  const timeoutMs = options.timeout_ms ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // Convert model ID: "google/gemini-3.7-flash" → "gemini-3.7-flash"
    const geminiModel = options.model.replace("google/", "");
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${geminiModel}:generateContent?key=${apiKey}`;

    // Build Gemini request format
    let systemInstruction: any = undefined;
    const contents: any[] = [];

    for (const msg of options.messages) {
      if (msg.role === "system") {
        systemInstruction = {
          parts: [{ text: typeof msg.content === "string" ? msg.content : JSON.stringify(msg.content) }],
        };
      } else {
        const parts: any[] = [];

        if (Array.isArray(msg.content)) {
          for (const part of msg.content) {
            if (part.type === "text") {
              parts.push({ text: part.text });
            } else if (part.type === "image_url" && part.image_url?.url) {
              const imgUrl = part.image_url.url;
              if (imgUrl.startsWith("data:")) {
                const match = imgUrl.match(/^data:(.*?);base64,(.*)$/);
                if (match) {
                  parts.push({
                    inline_data: {
                      mime_type: match[1],
                      data: match[2],
                    },
                  });
                }
              }
            }
          }
        } else {
          parts.push({ text: msg.content as string });
        }

        contents.push({
          role: msg.role === "assistant" ? "model" : "user",
          parts,
        });
      }
    }

    const body: any = {
      contents,
      generationConfig: {
        maxOutputTokens: options.max_tokens ?? 4096,
        temperature: options.temperature ?? 0.3,
      },
    };

    if (systemInstruction) {
      body.systemInstruction = systemInstruction;
    }

    // Log content types for debugging multimodal requests
    const partTypes = contents.flatMap((c: any) => (c.parts || []).map((p: any) => p.text ? 'text' : p.inline_data ? `inline_data(${p.inline_data.mime_type})` : 'unknown'));
    console.log(`[Google AI] Request: model=${geminiModel}, parts=[${partTypes.join(', ')}], payload_size=${JSON.stringify(body).length} chars`);

    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "Unknown error");
      console.error(`[Google AI] Error response: status=${response.status}, body=${errorBody.substring(0, 1000)}`);
      const errorType = classifyError(response.status, errorBody, false);
      return {
        success: false,
        content: "",
        model: options.model,
        usage: null,
        error: `Google AI HTTP ${response.status}: ${errorBody.substring(0, 500)}`,
        error_type: errorType,
        http_status: response.status,
        latency_ms: Date.now() - startTime,
        provider_route: "google_ai",
      };
    }

    const data = await response.json();
    const content = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const usageMeta = data.usageMetadata || {};
    const usage: TokenUsage = {
      prompt_tokens: usageMeta.promptTokenCount || 0,
      completion_tokens: usageMeta.candidatesTokenCount || 0,
      total_tokens: (usageMeta.promptTokenCount || 0) + (usageMeta.candidatesTokenCount || 0),
    };

    if (!content) {
      return {
        success: false,
        content: "",
        model: options.model,
        usage,
        error: "Empty response content",
        error_type: "empty_response",
        http_status: 200,
        latency_ms: Date.now() - startTime,
        provider_route: "google_ai",
      };
    }

    return {
      success: true,
      content,
      model: options.model,
      usage,
      error: null,
      error_type: "success",
      http_status: 200,
      latency_ms: Date.now() - startTime,
      provider_route: "google_ai",
    };
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    const isTimeout = err instanceof DOMException && err.name === "AbortError";
    return {
      success: false,
      content: "",
      model: options.model,
      usage: null,
      error: isTimeout
        ? `Timeout after ${timeoutMs}ms`
        : `${err instanceof Error ? err.message : String(err)}`,
      error_type: isTimeout ? "timeout" : "unknown",
      http_status: null,
      latency_ms: Date.now() - startTime,
      provider_route: "google_ai",
    };
  }
}

// ============================
// OpenAI Direct API Call
// ============================

async function callOpenAIDirect(
  options: AICallOptions,
  apiKey: string,
): Promise<AIResult> {
  const startTime = Date.now();
  const timeoutMs = options.timeout_ms ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    // Convert model ID: "openai/gpt-4o" → "gpt-4o"
    const openaiModel = options.model.replace("openai/", "");

    // Detect if this is a GPT-5+ or reasoning model that requires max_output_tokens
    const isNewModel = openaiModel.startsWith("gpt-5") || openaiModel.startsWith("o1") || openaiModel.startsWith("o3") || openaiModel.startsWith("o4");

    // Build messages array (OpenAI Chat Completions format)
    const messages: Array<{ role: string; content: any }> = [];

    for (const msg of options.messages) {
      if (Array.isArray(msg.content)) {
        // Handle multimodal content (images) — standard OpenAI vision format
        const openaiContent: any[] = [];
        for (const part of msg.content) {
          if (part.type === "text") {
            openaiContent.push({ type: "text", text: part.text });
          } else if (part.type === "image_url" && part.image_url?.url) {
            openaiContent.push({
              type: "image_url",
              image_url: { url: part.image_url.url },
            });
          }
        }
        messages.push({ role: msg.role, content: openaiContent });
      } else {
        messages.push({ role: msg.role, content: msg.content });
      }
    }

    const maxTokens = options.max_tokens ?? 4096;
    const body: any = {
      model: openaiModel,
      messages,
    };

    // Chat Completions API parameter names differ by model:
    // - GPT-5+ / reasoning models: max_completion_tokens (NOT max_output_tokens, NOT max_tokens)
    // - Older models (gpt-4o etc.): max_tokens
    if (isNewModel) {
      body.max_completion_tokens = maxTokens;
    } else {
      body.max_tokens = maxTokens;
    }

    // GPT-5+ and reasoning models do NOT support temperature parameter
    // Only the default (1) is accepted; sending any other value causes an error
    if (!isNewModel && options.temperature !== undefined) {
      body.temperature = options.temperature;
    }

    // Enable JSON mode for OpenAI models when the system prompt asks for JSON
    const systemMsg = options.messages.find(m => m.role === "system");
    const systemText = typeof systemMsg?.content === "string" ? systemMsg.content : "";
    if (systemText.toLowerCase().includes("json") || systemText.includes("Return ONLY")) {
      body.response_format = { type: "json_object" };
    }

    console.log(`[OpenAI Direct] Sending to /v1/chat/completions: model=${openaiModel}, messages=${messages.length}, isNewModel=${isNewModel}, max_completion_tokens=${body.max_completion_tokens || 'N/A'}, max_tokens=${body.max_tokens || 'N/A'}, temp=${body.temperature ?? 'omitted'}`);

    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);
    console.log(`[OpenAI Direct] Response status: ${response.status} ${response.statusText}`);

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "Unknown error");
      console.error(`[OpenAI Direct] Error body: ${errorBody.substring(0, 1000)}`);
      const errorType = classifyError(response.status, errorBody, false);
      return {
        success: false,
        content: "",
        model: options.model,
        usage: null,
        error: `OpenAI HTTP ${response.status}: ${errorBody.substring(0, 500)}`,
        error_type: errorType,
        http_status: response.status,
        latency_ms: Date.now() - startTime,
        provider_route: "openai_direct",
      };
    }

    const data = await response.json();
    const finishReason = data.choices?.[0]?.finish_reason || "unknown";
    const refusal = data.choices?.[0]?.message?.refusal || null;
    console.log(`[OpenAI Direct] Success response: choices=${data.choices?.length}, model=${data.model}, content_len=${data.choices?.[0]?.message?.content?.length || 0}, finish_reason=${finishReason}, refusal=${refusal}`);
    const content = data.choices?.[0]?.message?.content || "";
    // GPT-5+ may return output_tokens instead of completion_tokens
    const usage: TokenUsage | null = data.usage
      ? {
          prompt_tokens: data.usage.prompt_tokens ?? data.usage.input_tokens ?? 0,
          completion_tokens: data.usage.completion_tokens ?? data.usage.output_tokens ?? 0,
          total_tokens: data.usage.total_tokens ?? 0,
        }
      : null;

    if (!content) {
      console.error(`[OpenAI Direct] EMPTY CONTENT DEBUG: finish_reason=${finishReason}, refusal=${refusal}, choices_raw=${JSON.stringify(data.choices?.[0] || {}).substring(0, 500)}, usage=${JSON.stringify(data.usage)}`);
      return {
        success: false,
        content: "",
        model: options.model,
        usage,
        error: `Empty response content (finish_reason=${finishReason}, refusal=${refusal || 'none'})`,
        error_type: "empty_response",
        http_status: 200,
        latency_ms: Date.now() - startTime,
        provider_route: "openai_direct",
      };
    }

    return {
      success: true,
      content,
      model: options.model,
      usage,
      error: null,
      error_type: "success",
      http_status: 200,
      latency_ms: Date.now() - startTime,
      provider_route: "openai_direct",
    };
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    const isTimeout = err instanceof DOMException && err.name === "AbortError";
    return {
      success: false,
      content: "",
      model: options.model,
      usage: null,
      error: isTimeout
        ? `Timeout after ${timeoutMs}ms`
        : `${err instanceof Error ? err.message : String(err)}`,
      error_type: isTimeout ? "timeout" : "unknown",
      http_status: null,
      latency_ms: Date.now() - startTime,
      provider_route: "openai_direct",
    };
  }
}

// ============================
// OpenAI Responses API (for gpt-5.2-pro and future -pro models)
// Uses /v1/responses instead of /v1/chat/completions
// ============================

/**
 * Check if an OpenAI model requires the Responses API.
 * Models like gpt-5.2-pro use /v1/responses, not /v1/chat/completions.
 */
function needsResponsesAPI(model: string): boolean {
  const stripped = model.replace("openai/", "");
  // gpt-5.2-pro, gpt-5-pro, etc. — any model ending in "-pro"
  return stripped.endsWith("-pro");
}

async function callOpenAIResponsesAPI(
  options: AICallOptions,
  apiKey: string,
): Promise<AIResult> {
  const startTime = Date.now();
  const timeoutMs = options.timeout_ms ?? DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const openaiModel = options.model.replace("openai/", "");

    // Split system message → top-level "instructions"
    // User/assistant messages → "input" array
    let instructions: string | undefined;
    const inputMessages: any[] = [];

    for (const msg of options.messages) {
      if (msg.role === "system") {
        instructions = typeof msg.content === "string"
          ? msg.content
          : JSON.stringify(msg.content);
      } else if (msg.role === "user") {
        if (Array.isArray(msg.content)) {
          const contentParts: any[] = [];
          for (const part of msg.content) {
            if (part.type === "text") {
              contentParts.push({ type: "input_text", text: part.text });
            } else if (part.type === "image_url" && part.image_url?.url) {
              contentParts.push({
                type: "input_image",
                image_url: part.image_url.url,
              });
            }
          }
          inputMessages.push({ role: "user", content: contentParts });
        } else {
          inputMessages.push({ role: "user", content: msg.content });
        }
      } else if (msg.role === "assistant") {
        if (Array.isArray(msg.content)) {
          const contentParts: any[] = [];
          for (const part of msg.content) {
            if (part.type === "text") {
              contentParts.push({ type: "output_text", text: part.text });
            }
          }
          inputMessages.push({ role: "assistant", content: contentParts });
        } else {
          inputMessages.push({
            role: "assistant",
            content: [{ type: "output_text", text: msg.content }],
          });
        }
      }
    }

    // Build request body
    const body: any = {
      model: openaiModel,
      max_output_tokens: options.max_tokens ?? 4096,
    };

    if (instructions) {
      body.instructions = instructions;
    }

    // Simple single user message → input as string; otherwise input as array
    if (inputMessages.length === 1 && inputMessages[0].role === "user" && typeof inputMessages[0].content === "string") {
      body.input = inputMessages[0].content;
    } else {
      body.input = inputMessages;
    }

    // GPT-5+ pro models do NOT support temperature parameter — omit it
    // Only the default (1) is accepted by OpenAI reasoning models

    console.log(`[AI Router] ${options.model} → OpenAI Responses API (/v1/responses)`);

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errorBody = await response.text().catch(() => "Unknown error");
      const errorType = classifyError(response.status, errorBody, false);
      return {
        success: false,
        content: "",
        model: options.model,
        usage: null,
        error: `OpenAI Responses HTTP ${response.status}: ${errorBody.substring(0, 500)}`,
        error_type: errorType,
        http_status: response.status,
        latency_ms: Date.now() - startTime,
        provider_route: "openai_responses",
      };
    }

    const data = await response.json();

    // Extract text from Responses API output
    // output[] contains multiple blocks: "reasoning" (thinking) and "message" (actual response)
    // We need the "message" type block, NOT output[0] which is often the reasoning block
    const messageBlock = data.output?.find((o: any) => o.type === "message");
    const content = messageBlock?.content?.[0]?.text
      || data.output_text  // fallback: convenience field (may not exist for reasoning models)
      || "";

    // Map usage: Responses API uses input_tokens/output_tokens
    const usage: TokenUsage | null = data.usage
      ? {
          prompt_tokens: data.usage.input_tokens ?? 0,
          completion_tokens: data.usage.output_tokens ?? 0,
          total_tokens: data.usage.total_tokens ?? 0,
        }
      : null;

    if (!content) {
      return {
        success: false,
        content: "",
        model: options.model,
        usage,
        error: "Empty response content",
        error_type: "empty_response",
        http_status: 200,
        latency_ms: Date.now() - startTime,
        provider_route: "openai_responses",
      };
    }

    return {
      success: true,
      content,
      model: options.model,
      usage,
      error: null,
      error_type: "success",
      http_status: 200,
      latency_ms: Date.now() - startTime,
      provider_route: "openai_responses",
    };
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    const isTimeout = err instanceof DOMException && err.name === "AbortError";
    return {
      success: false,
      content: "",
      model: options.model,
      usage: null,
      error: isTimeout
        ? `Timeout after ${timeoutMs}ms`
        : `${err instanceof Error ? err.message : String(err)}`,
      error_type: isTimeout ? "timeout" : "unknown",
      http_status: null,
      latency_ms: Date.now() - startTime,
      provider_route: "openai_responses",
    };
  }
}

// ============================
// Direct Provider Router — Main Entry Point
// Routes to the correct provider API based on model prefix.
// Requires user to have direct API keys configured.
// ============================

/**
 * Call AI model with direct provider routing.
 *
 * Routing:
 * 1. anthropic/* → Anthropic Direct API
 * 2. google/* → Google AI Direct API
 * 3. openai/* → OpenAI Direct API
 *
 * Pass `user_id` in options to enable DB key lookup.
 * Pass `api_key` to override DB lookup with a specific key.
 */
/**
 * Retryable failures: transient upstream problems that a second attempt can
 * plausibly clear. A real 502 from api.anthropic.com killed a report extraction
 * outright because nothing here retried.
 *
 * Deliberately NOT retried:
 *  - auth_error / model_not_found / json_parse_error — deterministic, a retry
 *    just burns the budget and hits the same wall.
 *  - timeout — the attempt already consumed its share of the deadline.
 */
function isRetryableError(errorType: ErrorType): boolean {
  return errorType === "rate_limit" || errorType === "server_error";
}

/**
 * Dispatch to a provider with bounded, deadline-aware retries.
 *
 * `timeout_ms` is treated as a TOTAL budget across attempts, not per attempt.
 * That matters: Supabase kills an Edge Function worker at its wall-clock limit
 * (150s Free / 400s Pro), and a worker killed mid-flight never writes a status,
 * stranding the record in `processing`. Retrying must never extend total time
 * beyond what the caller already budgeted for.
 */
export async function callOpenRouter(
  options: AICallOptions,
): Promise<AIResult> {
  const totalBudgetMs = options.timeout_ms ?? DEFAULT_TIMEOUT_MS;
  const maxAttempts = Math.max(1, options.max_attempts ?? 3);
  const deadline = Date.now() + totalBudgetMs;

  let last: AIResult | null = null;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    const remaining = deadline - Date.now();
    // Under a second left is not enough for a useful attempt.
    if (remaining < 1_000) break;

    last = await dispatchOnce({ ...options, timeout_ms: remaining });

    if (last.success) return last;
    if (!isRetryableError(last.error_type)) return last;
    if (attempt === maxAttempts) break;

    // Exponential backoff with jitter, but never sleep past the deadline.
    const backoff = Math.min(4_000, 500 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 250);
    if (Date.now() + backoff >= deadline) break;

    // Don't start an attempt that cannot plausibly finish. The next call needs
    // roughly what the last one did, so retrying a 100s failure with 20s left
    // only burns the remainder and replaces an informative 502 with a timeout.
    const needed = Math.max(1_000, last.latency_ms);
    if (deadline - Date.now() - backoff < needed) {
      console.warn(
        `[AI Router] ${options.model} not retrying — ${deadline - Date.now()}ms left, ` +
          `last attempt needed ${last.latency_ms}ms.`
      );
      break;
    }

    console.warn(
      `[AI Router] ${options.model} attempt ${attempt}/${maxAttempts} failed ` +
        `(${last.error_type}, HTTP ${last.http_status ?? "?"}). Retrying in ${backoff}ms.`
    );
    await new Promise((r) => setTimeout(r, backoff));
  }

  return last ?? {
    success: false, content: "", model: options.model, usage: null,
    error: `No attempt made — timeout budget (${totalBudgetMs}ms) already exhausted.`,
    error_type: "timeout", http_status: null, latency_ms: 0,
    provider_route: "unknown",
  };
}

async function dispatchOnce(
  options: AICallOptions,
): Promise<AIResult> {
  const model = options.model;
  const userId = options.user_id;
  const startTime = Date.now();

  // --- Anthropic models ---
  if (model.startsWith("anthropic/")) {
    const dbKey = userId ? await getUserDirectKey("anthropic", userId) : null;
    const envKey = Deno.env.get("ANTHROPIC_API_KEY") || null;
    const directKey = options.api_key || dbKey || envKey;
    console.log(`[AI Router] Anthropic key resolution: user_id=${userId?.substring(0, 8) || 'none'}, api_key_override=${!!options.api_key}, db_key=${!!dbKey}, env_key=${!!envKey}, resolved=${!!directKey}`);
    if (directKey) {
      console.log(`[AI Router] ${model} → Anthropic Direct API (key_prefix=${directKey.substring(0, 10)})`);
      return callAnthropicDirect(options, directKey);
    }
    console.error(`[AI Router] FAILED: No Anthropic API key found for user ${userId?.substring(0, 8) || 'anonymous'}. Check user_api_keys table and ANTHROPIC_API_KEY env var.`);
    return {
      success: false, content: "", model, usage: null,
      error: "No Anthropic API key configured. Add one in Settings → API Keys.",
      error_type: "auth_error", http_status: null, latency_ms: Date.now() - startTime,
      provider_route: "anthropic_direct",
    };
  }

  // --- Google models ---
  if (model.startsWith("google/")) {
    const directKey = options.api_key || (userId ? await getUserDirectKey("google_ai", userId) : null)
      || Deno.env.get("GOOGLE_AI_KEY") || null;
    if (directKey) {
      console.log(`[AI Router] ${model} → Google AI Direct API`);
      return callGoogleAIDirect(options, directKey);
    }
    return {
      success: false, content: "", model, usage: null,
      error: "No Google AI API key configured. Add one in Settings → API Keys.",
      error_type: "auth_error", http_status: null, latency_ms: Date.now() - startTime,
      provider_route: "google_ai",
    };
  }

  // --- OpenAI models ---
  if (model.startsWith("openai/")) {
    const directKey = options.api_key || (userId ? await getUserDirectKey("openai", userId) : null)
      || Deno.env.get("OPENAI_API_KEY") || null;
    console.log(`[AI Router] OpenAI key lookup: user_id=${userId?.substring(0, 8) || 'none'}, key_found=${!!directKey}, key_prefix=${directKey?.substring(0, 10) || 'none'}, key_len=${directKey?.length || 0}`);
    if (directKey) {
      // Route to Responses API for -pro models (e.g. gpt-5.2-pro)
      if (needsResponsesAPI(model)) {
        console.log(`[AI Router] ${model} → OpenAI Responses API (needsResponsesAPI=true)`);
        return callOpenAIResponsesAPI(options, directKey);
      }
      console.log(`[AI Router] ${model} → OpenAI Direct API (Chat Completions)`);
      return callOpenAIDirect(options, directKey);
    }
    return {
      success: false, content: "", model, usage: null,
      error: "No OpenAI API key configured. Add one in Settings → API Keys.",
      error_type: "auth_error", http_status: null, latency_ms: Date.now() - startTime,
      provider_route: "openai_direct",
    };
  }

  // --- Unknown provider ---
  return {
    success: false, content: "", model, usage: null,
    error: `Unknown model provider: ${model}. Supported prefixes: anthropic/, google/, openai/`,
    error_type: "model_not_found", http_status: null, latency_ms: Date.now() - startTime,
    provider_route: "unknown",
  };
}
