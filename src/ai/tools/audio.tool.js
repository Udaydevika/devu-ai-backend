
import fs from "fs";
import path from "path";
import os from "os";
import FormData from "form-data";
import fetch from "node-fetch";

export async function handleAudio(file, userPrompt = "") {
  let tempPath = "";

  try {
    if (!file?.buffer && !file?.path) {
      throw new Error("No audio file found.");
    }

    const apiKey = process.env.GROQ_API_KEY;

    const name =
      file.originalname ||
      file.name ||
      "voice_note.mp3";

    const ext = path.extname(name) || ".mp3";

    let audioBuffer = file.buffer || null;

    if (!audioBuffer && file.path && fs.existsSync(file.path)) {
      audioBuffer = fs.readFileSync(file.path);
    }

    if (!audioBuffer?.length) {
      throw new Error("Invalid audio buffer.");
    }

    console.log("🎧 AUDIO RECEIVED:", {
      name,
      size: audioBuffer.length,
      mime: file.mimetype,
    });

    // Save temporary file for Whisper
    tempPath = path.join(
      os.tmpdir(),
      `devu_${Date.now()}${ext}`
    );

    fs.writeFileSync(tempPath, audioBuffer);

    // Save permanent audio
    const fileName = `audio_${Date.now()}${ext}`;

    const dir = path.join(
      process.cwd(),
      "public",
      "generated"
    );

    fs.mkdirSync(dir, { recursive: true });

    const finalPath = path.join(dir, fileName);

    fs.writeFileSync(finalPath, audioBuffer);

    const base = (
      process.env.PUBLIC_URL ||
      "https://devu-ai.onrender.com"
    ).replace(/\/+$/, "");

    const fileUrl = `${base}/generated/${fileName}`;

    console.log("✅ AUDIO SAVED:", fileUrl);

    // Audio can still be played if transcription is unavailable
    if (!apiKey) {
      console.warn("⚠️ GROQ_API_KEY missing.");

      return {
        type: "audio",
        url: fileUrl,
        transcript: "",
        text: "Audio uploaded successfully. Transcription is unavailable.",
      };
    }

    // Groq Whisper transcription
    const form = new FormData();

    form.append(
      "file",
      fs.createReadStream(tempPath),
      {
        filename: name,
        contentType: file.mimetype || "application/octet-stream",
      }
    );

    form.append("model", "whisper-large-v3");

    form.append("response_format", "json");

    console.log("🚀 STARTING WHISPER");

    const controller = new AbortController();

    const timeout = setTimeout(() => {
      controller.abort();
    }, 90000);

    let response;

    try {
      response = await fetch(
        "https://api.groq.com/openai/v1/audio/transcriptions",
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${apiKey}`,
            ...form.getHeaders(),
          },
          body: form,
          signal: controller.signal,
        }
      );
    } finally {
      clearTimeout(timeout);
    }

    if (!response.ok) {
      const errorBody = await response.text();

      throw new Error(
        `Groq Whisper HTTP ${response.status}: ${errorBody.slice(0, 500)}`
      );
    }

    const data = await response.json();

    let transcript = String(data?.text || "")
      .replace(/\uFFFD/g, "")
      .trim();

    if (!transcript) {
      throw new Error("Whisper returned an empty transcript.");
    }

    console.log(
      "📝 TRANSCRIPT:",
      transcript.substring(0, 200)
    );

    const promptMode = String(userPrompt || "")
      .toLowerCase()
      .trim();

    let finalText = transcript;

    if (
      promptMode.includes("summary") ||
      promptMode.includes("summarize")
    ) {
      if (transcript.length > 2000) {
        finalText =
          transcript.slice(0, 2000) +
          "\n\n...[truncated]";
      }
    }

    console.log("✅ AUDIO TRANSCRIPTION SUCCESS");

    return {
      type: "audio",
      url: fileUrl,
      transcript,
      text: finalText,
    };

  } catch (err) {
    console.error("❌ AUDIO TOOL ERROR:", err.message);

    return {
      type: "text",
      text: `⚠️ Audio processing failed: ${err.name === "AbortError" ? "Transcription timed out." : err.message}`,
      transcript: "",
      url: null,
    };

  } finally {
    try {
      if (tempPath && fs.existsSync(tempPath)) {
        fs.unlinkSync(tempPath);
      }
    } catch (err) {
      console.error("TEMP FILE CLEANUP ERROR:", err.message);
    }
  }
}
