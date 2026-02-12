// ============================
// Test AI Models — Edge Function
// ============================
// Tests connectivity and response parsing for each OpenRouter model.
// Used by the Settings page Model Testing UI.

import { corsHeaders } from "../_shared/cors.ts";
import { callOpenRouter } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";
import { VOTING_MODELS } from "../_shared/voting-engine.ts";

interface TestResult {
  model_id: string;
  success: boolean;
  response_time_ms: number;
  model_self_reported?: string;
  error?: string;
  raw_snippet?: string;
}

const TEST_PROMPT = `Respond with ONLY this exact JSON object, no other text:
{"status": "ok", "model": "your_model_name", "timestamp": "${new Date().toISOString()}"}`;

async function testSingleModel(modelId: string, timeoutMs = 30000): Promise<TestResult> {
  const start = Date.now();
  try {
    const result = await callOpenRouter({
      model: modelId,
      messages: [
        { role: "system", content: "You are a test assistant. Respond ONLY with the exact JSON requested. No extra text." },
        { role: "user", content: TEST_PROMPT },
      ],
      temperature: 0,
      max_tokens: 100,
      timeout_ms: timeoutMs,
    });

    if (!result.success) {
      return {
        model_id: modelId,
        success: false,
        response_time_ms: result.latency_ms,
        error: result.error || "Unknown API error",
        raw_snippet: result.content?.substring(0, 200),
      };
    }

    // Try to parse the response
    const parsed = extractJSON<{ status: string; model?: string }>(result.content);

    if (parsed && parsed.status === "ok") {
      return {
        model_id: modelId,
        success: true,
        response_time_ms: result.latency_ms,
        model_self_reported: parsed.model || result.model,
      };
    }

    // Partial success — got a response but couldn't parse expected JSON
    return {
      model_id: modelId,
      success: true,
      response_time_ms: result.latency_ms,
      model_self_reported: result.model,
      raw_snippet: result.content?.substring(0, 200),
    };
  } catch (err) {
    return {
      model_id: modelId,
      success: false,
      response_time_ms: Date.now() - start,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    const body = await req.json().catch(() => ({}));
    const requestedModels: string[] = body.models || [...VOTING_MODELS];
    const timeout: number = body.timeout_ms || 30000;

    console.log(`[test-models] Testing ${requestedModels.length} models...`);

    // Test models SEQUENTIALLY to avoid rate limits
    const results: TestResult[] = [];
    for (const modelId of requestedModels) {
      const result = await testSingleModel(modelId, timeout);
      results.push(result);
      // Small delay between tests
      if (results.length < requestedModels.length) {
        await new Promise((r) => setTimeout(r, 500));
      }
    }

    const successCount = results.filter((r) => r.success).length;

    return new Response(
      JSON.stringify({
        tested_at: new Date().toISOString(),
        total: results.length,
        successful: successCount,
        failed: results.length - successCount,
        default_models: [...VOTING_MODELS],
        results,
      }),
      {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  } catch (err) {
    console.error("[test-models] Error:", err);
    return new Response(
      JSON.stringify({ error: err instanceof Error ? err.message : String(err) }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
