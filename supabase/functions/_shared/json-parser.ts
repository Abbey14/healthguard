// ============================
// Robust JSON Extraction from LLM Responses
// ============================

/**
 * Extracts and parses JSON from an LLM response string.
 * Tries multiple strategies:
 * 1. Direct JSON.parse
 * 2. Markdown fenced code block extraction
 * 3. First { ... } brace matching
 * 4. Trailing comma cleanup + retry
 * 5. Truncated JSON repair (close unclosed braces/brackets)
 */
export function extractJSON<T = unknown>(raw: string): T | null {
  if (!raw || typeof raw !== "string") return null;

  const trimmed = raw.trim();

  // Strategy 1: Direct parse
  try {
    return JSON.parse(trimmed) as T;
  } catch {
    // continue
  }

  // Strategy 2: Extract from markdown code fence ```json ... ```
  // Use greedy match for truncated responses that may not have closing ```
  const fenceMatch = trimmed.match(/```(?:json)?\s*\n?([\s\S]*?)\n?\s*```/);
  if (fenceMatch?.[1]) {
    const result = tryParseWithRepair<T>(fenceMatch[1].trim());
    if (result !== null) return result;
  }

  // Strategy 2b: Truncated fence — starts with ``` but no closing ```
  if (!fenceMatch && trimmed.match(/^```(?:json)?\s*\n/)) {
    const fenceContent = trimmed.replace(/^```(?:json)?\s*\n/, "").trim();
    const result = tryParseWithRepair<T>(fenceContent);
    if (result !== null) return result;
  }

  // Strategy 3: Find first { and match to last }
  const firstBrace = trimmed.indexOf("{");
  const lastBrace = trimmed.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    const extracted = trimmed.substring(firstBrace, lastBrace + 1);
    const result = tryParseWithRepair<T>(extracted);
    if (result !== null) return result;
  }

  // Strategy 4: Find first [ and match to last ] (for array responses)
  const firstBracket = trimmed.indexOf("[");
  const lastBracket = trimmed.lastIndexOf("]");
  if (firstBracket !== -1 && lastBracket > firstBracket) {
    const extracted = trimmed.substring(firstBracket, lastBracket + 1);
    const result = tryParseWithRepair<T>(extracted);
    if (result !== null) return result;
  }

  // Strategy 5: Last resort — take everything from first { to end, repair truncation
  if (firstBrace !== -1) {
    const fromBrace = trimmed.substring(firstBrace);
    const repaired = repairTruncatedJSON(cleanJSON(fromBrace));
    try {
      return JSON.parse(repaired) as T;
    } catch {
      // give up
    }
  }

  return null;
}

/**
 * Try parsing with cleanup and repair.
 */
function tryParseWithRepair<T>(str: string): T | null {
  // Try direct parse
  try {
    return JSON.parse(str) as T;
  } catch {
    // continue
  }

  // Try with cleanup
  const cleaned = cleanJSON(str);
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    // continue
  }

  // Try with truncation repair
  const repaired = repairTruncatedJSON(cleaned);
  try {
    return JSON.parse(repaired) as T;
  } catch {
    // continue
  }

  return null;
}

/**
 * Clean common JSON issues from LLM output:
 * - Trailing commas before } or ]
 * - Single-line // comments
 * - Control characters
 */
function cleanJSON(str: string): string {
  let result = str;

  // Remove single-line comments (// ...) that aren't inside strings
  // Simple approach: remove lines that are just comments
  result = result.replace(/^\s*\/\/.*$/gm, "");

  // Remove trailing commas before } or ]
  result = result.replace(/,\s*([}\]])/g, "$1");

  // Remove control characters except \n, \r, \t
  result = result.replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, "");

  return result;
}

/**
 * Repair truncated JSON by closing unclosed brackets/braces.
 * Handles LLM responses that were cut off due to max_tokens limit.
 */
function repairTruncatedJSON(str: string): string {
  let result = str.trim();

  // Remove any trailing incomplete key-value pair or string
  // e.g., '..."key": "some incomplete val' -> remove the incomplete part
  // Find the last complete value (ends with }, ], ", number, true, false, null)
  const lastComplete = result.match(
    /^([\s\S]*(?:[\]}"0-9]|true|false|null))\s*,?\s*(?:"[^"]*)?$/
  );
  if (lastComplete?.[1]) {
    result = lastComplete[1];
  }

  // Remove trailing comma
  result = result.replace(/,\s*$/, "");

  // Count unclosed brackets and braces
  let openBraces = 0;
  let openBrackets = 0;
  let inString = false;
  let escape = false;

  for (let i = 0; i < result.length; i++) {
    const ch = result[i];
    if (escape) {
      escape = false;
      continue;
    }
    if (ch === "\\") {
      escape = true;
      continue;
    }
    if (ch === '"') {
      inString = !inString;
      continue;
    }
    if (inString) continue;

    if (ch === "{") openBraces++;
    else if (ch === "}") openBraces--;
    else if (ch === "[") openBrackets++;
    else if (ch === "]") openBrackets--;
  }

  // If we're inside a string, close it
  if (inString) {
    result += '"';
  }

  // Close unclosed brackets and braces (brackets first, then braces)
  while (openBrackets > 0) {
    result += "]";
    openBrackets--;
  }
  while (openBraces > 0) {
    result += "}";
    openBraces--;
  }

  return result;
}
