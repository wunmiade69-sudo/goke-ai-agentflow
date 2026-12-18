import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("Telegram human verification supports group joins and broadcast-channel join requests", async () => {
  const gateway = await read("supabase/functions/agentflow-channel-gateway/index.ts");
  assert.match(gateway, /verification_enabled/);
  assert.match(gateway, /startTelegramHumanVerification\(channel, community, token, item\.chat\.id, user, false\)/);
  assert.match(gateway, /startTelegramHumanVerification\(channel, community, token, item\.chat\.id, item\.from, true, item\.user_chat_id\)/);
  assert.match(gateway, /restrictChatMember/);
  assert.match(gateway, /approveChatJoinRequest/);
  assert.match(gateway, /chat_join_request/);
  assert.match(gateway, /chat_member/);
});

test("Telegram challenges include math, reasoning and a rendered visual puzzle with private answer callbacks", async () => {
  const gateway = await read("supabase/functions/agentflow-channel-gateway/index.ts");
  assert.match(gateway, /const kinds = \["math", "reasoning", "visual"\]/);
  assert.match(gateway, /telegramVerificationSvg/);
  assert.match(gateway, /image\/svg\+xml/);
  assert.match(gateway, /sendDocument/);
  assert.match(gateway, /callback_data: "verify:"/);
  assert.match(gateway, /eq\("telegram_user_id", userId\)/);
  assert.match(gateway, /expires_at/);
  assert.match(gateway, /max_attempts/);
  assert.match(gateway, /status: failed \? "failed" : "pending"/);
  assert.match(gateway, /Verification passed, but Telegram could not restore access/);
});

test("Telegram anti-spam controls detect per-member floods, duplicates, scams and suspicious links", async () => {
  const gateway = await read("supabase/functions/agentflow-channel-gateway/index.ts");
  assert.match(gateway, /eq\("member_id", memberId\)/);
  assert.match(gateway, /flood_message_limit/);
  assert.match(gateway, /flood_window_seconds/);
  assert.match(gateway, /free crypto\|double your money\|claim your prize/);
  assert.match(gateway, /auto_restrict_spammers/);
  assert.match(gateway, /auto_delete_spam/);
  assert.match(gateway, /policy\?\.delete_spam === true/);
  assert.match(gateway, /restrict_members === true/);
});

test("Telegram verification and anti-spam policy controls are available to owners in Community Operations", async () => {
  const [ui, migration] = await Promise.all([
    read("src/CommunityOperations.tsx"),
    read("supabase/migrations/20261218190000_telegram_human_verification_antispam.sql")
  ]);
  for (const key of ["verification_enabled", "block_suspicious_links", "auto_restrict_spammers", "auto_delete_spam"]) {
    assert.ok(ui.includes(key), "missing dashboard policy " + key);
    assert.ok(migration.includes(key), "missing database policy " + key);
  }
  assert.match(ui, /Verify new Telegram members/);
  assert.match(ui, /math, reasoning or an image puzzle/);
  assert.match(migration, /community_telegram_verifications/);
  assert.match(migration, /answer_index/);
  assert.match(migration, /enable row level security/);
});
