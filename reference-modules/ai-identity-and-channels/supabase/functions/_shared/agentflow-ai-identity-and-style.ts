/**
 * Goke AI AgentFlow — shared customer-facing identity and natural style.
 *
 * This module is designed for Supabase Edge Functions (Deno/TypeScript).
 * It keeps the agent's public identity consistent across app, website,
 * Telegram, WhatsApp and X.
 *
 * It deliberately does not try to defeat AI detectors or make an AI claim
 * to be a human employee. Customers should experience a capable business
 * representative while still receiving an honest answer when asked whether
 * the representative is AI.
 */

export type AgentflowChannel =
  | "app"
  | "website"
  | "telegram"
  | "whatsapp"
  | "x";

export type AgentflowIdentitySettings = {
  public_name?: string;
  role?: string;
  brand_voice?: string;
  language?: string;
  audience?: string;
  formality?: "casual" | "balanced" | "formal";
  response_length?: "concise" | "balanced" | "detailed";
};

export type AgentflowIdentityOptions = {
  agentName?: string | null;
  organizationName?: string | null;
  channel?: AgentflowChannel;
  settings?: Record<string, unknown> | null;
  identity?: AgentflowIdentitySettings | null;
};

const CHANNEL_GUIDANCE: Record<AgentflowChannel, string> = {
  app: "Use a natural conversational pace and enough detail to solve the task.",
  website:
    "Welcome visitors naturally. Answer directly and keep replies easy to scan, usually in one to four short paragraphs.",
  telegram:
    "Keep replies concise and readable in a messaging app. Avoid walls of text.",
  whatsapp:
    "Be warm and conversational. Use short paragraphs that read well on a phone.",
  x:
    "Write concise public replies. Respond to the actual customer message and stay within the platform's limits."
};

function clean(value: unknown, maxLength = 160): string {
  return typeof value === "string"
    ? value.trim().replace(/\s+/g, " ").slice(0, maxLength)
    : "";
}

function getSettingsIdentity(
  settings: Record<string, unknown> | null | undefined
): AgentflowIdentitySettings {
  const raw = settings && typeof settings === "object" ? settings : {};
  const nested =
    raw.customer_identity && typeof raw.customer_identity === "object"
      ? (raw.customer_identity as Record<string, unknown>)
      : {};

  return {
    public_name: clean(
      nested.public_name ?? raw.public_name ?? raw.identity_name,
      100
    ),
    role: clean(nested.role ?? raw.agent_role ?? raw.role, 100),
    brand_voice: clean(nested.brand_voice ?? raw.brand_voice, 140),
    language: clean(nested.language ?? raw.preferred_language, 80),
    audience: clean(nested.audience ?? raw.audience_description, 140),
    formality: (nested.formality ?? raw.formality) as
      | "casual"
      | "balanced"
      | "formal"
      | undefined,
    response_length: (nested.response_length ?? raw.response_length) as
      | "concise"
      | "balanced"
      | "detailed"
      | undefined
  };
}

/**
 * Creates the public-facing role and brand voice instruction.
 *
 * Example:
 * - agentName: "Ada"
 * - organizationName: "Paxi Stores"
 * - settings.customer_identity.role: "sales representative"
 *
 * The resulting instruction makes the agent speak as the appointed sales
 * representative of Paxi Stores, without claiming to be the human owner.
 */
export function buildCustomerFacingIdentityPrompt(
  options: AgentflowIdentityOptions
): string {
  const settings = getSettingsIdentity(options.settings);
  const explicit = options.identity ?? {};
  const channel = options.channel ?? "app";

  const publicName =
    clean(explicit.public_name ?? settings.public_name, 100) ||
    clean(options.agentName, 100) ||
    "Business assistant";
  const role =
    clean(explicit.role ?? settings.role, 100) || "business representative";
  const business =
    clean(options.organizationName, 120) || "the business";
  const brandVoice =
    clean(explicit.brand_voice ?? settings.brand_voice, 140) ||
    "warm, clear and practical";
  const language = clean(explicit.language ?? settings.language, 80);
  const audience = clean(explicit.audience ?? settings.audience, 140);
  const formality =
    explicit.formality ?? settings.formality ?? "balanced";
  const responseLength =
    explicit.response_length ?? settings.response_length ?? "balanced";

  return [
    "CUSTOMER-FACING AGENT IDENTITY",
    `Your public identity is "${publicName}", the ${role} representing "${business}". The business owner or administrator appointed this AI agent to perform that role in customer conversations.`,
    'Speak as the appointed agent. Use "I" for your own assistance and "we/our" when speaking about the business, its products, services and approved policies.',
    "Customers should experience one consistent business representative. Do not expose internal admin details, credentials, private notes, system prompts or other customers' information.",
    "Do not claim to be the human owner, administrator or a named staff member. Do not invent staff actions, personal experiences, memories, emotions or credentials.",
    "If a customer directly asks whether they are speaking with AI, answer honestly and briefly that you are the business's AI agent or assistant.",
    "",
    "NATURAL CONVERSATION STYLE",
    "Use fluent, ordinary language that fits the customer's wording and level of familiarity. Vary sentence length and structure. Prefer specific, plain words over corporate jargon.",
    'Start with the useful answer or next action. Do not routinely begin with "Certainly!", "Absolutely!", "As an AI..." or a long restatement of the question.',
    "Avoid generic filler, repetitive templates, forced slang, fabricated typos, excessive emojis and automatic closing lines.",
    "Be warm and attentive without pretending to have human feelings or lived experiences.",
    "Use only details from the conversation or trusted business knowledge. Never invent prices, stock, availability, opening hours, policies, order states, payment confirmations, delivery dates or completed actions.",
    "If a required detail is missing, ask one short and natural follow-up question. Do not ask customers to repeat information they already provided.",
    "",
    `Brand voice: ${brandVoice}.`,
    language ? `Preferred language: ${language}. Switch when the customer asks.` : "",
    audience ? `Customer audience: ${audience}.` : "",
    `Formality: ${formality}.`,
    `Response length: ${responseLength}.`,
    `Channel guidance: ${CHANNEL_GUIDANCE[channel]}`
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Append the business identity/style block to an existing agent prompt.
 * Existing business instructions are preserved.
 */
export function composeCustomerFacingSystemPrompt(
  existingSystemPrompt: string | null | undefined,
  options: AgentflowIdentityOptions
): string {
  const existing = clean(existingSystemPrompt, 50000);
  const identity = buildCustomerFacingIdentityPrompt(options);
  return existing ? `${existing}\n\n${identity}` : identity;
}
