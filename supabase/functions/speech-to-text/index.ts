// supabase/functions/speech-to-text/index.ts
// Deno Edge Function — Speech-to-Text via Deepgram
// Deploy: supabase functions deploy speech-to-text --no-verify-jwt
// Secret: supabase secrets set DEEPGRAM_API_KEY=...

import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const DEEPGRAM_API_KEY = Deno.env.get("DEEPGRAM_API_KEY");

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface STTRequestBody {
  audio: string; // base64-encoded audio
  mimeType?: string; // e.g., "audio/webm"
}

Deno.serve(async (req: Request) => {
  // Handle CORS preflight
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  try {
    if (!DEEPGRAM_API_KEY) {
      console.error("[speech-to-text] DEEPGRAM_API_KEY not set");
      return new Response(
        JSON.stringify({ error: "Speech-to-text service not configured", transcript: "" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    const body: STTRequestBody = await req.json();
    const { audio, mimeType = "audio/webm" } = body;

    if (!audio) {
      return new Response(
        JSON.stringify({ error: "No audio data provided", transcript: "" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 400 },
      );
    }

    console.log(`[speech-to-text] Received audio: mimeType=${mimeType}, base64 length=${audio.length}`);

    // Decode base64 to binary
    const binaryString = atob(audio);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i);
    }

    console.log(`[speech-to-text] Decoded audio: ${bytes.length} bytes`);

    // Call Deepgram pre-recorded API
    const deepgramUrl = new URL("https://api.deepgram.com/v1/listen");
    deepgramUrl.searchParams.set("model", "nova-2");
    deepgramUrl.searchParams.set("language", "en-IN");
    deepgramUrl.searchParams.set("smart_format", "true");
    deepgramUrl.searchParams.set("punctuate", "true");
    deepgramUrl.searchParams.set("diarize", "false");

    const dgResponse = await fetch(deepgramUrl.toString(), {
      method: "POST",
      headers: {
        "Authorization": `Token ${DEEPGRAM_API_KEY}`,
        "Content-Type": mimeType,
      },
      body: bytes,
    });

    console.log(`[speech-to-text] Deepgram response status: ${dgResponse.status}`);

    if (!dgResponse.ok) {
      const errText = await dgResponse.text();
      console.error(`[speech-to-text] Deepgram API error (${dgResponse.status}):`, errText);
      return new Response(
        JSON.stringify({ error: "Transcription failed", transcript: "" }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
      );
    }

    const dgData = await dgResponse.json();
    const transcript = dgData?.results?.channels?.[0]?.alternatives?.[0]?.transcript ?? "";
    const confidence = dgData?.results?.channels?.[0]?.alternatives?.[0]?.confidence ?? 0;

    console.log(`[speech-to-text] Transcript: "${transcript.substring(0, 100)}..." (confidence: ${confidence})`);

    return new Response(
      JSON.stringify({
        transcript,
        confidence,
        language: "en-IN",
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 200 },
    );
  } catch (err) {
    console.error("[speech-to-text] Error:", err);
    return new Response(
      JSON.stringify({ error: "Internal error during transcription", transcript: "" }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" }, status: 500 },
    );
  }
});
