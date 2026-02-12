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

interface RequestBody {
  profileSummary: ProfileSummary;
  tests: {
    essential: { name: string; key: string }[];
    recommended: { name: string; key: string; reasons: string[] }[];
    optional: { name: string; key: string }[];
  };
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
    const { profileSummary, tests } = body;

    // Build prompt
    const prompt = buildPrompt(profileSummary, tests);

    // Call Claude API
    const claudeResponse = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": CLAUDE_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-4-20250514",
        max_tokens: 1024,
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
    const rawText = claudeData.content?.[0]?.text ?? "";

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

function buildPrompt(profile: ProfileSummary, tests: RequestBody["tests"]): string {
  const conditionsList = profile.conditions.length > 0
    ? profile.conditions.join(", ")
    : "None reported";

  const familyList = profile.familyConditions.length > 0
    ? profile.familyConditions.join(", ")
    : "None reported";

  const recommendedList = tests.recommended
    .map((t) => `- ${t.name} (Reason: ${t.reasons.join("; ")})`)
    .join("\n");

  const essentialList = tests.essential.map((t) => `- ${t.name}`).join("\n");
  const optionalList = tests.optional.map((t) => `- ${t.name}`).join("\n");

  let womensNote = "";
  if (profile.womensHealth) {
    womensNote = `\nWomen's Health: PCOD: ${profile.womensHealth.pcod ? "Yes" : "No"}, Menopause Status: ${profile.womensHealth.menopause}`;
  }

  return `You are a preventive health advisor. Based on the following health profile, provide a personalized summary of why these screening tests are recommended.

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

RECOMMENDED TESTS:

Essential (for all adults):
${essentialList}

Recommended (based on risk factors):
${recommendedList || "None triggered"}

Optional (wellness optimization):
${optionalList}

Please respond in EXACTLY this JSON format (no markdown, no code fences):
{
  "summary": "A 2-3 sentence personalized health screening overview explaining the key focus areas for this person.",
  "tierNotes": {
    "essential": "One sentence about why the essential panel matters for this person specifically.",
    "recommended": "One sentence about the key risk factors that triggered the recommended tests.",
    "optional": "One sentence about what the optional tests can reveal for wellness optimization."
  },
  "observations": "1-2 sentences with any additional health observations or lifestyle suggestions relevant to this person's profile."
}

Important:
- Be warm, empathetic, and encouraging. Use "you/your" language.
- Do NOT diagnose. Use phrases like "your profile suggests", "it may be helpful to monitor".
- Keep each field concise (1-3 sentences max).
- Return ONLY valid JSON, no other text.`;
}

function parseClaudeResponse(raw: string): {
  summary: string | null;
  tierNotes: { essential: string; recommended: string; optional: string } | null;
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
