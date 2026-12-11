# Phase 3 — Community Operations Dashboard QA

Run in a Vercel Preview against a test Supabase project. Do not apply the Phase 3 migration or deploy the new Edge Function to production until separately approved.

## Access and data
- [ ] Owner/admin can open Community Operations; members see the access-restricted state.
- [ ] Queries are organization-scoped and respect RLS.
- [ ] Empty state appears before a community is registered.
- [ ] Totals reflect stored data; members are labelled as observed activity, not a full platform export.
- [ ] Switching communities changes member, moderation and action views.
- [ ] Errors render a retry state, not fabricated records.

## Permissions
- [ ] Each policy toggle persists after refresh.
- [ ] Enabling delete_spam does not delete content by itself.
- [ ] Enabling restrict_members does not claim restrictions are implemented.
- [ ] Publish/reply permissions do not bypass approval requirements.

## Campaigns
- [ ] Challenge campaign and manual proof task save as drafts.
- [ ] Invalid points are rejected and failed task insert removes the unused draft.
- [ ] Dashboard clearly says drafts are not published to Telegram.

## Review and points
- [ ] Invalid JWT and non-owner/admin users are rejected by the Edge Function.
- [ ] Participation review uses the server-side RPC, not browser points-ledger inserts.
- [ ] Verification writes the ledger only when award_points is enabled.
- [ ] Duplicate review cannot create a second ledger entry.
- [ ] Rejection never awards points.

## Moderation and audit
- [ ] Cases can be kept open or dismissed.
- [ ] Dismissal does not delete the original platform message.
- [ ] Telegram deletion still needs bot permission and the existing separate approval command.
- [ ] Action history shows recorded job statuses and errors only.
