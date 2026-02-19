// ============================
// AI Router — Centralized AI Call Utility
// Reads user's model preference, routes to correct provider,
// logs usage to ai_usage_log, falls back to defaults.
// ============================

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { callOpenRouter, estimateCost as orEstimateCost } from "./openrouter.ts";
import { extractJSON } from "./json-parser.ts";
import {
  VISION_MODEL,
  TEXT_MODEL,
  DOCUMENT_MODEL,
  REASONING_MODEL,
  WEB_EXTRACTION_MODEL,
  estimateModelCost,
} from "./model-config.ts";

// ============================
// Default model assignments per function
// These match the current hardcoded models exactly
// ============================
export const DEFAULT_MODELS: Record<string, { model_id: string; provider_route: string }> = {
  // Reasoning (complex analysis) — currently REASONING_MODEL
  report_analysis:     { model_id: DOCUMENT_MODEL, provider_route: "openrouter" },
  diagnosis:           { model_id: REASONING_MODEL, provider_route: "openrouter" },
  treatment:           { model_id: REASONING_MODEL, provider_route: "openrouter" },
  medication_review:   { model_id: REASONING_MODEL, provider_route: "openrouter" },
  lifestyle_insights:  { model_id: TEXT_MODEL, provider_route: "openrouter" },
  trend_analysis:      { model_id: TEXT_MODEL, provider_route: "openrouter" },
  checklist_gen:       { model_id: TEXT_MODEL, provider_route: "openrouter" },
  specialist:          { model_id: REASONING_MODEL, provider_route: "openrouter" },
  cmo_synthesis:       { model_id: REASONING_MODEL, provider_route: "openrouter" },
  pharmacologist:      { model_id: REASONING_MODEL, provider_route: "openrouter" },

  // Fast (high-volume, simpler tasks) — currently TEXT_MODEL or VISION_MODEL
  health_chat:         { model_id: TEXT_MODEL, provider_route: "openrouter" },
  diary_processing:    { model_id: TEXT_MODEL, provider_route: "openrouter" },
  pattern_learning:    { model_id: VISION_MODEL, provider_route: "openrouter" },
  bill_extraction:     { model_id: VISION_MODEL, provider_route: "openrouter" },
  diary_voice:         { model_id: VISION_MODEL, provider_route: "openrouter" },

  // Vision (image analysis) — currently VISION_MODEL
  photo_classification: { model_id: VISION_MODEL, provider_route: "openrouter" },
  medicine_id:          { model_id: VISION_MODEL, provider_route: "openrouter" },
  body_composition:     { model_id: VISION_MODEL, provider_route: "openrouter" },
  web_extraction:       { model_id: WEB_EXTRACTION_MODEL, provider_route: "openrouter" },
};

// ============================
// Interfaces
// ============================

export interface AICallParams {
  functionName: string;
  systemPrompt: string;
  userPrompt: string;
  userId: string;
  profileId?: string;
  maxTokens?: number;
  temperature?: number;
  timeoutMs?: number;
  imageData?: { base64: string; mimeType: string };
  extraMessages?: Array<{ role: string; content: any }>;
  apiKeyOverride?: string;  // skip DB lookup, use this key directly
}

export interface AICallResult {
  content: string;
  model_id: string;
  provider_route: string;
  input_tokens: number;
  output_tokens: number;
  cost_usd: number;
  latency_ms: number;
}

// ============================
// Main entry point
// ============================

export async function callAI(params: AICallParams): Promise<AICallResult> {
  const startTime = Date.now();

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  // 1. Get user's model preference for this function
  let modelId: string;
  let providerRoute: string;

  try {
    const { data: pref } = await supabase
      .from("user_model_preferences")
      .select("model_id, provider_route")
      .eq("user_id", params.userId)
      .eq("function_name", params.functionName)
      .maybeSingle();

    const defaults = DEFAULT_MODELS[params.functionName] || { model_id: TEXT_MODEL, provider_route: "openrouter" };
    modelId = pref?.model_id || defaults.model_id;
    providerRoute = pref?.provider_route || defaults.provider_route;
  } catch {
    const defaults = DEFAULT_MODELS[params.functionName] || { model_id: TEXT_MODEL, provider_route: "openrouter" };
    modelId = defaults.model_id;
    providerRoute = defaults.provider_route;
  }

  // 2. Get API key
  let apiKey = params.apiKeyOverride || "";

  if (!apiKey) {
    try {
      if (providerRoute === "google_ai") {
        // Look for google_ai key
        const { data: keyRow } = await supabase
          .from("user_api_keys")
          .select("key_value")
          .eq("user_id", params.userId)
          .eq("key_name", "google_ai")
          .eq("is_active", true)
          .maybeSingle();
        apiKey = keyRow?.key_value || Deno.env.get("GOOGLE_AI_KEY") || "";
      } else if (providerRoute === "anthropic_direct") {
        const { data: keyRow } = await supabase
          .from("user_api_keys")
          .select("key_value")
          .eq("user_id", params.userId)
          .eq("key_name", "anthropic")
          .eq("is_active", true)
          .maybeSingle();
        apiKey = keyRow?.key_value || Deno.env.get("ANTHROPIC_API_KEY") || "";
      } else {
        // OpenRouter (default)
        const { data: keyRow } = await supabase
          .from("user_api_keys")
          .select("key_value")
          .eq("user_id", params.userId)
          .eq("key_name", "openrouter")
          .eq("is_active", true)
          .maybeSingle();
        apiKey = keyRow?.key_value || Deno.env.get("OPENROUTER_API_KEY") || "";
      }
    } catch {
      apiKey = Deno.env.get("OPENROUTER_API_KEY") || "";
    }
  }

  if (!apiKey) {
    throw new Error(`No API key configured for ${providerRoute}. Add one in Settings.`);
  }

  // 3. Make the AI call
  let content = "";
  let inputTokens = 0;
  let outputTokens = 0;
  let costUsd = 0;
  let status = "success";
  let errorMessage: string | null = null;

  try {
    if (providerRoute === "google_ai") {
      const result = await callGoogleAI(apiKey, modelId, params);
      content = result.content;
      inputTokens = result.inputTokens;
      outputTokens = result.outputTokens;
      costUsd = result.costUsd;
    } else if (providerRoute === "anthropic_direct") {
      const result = await callAnthropicDirect(apiKey, modelId, params);
      content = result.content;
      inputTokens = result.inputTokens;
      outputTokens = result.outputTokens;
      costUsd = result.costUsd;
    } else {
      // OpenRouter — use existing callOpenRouter for reliability
      const messages: Array<{ role: "system" | "user" | "assistant"; content: any }> = [];

      if (params.systemPrompt) {
        messages.push({ role: "system", content: params.systemPrompt });
      }

      if (params.extraMessages) {
        for (const msg of params.extraMessages) {
          messages.push({ role: msg.role as any, content: msg.content });
        }
      }

      // User message — may include image
      if (params.imageData) {
        messages.push({
          role: "user",
          content: [
            { type: "image_url", image_url: { url: `data:${params.imageData.mimeType};base64,${params.imageData.base64}` } },
            { type: "text", text: params.userPrompt },
          ] as any,
        });
      } else {
        messages.push({ role: "user", content: params.userPrompt });
      }

      const result = await callOpenRouter({
        model: modelId,
        messages: messages as any,
        max_tokens: params.maxTokens || 4096,
        temperature: params.temperature ?? 0.3,
        timeout_ms: params.timeoutMs,
        api_key: apiKey,
      });

      if (!result.success) {
        throw new Error(result.error || "OpenRouter call failed");
      }

      content = result.content;
      inputTokens = result.usage?.prompt_tokens || 0;
      outputTokens = result.usage?.completion_tokens || 0;
      costUsd = orEstimateCost(modelId, result.usage);
    }
  } catch (err: any) {
    status = "error";
    errorMessage = err.message || String(err);
    throw err;
  } finally {
    const latencyMs = Date.now() - startTime;

    // 4. Log usage to ai_usage_log (fire and forget)
    supabase.from("ai_usage_log").insert({
      user_id: params.userId,
      profile_id: params.profileId || null,
      function_name: params.functionName,
      model_id: modelId,
      provider_route: providerRoute,
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      total_tokens: inputTokens + outputTokens,
      cost_usd: costUsd,
      latency_ms: latencyMs,
      status,
      error_message: errorMessage,
    }).then(() => {}).catch((e: any) => console.error("[ai-router] Usage log failed:", e));
  }

  return {
    content,
    model_id: modelId,
    provider_route: providerRoute,
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    cost_usd: costUsd,
    latency_ms: Date.now() - startTime,
  };
}

// ============================
// Google AI Direct
// ============================

async function callGoogleAI(
  apiKey: string,
  modelId: string,
  params: AICallParams,
): Promise<{ content: string; inputTokens: number; outputTokens: number; costUsd: number }> {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${modelId}:generateContent?key=${apiKey}`;

  const parts: any[] = [];
  if (params.imageData) {
    parts.push({
      inline_data: {
        mime_type: params.imageData.mimeType,
        data: params.imageData.base64,
      },
    });
  }
  parts.push({ text: params.userPrompt });

  const body: any = {
    contents: [{ role: "user", parts }],
    generationConfig: {
      maxOutputTokens: params.maxTokens || 4096,
      temperature: params.temperature ?? 0.3,
    },
  };

  if (params.systemPrompt) {
    body.systemInstruction = { parts: [{ text: params.systemPrompt }] };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), params.timeoutMs || 55000);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errText = await response.text();
      throw new Error(`Google AI error ${response.status}: ${errText.substring(0, 500)}`);
    }

    const data = await response.json();
    const content = data.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const usage = data.usageMetadata || {};
    const inputTokens = usage.promptTokenCount || 0;
    const outputTokens = usage.candidatesTokenCount || 0;
    const costUsd = estimateModelCost(`google/${modelId}`, { prompt_tokens: inputTokens, completion_tokens: outputTokens });

    return { content, inputTokens, outputTokens, costUsd };
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

// ============================
// Anthropic Direct
// ============================

async function callAnthropicDirect(
  apiKey: string,
  modelId: string,
  params: AICallParams,
): Promise<{ content: string; inputTokens: number; outputTokens: number; costUsd: number }> {
  const messages: any[] = [];

  if (params.extraMessages) {
    messages.push(...params.extraMessages);
  }
  messages.push({ role: "user", content: params.userPrompt });

  const response = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "x-api-key": apiKey,
      "Content-Type": "application/json",
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: modelId.replace("anthropic/", ""),
      max_tokens: params.maxTokens || 4096,
      system: params.systemPrompt || undefined,
      messages,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Anthropic error ${response.status}: ${errText.substring(0, 500)}`);
  }

  const data = await response.json();
  const content = data.content?.map((c: any) => c.text || "").join("") || "";
  const usage = data.usage || {};
  const inputTokens = usage.input_tokens || 0;
  const outputTokens = usage.output_tokens || 0;
  const costUsd = estimateModelCost(modelId, { prompt_tokens: inputTokens, completion_tokens: outputTokens });

  return { content, inputTokens, outputTokens, costUsd };
}
