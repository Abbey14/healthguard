// ============================
// OpenRouter API Wrapper
// ============================

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY");
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const DEFAULT_TIMEOUT_MS = 55_000; // 55 seconds per model call

export interface OpenRouterMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface OpenRouterOptions {
  model: string;
  messages: OpenRouterMessage[];
  temperature?: number;
  max_tokens?: number;
  timeout_ms?: number;
  api_key?: string; // Optional override — uses env var if not provided
}

export interface OpenRouterUsage {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
}

export interface OpenRouterResult {
  success: boolean;
  content: string;
  model: string;
  usage: OpenRouterUsage | null;
  error: string | null;
  error_type: ErrorType;
  http_status: number | null;
  latency_ms: number;
}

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

// Cost per million tokens (input, output) for each model — updated Feb 2026
export const MODEL_COSTS: Record<string, { input: number; output: number }> = {
  // Anthropic
  "anthropic/claude-opus-4.6":     { input: 5.0,   output: 25.0 },
  "anthropic/claude-sonnet-4.6":   { input: 3.0,   output: 15.0 },
  "anthropic/claude-sonnet-4.5":   { input: 3.0,   output: 15.0 },  // Legacy
  "anthropic/claude-haiku-4.5":    { input: 1.0,   output: 5.0 },
  "anthropic/claude-sonnet-4":     { input: 3.0,   output: 15.0 },
  "anthropic/claude-opus-4.5":     { input: 5.0,   output: 25.0 },
  "anthropic/claude-opus-4":       { input: 15.0,  output: 75.0 },
  // OpenAI
  "openai/gpt-5.2":               { input: 1.75,  output: 14.0 },
  "openai/gpt-5":                  { input: 1.25,  output: 10.0 },
  "openai/o3":                     { input: 2.0,   output: 8.0 },
  "openai/o4-mini":                { input: 1.10,  output: 4.40 },
  "openai/gpt-4o":                 { input: 2.50,  output: 10.0 },
  // Google
  "google/gemini-3-pro-preview":   { input: 2.0,   output: 12.0 },
  "google/gemini-3-flash-preview": { input: 0.50,  output: 3.0 },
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
  usage: OpenRouterUsage | null,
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
    result: OpenRouterResult;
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

/**
 * Call OpenRouter — single attempt.
 */
export async function callOpenRouter(
  options: OpenRouterOptions,
): Promise<OpenRouterResult> {
  const startTime = Date.now();
  const timeoutMs = options.timeout_ms ?? DEFAULT_TIMEOUT_MS;

  const apiKey = options.api_key || OPENROUTER_API_KEY;

  if (!apiKey) {
    return {
      success: false,
      content: "",
      model: options.model,
      usage: null,
      error: "OPENROUTER_API_KEY not configured",
      error_type: "auth_error",
      http_status: null,
      latency_ms: Date.now() - startTime,
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const modelParams = getModelSpecificParams(options.model);

    const response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer": "https://healthguard.app",
        "X-Title": "HealthGuard Diagnostic Engine",
      },
      body: JSON.stringify({
        model: options.model,
        messages: options.messages,
        temperature: options.temperature ?? 0.3,
        max_tokens: options.max_tokens ?? 4096,
        ...modelParams,
      }),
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
        error: `HTTP ${response.status}: ${errorBody.substring(0, 500)}`,
        error_type: errorType,
        http_status: response.status,
        latency_ms: Date.now() - startTime,
      };
    }

    const data = await response.json();

    const content = data?.choices?.[0]?.message?.content ?? "";
    const usage: OpenRouterUsage | null = data?.usage
      ? {
          prompt_tokens: data.usage.prompt_tokens ?? 0,
          completion_tokens: data.usage.completion_tokens ?? 0,
          total_tokens: data.usage.total_tokens ?? 0,
        }
      : null;

    if (!content) {
      return {
        success: false,
        content: "",
        model: data?.model ?? options.model,
        usage,
        error: "Empty response content",
        error_type: "empty_response",
        http_status: 200,
        latency_ms: Date.now() - startTime,
      };
    }

    return {
      success: true,
      content,
      model: data?.model ?? options.model,
      usage,
      error: null,
      error_type: "success",
      http_status: 200,
      latency_ms: Date.now() - startTime,
    };
  } catch (err: unknown) {
    clearTimeout(timeoutId);
    const isTimeout =
      err instanceof DOMException && err.name === "AbortError";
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
    };
  }
}
