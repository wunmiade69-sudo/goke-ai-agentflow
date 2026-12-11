# Phase 2 — Telegram Community Operator QA

Run in a Preview deployment using a dedicated test Telegram bot, test group and test channel. Do not use production customer communities for moderation tests.

## 1. Connection and webhook
- [ ] Connect a new test bot and verify its webhook uses the community update list: message, edited_message, channel_post, edited_channel_post, my_chat_member, chat_member, chat_join_request, callback_query and message_reaction.
- [ ] Repair an existing bot configured with only message updates; confirm the repair updates the list without dropping pending updates.
- [ ] Add the bot as a group administrator. Confirm a community space is registered and marked active.
- [ ] Add the bot to a channel as an administrator. Confirm the channel space is registered.
- [ ] Remove the bot. Confirm the space is marked disconnected.
- [ ] Confirm webhook secret validation rejects a request with a missing or incorrect secret.

## 2. Member and activity tracking
- [ ] A new member join update creates one community member and one member_joined event.
- [ ] A leave, restriction, promotion and rejoin update adjusts member state and records a new idempotent event.
- [ ] Ordinary group messages update last_seen_at, last_activity_at and activity_count when the bot has sufficient visibility.
- [ ] Duplicate webhook delivery does not create duplicate member events.
- [ ] Confirm /community reports observed member count and active-in-7-days values for each registered chat.
- [ ] Confirm /members CHAT_ID reports observed members, recent activity and observed joins.
- [ ] Verify the dashboard/bot language does not imply these observed users are a complete export of silent group/channel members.
- [ ] With privacy mode enabled and bot not an administrator, confirm the system only counts messages Telegram actually delivers (commands/service events); it does not claim to see all chat messages.

## 3. Member task participation
- [ ] An authorised owner sends /create_task CHAT_ID | title | description | points in a private bot chat.
- [ ] An authorised owner can use natural language: “Create a task in CHAT_ID: title | instructions | points”. Confirm it creates the same pending draft and never publishes immediately.
- [ ] An authorised owner can target a community by its exact display name as well as its Telegram chat ID.
- [ ] Confirm a pending campaign, task and pending_approval action job are created, and no public post is sent yet.
- [ ] The owner sends /approve_action ACTION_ID. Confirm Telegram sendMessage succeeds, the action becomes succeeded and the campaign becomes active.
- [ ] A member sends /tasks and receives active tasks with Join buttons.
- [ ] The Join button creates one started participation; repeated button taps do not create duplicate participation.
- [ ] The member submits /complete TASK_KEY | proof. Confirm submission becomes pending_review and proof is not echoed publicly.
- [ ] Owner sends /review_submissions CHAT_ID and sees pending submissions.
- [ ] Owner verifies with /verify_submission SUBMISSION_ID. Confirm a single points-ledger row is created, the participation becomes verified and the leaderboard changes.
- [ ] Owner rejects with /reject_submission SUBMISSION_ID | reason. Confirm status and review note are saved.
- [ ] Duplicate webhook deliveries, commands or review attempts never award the same task points twice.

## 4. Channel publishing
- [ ] An authorised operator sends /publish_post CHAT_ID | text in a private bot chat.
- [ ] Confirm the text is stored as a pending action and no post is sent before approval.
- [ ] Approve with /approve_action ACTION_ID. Confirm the Telegram message ID is recorded and the job becomes succeeded.
- [ ] Remove the bot's posting right and repeat with a test draft. Confirm the gateway reports Telegram delivery failure, does not claim success and marks the job failed.

## 5. Replies and spam moderation
- [ ] Confirm normal group chatter is logged but does not trigger an unsolicited AI reply.
- [ ] Confirm a direct mention, reply to the bot, or reply to an automatically forwarded channel post can invoke the assigned AI agent only when the reply_comments policy permits it.
- [ ] Confirm the resulting AI request uses existing plan usage reservation/finalization and token accounting.
- [ ] Repeat the same message three times in ten minutes. Confirm a moderation case is raised for review.
- [ ] Send a message with four or more links. Confirm a suspicious-link case is raised.
- [ ] Confirm detection never deletes the message automatically.
- [ ] With delete_spam disabled, /approve_moderation must refuse to delete.
- [ ] Enable delete_spam on the test community. Approve a case using /approve_moderation CASE_ID; confirm Telegram deleteMessage result is stored.
- [ ] Remove delete_messages administrator right; confirm deletion failure is recorded and not reported as success.

## 6. Privacy and tenant isolation
- [ ] Unauthorised Telegram users cannot run /community, /members, /create_task, /publish_post, /approve_action, /review_submissions, /verify_submission, /reject_submission or moderation commands.
- [ ] Staff-only commands are rejected in group chats and accepted only in private chats.
- [ ] A Telegram operator for one channel cannot inspect or act on another organisation's communities.
- [ ] Task proof, member records and moderation case excerpts are only available to owner/admin back-end operations.
- [ ] Only verified member participation earns points; idempotency prevents repeat awards.

## Acceptance boundary
Phase 2 adds Telegram event ingestion and an operational command path for observed member analytics, task drafts, member participation, post drafts, moderation review and approved Telegram publishing/deletion. It does not provide a full historical member export or autonomous mass messaging. The owner-facing Community Operations dashboard, configurable policy UI, richer spam rules, X and WhatsApp adapters are later phases.
