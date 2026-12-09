# Goke AI AgentFlow — Conversation Style Module

This is a reusable TypeScript prompt module for the existing AgentFlow assistant.
It is designed to improve naturalness and context-awareness in the app, website
chat, Telegram and WhatsApp without changing the agent's underlying identity,
tool permissions, billing controls or factual requirements.

## File

`supabase/functions/_shared/agentflow-conversation-style.ts`

## Add it to an Edge Function

Import the helper from the function:

```ts
import {
  composeAgentSystemPrompt,
  type AgentflowChannel
} from "../_shared/agentflow-conversation-style.ts";
```

For the main in-app assistant:

```ts
const systemPrompt = composeAgentSystemPrompt(agent.system_prompt, {
  channel: "app",
  language: "English (Nigeria)",
  formality: "balanced",
  length: "balanced"
});
```

For messages coming from the website widget:

```ts
const systemPrompt = composeAgentSystemPrompt(agent.system_prompt, {
  channel: "website",
  language: "English (Nigeria)",
  formality: "balanced",
  length: "concise"
});
```

For Telegram:

```ts
const systemPrompt = composeAgentSystemPrompt(agent.system_prompt, {
  channel: "telegram",
  language: "English (Nigeria)",
  formality: "casual",
  length: "concise"
});
```

For WhatsApp:

```ts
const systemPrompt = composeAgentSystemPrompt(agent.system_prompt, {
  channel: "whatsapp",
  language: "English (Nigeria)",
  formality: "balanced",
  length: "concise"
});
```

Pass `systemPrompt` to the provider adapter in place of the raw business prompt.
Keep the existing business prompt, tool definitions, approval checks, model
settings, usage reservation and usage finalisation unchanged.

## Important

- This module changes wording guidance only.
- It does not bypass AI detectors or guarantee that text will be classified as
  human-written.
- It does not add fake human identity, personal experience, mistakes or emotions.
- Do not put API keys, bot tokens, Meta credentials or Supabase secret keys in
  this module or in browser code.
- The current production channel gateway and main AI Edge Function should be
  updated through the project's normal reviewed release process.
