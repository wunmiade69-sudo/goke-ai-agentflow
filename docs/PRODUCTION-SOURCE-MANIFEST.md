# Goke AI AgentFlow — production source and deployment manifest

**Last verified:** 11 December 2026  
**Repository:** `wunmiade69-sudo/goke-ai-agentflow`  
**Main commit:** `b37f4f9341db925e16c8a74267c3af8f5d2282eb` (merge of Phase 6 PR #20)  
**Supabase project:** `wfspgiuhyiopuduylrpf`  
**Vercel project:** `agentflow-source-fixed`  
**Production app:** `https://agentflow-paxibot.vercel.app`

## Current frontend state

- Phase 6 X Community Engagement PR #20 is merged into `main`: https://github.com/wunmiade69-sudo/goke-ai-agentflow/pull/20
- A responsive-layout and Phase 1–6 closure repair is in progress on `fix/responsive-layout-and-phase1-6-gaps`.
- Current GitHub combined status for the merged main commit reports Vercel `failure` with a build-rate-limit target. No current successful preview URL was returned by that status check.
- Do not treat main merge or GitHub Actions validation as proof that a Vercel deployment reached READY.

## Active production Supabase Edge Functions

| Function | Version | Status |
|---|---:|---|
| `agentflow-agent-chat` | 40 | ACTIVE |
| `agentflow-channel-gateway` | 16 | ACTIVE |
| `agentflow-community-operations` | 2 | ACTIVE |
| `agentflow-developer-mcp` | 2 | ACTIVE |
| `agentflow-remote-bridge` | 1 | ACTIVE |
| `flutterwave-billing` | 11 | ACTIVE |
| `flutterwave-webhook` | 8 | ACTIVE |

The deployed agent-chat v40 includes bounded provider continuation handling and uses the live plan allowances for request/token/spend enforcement.

## Database release state

- Production history has 29 applied migrations through `goke_community_missions_rewards`.
- Trial-credit migration `reduce_trial_credit_to_1_50` is applied in production history.
- Phase 5 community missions and rewards are applied.
- Phase 6 migration `20261211170000_goke_x_community_engagement` is **not applied**.
- The deployed channel gateway v16 does not include the X-specific manual reply/publish routes or X mention-recording RPC call. Phase 6 needs the migration and updated gateway release together.
- Refer to `supabase/migrations/PRODUCTION-APPLIED-MIGRATIONS.md` for the applied migration inventory and source coverage.

## Subscription allowances observed in production

| Plan | Requests / month | Tokens / month | AI spending ceiling | Enforcement |
|---|---:|---:|---:|---|
| Starter | 2,000 | 1,200,000 | $1.60 | block |
| Growth | 4,500 | 2,700,000 | $3.60 | block |
| Business | 12,000 | 7,200,000 | $9.60 | block |

Eligible active USD monthly subscriptions are additionally limited to 20% of their latest successful subscription payment. These are estimated AI provider costs, not the complete platform cost base.

## Known product and financial gaps

- The combined 30% all-in cost ceiling is not currently enforced; platform profit reporting excludes payment fees, hosting, payroll, taxes, refunds and other operating costs.
- Trial-credit issuance is reported separately but is not deducted from the contribution value returned by the current profit report.
- A complete platform-admin financial dashboard with reconciled income, processor fees, trial acquisition costs, AI costs and net margin remains open.
- Live Telegram, Meta WhatsApp Groups and X workflows still require their dedicated non-customer provider test accounts and end-to-end acceptance checks.

## Secrets and deployment boundary

Provider and channel secrets must remain in Supabase Function Secrets/Vault, never in frontend environment variables or committed source. The frontend can use only the public Supabase URL/key. Preserve function-level authentication and authorization checks.

The responsive repair is not deployed. Preview and real-device layout testing must precede production deployment. Phase 6 must not be declared production-complete until its migration, gateway function, OAuth configuration and live X tests all pass.
