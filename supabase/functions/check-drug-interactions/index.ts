// supabase/functions/check-drug-interactions/index.ts
// AI-Powered Drug Interaction Checker
// Analyzes all active medications for interactions, duplicate ingredients, timing conflicts
// Deploy: supabase functions deploy check-drug-interactions --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const MODEL = "google/gemini-3-flash-preview";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-region",
};

interface MedicationInput {
  name: string;
  generic_name?: string;
  composition?: { salt: string; strength: string }[];
  dosage?: string;
  frequency?: string;
  timing?: string;
  type?: string; // medication | supplement | vitamin | herbal
}

interface CheckRequest {
  user_id: string;
  medications: MedicationInput[];
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  try {
    if (!OPENROUTER_API_KEY) {
      throw new Error("OPENROUTER_API_KEY not configured");
    }

    const body: CheckRequest = await req.json();
    const { user_id, medications } = body;

    if (!user_id) throw new Error("user_id is required");
    if (!medications || medications.length === 0) {
      return new Response(
        JSON.stringify({
          interactions: [],
          duplicate_ingredients: [],
          total_daily_intake: {},
          optimal_timing_schedule: {},
          overall_safety: "safe",
          summary: "No medications to check.",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    console.log(
      `[check-interactions] Checking ${medications.length} medications for user ${user_id}`
    );

    // Build detailed medication descriptions for AI
    const medDescriptions = medications
      .map((med, i) => {
        const comp = med.composition
          ?.map((c) => `${c.salt} ${c.strength}`)
          .join(" + ");
        let desc = `${i + 1}. ${med.name}`;
        if (comp) desc += ` (${comp})`;
        else if (med.generic_name) desc += ` (${med.generic_name})`;
        if (med.dosage) desc += ` — ${med.dosage}`;
        if (med.frequency) desc += ` ${med.frequency}`;
        if (med.timing) desc += ` [${med.timing}]`;
        if (med.type && med.type !== "medication")
          desc += ` {${med.type}}`;
        return desc;
      })
      .join("\n");

    const prompt = `You are a clinical pharmacist specializing in drug interactions. Analyze these medications being taken simultaneously by the same patient.

PATIENT'S ACTIVE MEDICATIONS:
${medDescriptions}

THOROUGHLY CHECK FOR:
1. **Drug-Drug Interactions** — pharmacokinetic & pharmacodynamic interactions
2. **Drug-Supplement Interactions** — herbs/supplements affecting drug metabolism
3. **Duplicate Ingredients** — same active ingredient from multiple sources (risk of overdose)
4. **Absorption Interference** — minerals blocking absorption (e.g., calcium blocks iron, zinc blocks copper)
5. **Timing Conflicts** — medications that should not be taken together vs separately
6. **Cumulative Dose Risks** — total daily intake exceeding safe limits for any shared ingredient

CONTEXT:
- Patient is likely in India (consider Indian brands and formulations)
- Consider both prescription drugs and OTC supplements
- Check B-vitamin total daily intake across all supplements
- Check mineral interactions (calcium/iron/zinc competition)
- Check herb-drug interactions (e.g., Milk Thistle with CYP450 substrates)

Return ONLY valid JSON (no markdown):
{
  "interactions": [
    {
      "drug1": "medication name",
      "drug2": "medication name",
      "severity": "high|moderate|low|info",
      "type": "drug-drug|drug-supplement|duplicate|absorption|timing",
      "description": "plain English explanation of the interaction",
      "recommendation": "what to do about it",
      "evidence_level": "established|theoretical|case_reports"
    }
  ],
  "duplicate_ingredients": [
    {
      "ingredient": "Vitamin B12",
      "sources": ["Supplement A 2.2mcg", "Supplement B 1.5mcg"],
      "total_daily": "7.4mcg",
      "safe_limit": "No UL established",
      "status": "safe|caution|excess"
    }
  ],
  "total_daily_intake": {
    "IngredientName": {
      "total": "calculation",
      "safe_limit": "limit or 'No UL'",
      "status": "safe|caution|excess"
    }
  },
  "optimal_timing_schedule": {
    "morning_empty_stomach": ["med names that should be taken on empty stomach"],
    "morning_with_food": ["med names to take with breakfast"],
    "afternoon": ["if any"],
    "evening_with_food": ["med names to take with dinner"],
    "bedtime": ["if any"]
  },
  "overall_safety": "safe|caution|concern",
  "summary": "1-2 sentence plain English summary of the most important finding"
}

Be accurate and evidence-based. For high-severity interactions, cite the mechanism.
If no significant interactions exist, still provide timing optimization.`;

    console.log(`[check-interactions] Calling ${MODEL}...`);

    const response = await fetch(
      "https://openrouter.ai/api/v1/chat/completions",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
          "HTTP-Referer": "https://healthguard.app",
          "X-Title": "HealthGuard Drug Interaction Checker",
        },
        body: JSON.stringify({
          model: MODEL,
          messages: [{ role: "user", content: prompt }],
          max_tokens: 4000,
          temperature: 0.2,
        }),
      }
    );

    console.log(`[check-interactions] AI response: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error("[check-interactions] AI error:", errorText);
      throw new Error(
        `AI check failed (${response.status}): ${errorText.substring(0, 300)}`
      );
    }

    const aiResult = await response.json();
    const rawContent = aiResult.choices?.[0]?.message?.content ?? "";
    const tokensUsed = aiResult.usage ?? {};

    console.log(`[check-interactions] Tokens: ${JSON.stringify(tokensUsed)}`);

    // Parse response
    let result: any;
    try {
      let jsonStr = rawContent.trim();
      if (jsonStr.startsWith("```")) {
        jsonStr = jsonStr
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```\s*$/, "");
      }
      const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        result = JSON.parse(jsonMatch[0]);
      } else {
        result = JSON.parse(jsonStr);
      }
    } catch (parseError) {
      console.error("[check-interactions] Parse error:", parseError);
      throw new Error(
        `Failed to parse AI response: ${rawContent.substring(0, 200)}`
      );
    }

    // Ensure all expected fields exist
    const safeResult = {
      interactions: result.interactions || [],
      duplicate_ingredients: result.duplicate_ingredients || [],
      total_daily_intake: result.total_daily_intake || {},
      optimal_timing_schedule: result.optimal_timing_schedule || {},
      overall_safety: result.overall_safety || "safe",
      summary: result.summary || "Analysis complete.",
    };

    // Sort interactions by severity
    const severityOrder: Record<string, number> = {
      high: 0,
      moderate: 1,
      low: 2,
      info: 3,
    };
    safeResult.interactions.sort(
      (a: any, b: any) =>
        (severityOrder[a.severity] ?? 4) - (severityOrder[b.severity] ?? 4)
    );

    console.log(
      `[check-interactions] DONE: ${safeResult.interactions.length} interactions found, safety=${safeResult.overall_safety}`
    );

    return new Response(JSON.stringify(safeResult), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err) {
    console.error("[check-interactions] Error:", err);
    return new Response(JSON.stringify({ error: (err as Error).message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
