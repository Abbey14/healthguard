// supabase/functions/ai-health-summary/index.ts
// Deno Edge Function — generates personalized health summary using Claude API
// Deploy: supabase functions deploy ai-health-summary
// Secret: supabase secrets set CLAUDE_API_KEY=sk-ant-...

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const CLAUDE_API_KEY = Deno.env.get("CLAUDE_API_KEY");

// CORS headers — INLINED, not imported
const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-region",
};

interface ProfileSummary {
  age: number;
  sex: string;
  bmi: number | null;
  conditions: string[];
  familyConditions: string[];
  lifestyle: {
    diet: string;
    smoking: string;
    alcohol: string;
    exercise: string;
  };
  womensHealth?: {
    pcod: boolean;
    menopause: string;
  };
}

interface BiomarkerContext {
  abnormalResults: { name: string; value: string; status: string; date: string }[];
  medicationMonitoring: { medication: string; requiredTests: string[] }[];
  weakPillars: { pillar: string; score: number }[];
  stalledTargets: { biomarker: string; status: string }[];
  coveredTestCount: number;
}

interface RequestBody {
  profileSummary: ProfileSummary;
  tests: {
    essential: { name: string; key: string; urgency?: string; lastTested?: string }[];
    recommended: { name: string; key: string; reasons?: string[]; urgency?: string; lastTested?: string }[];
    optional: { name: string; key: string }[];
    covered?: { name: string; key: string; lastTested?: string; lastValue?: string }[];
  };
  biomarkerContext?: BiomarkerContext;
}

Deno.serve(async (req: Request) => {
  // Handle CORS preflight — MUST be first
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  try {
    if (!CLAUDE_API_KEY) {
      console.error("CLAUDE_API_KEY not set");
      return new Response(
        JSON.stringify({
          summary: null,
          tierNotes: null,
          observations: null,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    const body: RequestBody = await req.json();
    const { profileSummary, tests, biomarkerContext } = body;

    // Build prompt
    const prompt = buildPrompt(profileSummary, tests, biomarkerContext);

    // Call Claude API
    const claudeResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": CLAUDE_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        // Direct Anthropic API (this function bypasses _shared/openrouter.ts).
        // Do NOT send `temperature` here — the 5-series rejects it with a 400.
        model: "claude-sonnet-5",
        // Sonnet 5 runs adaptive thinking by default and those tokens count
        // against max_tokens, so 1024 could be spent before any text is emitted.
        max_tokens: 4096,
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
      }),
    });

    if (!claudeResponse.ok) {
      const errText = await claudeResponse.text();
      console.error("Claude API error:", claudeResponse.status, errText);
      return new Response(
        JSON.stringify({
          summary: null,
          tierNotes: null,
          observations: null,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    const claudeData = await claudeResponse.json();
    // Join every text block. content[0] is a THINKING block on the 5-series,
    // which has no `.text` — indexing [0] alone would silently yield "".
    const rawText = (claudeData.content ?? [])
      .map((c: { text?: string }) => c.text ?? "")
      .join("");

    // Parse the structured response
    const parsed = parseClaudeResponse(rawText);

    return new Response(JSON.stringify(parsed), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (err) {
    console.error("Edge function error:", err);
    return new Response(
      JSON.stringify({
        summary: null,
        tierNotes: null,
        observations: null,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  }
});

function buildPrompt(
  profile: ProfileSummary,
  tests: RequestBody["tests"],
  biomarkerContext?: BiomarkerContext,
): string {
  const conditionsList = profile.conditions.length > 0
    ? profile.conditions.join(", ")
    : "None reported";

  const familyList = profile.familyConditions.length > 0
    ? profile.familyConditions.join(", ")
    : "None reported";

  const recommendedList = tests.recommended
    .map((t) => {
      const reasons = t.reasons ? ` (Reason: ${t.reasons.join("; ")})` : "";
      const urgency = t.urgency && t.urgency !== "low" ? ` [${t.urgency.toUpperCase()}]` : "";
      const lastTested = t.lastTested ? ` — Last tested: ${t.lastTested}` : "";
      return `- ${t.name}${urgency}${reasons}${lastTested}`;
    })
    .join("\n");

  const essentialList = tests.essential
    .map((t) => {
      const urgency = t.urgency && t.urgency !== "low" ? ` [${t.urgency.toUpperCase()}]` : "";
      const lastTested = t.lastTested ? ` — Last tested: ${t.lastTested}` : "";
      return `- ${t.name}${urgency}${lastTested}`;
    })
    .join("\n");

  const optionalList = tests.optional.map((t) => `- ${t.name}`).join("\n");

  // Build covered tests list
  let coveredSection = "";
  if (tests.covered && tests.covered.length > 0) {
    const coveredList = tests.covered
      .map((t) => {
        const lastTested = t.lastTested ? ` — Last tested: ${t.lastTested}` : "";
        const lastValue = t.lastValue ? ` (${t.lastValue})` : "";
        return `- ${t.name}${lastValue}${lastTested}`;
      })
      .join("\n");
    coveredSection = `\nAlready Covered (recent normal results, no action needed):\n${coveredList}\n`;
  }

  let womensNote = "";
  if (profile.womensHealth) {
    womensNote = `\nWomen's Health: PCOD: ${profile.womensHealth.pcod ? "Yes" : "No"}, Menopause Status: ${profile.womensHealth.menopause}`;
  }

  // Build biomarker context section
  let biomarkerSection = "";
  if (biomarkerContext) {
    const parts: string[] = [];

    if (biomarkerContext.abnormalResults.length > 0) {
      const abnormalList = biomarkerContext.abnormalResults
        .map((r) => `  - ${r.name}: ${r.value} (${r.status}, tested ${r.date})`)
        .join("\n");
      parts.push(`Recent Abnormal Results:\n${abnormalList}`);
    }

    if (biomarkerContext.medicationMonitoring.length > 0) {
      const medList = biomarkerContext.medicationMonitoring
        .map((m) => `  - ${m.medication}: requires ${m.requiredTests.join(", ")}`)
        .join("\n");
      parts.push(`Medication Monitoring Needs:\n${medList}`);
    }

    if (biomarkerContext.weakPillars.length > 0) {
      const pillarList = biomarkerContext.weakPillars
        .map((p) => `  - ${p.pillar}: ${p.score}/100`)
        .join("\n");
      parts.push(`Weak Health Score Pillars (below 50):\n${pillarList}`);
    }

    if (biomarkerContext.stalledTargets.length > 0) {
      const targetList = biomarkerContext.stalledTargets
        .map((t) => `  - ${t.biomarker}: ${t.status}`)
        .join("\n");
      parts.push(`Stalled/Worsened Treatment Targets:\n${targetList}`);
    }

    if (biomarkerContext.coveredTestCount > 0) {
      parts.push(`Tests Already Covered by Recent Results: ${biomarkerContext.coveredTestCount}`);
    }

    if (parts.length > 0) {
      biomarkerSection = `\nHEALTH DATA INSIGHTS:\n${parts.join("\n\n")}\n`;
    }
  }

  return `You are a preventive health advisor. Based on the following health profile and medical data, provide a personalized summary of why these screening tests are recommended.

HEALTH PROFILE:
- Age: ${profile.age}
- Sex: ${profile.sex}
- BMI: ${profile.bmi !== null ? profile.bmi.toFixed(1) : "Not recorded"}
- Medical Conditions: ${conditionsList}
- Family History: ${familyList}
- Diet: ${profile.lifestyle.diet}
- Smoking: ${profile.lifestyle.smoking}
- Alcohol: ${profile.lifestyle.alcohol}
- Exercise: ${profile.lifestyle.exercise}${womensNote}
${biomarkerSection}
RECOMMENDED TESTS:

Essential (core health panel):
${essentialList}

Recommended (based on risk factors):
${recommendedList || "None triggered"}

Optional (wellness optimization):
${optionalList}
${coveredSection}
Please respond in EXACTLY this JSON format (no markdown, no code fences):
{
  "summary": "A 2-3 sentence personalized health screening overview explaining the key focus areas for this person. If there are abnormal results or medication monitoring needs, mention them specifically.",
  "tierNotes": {
    "essential": "One sentence about why the essential panel matters for this person specifically. Reference any urgent or overdue tests.",
    "recommended": "One sentence about the key risk factors that triggered the recommended tests. Mention medication monitoring or abnormal results if applicable.",
    "optional": "One sentence about what the optional tests can reveal for wellness optimization."${tests.covered && tests.covered.length > 0 ? ',\n    "covered": "One sentence explaining which tests are already covered by recent normal results and when they should be retested."' : ""}
  },
  "observations": "1-2 sentences with additional health observations. If health data is available, reference specific findings (abnormal biomarkers, weak health pillars, stalled treatment targets). Include lifestyle suggestions relevant to this person's profile."
}

Important:
- Be warm, empathetic, and encouraging. Use "you/your" language.
- Do NOT diagnose. Use phrases like "your profile suggests", "it may be helpful to monitor".
- If abnormal results are present, mention them specifically but reassuringly.
- If medication monitoring is needed, explain why these tests matter for safe medication use.
- Keep each field concise (1-3 sentences max).
- Return ONLY valid JSON, no other text.`;
}

function parseClaudeResponse(raw: string): {
  summary: string | null;
  tierNotes: { essential: string; recommended: string; optional: string; covered?: string } | null;
  observations: string | null;
} {
  try {
    // Strip any markdown code fences if present
    let cleaned = raw.trim();
    if (cleaned.startsWith("```")) {
      cleaned = cleaned.replace(/^```(?:json)?\s*/, "").replace(/\s*```$/, "");
    }

    const parsed = JSON.parse(cleaned);
    return {
      summary: parsed.summary ?? null,
      tierNotes: parsed.tierNotes ?? null,
      observations: parsed.observations ?? null,
    };
  } catch (err) {
    console.error("Failed to parse Claude response:", err, "Raw:", raw);
    return {
      summary: null,
      tierNotes: null,
      observations: null,
    };
  }
}
