import { streamGroq } from "./groq.service.js";
import { streamGemini } from "./gemini.service.js";
import { streamOpenRouter } from "./openrouter.service.js";
import { streamHuggingFace } from "./huggingface.service.js";
import { selectModel } from "./modelRouter.service.js";

const OPENROUTER_MODEL = "openai/gpt-4o-mini";
const OPENROUTER_REASONING_MODEL = "openai/gpt-4o";

function isValidStream(result) {
  return (
    result?.stream &&
    typeof result.stream[Symbol.asyncIterator] === "function"
  );
}

async function getFallbackStream(
  factories,
  fallbackName = "fallback"
) {
  let lastError;

  for (const factory of factories) {
    try {
      const result = await factory();

      if (!isValidStream(result)) {
        throw new Error("Provider returned an invalid stream");
      }

      return result;
    } catch (err) {
      lastError = err;

      console.error(
        `[${fallbackName}] Provider failed:`,
        err?.message || err
      );
    }
  }

  throw lastError || new Error(`${fallbackName} unavailable`);
}

async function routeWithFallback(
  primaryFactory,
  fallbacks,
  routeName = "AI"
) {
  let primary;

  try {
    primary = await primaryFactory();

    if (!isValidStream(primary)) {
      throw new Error("Primary provider returned an invalid stream");
    }
  } catch (err) {
    console.error(
      `[${routeName}] Primary setup failed:`,
      err?.message || err
    );

    return await getFallbackStream(fallbacks, routeName);
  }

  const result = {
    usedModel: primary.usedModel || "primary",
    stream: null,
  };

  result.stream = (async function* () {
    let sentText = false;

    try {
      for await (const token of primary.stream) {
        if (typeof token === "string" && token.length > 0) {
          sentText = true;
          yield token;
        }
      }

      if (!sentText) {
        throw new Error("Primary provider returned an empty response");
      }
    } catch (err) {
      console.error(
        `[${routeName}] Primary stream failed:`,
        err?.message || err
      );

      // Never combine two different answers.
      if (sentText) {
        throw err;
      }

      const fallback = await getFallbackStream(
        fallbacks,
        `${routeName} fallback`
      );

      result.usedModel = fallback.usedModel || "fallback";

      let fallbackSentText = false;

      for await (const token of fallback.stream) {
        if (typeof token === "string" && token.length > 0) {
          fallbackSentText = true;
          yield token;
        }
      }

      if (!fallbackSentText) {
        throw new Error("Fallback provider returned an empty response");
      }
    }
  })();

  return result;
}

function createGroqFallbacks(messages, extra = {}) {
  return [
    () =>
      streamGemini(
        messages,
        extra.imageBuffer,
        extra.mimeType
      ),

    () =>
      streamOpenRouter(
        messages,
        extra.images || [],
        OPENROUTER_MODEL
      ),
  ];
}

function createOpenRouterFallbacks(messages, extra = {}) {
  return [
    () =>
      streamGemini(
        messages,
        extra.imageBuffer,
        extra.mimeType
      ),

    () => streamGroq(messages),
  ];
}

export async function getAIStream(
  tool,
  messages = [],
  extra = {}
) {
  try {
    if (!Array.isArray(messages)) {
      throw new Error("Messages must be an array");
    }

    const lastUserMessage = [...messages]
      .reverse()
      .find((message) => message?.role === "user");

    const prompt =
      typeof lastUserMessage?.content === "string"
        ? lastUserMessage.content
        : "";

    const route = selectModel({
      tool,
      prompt,
      files: extra.files || [],
    });

    if (!route?.provider) {
      throw new Error("Model router returned no provider");
    }

    console.log("MODEL ROUTER:", route);

    switch (route.provider) {
      // =================================
      // GROQ
      // =================================

      case "groq":
      case "audio":
        return await routeWithFallback(
          () => streamGroq(messages, route.model),
          createGroqFallbacks(messages, extra),
          "Groq"
        );

      // =================================
      // OPENROUTER
      // =================================

      case "openrouter":
      case "coding":
      case "search":
      case "file": {
        const selectedModel =
          route.model ||
          (route.provider === "search"
            ? OPENROUTER_REASONING_MODEL
            : OPENROUTER_MODEL);

        return await routeWithFallback(
          () =>
            streamOpenRouter(
              messages,
              extra.images || [],
              selectedModel
            ),
          createOpenRouterFallbacks(messages, extra),
          "OpenRouter"
        );
      }

      // =================================
      // GEMINI
      // =================================

      case "gemini":
        return await routeWithFallback(
          () =>
            streamGemini(
              messages,
              extra.imageBuffer,
              extra.mimeType
            ),
          [
            () =>
              streamOpenRouter(
                messages,
                extra.images || [],
                OPENROUTER_MODEL
              ),
          ],
          "Gemini"
        );

      // =================================
      // HUGGING FACE
      // =================================

      case "huggingface": {
        async function* imageStream() {
          const response = await streamHuggingFace(messages);

          if (typeof response === "string" && response.trim()) {
            yield response;
            return;
          }

          if (response?.stream) {
            for await (const token of response.stream) {
              if (typeof token === "string" && token.length > 0) {
                yield token;
              }
            }
            return;
          }

          if (response?.url) {
            yield response.url;
            return;
          }

          if (response?.text) {
            yield response.text;
            return;
          }

          throw new Error("HuggingFace returned no usable result");
        }

        return {
          stream: imageStream(),
          usedModel: route.model || "huggingface",
        };
      }

      // =================================
      // UNKNOWN PROVIDER
      // =================================

      default:
        throw new Error(
          `Unsupported AI provider: ${route.provider}`
        );
    }
  } catch (err) {
    console.error(
      "AI ROUTER ERROR:",
      err?.message || err
    );

    async function* fail() {
      yield "⚠️ AI service unavailable. Please try again.";
    }

    return {
      stream: fail(),
      usedModel: "fallback-error",
    };
  }
}
