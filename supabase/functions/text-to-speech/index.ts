// supabase/functions/text-to-speech/index.ts
// Deno Edge Function — Text-to-Speech via ElevenLabs
// Deploy: supabase functions deploy text-to-speech --no-verify-jwt
// Secret: supabase secrets set ELEVENLABS_API_KEY=...

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ELEVENLABS_API_KEY = Deno.env.get("ELEVENLABS_API_KEY");

// Default voice: "Rachel" — warm, clear female voice (good for medical context)
// You can change this to any ElevenLabs voice ID
const DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM"; // Rachel
const ARJUN_VOICE_ID = Deno.env.get("ELEVENLABS_ARJUN_VOICE_ID") || DEFAULT_VOICE_ID;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface TTSRequestBody {
  text: string;
  voice_id?: string;
}

// Strip markdown/HTML for cleaner TTS
function cleanTextForSpeech(text: string): string {
  let clean = text;

  // Remove health card blocks
  clean = clean.replace(/<!--HEALTH_CARD:[\s\S]*?END_CARD-->/g, "");

  // Remove markdown formatting
  clean = clean.replace(/\*\*(.*?)\*\*/g, "$1"); // bold
  clean = clean.replace(/\*(.*?)\*/g, "$1"); // italic
  clean = clean.replace(/#{1,6}\s*/g, ""); // headers
  clean = clean.replace(/```[\s\S]*?```/g, ""); // code blocks
  clean = clean.replace(/`(.*?)`/g, "$1"); // inline code
  clean = clean.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1"); // links
  clean = clean.replace(/^\s*[-*+]\s/gm, ""); // list bullets
  clean = clean.replace(/^\s*\d+\.\s/gm, ""); // numbered lists
  clean = clean.replace(/^\s*>\s/gm, ""); // blockquotes
  clean = clean.replace(/\n{3,}/g, "\n\n"); // excessive newlines

  // Trim and limit length (ElevenLabs has a ~5000 char limit per request)
  clean = clean.trim();
  if (clean.length > 4500) {
    // Truncate at sentence boundary
    const truncated = clean.substring(0, 4500);
    const lastPeriod = truncated.lastIndexOf(".");
    if (lastPeriod > 3000) {
      clean = truncated.substring(0, lastPeriod + 1);
    } else {
      clean = truncated + "...";
    }
  }

  return clean;
}

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!ELEVENLABS_API_KEY) {
      console.error("[text-to-speech] ELEVENLABS_API_KEY not set");
      return new Response(
        JSON.stringify({ error: "Text-to-speech service not configured — ELEVENLABS_API_KEY is missing", audio: null }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    const body: TTSRequestBody = await req.json();
    const { text, voice_id } = body;

    if (!text || text.trim().length === 0) {
      return new Response(
        JSON.stringify({ error: "No text provided", audio: null }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 },
      );
    }

    // Clean text for speech
    const cleanText = cleanTextForSpeech(text);
    console.log(`[text-to-speech] Text length: ${text.length} → cleaned: ${cleanText.length}`);

    if (cleanText.length === 0) {
      return new Response(
        JSON.stringify({ error: "No speakable text after cleaning", audio: null }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    const voiceId = voice_id || ARJUN_VOICE_ID;

    // Call ElevenLabs TTS API
    const elevenLabsUrl = `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`;

    const ttsResponse = await fetch(elevenLabsUrl, {
      method: "POST",
      headers: {
        "xi-api-key": ELEVENLABS_API_KEY,
        "Content-Type": "application/json",
        "Accept": "audio/mpeg",
      },
      body: JSON.stringify({
        text: cleanText,
        model_id: "eleven_multilingual_v2",
        voice_settings: {
          stability: 0.6,
          similarity_boost: 0.75,
          style: 0.2,
          use_speaker_boost: true,
        },
      }),
    });

    console.log(`[text-to-speech] ElevenLabs response status: ${ttsResponse.status}`);

    if (!ttsResponse.ok) {
      const errText = await ttsResponse.text();
      console.error(`[text-to-speech] ElevenLabs API error (${ttsResponse.status}):`, errText);
      return new Response(
        JSON.stringify({ error: `ElevenLabs error (${ttsResponse.status}): ${errText.substring(0, 500)}`, audio: null }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    // Convert audio response to base64
    const audioBuffer = await ttsResponse.arrayBuffer();
    const audioBytes = new Uint8Array(audioBuffer);

    // Convert to base64
    let binary = "";
    const chunkSize = 8192;
    for (let i = 0; i < audioBytes.length; i += chunkSize) {
      const chunk = audioBytes.subarray(i, Math.min(i + chunkSize, audioBytes.length));
      binary += String.fromCharCode(...chunk);
    }
    const audioBase64 = btoa(binary);

    console.log(`[text-to-speech] Audio generated: ${audioBytes.length} bytes (base64: ${audioBase64.length} chars)`);

    return new Response(
      JSON.stringify({
        audio: audioBase64,
        contentType: "audio/mpeg",
        textLength: cleanText.length,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  } catch (err) {
    console.error("[text-to-speech] Error:", err);
    return new Response(
      JSON.stringify({ error: "Internal error during speech generation", audio: null }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 },
    );
  }
});
