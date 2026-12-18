import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("Community Operations renders Telegram commands and shortcuts to live X and WhatsApp controls", async () => {
  const [community, menu, xPanel, whatsappPanel] = await Promise.all([
    read("src/CommunityOperations.tsx"),
    read("src/TelegramCommandMenu.tsx"),
    read("src/XEngagementPanel.tsx"),
    read("src/WhatsAppGroupsPanel.tsx")
  ]);
  assert.match(community, /<TelegramCommandMenu\s*\/>/);
  for (const command of [
    "/help", "/community", "/members CHAT_ID", "/activity CHAT_ID", "/actions CHAT_ID",
    "/create_task", "/publish_post", "/approve_action", "/review_submissions",
    "/verify_submission", "/reject_submission", "/moderation", "/approve_moderation"
  ]) assert.ok(menu.includes(command), "missing visual command " + command);
  assert.match(menu, /navigator\.clipboard\.writeText/);
  assert.match(menu, /authorised Telegram operator account/);
  assert.match(menu, /Open X controls/);
  assert.match(menu, /Open WhatsApp controls/);
  assert.match(menu, /x-engagement-panel/);
  assert.match(menu, /whatsapp-groups-panel/);
  assert.match(xPanel, /id="x-engagement-panel"/);
  assert.match(whatsappPanel, /id="whatsapp-groups-panel"/);
});

test("X exposes real owner-operated insights, AI drafts and explicitly approved provider actions", async () => {
  const [panel, client, gateway] = await Promise.all([
    read("src/XEngagementPanel.tsx"),
    read("reference-modules/ai-identity-and-channels/src/lib/agentflow-channel-client.ts"),
    read("supabase/functions/agentflow-channel-gateway/index.ts")
  ]);
  assert.match(panel, /7-day summary/);
  assert.match(panel, /Approval queue/);
  assert.match(panel, /getXOperatorInsights/);
  assert.match(client, /"x-ops"/);
  assert.match(panel, /generateXReplyDraft/);
  assert.match(panel, /Send approved reply/);
  assert.match(panel, /Publish post/);
  assert.match(client, /"x-ai-draft"/);
  for (const route of ['"x-ai-draft"', '"x-ops"', '"x-reply"', '"x-publish"', '"x-flag"']) assert.ok(gateway.includes(route), "missing X route " + route);
  const draftRoute = gateway.slice(gateway.indexOf("async function xAiReplyDraft"), gateway.indexOf("async function xManualReply"));
  assert.match(draftRoute, /loadXOwnerContext/);
  assert.match(draftRoute, /context\.policy\.reply_comments !== true/);
  assert.match(draftRoute, /body\.confirmedOptIn !== true/);
  assert.match(draftRoute, /rateLimit/);
  assert.match(draftRoute, /generateAgentReply/);
  assert.match(draftRoute, /xSafeReply/);
  assert.doesNotMatch(draftRoute, /deliverReply|xApi\(/);
});

test("WhatsApp panel actions are wired to the secured Groups API and message handler", async () => {
  const [panel, client, gateway] = await Promise.all([
    read("src/WhatsAppGroupsPanel.tsx"),
    read("reference-modules/ai-identity-and-channels/src/lib/agentflow-channel-client.ts"),
    read("supabase/functions/agentflow-channel-gateway/index.ts")
  ]);
  for (const action of ['"enable"', '"list"', '"create"', '"invite_link"', '"reset_invite_link"', '"send_message"']) {
    assert.ok(panel.includes(action), "missing WhatsApp panel action " + action);
  }
  assert.match(panel, /manageWhatsAppGroups/);
  assert.match(panel, /window\.confirm/);
  assert.match(client, /"whatsapp-groups"/);
  const route = gateway.slice(gateway.indexOf("async function handleWhatsAppGroups"), gateway.indexOf("async function handleWhatsApp("));
  assert.match(route, /organization_members/);
  assert.match(route, /allow_whatsapp/);
  assert.match(route, /community_channel_policies/);
  assert.match(route, /recipient_type: "group"/);
  assert.match(route, /community_action_jobs/);
  assert.match(route, /idempotencyKey/);
  const webhook = gateway.slice(gateway.indexOf("async function handleWhatsApp("), gateway.indexOf("async function xConnect("));
  assert.match(webhook, /x-hub-signature-256/);
  assert.match(webhook, /explicitMention/);
  assert.match(webhook, /isReplyToAgent/);
  assert.match(webhook, /whatsappRecipientType: "group"/);
});

test("Telegram operator menu commands reach the allowlisted backend dispatcher", async () => {
  const gateway = await read("supabase/functions/agentflow-channel-gateway/index.ts");
  const dispatch = gateway.slice(gateway.indexOf("async function handleTelegram("), gateway.indexOf("async function xConnect("));
  const operator = gateway.slice(gateway.indexOf("async function telegramOperatorCommand"), gateway.indexOf("async function handleTelegram("));
  assert.match(dispatch, /operatorCommands/);
  assert.match(dispatch, /telegramOperatorCommand\(channel, senderId, command\.args, command\.name\)/);
  assert.match(operator, /operator_telegram_user_ids/);
  assert.match(operator, /allowed\.includes\(senderId\)/);
  for (const command of ["community", "members", "activity", "actions", "create_task", "publish_post", "approve_action", "review_submissions", "verify_submission", "reject_submission", "moderation", "approve_moderation"]) {
    assert.ok(operator.includes('command === "' + command + '"'), "missing Telegram backend action " + command);
  }
  assert.match(dispatch, /command\?\.name === "help"/);
});

test("Customer replies always include tenant-scoped business profile and approved product/service knowledge", async () => {
  const [gateway, agentChat] = await Promise.all([
    read("supabase/functions/agentflow-channel-gateway/index.ts"),
    read("supabase/functions/agentflow-agent-chat/index.ts")
  ]);
  assert.match(gateway, /select\("id,name,description,model_provider,model_name,system_prompt,welcome_message,status,settings"\)/);
  assert.match(gateway, /\.eq\("organization_id", channel\.organization_id\)/);
  assert.match(gateway, /TRUSTED BUSINESS KNOWLEDGE/);
  assert.match(gateway, /BUSINESS INFORMATION, PRODUCTS, SERVICES AND POLICY KNOWLEDGE/);
  assert.match(gateway, /const knowledge = \(knowledgeRows \?\? \[\]\)/);
  assert.doesNotMatch(gateway.slice(gateway.indexOf("const knowledge ="), gateway.indexOf("const { data: organization }")), /enabledAgentSkills\.has\("document-reading"\)/);
  assert.match(agentChat, /BUSINESS INFORMATION, PRODUCTS, SERVICES AND POLICY KNOWLEDGE/);
  assert.match(agentChat, /RETRIEVED BUSINESS KNOWLEDGE FOR THIS AGENT/);
  assert.match(agentChat, /\.eq\('organization_id', organizationId\)/);
  assert.match(agentChat, /\.or\('agent_id\.is\.null,agent_id\.eq\.' \+ agentId\)/);
  assert.match(agentChat, /knowledge \? 'RETRIEVED BUSINESS KNOWLEDGE/);
  const app = await read("src/App.tsx");
  assert.match(app, /product and service catalogue/);
  assert.match(app, /prices, stock or availability/);
  assert.match(app, /Business profile; product\/service names/);
});
