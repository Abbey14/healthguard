// ============================
// Multi-Model Voting Engine
// with Concurrency Control
// ============================

import {
  callOpenRouter,
  estimateCost,
  getModelJsonInstruction,
  type AIResult,
  type TokenUsage,
  type ErrorType,
} from "./openrouter.ts";
import { extractJSON } from "./json-parser.ts";

// --- Verified model IDs (Aug 2026) — top-tier reasoning from each provider ---
export const VOTING_MODELS = [
  "google/gemini-3.1-pro-preview",
  "openai/gpt-5.6-sol",
  "google/gemini-3.1-pro-preview",
] as const;

// --- Budget voting fallback (cheaper alternative for non-critical consensus) ---
export const BUDGET_VOTING_MODELS = [
  "google/gemini-3.7-flash",
  "openai/o4-mini",
  "google/gemini-3.7-flash",
] as const;

export type VotingModelId = (typeof VOTING_MODELS)[number];

// --- Types ---

export interface ModelResponse<T> {
  model_id: string;
  success: boolean;
  raw_content: string;
  parsed: T | null;
  error: string | null;
  error_type: ErrorType;
  latency_ms: number;
  usage: TokenUsage | null;
  cost_estimate: number;
  was_retried: boolean;
  concurrency_at_time: number;
}

export interface VotingRound<T> {
  consensus: T | null;
  individual_responses: ModelResponse<T>[];
  successful_count: number;
  total_count: number;
  agreement_level: "unanimous" | "majority" | "single" | "none";
  total_cost: number;
  total_latency_ms: number;
}

// ============================
// Concurrency Queue
// ============================

class ConcurrencyQueue {
  private running = 0;
  private maxConcurrent: number;
  private delayMs: number;
  private queue: Array<{
    task: () => Promise<unknown>;
    resolve: (value: unknown) => void;
    reject: (reason: unknown) => void;
  }> = [];

  constructor(maxConcurrent = 3, delayMs = 500) {
    this.maxConcurrent = maxConcurrent;
    this.delayMs = delayMs;
  }

  get currentRunning(): number {
    return this.running;
  }

  reduceConcurrency(newMax: number): void {
    this.maxConcurrent = Math.max(1, newMax);
    console.warn(`[ConcurrencyQueue] Reduced concurrency to ${this.maxConcurrent}`);
  }

  setDelay(ms: number): void {
    this.delayMs = ms;
  }

  async add<T>(task: () => Promise<T>): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.queue.push({
        task: task as () => Promise<unknown>,
        resolve: resolve as (value: unknown) => void,
        reject,
      });
      this.processQueue();
    });
  }

  private async processQueue(): Promise<void> {
    if (this.running >= this.maxConcurrent || this.queue.length === 0) return;

    const item = this.queue.shift()!;
    this.running++;

    // Stagger launches to avoid burst
    if (this.delayMs > 0 && this.running > 1) {
      await new Promise((r) => setTimeout(r, this.delayMs));
    }

    try {
      const result = await item.task();
      item.resolve(result);
    } catch (e) {
      item.reject(e);
    } finally {
      this.running--;
      // Process next item in queue
      this.processQueue();
    }
  }
}

// Singleton queue shared across all voting rounds within a single function invocation
let globalQueue: ConcurrencyQueue | null = null;

function getQueue(): ConcurrencyQueue {
  if (!globalQueue) {
    // Start with 3 concurrent, 400ms delay between launches
    globalQueue = new ConcurrencyQueue(3, 400);
  }
  return globalQueue;
}

// ============================
// Voting Round
// ============================

/**
 * Run a voting round: send the same prompt to multiple models with
 * controlled concurrency, parse each response, and build consensus.
 *
 * Uses a shared ConcurrencyQueue to limit total concurrent AI API calls
 * across all specialists (max 3 at a time with staggered starts).
 */
export async function runVotingRound<T>(
  systemPrompt: string,
  userPrompt: string,
  parseResponse: (raw: string) => T | null,
  buildConsensus: (responses: T[], modelIds: string[]) => T,
  options?: {
    temperature?: number;
    max_tokens?: number;
    timeout_ms?: number;
    models?: string[];
    user_id?: string;
  },
): Promise<VotingRound<T>> {
  const startTime = Date.now();
  const models = options?.models ?? [...VOTING_MODELS];
  const queue = getQueue();

  // Fire all models through the concurrency queue
  const promises = models.map((model) => {
    // Inject model-specific JSON instruction into system prompt
    const jsonInstruction = getModelJsonInstruction(model);
    const augmentedSystemPrompt = `${jsonInstruction}\n\n${systemPrompt}`;
    const concurrencySnapshot = queue.currentRunning;

    return queue.add<{ result: AIResult; concurrency: number }>(async () => {
      const result = await callOpenRouter({
        model,
        messages: [
          { role: "system", content: augmentedSystemPrompt },
          { role: "user", content: userPrompt },
        ],
        temperature: options?.temperature ?? 0.3,
        max_tokens: options?.max_tokens ?? 4096,
        timeout_ms: options?.timeout_ms ?? 30_000,
        user_id: options?.user_id,
      });

      // If rate limited, reduce queue concurrency and retry once
      if (result.error_type === "rate_limit") {
        console.warn(`[voting-engine] Rate limited on ${model}, reducing concurrency`);
        queue.reduceConcurrency(2);
        queue.setDelay(2000);
        // Wait before retry
        await new Promise((r) => setTimeout(r, 3000));
        const retry = await callOpenRouter({
          model,
          messages: [
            { role: "system", content: augmentedSystemPrompt },
            { role: "user", content: userPrompt },
          ],
          temperature: options?.temperature ?? 0.3,
          max_tokens: options?.max_tokens ?? 4096,
          timeout_ms: options?.timeout_ms ?? 30_000,
          user_id: options?.user_id,
        });
        return { result: retry, concurrency: concurrencySnapshot };
      }

      return { result, concurrency: concurrencySnapshot };
    });
  });

  const settled = await Promise.allSettled(promises);

  // Process results
  const individualResponses: ModelResponse<T>[] = settled.map(
    (result, idx) => {
      const modelId = models[idx];

      if (result.status === "rejected") {
        return {
          model_id: modelId,
          success: false,
          raw_content: "",
          parsed: null,
          error: `Promise rejected: ${result.reason}`,
          error_type: "unknown" as ErrorType,
          latency_ms: 0,
          usage: null,
          cost_estimate: 0,
          was_retried: false,
          concurrency_at_time: 0,
        };
      }

      const { result: res, concurrency } = result.value;
      const wasRetried = res.error_type === "rate_limit"; // if still rate_limit after retry

      if (!res.success) {
        return {
          model_id: modelId,
          success: false,
          raw_content: res.content,
          parsed: null,
          error: res.error,
          error_type: res.error_type,
          latency_ms: res.latency_ms,
          usage: res.usage,
          cost_estimate: 0,
          was_retried: wasRetried,
          concurrency_at_time: concurrency,
        };
      }

      // Try to parse
      const parsed = parseResponse(res.content);
      const cost = estimateCost(modelId, res.usage);

      return {
        model_id: modelId,
        success: parsed !== null,
        raw_content: res.content,
        parsed,
        error: parsed === null ? "Failed to parse response JSON" : null,
        error_type: parsed === null ? ("json_parse_error" as ErrorType) : ("success" as ErrorType),
        latency_ms: res.latency_ms,
        usage: res.usage,
        cost_estimate: cost,
        was_retried: wasRetried,
        concurrency_at_time: concurrency,
      };
    },
  );

  // Collect successful parsed responses
  const successfulResponses = individualResponses.filter(
    (r): r is ModelResponse<T> & { parsed: T } => r.success && r.parsed !== null,
  );
  const successCount = successfulResponses.length;

  // Determine agreement level
  let agreementLevel: VotingRound<T>["agreement_level"];
  if (successCount === 0) {
    agreementLevel = "none";
  } else if (successCount === 1) {
    agreementLevel = "single";
  } else if (successCount === 2) {
    agreementLevel = "majority";
  } else {
    agreementLevel = "unanimous";
  }

  // Build consensus
  let consensus: T | null = null;
  if (successCount > 0) {
    try {
      consensus = buildConsensus(
        successfulResponses.map((r) => r.parsed),
        successfulResponses.map((r) => r.model_id),
      );
    } catch (err) {
      console.error("[voting-engine] Consensus builder error:", err);
      // Fallback: use Claude Opus response if available, else first successful
      const opusResponse = successfulResponses.find((r) =>
        r.model_id.includes("claude"),
      );
      consensus = opusResponse?.parsed ?? successfulResponses[0]?.parsed ?? null;
    }
  }

  const totalCost = individualResponses.reduce(
    (sum, r) => sum + r.cost_estimate,
    0,
  );

  return {
    consensus,
    individual_responses: individualResponses,
    successful_count: successCount,
    total_count: models.length,
    agreement_level: agreementLevel,
    total_cost: Math.round(totalCost * 1_000_000) / 1_000_000,
    total_latency_ms: Date.now() - startTime,
  };
}

// --- Default Consensus Helpers ---

/**
 * Majority vote for a categorical value from multiple responses.
 */
export function majorityVote<V>(values: V[]): V {
  const counts = new Map<string, { value: V; count: number }>();
  for (const v of values) {
    const key = JSON.stringify(v);
    const existing = counts.get(key);
    if (existing) {
      existing.count++;
    } else {
      counts.set(key, { value: v, count: 1 });
    }
  }
  let best: { value: V; count: number } | undefined;
  for (const entry of counts.values()) {
    if (!best || entry.count > best.count) {
      best = entry;
    }
  }
  return best!.value;
}

/**
 * Average numeric values.
 */
export function averageNumeric(values: number[]): number {
  if (values.length === 0) return 0;
  const sum = values.reduce((a, b) => a + b, 0);
  return Math.round((sum / values.length) * 100) / 100;
}

/**
 * Union arrays: items appearing in 2+ responses are "definite",
 * items in only 1 are "possible". Returns all unique items.
 */
export function unionArrays<V>(arrays: V[][]): V[] {
  const counts = new Map<string, { value: V; count: number }>();
  for (const arr of arrays) {
    if (!arr || !Array.isArray(arr)) continue;
    const seen = new Set<string>();
    for (const item of arr) {
      const key = JSON.stringify(item);
      if (seen.has(key)) continue;
      seen.add(key);
      const existing = counts.get(key);
      if (existing) {
        existing.count++;
      } else {
        counts.set(key, { value: item, count: 1 });
      }
    }
  }
  const sorted = [...counts.values()].sort((a, b) => b.count - a.count);
  return sorted.map((entry) => entry.value);
}

/**
 * Pick the "primary" text response — prefer Claude Opus, then longest.
 */
export function pickPrimaryText(
  texts: string[],
  modelIds: string[],
): string {
  const opusIdx = modelIds.findIndex((id) => id.includes("claude"));
  if (opusIdx !== -1 && texts[opusIdx]) return texts[opusIdx];
  return texts.reduce((a, b) => (b.length > a.length ? b : a), "");
}

// Re-export for convenience
export { extractJSON } from "./json-parser.ts";
