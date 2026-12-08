# Goke AI AgentFlow release QA checklist

Run these checks after installing dependencies and deploying the frontend.

## Authentication and workspace
- [ ] Sign up with a new email and confirm the email if confirmation is enabled.
- [ ] Sign in and create a workspace.
- [ ] Confirm the creator is added as `owner` and a Starter trial subscription row exists.
- [ ] Sign out and sign in again; confirm the workspace persists.
- [ ] Use a second test account and confirm it cannot read the first account's workspace.

## Agent configuration
- [ ] Create an agent with a two-character minimum name.
- [ ] Save its description, role, status, provider, model, autonomy level, system prompt and welcome message.
- [ ] Edit the agent and verify changes persist after refresh.
- [ ] Archive an agent and confirm it disappears from the regular list.
- [ ] Set an agent to Active before testing it.

## Knowledge and AI test chat
- [ ] Save an FAQ as shared knowledge and another FAQ assigned to one agent.
- [ ] Add one supported provider API key under Supabase Edge Function Secrets.
- [ ] Send a test prompt to an active agent and verify the model reply appears.
- [ ] Verify inbound/outbound messages, conversation record and usage event are written.
- [ ] Confirm an unconfigured provider returns a clear configuration error, not a fabricated reply.
- [ ] Confirm test chat cannot execute external actions or claim external tasks were completed.

## Channels, approvals and inbox
- [ ] Create Website, Telegram and WhatsApp channel drafts.
- [ ] Confirm a draft is never shown as connected without a verified provider integration.
- [ ] Confirm stored conversations/messages are visible only to an organization member.
- [ ] Confirm a normal member cannot approve sensitive actions.
- [ ] Confirm owner/admin can approve or reject a pending approval.

## Mobile and production
- [ ] Check 360px, 390px and 412px viewport widths.
- [ ] Verify sidebar opens and closes on mobile.
- [ ] Check keyboard navigation and visible focus states.
- [ ] Configure Supabase Auth Site URL and production redirect URLs.
- [ ] Configure provider secrets only in Supabase Edge Function Secrets.
- [ ] Add rate limiting, plan quotas, provider cost accounting, webhook signature verification and external integration tests before charging customers.
