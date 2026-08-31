// supabase/functions/ai-doctor-chat/index.ts
// Deno Edge Function — AI Doctor chat via direct provider APIs
// Supports text chat + multimodal vision (image analysis)
// Deploy: supabase functions deploy ai-doctor-chat

import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { buildSystemPrompt } from "./system-prompt.ts";
import { callOpenRouter } from "../_shared/openrouter.ts";
const DEFAULT_MODEL = "anthropic/claude-sonnet-5";
const VISION_MODEL = "anthropic/claude-sonnet-5"; // Vision-capable model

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
    // Extract user ID from auth header for API key lookup
    let userId: string | undefined;
    const authHeader = req.headers.get("Authorization");
    if (authHeader) {
      try {
        const { createClient } = await import("jsr:@supabase/supabase-js@2");
        const supabase = createClient(
          Deno.env.get("SUPABASE_URL")!,
          Deno.env.get("SUPABASE_ANON_KEY")!,
        );
        const { data: { user }, error: authError } = await supabase.auth.getUser(authHeader.replace("Bearer ", ""));
        userId = user?.id;
        if (authError) {
          console.warn(`[ai-doctor-chat] Auth extraction error: ${authError.message}`);
        }
        console.log(`[ai-doctor-chat] Auth: userId=${userId?.substring(0, 8) || 'none'}, hasToken=${!!authHeader}`);
      } catch (err) {
        console.error(`[ai-doctor-chat] Auth extraction exception:`, err instanceof Error ? err.message : String(err));
      }
    } else {
      console.log(`[ai-doctor-chat] No Authorization header present`);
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

    // Inject image into the last user message if image_url is provided
    // The frontend sends image_url as a Supabase Storage public URL (https://...)
    // but the Anthropic/Google direct APIs only accept base64 data: URIs.
    // So we fetch the image and convert to base64 before sending.
    if (hasImage && image_url) {
      // Find the last user message
      for (let i = fullMessages.length - 1; i >= 0; i--) {
        if (fullMessages[i].role === "user") {
          const existingContent = fullMessages[i].content;

          // If the content is already a multimodal array with a data: URI image, skip injection
          if (Array.isArray(existingContent) && existingContent.some((p: any) =>
            p.type === "image_url" && p.image_url?.url?.startsWith("data:")
          )) {
            console.log(`[ai-doctor-chat] Image already in messages as base64 data URI, skipping injection`);
            break;
          }

          // Extract text content from whatever format it's in
          const textContent = typeof existingContent === "string"
            ? existingContent
            : Array.isArray(existingContent)
              ? existingContent.filter((p: any) => p.type === "text").map((p: any) => p.text).join("\n")
              : String(existingContent);

          // Convert image URL to base64 data URI if it's an HTTP URL
          let imageDataUrl = image_url;
          if (image_url.startsWith("http")) {
            console.log(`[ai-doctor-chat] Fetching image from URL: ${image_url.substring(0, 80)}...`);
            try {
              const imgResponse = await fetch(image_url);
              if (imgResponse.ok) {
                const imgBuffer = await imgResponse.arrayBuffer();
                const imgBytes = new Uint8Array(imgBuffer);
                // Build base64 string in chunks to avoid stack overflow on large images
                let binaryStr = "";
                const chunkSize = 8192;
                for (let j = 0; j < imgBytes.length; j += chunkSize) {
                  const chunk = imgBytes.subarray(j, j + chunkSize);
                  binaryStr += String.fromCharCode(...chunk);
                }
                const base64 = btoa(binaryStr);
                const contentType = imgResponse.headers.get("content-type") || "image/jpeg";
                imageDataUrl = `data:${contentType};base64,${base64}`;
                console.log(`[ai-doctor-chat] Image fetched and converted to base64 (${Math.round(imgBuffer.byteLength / 1024)}KB)`);
              } else {
                console.error(`[ai-doctor-chat] Failed to fetch image: ${imgResponse.status}`);
              }
            } catch (fetchErr) {
              console.error(`[ai-doctor-chat] Image fetch error:`, fetchErr);
            }
          }

          // Replace the last user message content with multimodal array
          fullMessages[i].content = [
            { type: "image_url", image_url: { url: imageDataUrl } },
            { type: "text", text: textContent || "Please analyze this image." },
          ];
          console.log(`[ai-doctor-chat] Injected image into last user message (type: ${image_type}, format: ${imageDataUrl.startsWith("data:") ? "base64" : "url"})`);
          break;
        }
      }
    }

    // Choose model — use vision model if image is present
    const selectedModel = hasImage
      ? (model ?? VISION_MODEL)
      : (model ?? DEFAULT_MODEL);

    console.log(`[ai-doctor-chat] Sending ${fullMessages.length} messages to AI (model: ${selectedModel})`);

    // Call AI via direct provider routing
    const result = await callOpenRouter({
      model: selectedModel,
      messages: fullMessages as { role: "system" | "user" | "assistant"; content: string | any[] }[],
      max_tokens: 2048,
      temperature: 0.7,
      user_id: userId,
    });

    if (!result.success) {
      console.error(`[ai-doctor-chat] AI error: type=${result.error_type}, http=${result.http_status}, latency=${result.latency_ms}ms, error=${result.error}, provider=${result.provider_route}`);
      return new Response(
        JSON.stringify({
          content: `I'm sorry, I'm having a brief technical difficulty. Please try sending your message again in a moment.`,
          model: "error",
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    const assistantContent = result.content;
    const usedModel = result.model ?? selectedModel;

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
