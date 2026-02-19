// supabase/functions/ai-doctor-chat/index.ts
// Deno Edge Function — AI Doctor chat via OpenRouter
// Supports text chat + multimodal vision (image analysis)
// Deploy: supabase functions deploy ai-doctor-chat
// Secret: supabase secrets set OPENROUTER_API_KEY=...

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { buildSystemPrompt } from "./system-prompt.ts";

const OPENROUTER_API_KEY = Deno.env.get("OPENROUTER_API_KEY");
const DEFAULT_MODEL = "anthropic/claude-sonnet-4.6";
const VISION_MODEL = "anthropic/claude-sonnet-4.6"; // Vision-capable model

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

// Message content can be a string or array of content parts (for vision)
type MessageContent = string | ContentPart[];

interface ContentPart {
  type: "text" | "image_url";
  text?: string;
  image_url?: { url: string };
}

interface ChatRequestBody {
  messages: { role: string; content: MessageContent }[];
  profileContext: string;
  doctorPersona: string;
  model?: string;
  image_url?: string;
  image_type?: string;
}

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!OPENROUTER_API_KEY) {
      console.error("OPENROUTER_API_KEY not set");
      return new Response(
        JSON.stringify({
          content: "I'm momentarily unavailable. The API key hasn't been configured yet. Please try again later.",
          model: "error",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    const body: ChatRequestBody = await req.json();
    const { messages, profileContext, doctorPersona, model, image_url, image_type } = body;

    const hasImage = !!image_url;
    console.log(`[ai-doctor-chat] Received request: ${messages.length} messages, persona: ${doctorPersona}, hasImage: ${hasImage}, imageType: ${image_type ?? "none"}`);

    // Validate messages format
    if (!Array.isArray(messages) || messages.length === 0) {
      console.error("[ai-doctor-chat] Invalid messages array:", JSON.stringify(messages));
      return new Response(
        JSON.stringify({ content: "I didn't receive your message properly. Could you try again?", model: "error" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    // Determine doctor name
    const doctorName = doctorPersona === "aanya" ? "Dr. Aanya" : "Dr. Arjun";

    // Build system prompt with image analysis context if applicable
    let systemPrompt = buildSystemPrompt(doctorName, profileContext);

    if (hasImage && image_type) {
      systemPrompt += getImageAnalysisInstructions(image_type);
    }

    // Construct full message array for OpenRouter (OpenAI-compatible format)
    const fullMessages: { role: string; content: MessageContent }[] = [
      { role: "system", content: systemPrompt },
    ];

    // Process messages — pass through content type (string or array)
    for (const m of messages) {
      const role = m.role === "assistant" ? "assistant" : m.role === "system" ? "system" : "user";
      fullMessages.push({ role, content: m.content });
    }

    // Choose model — use vision model if image is present
    const selectedModel = hasImage
      ? (model ?? VISION_MODEL)
      : (model ?? DEFAULT_MODEL);

    console.log(`[ai-doctor-chat] Sending ${fullMessages.length} messages to OpenRouter (model: ${selectedModel})`);

    // Call OpenRouter API
    const openRouterResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENROUTER_API_KEY}`,
        "HTTP-Referer": "https://healthguard.app",
        "X-Title": "HealthGuard AI Doctor",
      },
      body: JSON.stringify({
        model: selectedModel,
        messages: fullMessages,
        max_tokens: 2048,
        temperature: 0.7,
      }),
    });

    console.log(`[ai-doctor-chat] OpenRouter response status: ${openRouterResponse.status}`);

    if (!openRouterResponse.ok) {
      const errText = await openRouterResponse.text();
      console.error(`[ai-doctor-chat] OpenRouter API error (${openRouterResponse.status}):`, errText);
      return new Response(
        JSON.stringify({
          content: `I'm sorry, I'm having a brief technical difficulty. Please try sending your message again in a moment.`,
          model: "error",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    const responseData = await openRouterResponse.json();

    if (responseData.error) {
      console.error("[ai-doctor-chat] OpenRouter returned error in body:", JSON.stringify(responseData.error));
      return new Response(
        JSON.stringify({
          content: "I'm having a moment of difficulty. Could you try again?",
          model: "error",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    const assistantContent = responseData.choices?.[0]?.message?.content ?? "";
    const usedModel = responseData.model ?? selectedModel;

    console.log(`[ai-doctor-chat] Success — model: ${usedModel}, response length: ${assistantContent.length} chars`);

    return new Response(
      JSON.stringify({
        content: assistantContent,
        model: usedModel,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  } catch (err) {
    console.error("Edge function error:", err);
    return new Response(
      JSON.stringify({
        content: "I apologize, but I'm experiencing a technical issue right now. Please try again in a moment.",
        model: "error",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  }
});

// ============================
// Image Analysis Instructions
// ============================

function getImageAnalysisInstructions(imageType: string): string {
  const instructions: Record<string, string> = {
    skin_condition: `

## IMAGE ANALYSIS — SKIN CONDITION

The patient has shared a photo of a skin condition. Analyze the image carefully and:

1. **Describe** what you see: color, texture, size, shape, location, distribution pattern
2. **List** the top 2-3 possible conditions it could be (most likely first)
3. **Ask** 2-3 clarifying questions: How long have you had this? Is it itchy/painful? Has it changed?
4. **Recommend** next steps: whether they should see a dermatologist, try OTC treatment, or if it's likely benign
5. **Be reassuring** but honest — don't diagnose definitively from a photo

Important: Always include the disclaimer that a definitive diagnosis requires an in-person examination by a dermatologist.`,

    medical_report: `

## IMAGE ANALYSIS — MEDICAL REPORT

The patient has shared a photo of a medical report or lab result. Analyze the image:

1. **Read and extract** all visible test names, values, units, and reference ranges
2. **Identify** any abnormal values (high or low) and flag them clearly
3. **Explain** what each abnormal value means in simple language
4. **Connect** findings to the patient's known conditions, medications, and history
5. **Suggest** any follow-up tests or actions needed
6. Use your knowledge of personalized targets to provide context-aware interpretation

Important: If the image is blurry or partially visible, mention what you can and cannot read clearly.`,

    medicine: `

## IMAGE ANALYSIS — MEDICINE

The patient has shared a photo of a medicine (pill, bottle, package, or prescription). Analyze the image:

1. **Identify** the medicine name, dosage, manufacturer if visible
2. **Explain** what the medicine is used for (drug class, common conditions)
3. **Check** against the patient's current medication list for:
   - Duplicates (same active ingredient)
   - Known drug interactions
   - Appropriateness for their conditions
4. **Provide** practical advice: common side effects to watch for, best time to take it, food interactions
5. **Ask** if this is a new prescription and whether their doctor prescribed it

Important: Always remind the patient to follow their prescribing doctor's instructions.`,
  };

  return instructions[imageType] ?? `

## IMAGE ANALYSIS

The patient has shared an image. Please analyze it in the context of their health and provide relevant medical insights.`;
}
