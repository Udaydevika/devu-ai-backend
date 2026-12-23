
import Groq from "groq-sdk";

const DEFAULT_GROQ_MODEL =
  process.env.GROQ_MODEL || "openai/gpt-oss-20b";

export async function streamGroq(
  messages = [],
  model = DEFAULT_GROQ_MODEL
) {
  if (!process.env.GROQ_API_KEY) {
    throw new Error("GROQ_API_KEY missing");
  }

  if (!Array.isArray(messages)) {
    throw new Error("Messages must be an array");
  }

  const groq = new Groq({
    apiKey: process.env.GROQ_API_KEY,
    timeout: 30000,
    maxRetries: 1,
  });

  const formattedMessages = [
    {
      role: "system",
      content:
        "You are DevU AI. Be smart, fast, clear, helpful, and human-like. Give direct answers and avoid unnecessary repetition.",
    },
    ...messages
      .filter(
        (m) =>
          ["system", "user", "assistant"].includes(m?.role) &&
          typeof m?.content === "string" &&
          m.content.trim().length > 0
      )
      .map((m) => ({
        role: m.role,
        content: m.content,
      })),
  ];

  const stream = await groq.chat.completions.create({
    model,
    messages: formattedMessages,
    stream: true,
    temperature: 0.7,
    max_completion_tokens: 1024,
  });

  async function* streamTokens() {
    let hasToken = false;

    for await (const chunk of stream) {
      const token = chunk?.choices?.[0]?.delta?.content;

      if (typeof token === "string" && token.length > 0) {
        hasToken = true;
        yield token;
      }
    }

    if (!hasToken) {
      throw new Error("Groq returned an empty response");
    }
  }

  return {
    stream: streamTokens(),
    usedModel: model,
  };
}
