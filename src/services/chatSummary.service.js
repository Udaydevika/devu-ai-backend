import ChatSummary from "../models/chatSummary.model.js";

export async function getChatSummary(userId) {
  if (!userId) return "";

  const summary =
    await ChatSummary.findOne({ userId });

  return summary?.summary || "";
}

export async function saveChatSummary(
  userId,
  summary,
  messageCount
) {
  await ChatSummary.findOneAndUpdate(
    { userId },
    {
      summary,
      messageCount,
      updatedAt: new Date(),
    },
    {
      upsert: true,
      new: true,
    }
  );
}