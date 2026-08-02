// src/services/toolPlanner.service.js

import { streamOpenRouter } from "./openrouter.service.js";
import { detectTool } from "../ai/toolRouter.js";

/**
 * ==========================================
 * 🧠 DEVU AI TOOL PLANNER
 * ==========================================
 *
 * Purpose:
 * - AI decides which tool should run
 * - Falls back to detectTool()
 *
 * ==========================================
 */

const AVAILABLE_TOOLS = [
  "chat",
  "vision",
  "ocr",
  "image_generation",
  "image_variation",
  "video",
  "audio",
  "file",
  "resume",
  "news",
  "search",
  "coding",
];

export async function decideTool({
  prompt = "",
  files = [],
}) {
  try {
    const fileInfo = files.map((f) => ({
      name: f.originalname,
      mime: f.mimetype,
    }));

    const plannerPrompt = `
You are DevU AI Tool Planner.

Available tools:

${AVAILABLE_TOOLS.join(", ")}

Your job:

Choose ONLY ONE tool.

Return ONLY valid JSON.

Format:

{
  "tool":"vision",
  "confidence":0.95,
  "reason":"User wants image analysis."
}

Prompt:

${prompt}

Files:

${JSON.stringify(fileInfo)}
`;

    const { stream } = await streamOpenRouter(
      [
        {
          role: "user",
          content: plannerPrompt,
        },
      ],
      [],
      "openai/gpt-4o-mini"
    );

    let output = "";

    for await (const token of stream) {
      output += token;
    }

    const start = output.indexOf("{");
    const end = output.lastIndexOf("}");

    if (start !== -1 && end !== -1) {
      output = output.substring(start, end + 1);
    }

    const plan = JSON.parse(output);

    if (
      !plan.tool ||
      !AVAILABLE_TOOLS.includes(plan.tool)
    ) {
      throw new Error("Invalid tool");
    }

    return plan;

  } catch (err) {

    console.log(
      "⚠️ Planner failed → fallback keyword router"
    );

    return {
      tool: detectTool(prompt, files),
      confidence: 0.50,
      reason: "Keyword fallback",
    };
  }
}