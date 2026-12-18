import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("Community Operations renders a visual Telegram command menu", async () => {
  const [community, menu] = await Promise.all([
    read("src/CommunityOperations.tsx"),
    read("src/TelegramCommandMenu.tsx")
  ]);
  assert.match(community, /<TelegramCommandMenu\s*\/>/);
  for (const command of [
    "/community", "/members CHAT_ID", "/activity CHAT_ID", "/actions CHAT_ID",
    "/create_task", "/publish_post", "/approve_action", "/review_submissions",
    "/verify_submission", "/reject_submission", "/moderation", "/approve_moderation"
  ]) assert.ok(menu.includes(command), "missing visual command " + command);
  assert.match(menu, /navigator\.clipboard\.writeText/);
  assert.match(menu, /authorised operator account/);
});

test("X AI replies are business-grounded drafts and require explicit owner send", async () => {
  const [panel, client, gateway] = await Promise.all([
    read("src/XEngagementPanel.tsx"),
    read("reference-modules/ai-identity-and-channels/src/lib/agentflow-channel-client.ts"),
    read("supabase/functions/agentflow-channel-gateway/index.ts")
  ]);
  assert.match(panel, /generateXReplyDraft/);
  assert.match(panel, /optInConfirmed\[mention\.tweetId\]/);
  assert.match(panel, /Send approved reply/);
  assert.match(client, /"x-ai-draft"/);
  assert.match(gateway, /route === "x-ai-draft"/);
  const route = gateway.slice(gateway.indexOf("async function xAiReplyDraft"), gateway.indexOf("async function xManualReply"));
  assert.match(route, /loadXOwnerContext/);
  assert.match(route, /context\.policy\.reply_comments !== true/);
  assert.match(route, /body\.confirmedOptIn !== true/);
  assert.match(route, /rateLimit/);
  assert.match(route, /generateAgentReply/);
  assert.match(route, /xSafeReply/);
  assert.doesNotMatch(route, /deliverReply|xApi\(/);
  assert.match(gateway, /TRUSTED BUSINESS KNOWLEDGE/);
});
