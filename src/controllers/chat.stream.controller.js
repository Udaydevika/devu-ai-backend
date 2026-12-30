// src/controllers/chat.stream.controller.js
import fs from "fs";

import {
  getChatSummary,
  saveChatSummary,
} from "../services/chatSummary.service.js";

import {
  generateSummary,
  updateSummary,
} from "../services/summaryGenerator.service.js";
import { indexDocument } from "../services/documentIndexer.service.js";
import { extractAndStoreMemory } from "../services/memoryExtractor.js";
import { getUserMemory } from "../services/memory.service.js";
import { buildMemorySystemPrompt } from "../utils/memoryPrompt.js";
import { getAIStream } from "../services/aiRouter.service.js";
import { decideTool } from "../services/toolPlanner.service.js";
import { detectTool } from "../ai/toolRouter.js";

import { handleFile } from "../ai/tools/file.tool.js";
import { handleAudio } from "../ai/tools/audio.tool.js";
import { handleOCR } from "../ai/tools/ocr.tool.js";

import {
  generateImage,
  generateVariations,
} from "../ai/tools/image.tool.js";

import { editImage } from "../ai/tools/image.edit.tool.js";

import { getLiveNews } from "../ai/tools/news.tool.js";

import { createPDF } from "../ai/tools/pdf.tool.js";

import { generateResume } from "../ai/tools/resume.tool.js";

import { handleVision } from "../ai/tools/vision.tool.js";
import { handleVideo } from "../ai/tools/video.tool.js";
import {
  readPDF
}
from "../ai/tools/pdf.tool.js";


// ==========================================
// SSE HELPERS
// ==========================================

function done(
  res,
  ping
) {

  clearInterval(ping);

  if (
    res.writableEnded ||
    res.destroyed
  ) {
    return;
  }

  try {

    // ✅ FINAL JSON EVENT
    res.write(
      `data: ${JSON.stringify({
        done: true
      })}\n\n`
    );

    // ✅ FINAL SSE CLOSE
    res.write(
      "data: [DONE]\n\n"
    );

    res.end();

  } catch (err) {

    console.error(
      "DONE ERROR:",
      err.message
    );
  }
}

function send(res, type, content) {

  if (
    res.writableEnded ||
    res.destroyed
  ) {
    return;
  }

  try {

    const payload = {
      type,
    };

    // =========================
    // TEXT
    // =========================

    if (
      typeof content === "string"
    ) {

      payload.content =
        content;

      payload.text =
        content;
    }

    // =========================
    // OBJECT
    // =========================

    else if (
      typeof content === "object"
    ) {

      Object.assign(
        payload,
        content
      );
    }

    const safePayload =
  JSON.stringify(payload);

if (!safePayload) return;

res.write(
  `data: ${safePayload}\n\n`
);

    res.flush?.();

  } catch (err) {

    console.error(
      "SEND ERROR:",
      err.message
    );
  }
}

function sendDownload(
  res,
  name,
  url,
  kind = "file"
) {

  send(
    res,
    "download",
    {
      name,
      url,
      kind,
    }
  );
}

function startSSE(res) {

  // ======================================
  // ✅ SSE HEADERS
  // ======================================

  res.writeHead(200, {

    "Content-Type":
      "text/event-stream",

    "Cache-Control":
      "no-cache, no-transform",

    Connection:
      "keep-alive",

    "X-Accel-Buffering":
      "no",
  });

  // ✅ IMPORTANT
  res.flushHeaders?.();

  // ======================================
  // ❤️ KEEP ALIVE
  // ======================================

  return setInterval(() => {

    if (
      !res.writableEnded
    ) {

    res.write(
  `event: ping\ndata: ok\n\n`
);
    }

  }, 5000);
}

function getLastText(messages = []) {

  const last =
    messages[messages.length - 1];

  if (!last) return "";

  // Flutter array content
  if (
    Array.isArray(last.content)
  ) {

    const txt =
      last.content.find(
        (p) => p.type === "text"
      );

    return (
      txt?.text?.trim() || ""
    );
  }

  return String(
    last.content || ""
  ).trim();
}

// ==========================================
// MAIN CONTROLLER
// ==========================================

export const chatStreamController = [

  async (req, res) => {

    const ping =
      startSSE(res);

    // =====================================
    // CLIENT DISCONNECT
    // =====================================

  req.on("aborted", () => {

console.log("🔌 Client aborted");

clearInterval(ping);

});

    try {

      // ======================================
      // PARSE MESSAGES
      // ======================================

      const messages =
        typeof req.body.messages ===
        "string"

          ? JSON.parse(
              req.body.messages
            )

          : req.body.messages || [];

      const prompt =
        getLastText(messages);

        const userId = req.userId;
const isTemporaryChat =
  req.isTemporaryChat === true;

      // ======================================
      // FILES
      // ======================================

      const rawFiles =
  req.files

    ? Array.isArray(req.files)

      ? req.files

      : Object.values(
          req.files
        ).flat()

    : req.file

    ? [req.file]

    : [];
      // ======================================
      // NORMALIZE FILES
      // ======================================

    const files = rawFiles.map((f) => {

  let buffer = null;

  // ======================================
  // MEMORY STORAGE
  // ======================================

  if (f.buffer) {

    buffer = f.buffer;
  }

  // ======================================
  // DISK STORAGE
  // ======================================

  else if (f.path) {

    try {

      buffer = fs.readFileSync(
        f.path
      );

    } catch (err) {

      console.error(
        "FILE READ ERROR:",
        err
      );
    }
  }

  return {

   name:
  f.originalname ||
  f.name ||
  "file",

    originalname:
      f.originalname,

    mimetype:
      f.mimetype,

    mimeType:
      f.mimetype,

    path:
      f.path || null,

    size:
      f.size,

    buffer,
  };
});

      const file =
        files[0];

        console.log(
  "📦 RECEIVED FILE:",
  file
    ? {
        name: file.originalname || file.name,
        mime: file.mimetype || file.mimeType,
        size: file.size,
        hasBuffer: !!file.buffer,
        hasPath: !!file.path,
      }
    : "NO FILE"
);

        if (
  file &&
  !file.buffer &&
  !file.path
) {

  send(
    res,
    "text",
    "⚠️ Invalid uploaded file."
  );

  return done(
    res,
    ping
  );
}

// ======================================
// MEMORY EXTRACTION
// ======================================

if (
  userId &&
  !isTemporaryChat &&
  prompt
) {
  extractAndStoreMemory({
    userId,
    message: prompt,
  }).catch(console.error);
}

// ======================================
// LOAD RELEVANT MEMORY
// ======================================

let memoryPrompt = null;

if (
  userId &&
  !isTemporaryChat
) {
  try {
    const memories =
  await getUserMemory(
    userId,
    15,
    prompt
  );

    memoryPrompt =
      buildMemorySystemPrompt(
        memories
      );
  } catch (err) {
    console.error(
      "Memory Load Error:",
      err
    );
  }
}
      

    // ======================================
// 🧠 AI TOOL PLANNER
// ======================================

const plan = await decideTool({
  prompt: prompt || "",
  files: files || [],
});

const tool = plan.tool || "groq_chat";

console.log("🧠 TOOL:", tool);
console.log("🎯 CONFIDENCE:", plan.confidence);
console.log("💬 REASON:", plan.reason);

      console.log(
  "📂 FILES:",
  files?.map((f) => ({
    name:
      f.originalname,

    mime:
      f.mimetype,
  }))
);

console.log(
  "🧠 TOOL:",
  tool
);

      // ======================================
      // FILE MODE
      // ======================================

      if (file) {

      const mime = String(
  file.mimeType ||
  file.mimetype ||
  file.type ||
  ""
)
.toLowerCase()
.trim();

        console.log(
  "📦 FINAL MIME:",
  mime
);
        // ====================================
        // 🎨 IMAGE VARIATIONS
        // ====================================

        if (
          tool ===
          "image_variation"
        ) {

          try {

            const imgs =
              await generateVariations(
                prompt,
                3
              );

            imgs.forEach(
              (img) => {

                send(
                  res,
                  "image",
                  img
                );
              }
            );

            return done(
              res,
              ping
            );

          } catch (err) {

            console.error(
              "VARIATION ERROR:",
              err
            );

            send(
              res,
              "text",
              "⚠️ Image variation failed."
            );

            return done(
              res,
              ping
            );
          }
        }

        // ====================================
        // 🖌 IMAGE EDIT
        // ====================================

        if (
          tool ===
          "image_edit"
        ) {

          try {

            const out =
              await editImage(
                file,
                prompt
              );

            if (
              typeof out === "string"
            ) {

              send(
                res,
                "image",
                out
              );

              sendDownload(
                res,
                "Edited Image",
                out,
                "image"
              );

            } else if (
              out?.url
            ) {

              send(
                res,
                "image",
                out.url
              );

              sendDownload(
                res,
                "Edited Image",
                out.url,
                "image"
              );

            } else {

              send(
                res,
                "text",
                out?.text ||
                "⚠️ Image edit failed."
              );
            }

            return done(
              res,
              ping
            );

          } catch (err) {

            console.error(
              "EDIT ERROR:",
              err
            );

            send(
              res,
              "text",
              "⚠️ Failed to edit image."
            );

            return done(
              res,
              ping
            );
          }
        }

        // ====================================
        // 🎬 IMAGE TO VIDEO
        // ====================================

        if (
          tool ===
          "image_video"
        ) {

          send(
            res,
            "text",
            "⚠️ Image to video temporarily disabled."
          );

          return done(
            res,
            ping
          );
        }

        // ====================================
        // 🖼 IMAGE / OCR / CAMERA AI
        // ====================================

        if (
          mime.startsWith(
            "image/"
          )
        ) {

         console.log(
  "🖼 IMAGE FILE:",
  {
    name:
      file.originalname,

    mime:
      file.mimetype,

    size:
      file.size,

    hasBuffer:
      !!file.buffer,
  }
);

try {

            // ==================================
            // IMAGE GENERATION
            // ==================================

            if (
  tool ===
  "image_generation"
) {

              const out =
                await generateImage(
                  prompt
                );

              if (
                out?.type ===
                "image"
              ) {

                send(
                  res,
                  "image",
                  out.url
                );

                sendDownload(
                  res,
                  "Generated Image",
                  out.url,
                  "image"
                );

              } else {

                send(
                  res,
                  "text",
                  out?.text ||
                  "⚠️ Image generation failed."
                );
              }

              return done(
                res,
                ping
              );
            }

            // ==================================
            // OCR / VISION
            // ==================================

            let result = "";

            const lower =
              prompt.toLowerCase();

            // OCR
            if (

              lower.includes(
                "extract text"
              ) ||

              lower.includes(
                "ocr"
              ) ||

              lower.includes(
                "read text"
              ) ||

              lower.includes(
                "scan text"
              ) ||

              lower.includes(
                "document"
              ) ||

               lower.includes(
    "summarize this document"
  )

            ) {

              result =
                await handleOCR(
                  file,
                  prompt
                );

            } else {

              // Vision AI
              if (
  !file.buffer
) {

  send(
    res,
    "text",
    "⚠️ Image buffer missing."
  );

  return done(
    res,
    ping
  );
}

console.log(
  "🖼 IMAGE BUFFER:",
  !!file.buffer,
  file.buffer?.length
);

console.log("🚀 STARTING VISION");

result =
  await handleVision(
    {
      buffer: file.buffer,
      mimetype: file.mimeType,
      originalname:
        file.originalname ||
        file.name,
    },
    prompt
  );

console.log("✅ VISION RESULT:", result);
            }

      if (
  result?.text?.includes(
    "AI service"
  )
) {

  console.log(
    "⚠️ Gemini busy"
  );

  send(
    res,
    "text",
    "⚠️ Gemini busy. Please retry."
  );
} 

  // ==================================
// SEND IMAGE RESULT
// ==================================

if (
  result?.type === "image" ||
  result?.image ||
  result?.url
) {

  const imageUrl =

    result?.image ||

    result?.url ||

    result;

 send(res, "image", {
  type: "image",
  mediaUrl: imageUrl,
  text: result?.text || ""
});

  sendDownload(
    res,
    "Generated Image",
    imageUrl,
    "image"
  );

  return done(res, ping);

} 

send(
  res,
  "text",
  result?.text || ""
);

return done(res,ping);

} catch (err) {

  console.error(
    "IMAGE ERROR:",
    err
  );

  send(
    res,
    "text",
    "⚠️ Failed to analyze image."
  );

  return done(
    res,
    ping
  );
}
}
// ====================================
// 🎧 AUDIO
// ====================================

else if (
  mime.startsWith("audio/") ||
  mime.includes("mpeg") ||
  mime.includes("m4a") ||
  mime.includes("wav")
) {

  try {

    console.log(
      "🎧 AUDIO FILE:",
      {
        name: file.originalname,
        mime: file.mimetype,
        size: file.size,
        hasBuffer: !!file.buffer,
      }
    );

    console.log("🚀 STARTING AUDIO");

const out =
  await handleAudio(
    file,
    prompt
  );

console.log("✅ AUDIO RESULT:", out);
    // =========================
    // SUCCESS
    // =========================

if (!out || out.type === "text" || !out.url) {
  send(
    res,
    "text",
    out?.text || "⚠️ Audio processing failed."
  );

  return done(res, ping);
}

send(
  res,
  "audio",
  {
    mediaUrl: out.url,
    audioUrl: out.url,
    url: out.url,
    transcript: out.transcript || "",
    text: out.text || out.transcript || "Audio uploaded successfully."
  }
);

return done(res, ping);


  } catch (err) {

    console.error(
      "AUDIO ERROR:",
      err
    );

    send(
      res,
      "text",
      "⚠️ Failed to process audio."
    );

    return done(
      res,
      ping
    );
  }
}


// ====================================
// 🎬 VIDEO AI
// ====================================

else if (
  mime.startsWith("video/") ||
  mime.includes("mp4") ||
  mime.includes("quicktime")
) {

  try {

    console.log(
  "🎬 VIDEO FILE:",
  {
    name:
      file.originalname,

    mime:
      file.mimetype,

    size:
      file.size,

    hasBuffer:
      !!file.buffer,
  }
);

    console.log("🚀 STARTING VIDEO");

const out =
await handleVideo(
file,
prompt
);

console.log(
"🎬 VIDEO RESULT:",
out
);

if(!out){

send(
res,
"text",

"⚠ Video failed"

);

return done(
res,
ping
);

}

console.log("✅ VIDEO RESULT:", out);

  send(
  res,
  "video",
  {
    mediaUrl: out?.url || "",
    videoUrl: out?.url || "",
    url: out?.url || "",
    text: out?.text || "🎬 Video processed."
  }
);
    return done(res, ping);

  } catch (err) {

    console.error(
      "VIDEO ERROR:",
      err
    );

    send(
      res,
      "text",
      "⚠️ Failed to process video."
    );

    return done(
      res,
      ping
    );
  }
} 

       // ====================================
       // 📄 DOCUMENTS / PDF / TXT / DOCX
       // ====================================

else if (

  mime.includes("pdf") ||

  mime.includes("officedocument") ||

  mime.includes("msword") ||

  mime.includes("word") ||

  mime.includes("sheet") ||

  mime.includes("excel") ||

  mime.includes("text") ||

  mime.includes("csv") ||

  mime.includes("json")

) {

  try {

    if (
      !file.buffer &&
      !file.path
    ) {

      send(
        res,
        "text",
        "⚠️ Document buffer missing."
      );

      return done(
        res,
        ping
      );
    }

    const out =
      await handleFile({

        buffer:
          file.buffer ||

          fs.readFileSync(
            file.path
          ),

        path:
          file.path,

        mimetype:
          file.mimetype ||

          file.mimeType,

        originalname:
          file.originalname ||

          file.name,
      });

    // ===============================
    // FAILED
    // ===============================

    if (
      !out ||
      !out.text
    ) {
      send(
        res,
        "text",
        "⚠️ Failed to read PDF."
      );
    } else {
      // 🔥 INDEX DOCUMENT
      if (
        userId &&
        out?.text
      ) {
        try {
          await indexDocument({
            userId,
            fileName:
              out.fileName ||
              file.originalname,
            text:
              out.text,
          });

          console.log(
            "📚 Indexed:",
            file.originalname
          );
        } catch (err) {
          console.error(
            "INDEX ERROR:",
            err.message
          );
        }
      }

      // =============================
      // SUCCESS
      // =============================

      send(
        res,
        "text",
        `📄 ${
  out.fileName ||
  "Document"
}

${out.text}`
      );
    }

    return done(
      res,
      ping
    );

  } catch (err) {

    console.error(
      "DOCUMENT ERROR:",
      err
    );

    send(
      res,
      "text",
      "⚠️ Failed to process document."
    );

    return done(
      res,
      ping
    );
  }
}

        // ====================================
        // ❌ UNSUPPORTED
        // ====================================

        else {

          send(
            res,
            "text",
            `⚠️ Unsupported file type: ${mime}`
          );

          return done(
            res,
            ping
          );
        }
      }

      // ====================================
      // 📄 RESUME
      // ====================================

      if (
        tool ===
        "resume"
      ) {

        const url =
          await generateResume(
            prompt
          );

        sendDownload(
          res,
          "Resume",
          url,
          "pdf"
        );

        return done(
          res,
          ping
        );
      }

      // ====================================
      // 📄 PDF
      // ====================================

      if (
        tool ===
        "pdf"
      ) {

        const url =
          await createPDF(
            "DevU AI",
            prompt
          );

        sendDownload(
          res,
          "PDF",
          url,
          "pdf"
        );

        return done(
          res,
          ping
        );
      }

      // ====================================
      // 🔎 SEARCH / NEWS
      // ====================================

      if (
        tool ===
        "search"
      ) {

        const news =
          await getLiveNews(
            prompt
          );

        send(
          res,
          "text",
          news
        );

        return done(
          res,
          ping
        );
      }

      // ======================================
      // 💬 NORMAL AI CHAT
      // ======================================
  
   const summary =
  userId && !isTemporaryChat
    ? await getChatSummary(userId)
    : "";

const summaryPrompt =
  summary
    ? {
        role: "system",
        content:
          "Conversation summary:\n\n" +
          summary,
      }
    : null;

const finalMessages = [

  ...(summaryPrompt
      ? [summaryPrompt]
      : []),

  ...(memoryPrompt
      ? [memoryPrompt]
      : []),

  ...(
    Array.isArray(messages)
      ? messages
      : []
  ),
];

const aiResult =
await getAIStream(
  tool,
  finalMessages
);

console.log(
"🔥 AI RESULT:",
aiResult
);

console.log(
"🔥 USED MODEL:",
aiResult?.usedModel
);

if (!aiResult) {

  send(
    res,
    "text",
    "⚠️ AI not responding."
  );

  return done(
    res,
    ping
  );
}

const stream =
  aiResult?.stream ||
  aiResult;


const usedModel =
aiResult?.usedModel ||
"unknown";


      let hasResponse = false;
let chunk = "";
let fullResponse = "";
let streamCompleted = false;

      if (!stream) {

  send(
    res,
    "text",
    "⚠️ AI stream failed."
  );

 return done(
    res,
    ping
  );
}

 console.log("🧠 MODEL:", usedModel);

console.log(
"🧠 STREAM:",
stream
);

console.log(
"🧠 STREAM TYPE:",
typeof stream
);

console.log(
"🧠 ITERATOR:",
typeof stream?.[
Symbol.asyncIterator
]
);


// ======================================
// 🔥 STREAM TOKENS
// ======================================
if (

!stream ||

typeof stream?.[
Symbol.asyncIterator
] !== "function"

) {

console.error(
"❌ INVALID STREAM:",
stream
);

send(
res,
"text",
"⚠️ Invalid AI stream."
);

return done(
res,
ping
);
}
  
try {

for await (const tokenRaw of stream) {

if (
res.destroyed ||
res.writableEnded
) {
break;
}

let token = "";


// OPENAI

if (typeof tokenRaw === "string") {

token = tokenRaw;

}

// GROQ

else if (
tokenRaw?.choices?.[0]?.delta?.content
) {

token =
tokenRaw.choices[0]
.delta.content;

}

// GEMINI

else if (
tokenRaw?.text
) {

token = tokenRaw.text;

}

// FALLBACK

else {

token = String(
tokenRaw ?? ""
);

}

if (
typeof token !== "string"
) {

continue;

}

if (
token.length === 0
) {

continue;

}

hasResponse = true;

// Keep the complete response for chat summary
fullResponse += token;

chunk += token;

if (

chunk.length > 20 ||

token.includes("\n")

) {

send(
res,
"text",
chunk
);

chunk = "";

}
}

if (chunk.length > 0) {

send(
res,
"text",
chunk
);

}

} catch (streamErr) {

  streamCompleted = true;

console.error(
"STREAM ITERATION ERROR:",
streamErr
);

if (
!res.writableEnded
) {


send(
  res,
  "text",
  "⚠️ Stream interrupted."
);
}
}

// ======================================
// EMPTY RESPONSE
// ======================================

if (!hasResponse) {

  send(
    res,
    "text",
    "⚠️ AI returned empty response."
  );
}

console.log(
"✅ Stream completed"
);

if (
  streamCompleted &&
  hasResponse &&
  fullResponse.trim() &&
  userId &&
  !isTemporaryChat &&
  messages.length >= 30
) {
  try {

    const existingSummary =
      await getChatSummary(userId);

    let summary = "";

    if (!existingSummary) {

      summary =
        await generateSummary([
          ...messages,
          {
            role: "assistant",
            content: fullResponse,
          },
        ]);

    } else {

      summary =
        await updateSummary({

          oldSummary: existingSummary,

          newMessages: [
            ...messages.slice(-20),
            {
              role: "assistant",
              content: fullResponse,
            },
          ],

        });

    }

    await saveChatSummary(
      userId,
      summary,
      messages.length
    );

  } catch (err) {

    console.error(
      "SUMMARY ERROR:",
      err
    );

  }
}


return done(
res,
ping
);

    } catch (err) {

      console.error(
  "STREAM ERROR:",
  err?.message || err
);

      send(
        res,
        "text",
        "⚠️ Server error"
      );

      return done(
        res,
        ping
      );
    }
  },
];