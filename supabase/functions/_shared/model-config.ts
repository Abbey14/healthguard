// ============================
// Shared AI Model Configuration
// Central place for all model IDs used across edge functions
// ============================

/**
 * VISION_MODEL — For all image/vision tasks (photo classification, OCR extraction).
 * Gemini 3 Flash: fast, cheap, excellent multimodal vision — 3x faster than 2.5 with better accuracy.
 */
export const VISION_MODEL = "google/gemini-3-flash-preview";

/**
 * TEXT_MODEL — For text-only tasks (diary extraction, consensus building, etc.).
 * Claude Sonnet 4.6: latest release, upgraded reasoning + speed, reliable JSON output.
 */
export const TEXT_MODEL = "anthropic/claude-sonnet-4.6";

/**
 * DOCUMENT_MODEL — For document-heavy tasks (PDF extraction, medical reports with 50+ tests).
 * Gemini 3 Pro: #1 on LMArena, large context, best multimodal understanding.
 */
export const DOCUMENT_MODEL = "google/gemini-3-pro-preview";

/**
 * REASONING_MODEL — For complex medical reasoning (diagnosis, audit, specialist analysis).
 * Claude Opus 4.6: highest quality reasoning, best for agentic medical workflows.
 */
export const REASONING_MODEL = "anthropic/claude-opus-4.6";

/**
 * WEB_EXTRACTION_MODEL — For extracting data from web page text content.
 * Gemini 3 Flash: fast, cheap, near-Pro-level reasoning for structured extraction.
 */
export const WEB_EXTRACTION_MODEL = "google/gemini-3-flash-preview";

/**
 * FAST_MODEL — For high-volume, cost-sensitive tasks (checklists, pattern learning).
 * Gemini 3 Flash: $0.50/M input, near-Pro reasoning at Flash speed.
 */
export const FAST_MODEL = "google/gemini-3-flash-preview";

// Cost per million tokens (input, output) for quick reference
export const MODEL_COSTS: Record<string, { input: number; output: number }> = {
  [VISION_MODEL]: { input: 0.50, output: 3.0 },
  [TEXT_MODEL]: { input: 3.0, output: 15.0 },
  [DOCUMENT_MODEL]: { input: 2.0, output: 12.0 },
  [REASONING_MODEL]: { input: 5.0, output: 25.0 },
  [WEB_EXTRACTION_MODEL]: { input: 0.50, output: 3.0 },
  [FAST_MODEL]: { input: 0.50, output: 3.0 },
  // Legacy models (for cost tracking of past usage)
  "google/gemini-2.5-flash": { input: 0.15, output: 0.60 },
  "anthropic/claude-sonnet-4": { input: 3.0, output: 15.0 },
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
