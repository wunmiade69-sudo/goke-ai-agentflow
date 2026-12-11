# Goke AI AgentFlow

Goke AI AgentFlow is a multi-tenant AI-agent and business-automation SaaS built with **React 19, TypeScript, Vite and Supabase**.

Production application: https://agentflow-paxibot.vercel.app  
Repository: https://github.com/wunmiade69-sudo/goke-ai-agentflow

## Current development and release state

- Phase 1–5 database foundations and community missions/rewards are recorded in production migration history.
- Phase 6 X Community Engagement is merged into `main`, but its migration and updated channel-gateway routes have not been deployed to production.
- A responsive page-layout repair, mobile navigation fix, layout regression tests and platform-admin finance summary are under review in [PR #21](https://github.com/wunmiade69-sudo/goke-ai-agentflow/pull/21).
- The Vercel status last checked for the merged main commit reported a build-rate-limit failure. Do not assume a new frontend preview or production build is ready until Vercel reports READY.
- See [Phase 1–6 closure audit](docs/PHASE-1-6-CLOSURE-AUDIT.md), [production source manifest](docs/PRODUCTION-SOURCE-MANIFEST.md), and [production migration inventory](supabase/migrations/PRODUCTION-APPLIED-MIGRATIONS.md).

## Main capabilities in source

- Multi-tenant organizations, owner/admin/member permissions and tenant-scoped business data.
- AI agents with provider selection, conversation memory, usage allowances, controlled web browsing, tool permissions and approval workflows.
- Customer records, agent tasks, knowledge sources and scheduled automation.
- Channel integrations and connection workflows for Telegram, WhatsApp, website chat and X.
- Community Operations, Telegram task/mission activity, moderation workflows, rewards and redemption.
- Developer Studio and the secured OpenCode workstation bridge.
- Subscription billing via Flutterwave, usage reporting and plan-level AI spending safeguards.

Source presence does not prove that a third-party integration has passed its live acceptance tests. Telegram, Meta WhatsApp Groups and X each require dedicated provider accounts, credentials, webhooks and end-to-end validation.

## Subscription allowances currently observed in production

| Plan | Monthly price (USD) | Monthly AI requests | Monthly AI tokens | AI spending ceiling |
|---|---:|---:|---:|---:|
| Starter | $8 | 2,000 | 1,200,000 | $1.60 |
| Growth | $18 | 4,500 | 2,700,000 | $3.60 |
| Business | $48 | 12,000 | 7,200,000 | $9.60 |

Hard-block enforcement is enabled for the observed plan defaults. Eligible active USD monthly subscriptions are additionally limited to no more than 20% of their latest successful subscription payment. The $1.50 trial-credit migration is recorded as applied in production.

**Important:** the 20% limit controls estimated AI provider spend only. The combined 30% all-in cost ceiling is not yet implemented. The existing profit report excludes settled processor fees, hosting, payroll, taxes, refunds and other operating costs. Trial-credit value is reported separately and is not deducted from the current contribution figure. Do not use the contribution figure as net profit.

## Run locally

Requirements: Node.js 22 (or a compatible supported version) and npm.

```bash
npm install
cp .env.example .env.local
npm run dev
```

Set the public Supabase values in `.env.local`:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

The app also recognises the legacy `VITE_SUPABASE_ANON_KEY` variable. Only public browser keys belong in Vite environment variables. Never expose service-role keys, provider secrets, bot tokens or OAuth client secrets in frontend code or `VITE_` variables.

## Validation

```bash
npm run test:layout
npm run build
```

The GitHub Actions workflow also checks AgentFlow Edge Functions with Deno, shared provider-cost safeguards, the OpenCode workstation bridge and the frontend production build.

Responsive visual acceptance should be performed at 320, 360, 390, 412, 768, 1024 and desktop widths. The automated layout checks are regression guards, not a replacement for browser testing.

## Supabase production safety

Project ref: `wfspgiuhyiopuduylrpf`

The production migration inventory is ahead of some retained historical SQL files. Do not run `supabase db push`, reset production or replay included migrations blindly. Recover and compare missing historical migration sources first.

Phase 6 must be released as a matched pair: apply the reviewed X community-engagement migration, then deploy the matching channel-gateway Edge Function. Complete X OAuth and non-customer test-account validation before enabling it for customers.

The responsive repair in PR #21 does not apply Supabase migrations, deploy Edge Functions or alter production records. Merge and deploy it only after Vercel preview and responsive-device acceptance are complete.
