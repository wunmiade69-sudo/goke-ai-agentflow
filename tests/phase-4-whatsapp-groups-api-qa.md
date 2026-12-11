# Phase 4 — WhatsApp Groups API QA

Run in a Meta-approved test business and a test WhatsApp Cloud API number. Do not test by posting to customer groups.

## Eligibility and channel setup
- [ ] Confirm the business has Official Business Account status and the selected number is on WhatsApp Cloud API (not the Business app or a coexistence connection).
- [ ] Confirm the plan includes WhatsApp and the channel is already connected after webhook verification.
- [ ] Enable Groups API as an owner/admin. Confirm the eligibility acknowledgment is stored against the correct organization and channel.
- [ ] In Meta for Developers, subscribe the WhatsApp Business Account app to messages, group_lifecycle_update, group_participants_update, group_settings_update, and group_status_update.
- [ ] Confirm other organizations cannot call the group endpoint using this channel ID.

## Group lifecycle
- [ ] Create a group with an approval-required invite flow and confirm the API request is saved as pending_setup.
- [ ] Confirm group_lifecycle_update matches Meta's request_id, saves the group_id and invite link, and activates the correct pending record.
- [ ] Confirm failed create, group delete, suspend and suspend-cleared events update state without creating duplicate spaces.
- [ ] Refresh active groups from Meta and verify an existing record is updated rather than duplicated.
- [ ] Get an invite link and reset it. Confirm the reset is explicit and the previous link is replaced.

## Participants and activity
- [ ] Invite two test users and accept one invite. Confirm participant events create one member and one idempotent event per participant.
- [ ] Remove or leave a test participant and confirm membership status updates.
- [ ] Send an ordinary group message and confirm observed activity count changes only when track_members is enabled.
- [ ] Confirm the UI labels member counts as observed and does not claim to export all group members.

## Messaging and AI reply controls
- [ ] Confirm group posting is blocked until publish_posts is enabled for that group.
- [ ] Confirm sends to a pending, suspended, disconnected or empty group are refused.
- [ ] Send one text update as an owner/admin. Confirm Meta receives recipient_type: group, and an action job records success or failure.
- [ ] Confirm duplicate idempotency keys do not send a second message.
- [ ] Confirm normal group chatter does not trigger an AI reply.
- [ ] Enable reply_comments; confirm only a direct agent-name mention or a reply to an existing outbound agent message can invoke the agent.
- [ ] Confirm the agent's reply is sent with recipient_type: group and stored under a group conversation.
- [ ] Confirm the AI group reply still consumes the existing subscription usage allowance and records token/provider costs.

## Limitations and regression
- [ ] Confirm an existing consumer WhatsApp group or WhatsApp Community is not listed or imported.
- [ ] Confirm the UI explains Groups API is invite-only and group capacity is limited by Meta (currently eight participants).
- [ ] Confirm Telegram, website, individual WhatsApp and X channel paths continue to work.
- [ ] Confirm webhook signature validation and encrypted credential storage still work.
- [ ] Confirm no access token or Meta App Secret is returned to the browser or stored in client-side settings.
