// ============================
// Test AI Models — Edge Function
// ============================
// Tests connectivity and response parsing for each OpenRouter model.
// Used by the Settings page Model Testing UI.

import { corsHeaders } from "../_shared/cors.ts";
import { callOpenRouter } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";
import { VOTING_MODELS } from "../_shared/voting-engine.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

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

/**
 * Extract user_id from the Authorization header JWT.
 * The Supabase client sends a Bearer token; we decode the JWT payload
 * to get the `sub` claim (which is the user's auth.uid).
 */
async function getUserIdFromRequest(req: Request): Promise<string | null> {
  try {
    const authHeader = req.headers.get("authorization") || "";
    const token = authHeader.replace("Bearer ", "");
    if (!token) return null;

    // Use Supabase service client to verify the token and get the user
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);
    const { data: { user } } = await supabase.auth.getUser(token);
    return user?.id ?? null;
  } catch {
    return null;
  }
}

async function testSingleModel(modelId: string, userId: string | null, timeoutMs = 30000): Promise<TestResult> {
  const start = Date.now();
  try {
    console.log(`[test-models] Testing model: ${modelId} with user_id: ${userId ? userId.substring(0, 8) + '...' : 'null'}`);
    const result = await callOpenRouter({
      model: modelId,
      messages: [
        { role: "system", content: "You are a test assistant. Respond ONLY with the exact JSON requested. No extra text." },
        { role: "user", content: TEST_PROMPT },
      ],
      temperature: 0,
      // Headroom: Opus 5 / Sonnet 5 run adaptive thinking by default and those
      // tokens count against max_tokens — 100 can be spent before any text is emitted.
      // (temperature is stripped for 5-series models inside openrouter.ts)
      max_tokens: 1024,
      timeout_ms: timeoutMs,
      user_id: userId ?? undefined,
    });

    console.log(`[test-models] ${modelId} result: success=${result.success}, error_type=${result.error_type}, error=${result.error?.substring(0, 300)}, provider_route=${result.provider_route}, http_status=${result.http_status}, content_len=${result.content?.length ?? 0}`);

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
    // Extract user_id from JWT so we can look up their API keys
    const userId = await getUserIdFromRequest(req);
    console.log(`[test-models] User ID: ${userId ? userId.substring(0, 8) + '...' : 'anonymous (env keys only)'}`);

    const body = await req.json().catch(() => ({}));
    const requestedModels: string[] = body.model_ids || body.models || [...VOTING_MODELS];
    const timeout: number = body.timeout_ms || 30000;

    console.log(`[test-models] Testing ${requestedModels.length} models...`);

    // Test models SEQUENTIALLY to avoid rate limits
    const results: TestResult[] = [];
    for (const modelId of requestedModels) {
      const result = await testSingleModel(modelId, userId, timeout);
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
