import OpenAI from "openai";

const openai = new OpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: "https://openrouter.ai/api/v1",
});

/**
 * ===========================================
 * 🧠 FIRST SUMMARY
 * ===========================================
 */
export async function generateSummary(messages = []) {
  const conversation = messages
    .map((m) => `${m.role}: ${m.content}`)
    .join("\n");

  const response =
    await openai.chat.completions.create({
      model: "openai/gpt-4o-mini",
      temperature: 0,
      messages: [
        {
          role: "system",
          content: `
Summarize this conversation.

Include:
- user profile
- preferences
- goals
- decisions
- ongoing tasks
- important facts

Maximum 500 words.
`,
        },
        {
          role: "user",
          content: conversation,
        },
      ],
    });

  return (
    response.choices?.[0]?.message?.content?.trim() || ""
  );
}

/**
 * ===========================================
 * 🔄 UPDATE EXISTING SUMMARY
 * ===========================================
 */
export async function updateSummary({
  oldSummary = "",
  newMessages = [],
}) {

  const latestConversation =
    newMessages
      .map((m) => `${m.role}: ${m.content}`)
      .join("\n");

  const response =
    await openai.chat.completions.create({
      model: "openai/gpt-4o-mini",
      temperature: 0,
      messages: [
        {
          role: "system",
          content: `
You already have an existing conversation summary.

Update it using only the NEW conversation.

Rules:
- Keep previous important information.
- Remove obsolete information.
- Add new preferences.
- Add new goals.
- Add new decisions.
- Keep under 500 words.
`,
        },
        {
          role: "user",
          content:
`CURRENT SUMMARY

${oldSummary}

-----------------------

NEW CONVERSATION

${latestConversation}`
        },
      ],
    });

  return (
    response.choices?.[0]?.message?.content?.trim() || oldSummary
  );
}