# Phase 6 — X Community Engagement

## Scope

Phase 6 adds an owner/admin-controlled X workflow to the existing Channels and Community Operations architecture. It reuses the connected X channel, OAuth 2.0 PKCE credentials, channel-scoped rate limiter, conversations/messages, community spaces, policies, moderation cases and action-job audit log.

X mentions are synchronized into an owner/admin review inbox. The system does not generate an AI reply or automatically publish in response to a mention. Owners/admins may manually write and send a reply after confirming that the user clearly requested or indicated that they want a response. Public posts require a separate confirmation.

## Backend changes

- On successful X OAuth, register an x_account row in community_spaces and initialize a conservative policy row if one does not exist.
- Preserve an administrator-paused community state; syncing must not silently reactivate it. If the underlying X channel is reauthorized after a disconnect, the community can resume unless an owner/admin explicitly paused it.
- Fetch up to 100 mentions per API page after the initial baseline, persist X pagination cursors, and retain the existing channel rate limit. Continue older pages on subsequent manual syncs; do not advance the since_id watermark until all pages are processed.
- Persist mention messages using the existing conversation pipeline, with manualReviewOnly returning before generateAgentReply.
- Add the service-role-only agentflow_record_x_community_mention RPC. It atomically claims the X event, upserts the observed member, increments activity once and links the member to the event.
- Add x-reply, x-publish and x-flag gateway routes. Each route revalidates the session, organization owner/admin role, connected channel, active community and relevant per-community permission server-side.
- Log public actions to community_action_jobs with an idempotency key, actor, approval timestamp, state and provider result. A retry with an uncertain/failed result is blocked for operator review instead of risking a duplicate public action.
- A manual reply is limited to 260 characters and requires the owner/admin to attest that the mention is a valid opt-in. The backend rejects a second reply to the same mention and conservatively blocks a reply where an older un-targeted outbound message exists in that conversation.
- A manual post is limited to 260 characters and requires explicit confirmation and a request ID.
- Owners/admins can pause or resume the X community; pause blocks sync and all public actions. A moderation flag creates an open community_moderation_cases item with recommended_action = no_action. It does not delete, hide, mute, restrict or block an account.

## Frontend changes

The new XEngagementPanel is mounted inside Community Operations. It includes:

- X account selector and manual mention synchronization.
- Recent mention inbox with links to open each item on X.
- Manual reply composer, character count and opt-in confirmation.
- Account-level controls for manual replies and manual publishing.
- Manually written public-post composer with separate publication confirmation.
- A moderation-reason selector to create a review case.
- Clear connected/paused/permission/loading/error feedback, with mobile-responsive layouts.

## External requirements and cost controls

- The X app must be configured with the redirect URI used by the connected Edge Function and OAuth scopes tweet.read, tweet.write, users.read and offline.access.
- The X account must have API access and permissions sufficient for the requested read/write endpoints.
- X API usage is billed separately by X under the connected developer account. Review current endpoint prices and account credit/usage in the X Developer Console before enabling routine sync or publishing. Do not treat this external bill as Goke AI-provider token spend.
- No X AI reply automation is enabled. Do not enable AI-generated automated replies unless X has provided the prior written, explicit approval required for AI-powered reply bots and the implementation has been separately reviewed.

## Production release order

1. Review/merge this Phase 6 PR.
2. Apply supabase/migrations/20261211170000_goke_x_community_engagement.sql.
3. Deploy agentflow-channel-gateway with its existing _shared/provider-cost.ts dependency, preserving verify_jwt=false because the handler performs explicit user authentication.
4. Deploy the built frontend.
5. Connect a dedicated test X account and verify the OAuth callback, first-sync baseline, later mention sync, owner/admin controls, reply idempotency, post idempotency, moderation flag creation and audit rows.
6. Keep all permissions off until the owner deliberately enables them for the selected X account.

Do not enable customer-facing actions based only on a successful compile or deployment.
