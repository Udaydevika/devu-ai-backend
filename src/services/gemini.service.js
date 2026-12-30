
import fetch from "node-fetch";

const GEMINI_MODEL = "gemini-2.5-flash";

export async function streamGemini(
  messages = [],
  imageBuffer = null,
  mimeType = "image/jpeg"
) {
  const apiKey = process.env.GEMINI_API_KEY;

  if (!apiKey) {
    throw new Error("GEMINI_API_KEY missing");
  }

  if (!Array.isArray(messages)) {
    throw new Error("Messages must be an array");
  }

  const url =
    `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`;

  let systemText = "";

  const contents = messages
    .filter((m) => ["user", "assistant", "system"].includes(m?.role))
    .map((m) => {
      const role = m.role === "assistant" ? "model" : "user";

      let content = m.content;

      if (Array.isArray(content)) {
        content = content
          .filter((p) => p.type === "text")
          .map((p) => p.text || "")
          .join(" ");
      }

      content = String(content || "").trim();

      if (m.role === "system") {
        systemText += content + "\n";
        return null;
      }

      return {
        role,
        parts: [{ text: content || "Hello" }],
      };
    })
    .filter(Boolean);

  if (contents.length === 0) {
    contents.push({
      role: "user",
      parts: [{ text: "Hello" }],
    });
  }

  // Attach the uploaded image to the latest user message.
  if (Buffer.isBuffer(imageBuffer) && imageBuffer.length > 0) {
    const lastUser = [...contents]
      .reverse()
      .find((item) => item.role === "user");

    if (!lastUser) {
      throw new Error("No user message available for image");
    }

    lastUser.parts.push({
      inlineData: {
        mimeType,
        data: imageBuffer.toString("base64"),
      },
    });
  }

  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, 90000);

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      signal: controller.signal,
      body: JSON.stringify({
        ...(systemText.trim()
          ? {
              systemInstruction: {
                parts: [{ text: systemText.trim() }],
              },
            }
          : {}),
        contents,
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 2048,
          topP: 0.95,
        },
      }),
    });

    const rawText = await response.text();

    if (!response.ok) {
      console.error(
        "[GEMINI API ERROR]",
        response.status,
        rawText.slice(0, 1500)
      );

      throw new Error(`Gemini HTTP ${response.status}`);
    }

    let data;

    try {
      data = JSON.parse(rawText);
    } catch {
      throw new Error("Gemini returned invalid JSON");
    }

    // IMPORTANT: Collect text from ALL returned chunks.
    const responses = Array.isArray(data) ? data : [data];

    const output = responses
      .flatMap((item) =>
        item?.candidates?.[0]?.content?.parts || []
      )
      .map((part) => part?.text || "")
      .join("")
      .trim();

    if (!output) {
      console.error(
        "[GEMINI EMPTY RESPONSE]",
        JSON.stringify(data).slice(0, 1500)
      );

      throw new Error("Gemini returned empty response");
    }

    console.log(
      "[GEMINI SUCCESS]",
      "Image:",
      Boolean(imageBuffer),
      "Characters:",
      output.length
    );

    async function* streamTokens() {
      // Deliver the complete answer in manageable pieces.
      for (let i = 0; i < output.length; i += 35) {
        yield output.slice(i, i + 35);
      }
    }

    return {
      stream: streamTokens(),
      text: output,
      usedModel: GEMINI_MODEL,
    };
  } catch (err) {
    console.error("[GEMINI ERROR]", err.message);
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}
