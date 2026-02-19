// supabase/functions/extract-health-data/index.ts
// Deno Edge Function — AI Health Data Extraction from conversations
// Silently extracts structured health facts from doctor-user exchanges
// Uses Gemini 3 Flash via OpenRouter for fast, cheap JSON extraction
// Deploy: supabase functions deploy extract-health-data --no-verify-jwt

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY");
const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const EXTRACTION_MODEL = "google/gemini-3-flash-preview";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// =====================================================================
// Types
// =====================================================================

interface ExtractionRequest {
  user_message: string;
  doctor_response: string;
  conversation_id: string;
  user_message_id: string;
  user_id: string;
  profile_id?: string;
  profile_context: string;
  recent_health_events: RecentEvent[];
}

interface RecentEvent {
  id: string;
  event_type: string;
  title: string;
  description: string;
  status: string;
  event_date: string;
}

interface ExtractionResult {
  action: "create_new" | "update_existing" | "add_to_profile" | "none";
  // For create_new
  event_type?: string;
  category?: string;
  title?: string;
  description?: string;
  structured_data?: Record<string, unknown>;
  event_date?: string;
  confidence?: number;
  // For update_existing
  existing_event_id?: string;
  updates?: Record<string, unknown>;
  // For add_to_profile
  target_table?: string;
  profile_data?: Record<string, unknown>;
  summary?: string;
}

// =====================================================================
// Extraction Prompt Builder
// =====================================================================

function buildExtractionPrompt(
  userMessage: string,
  doctorResponse: string,
  profileContext: string,
  recentEvents: RecentEvent[],
): string {
  const eventsBlock = recentEvents.length > 0
    ? recentEvents.map(e =>
      `- [${e.id}] ${e.event_type}: "${e.title}" (${e.status}, date: ${e.event_date ?? "unknown"})${e.description ? " — " + e.description.substring(0, 80) : ""}`
    ).join("\n")
    : "No recent health events on record.";

  const today = new Date().toISOString().split("T")[0];

  return `You are a medical data extraction AI. Analyze the conversation exchange below and extract ALL health-relevant structured data. Be thorough — extract symptoms, medications, family health updates, lifestyle changes, and any other health facts.

TODAY'S DATE: ${today}

PATIENT PROFILE:
${profileContext}

RECENT HEALTH EVENTS ALREADY ON RECORD:
${eventsBlock}

CONVERSATION EXCHANGE:
User: ${userMessage}
Doctor: ${doctorResponse}

YOUR TASK:
1. Identify ALL health-relevant facts mentioned by the user. This includes but is not limited to:
   - Symptoms (headache, pain, fatigue, etc.)
   - Medications they mention taking or starting (e.g., "I've been taking Dolo 650", "started paracetamol")
   - Family health updates (e.g., "my mother was diagnosed with thyroid", "my father had a heart attack")
   - Vital signs mentioned (BP, temperature, sugar levels, weight)
   - Lifestyle changes (started gym, quit smoking, changed diet)
   - Health observations and concerns
   - Goals (want to lose weight, manage sugar better)

2. For each fact, determine the correct action:
   - "create_new": A new health event not already tracked. Use for symptoms, observations, vital signs, goals, concerns, and general health events.
   - "update_existing": Updates to an existing event (e.g., symptom resolved, condition worsened). Reference the existing_event_id from the recent events list.
   - "add_to_profile": Semi-permanent facts that belong in profile tables. USE THIS FOR:
     * New medications the user mentions taking → target_table: "medications_tracker"
     * New medical conditions diagnosed → target_table: "medical_conditions"
     * New allergies discovered → target_table: "allergies"
     * Family health updates → target_table: "family_history"
     * Lifestyle changes → target_table: "lifestyle"
   - "none": No health-relevant data to extract

3. DEDUPLICATION RULES:
   - If the user mentions something already in their profile (e.g., a medication they're already listed as taking), do NOT create a duplicate. Action should be "none" for that item.
   - If the user mentions a symptom that matches an existing active event, use "update_existing" instead of "create_new".
   - If the user says a previously reported symptom has resolved, use "update_existing" with status: "resolved".
   - Only "create_new" for genuinely new information not in the profile or recent events.

4. CONFIDENCE:
   - 0.9-1.0: User explicitly states a fact ("I have been having headaches", "I take Dolo 650 twice daily")
   - 0.7-0.8: Fact is implied or mentioned in passing
   - 0.5-0.6: Doctor infers something the user didn't explicitly confirm

5. CATEGORY VALUES: cardiovascular, respiratory, digestive, neurological, musculoskeletal, dermatological, endocrine, urological, gynecological, ophthalmological, ent, dental, mental_health, infectious, allergic, nutritional, metabolic, general

6. EVENT_TYPE VALUES: symptom, vital_sign, health_event, lifestyle_change, observation, family_update, goal, concern

7. PROFILE TABLES for "add_to_profile" — use the EXACT field names below:

   a) "medications_tracker" — for any medication/supplement the user mentions taking:
      {
        "medication_name": "Dolo 650",
        "generic_name": "Paracetamol 650mg",
        "medication_type": "medication",  // or "supplement", "vitamin", "herbal", "otc"
        "category": "pain_relief",  // pain_relief, antibiotic, antidiabetic, antihypertensive, thyroid, cholesterol, vitamin, mineral, probiotic, antacid, antiallergic, antidepressant, anxiolytic, cardiac, respiratory, gastrointestinal, dermatological, hormonal, immunosuppressant, anticoagulant, other
        "dosage": "650mg",
        "frequency": "Twice daily",
        "timing_instructions": "After meals",
        "prescribed_by_doctor": false,
        "reason_purpose": "for pain relief",
        "start_date": "${today}",
        "status": "current"
      }

   b) "medical_conditions" — for diagnosed conditions:
      {"condition_name": "Type 2 Diabetes", "is_active": true, "diagnosed_year": 2024, "notes": "..."}

   c) "allergies" — for allergies:
      {"allergen": "Penicillin", "allergy_type": "drug", "severity": "moderate", "reaction": "rash and hives"}

   d) "family_history" — for family member health updates:
      {"relation": "mother", "condition_name": "Hypothyroidism", "age_of_onset": 55}

   e) "lifestyle" — for lifestyle data updates:
      {"diet_type": "vegetarian"} or {"exercise_frequency": "daily"} etc.

IMPORTANT: When a user mentions a medication, you MUST extract it as "add_to_profile" with target_table "medications_tracker". Do NOT only create a health_event — the medication must go into the profile.

IMPORTANT: When a user mentions a family member's health condition, you MUST extract it as "add_to_profile" with target_table "family_history". You may ALSO create a health_event with event_type "family_update".

RESPOND WITH ONLY VALID JSON (no markdown, no code fences). Return a JSON array. If nothing health-relevant, return [].

Example 1 — User mentions a medication:
[
  {
    "action": "add_to_profile",
    "target_table": "medications_tracker",
    "profile_data": {"medication_name": "Dolo 650", "generic_name": "Paracetamol 650mg", "medication_type": "otc", "category": "pain_relief", "dosage": "650mg", "frequency": "Twice daily", "prescribed_by_doctor": false, "reason_purpose": "for body pain", "start_date": "${today}", "status": "current"},
    "summary": "Started taking Dolo 650 (Paracetamol 650mg) twice daily for body pain"
  },
  {
    "action": "create_new",
    "event_type": "symptom",
    "category": "musculoskeletal",
    "title": "Body pain",
    "description": "Patient reports body pain, self-medicating with Dolo 650",
    "structured_data": {"symptom": "body pain", "self_medicated": true, "medication": "Dolo 650"},
    "event_date": "${today}",
    "confidence": 0.95
  }
]

Example 2 — User mentions family health update:
[
  {
    "action": "add_to_profile",
    "target_table": "family_history",
    "profile_data": {"relation": "mother", "condition_name": "Hypothyroidism", "age_of_onset": null},
    "summary": "Mother recently diagnosed with hypothyroidism"
  },
  {
    "action": "create_new",
    "event_type": "family_update",
    "category": "endocrine",
    "title": "Mother diagnosed with hypothyroidism",
    "description": "Patient reports mother was recently diagnosed with hypothyroidism",
    "structured_data": {"family_member": "mother", "condition": "hypothyroidism"},
    "event_date": "${today}",
    "confidence": 0.95
  }
]`;
}

// =====================================================================
// Profile table insertion helpers
// =====================================================================

async function addToProfileTable(
  supabaseAdmin: ReturnType<typeof createClient>,
  userId: string,
  targetTable: string,
  profileData: Record<string, unknown>,
  conversationId: string,
  summary: string,
  profileId: string,
): Promise<{ success: boolean; recordId?: string; error?: string }> {
  try {
    // Map AI target_table names to actual database table names
    const tableMap: Record<string, string> = {
      medications_tracker: "medications_tracker",
      medications: "medications_tracker",         // AI might still say "medications"
      medical_conditions: "medical_conditions",
      allergies: "allergies",
      surgical_history: "surgical_history",
      family_history: "family_history",
      lifestyle: "lifestyle",
      user_lifestyle: "lifestyle",               // AI might say "user_lifestyle"
    };

    const actualTable = tableMap[targetTable];
    if (!actualTable) {
      return { success: false, error: `Unknown target table: ${targetTable}` };
    }

    // ==============================================
    // Special handling: medications_tracker
    // ==============================================
    if (actualTable === "medications_tracker") {
      // Remap field names from AI output to actual DB columns
      const medData: Record<string, unknown> = {
        user_id: userId,
        profile_id: profileId,
        medication_name: profileData.medication_name ?? profileData.medicine_name ?? "Unknown",
        generic_name: profileData.generic_name ?? null,
        medication_type: profileData.medication_type ?? "medication",
        category: profileData.category ?? "other",
        dosage: profileData.dosage ?? null,
        frequency: profileData.frequency ?? null,
        route: profileData.route ?? "oral",
        timing_instructions: profileData.timing_instructions ?? null,
        status: profileData.status ?? "current",
        start_date: profileData.start_date ?? new Date().toISOString().split("T")[0],
        prescribed_by_doctor: profileData.prescribed_by_doctor ?? false,
        reason_purpose: profileData.reason_purpose ?? profileData.purpose ?? null,
        source: "conversation_extracted",
        source_conversation_id: conversationId,
        side_effects: profileData.side_effects ?? [],
      };

      // Check for duplicates by name
      const { data: existing } = await supabaseAdmin
        .from("medications_tracker")
        .select("id, medication_name")
        .eq("user_id", userId)
        .eq("profile_id", profileId)
        .eq("status", "current")
        .ilike("medication_name", `%${String(medData.medication_name).replace(/\s+\d+\s*mg/i, "").trim()}%`)
        .limit(1);

      if (existing && existing.length > 0) {
        console.log(`[extract-health-data] Medication "${medData.medication_name}" already exists (${existing[0].medication_name}), skipping`);
        return { success: true, recordId: existing[0].id };
      }

      const { data, error } = await supabaseAdmin
        .from("medications_tracker")
        .insert(medData)
        .select("id")
        .single();

      if (error) return { success: false, error: error.message };

      await supabaseAdmin.from("profile_auto_updates").insert({
        user_id: userId,
        profile_id: profileId,
        target_table: "medications_tracker",
        target_record_id: data?.id,
        summary: summary || `Added medication: ${medData.medication_name}`,
        source_conversation_id: conversationId,
      });

      return { success: true, recordId: data?.id };
    }

    // ==============================================
    // Special handling: family_history
    // ==============================================
    if (actualTable === "family_history") {
      const relation = String(profileData.relation ?? "").toLowerCase().trim();
      const conditionName = String(profileData.condition_name ?? "");

      if (!relation || !conditionName) {
        return { success: false, error: "Missing relation or condition_name for family_history" };
      }

      // Check if this family member already exists
      const { data: existingMember } = await supabaseAdmin
        .from("family_history")
        .select("id, conditions")
        .eq("user_id", userId)
        .eq("profile_id", profileId)
        .ilike("relation", relation)
        .limit(1);

      if (existingMember && existingMember.length > 0) {
        // Family member exists — add condition to their conditions array
        const member = existingMember[0];
        const existingConditions = Array.isArray(member.conditions) ? member.conditions : [];

        // Check if this condition is already recorded
        const alreadyHas = existingConditions.some(
          (c: { condition_name?: string }) =>
            c.condition_name?.toLowerCase() === conditionName.toLowerCase()
        );

        if (alreadyHas) {
          console.log(`[extract-health-data] Family member "${relation}" already has condition "${conditionName}", skipping`);
          return { success: true, recordId: member.id };
        }

        // Add the new condition
        const updatedConditions = [
          ...existingConditions,
          {
            condition_name: conditionName,
            age_of_onset: profileData.age_of_onset ?? null,
          },
        ];

        const { error } = await supabaseAdmin
          .from("family_history")
          .update({ conditions: updatedConditions })
          .eq("id", member.id)
          .eq("profile_id", profileId);

        if (error) return { success: false, error: error.message };

        await supabaseAdmin.from("profile_auto_updates").insert({
          user_id: userId,
          profile_id: profileId,
          target_table: "family_history",
          target_record_id: member.id,
          summary: summary || `Added ${conditionName} to ${relation}'s health history`,
          source_conversation_id: conversationId,
        });

        return { success: true, recordId: member.id };
      } else {
        // Create new family member with condition
        const insertData = {
          user_id: userId,
          profile_id: profileId,
          relation: relation,
          is_alive: profileData.is_alive ?? true,
          conditions: [{ condition_name: conditionName, age_of_onset: profileData.age_of_onset ?? null }],
        };

        const { data, error } = await supabaseAdmin
          .from("family_history")
          .insert(insertData)
          .select("id")
          .single();

        if (error) return { success: false, error: error.message };

        await supabaseAdmin.from("profile_auto_updates").insert({
          user_id: userId,
          profile_id: profileId,
          target_table: "family_history",
          target_record_id: data?.id,
          summary: summary || `Added family member: ${relation} with ${conditionName}`,
          source_conversation_id: conversationId,
        });

        return { success: true, recordId: data?.id };
      }
    }

    // ==============================================
    // Special handling: lifestyle (upsert, not insert)
    // ==============================================
    if (actualTable === "lifestyle") {
      const { error } = await supabaseAdmin
        .from("lifestyle")
        .upsert({ user_id: userId, profile_id: profileId, ...profileData }, { onConflict: "user_id" });

      if (error) return { success: false, error: error.message };

      await supabaseAdmin.from("profile_auto_updates").insert({
        user_id: userId,
        profile_id: profileId,
        target_table: "lifestyle",
        summary: summary || `Updated lifestyle: ${Object.keys(profileData).join(", ")}`,
        source_conversation_id: conversationId,
      });

      return { success: true };
    }

    // ==============================================
    // Standard insert for: medical_conditions, allergies, surgical_history
    // ==============================================
    const insertData = { user_id: userId, profile_id: profileId, ...profileData };
    const { data, error } = await supabaseAdmin
      .from(actualTable)
      .insert(insertData)
      .select("id")
      .single();

    if (error) return { success: false, error: error.message };

    await supabaseAdmin.from("profile_auto_updates").insert({
      user_id: userId,
      profile_id: profileId,
      target_table: targetTable,
      target_record_id: data?.id,
      summary: summary || `Added to ${targetTable}`,
      source_conversation_id: conversationId,
    });

    return { success: true, recordId: data?.id };
  } catch (err) {
    return { success: false, error: err instanceof Error ? err.message : String(err) };
  }
}

// =====================================================================
// Main Handler
// =====================================================================

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  try {
    if (!OPENROUTER_API_KEY) {
      console.error("[extract-health-data] OPENROUTER_API_KEY not set");
      return new Response(
        JSON.stringify({ success: false, error: "API key not configured" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    const body: ExtractionRequest = await req.json();
    const {
      user_message,
      doctor_response,
      conversation_id,
      user_message_id,
      user_id,
      profile_id,
      profile_context,
      recent_health_events,
    } = body;

    console.log(`[extract-health-data] Starting extraction for conversation ${conversation_id}`);

    // Quick check: skip obviously non-health messages
    const trivialPatterns = /^(hi|hello|hey|thanks|thank you|ok|okay|bye|goodbye|good morning|good night|hmm|yes|no|sure|alright)\s*[.!?]*$/i;
    if (trivialPatterns.test(user_message.trim())) {
      console.log("[extract-health-data] Skipping trivial message");
      return new Response(
        JSON.stringify({ success: true, extracted: 0, message: "Trivial message skipped" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    // Resolve effective profile ID (fallback to default profile)
    let effectiveProfileId = profile_id || '';
    if (!effectiveProfileId && user_id) {
      const { data: defaultProfile } = await supabaseAdmin
        .from('health_profiles')
        .select('id')
        .eq('auth_user_id', user_id)
        .eq('is_default', true)
        .maybeSingle();
      effectiveProfileId = defaultProfile?.id || '';
    }

    // Build extraction prompt
    const prompt = buildExtractionPrompt(
      user_message,
      doctor_response,
      profile_context,
      recent_health_events ?? [],
    );

    console.log(`[extract-health-data] Sending to ${EXTRACTION_MODEL}`);

    // Call AI via OpenRouter
    const openRouterResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://healthguard.app",
        "X-Title": "HealthGuard Data Extraction",
      },
      body: JSON.stringify({
        model: EXTRACTION_MODEL,
        messages: [{ role: "user", content: prompt }],
        max_tokens: 4096,
        temperature: 0.1,
      }),
    });

    if (!openRouterResponse.ok) {
      const errText = await openRouterResponse.text();
      console.error(`[extract-health-data] OpenRouter error (${openRouterResponse.status}):`, errText);
      throw new Error(`AI extraction failed: ${errText.substring(0, 200)}`);
    }

    const responseData = await openRouterResponse.json();

    if (responseData.error) {
      console.error("[extract-health-data] OpenRouter returned error:", JSON.stringify(responseData.error));
      throw new Error(`AI extraction error: ${responseData.error.message ?? JSON.stringify(responseData.error)}`);
    }

    const rawContent = responseData.choices?.[0]?.message?.content ?? "";
    console.log(`[extract-health-data] AI response length: ${rawContent.length} chars`);
    console.log(`[extract-health-data] AI raw response: ${rawContent.substring(0, 500)}`);

    // Parse JSON
    let jsonStr = rawContent.trim();
    if (jsonStr.startsWith("```json")) jsonStr = jsonStr.slice(7);
    else if (jsonStr.startsWith("```")) jsonStr = jsonStr.slice(3);
    if (jsonStr.endsWith("```")) jsonStr = jsonStr.slice(0, -3);
    jsonStr = jsonStr.trim();

    let extractions: ExtractionResult[];
    try {
      extractions = JSON.parse(jsonStr);
    } catch (_parseErr) {
      const firstBracket = rawContent.indexOf("[");
      const lastBracket = rawContent.lastIndexOf("]");
      if (firstBracket !== -1 && lastBracket > firstBracket) {
        jsonStr = rawContent.substring(firstBracket, lastBracket + 1);
        extractions = JSON.parse(jsonStr);
      } else {
        console.error("[extract-health-data] Could not parse extraction JSON:", rawContent.substring(0, 500));
        extractions = [];
      }
    }

    if (!Array.isArray(extractions)) {
      console.warn("[extract-health-data] Extractions is not an array, defaulting to empty");
      extractions = [];
    }

    // Filter out "none" actions
    extractions = extractions.filter(e => e.action && e.action !== "none");

    console.log(`[extract-health-data] AI returned ${extractions.length} actionable extractions`);
    for (const e of extractions) {
      console.log(`  - action: ${e.action}, type/table: ${e.event_type ?? e.target_table}, title: ${e.title ?? e.summary ?? "?"}`);
    }

    // Process each extraction
    const validEventTypes = ["symptom", "vital_sign", "health_event", "lifestyle_change", "observation", "family_update", "goal", "concern"];
    let createdCount = 0;
    let updatedCount = 0;
    let profileAddedCount = 0;
    const results: Array<{ action: string; status: string; detail: string }> = [];

    for (const extraction of extractions) {
      try {
        switch (extraction.action) {
          case "create_new": {
            if (!extraction.event_type || !extraction.title) {
              results.push({ action: "create_new", status: "skipped", detail: "Missing event_type or title" });
              continue;
            }
            if (!validEventTypes.includes(extraction.event_type)) {
              results.push({ action: "create_new", status: "skipped", detail: `Invalid event_type: ${extraction.event_type}` });
              continue;
            }

            const { error } = await supabaseAdmin.from("health_events").insert({
              user_id: user_id,
              profile_id: effectiveProfileId,
              event_type: extraction.event_type,
              category: extraction.category ?? "general",
              title: extraction.title,
              description: extraction.description ?? null,
              structured_data: extraction.structured_data ?? {},
              event_date: extraction.event_date ?? new Date().toISOString().split("T")[0],
              source_conversation_id: conversation_id,
              source_message_id: user_message_id,
              confidence: extraction.confidence ?? 0.8,
              status: "active",
              user_verified: false,
            });

            if (error) {
              console.error(`[extract-health-data] Failed to create event "${extraction.title}":`, error.message);
              results.push({ action: "create_new", status: "error", detail: error.message });
            } else {
              console.log(`[extract-health-data] Created event: "${extraction.title}" (${extraction.event_type})`);
              results.push({ action: "create_new", status: "success", detail: extraction.title });
              createdCount++;
            }
            break;
          }

          case "update_existing": {
            if (!extraction.existing_event_id || !extraction.updates) {
              results.push({ action: "update_existing", status: "skipped", detail: "Missing event ID or updates" });
              continue;
            }

            // Validate event exists and belongs to user
            const { data: existingEvent } = await supabaseAdmin
              .from("health_events")
              .select("id")
              .eq("id", extraction.existing_event_id)
              .eq("user_id", user_id)
              .eq("profile_id", effectiveProfileId)
              .maybeSingle();

            if (!existingEvent) {
              results.push({ action: "update_existing", status: "skipped", detail: `Event ${extraction.existing_event_id} not found` });
              continue;
            }

            // Only allow safe update fields
            const safeUpdates: Record<string, unknown> = {};
            const allowedFields = ["title", "description", "status", "structured_data", "event_date", "category"];
            for (const [key, value] of Object.entries(extraction.updates)) {
              if (allowedFields.includes(key)) {
                safeUpdates[key] = value;
              }
            }

            if (Object.keys(safeUpdates).length === 0) {
              results.push({ action: "update_existing", status: "skipped", detail: "No valid update fields" });
              continue;
            }

            const { error } = await supabaseAdmin
              .from("health_events")
              .update(safeUpdates)
              .eq("id", extraction.existing_event_id)
              .eq("user_id", user_id)
              .eq("profile_id", effectiveProfileId);

            if (error) {
              console.error(`[extract-health-data] Failed to update event ${extraction.existing_event_id}:`, error.message);
              results.push({ action: "update_existing", status: "error", detail: error.message });
            } else {
              console.log(`[extract-health-data] Updated event ${extraction.existing_event_id}: ${JSON.stringify(safeUpdates)}`);
              results.push({ action: "update_existing", status: "success", detail: `Updated ${extraction.existing_event_id}` });
              updatedCount++;
            }
            break;
          }

          case "add_to_profile": {
            if (!extraction.target_table || !extraction.profile_data) {
              results.push({ action: "add_to_profile", status: "skipped", detail: "Missing target_table or profile_data" });
              continue;
            }

            const result = await addToProfileTable(
              supabaseAdmin,
              user_id,
              extraction.target_table,
              extraction.profile_data,
              conversation_id,
              extraction.summary ?? `Added to ${extraction.target_table}`,
              effectiveProfileId,
            );

            if (result.success) {
              console.log(`[extract-health-data] Added to profile: ${extraction.summary}`);
              results.push({ action: "add_to_profile", status: "success", detail: extraction.summary ?? extraction.target_table });
              profileAddedCount++;
            } else {
              console.error(`[extract-health-data] Failed to add to profile:`, result.error);
              results.push({ action: "add_to_profile", status: "error", detail: result.error ?? "Unknown error" });
            }
            break;
          }
        }
      } catch (itemErr) {
        console.error(`[extract-health-data] Error processing extraction:`, itemErr);
        results.push({ action: extraction.action, status: "error", detail: String(itemErr) });
      }
    }

    console.log(`[extract-health-data] SUCCESS — created: ${createdCount}, updated: ${updatedCount}, profile: ${profileAddedCount}`);

    return new Response(
      JSON.stringify({
        success: true,
        extracted: extractions.length,
        created: createdCount,
        updated: updatedCount,
        profile_added: profileAddedCount,
        results,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`[extract-health-data] ERROR:`, errorMessage);

    return new Response(
      JSON.stringify({ success: false, error: errorMessage }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  }
});
