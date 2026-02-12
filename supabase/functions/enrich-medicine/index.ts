// supabase/functions/enrich-medicine/index.ts
// AI Enrichment Engine — Uses Gemini Flash to research and fill medicine data
// Deploy: supabase functions deploy enrich-medicine --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

const MODEL = "google/gemini-3-flash-preview";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-region",
};

interface EnrichRequest {
  medicine_id: string;
  user_id: string;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { status: 200, headers: corsHeaders });
  }

  try {
    if (!OPENROUTER_API_KEY) {
      throw new Error("OPENROUTER_API_KEY not configured");
    }

    const body: EnrichRequest = await req.json();
    const { medicine_id, user_id } = body;

    if (!medicine_id || !user_id) {
      throw new Error("medicine_id and user_id are required");
    }

    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // 1. Fetch existing medicine data
    const { data: medicine, error: fetchError } = await supabase
      .from("medicines")
      .select("*")
      .eq("id", medicine_id)
      .single();

    if (fetchError || !medicine) {
      throw new Error(`Medicine not found: ${medicine_id}`);
    }

    console.log(`[enrich-medicine] Enriching: ${medicine.brand_name} (${medicine_id})`);

    // 2. Build enrichment prompt
    const compositionStr = medicine.generic_composition
      ?.map((c: any) => `${c.salt} ${c.strength}`)
      .join(" + ") || "Unknown";

    const prompt = `You are a pharmaceutical data researcher with access to drug databases. Research and provide comprehensive data about this medicine/supplement.

EXISTING DATA:
- Brand Name: ${medicine.brand_name}
- Manufacturer: ${medicine.manufacturer || "Unknown"}
- Known Composition: ${compositionStr}
- Drug Category: ${medicine.drug_category || "Unknown"}
- Medication Type: ${medicine.medication_type || "Unknown"}
- Is Supplement: ${medicine.is_supplement || false}
- OTC: ${medicine.is_otc || false}
- Common Usage: ${medicine.common_usage || "Unknown"}
- Food Interactions: ${medicine.food_interactions || "Unknown"}

TASK: Fill in ALL missing fields and verify existing data. Be thorough and accurate.

For Indian medicines, reference Indian pharmaceutical databases (1mg, PharmEasy, NetMeds, drugs.com).
For supplements, include research-backed benefits and any herb-drug interactions.

Return ONLY valid JSON (no markdown):
{
  "brand_name": "${medicine.brand_name}",
  "generic_name": "full generic composition string",
  "manufacturer": "full manufacturer name",
  "generic_composition": [
    {"salt": "name", "strength": "amount"}
  ],
  "drug_class": "therapeutic class (e.g., NSAID, Statin, Hepatoprotective)",
  "drug_category": "category",
  "dosage_form": "tablet/capsule/syrup/etc",
  "is_otc": true,
  "is_supplement": false,
  "common_usage": "when and how to take, what it's used for",
  "mechanism": "brief mechanism of action",
  "typical_dosage_adult": "standard adult dosage",
  "max_daily_dose": "maximum safe daily dosage",
  "common_side_effects": ["list of common side effects"],
  "serious_side_effects": ["rare but serious effects"],
  "contraindications": ["conditions where this should NOT be taken"],
  "drug_interactions": [
    {"drug": "DrugName", "severity": "severe|moderate|mild", "description": "effect description"}
  ],
  "food_interactions": "dietary notes and food interactions",
  "lab_effects": {"TestName": "increase|decrease|no_effect"},
  "pregnancy_category": "A/B/C/D/X or safe/caution/avoid",
  "storage_instructions": "storage requirements",
  "key_claims": ["list of health claims or certifications"],
  "available_strengths": ["10mg", "20mg"],
  "indian_alternative_brands": ["other Indian brands with same salt"],
  "special_notes": "any additional important information",
  "confidence": 90,
  "sources": ["drugs.com", "1mg.com"]
}`;

    // 3. Call Gemini Flash
    console.log(`[enrich-medicine] Calling ${MODEL}...`);

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://healthguard.app",
        "X-Title": "HealthGuard Medicine Enrichment",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 3000,
        temperature: 0.2,
      }),
    });

    console.log(`[enrich-medicine] AI response: ${response.status}`);

    if (!response.ok) {
      const errorText = await response.text();
      console.error("[enrich-medicine] AI error:", errorText);
      throw new Error(`AI enrichment failed (${response.status}): ${errorText.substring(0, 300)}`);
    }

    const aiResult = await response.json();
    const rawContent = aiResult.choices?.[0]?.message?.content ?? "";
    const tokensUsed = aiResult.usage ?? {};

    console.log(`[enrich-medicine] Tokens: ${JSON.stringify(tokensUsed)}`);

    // 4. Parse AI response
    let enrichment: any;
    try {
      let jsonStr = rawContent.trim();
      if (jsonStr.startsWith("\`\`\`")) {
        jsonStr = jsonStr.replace(/^\`\`\`(?:json)?\s*/i, "").replace(/\s*\`\`\`\s*$/, "");
      }
      const jsonMatch = jsonStr.match(/\{[\s\S]*\}/);
      if (jsonMatch) {
        enrichment = JSON.parse(jsonMatch[0]);
      } else {
        enrichment = JSON.parse(jsonStr);
      }
    } catch (parseError) {
      console.error("[enrich-medicine] JSON parse error:", parseError);
      throw new Error(`Failed to parse AI response: ${rawContent.substring(0, 200)}`);
    }

    // 5. Merge — only fill in MISSING data, don't overwrite existing
    const updateData: Record<string, unknown> = {
      ai_enrichment: enrichment,
      ai_enriched_at: new Date().toISOString(),
      enrichment_sources: enrichment.sources || [],
      updated_at: new Date().toISOString(),
    };

    // Only fill if currently empty/null
    if (!medicine.drug_class && enrichment.drug_class) {
      updateData.drug_class = enrichment.drug_class;
    }
    if (!medicine.common_usage && enrichment.common_usage) {
      updateData.common_usage = enrichment.common_usage;
    }
    if (!medicine.mechanism && enrichment.mechanism) {
      updateData.mechanism = enrichment.mechanism;
    }
    if (!medicine.food_interactions && enrichment.food_interactions) {
      updateData.food_interactions = enrichment.food_interactions;
    }
    if (!medicine.typical_dosage_adult && enrichment.typical_dosage_adult) {
      updateData.typical_dosage_adult = enrichment.typical_dosage_adult;
    }
    if (!medicine.max_daily_dose && enrichment.max_daily_dose) {
      updateData.max_daily_dose = enrichment.max_daily_dose;
    }
    if (!medicine.pregnancy_category && enrichment.pregnancy_category) {
      updateData.pregnancy_category = enrichment.pregnancy_category;
    }
    if (!medicine.storage_instructions && enrichment.storage_instructions) {
      updateData.storage_instructions = enrichment.storage_instructions;
    }
    if ((!medicine.common_side_effects || medicine.common_side_effects.length === 0) && enrichment.common_side_effects?.length) {
      updateData.common_side_effects = enrichment.common_side_effects;
    }
    if ((!medicine.serious_side_effects || medicine.serious_side_effects.length === 0) && enrichment.serious_side_effects?.length) {
      updateData.serious_side_effects = enrichment.serious_side_effects;
    }
    if ((!medicine.contraindications || medicine.contraindications.length === 0) && enrichment.contraindications?.length) {
      updateData.contraindications = enrichment.contraindications;
    }
    if ((!medicine.drug_interactions || medicine.drug_interactions.length === 0) && enrichment.drug_interactions?.length) {
      updateData.drug_interactions = enrichment.drug_interactions;
    }
    if ((!medicine.lab_effects || Object.keys(medicine.lab_effects).length === 0) && enrichment.lab_effects) {
      updateData.lab_effects = enrichment.lab_effects;
    }
    if ((!medicine.key_claims || medicine.key_claims.length === 0) && enrichment.key_claims?.length) {
      updateData.key_claims = enrichment.key_claims;
    }
    if ((!medicine.available_strengths || medicine.available_strengths.length === 0) && enrichment.available_strengths?.length) {
      updateData.available_strengths = enrichment.available_strengths;
    }
    // Update manufacturer if it was missing
    if (!medicine.manufacturer && enrichment.manufacturer) {
      updateData.manufacturer = enrichment.manufacturer;
    }
    // Update composition if it was empty
    if ((!medicine.generic_composition || medicine.generic_composition.length === 0) && enrichment.generic_composition?.length) {
      updateData.generic_composition = enrichment.generic_composition;
    }

    // 6. Save to database
    const { error: updateError } = await supabase
      .from("medicines")
      .update(updateData)
      .eq("id", medicine_id);

    if (updateError) {
      console.error("[enrich-medicine] Update error:", updateError.message);
      throw updateError;
    }

    // 7. Fetch updated record
    const { data: updated } = await supabase
      .from("medicines")
      .select("*")
      .eq("id", medicine_id)
      .single();

    console.log(`[enrich-medicine] SUCCESS: Enriched ${medicine.brand_name}`);

    return new Response(
      JSON.stringify({
        success: true,
        medicine: updated,
        enrichment: enrichment,
        fields_updated: Object.keys(updateData).filter(k => !["ai_enrichment", "ai_enriched_at", "enrichment_sources", "updated_at"].includes(k)),
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("[enrich-medicine] Error:", err);
    return new Response(
      JSON.stringify({ error: (err as Error).message }),
      {
        status: 500,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      },
    );
  }
});
