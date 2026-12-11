# Phase 1 — Community Operations Foundation QA

Run against an isolated Supabase test database before applying this migration to production. Do not run destructive tests against customer data.

## Schema and tenancy
- [ ] Confirm all ten `community_*` tables exist.
- [ ] Confirm every community table has RLS enabled.
- [ ] Confirm anonymous role has no table privileges.
- [ ] Confirm authenticated role has only SELECT/INSERT/UPDATE/DELETE grants, subject to row policies.
- [ ] Confirm service_role retains backend access.
- [ ] Confirm composite foreign keys reject attaching a community, member, task, campaign or action to a different organisation's parent record.
- [ ] Confirm an agent or approval from another organisation cannot be attached to a campaign/action job.
- [ ] Confirm a participation cannot reference a task belonging to a different campaign in the same organisation.
- [ ] Confirm deleting a connected channel cascades its community space and dependent records.

## Tenant isolation
Create two test organisations with separate owners, agents, channels and community spaces.
- [ ] Owner A can read and manage organisation A's community space and policies.
- [ ] Owner A cannot read or mutate organisation B's community space, member records, events, campaigns, tasks, participation, points, moderation cases or action jobs.
- [ ] A regular member can read campaigns/tasks in their organisation but cannot read member identities, participation evidence, points ledger or moderation cases.
- [ ] A regular member cannot create, update or delete campaigns, tasks, policies or action jobs.
- [ ] An unauthenticated user cannot read or write any community table.

## Campaign and task integrity
- [ ] A campaign cannot reference a community from another organisation.
- [ ] A task cannot reference a campaign from another organisation.
- [ ] A participation cannot combine a task, campaign and member from different organisations.
- [ ] Duplicate task keys within one campaign are rejected.
- [ ] A member cannot create duplicate participation rows for the same task.
- [ ] Negative or zero points are rejected; a duplicate idempotency key is rejected.

## Operational behavior
- [ ] Member event ingestion is performed through the trusted server-side webhook path, not direct browser writes.
- [ ] Platform webhook retries with the same event ID do not create duplicate member events.
- [ ] Community member tracking records observed activity only; do not present an observed-user list as a complete platform member export.
- [ ] Moderation cases can be reviewed by an owner/admin, but no platform action is taken by this schema alone.
- [ ] Action jobs remain pending approval by default; no job is executed until a later phase's permission and platform adapter explicitly approve and execute it.

## Acceptance boundary
Phase 1 creates the multi-tenant storage and access-control foundation only. It does not yet connect Telegram member updates, WhatsApp Groups, X, post publishing, moderation execution, task participation endpoints or the Community Operations dashboard. Those are later implementation phases.
