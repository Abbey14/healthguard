import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const ELEVENLABS_API_KEY = Deno.env.get("ELEVENLABS_API_KEY");
const SCRIBE_URL = "https://api.elevenlabs.io/v1/speech-to-text";

Deno.serve(async (req: Request) => {
  try {
    const { audio_base64, content_type } = await req.json();

    if (!audio_base64) {
      return new Response(
        JSON.stringify({ error: "audio_base64 is required" }),
        { status: 400, headers: { "Content-Type": "application/json" } },
      );
    }

    if (!ELEVENLABS_API_KEY) {
      return new Response(
        JSON.stringify({ error: "ELEVENLABS_API_KEY not configured" }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }

    // Convert base64 to binary
    const binaryStr = atob(audio_base64);
    const bytes = new Uint8Array(binaryStr.length);
    for (let i = 0; i < binaryStr.length; i++) {
      bytes[i] = binaryStr.charCodeAt(i);
    }

    const mimeType = content_type || "audio/webm";
    const ext = mimeType.includes("webm")
      ? "webm"
      : mimeType.includes("ogg")
        ? "ogg"
        : mimeType.includes("mp4")
          ? "mp4"
          : "webm";

    // Build FormData for ElevenLabs Scribe API
    const formData = new FormData();
    formData.append(
      "file",
      new Blob([bytes], { type: mimeType }),
      `recording.${ext}`,
    );
    formData.append("model_id", "scribe_v1");
    // Don't set language_code — let Scribe auto-detect (Hindi, English, Hinglish)

    const response = await fetch(SCRIBE_URL, {
      method: "POST",
      headers: {
        "xi-api-key": ELEVENLABS_API_KEY,
      },
      body: formData,
    });

    if (!response.ok) {
      const errorText = await response.text().catch(() => "Unknown error");
      console.error(
        `ElevenLabs Scribe error: HTTP ${response.status}`,
        errorText,
      );
      return new Response(
        JSON.stringify({
          error: `Transcription failed: HTTP ${response.status}`,
          details: errorText.substring(0, 500),
        }),
        { status: 500, headers: { "Content-Type": "application/json" } },
      );
    }

    const data = await response.json();

    return new Response(
      JSON.stringify({
        transcript: data.text || "",
        language_code: data.language_code || "unknown",
      }),
      { headers: { "Content-Type": "application/json" } },
    );
  } catch (err) {
    console.error("transcribe-voice error:", err);
    return new Response(
      JSON.stringify({ error: String(err) }),
      { status: 500, headers: { "Content-Type": "application/json" } },
    );
  }
});
