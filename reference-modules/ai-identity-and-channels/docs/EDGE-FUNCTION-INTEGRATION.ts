/**
 * Example integration in an Edge Function.
 *
 * The production agent-chat and channel-gateway functions already contain
 * the matching identity instructions. This example shows how to use the
 * shared module if you consolidate them into a common _shared import.
 */
import {
  composeCustomerFacingSystemPrompt,
  type AgentflowChannel
} from "../_shared/agentflow-ai-identity-and-style.ts";

const finalSystemPrompt = composeCustomerFacingSystemPrompt(
  agent.system_prompt,
  {
    agentName: agent.name,
    organizationName: organization.name,
    channel: channelType as AgentflowChannel,
    settings: agent.settings
  }
);

// Pass finalSystemPrompt as the provider's system instruction.
