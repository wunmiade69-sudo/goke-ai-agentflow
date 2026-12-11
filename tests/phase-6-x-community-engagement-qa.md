# Phase 6 — X Community Engagement QA

Run these checks in a non-customer X account after the Phase 6 migration, gateway and frontend have been deployed.

## 1. OAuth and account registration

- [ ] Connect an X test account using OAuth 2.0 PKCE.
- [ ] Confirm the callback validates the single-use state and active owner/admin membership.
- [ ] Confirm the channel becomes connected and its credentials remain in encrypted Vault storage.
- [ ] Confirm exactly one community_spaces row exists for that channel/account with space_type = x_account.
- [ ] Confirm a default community_channel_policies row is created with publish_posts = false, reply_comments = false, delete_spam = false and restrict_members = false.
- [ ] Pause the X community, run a sync, and confirm the sync does not reactivate it or perform a public action.
- [ ] Resume the X community from the X panel and confirm sync works again.

## 2. Mention synchronization — no AI reply

- [ ] Run the first sync and confirm it only establishes the initial mention baseline.
- [ ] Post a new test mention from a second test account and run sync again.
- [ ] Confirm the inbound mention appears once in messages and the owner/admin inbox.
- [ ] Confirm community_member_events has one comment_observed event with a stable x:<tweet_id> platform event ID.
- [ ] Confirm community_members.activity_count increments once for that mention.
- [ ] Run sync again without a new mention and confirm the event/member activity is not duplicated.
- [ ] Confirm no outbound AI message is created and no call to generateAgentReply occurs during X mention sync.
- [ ] Confirm sync fetches no more than 100 results per page and the existing per-channel rate limit is enforced.
- [ ] Create more than 100 new test mentions; run sync repeatedly and confirm pagination imports every page without skipping events.
- [ ] Confirm the X since_id watermark advances only after the saved pagination cursor is exhausted.
- [ ] Simulate a page save failure; confirm the cursor/watermark remains retryable and the same page can be reprocessed without duplicate messages or member activity.

## 3. Manual reply controls

- [ ] As a non-owner/non-admin, call x-reply; expect 401 or 403 and no action job/provider post.
- [ ] With reply_comments = false, attempt a reply; expect 403 and no provider post.
- [ ] Submit without confirmedOptIn; expect 400.
- [ ] Submit a response longer than 260 characters; expect 400.
- [ ] Enable manual replies, compose a response, and confirm the opt-in checkbox; verify exactly one X reply is published.
- [ ] Confirm the outbound messages row records reply_to_tweet_id, provider_message_id, manual_x_reply and posted_by.
- [ ] Confirm community_action_jobs records action_type = reply_comment, actor, approval timestamp and provider result.
- [ ] Submit the same mention a second time; confirm no second public reply is sent.
- [ ] Simulate an uncertain/failed provider response; confirm a subsequent attempt is blocked for review rather than automatically retried.
- [ ] Confirm a legacy outbound reply in the same conversation is treated conservatively and blocks a potentially duplicate response.

## 4. Manual public posts

- [ ] With publish_posts = false, attempt a post; expect 403.
- [ ] Submit without confirmedPublish; expect 400.
- [ ] Submit a post longer than 260 characters; expect 400.
- [ ] Enable manual publishing and post approved test text; verify the post appears on the connected X account.
- [ ] Confirm an action-job audit row records the actor, request ID, approval timestamp and X post ID.
- [ ] Retry the same request ID; confirm it does not create another public post.
- [ ] Confirm different deliberate posts require new request IDs and separate confirmation.

## 5. Moderation review only

- [ ] Flag a mention as spam, scam, phishing, harassment, abuse, flooding, suspicious link or other.
- [ ] Confirm a single open community_moderation_cases row is created and appears in the existing Community Operations moderation tab.
- [ ] Confirm recommended_action = no_action.
- [ ] Confirm no delete, hide, like, follow, mute, restriction or block endpoint is called.
- [ ] Repeat the same flag and reason; confirm an existing case is returned instead of inserting a duplicate.

## 6. Tenant isolation and regressions

- [ ] An owner/admin from another organization cannot list or operate the test account.
- [ ] A user without an active organization membership cannot sync, reply, publish or flag.
- [ ] The selected X channel's community_id, policy and action jobs are always tenant-scoped.
- [ ] Existing Telegram operator, WhatsApp Groups, community missions and rewards flows still work.
- [ ] Website, Telegram and WhatsApp incoming messages continue to use their previous processing behavior.
- [ ] Confirm no Phase 6 migration or channel feature is enabled in production before the PR is reviewed and the release steps are approved.
