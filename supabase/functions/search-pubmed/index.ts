// ============================================
// search-pubmed — Research Module
// Searches PubMed via E-utilities API and
// returns structured paper metadata
// ============================================

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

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

// ========== PubMed API Config ==========
const PUBMED_BASE = "https://eutils.ncbi.nlm.nih.gov/entrez/eutils";
const MAX_RESULTS = 15; // Fetch up to 15 papers
const DEFAULT_YEARS = 5; // Search last 5 years by default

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

// ========== Helpers ==========

/**
 * Build a smart PubMed query from user input.
 * Adds filters for recency, article type, and human studies.
 */
function buildPubMedQuery(
  query: string,
  searchType: string,
  yearsBack: number = DEFAULT_YEARS
): string {
  // Base query
  let q = query.trim();

  // Add type-specific refinements
  switch (searchType) {
    case "supplement":
      q += " AND (supplement OR supplementation OR nutraceutical)";
      break;
    case "condition":
      q += " AND (treatment OR management OR therapy OR diagnosis)";
      break;
    case "interaction":
      q += " AND (interaction OR combination OR coadministration)";
      break;
    case "lifestyle":
      q += " AND (lifestyle OR diet OR exercise OR sleep OR intervention)";
      break;
    case "lab_test":
      q += " AND (biomarker OR laboratory OR diagnostic test OR reference range)";
      break;
  }

  // Date filter: last N years
  const minDate = new Date();
  minDate.setFullYear(minDate.getFullYear() - yearsBack);
  const minDateStr = `${minDate.getFullYear()}/${String(minDate.getMonth() + 1).padStart(2, "0")}/${String(minDate.getDate()).padStart(2, "0")}`;
  q += ` AND ("${minDateStr}"[Date - Publication] : "3000"[Date - Publication])`;

  // Prefer human studies
  q += " AND humans[MeSH Terms]";

  return q;
}

/**
 * Search PubMed IDs using esearch.
 */
async function searchPubMedIds(query: string, maxResults: number): Promise<string[]> {
  const params = new URLSearchParams({
    db: "pubmed",
    term: query,
    retmax: String(maxResults),
    sort: "relevance",
    retmode: "json",
  });

  const url = `${PUBMED_BASE}/esearch.fcgi?${params}`;
  console.log(`[search-pubmed] esearch URL: ${url.substring(0, 200)}...`);

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`PubMed esearch failed: HTTP ${response.status}`);
  }

  const data = await response.json();
  const idList = data?.esearchresult?.idlist ?? [];
  console.log(`[search-pubmed] Found ${idList.length} PubMed IDs`);
  return idList;
}

/**
 * Fetch full paper details using efetch (XML).
 */
async function fetchPaperDetails(pmids: string[]): Promise<PubMedPaper[]> {
  if (pmids.length === 0) return [];

  const params = new URLSearchParams({
    db: "pubmed",
    id: pmids.join(","),
    retmode: "xml",
    rettype: "abstract",
  });

  const url = `${PUBMED_BASE}/efetch.fcgi?${params}`;
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`PubMed efetch failed: HTTP ${response.status}`);
  }

  const xml = await response.text();
  return parsePubMedXML(xml);
}

/**
 * Parse PubMed XML response into structured papers.
 * Uses regex-based extraction (no XML parser needed in Deno edge).
 */
function parsePubMedXML(xml: string): PubMedPaper[] {
  const papers: PubMedPaper[] = [];

  // Split into individual articles
  const articleRegex = /<PubmedArticle>([\s\S]*?)<\/PubmedArticle>/g;
  let match;

  while ((match = articleRegex.exec(xml)) !== null) {
    const article = match[1];

    // PMID
    const pmidMatch = article.match(/<PMID[^>]*>(\d+)<\/PMID>/);
    const pmid = pmidMatch?.[1] ?? "";

    // Title
    const titleMatch = article.match(/<ArticleTitle>([\s\S]*?)<\/ArticleTitle>/);
    let title = titleMatch?.[1] ?? "Untitled";
    // Clean HTML tags from title
    title = title.replace(/<[^>]+>/g, "").trim();

    // Authors
    const authors: string[] = [];
    const authorRegex = /<Author[^>]*>[\s\S]*?<LastName>(.*?)<\/LastName>[\s\S]*?<ForeName>(.*?)<\/ForeName>[\s\S]*?<\/Author>/g;
    let authorMatch;
    while ((authorMatch = authorRegex.exec(article)) !== null) {
      authors.push(`${authorMatch[2]} ${authorMatch[1]}`);
      if (authors.length >= 5) break; // Limit to first 5 authors
    }

    // Journal
    const journalMatch = article.match(/<Title>([\s\S]*?)<\/Title>/);
    const journal = journalMatch?.[1]?.trim() ?? "Unknown Journal";

    // Year
    const yearMatch = article.match(/<PubDate>[\s\S]*?<Year>(\d{4})<\/Year>/);
    const year = yearMatch?.[1] ?? "";

    // Abstract
    const abstractMatch = article.match(/<Abstract>([\s\S]*?)<\/Abstract>/);
    let abstractText = "";
    if (abstractMatch) {
      // Extract text from abstract sections
      const textRegex = /<AbstractText[^>]*>([\s\S]*?)<\/AbstractText>/g;
      const parts: string[] = [];
      let textMatch;
      while ((textMatch = textRegex.exec(abstractMatch[1])) !== null) {
        const labelMatch = textMatch[0].match(/Label="([^"]+)"/);
        const label = labelMatch?.[1];
        const text = textMatch[1].replace(/<[^>]+>/g, "").trim();
        if (label) {
          parts.push(`${label}: ${text}`);
        } else {
          parts.push(text);
        }
      }
      abstractText = parts.join("\n");
      if (!abstractText) {
        // Fallback: try getting raw abstract text
        abstractText = abstractMatch[1].replace(/<[^>]+>/g, "").trim();
      }
    }

    // DOI
    const doiMatch = article.match(/<ArticleId IdType="doi">(.*?)<\/ArticleId>/);
    const doi = doiMatch?.[1] ?? null;

    // Publication types
    const pubTypes: string[] = [];
    const pubTypeRegex = /<PublicationType>(.*?)<\/PublicationType>/g;
    let ptMatch;
    while ((ptMatch = pubTypeRegex.exec(article)) !== null) {
      pubTypes.push(ptMatch[1]);
    }

    // MeSH terms
    const meshTerms: string[] = [];
    const meshRegex = /<DescriptorName[^>]*>(.*?)<\/DescriptorName>/g;
    let meshMatch;
    while ((meshMatch = meshRegex.exec(article)) !== null) {
      meshTerms.push(meshMatch[1]);
      if (meshTerms.length >= 10) break; // Limit MeSH terms
    }

    if (pmid) {
      papers.push({
        pmid,
        title,
        authors,
        journal,
        year,
        abstract: abstractText,
        doi,
        pub_type: pubTypes,
        mesh_terms: meshTerms,
      });
    }
  }

  return papers;
}

// ========== MAIN ==========
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: CORS_HEADERS });
  }

  const startTime = Date.now();

  try {
    const body = await req.json();
    const { query, search_type, max_results, years_back } = body;

    if (!query || typeof query !== "string" || query.trim().length < 3) {
      return corsError("Query must be at least 3 characters", 400);
    }

    const searchType = search_type || "general";
    const maxResults = Math.min(max_results || MAX_RESULTS, 20);
    const yearsBack = years_back || DEFAULT_YEARS;

    console.log(`[search-pubmed] Query: "${query}", type: ${searchType}, max: ${maxResults}, years: ${yearsBack}`);

    // Build smart query
    const pubmedQuery = buildPubMedQuery(query, searchType, yearsBack);
    console.log(`[search-pubmed] PubMed query: ${pubmedQuery.substring(0, 200)}...`);

    // Step 1: Search for PMIDs
    const pmids = await searchPubMedIds(pubmedQuery, maxResults);

    if (pmids.length === 0) {
      // Retry with simpler query (no type refinements)
      console.log("[search-pubmed] No results. Retrying with simpler query...");
      const simpleQuery = `${query.trim()} AND humans[MeSH Terms]`;
      const retryPmids = await searchPubMedIds(simpleQuery, maxResults);

      if (retryPmids.length === 0) {
        const elapsed = Math.round((Date.now() - startTime) / 1000);
        return corsJson({
          success: true,
          papers: [],
          papers_found: 0,
          query_used: pubmedQuery,
          elapsed_seconds: elapsed,
        });
      }

      // Fetch details for retry results
      const papers = await fetchPaperDetails(retryPmids);
      const elapsed = Math.round((Date.now() - startTime) / 1000);

      console.log(`[search-pubmed] Retry found ${papers.length} papers in ${elapsed}s`);

      return corsJson({
        success: true,
        papers,
        papers_found: papers.length,
        query_used: simpleQuery,
        elapsed_seconds: elapsed,
      });
    }

    // Step 2: Fetch paper details
    // Small delay to respect PubMed rate limit (3 req/sec without API key)
    await new Promise((r) => setTimeout(r, 350));
    const papers = await fetchPaperDetails(pmids);

    const elapsed = Math.round((Date.now() - startTime) / 1000);
    console.log(`[search-pubmed] Found ${papers.length} papers with abstracts in ${elapsed}s`);

    return corsJson({
      success: true,
      papers,
      papers_found: papers.length,
      query_used: pubmedQuery,
      elapsed_seconds: elapsed,
    });
  } catch (err) {
    console.error("[search-pubmed] Fatal error:", err);
    return corsError(
      `PubMed search failed: ${err instanceof Error ? err.message : String(err)}`
    );
  }
});
