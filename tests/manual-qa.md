# Goke AI AgentFlow release QA checklist

The current release has passed its Vercel preview and production builds. The production domain now serves the new bundle. The checklist below covers authenticated workflows and payment/provider tests that still need real account access.

## Release checks already passed
- [x] Preview Vercel deployment reached `READY`.
- [x] Production Vercel deployment reached `READY` and was assigned to `agentflow-paxibot.vercel.app`.
- [x] `tsc -b && vite build` completed successfully on Vercel.
- [x] Production HTML, JavaScript, stylesheet and logo returned HTTP 200.
- [x] Customers, Tasks, Plan & billing, welcome offer and protected approval flow were present in the production bundle.


## AI provider connections and models
- [ ] Add a valid Google AI key to Supabase Function Secrets using `GOOGLE_AI_API_KEY`, then reopen the app or switch back to its browser tab.
- [ ] Confirm Google AI shows Connected only when the provider accepts the key.
- [ ] Repeat with valid OpenAI and Anthropic keys.
- [ ] Try a deliberately invalid test key and confirm the interface shows Invalid key rather than Connected; remove the test key immediately afterward.
- [ ] Confirm an unavailable provider shows a temporary connection message, not a false Connected status.
- [ ] Open the agent editor and confirm the selected provider's model list is populated from the provider catalogue when available.
- [ ] Confirm users can still type a model ID manually if the model catalogue is unavailable.
- [ ] Switch away from the app and back; verify the connection status refreshes without requiring a full sign-out/sign-in.
- [ ] Confirm status checks do not create AI usage events or consume generation tokens.

## Account access and roles
- [ ] Create an account, confirm email when requested, and create a business account.
- [ ] Confirm the creator receives the owner role and a Starter trial subscription record.
- [ ] Add a second account as a member and confirm it can view business records but cannot edit agents, knowledge, channels, tasks, billing or approvals.
- [ ] Confirm only owner/admin users see the technical checks area.
- [ ] Confirm organization data is not visible to another business account.

## AI agents and business knowledge
- [ ] Owner/admin can create, edit and archive an agent.
- [ ] Members can test an active agent but cannot change its setup.
- [ ] Add shared knowledge and knowledge assigned to one agent.
- [ ] Add at least one AI provider key to Supabase Function Secrets.
- [ ] Test an active agent and verify the reply, conversation and both user/assistant messages are saved; confirm the inbound message stores zero tokens and the assistant message stores actual token counts.
- [ ] Confirm the paired message insert does not fail the `messages.input_tokens` NOT NULL constraint.
- [ ] Confirm a successful reply also writes one usage event with provider, model, input/output tokens and an estimated cost where a published price is available.
- [ ] Confirm a missing provider key produces a helpful error and never a fabricated reply.
- [ ] Confirm agent messages are blocked when a subscription is missing, overdue, canceled or past its valid period.
- [ ] Confirm a valid trial or active paid plan follows the intended access policy.

## Customers, follow-ups and approvals
- [ ] Owner/admin can add a customer with a name and at least an email or phone number.
- [ ] Member can search and view customer records but cannot create them.
- [ ] Agent-proposed customer creation remains pending until an owner/admin approves it.
- [ ] Agent-proposed follow-up remains pending until an owner/admin approves it.
- [ ] Approve and reject requests through the protected review action; verify direct table updates are not used by the page.
- [ ] Confirm approved follow-ups appear on the task list and owners/admins can update task status.
- [ ] Confirm another business account cannot access those customers, tasks or approvals.

## Payments and subscriptions
- [ ] Confirm catalogue contains only USD monthly plans: Starter $8, Growth $18, Business $48.
- [ ] For a new business, verify the first charge is $6.40, $14.40 or $38.40 as appropriate.
- [ ] Verify the first-purchase offer cannot be redeemed twice for one business.
- [ ] Verify a failed or expired checkout releases an unused offer reservation according to the billing rules.
- [ ] Complete a Flutterwave Test Mode payment and verify transaction reference, amount, currency and status before plan activation.
- [ ] Send a duplicate webhook and confirm payment activation is idempotent.
- [ ] Confirm later recurring charges use the full base plan amount.
- [ ] Confirm failed recurring payments update the subscription status appropriately.
- [ ] Do not switch to Live Mode until all checks pass.

## Channels and inbox
- [ ] Confirm website, Telegram and WhatsApp drafts are shown as not connected until provider setup is complete.
- [ ] Confirm that adding a channel record does not imply a live message connection.
- [ ] Confirm inbox displays test chats and stored messages.

## Responsive and production checks
- [ ] Check 360px, 390px, 412px and desktop widths.
- [ ] Verify the mobile navigation opens and closes.
- [ ] Check keyboard navigation, focus states, form validation and loading/error states.
- [ ] Confirm payment return handles both successful and canceled payment attempts.
- [ ] Verify Supabase Auth Site URL and production redirect URLs.
- [ ] Verify Vercel reports the new build as `READY` before assigning production aliases.

## 9 December 2026 — Gemini model repair and usage overview

- [ ] Reload the production app and confirm the Google agent shows `gemini-3.5-flash-lite` rather than `gemini-2.5-flash`.
- [ ] Open agent settings and confirm Gemini 2.5 model IDs are not offered in the Google model selector.
- [ ] Send `Reply with exactly OK.` in Test agent and confirm a successful reply is stored in conversation history.
- [ ] Temporarily test with an invalid provider key in a safe non-production environment and confirm the preview displays the provider's actual error message.
- [ ] As an owner/admin, open Plan & billing and confirm monthly request, total-token, input-token, output-token, provider and estimated-cost totals load.
- [ ] Confirm Gemini 3.5 Flash-Lite cost estimates use the published standard paid-tier rates and the UI clearly states that costs are estimates, not invoices.
- [ ] Confirm unsupported model prices show as unavailable rather than zero or a guessed amount.
- [ ] Sign in as a normal member and confirm detailed organization usage is not exposed.
- [ ] Confirm hard monthly plan limits are not advertised or enforced until allowances are approved and configured.


## 9 December 2026 — usage reliability follow-up

- [ ] Send a valid agent test message and verify a success event records input/output tokens and an estimate where pricing is known.
- [ ] Temporarily break provider access in a non-production environment and verify a failed-attempt event is recorded without inventing token counts or costs.
- [ ] Verify usage summary distinguishes successful replies, failed attempts and total requests.
- [ ] Confirm provider usage is recorded even if a later conversation-history save fails.
