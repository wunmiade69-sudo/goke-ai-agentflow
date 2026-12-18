# Telegram Human Verification & Anti-Spam — Live Acceptance QA

## Before enabling
- [ ] Apply migration `20261218190000_telegram_human_verification_antispam.sql`.
- [ ] Deploy the updated `agentflow-channel-gateway` Edge Function.
- [ ] Confirm the Telegram bot is an administrator in each protected group/supergroup with **Restrict members**, **Delete messages**, and **Invite users** rights as required.
- [ ] For broadcast channels, enable join requests and ensure the bot can approve join requests.
- [ ] Confirm Telegram webhook updates include `chat_member`, `chat_join_request`, and `callback_query`.

## Group / supergroup verification
- [ ] Enable **Verify new Telegram members** for a Telegram group.
- [ ] Join using a real non-admin test account; confirm the bot restricts message sending immediately.
- [ ] Complete a math challenge; confirm send permission is restored.
- [ ] Repeat with reasoning and visual challenge; confirm visual puzzle is sent as an SVG image document with A–D inline answers.
- [ ] Click a challenge from a different Telegram account; confirm it cannot verify the target user.
- [ ] Submit wrong answers up to the configured attempt limit; confirm access stays restricted.
- [ ] Wait for expiry; confirm expired challenge cannot unlock membership.
- [ ] Confirm bots and existing members are not challenged.

## Broadcast channel join-request verification
- [ ] Enable join requests on the channel and enable verification in AgentFlow.
- [ ] Submit a join request from a real test account.
- [ ] Confirm the bot sends the challenge to Telegram's temporary `user_chat_id`.
- [ ] Complete the challenge; confirm the bot approves the original join request.
- [ ] Fail/expire a challenge; confirm the request remains pending and is not approved.

## Anti-spam controls
- [ ] Send repeated messages from one test account; confirm a flooding case is created.
- [ ] Send multiple suspicious links; confirm a suspicious-link case is created when enabled.
- [ ] Send a test scam-pattern message; confirm a scam case is created.
- [ ] Enable auto-restrict plus member-restriction permission; confirm high-confidence flooders are muted for 10 minutes.
- [ ] Enable auto-delete plus delete permission; confirm only high-confidence flagged spam is deleted.
- [ ] Confirm auto actions are disabled by default and every moderation case remains visible in the audit queue.
- [ ] Confirm a different member's messages do not contribute to another member's flood threshold.

## Regression / device checks
- [ ] Existing Telegram commands, X controls, WhatsApp group controls and community campaigns still work.
- [ ] Test dashboard controls on desktop, Android Chrome and iOS Safari.
- [ ] Verify the bot can send SVG documents in the target Telegram client versions.
- [ ] Verify bot API permission failures are logged and do not silently mark a user verified.
