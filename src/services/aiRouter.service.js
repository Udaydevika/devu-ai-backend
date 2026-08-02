// src/services/aiRouter.service.js

import { streamGroq } from "./groq.service.js";
import { streamGemini } from "./gemini.service.js";
import { streamOpenRouter } from "./openrouter.service.js";
import { streamHuggingFace } from "./huggingface.service.js";
import { selectModel } from "./modelRouter.service.js";

export async function getAIStream(
tool,
messages,
extra = {}
) {

try {

  const route = selectModel({
  tool,
  prompt: messages.at(-1)?.content || "",
  files: extra.files || [],
});

console.log("🧠 MODEL ROUTER:", route);

switch (route.provider) {

  // =====================================
  // ⚡ NORMAL CHAT → GROQ
  // =====================================

  case "groq":

  return await streamGroq(messages);

  // =====================================
  // 💻 CODING → GPT-4o-mini
  // =====================================

  case "coding":

    return await streamOpenRouter(
      messages,
      [],
      "openai/gpt-4o-mini"
    );

  // =====================================
  // 👁️ VISION / OCR → GEMINI
  // =====================================

 case "gemini": {

  try {

    return await streamGemini(
      messages,
      extra.imageBuffer,
      extra.mimeType
    );

  } catch (err) {

    console.error(
      "❌ GEMINI FAILED:",
      err?.message || err
    );

    console.log(
      "🔄 FALLBACK TO GPT-4o Mini"
    );

    return await streamOpenRouter(
      messages,
      [],
      "openai/gpt-4o-mini"
    );
  }
}
  // =====================================
  // 🎨 IMAGE AI → HF
  // =====================================

  case "huggingface": {

  async function* fakeStream() {

    try {

      const result =
        await streamHuggingFace(messages);

      if (typeof result === "string") {

        yield result;

      } else if (result?.url) {

        yield result.url;

      } else if (result?.text) {

        yield result.text;

      } else {

        yield "⚠️ Image AI failed.";

      }

    } catch (err) {

      console.error(
        "HF STREAM ERROR:",
        err
      );

      yield "⚠️ HuggingFace failed.";

    }

  }

  return {

    stream: fakeStream(),

    usedModel: "huggingface",

  };

}

case "audio":

  return await streamGroq(
    messages
  );

  // =====================================
  // 🌐 SEARCH → GPT-4o
  // =====================================

  case "search":

    return await streamOpenRouter(
      messages,
      [],
      "openai/gpt-4o"
    );

  // =====================================
  // 📄 FILES → GPT-4o-mini
  // =====================================

  case "file":

    return await streamOpenRouter(
      messages,
      [],
      "openai/gpt-4o-mini"
    );

  // =====================================
  // 🔥 DEFAULT → GROQ
  // =====================================

  default:

    return await streamGroq(
      messages
  );
}

} catch (err) {

console.error(
  "❌ AI ROUTER ERROR:",
  err?.message || err
);

try {

  return await streamGroq(
    messages
  );

} catch (_) {

  async function* fail() {

    yield "⚠️ AI service unavailable.";
  }

  return {
    stream: fail(),
    usedModel: "fallback-error",
  };
}


}
}
