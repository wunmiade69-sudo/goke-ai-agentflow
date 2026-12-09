import {
  composeAgentSystemPrompt,
  type AgentflowChannel
} from "./agentflow-conversation-style.ts";

const channel: AgentflowChannel = "whatsapp";

const systemPrompt = composeAgentSystemPrompt(
  agent.system_prompt,
  {
    channel,
    language: "English (Nigeria)",
    brandVoice: "warm, practical and respectful",
    formality: "balanced",
    length: "concise"
  }
);

// Keep using the existing provider adapter and its existing usage controls.
// const result = await callProvider({ systemPrompt, ...existingRequest });
