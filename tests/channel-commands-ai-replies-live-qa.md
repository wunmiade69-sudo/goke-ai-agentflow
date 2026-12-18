# Channel Commands and Business-Aware Replies — Live Acceptance QA

Use dedicated internal test accounts and private test groups only. Do not use customer conversations as test destinations.

## Preconditions

- [ ] Sign in as the business owner or an active admin.
- [ ] Connect the provider account in Channels and confirm the provider's health check.
- [ ] Add the correct Telegram numeric operator IDs under the Telegram channel's authorised operator IDs.
- [ ] Add at least one ready Business Knowledge source for the business. Assign it to the target agent, or leave it shared with all agents.
- [ ] Keep product prices, currency, stock/availability, hours, service areas, delivery/booking terms and policies current. Add exact values and effective dates; do not test with assumed prices.
- [ ] Use a known internal test customer/chat, not a public customer.

## Business context and contextual replies

- [ ] Add a structured source such as `Product catalogue and service guide` containing product/service names, descriptions, variants, prices and currency, availability, delivery/booking terms, service coverage, warranty/returns and escalation instructions.
- [ ] Add a separate source for business policies and operating instructions if needed.
- [ ] Test a product question, a service question, a policy question and a follow-up that refers to the previous message.
- [ ] Confirm the answer uses the correct business/agent knowledge and conversation history.
- [ ] Ask for a detail that is not in the sources. The agent must say that it does not have the detail and ask one focused question; it must not invent prices, stock, timelines or policies.
- [ ] Repeat with document-reading disabled. Core business knowledge must still be used.
- [ ] Confirm a second organisation's sources never appear in the first organisation's reply.

## Telegram

- [ ] Send `/whoami` from the internal operator account and add the returned numeric ID to the channel's authorised operator list.
- [ ] Send `/help` and confirm the operator receives the management command list.
- [ ] Verify `/community`, `/members CHAT_ID`, `/activity CHAT_ID` and `/actions CHAT_ID`.
- [ ] Create a task draft with `/create_task CHAT_ID | title | description | points`; confirm it is queued and not published immediately.
- [ ] Prepare a post with `/publish_post CHAT_ID | message`; confirm approval is required.
- [ ] Approve an eligible action with `/approve_action ACTION_ID`; confirm Telegram's provider response and an audit record.
- [ ] Verify submission review/verification/rejection and moderation actions against a private test community.
- [ ] Verify non-allowlisted Telegram IDs cannot access operator reports or write actions.
- [ ] Send a normal customer question to the bot and confirm the reply uses the target business knowledge and assigned agent persona.

## X

X actions are owner/admin dashboard controls, not Telegram-style slash commands.

- [ ] Connect a dedicated X test account using OAuth.
- [ ] Open the Channel Command Center and jump to X controls.
- [ ] Run the 7-day summary and confirm the displayed counts are labelled as AgentFlow-recorded activity, not total X analytics.
- [ ] Open the read-only approval queue and confirm pending action IDs and types.
- [ ] Sync mentions and confirm duplicate-safe import behaviour.
- [ ] For a test mention with explicit reply consent, opt in, generate a business-aware draft, review/edit it, and explicitly send it.
- [ ] Confirm no AI draft is automatically published without owner/admin send confirmation.
- [ ] Publish a test post only after the explicit confirmation step; verify the provider ID and audit trail.
- [ ] Flag a test mention and confirm it creates a moderation review case without automatically hiding or deleting content.

## WhatsApp

- [ ] Connect a dedicated WhatsApp Cloud API test number and confirm provider health.
- [ ] Confirm the Meta account is eligible for the Groups API before attempting group operations.
- [ ] Enable Groups API features, sync/create an API-managed test group, and verify invite-link retrieval/reset.
- [ ] Confirm the test group has a joined participant before sending.
- [ ] Enable the appropriate group posting/reply permissions and send a confirmed test update.
- [ ] Verify the group message is logged once and a repeated request ID is not sent twice.
- [ ] Mention the AgentFlow business agent in the group and verify a contextual reply.
- [ ] Reply directly to a message from the agent and verify contextual follow-up.
- [ ] Send unrelated group chatter without mentioning/replying to the agent; verify it does not trigger an AI response.
- [ ] Confirm unauthorised owners/members cannot manage groups or send group actions.

## Device and release checks

- [ ] Confirm CI passes Edge Function type checks, frontend safeguards, production build and responsive regression tests.
- [ ] Confirm Playwright desktop, mobile and iPhone/WebKit smoke tests pass.
- [ ] Review screenshots for dashboard command centre, X summary/queue and WhatsApp groups on desktop and mobile.
- [ ] After PR approval/merge, deploy the updated `agentflow-agent-chat` and `agentflow-channel-gateway` functions, then verify the production function versions and provider health.
- [ ] Run the real Telegram/X/WhatsApp checks above after deployment; code-level tests do not substitute for provider delivery confirmation.

## Current live-account prerequisite check

At the time this QA checklist was added, the Supabase project showed one connected Telegram channel, zero configured Telegram operator IDs, no connected X or WhatsApp channels, and no ready knowledge sources for the connected Telegram channel's business. Live provider send/reply acceptance is therefore pending those prerequisites.
