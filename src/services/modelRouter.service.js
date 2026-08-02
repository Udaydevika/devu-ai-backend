// src/services/modelRouter.service.js

/**
 * ==========================================
 * 🧠 DEVU AI MODEL ROUTER
 * ==========================================
 *
 * Decides the best AI model based on:
 *  - tool
 *  - prompt complexity
 *  - uploaded files
 *  - speed
 *  - cost
 *
 * Controllers should call:
 *
 * const route = selectModel({...})
 *
 * ==========================================
 */

function calculateComplexity(prompt = "") {
  let score = 0;

  const text = prompt.toLowerCase();

  score += Math.min(prompt.length / 20, 40);

  if (
    text.includes("explain") ||
    text.includes("analyze") ||
    text.includes("compare")
  ) {
    score += 20;
  }

  if (
    text.includes("step by step") ||
    text.includes("architecture") ||
    text.includes("business")
  ) {
    score += 20;
  }

  if (
    text.includes("algorithm") ||
    text.includes("reason")
  ) {
    score += 20;
  }

  return Math.min(score, 100);
}

/**
 * ==========================================
 * SELECT MODEL
 * ==========================================
 */

export function selectModel({
  tool = "chat",
  prompt = "",
  files = [],
}) {

  const complexity =
    calculateComplexity(prompt);

  // ==============================
  // Vision / OCR
  // ==============================

  if (
    tool === "vision" ||
    tool === "ocr"
  ) {
    return {
      provider: "gemini",
      model: "gemini-2.5-flash",
      confidence: 0.99,
      reason: "Vision model",
    };
  }

  // ==============================
  // Coding
  // ==============================

  if (
    tool === "coding"
  ) {
    return {
      provider: "openrouter",
      model: "openai/gpt-4o-mini",
      confidence: 0.98,
      reason: "Coding",
    };
  }

  // ==============================
  // Image Generation
  // ==============================

  if (
    tool === "image_generation" ||
    tool === "image_variation"
  ) {
    return {
      provider: "huggingface",
      model: "hf-image",
      confidence: 0.98,
      reason: "Image generation",
    };
  }

  // ==============================
  // Search
  // ==============================

  if (
    tool === "search" ||
    tool === "news"
  ) {
    return {
      provider: "openrouter",
      model: "openai/gpt-4o",
      confidence: 0.95,
      reason: "Better reasoning",
    };
  }

  // ==============================
  // Files
  // ==============================

  if (
    tool === "file"
  ) {
    return {
      provider: "openrouter",
      model: "openai/gpt-4o-mini",
      confidence: 0.96,
      reason: "Document understanding",
    };
  }

  // ==============================
  // Audio
  // ==============================

  if (
    tool === "audio"
  ) {
    return {
      provider: "groq",
      model: "llama-3.1-8b-instant",
      confidence: 0.94,
      reason: "Fast response",
    };
  }

  // ==============================
  // Normal Chat
  // ==============================

  if (complexity < 35) {

    return {
      provider: "groq",
      model: "llama-3.1-8b-instant",
      confidence: 0.95,
      reason: "Fast simple chat",
    };
  }

  if (complexity < 70) {

    return {
      provider: "openrouter",
      model: "openai/gpt-4o-mini",
      confidence: 0.93,
      reason: "Medium reasoning",
    };
  }

  return {
    provider: "openrouter",
    model: "openai/gpt-4o",
    confidence: 0.97,
    reason: "Complex reasoning",
  };
}