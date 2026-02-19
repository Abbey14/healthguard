// supabase/functions/identify-medicine/index.ts
// Deno Edge Function — Self-Growing Medicine Knowledge Base
// FLOW: Local DB match → AI Vision (if needed) → Auto-Save to DB
// Deploy: supabase functions deploy identify-medicine --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { VISION_MODEL, WEB_EXTRACTION_MODEL } from "../_shared/model-config.ts";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

// Gemini Flash for fast, cheap vision identification
const MODEL = VISION_MODEL;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-region",
};

interface IdentifyRequest {
  storage_path?: string;
  original_file_name?: string;
  user_id: string;
  // For crowd-sourced contributions / upserts
  contribute?: boolean;
  medicine_data?: Record<string, unknown>;
  // For web URL extraction
  web_url?: string;
}

interface ExtractedProduct {
  brand_name: string;
  product_type?: string;
  generic_name?: string;
  manufacturer?: string;
  generic_composition?: { salt: string; strength: string }[];
  dosage_form?: string;
  strength?: string;
  category?: string;
  is_otc?: boolean;
  batch_number?: string;
  expiry_date?: string;
  special_instructions?: string;
  pack_size?: string;
  mrp?: string;
  key_claims?: string[];
  notes?: string;
  common_usage?: string;
  food_interactions?: string;
  confidence: number;
}

// ==========================================================
// HELPER: Try to find medicine in local DB by brand name
// ==========================================================
async function findInLocalDB(supabase: any, brandName: string): Promise<any | null> {
  if (!brandName || brandName.length < 2) return null;

  // 1. Exact match (case-insensitive)
  const { data: exactMatch } = await supabase
    .from("medicines")
    .select("*")
    .ilike("brand_name", brandName)
    .limit(1)
    .maybeSingle();

  if (exactMatch) return exactMatch;

  // 2. Try aliases
  const { data: aliasMatch } = await supabase
    .from("medicines")
    .select("*")
    .contains("aliases", [brandName.toLowerCase()])
    .limit(1)
    .maybeSingle();

  if (aliasMatch) return aliasMatch;

  // 3. Fuzzy: starts-with on first word (only if 3+ chars)
  const brandBase = brandName.split(" ")[0];
  if (brandBase.length >= 3) {
    const { data: fuzzyMatches } = await supabase
      .from("medicines")
      .select("*")
      .ilike("brand_name", `${brandBase}%`)
      .limit(5);

    if (fuzzyMatches && fuzzyMatches.length > 0) {
      // Prefer exact first-word match
      const firstWordMatch = fuzzyMatches.find(
        (m: any) => m.brand_name.toLowerCase().split(" ")[0] === brandBase.toLowerCase()
      );
      return firstWordMatch || fuzzyMatches[0];
    }
  }

  return null;
}

// ==========================================================
// HELPER: Auto-save AI result to medicines DB
// ==========================================================
async function autoSaveToMedicinesDB(
  supabase: any,
  extracted: ExtractedProduct,
): Promise<string | null> {
  if (!extracted.brand_name || extracted.brand_name === "Unknown") return null;
  if (extracted.confidence < 50) return null;

  // Check if already exists
  const { data: existing } = await supabase
    .from("medicines")
    .select("id, scan_count")
    .ilike("brand_name", extracted.brand_name)
    .limit(1)
    .maybeSingle();

  if (existing) {
    // Increment scan_count on existing record
    await supabase
      .from("medicines")
      .update({
        scan_count: (existing.scan_count || 0) + 1,
        updated_at: new Date().toISOString(),
      })
      .eq("id", existing.id);

    console.log(`[identify-medicine] Existing medicine found, incremented scan_count: ${existing.id}`);
    return existing.id;
  }

  // Insert new medicine from AI identification
  const isSupplement = ["supplement", "vitamin", "herbal"].includes(extracted.product_type || "");

  const insertData: Record<string, unknown> = {
    brand_name: extracted.brand_name,
    manufacturer: extracted.manufacturer || null,
    generic_composition: extracted.generic_composition || [],
    drug_category: extracted.category || "other",
    medication_type: extracted.product_type || "medication",
    dosage_forms: extracted.dosage_form ? [extracted.dosage_form] : [],
    available_strengths: extracted.strength ? [extracted.strength] : [],
    common_usage: extracted.common_usage || null,
    food_interactions: extracted.food_interactions || null,
    is_otc: extracted.is_otc ?? !isSupplement,
    is_supplement: isSupplement,
    prescription_required: !isSupplement && !(extracted.is_otc ?? false),
    key_claims: extracted.key_claims || [],
    source: "ai_identified",
    scan_count: 1,
    contributed_by_user: false,
    verified: false,
    aliases: [],
  };

  const { data: inserted, error: insertError } = await supabase
    .from("medicines")
    .insert(insertData)
    .select("id")
    .single();

  if (insertError) {
    console.error("[identify-medicine] Auto-save insert error:", insertError.message);
    return null;
  }

  console.log(`[identify-medicine] Auto-saved NEW medicine to DB: ${inserted.id} (${extracted.brand_name})`);
  return inserted.id;
}

// ==========================================================
// MAIN SERVER
// ==========================================================
Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  try {
    if (!OPENROUTER_API_KEY) {
      throw new Error("OPENROUTER_API_KEY not configured");
    }

    const body: IdentifyRequest = await req.json();
    const { user_id } = body;

    if (!user_id) {
      throw new Error("user_id is required");
    }

    // Admin client for DB operations
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // ============================
    // BRANCH: Contribute / Upsert a medicine
    // ============================
    if (body.contribute && body.medicine_data) {
      console.log("[identify-medicine] Contributing medicine:", body.medicine_data.brand_name);

      const { data: existing } = await supabase
        .from("medicines")
        .select("id, scan_count")
        .ilike("brand_name", body.medicine_data.brand_name as string)
        .limit(1)
        .maybeSingle();

      if (existing) {
        // Upsert: update existing with any new data the user confirmed
        const updateData: Record<string, unknown> = {
          scan_count: (existing.scan_count || 0) + 1,
          updated_at: new Date().toISOString(),
        };

        // Only update fields that are provided and non-empty
        if (body.medicine_data.manufacturer) updateData.manufacturer = body.medicine_data.manufacturer;
        if (body.medicine_data.generic_composition &&
            (body.medicine_data.generic_composition as any[]).length > 0) {
          updateData.generic_composition = body.medicine_data.generic_composition;
        }
        if (body.medicine_data.common_usage) updateData.common_usage = body.medicine_data.common_usage;
        if (body.medicine_data.food_interactions) updateData.food_interactions = body.medicine_data.food_interactions;
        if (body.medicine_data.key_claims &&
            (body.medicine_data.key_claims as any[]).length > 0) {
          updateData.key_claims = body.medicine_data.key_claims;
        }

        await supabase.from("medicines").update(updateData).eq("id", existing.id);

        return new Response(
          JSON.stringify({ success: true, message: "Medicine updated", medicine_id: existing.id }),
          { headers: { ...corsHeaders, "Content-Type": "application/json" } },
        );
      }

      // Insert new
      const isSupplement = ["supplement", "vitamin", "herbal"].includes(
        (body.medicine_data.medication_type as string) || ""
      );

      const { data: inserted, error: insertError } = await supabase
        .from("medicines")
        .insert({
          brand_name: body.medicine_data.brand_name,
          manufacturer: body.medicine_data.manufacturer || null,
          generic_composition: body.medicine_data.generic_composition || [],
          drug_class: body.medicine_data.drug_class || null,
          drug_category: body.medicine_data.drug_category || "other",
          medication_type: body.medicine_data.medication_type || "medication",
          dosage_forms: body.medicine_data.dosage_forms || [],
          available_strengths: body.medicine_data.available_strengths || [],
          common_usage: body.medicine_data.common_usage || null,
          food_interactions: body.medicine_data.food_interactions || null,
          is_otc: body.medicine_data.is_otc || false,
          is_supplement: isSupplement || body.medicine_data.is_supplement || false,
          prescription_required: body.medicine_data.prescription_required ?? !isSupplement,
          aliases: body.medicine_data.aliases || [],
          key_claims: body.medicine_data.key_claims || [],
          source: "user_contributed",
          scan_count: 1,
          contributed_by_user: true,
          verified: false,
        })
        .select("id")
        .single();

      if (insertError) {
        console.error("[identify-medicine] Insert error:", insertError.message);
        throw insertError;
      }

      return new Response(
        JSON.stringify({ success: true, medicine_id: inserted.id }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ============================
    // BRANCH: Extract medicine details from web URL
    // ============================
    if (body.web_url) {
      console.log(`[identify-medicine] Web URL extraction: ${body.web_url}`);

      // Fetch the web page content
      let pageText = "";
      try {
        const pageResponse = await fetch(body.web_url, {
          headers: {
            "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          },
        });

        if (!pageResponse.ok) {
          throw new Error(`Failed to fetch URL: ${pageResponse.status}`);
        }

        const html = await pageResponse.text();
        // Strip HTML tags but keep text, limit to ~15000 chars
        pageText = html
          .replace(/<script[\s\S]*?<\/script>/gi, "")
          .replace(/<style[\s\S]*?<\/style>/gi, "")
          .replace(/<[^>]+>/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .substring(0, 15000);
      } catch (fetchErr) {
        console.error("[identify-medicine] URL fetch error:", fetchErr);
        throw new Error(`Could not fetch the URL: ${(fetchErr as Error).message}`);
      }

      if (!pageText || pageText.length < 50) {
        throw new Error("Could not extract enough content from the URL");
      }

      // Send to AI for extraction
      const webExtractPrompt = `You are a medicine/supplement identification AI. Extract ALL details from this web page content.

URL: ${body.web_url}

WEB PAGE CONTENT:
${pageText}

CRITICAL INSTRUCTIONS:
- Look for "Key Ingredients", "Composition", "Active Ingredients", "Each tablet/capsule contains" sections
- For generic_composition: Extract EVERY ingredient with its FULL NAME and strength
  Example: "Betaine Anhydrous 500mg" → {"salt": "Betaine Anhydrous (Trimethylglycine)", "strength": "500mg"}
  Example: "Vitamin B12 (Methylcobalamin) 2.2mcg" → {"salt": "Vitamin B12 (Methylcobalamin)", "strength": "2.2 mcg"}
  Example: "Paracetamol IP 650mg" → {"salt": "Paracetamol", "strength": "650mg"}
- The "salt" field MUST contain the ingredient name, NEVER leave it empty
- Include the chemical/scientific name in parentheses if available
- For supplements with many ingredients, include ALL of them (up to 15)

Extract:
1. Brand Name (exact product name, without "Buy" or site text)
2. Product Type: "medicine" | "supplement" | "vitamin" | "herbal" | "otc"
3. Generic Name (summary of active ingredients)
4. Manufacturer (company name)
5. Generic Composition — EVERY active ingredient with name AND strength
6. Dosage Form (tablet, capsule, syrup, powder, etc.)
7. Strength (overall strength if applicable)
8. Category: pain_relief | antibiotic | antidiabetic | antihypertensive | thyroid | cholesterol | vitamin | mineral | probiotic | antacid | antiallergic | antidepressant | cardiac | respiratory | gastrointestinal | dermatological | hormonal | anticoagulant | liver_support | joint_support | heart_health | immunity | digestive | protein | herbal | other
9. Whether it's OTC
10. Key claims / benefits from the page
11. Common Usage — what is it used for
12. Food Interactions — dietary notes if mentioned

Return ONLY valid JSON (no markdown, no explanation):
{
  "brand_name": "string",
  "product_type": "medicine | supplement | vitamin | herbal | otc",
  "generic_name": "string — full ingredient summary",
  "manufacturer": "string or null",
  "generic_composition": [{"salt": "INGREDIENT NAME (scientific name)", "strength": "amount with unit"}],
  "dosage_form": "string",
  "strength": "string or null",
  "category": "string",
  "is_otc": true/false,
  "key_claims": ["string"],
  "common_usage": "string or null",
  "food_interactions": "string or null",
  "notes": "string",
  "confidence": number (0-100)
}`;

      const webAiResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${OPENROUTER_API_KEY}`,
          "HTTP-Referer": "https://healthguard.app",
          "X-Title": "HealthGuard Medicine URL Extractor",
        },
        body: JSON.stringify({
          model: WEB_EXTRACTION_MODEL,
          messages: [{ role: "user", content: webExtractPrompt }],
          max_tokens: 2000,
          temperature: 0.1,
        }),
      });

      if (!webAiResponse.ok) {
        const errText = await webAiResponse.text();
        console.error("[identify-medicine] Web AI error:", errText);
        throw new Error(`AI extraction failed: ${webAiResponse.status}`);
      }

      const webAiResult = await webAiResponse.json();
      const webRawContent = webAiResult.choices?.[0]?.message?.content ?? "";

      let webExtracted: ExtractedProduct;
      try {
        let jsonStr = webRawContent.trim();
        if (jsonStr.startsWith("```")) {
          jsonStr = jsonStr.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
        }
        const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
        webExtracted = jsonMatch ? JSON.parse(jsonMatch[0]) : JSON.parse(jsonStr);
      } catch {
        console.error("[identify-medicine] Web JSON parse error:", webRawContent.substring(0, 200));
        throw new Error("Failed to parse AI response from web extraction");
      }

      // Try local DB match
      let matchedMedicine = null;
      let responseSource = "web_extracted";

      if (webExtracted.brand_name && webExtracted.brand_name !== "Unknown") {
        matchedMedicine = await findInLocalDB(supabase, webExtracted.brand_name);
        if (matchedMedicine) {
          responseSource = "local_db_match";
          await supabase.from("medicines").update({
            scan_count: (matchedMedicine.scan_count || 0) + 1,
            updated_at: new Date().toISOString(),
          }).eq("id", matchedMedicine.id);
        }
      }

      // Auto-save if no match
      if (!matchedMedicine && webExtracted.confidence >= 50) {
        const savedId = await autoSaveToMedicinesDB(supabase, webExtracted);
        if (savedId) {
          responseSource = "web_auto_saved";
          const { data: newMed } = await supabase.from("medicines").select("*").eq("id", savedId).single();
          if (newMed) matchedMedicine = newMed;
        }
      }

      const webResponse = {
        identified: webExtracted.confidence >= 30,
        extracted_data: {
          brand_name: webExtracted.brand_name || "Unknown",
          product_type: webExtracted.product_type || "medicine",
          generic_name: webExtracted.generic_name || null,
          manufacturer: webExtracted.manufacturer || null,
          generic_composition: webExtracted.generic_composition || [],
          dosage_form: webExtracted.dosage_form || null,
          strength: webExtracted.strength || null,
          category: webExtracted.category || "other",
          is_otc: webExtracted.is_otc ?? true,
          key_claims: webExtracted.key_claims || [],
          common_usage: webExtracted.common_usage || null,
          food_interactions: webExtracted.food_interactions || null,
          notes: webExtracted.notes || null,
        },
        matched_medicine: matchedMedicine,
        confidence: webExtracted.confidence || 0,
        source: responseSource,
      };

      console.log(`[identify-medicine] WEB DONE: brand=${webExtracted.brand_name}, source=${responseSource}`);

      return new Response(
        JSON.stringify(webResponse),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // ============================
    // MAIN: Identify medicine from photo
    // LOCAL-FIRST → AI FALLBACK → AUTO-SAVE
    // ============================
    const { storage_path, original_file_name } = body;

    if (!storage_path || !original_file_name) {
      throw new Error("storage_path and original_file_name are required for identification");
    }

    console.log("=== IDENTIFY MEDICINE ===");
    console.log(`[identify-medicine] File: ${original_file_name}`);
    console.log(`[identify-medicine] Path: ${storage_path}`);

    // --------------------------------------------------------
    // STEP 1: Download image from storage
    // --------------------------------------------------------
    const { data: fileData, error: downloadError } = await supabase
      .storage
      .from("medical-records")
      .download(storage_path);

    if (downloadError || !fileData) {
      const errMsg = downloadError?.message || downloadError?.error || JSON.stringify(downloadError);
      console.error("[identify-medicine] Storage download error:", errMsg);
      throw new Error(`Failed to download file: ${errMsg}`);
    }

    console.log(`[identify-medicine] Downloaded: ${fileData.type}, ${fileData.size} bytes`);

    // --------------------------------------------------------
    // STEP 2: Convert to base64 (chunked)
    // --------------------------------------------------------
    const arrayBuffer = await fileData.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);

    let binary = "";
    const chunkSize = 8192;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      const chunk = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
      binary += String.fromCharCode(...chunk);
    }
    const base64 = btoa(binary);

    // Determine MIME type
    let mimeType = fileData.type || "image/jpeg";
    if (mimeType === "application/octet-stream" || !mimeType.startsWith("image/")) {
      const ext = original_file_name.toLowerCase().split(".").pop();
      if (ext === "png") mimeType = "image/png";
      else if (ext === "webp") mimeType = "image/webp";
      else if (ext === "gif") mimeType = "image/gif";
      else mimeType = "image/jpeg";
    }

    // --------------------------------------------------------
    // STEP 3: Call AI for vision identification
    // --------------------------------------------------------
    const identificationPrompt = `You are a medicine and supplement identification AI. Analyze this image and extract details.

This could be:
- A MEDICINE (prescription or OTC drug)
- A SUPPLEMENT (vitamins, minerals, herbal, nutraceutical, protein)
- An AYURVEDIC/HOMEOPATHIC product

Extract the following from what you can see:

1. **Brand Name** (largest text on packaging — read it EXACTLY as printed)
2. **Product Type**: "medicine" | "supplement" | "vitamin" | "herbal" | "otc"
3. **Generic Name / Active Ingredients** (e.g., "Milk Thistle Extract 500mg (Silymarin 225mg)")
4. **Manufacturer** (the company name printed on packaging)
5. **Dosage/Strength** shown on the package
6. **Dosage Form** (tablet, capsule, syrup, powder, cream, drops, inhaler, etc.)
7. **Category**: pain_relief | antibiotic | antidiabetic | antihypertensive | thyroid | cholesterol | vitamin | mineral | probiotic | antacid | antiallergic | antidepressant | cardiac | respiratory | gastrointestinal | dermatological | hormonal | anticoagulant | liver_support | joint_support | heart_health | immunity | digestive | protein | herbal | other
8. **Whether it's OTC** (over-the-counter) or prescription
9. **Batch number** and **expiry date** (if visible)
10. **Pack size** (if visible, e.g., "30 tablets", "60 capsules")
11. **MRP** (if visible, in INR)
12. **Key claims** (e.g., "Vegan", "Sugar-free", "Liver detox", "GMP Certified")
13. **Any special instructions** on the packaging
14. **Common Usage** — what this medicine/supplement is typically used for (one line)
15. **Food Interactions** — any dietary notes, e.g., "Take on empty stomach", "Avoid grapefruit"

IMPORTANT — GENERIC COMPOSITION:
For generic_composition, extract ALL active ingredients with EXACT strengths as they appear.
Format: [{"salt": "Paracetamol", "strength": "650mg"}, {"salt": "Caffeine", "strength": "50mg"}]
For supplements with many ingredients, include the PRIMARY active ingredients (up to 8).

CONTEXT:
- Product may be Indian or imported (look for MRP in INR, Indian pharma company names)
- Common Indian supplement brands: Swisse, HealthKart, MuscleBlaze, NOW Foods, Himalaya, Dabur, Zandu, Patanjali, GNC, OZiva, Carbamide Forte, Healthvit, Kapiva, Wow, TrueBasics
- Common Indian medicine brands: Dolo, Crocin, Combiflam, Shelcal, Thyronorm, Glycomet, Pan, Augmentin, Ecosprin, etc.
- READ ALL TEXT visible in the image — product name, composition, ingredients list, warnings, manufacturer info

IMPORTANT RULES:
- NEVER return "Unknown" if there is ANY readable text in the image. Make your best assessment.
- If you can clearly read the brand name and composition, confidence should be 85-100
- If partially readable, confidence 50-84
- Only use confidence below 30 if the image is completely unreadable
- For generic_composition, list ALL active ingredients with exact strengths

Return ONLY valid JSON (no markdown, no explanation):
{
  "brand_name": "string",
  "product_type": "medicine | supplement | vitamin | herbal | otc",
  "generic_name": "string — full ingredient description",
  "manufacturer": "string or null",
  "generic_composition": [{"salt": "string", "strength": "string"}],
  "dosage_form": "string",
  "strength": "string",
  "category": "string — one of the categories above",
  "is_otc": true/false,
  "batch_number": "string or null",
  "expiry_date": "string or null",
  "pack_size": "string or null",
  "mrp": "string or null",
  "key_claims": ["string"],
  "special_instructions": "string or null",
  "common_usage": "string or null",
  "food_interactions": "string or null",
  "notes": "string — any extra observations",
  "confidence": number (0-100)
}`;

    const dataUrl = `data:${mimeType};base64,${base64}`;
    console.log(`[identify-medicine] Sending to ${MODEL}, payload ~${Math.round(dataUrl.length / 1024)}KB`);

    const openRouterResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://healthguard.app",
        "X-Title": "HealthGuard Medicine Identifier",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          {
            role: "user",
            content: [
              { type: "image_url", image_url: { url: dataUrl } },
              { type: "text", text: identificationPrompt },
            ],
          },
        ],
        max_tokens: 2000,
        temperature: 0.1,
      }),
    });

    console.log(`[identify-medicine] AI response status: ${openRouterResponse.status}`);

    if (!openRouterResponse.ok) {
      const errorText = await openRouterResponse.text();
      console.error("[identify-medicine] AI error:", openRouterResponse.status, errorText);
      return new Response(
        JSON.stringify({
          identified: false,
          extracted_data: { brand_name: "Unknown", confidence: 0 },
          matched_medicine: null,
          confidence: 0,
          source: "ai_failed",
          error: `AI identification failed (${openRouterResponse.status}): ${errorText.substring(0, 300)}`,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    const aiResult = await openRouterResponse.json();
    const rawContent = aiResult.choices?.[0]?.message?.content ?? "";
    const tokensUsed = aiResult.usage ?? {};

    console.log(`[identify-medicine] Tokens: ${JSON.stringify(tokensUsed)}`);
    console.log(`[identify-medicine] Raw AI (first 400): ${rawContent.substring(0, 400)}`);

    // --------------------------------------------------------
    // STEP 4: Parse AI response
    // --------------------------------------------------------
    let extracted: ExtractedProduct;
    try {
      let jsonStr = rawContent.trim();
      if (jsonStr.startsWith("```")) {
        jsonStr = jsonStr.replace(/^```(?:json)?\s*/i, "").replace(/\s*```\s*$/, "");
      }
      const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        extracted = JSON.parse(jsonMatch[0]);
      } else {
        extracted = JSON.parse(jsonStr);
      }
    } catch (parseError) {
      console.error("[identify-medicine] JSON parse error:", parseError);
      return new Response(
        JSON.stringify({
          identified: false,
          extracted_data: { brand_name: "Unknown", confidence: 0 },
          matched_medicine: null,
          confidence: 0,
          source: "ai_parse_error",
          error: `Failed to parse AI response: ${rawContent.substring(0, 200)}`,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } },
      );
    }

    // --------------------------------------------------------
    // STEP 5: Try local DB match with AI-extracted brand name
    // --------------------------------------------------------
    let matchedMedicine = null;
    let responseSource = "ai_identified";

    if (extracted.brand_name && extracted.brand_name !== "Unknown" && extracted.confidence >= 30) {
      matchedMedicine = await findInLocalDB(supabase, extracted.brand_name);

      if (matchedMedicine) {
        responseSource = "local_db_match";
        console.log(`[identify-medicine] LOCAL DB MATCH: ${matchedMedicine.brand_name} (id: ${matchedMedicine.id})`);

        // Increment scan_count
        await supabase
          .from("medicines")
          .update({
            scan_count: (matchedMedicine.scan_count || 0) + 1,
            updated_at: new Date().toISOString(),
          })
          .eq("id", matchedMedicine.id);
      }
    }

    // --------------------------------------------------------
    // STEP 6: Auto-save to DB if AI identified but no DB match
    // --------------------------------------------------------
    let autoSavedId: string | null = null;
    if (!matchedMedicine && extracted.confidence >= 50) {
      autoSavedId = await autoSaveToMedicinesDB(supabase, extracted);
      if (autoSavedId) {
        responseSource = "ai_auto_saved";
        // Fetch the newly saved record to return as matched_medicine
        const { data: newMed } = await supabase
          .from("medicines")
          .select("*")
          .eq("id", autoSavedId)
          .single();
        if (newMed) {
          matchedMedicine = newMed;
        }
      }
    }

    // --------------------------------------------------------
    // STEP 7: Build response
    // --------------------------------------------------------
    const response = {
      identified: extracted.confidence >= 30,
      extracted_data: {
        brand_name: extracted.brand_name || "Unknown",
        product_type: extracted.product_type || "medicine",
        generic_name: extracted.generic_name || null,
        manufacturer: extracted.manufacturer || null,
        generic_composition: extracted.generic_composition || [],
        dosage_form: extracted.dosage_form || null,
        strength: extracted.strength || null,
        category: extracted.category || "other",
        is_otc: extracted.is_otc ?? true,
        batch_number: extracted.batch_number || null,
        expiry_date: extracted.expiry_date || null,
        special_instructions: extracted.special_instructions || null,
        pack_size: extracted.pack_size || null,
        mrp: extracted.mrp || null,
        key_claims: extracted.key_claims || [],
        notes: extracted.notes || null,
      },
      matched_medicine: matchedMedicine,
      confidence: extracted.confidence || 0,
      source: responseSource,
    };

    console.log(
      `[identify-medicine] DONE: identified=${response.identified}, ` +
      `brand=${extracted.brand_name}, source=${responseSource}, ` +
      `matched=${!!matchedMedicine}, confidence=${response.confidence}`,
    );

    return new Response(
      JSON.stringify(response),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("[identify-medicine] Error:", err);
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
