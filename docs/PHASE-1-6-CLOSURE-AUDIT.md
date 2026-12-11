# Goke AI AgentFlow — Phase 1–6 closure audit

**Audit date:** 11 December 2026  
**Repository:** `wunmiade69-sudo/goke-ai-agentflow`  
**Production Supabase project:** `wfspgiuhyiopuduylrpf`

This audit separates code in the repository, schema/functions deployed to production, and end-to-end behaviour that still requires real provider or channel test accounts. A successful TypeScript/Vite build is not treated as proof of a live integration.

## Executive status

- Phase 1–5 database foundations and the Phase 5 missions/rewards backend are present in the production migration history. The community operations function is active.
- Phase 6 X engagement code is merged into `main`, but its migration is **not** in the production migration history and the currently deployed channel gateway does not include the X engagement routes. Phase 6 is therefore not production-complete.
- The shared responsive layout repair is being developed on `fix/responsive-layout-and-phase1-6-gaps`. It is not deployed to the production frontend.
- Current production AI usage limits are finite and hard-blocked. The effective plan caps are verified at 20% of the eligible USD monthly payment. The backend supports response continuation within plan call/output limits.
- The requested combined 30% all-in cost ceiling is **not currently proven or enforced**. The financial report only calculates confirmed USD receipts less estimated AI provider costs and explicitly excludes processor fees, hosting, payroll, taxes, refunds and other operating expenses.
- Current GitHub Vercel status for the merged main commit reports a build-rate-limit failure. The repository GitHub validation workflow passed for the previous Phase 6 head, but this does not provide a current Vercel preview URL.
- Provider and channel QA lists still contain unchecked real-world tests. They must not be marked complete without test accounts and observed results.

## Phase status

| Phase | Source / capability | Production state | Remaining closure work |
|---|---|---|---|
| 1 — Multi-tenant foundation | Organizations, members, agents, knowledge, channels, conversations, approvals, usage and billing schema | Foundation migrations are recorded as applied | Re-run tenant-isolation, role, signup and RLS tests with separate test organisations |
| 2 — Telegram community operator | Telegram operator commands, observed member activity, task and post drafts, approval flow, moderation and participation | Earlier channel gateway is deployed; Phase 2 source and QA checklist are present | Verify a dedicated Telegram bot, owner allowlist, private-only admin commands, group posts, joins, proof, moderation and duplicate webhook handling |
| 3 — Knowledge, memory and workflows | Private document ingestion, retrieval, conversation memory, scheduled tasks and automation approvals | Phase 3 database migrations are recorded as applied | Validate PDF/DOCX extraction, retrieval boundaries, memory isolation, scheduler recurrence and approval sync |
| 3 — Community Operations | Community spaces, policies, observed members, moderation cases and action history | Community foundation/review migrations applied; community operations function active v2 | Test role gating, organization scoping, real Telegram data, policy persistence and failure/retry handling |
| 4 — WhatsApp Groups | WhatsApp Groups API setup, group lifecycle, participants, outbound updates and controlled replies | Earlier channel/credential gateway and database foundations are deployed | Test only with Meta-approved WABA/Cloud API test assets; verify eligibility, webhook subscriptions, invite lifecycle, participant events and group send failures |
| 5 — Missions and Rewards | Mission/task drafts, participant flows, points ledger, rewards and redemptions | Production migration `goke_community_missions_rewards` applied; community operations function v2 deployed | Test with a dedicated Telegram bot/group and test members, including concurrent redemptions, refunds, stock caps and idempotency |
| 6 — X Community Engagement | OAuth-backed X account registration, mention inbox, owner-reviewed manual replies/posts, moderation flags and pause/resume | Code merged to main; **migration and X gateway routes not deployed** | Apply migration after review, deploy updated gateway, configure X OAuth secrets/callback, then test on non-customer X accounts |

## Verified production backend

Supabase production reported these active Edge Function versions on 11 December 2026:

| Function | Active version |
|---|---:|
| `agentflow-agent-chat` | 40 |
| `agentflow-channel-gateway` | 16 |
| `agentflow-community-operations` | 2 |
| `agentflow-developer-mcp` | 2 |
| `agentflow-remote-bridge` | 1 |
| `flutterwave-billing` | 11 |
| `flutterwave-webhook` | 8 |

Production migration history contains 29 entries through `goke_community_missions_rewards`. It does **not** contain `20261211170000_goke_x_community_engagement`.

Inspection of the deployed channel gateway v16 found no `x-reply`, `x-publish` or `agentflow_record_x_community_mention` handlers. Do not treat the merged X interface as a working production integration until the migration and updated gateway are released together.

## AI allowances, response completion and economics

The live plan allowance rows read:

| Plan | Monthly requests | Monthly tokens | AI spend ceiling | Enforcement | Max response output | Provider calls / response |
|---|---:|---:|---:|---|---:|---:|
| Starter | 2,000 | 1,200,000 | $1.60 | Block | 4,096 | 2 |
| Growth | 4,500 | 2,700,000 | $3.60 | Block | 12,288 | 3 |
| Business | 12,000 | 7,200,000 | $9.60 | Block | 32,768 | 4 |

Eligible active USD monthly subscriptions have their AI spend ceiling adjusted to no more than 20% of the last successful subscription payment. The trial credit reduction migration to $1.50 is present in production history. The deployed agent-chat function v40 contains provider truncation detection and bounded continuation calls.

**Open commercial controls:**
1. The combined 30% cost ceiling (AI + processor fees + infrastructure/other operating costs) is not enforced by the current usage reservation routine.
2. The platform profit RPC reports gross USD receipts minus estimated AI costs only. Its own note says payment fees, hosting, payroll, taxes, refunds and other operating costs are excluded.
3. Trial credits are reported separately, but the current contribution calculation does not deduct trial-credit cost from subscription contribution.
4. A read-only platform-admin finance summary is added in this repair branch using the existing report RPC. It displays confirmed receipts, estimated AI costs, provider/model breakdowns, trial credits separately and illustrative fee scenarios. Reconciled actual processor fees, infrastructure costs and a true net-margin view remain open.

Do not claim a 70% realised profit margin until all material costs are recorded and reconciled against settled receipts.

## Responsive repair in this branch

This repair currently:
- makes the sidebar a bounded, vertically scrollable region with touch momentum and overscroll containment;
- locks background page scrolling while the mobile drawer is open and restores it when closed;
- closes the drawer with Escape and adds accessible labels/control references plus a skip-to-content link;
- applies shared min-width, horizontal-overflow and safe-area guardrails to the app shell and embedded feature panels;
- corrects the platform-admin copy that incorrectly said all plans were unlimited;
- adds Node-based layout regression checks to the frontend CI workflow.

This is source-level hardening. It still requires a Vercel preview and visual checks at 320, 360, 390, 412, 768, 1024 and desktop widths before production deployment.

## Remaining release checklist

- [ ] Obtain a Vercel preview build for this repair branch; the current merged-main Vercel check is failing with a build-rate-limit response.
- [ ] Test navigation scroll, Escape close, background scroll lock and every route at the listed mobile widths.
- [ ] Test long text, wide tables, forms, modals, inboxes, developer studio and embedded channel panels.
- [ ] Complete Telegram, WhatsApp Groups and Missions/Rewards live tests using dedicated non-customer test accounts.
- [ ] Review Phase 6 migration and updated channel gateway against production schema/functions; deploy both together only after the preview and X test account are ready.
- [ ] Implement and audit the 30% all-in cost ceiling and the missing cost inputs before calling the profit model complete.
- [ ] Build the platform financial dashboard over verified, reconciled cost and payment data.
- [ ] Resolve the Supabase Auth leaked-password-protection warning after reviewing the authentication impact and enabling policy with an approved change.

## Safety boundary

Do not replay historical migrations whose exact production SQL is not available. Do not run a blanket `supabase db push` against production. The migration inventory is a record of applied history, not a replay script. Keep the responsive repair in preview until the layout and real integration acceptance checks pass.
