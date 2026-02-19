// ============================
// run-medication-review — AI Pharmacist Medication Review
// Comprehensive analysis of all active medications for a user.
// Gathers medications, biomarkers, conditions, adherence, profile
// and runs a thorough pharmacist review via AI.
// Deploy: npx supabase functions deploy run-medication-review --no-verify-jwt
// ============================

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "jsr:@supabase/supabase-js@2";
import { corsHeaders, handleCors, jsonResponse, errorResponse } from "../_shared/cors.ts";
import { callOpenRouter, estimateCost } from "../_shared/openrouter.ts";
import { extractJSON } from "../_shared/json-parser.ts";
import { TEXT_MODEL } from "../_shared/model-config.ts";
import {
  buildFullPatientBodyContext,
  buildMedicationAdherenceSection,
} from "../_shared/build-patient-context.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;

interface ReviewRequest {
  user_id: string;
  profile_id: string;
  review_id?: string; // Optional: if resuming a pending review
}

Deno.serve(async (req: Request) => {
  const corsResponse = handleCors(req);
  if (corsResponse) return corsResponse;

  try {
    const body: ReviewRequest = await req.json();
    const { user_id, profile_id } = body;

    if (!user_id || !profile_id) {
      return errorResponse("user_id and profile_id are required", 400);
    }

    const supabaseAdmin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

    // ============================
    // 1. Create or update review record
    // ============================
    let reviewId = body.review_id;

    if (!reviewId) {
      const { data: review, error: createError } = await supabaseAdmin
        .from("medication_reviews")
        .insert({
          user_id,
          profile_id,
          status: "running",
          medication_count: 0,
        })
        .select("id")
        .single();

      if (createError) {
        console.error("[med-review] Create review error:", createError);
        return errorResponse(`Failed to create review: ${createError.message}`);
      }
      reviewId = review.id;
    } else {
      await supabaseAdmin
        .from("medication_reviews")
        .update({ status: "running" })
        .eq("id", reviewId);
    }

    console.log(`[med-review] Starting review ${reviewId} for user ${user_id}`);

    // ============================
    // 2. Gather ALL patient data in parallel
    // ============================
    const [
      medicationsResult,
      profileResult,
      conditionsResult,
      allergiesResult,
      biomarkersResult,
      patientBodyContext,
      medAdherenceContext,
    ] = await Promise.all([
      // Current medications with linked medicine data
      supabaseAdmin
        .from("medications_tracker")
        .select("*, medicines(*)")
        .eq("user_id", user_id)
        .eq("profile_id", profile_id)
        .eq("status", "current")
        .order("created_at", { ascending: false }),

      // User profile (age, gender, etc.)
      supabaseAdmin
        .from("health_profiles")
        .select("*")
        .eq("user_id", user_id)
        .eq("id", profile_id)
        .maybeSingle(),

      // Known conditions
      supabaseAdmin
        .from("health_profiles")
        .select("existing_conditions, family_conditions")
        .eq("user_id", user_id)
        .eq("id", profile_id)
        .maybeSingle(),

      // Allergies from profile
      supabaseAdmin
        .from("health_profiles")
        .select("allergies")
        .eq("user_id", user_id)
        .eq("id", profile_id)
        .maybeSingle(),

      // Latest biomarkers
      supabaseAdmin
        .from("biomarker_history")
        .select("biomarker_name, biomarker_code, category, value, unit, status, report_date, ref_min, ref_max")
        .eq("user_id", user_id)
        .eq("profile_id", profile_id)
        .order("report_date", { ascending: false })
        .limit(100),

      // Full patient body context (body comp, wearable, lifestyle, etc.)
      buildFullPatientBodyContext(supabaseAdmin, user_id, profile_id),

      // Medication adherence context
      buildMedicationAdherenceSection(supabaseAdmin, user_id, profile_id),
    ]);

    const medications = medicationsResult.data ?? [];
    const profile = profileResult.data;
    const conditions = conditionsResult.data;
    const allergies = allergiesResult.data;
    const biomarkers = biomarkersResult.data ?? [];

    if (medications.length === 0) {
      await supabaseAdmin
        .from("medication_reviews")
        .update({
          status: "completed",
          medication_count: 0,
          review_data: { summary: "No active medications to review." },
          medication_warnings: {},
          optimal_schedule: {},
        })
        .eq("id", reviewId);

      return jsonResponse({
        review_id: reviewId,
        status: "completed",
        review_data: { summary: "No active medications to review." },
      });
    }

    // ============================
    // 3. Build medication hash for change detection
    // ============================
    const medHash = medications
      .map((m: any) => `${m.medication_name}|${m.dosage || ""}|${m.frequency || ""}`)
      .sort()
      .join(";");

    // Simple hash using a checksum approach
    let hash = 0;
    for (let i = 0; i < medHash.length; i++) {
      const char = medHash.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash |= 0; // Convert to 32bit integer
    }
    const medicationHash = `h${Math.abs(hash).toString(36)}`;

    // ============================
    // 4. Build comprehensive prompt
    // ============================
    const medDescriptions = medications.map((med: any, i: number) => {
      const medicine = med.medicines;
      let desc = `${i + 1}. ${med.medication_name}`;

      if (medicine?.generic_composition?.length) {
        const salts = medicine.generic_composition
          .map((c: any) => `${c.salt} ${c.strength}`)
          .join(" + ");
        desc += ` (${salts})`;
      } else if (med.generic_name) {
        desc += ` (${med.generic_name})`;
      }

      if (med.dosage) desc += ` — ${med.dosage}`;
      if (med.frequency) desc += ` ${med.frequency}`;
      if (med.timing_instructions) desc += ` [${med.timing_instructions}]`;
      if (med.medication_type && med.medication_type !== "medication") desc += ` {${med.medication_type}}`;
      if (med.route && med.route !== "oral") desc += ` (${med.route})`;
      if (med.reason_purpose) desc += ` — prescribed for: ${med.reason_purpose}`;
      if (med.related_condition) desc += ` (condition: ${med.related_condition})`;
      if (med.prescribed_by_doctor) desc += ` [Doctor prescribed]`;
      else desc += ` [Self-medication]`;

      if (med.start_date) {
        const startDate = new Date(med.start_date);
        const now = new Date();
        const months = Math.round((now.getTime() - startDate.getTime()) / (30 * 24 * 60 * 60 * 1000));
        desc += ` — on this for ${months} months`;
      }

      // Medicine database details
      if (medicine) {
        if (medicine.drug_class) desc += `\n   Drug class: ${medicine.drug_class}`;
        if (medicine.common_side_effects?.length) {
          desc += `\n   Common side effects: ${medicine.common_side_effects.join(", ")}`;
        }
        if (medicine.serious_side_effects?.length) {
          desc += `\n   Serious side effects: ${medicine.serious_side_effects.join(", ")}`;
        }
        if (medicine.contraindications?.length) {
          desc += `\n   Contraindications: ${medicine.contraindications.join(", ")}`;
        }
        if (medicine.food_interactions) {
          desc += `\n   Food interactions: ${medicine.food_interactions}`;
        }
        if (medicine.lab_effects && Object.keys(medicine.lab_effects).length > 0) {
          const effects = Object.entries(medicine.lab_effects)
            .map(([test, effect]) => `${test}: ${effect}`)
            .join(", ");
          desc += `\n   Lab effects: ${effects}`;
        }
        if (medicine.drug_interactions?.length) {
          desc += `\n   Known drug interactions: ${medicine.drug_interactions.map((d: any) => `${d.drug} (${d.severity})`).join(", ")}`;
        }
      }

      return desc;
    }).join("\n\n");

    // Build patient context section
    let patientContext = "";

    if (profile) {
      const age = profile.date_of_birth
        ? Math.floor((Date.now() - new Date(profile.date_of_birth).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
        : null;
      patientContext += `\n## PATIENT PROFILE\n`;
      if (age) patientContext += `- Age: ${age} years\n`;
      if (profile.gender) patientContext += `- Gender: ${profile.gender}\n`;
      if (profile.height_cm) patientContext += `- Height: ${profile.height_cm} cm\n`;
      if (profile.weight_kg) patientContext += `- Weight: ${profile.weight_kg} kg\n`;
      if (profile.blood_group) patientContext += `- Blood group: ${profile.blood_group}\n`;
      if (profile.dietary_preference) patientContext += `- Diet: ${profile.dietary_preference}\n`;
      if (profile.smoking_status) patientContext += `- Smoking: ${profile.smoking_status}\n`;
      if (profile.alcohol_status) patientContext += `- Alcohol: ${profile.alcohol_status}\n`;
      if (profile.exercise_frequency) patientContext += `- Exercise: ${profile.exercise_frequency}\n`;
    }

    if (conditions?.existing_conditions?.length) {
      patientContext += `\n## EXISTING CONDITIONS\n`;
      for (const c of conditions.existing_conditions) {
        patientContext += `- ${typeof c === "string" ? c : c.condition || c.name || JSON.stringify(c)}\n`;
      }
    }

    if (conditions?.family_conditions?.length) {
      patientContext += `\n## FAMILY HISTORY\n`;
      for (const c of conditions.family_conditions) {
        patientContext += `- ${typeof c === "string" ? c : c.condition || c.name || JSON.stringify(c)}\n`;
      }
    }

    if (allergies?.allergies?.length) {
      patientContext += `\n## ALLERGIES\n`;
      for (const a of allergies.allergies) {
        patientContext += `- ${typeof a === "string" ? a : a.allergen || a.name || JSON.stringify(a)}\n`;
      }
    }

    // Biomarkers — get latest unique values
    if (biomarkers.length > 0) {
      const latestBiomarkers = new Map<string, any>();
      for (const b of biomarkers) {
        if (!latestBiomarkers.has(b.biomarker_name)) {
          latestBiomarkers.set(b.biomarker_name, b);
        }
      }
      patientContext += `\n## LATEST BIOMARKERS\n`;
      for (const [name, b] of latestBiomarkers) {
        let line = `- ${name}: ${b.value} ${b.unit || ""} [${(b.status || "normal").toUpperCase()}]`;
        if (b.ref_min != null && b.ref_max != null) {
          line += ` (ref: ${b.ref_min}-${b.ref_max})`;
        }
        patientContext += line + "\n";
      }
    }

    if (medAdherenceContext) {
      patientContext += `\n${medAdherenceContext}\n`;
    }

    if (patientBodyContext) {
      patientContext += `\n${patientBodyContext}\n`;
    }

    // ============================
    // 5. Build the pharmacist prompt
    // ============================
    const prompt = `You are a Senior Clinical Pharmacist conducting a comprehensive medication review for an Indian patient. Analyze ALL medications holistically — not just pairwise interactions, but the full picture of how this medication regimen affects the patient's body.

## PATIENT'S ACTIVE MEDICATIONS (${medications.length} total)
${medDescriptions}

${patientContext}

## YOUR ANALYSIS MUST COVER ALL OF THE FOLLOWING:

### 1. CRITICAL ALERTS
Flag anything that requires IMMEDIATE doctor attention — contraindicated combinations, dangerous dosage patterns, medications that worsen existing conditions, or life-threatening interaction risks.

### 2. DRUG INTERACTIONS
Check every possible pair AND multi-drug interactions:
- Pharmacokinetic (absorption, metabolism via CYP450, excretion)
- Pharmacodynamic (additive, synergistic, antagonistic effects)
- Drug-supplement interactions
- Drug-food interactions relevant to Indian diet

### 3. TIMING OPTIMIZATION
Analyze the ENTIRE daily schedule:
- Which medications MUST be taken on empty stomach (and WHY)
- Which medications MUST be taken with food (and WHY)
- Which medications interfere with each other's absorption and need spacing
- Optimal time slots considering Indian meal patterns (chai time, lunch, dinner)
- Specific spacing rules (e.g., "take iron 2 hours after calcium")

### 4. CUMULATIVE NUTRIENT ANALYSIS
Medications deplete and affect nutrients. For THIS patient's regimen:
- Which nutrients are being DEPLETED by their medications?
- Are any supplements providing EXCESS amounts?
- Are there absorption CONFLICTS (e.g., calcium blocking iron)?
- What supplements are MISSING that should be added?

### 5. CONDITION CONTRADICTIONS
Cross-check medications against patient's conditions:
- Any medication that WORSENS an existing condition?
- Any medication that affects a condition they're being treated for?
- Family history risks that medications might accelerate?

### 6. LIFESTYLE WARNINGS
Based on the patient's lifestyle data:
- Alcohol interactions
- Exercise-related precautions (dehydration, electrolytes)
- Diet-specific warnings (vegetarian B12, dairy + certain drugs)
- Smoking interactions with medications

### 7. DURATION ALERTS
For medications the patient has been on for extended periods:
- Long-term use concerns (PPIs > 8 weeks, NSAIDs > 2 weeks, etc.)
- Tolerance/dependence risks
- Need for periodic monitoring or dose review

### 8. MISSING COMPANION MEDICATIONS
Based on their conditions and current meds:
- Missing protective medications (e.g., PPI with long-term NSAID, B12 with Metformin)
- Missing synergistic supplements
- Missing monitoring that should be recommended

### 9. GOOD PRACTICES
Acknowledge what the patient is doing RIGHT. Positive reinforcement matters.

IMPORTANT RULES:
- Be specific to THIS patient's exact medications and doses
- Use Indian context (Indian brands, Indian dietary patterns, chai/coffee habits)
- For each finding, explain the MECHANISM (why it happens)
- Provide actionable recommendations
- Consider the patient's adherence data when making recommendations
- If a medication is self-medicated (not doctor-prescribed), flag it for review

Return ONLY valid JSON (no markdown, no code blocks):
{
  "critical_alerts": [
    {
      "severity": "critical|high",
      "title": "short title",
      "description": "detailed explanation with mechanism",
      "medications": ["med1", "med2"],
      "action_needed": "what the patient should do"
    }
  ],
  "interactions": [
    {
      "drug1": "medication name",
      "drug2": "medication name",
      "severity": "critical|high|moderate|low|info",
      "type": "pharmacokinetic|pharmacodynamic|drug-supplement|drug-food|duplicate",
      "mechanism": "how this interaction works",
      "clinical_effect": "what happens to the patient",
      "recommendation": "what to do about it",
      "evidence": "established|probable|theoretical"
    }
  ],
  "timing_optimization": {
    "current_issues": ["list of current timing problems"],
    "optimal_schedule": {
      "wake_up_empty_stomach": [{ "name": "med name", "instruction": "detailed instruction", "reason": "why this timing" }],
      "with_breakfast": [{ "name": "med name", "instruction": "detailed instruction", "reason": "why" }],
      "mid_morning": [{ "name": "med name", "instruction": "detailed instruction", "reason": "why" }],
      "with_lunch": [{ "name": "med name", "instruction": "detailed instruction", "reason": "why" }],
      "afternoon": [{ "name": "med name", "instruction": "detailed instruction", "reason": "why" }],
      "with_dinner": [{ "name": "med name", "instruction": "detailed instruction", "reason": "why" }],
      "bedtime": [{ "name": "med name", "instruction": "detailed instruction", "reason": "why" }],
      "as_needed": [{ "name": "med name", "instruction": "detailed instruction", "reason": "why" }]
    },
    "spacing_rules": [{ "medications": ["med1", "med2"], "gap_hours": 2, "reason": "why they need spacing" }]
  },
  "nutrient_analysis": {
    "depletions": [{ "nutrient": "name", "caused_by": ["med1"], "symptoms": "what patient may feel", "supplement_suggestion": "what to add" }],
    "excesses": [{ "nutrient": "name", "sources": ["supplement1", "supplement2"], "total_daily": "amount", "safe_limit": "limit", "recommendation": "what to do" }],
    "absorption_conflicts": [{ "nutrient": "name", "blocker": "what blocks it", "solution": "how to resolve" }]
  },
  "condition_contradictions": [
    {
      "medication": "name",
      "condition": "condition it affects",
      "risk": "what could happen",
      "recommendation": "what to do"
    }
  ],
  "lifestyle_warnings": [
    {
      "medication": "name",
      "warning": "detailed warning",
      "category": "alcohol|exercise|diet|smoking|hydration|sun_exposure",
      "recommendation": "what to do"
    }
  ],
  "duration_alerts": [
    {
      "medication": "name",
      "duration_months": 6,
      "concern": "what the concern is",
      "recommendation": "what to do"
    }
  ],
  "missing_companions": [
    {
      "current_medication": "name",
      "suggested_addition": "what to add",
      "reason": "why it's needed"
    }
  ],
  "good_practices": ["list of positive observations about their regimen"],
  "per_medication_warnings": {
    "Medication Name": {
      "warning_count": 3,
      "top_warning": "most important warning for this med",
      "severity": "critical|high|moderate|low|info"
    }
  },
  "overall_risk_level": "low|moderate|high|critical",
  "summary": "2-3 sentence summary of the most important findings and what the patient should prioritize"
}

Be thorough but accurate. Base severity on real clinical significance. Do not invent interactions that don't exist.`;

    // ============================
    // 6. Call AI model
    // ============================
    console.log(`[med-review] Calling ${TEXT_MODEL} with ${medications.length} medications...`);

    const aiResult = await callOpenRouter({
      model: TEXT_MODEL,
      messages: [{ role: "user", content: prompt }],
      temperature: 0.2,
      max_tokens: 8192,
      timeout_ms: 90_000, // 90s to stay within Supabase 150s edge function limit
    });

    if (!aiResult.success) {
      console.error("[med-review] AI call failed:", aiResult.error);

      await supabaseAdmin
        .from("medication_reviews")
        .update({
          status: "failed",
          error_message: aiResult.error,
          medication_count: medications.length,
          medication_hash: medicationHash,
          model_used: TEXT_MODEL,
        })
        .eq("id", reviewId);

      return errorResponse(`AI analysis failed: ${aiResult.error}`);
    }

    console.log(`[med-review] AI response received. Tokens: ${JSON.stringify(aiResult.usage)}`);

    // ============================
    // 7. Parse AI response
    // ============================
    const reviewData = extractJSON<any>(aiResult.content);

    if (!reviewData) {
      console.error("[med-review] Failed to parse AI response:", aiResult.content.substring(0, 500));

      await supabaseAdmin
        .from("medication_reviews")
        .update({
          status: "failed",
          error_message: "Failed to parse AI response",
          medication_count: medications.length,
          medication_hash: medicationHash,
          model_used: aiResult.model,
          tokens_used: aiResult.usage,
        })
        .eq("id", reviewId);

      return errorResponse("Failed to parse AI analysis result");
    }

    // ============================
    // 8. Extract per-medication warnings and optimal schedule
    // ============================
    const medicationWarnings = reviewData.per_medication_warnings || {};
    const optimalSchedule = reviewData.timing_optimization?.optimal_schedule || {};

    // Ensure all expected fields exist with defaults
    const safeReviewData = {
      critical_alerts: reviewData.critical_alerts || [],
      interactions: reviewData.interactions || [],
      timing_optimization: reviewData.timing_optimization || {
        current_issues: [],
        optimal_schedule: {},
        spacing_rules: [],
      },
      nutrient_analysis: reviewData.nutrient_analysis || {
        depletions: [],
        excesses: [],
        absorption_conflicts: [],
      },
      condition_contradictions: reviewData.condition_contradictions || [],
      lifestyle_warnings: reviewData.lifestyle_warnings || [],
      duration_alerts: reviewData.duration_alerts || [],
      missing_companions: reviewData.missing_companions || [],
      good_practices: reviewData.good_practices || [],
      per_medication_warnings: medicationWarnings,
      overall_risk_level: reviewData.overall_risk_level || "low",
      summary: reviewData.summary || "Analysis complete.",
    };

    // ============================
    // 9. Save review to database
    // ============================
    const cost = estimateCost(aiResult.model, aiResult.usage);

    const { error: updateError } = await supabaseAdmin
      .from("medication_reviews")
      .update({
        status: "completed",
        medication_count: medications.length,
        medication_hash: medicationHash,
        review_data: safeReviewData,
        medication_warnings: medicationWarnings,
        optimal_schedule: optimalSchedule,
        model_used: aiResult.model,
        tokens_used: {
          ...aiResult.usage,
          cost_usd: cost,
          latency_ms: aiResult.latency_ms,
        },
      })
      .eq("id", reviewId);

    if (updateError) {
      console.error("[med-review] Save error:", updateError);
      return errorResponse(`Failed to save review: ${updateError.message}`);
    }

    console.log(`[med-review] Review ${reviewId} completed. Risk: ${safeReviewData.overall_risk_level}, Cost: $${cost}`);

    return jsonResponse({
      review_id: reviewId,
      status: "completed",
      review_data: safeReviewData,
      medication_warnings: medicationWarnings,
      optimal_schedule: optimalSchedule,
      overall_risk_level: safeReviewData.overall_risk_level,
      summary: safeReviewData.summary,
    });

  } catch (err) {
    console.error("[med-review] Unexpected error:", err);
    return errorResponse((err as Error).message);
  }
});
