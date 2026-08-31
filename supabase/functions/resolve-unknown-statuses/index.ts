// supabase/functions/resolve-unknown-statuses/index.ts
// Deno Edge Function — Comprehensive Unknown Status Resolution
// Layers: 1) Catalog re-linking  2) Range-based recomputation  3) AI resolution  4) Self-learning catalog
// Deploy: supabase functions deploy resolve-unknown-statuses --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { handleCors, jsonResponse } from "../_shared/cors.ts";
import { callOpenRouter } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const AI_MODEL = "anthropic/claude-opus-5";

// ============================================
// Types
// ============================================

interface ResolveRequest {
  user_id?: string;           // Optional: resolve for specific user
  medical_record_id?: string; // Optional: resolve for specific record
  dry_run?: boolean;          // If true, don't apply changes, just report
}

interface UnknownResult {
  id: string;
  test_name_standardized: string;
  test_name_original: string;
  value: number | null;
  value_text: string | null;
  unit: string | null;
  reference_range_low: number | null;
  reference_range_high: number | null;
  reference_range_text: string | null;
  status_flag: string;
  test_catalog_id: string | null;
  user_id: string;
  medical_record_id: string;
}

interface CatalogEntry {
  id: string;
  standardized_name: string;
  aliases: string[];
  reference_range: Record<string, { low: number; high: number }> | null;
  zero_is_ideal: boolean;
  optimal_range: Record<string, { low: number; high: number }> | null;
  qualitative_mappings: Record<string, string> | null;
}

interface AIRangeResolution {
  test_name: string;
  reference_range_low: number | null;
  reference_range_high: number | null;
  unit: string;
  status: string;
  reasoning: string;
  confidence: number; // 0-100
  is_one_directional: boolean;
  range_direction?: "upper_only" | "lower_only" | "both";
}

interface ResolutionResult {
  result_id: string;
  test_name: string;
  old_status: string;
  new_status: string;
  method: "catalog_relink" | "range_recompute" | "ai_resolved" | "text_resolved";
  range_low: number | null;
  range_high: number | null;
  reasoning?: string;
}

// ============================================
// Status Computation (mirrors client-side logic)
// ============================================

function computeStatus(
  value: number,
  rangeLow: number | null,
  rangeHigh: number | null,
  catEntry: CatalogEntry | null,
  userSex: string | null,
): string {
  // Both bounds missing → unknown
  if (rangeLow == null && rangeHigh == null) return "unknown";

  // Case 1: Both bounds available
  if (rangeLow != null && rangeHigh != null) {
    let rangeWidth = rangeHigh - rangeLow;
    if (rangeWidth <= 0) rangeWidth = 1;
    const borderlineMargin = rangeWidth * 0.10;
    const criticalHighThreshold = rangeHigh > 0
      ? rangeHigh + Math.max(rangeHigh * 0.50, rangeWidth * 0.30)
      : rangeHigh + rangeWidth * 0.50;
    const criticalLowThreshold = rangeLow > 0
      ? rangeLow - Math.max(rangeLow * 0.50, rangeWidth * 0.30)
      : rangeLow - rangeWidth * 0.50;

    if (value < criticalLowThreshold) return "critical_low";
    if (value > criticalHighThreshold) return "critical_high";
    if (value < rangeLow) return "low";
    if (value > rangeHigh) return "high";
    if (value < rangeLow + borderlineMargin) return "borderline_low";
    if (value > rangeHigh - borderlineMargin) return "borderline_high";

    // Check optimal ranges
    if (catEntry?.optimal_range) {
      const excRange = resolveOptimalRange(catEntry, userSex, "excellent");
      const goodRange = resolveOptimalRange(catEntry, userSex, "good");
      if (excRange && value >= excRange.low && value <= excRange.high) return "excellent";
      if (goodRange && value >= goodRange.low && value <= goodRange.high) return "good";
    }
    return "normal";
  }

  // Case 2: Upper-limit only
  if (rangeLow == null && rangeHigh != null) {
    const margin = rangeHigh * 0.10;
    const criticalMargin = rangeHigh * 0.30;
    if (value > rangeHigh + criticalMargin) return "critical_high";
    if (value > rangeHigh) return "high";
    if (value > rangeHigh - margin) return "borderline_high";
    if (catEntry?.optimal_range) {
      const excRange = resolveOptimalRange(catEntry, userSex, "excellent");
      const goodRange = resolveOptimalRange(catEntry, userSex, "good");
      if (excRange && value >= excRange.low && value <= excRange.high) return "excellent";
      if (goodRange && value >= goodRange.low && value <= goodRange.high) return "good";
    }
    return "normal";
  }

  // Case 3: Lower-limit only
  if (rangeLow != null && rangeHigh == null) {
    const margin = rangeLow * 0.10;
    const criticalMargin = rangeLow * 0.30;
    if (value < rangeLow - criticalMargin) return "critical_low";
    if (value < rangeLow) return "low";
    if (value < rangeLow + margin) return "borderline_low";
    if (catEntry?.optimal_range) {
      const excRange = resolveOptimalRange(catEntry, userSex, "excellent");
      const goodRange = resolveOptimalRange(catEntry, userSex, "good");
      if (excRange && value >= excRange.low && value <= excRange.high) return "excellent";
      if (goodRange && value >= goodRange.low && value <= goodRange.high) return "good";
    }
    return "normal";
  }

  return "unknown";
}

function resolveOptimalRange(
  catEntry: CatalogEntry,
  userSex: string | null,
  tier: string,
): { low: number; high: number } | null {
  const opt = catEntry.optimal_range;
  if (!opt) return null;
  if (userSex === "male") {
    const sexKey = `${tier}_male`;
    if (opt[sexKey]) return opt[sexKey];
  }
  if (userSex === "female") {
    const sexKey = `${tier}_female`;
    if (opt[sexKey]) return opt[sexKey];
  }
  return opt[tier] ?? null;
}

function resolveTextStatus(
  valueText: string,
  catEntry: CatalogEntry | null,
): string | null {
  const normalized = valueText.toLowerCase().trim();

  if (catEntry?.qualitative_mappings) {
    const mapped = catEntry.qualitative_mappings[normalized];
    if (mapped) return mapped;
    for (const [key, status] of Object.entries(catEntry.qualitative_mappings)) {
      if (normalized.includes(key) || key.includes(normalized)) return status;
    }
  }

  if (catEntry?.zero_is_ideal) {
    const negativeTerms = [
      "negative", "non-reactive", "non reactive", "not detected",
      "absent", "nil", "none", "normal", "0",
      "not seen", "none seen", "not present",
    ];
    if (negativeTerms.includes(normalized)) return "good";
    if (normalized === "trace" || normalized === "rare") return "normal";
    const positiveTerms = ["positive", "reactive", "detected", "present"];
    if (positiveTerms.includes(normalized)) return "high";
  }

  // Generic negative/positive detection (without catalog)
  const negTerms = ["negative", "non-reactive", "non reactive", "not detected", "absent", "nil", "none seen", "not seen"];
  if (negTerms.includes(normalized)) return "good";
  const posTerms = ["positive", "reactive", "detected", "present"];
  if (posTerms.includes(normalized)) return "high";

  return null;
}

function isNegativeText(text: string | null): boolean {
  if (!text) return false;
  const normalized = text.toLowerCase().trim();
  return ["negative", "non-reactive", "non reactive", "not detected",
    "absent", "nil", "none", "normal", "0",
    "not seen", "none seen", "not present", "trace"].includes(normalized);
}

// ============================================
// Catalog Lookup Builder
// ============================================

function buildCatalogLookup(catalogEntries: CatalogEntry[]): Map<string, string> {
  const lookup = new Map<string, string>();
  for (const entry of catalogEntries) {
    lookup.set(entry.standardized_name.toLowerCase(), entry.id);
    if (Array.isArray(entry.aliases)) {
      for (const alias of entry.aliases) {
        if (typeof alias === "string") {
          lookup.set(alias.toLowerCase(), entry.id);
        }
      }
    }
  }
  return lookup;
}

// ============================================
// AI Range Resolution Prompt
// ============================================

function buildAIRangePrompt(
  tests: UnknownResult[],
  userSex: string | null,
): string {
  const sexInfo = userSex ? `Patient sex: ${userSex}.` : "Patient sex: unknown.";

  const testLines = tests.map((t, i) => {
    const val = t.value != null ? String(t.value) : (t.value_text ?? "N/A");
    const unit = t.unit ?? "";
    const refText = t.reference_range_text ?? "Not provided";
    return `${i + 1}. "${t.test_name_standardized}" (original: "${t.test_name_original}"): Value=${val} ${unit} | Ref range from report: ${refText}`;
  }).join("\n");

  return `You are a clinical pathologist. I have lab test results that are missing proper reference ranges, so I cannot determine their status.

${sexInfo} Use sex-appropriate reference ranges for an Indian adult.

For each test below, provide:
1. The correct standard reference range (low and high bounds) for an adult
2. The correct status tag based on the value and reference range
3. Whether this is a one-directional range (upper-only like "<5" or lower-only like ">25")

VALID STATUS VALUES: excellent, good, normal, borderline_low, borderline_high, low, high, critical_low, critical_high

STATUS RULES:
- "normal": value within reference range
- "good": value in optimal zone within normal range
- "borderline_low/high": within 10% of range boundary (inside the range)
- "low/high": outside reference range
- "critical_low/critical_high": significantly outside range (>30% beyond boundary)
- For zero_is_ideal tests (urine sediment, serology): 0 or Negative = "good", positive = "high"

TESTS TO RESOLVE:
${testLines}

RESPOND WITH ONLY VALID JSON. Return a JSON array:
[
  {
    "test_name": "exact test_name_standardized from above",
    "reference_range_low": number or null,
    "reference_range_high": number or null,
    "unit": "unit string",
    "status": "status tag",
    "reasoning": "brief clinical reasoning",
    "confidence": 0-100,
    "is_one_directional": true/false,
    "range_direction": "upper_only" | "lower_only" | "both"
  }
]`;
}

// ============================================
// Main Handler
// ============================================

Deno.serve(async (req: Request) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    const body: ResolveRequest = await req.json();
    const { user_id, medical_record_id, dry_run = false } = body;

    console.log(`[resolve-unknown] Starting resolution. user_id=${user_id ?? "all"}, record=${medical_record_id ?? "all"}, dry_run=${dry_run}`);

    // 1. Load all catalog entries
    const { data: catalogData, error: catalogError } = await supabaseAdmin
      .from("test_catalog")
      .select("id, standardized_name, aliases, reference_range, zero_is_ideal, optimal_range, qualitative_mappings");

    if (catalogError) {
      throw new Error(`Failed to load test catalog: ${catalogError.message}`);
    }

    const catalogEntries = (catalogData ?? []) as CatalogEntry[];
    const catalogLookup = buildCatalogLookup(catalogEntries);
    const catalogById = new Map<string, CatalogEntry>();
    for (const entry of catalogEntries) {
      catalogById.set(entry.id, entry);
    }

    console.log(`[resolve-unknown] Loaded ${catalogEntries.length} catalog entries, ${catalogLookup.size} lookup keys`);

    // 2. Load all unknown results
    let query = supabaseAdmin
      .from("medical_record_results")
      .select("id, test_name_standardized, test_name_original, value, value_text, unit, reference_range_low, reference_range_high, reference_range_text, status_flag, test_catalog_id, user_id, medical_record_id")
      .eq("status_flag", "unknown");

    if (user_id) query = query.eq("user_id", user_id);
    if (medical_record_id) query = query.eq("medical_record_id", medical_record_id);

    const { data: unknowns, error: unknownsError } = await query;

    if (unknownsError) {
      throw new Error(`Failed to load unknown results: ${unknownsError.message}`);
    }

    if (!unknowns || unknowns.length === 0) {
      console.log("[resolve-unknown] No unknown results found. All statuses resolved!");
      return jsonResponse({ success: true, resolved: 0, total_unknowns: 0, message: "No unknown statuses found" });
    }

    console.log(`[resolve-unknown] Found ${unknowns.length} unknown results to resolve`);

    const results: ResolutionResult[] = [];
    const stillUnknown: UnknownResult[] = [];

    // 3. Get user sex for sex-specific ranges (batch by user_id)
    const userIds = [...new Set(unknowns.map((r: UnknownResult) => r.user_id))];
    const userSexMap = new Map<string, string | null>();
    for (const uid of userIds) {
      const { data: profile } = await supabaseAdmin
        .from("user_profiles")
        .select("sex")
        .eq("user_id", uid)
        .maybeSingle();
      userSexMap.set(uid, profile?.sex ?? null);
    }

    // ================================================================
    // LAYER 1: Catalog Re-linking + Range-Based Recomputation
    // ================================================================

    for (const result of unknowns as UnknownResult[]) {
      const userSex = userSexMap.get(result.user_id) ?? null;

      // Step 1a: Re-link to catalog if missing
      let catalogId = result.test_catalog_id;
      let catEntry: CatalogEntry | null = catalogId ? catalogById.get(catalogId) ?? null : null;
      let relinked = false;

      if (!catalogId) {
        const name = result.test_name_standardized.toLowerCase();

        // Try exact match
        let matchedId = catalogLookup.get(name) ?? null;

        // Try partial match if exact fails
        if (!matchedId) {
          for (const [key, id] of catalogLookup.entries()) {
            if (name.includes(key) || key.includes(name)) {
              matchedId = id;
              break;
            }
          }
        }

        if (matchedId) {
          catalogId = matchedId;
          catEntry = catalogById.get(matchedId) ?? null;
          relinked = true;

          if (!dry_run) {
            await supabaseAdmin
              .from("medical_record_results")
              .update({ test_catalog_id: matchedId })
              .eq("id", result.id);
          }
          console.log(`[resolve-unknown] Re-linked "${result.test_name_standardized}" → catalog "${catEntry?.standardized_name}"`);
        }
      }

      // Step 1b: Handle zero_is_ideal tests
      if (catEntry?.zero_is_ideal) {
        let status: string;
        if (result.value == null) {
          const textSt = result.value_text ? resolveTextStatus(result.value_text, catEntry) : null;
          status = textSt ?? (isNegativeText(result.value_text) ? "good" : "unknown");
        } else if (result.value <= 1.0) {
          status = "good";
        } else {
          status = "high";
          // Check if critically high
          const catRange = catEntry.reference_range;
          if (catRange?.default?.high && result.value > catRange.default.high) {
            const rw = Math.max(catRange.default.high - (catRange.default.low ?? 0), 1);
            if (result.value > catRange.default.high + rw * 0.30) status = "critical_high";
          }
        }

        if (status !== "unknown") {
          if (!dry_run) {
            await supabaseAdmin
              .from("medical_record_results")
              .update({ status_flag: status })
              .eq("id", result.id);
          }
          results.push({
            result_id: result.id,
            test_name: result.test_name_standardized,
            old_status: "unknown",
            new_status: status,
            method: relinked ? "catalog_relink" : "range_recompute",
            range_low: null,
            range_high: null,
            reasoning: "Zero-is-ideal test resolved",
          });
          continue;
        }
      }

      // Step 1c: Handle text-based results
      if (result.value == null && result.value_text) {
        const textStatus = resolveTextStatus(result.value_text, catEntry);
        if (textStatus) {
          if (!dry_run) {
            await supabaseAdmin
              .from("medical_record_results")
              .update({ status_flag: textStatus })
              .eq("id", result.id);
          }
          results.push({
            result_id: result.id,
            test_name: result.test_name_standardized,
            old_status: "unknown",
            new_status: textStatus,
            method: "text_resolved",
            range_low: null,
            range_high: null,
            reasoning: `Text value "${result.value_text}" resolved`,
          });
          continue;
        }
      }

      // Step 1d: Determine range and compute status
      if (result.value != null) {
        let rangeLow: number | null = null;
        let rangeHigh: number | null = null;

        // Try catalog range first
        if (catEntry?.reference_range) {
          const ref = catEntry.reference_range;
          if (userSex === "male" && ref.male) {
            rangeLow = ref.male.low;
            rangeHigh = ref.male.high;
          } else if (userSex === "female" && ref.female) {
            rangeLow = ref.female.low;
            rangeHigh = ref.female.high;
          }
          if (rangeLow == null && ref.default) {
            rangeLow = ref.default.low;
            rangeHigh = ref.default.high;
          }
          if (rangeLow == null && ref.male) {
            rangeLow = ref.male.low;
            rangeHigh = ref.male.high;
          }
          if (rangeLow == null && ref.female) {
            rangeLow = ref.female.low;
            rangeHigh = ref.female.high;
          }
        }

        // Fallback to PDF range (accept one-sided)
        if (rangeLow == null && rangeHigh == null) {
          if (result.reference_range_low != null) rangeLow = result.reference_range_low;
          if (result.reference_range_high != null) rangeHigh = result.reference_range_high;
        }

        // Parse reference_range_text for one-directional ranges
        if (rangeLow == null && rangeHigh == null && result.reference_range_text) {
          const parsed = parseRangeText(result.reference_range_text);
          if (parsed.low != null) rangeLow = parsed.low;
          if (parsed.high != null) rangeHigh = parsed.high;
        }

        if (rangeLow != null || rangeHigh != null) {
          const newStatus = computeStatus(result.value, rangeLow, rangeHigh, catEntry, userSex);

          if (newStatus !== "unknown") {
            if (!dry_run) {
              const updateObj: Record<string, unknown> = { status_flag: newStatus };
              if (rangeLow != null && result.reference_range_low == null) {
                updateObj.reference_range_low = rangeLow;
              }
              if (rangeHigh != null && result.reference_range_high == null) {
                updateObj.reference_range_high = rangeHigh;
              }
              await supabaseAdmin
                .from("medical_record_results")
                .update(updateObj)
                .eq("id", result.id);
            }
            results.push({
              result_id: result.id,
              test_name: result.test_name_standardized,
              old_status: "unknown",
              new_status: newStatus,
              method: relinked ? "catalog_relink" : "range_recompute",
              range_low: rangeLow,
              range_high: rangeHigh,
              reasoning: `Range ${rangeLow ?? "∞"}-${rangeHigh ?? "∞"} from ${relinked ? "catalog (re-linked)" : "catalog"}`,
            });
            continue;
          }
        }
      }

      // Still unknown → push to AI resolution queue
      stillUnknown.push(result);
    }

    console.log(`[resolve-unknown] Layer 1 resolved ${results.length} of ${unknowns.length}. Remaining: ${stillUnknown.length}`);

    // ================================================================
    // LAYER 2: AI-Powered Range Resolution (for remaining unknowns)
    // ================================================================

    if (stillUnknown.length > 0) {
      console.log(`[resolve-unknown] Running AI resolution on ${stillUnknown.length} remaining unknowns`);

      // Process in batches of 15
      const batchSize = 15;
      for (let i = 0; i < stillUnknown.length; i += batchSize) {
        const batch = stillUnknown.slice(i, i + batchSize);
        const batchUserSex = userSexMap.get(batch[0].user_id) ?? null;
        const prompt = buildAIRangePrompt(batch, batchUserSex);

        console.log(`[resolve-unknown] AI batch ${Math.floor(i / batchSize) + 1}: ${batch.length} tests`);

        const aiResult = await callOpenRouter({
          model: AI_MODEL,
          messages: [{ role: "user", content: prompt }],
          temperature: 0.1,
          max_tokens: 4096,
          timeout_ms: 30_000,
          user_id,
        });

        if (!aiResult.success) {
          console.error(`[resolve-unknown] AI call failed: ${aiResult.error}`);
          continue;
        }

        const aiResolutions = extractJSON<AIRangeResolution[]>(aiResult.content);

        if (!aiResolutions || !Array.isArray(aiResolutions)) {
          console.error("[resolve-unknown] Failed to parse AI response");
          continue;
        }

        console.log(`[resolve-unknown] AI returned ${aiResolutions.length} resolutions`);

        for (const resolution of aiResolutions) {
          const matchedResult = batch.find(
            r => r.test_name_standardized === resolution.test_name ||
                 r.test_name_original === resolution.test_name,
          );

          if (!matchedResult) {
            console.warn(`[resolve-unknown] AI result "${resolution.test_name}" didn't match any test`);
            continue;
          }

          // Validate status
          const validStatuses = ["excellent", "good", "normal", "borderline_low", "borderline_high", "low", "high", "critical_low", "critical_high"];
          if (!validStatuses.includes(resolution.status)) {
            console.warn(`[resolve-unknown] Invalid AI status "${resolution.status}" for "${resolution.test_name}"`);
            continue;
          }

          if (!dry_run) {
            // Update the result
            const updateObj: Record<string, unknown> = {
              status_flag: resolution.status,
              ai_validated: true,
              ai_validation_notes: `AI-resolved: ${resolution.reasoning} (confidence: ${resolution.confidence}%)`,
            };
            if (resolution.reference_range_low != null) {
              updateObj.reference_range_low = resolution.reference_range_low;
            }
            if (resolution.reference_range_high != null) {
              updateObj.reference_range_high = resolution.reference_range_high;
            }

            await supabaseAdmin
              .from("medical_record_results")
              .update(updateObj)
              .eq("id", matchedResult.id);

            // LAYER 4: Self-learning — update test_catalog with AI-resolved range
            if (resolution.confidence >= 80 && !matchedResult.test_catalog_id) {
              await upsertCatalogEntry(
                supabaseAdmin,
                matchedResult.test_name_standardized,
                resolution,
              );
            }
          }

          results.push({
            result_id: matchedResult.id,
            test_name: matchedResult.test_name_standardized,
            old_status: "unknown",
            new_status: resolution.status,
            method: "ai_resolved",
            range_low: resolution.reference_range_low,
            range_high: resolution.reference_range_high,
            reasoning: `${resolution.reasoning} (AI confidence: ${resolution.confidence}%)`,
          });
        }
      }
    }

    // ================================================================
    // Summary
    // ================================================================

    const finalUnresolved = unknowns.length - results.length;
    const byMethod = {
      catalog_relink: results.filter(r => r.method === "catalog_relink").length,
      range_recompute: results.filter(r => r.method === "range_recompute").length,
      text_resolved: results.filter(r => r.method === "text_resolved").length,
      ai_resolved: results.filter(r => r.method === "ai_resolved").length,
    };

    console.log(`[resolve-unknown] COMPLETE — Resolved: ${results.length}/${unknowns.length}, Unresolved: ${finalUnresolved}`);
    console.log(`[resolve-unknown] Methods: catalog_relink=${byMethod.catalog_relink}, range_recompute=${byMethod.range_recompute}, text=${byMethod.text_resolved}, ai=${byMethod.ai_resolved}`);

    return jsonResponse({
      success: true,
      dry_run,
      total_unknowns: unknowns.length,
      resolved: results.length,
      unresolved: finalUnresolved,
      by_method: byMethod,
      resolutions: results.map(r => ({
        test_name: r.test_name,
        old_status: r.old_status,
        new_status: r.new_status,
        method: r.method,
        reasoning: r.reasoning,
      })),
    });

  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[resolve-unknown] ERROR:`, errorMessage);
    return jsonResponse({ success: false, error: errorMessage }, 200);
  }
});

// ============================================
// Helpers
// ============================================

/**
 * Parse reference_range_text for one-directional ranges.
 * Handles: "<37", ">25", "<=5.0", ">=60", "0-13", "70 - 126", "Up to 200"
 */
function parseRangeText(text: string): { low: number | null; high: number | null } {
  if (!text) return { low: null, high: null };

  const cleaned = text.trim();

  // "< X" or "<= X" → upper-limit only
  const upperMatch = cleaned.match(/^[<≤]\s*=?\s*([\d.]+)/);
  if (upperMatch) {
    return { low: null, high: parseFloat(upperMatch[1]) };
  }

  // "> X" or ">= X" → lower-limit only
  const lowerMatch = cleaned.match(/^[>≥]\s*=?\s*([\d.]+)/);
  if (lowerMatch) {
    return { low: parseFloat(lowerMatch[1]), high: null };
  }

  // "Up to X" or "Upto X"
  const upToMatch = cleaned.match(/^up\s*to\s+([\d.]+)/i);
  if (upToMatch) {
    return { low: null, high: parseFloat(upToMatch[1]) };
  }

  // "X - Y" or "X-Y" or "X to Y"
  const rangeMatch = cleaned.match(/^([\d.]+)\s*[-–—]\s*([\d.]+)/);
  if (rangeMatch) {
    return { low: parseFloat(rangeMatch[1]), high: parseFloat(rangeMatch[2]) };
  }

  const rangeToMatch = cleaned.match(/^([\d.]+)\s+to\s+([\d.]+)/i);
  if (rangeToMatch) {
    return { low: parseFloat(rangeToMatch[1]), high: parseFloat(rangeToMatch[2]) };
  }

  // Single number → treat as upper limit
  const singleMatch = cleaned.match(/^([\d.]+)$/);
  if (singleMatch) {
    return { low: null, high: parseFloat(singleMatch[1]) };
  }

  return { low: null, high: null };
}

/**
 * Self-learning: Upsert a test catalog entry with AI-resolved range.
 */
async function upsertCatalogEntry(
  supabaseAdmin: ReturnType<typeof createClient>,
  testName: string,
  resolution: AIRangeResolution,
): Promise<void> {
  try {
    // Check if entry already exists
    const { data: existing } = await supabaseAdmin
      .from("test_catalog")
      .select("id")
      .eq("standardized_name", testName)
      .maybeSingle();

    if (existing) {
      // Update existing entry with AI range if it has no range
      const { data: currentEntry } = await supabaseAdmin
        .from("test_catalog")
        .select("reference_range")
        .eq("id", existing.id)
        .single();

      if (!currentEntry?.reference_range || Object.keys(currentEntry.reference_range).length === 0) {
        const rangeObj: Record<string, { low: number; high: number }> = {};
        if (resolution.reference_range_low != null && resolution.reference_range_high != null) {
          rangeObj.default = { low: resolution.reference_range_low, high: resolution.reference_range_high };
        } else if (resolution.reference_range_high != null) {
          rangeObj.default = { low: 0, high: resolution.reference_range_high };
        } else if (resolution.reference_range_low != null) {
          rangeObj.default = { low: resolution.reference_range_low, high: 9999 };
        }

        if (Object.keys(rangeObj).length > 0) {
          await supabaseAdmin
            .from("test_catalog")
            .update({ reference_range: rangeObj })
            .eq("id", existing.id);
          console.log(`[resolve-unknown] Self-learning: Updated catalog range for "${testName}"`);
        }
      }
    } else {
      // Create new catalog entry
      const rangeObj: Record<string, { low: number; high: number }> = {};
      if (resolution.reference_range_low != null && resolution.reference_range_high != null) {
        rangeObj.default = { low: resolution.reference_range_low, high: resolution.reference_range_high };
      } else if (resolution.reference_range_high != null) {
        rangeObj.default = { low: 0, high: resolution.reference_range_high };
      } else if (resolution.reference_range_low != null) {
        rangeObj.default = { low: resolution.reference_range_low, high: 9999 };
      }

      await supabaseAdmin
        .from("test_catalog")
        .insert({
          standardized_name: testName,
          aliases: [],
          category: "AI Resolved",
          reference_range: rangeObj,
          unit: resolution.unit,
          zero_is_ideal: false,
        });
      console.log(`[resolve-unknown] Self-learning: Created new catalog entry for "${testName}"`);
    }
  } catch (err) {
    console.warn(`[resolve-unknown] Self-learning failed for "${testName}":`, err);
  }
}
