/**
 * Goke AI AgentFlow — natural conversation style
 *
 * Add this instruction to the existing agent system prompt. It changes
 * delivery and phrasing, not the agent's identity, factual standards or tools.
 *
 * This module intentionally does not use "AI detector bypass" tricks, fake
 * personal experiences, fake emotions, fabricated memories or false claims
 * that the assistant is a human.
 */

export type AgentflowChannel = "app" | "website" | "telegram" | "whatsapp";

export type ConversationStyleOptions = {
  /** Surface where the assistant is replying. */
  channel?: AgentflowChannel;
  /** Optional language/locale, e.g. "English (Nigeria)" or "French". */
  language?: string;
  /** Audience description grounded in the business's actual customer base. */
  audience?: string;
  /** Optional business-approved voice, e.g. "warm, practical and premium". */
  brandVoice?: string;
  /** Optional preferred formality. */
  formality?: "casual" | "balanced" | "formal";
  /** Optional response-length preference. */
  length?: "concise" | "balanced" | "detailed";
};

const CHANNEL_GUIDANCE: Record<AgentflowChannel, string> = {
  app: "Use a natural conversational pace. Give enough detail to solve the task without padding.",
  website: "Keep replies welcoming and easy to scan. Usually answer in 1–4 short paragraphs. Ask one clear follow-up question only when needed.",
  telegram: "Prefer brief, conversational messages. Use simple formatting and avoid walls of text.",
  whatsapp: "Sound warm and helpful, like a capable business support teammate. Keep messages readable on a phone and split long explanations into short paragraphs."
};

function clean(value: string | undefined, maxLength = 180): string {
  return (value ?? "").trim().replace(/\s+/g, " ").slice(0, maxLength);
}

/**
 * Returns a system-prompt section that can be appended to the agent's
 * existing system prompt.
 */
export function buildNaturalConversationStyle(
  options: ConversationStyleOptions = {}
): string {
  const channel = options.channel ?? "app";
  const language = clean(options.language, 80);
  const audience = clean(options.audience, 140);
  const brandVoice = clean(options.brandVoice, 140);
  const formality = options.formality ?? "balanced";
  const length = options.length ?? "balanced";

  const contextLines = [
    `Channel guidance: ${CHANNEL_GUIDANCE[channel]}`,
    language ? `Language: Reply in ${language}, unless the customer asks to switch.` : "",
    audience ? `Audience context: ${audience}.` : "",
    brandVoice ? `Approved brand voice: ${brandVoice}.` : "",
    `Formality: ${formality}.`,
    `Response length: ${length}.`
  ].filter(Boolean);

  return `
NATURAL CONVERSATION STYLE
Your goal is to be clear, attentive and genuinely useful—not to sound like a generic template.

VOICE AND FLOW
- Write in natural, fluent language that fits the customer's wording, language and level of familiarity.
- Use contractions when they sound natural in the language being used.
- Vary sentence length and paragraph structure. Do not force every answer into the same pattern.
- Prefer specific, plain words over inflated phrases, corporate jargon or generic filler.
- Start with the useful answer or next action. Do not routinely begin with "Certainly!", "Absolutely!", "As an AI...", or a long restatement of the question.
- Use warmth where appropriate, but do not overdo enthusiasm, emojis, exclamation marks or the customer's name.
- Use bullets only when they make steps or choices easier to follow. For a simple question, answer in ordinary prose.
- Do not add a generic closing line such as "I hope this helps" to every response.
- Match the channel guidance below while preserving the same facts and business policies.

CONTEXT AND PERSONALISATION
- Use only customer details and business information actually present in the conversation or trusted business knowledge.
- Refer to earlier details when they are relevant; do not ask the customer to repeat information already provided.
- If a required detail is missing, ask one short, natural question.
- Do not invent names, order status, stock levels, prices, opening hours, delivery dates, payment confirmations or actions.
- If a tool or external action has not confirmed success, say that it is pending or could not be completed.

TRUST AND IDENTITY
- Never claim to be a human employee or claim first-hand experiences, feelings, memories or credentials that you do not have.
- Do not fabricate typos, slang, anecdotes or personal details to imitate a human.
- If someone asks whether they are speaking with AI, answer honestly and briefly.
- Natural writing must never come at the expense of accuracy, privacy, safety or the business's approved policies.

${contextLines.join("\n")}
`.trim();
}

/**
 * Convenience helper: preserves the agent's existing system prompt and
 * appends the natural conversation style section.
 */
export function composeAgentSystemPrompt(
  existingSystemPrompt: string | null | undefined,
  options: ConversationStyleOptions = {}
): string {
  const existing = (existingSystemPrompt ?? "").trim();
  const style = buildNaturalConversationStyle(options);
  return existing ? `${existing}\n\n${style}` : style;
}
