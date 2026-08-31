// ============================================
// synthesize-research — Research Module
// AI synthesis of PubMed papers with
// patient-personalized interpretation
// ============================================

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { callOpenRouter, estimateCost, getModelJsonInstruction } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";

// ========== CORS ==========
const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-region",
};

function corsJson(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function corsError(message: string, status = 500): Response {
  return corsJson({ error: message }, status);
}

// ========== CONFIG ==========
const MODEL = "anthropic/claude-sonnet-5";

// ========== Types ==========
interface PubMedPaper {
  pmid: string;
  title: string;
  authors: string[];
  journal: string;
  year: string;
  abstract: string;
  doi: string | null;
  pub_type: string[];
  mesh_terms: string[];
}

// ========== MAIN ==========
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }

  const startTime = Date.now();

  // Extract user_id from auth header for smart routing
  let userId: string | undefined;
  try {
    const authHeader = req.headers.get("Authorization");
    if (authHeader) {
      const { data: { user } } = await createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } },
      ).auth.getUser();
      userId = user?.id;
    }
  } catch { /* fallback to no user_id */ }

  try {
    const body = await req.json();
    const { query, papers, patient_context, search_type } = body;

    if (!query || !papers || !Array.isArray(papers)) {
      return corsError("Missing query or papers array", 400);
    }

    if (papers.length === 0) {
      return corsJson({
        success: true,
        synthesis: {
          summary: "No research papers were found for this query. Try broadening your search terms or using different keywords.",
          evidence_strength: "none",
          key_findings: [],
          dosage_insights: [],
          indian_studies: [],
          synergies: [],
          conflicts: [],
          limitations: [],
          sources: [],
          personalized_interpretation: null,
        },
        model_used: MODEL,
        cost_usd: 0,
        elapsed_seconds: 0,
      });
    }

    console.log(`[synthesize-research] Synthesizing ${papers.length} papers for query: "${query}"`);

    // Build papers context for the prompt
    const papersContext = (papers as PubMedPaper[])
      .map((p, i) => {
        const authorStr = p.authors.length > 0
          ? p.authors.slice(0, 3).join(", ") + (p.authors.length > 3 ? " et al." : "")
          : "Unknown authors";
        const pubTypes = p.pub_type.length > 0 ? ` [${p.pub_type.join(", ")}]` : "";

        return `--- PAPER ${i + 1} ---
PMID: ${p.pmid}
Title: ${p.title}
Authors: ${authorStr}
Journal: ${p.journal} (${p.year})${pubTypes}
${p.doi ? `DOI: ${p.doi}` : ""}
Abstract:
${p.abstract || "No abstract available."}
MeSH: ${p.mesh_terms.slice(0, 5).join(", ") || "N/A"}`;
      })
      .join("\n\n");

    const systemPrompt = `You are a medical research analyst at DocAway, synthesizing PubMed research papers for an Indian patient. Your synthesis must be:
1. Evidence-based — cite specific papers by PMID
2. Practical — focus on actionable insights
3. Honest — clearly state evidence strength and limitations
4. Patient-friendly — use simple language with medical terms explained
5. India-aware — note any Indian-specific studies, brands, or context

EVIDENCE STRENGTH SCORING:
- "strong" (8-10): Multiple RCTs, meta-analyses, or systematic reviews with consistent results
- "moderate" (5-7): Some RCTs or well-designed observational studies with general agreement
- "emerging" (3-4): Limited studies, mostly observational or pilot data, promising but needs more research
- "traditional" (2-3): Based on traditional medicine with some modern validation
- "weak" (1-2): Very limited evidence, mostly case reports or in-vitro studies
- "conflicting": Studies show mixed or contradictory results
- "none": No relevant evidence found

${getModelJsonInstruction(MODEL)}`;

    let userPrompt = `Synthesize these research papers on the topic: "${query}"

${papersContext}

`;

    // Add patient context if available for personalization
    if (patient_context) {
      userPrompt += `\nPATIENT CONTEXT (use for personalized interpretation):
${patient_context}

When providing personalized interpretation, reference specific findings that are relevant to THIS patient's conditions, medications, body composition, or lifestyle.
`;
    }

    userPrompt += `Return ONLY this JSON:
{
  "summary": "2-3 paragraph synthesis of what the research shows. Start with the strongest evidence, then emerging findings. Use simple language. Mention specific study types (RCT, meta-analysis, etc.).",
  "evidence_strength": "strong|moderate|emerging|traditional|weak|conflicting|none",
  "evidence_score": 7,
  "key_findings": [
    {
      "finding": "Clear statement of what was found",
      "source_pmids": ["12345678"],
      "study_type": "RCT|meta-analysis|observational|review|case-study",
      "sample_size": "e.g., 1200 participants",
      "confidence": "high|moderate|low"
    }
  ],
  "dosage_insights": [
    {
      "substance": "Name",
      "dosage_range": "e.g., 1000-2000 IU/day",
      "optimal_form": "e.g., cholecalciferol (D3)",
      "timing": "e.g., with fatty meal",
      "duration": "e.g., 8-12 weeks for deficiency correction",
      "source_pmids": ["12345678"],
      "indian_brands": ["Brand1 ~Rs 300/month"]
    }
  ],
  "indian_studies": [
    {
      "finding": "What the Indian study found",
      "pmid": "12345678",
      "relevance": "Why this matters for Indian patients"
    }
  ],
  "synergies": [
    {
      "items": ["Item A", "Item B"],
      "benefit": "How they work better together",
      "mechanism": "Brief mechanism",
      "source_pmids": ["12345678"]
    }
  ],
  "conflicts": [
    {
      "items": ["Item A", "Item B"],
      "risk": "What could go wrong",
      "severity": "high|moderate|low",
      "source_pmids": ["12345678"]
    }
  ],
  "limitations": [
    "Specific limitation of the evidence — e.g., small sample sizes, short duration, mostly male participants"
  ],
  "sources": [
    {
      "pmid": "12345678",
      "title": "Short paper title",
      "authors": "First Author et al.",
      "year": "2024",
      "journal": "Journal Name",
      "relevance_score": 9,
      "study_type": "RCT"
    }
  ],
  "personalized_interpretation": ${patient_context ? '"How these findings specifically apply to this patient based on their health data. Reference their specific conditions, medications, or metrics."' : 'null'}
}`;

    const result = await callOpenRouter({
      model: MODEL,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      temperature: 0.3,
      max_tokens: 4000,
      timeout_ms: 60_000,
      user_id: userId,
    });

    if (!result.success || !result.content) {
      console.error(`[synthesize-research] API failed: ${result.error}`);
      return corsError(`Research synthesis failed: ${result.error}`, 500);
    }

    const synthesis = extractJSON<any>(result.content);
    if (!synthesis) {
      console.error("[synthesize-research] Failed to parse synthesis JSON");
      return corsError("Failed to parse research synthesis", 500);
    }

    const costUsd = estimateCost(MODEL, result.usage);
    const elapsed = Math.round((Date.now() - startTime) / 1000);

    console.log(
      `[synthesize-research] Done: ${synthesis.key_findings?.length ?? 0} findings, ` +
      `evidence: ${synthesis.evidence_strength}, ${elapsed}s, $${costUsd}`
    );

    return corsJson({
      success: true,
      synthesis,
      model_used: result.model,
      cost_usd: costUsd,
      elapsed_seconds: elapsed,
    });
  } catch (err) {
    console.error("[synthesize-research] Fatal error:", err);
    return corsError(
      `Internal error: ${err instanceof Error ? err.message : String(err)}`
    );
  }
});
