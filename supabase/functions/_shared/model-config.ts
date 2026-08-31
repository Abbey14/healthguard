// ============================
// Shared AI Model Configuration
// Central place for all model IDs used across edge functions
// ============================

/**
 * VISION_MODEL — For all image/vision tasks (photo classification, OCR extraction).
 * Gemini 3.7 Flash (GA, Aug 2026): multimodal — text, image, video, audio, PDF.
 */
export const VISION_MODEL = "google/gemini-3.7-flash";

/**
 * TEXT_MODEL — For text-only tasks (diary extraction, consensus building, etc.).
 * Claude Sonnet 5: latest Sonnet, stronger reasoning + speed, reliable JSON output.
 * NOTE: the 5-series rejects the `temperature` parameter — openrouter.ts strips it.
 */
export const TEXT_MODEL = "anthropic/claude-sonnet-5";

/**
 * DOCUMENT_MODEL — For document-heavy tasks (PDF extraction, medical reports with 50+ tests).
 * Gemini 3.1 Pro: successor to 3 Pro at same pricing, improved reasoning + multimodal understanding.
 */
export const DOCUMENT_MODEL = "google/gemini-3.1-pro-preview";

/**
 * REASONING_MODEL — For complex medical reasoning (diagnosis, audit, specialist analysis).
 * Gemini 3.1 Pro: switched from Opus due to Anthropic API timeouts from edge functions.
 */
export const REASONING_MODEL = "google/gemini-3.1-pro-preview";

/**
 * WEB_EXTRACTION_MODEL — For extracting data from web page text content.
 * Gemini 3.7 Flash: fast, near-Pro-level reasoning for structured extraction.
 */
export const WEB_EXTRACTION_MODEL = "google/gemini-3.7-flash";

/**
 * FAST_MODEL — For high-volume, cost-sensitive tasks (checklists, pattern learning).
 * Gemini 3.7 Flash: free until 2026-12-31, then $1.50/M in / $7.50/M out.
 */
export const FAST_MODEL = "google/gemini-3.7-flash";

/**
 * SCREENING_MODEL — For complex multi-factor clinical screening recommendations.
 * GPT-5.6 Sol: OpenAI flagship reasoning model, excellent clinical judgment.
 * Routes via /v1/chat/completions (only "-pro" suffixed models use /v1/responses).
 */
export const SCREENING_MODEL = "openai/gpt-5.6-sol";

// Cost per million tokens (input, output) for quick reference
export const MODEL_COSTS: Record<string, { input: number; output: number }> = {
  [VISION_MODEL]: { input: 1.50, output: 7.50 },  // free until 2026-12-31, then this rate
  [TEXT_MODEL]: { input: 2.0, output: 10.0 },
  [DOCUMENT_MODEL]: { input: 2.0, output: 12.0 },
  [REASONING_MODEL]: { input: 5.0, output: 25.0 },
  [WEB_EXTRACTION_MODEL]: { input: 1.50, output: 7.50 },
  [FAST_MODEL]: { input: 1.50, output: 7.50 },
  // Anthropic models
  "anthropic/claude-opus-5": { input: 5.0, output: 25.0 },
  // OpenAI models
  "openai/gpt-5.6-sol": { input: 4.0, output: 20.0 },
  "openai/gpt-5.2-pro": { input: 21.0, output: 168.0 },
  "openai/gpt-5.2": { input: 1.75, output: 14.0 },
  "openai/gpt-4o": { input: 2.5, output: 10.0 },
  "openai/gpt-4o-mini": { input: 0.15, output: 0.60 },
  "openai/gpt-4.1": { input: 2.0, output: 8.0 },
  "openai/gpt-4.1-mini": { input: 0.40, output: 1.60 },
  "openai/gpt-4.1-nano": { input: 0.10, output: 0.40 },
  "openai/o1": { input: 15.0, output: 60.0 },
  "openai/o1-mini": { input: 1.10, output: 4.40 },
  "openai/o3-mini": { input: 1.10, output: 4.40 },
  // Legacy models (for cost tracking of past usage)
  "google/gemini-3-flash-preview": { input: 0.50, output: 3.0 },
  "google/gemini-2.5-flash": { input: 0.15, output: 0.60 },
  "anthropic/claude-sonnet-4": { input: 3.0, output: 15.0 },
  "anthropic/claude-sonnet-4.6": { input: 3.0, output: 15.0 },
  "anthropic/claude-opus-4.6": { input: 5.0, output: 25.0 },
};

/**
 * Get cost rates for a given model ID.
 * Returns { input, output } in USD per million tokens.
 */
export function getModelCost(modelId: string): { input: number; output: number } {
  return MODEL_COSTS[modelId] ?? { input: 1.0, output: 5.0 };
}

/**
 * Estimate cost in USD from token usage and model ID.
 */
export function estimateModelCost(
  modelId: string,
  usage: { prompt_tokens?: number; completion_tokens?: number } | null,
): number {
  if (!usage) return 0;
  const costs = getModelCost(modelId);
  const inputCost = ((usage.prompt_tokens || 0) / 1_000_000) * costs.input;
  const outputCost = ((usage.completion_tokens || 0) / 1_000_000) * costs.output;
  return Math.round((inputCost + outputCost) * 1_000_000) / 1_000_000;
}
