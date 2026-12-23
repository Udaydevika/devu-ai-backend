
import fetch from "node-fetch";

const OPENROUTER_URL =
  "https://openrouter.ai/api/v1/chat/completions";

export async function streamOpenRouter(
  messages = [],
  images = [],
  model = "openai/gpt-4o-mini"
) {
  const apiKey = process.env.OPENROUTER_API_KEY;

  if (!apiKey) {
    throw new Error("OPENROUTER_API_KEY missing");
  }

  if (!Array.isArray(messages)) {
    throw new Error("Messages must be an array");
  }

  // Format conversation messages.
  const formattedMessages = messages
    .filter((m) =>
      ["system", "user", "assistant"].includes(m?.role)
    )
    .map((m) => ({
      role: m.role,
      content: m.content ?? "",
    }));

  // Attach images to the latest user message.
  if (Array.isArray(images) && images.length > 0) {
    const lastUserIndex = formattedMessages.findLastIndex(
      (m) => m.role === "user"
    );

    if (lastUserIndex === -1) {
      throw new Error("An image requires a user message");
    }

    const lastUserMessage = formattedMessages[lastUserIndex];

    const textContent =
      typeof lastUserMessage.content === "string"
        ? lastUserMessage.content
        : "Explain this image";

    formattedMessages[lastUserIndex] = {
      role: "user",
      content: [
        {
          type: "text",
          text: textContent,
        },
        ...images.map((img) => ({
          type: "image_url",
          image_url: {
            url: img,
          },
        })),
      ],
    };
  }

  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, 120000);

  let response;

  try {
    response = await fetch(OPENROUTER_URL, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
        "HTTP-Referer":
          process.env.OPENROUTER_SITE_URL || "https://devu-ai.onrender.com",
        "X-Title": "DevU.AI",
      },
      body: JSON.stringify({
        model,
        messages: formattedMessages,
        stream: true,
        temperature: 0.7,
        max_tokens: 2048,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorText = await response.text();

      throw new Error(
        `OpenRouter HTTP ${response.status}: ${errorText.slice(0, 1000)}`
      );
    }

    if (!response.body) {
      throw new Error("OpenRouter returned no response body");
    }
  } catch (err) {
    clearTimeout(timeout);
    throw err;
  }

  async function* streamTokens() {
    const decoder = new TextDecoder();

    let buffer = "";
    let fullText = "";
    let receivedDone = false;

    try {
      for await (const chunk of response.body) {
        buffer += decoder.decode(chunk, { stream: true });

        let newlineIndex;

        while ((newlineIndex = buffer.indexOf("\n")) !== -1) {
          const line = buffer.slice(0, newlineIndex).replace(/\r$/, "");
          buffer = buffer.slice(newlineIndex + 1);

          if (!line.startsWith("data:")) {
            continue;
          }

          const data = line.slice(5).trim();

          if (!data) {
            continue;
          }

          if (data === "[DONE]") {
            receivedDone = true;
            return;
          }

          let parsed;

          try {
            parsed = JSON.parse(data);
          } catch (err) {
            throw new Error("OpenRouter returned invalid SSE JSON");
          }

          if (parsed?.error) {
            throw new Error(
              parsed.error.message || "OpenRouter stream error"
            );
          }

          const token = parsed?.choices?.[0]?.delta?.content;

          if (typeof token === "string" && token.length > 0) {
            fullText += token;
            yield token;
          }
        }
      }

      // Process any final incomplete line.
      buffer += decoder.decode();

      const finalLine = buffer.trim();

      if (finalLine.startsWith("data:")) {
        const data = finalLine.slice(5).trim();

        if (data && data !== "[DONE]") {
          const parsed = JSON.parse(data);

          if (parsed?.error) {
            throw new Error(
              parsed.error.message || "OpenRouter stream error"
            );
          }

          const token = parsed?.choices?.[0]?.delta?.content;

          if (typeof token === "string" && token.length > 0) {
            fullText += token;
            yield token;
          }
        }
      }

      if (!fullText.trim()) {
        throw new Error(
          "OpenRouter completed without returning text"
        );
      }

      if (!receivedDone) {
        console.warn(
          "OpenRouter stream ended without [DONE]"
        );
      }
    } finally {
      clearTimeout(timeout);

      if (!receivedDone) {
        response.body.destroy?.();
      }
    }
  }

  return {
    stream: streamTokens(),
    usedModel: model,
  };
}
