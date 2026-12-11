# Phase 5 — Community Missions & Rewards QA

Run in a Preview deployment with a dedicated test Telegram bot, test community and test participant accounts. Do not publish customer-facing missions or issue real rewards from a test environment.

## Mission builder and publishing
- [ ] Owner/admin can open the Phase 5 mission studio; other roles do not see admin controls.
- [ ] A mission with 1–30 tasks saves as a draft; all tasks are ordered and belong to the selected community.
- [ ] Reject empty task titles, invalid points, missing exact answers for answer_match tasks, and invalid start/end ranges.
- [ ] A task insert failure removes the unused campaign draft; no partial campaign is published.
- [ ] Scheduled missions remain unpublished until their start time and an owner/admin clicks Publish.
- [ ] A campaign with no tasks, a disconnected Telegram group or disabled create_campaigns policy cannot publish.
- [ ] Publishing records an action job, sends to the Telegram community, and activates the campaign only after Telegram returns a message ID.
- [ ] Provider failure records a failed action and leaves the campaign unpublished; the dashboard does not claim success.
- [ ] Pause/completion stops new task joins and completion submissions; previously verified submissions remain in the ledger.
- [ ] The published message includes tasks, points and the selected community's private bot deep link.

## Telegram private participant flow
- [ ] Open the private bot deep link with its start parameter; confirm the bot selects only the matching community and records the participant.
- [ ] If the bot manages multiple communities, a user without a selected context is asked to open the correct owner link; the bot does not guess.
- [ ] Private /tasks lists active tasks for the selected community; join buttons work in private chat.
- [ ] Private /complete submits against the selected community and rejects tasks belonging to another community or channel.
- [ ] Private /points returns the exact current ledger balance.
- [ ] Private /leaderboard uses the full database aggregate and ranks verified ledger balances, including negative redemption entries and refunds.
- [ ] Private /rewards lists only active rewards in the selected community and provides redeem buttons.
- [ ] /points and /rewards in a group return the group's own private deep link, not member balances in public.

## Reward safety and redemption ledger
- [ ] Rewards save as drafts with a valid cost, optional stock, per-member maximum and fulfilment type.
- [ ] Reward activation is refused while award_points is disabled or the community operator is disabled.
- [ ] A member cannot redeem an inactive reward, a reward from another community, an out-of-stock reward or exceed their per-member cap.
- [ ] Insufficient point balance is rejected without creating a redemption or negative points ledger entry.
- [ ] Successful redemption inserts one pending request and one negative points ledger row in a single database transaction.
- [ ] Duplicate callback deliveries return the original redemption and do not debit points twice.
- [ ] Concurrent redemption attempts cannot overdraw one member's balance or exceed reward stock.
- [ ] Approve keeps the points debited; reject refunds them exactly once; fulfil is allowed only after approval.
- [ ] A repeated reject/fulfil review does not add another refund or change a terminal status.
- [ ] Every ledger row and redemption is scoped to the selected organization/community/member and cannot be linked across tenants.

## Dashboard, permissions and regression
- [ ] Redemption queue shows member identity, reward, point cost, request time and current status.
- [ ] Approve, reject/refund and fulfil actions are available only to owner/admin and go through the authenticated Edge Function.
- [ ] Leaderboard uses the server-side aggregate and does not truncate at a client-side 2,000-row ledger read.
- [ ] Private bot links include only the opaque community ID, not Telegram IDs or API credentials.
- [ ] Existing Telegram group /tasks, /complete, /leaderboard, admin commands and AI mention replies continue working.
- [ ] Existing WhatsApp Groups API, Telegram moderation, usage caps and provider-cost accounting remain unchanged.
- [ ] All tables have RLS enabled; service-role-only RPCs have no PUBLIC, anon or authenticated execute grants.