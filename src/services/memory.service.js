import Memory from "../models/memory.model.js";

/**
 * ===============================
 * 🧠 STORE MEMORY (SMART UPSERT)
 * ===============================
 */
export async function saveMemory({
  userId,
  type,
  key,
  value,
  confidence = 1.0,
  source = "inferred",
}) {
  if (!userId || !key || !value) return null;

  try {
    const memory = await Memory.upsertMemory({
      userId,
      type,
      key,
      value,
      confidence,
      source,
    });

    return memory;
  } catch (err) {
    console.error("❌ saveMemory error:", err.message);
    return null;
  }
}

/**
 * ===============================
 * 🧠 LOAD USER MEMORY (SMART)
 * ===============================
 */
export async function getUserMemory(
  userId,
  limit = 10,
  currentMessage = ""
) {
  if (!userId) return [];

  try {
    const memories = await Memory.find({
      userId,
      isDeleted: false,
    }).lean();

    const query =
      currentMessage
        .toLowerCase()
        .split(/\s+/)
        .filter((w) => w.length > 2);

    const scored = memories.map((m) => {
      let score = 0;

      // High importance
      if (m.importance === "high") score += 100;
      else if (m.importance === "medium") score += 50;
      else score += 20;

      // Confidence
      score += (m.confidence || 0) * 20;

      // Frequently used
      score += m.usageCount || 0;

      // Keyword relevance
      const text =
        `${m.key} ${m.value}`.toLowerCase();

      for (const word of query) {
        if (text.includes(word)) {
          score += 40;
        }
      }

      return {
        ...m,
        _score: score,
      };
    });

    scored.sort((a, b) => b._score - a._score);

    const selected = scored.slice(0, limit);

    const ids = selected.map((m) => m._id);

    if (ids.length) {
      await Memory.updateMany(
        { _id: { $in: ids } },
        {
          lastUsedAt: new Date(),
          $inc: {
            usageCount: 1,
          },
        }
      );
    }

    return selected;
  } catch (err) {
    console.error(
      "❌ getUserMemory error:",
      err.message
    );
    return [];
  }
}