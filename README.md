# Goke AI AgentFlow

Goke AI AgentFlow helps businesses create AI agents, organize customer information, review follow-up actions, and manage recurring subscriptions.

## Production project

- Website: https://agentflow-paxibot.vercel.app
- Supabase project: `wfspgiuhyiopuduylrpf`
- Supabase project URL: `https://wfspgiuhyiopuduylrpf.supabase.co`
- Vercel project: `agentflow-source-fixed`

## Subscription prices

USD monthly plans:

| Plan | Monthly price | First payment with launch offer |
|---|---:|---:|
| Starter | $8.00 | $6.40 |
| Growth | $18.00 | $14.40 |
| Business | $48.00 | $38.40 |

The 20% `WELCOME20` offer is reserved once per business account. It applies to the first successful subscription checkout only. Future monthly renewals use the full plan price. USD monthly plans are enabled; NGN and yearly prices remain disabled until intentionally approved and enabled.

Flutterwave supports dynamic first charges while keeping the payment plan's standard recurring amount for later cycles. See [Flutterwave Payment Plans](https://developer.flutterwave.com/docs/recurring-payments/payment-plans).

## What this release includes

- Email/password account access and business account setup.
- Business roles: owner, admin and member.
- AI agent creation, testing, editing and archiving for owners/admins.
- Business knowledge management for owners/admins; read access for the team.
- Customer directory, search and owner/admin customer entry.
- Follow-up task list and owner/admin task progress controls.
- Conversation inbox and message history.
- Protected action approvals: owners/admins approve or reject through the `agentflow-agent-chat` service, rather than updating approval records directly from the page.
- Server-side subscription checks before AI agent messages.
- Flutterwave monthly USD plan catalogue, first-purchase discount reservation, checkout and transaction verification.
- Flutterwave payment webhook with signature checks and independent transaction verification.
- Server-side AI provider validation for Google AI, OpenAI and Anthropic, including invalid-key, denied-access, rate-limit and provider-outage states.
- Provider-specific model catalogues returned by the live provider APIs; the agent editor can select returned models or accept a manually entered model ID.
- Automatic connection re-check on app load and when the user returns to the active browser tab, with a 30-second cooldown.
- Role-based navigation and customer-friendly wording. Technical checks are kept in the owner/admin area.
- Plan & billing usage dashboard with monthly request/token/provider/cost totals, in-app spending alerts, business-level usage budgets and platform-admin plan allowance defaults.
- Server-side usage reservations and enforcement before provider calls; failed attempts count as requests and actual tokens are finalized after the AI provider responds.
- Starter, Growth and Business monthly limits remain unlimited and hard enforcement remains off until a platform administrator configures approved allowances.

## Hosted services

The following Supabase Edge Functions are deployed separately from the Vite website:

| Function | Active version | Purpose |
|---|---:|---|
| `agentflow-agent-chat` | 25 | AI replies, provider validation, conversation memory, knowledge retrieval, protected approvals and configurable usage enforcement |
| `flutterwave-billing` | 8 | Pricing, first-purchase discount reservation, checkout and transaction verification |
| `flutterwave-webhook` | 8 | Flutterwave notifications, signature verification and payment activation |

The website source package does not include a deployable snapshot of `agentflow-agent-chat`. The live Supabase function is the source of truth; export its active source before maintaining it from a separate repository. Do not deploy an older local copy over version 25.

Supabase dashboard: https://supabase.com/dashboard/project/wfspgiuhyiopuduylrpf

## Run the website locally

Requirements: Node.js 20.19+ or 22.12+, npm.

```bash
npm install
npm run dev
```

Production build:

```bash
npm run build
npm run preview
```

To publish this frontend update to the existing Vercel project, install the Vercel CLI, link the folder to the existing project `agentflow-source-fixed`, then deploy to production:

```bash
npm install --global vercel
vercel link
# Select the existing team project: agentflow-source-fixed
vercel --prod
```

Keep the existing Vercel environment variables (`VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`) in place. Do not create a new Vercel project or change the production domain for this update.

The front end uses the Supabase publishable key only. Never put Supabase secret/service-role keys, Flutterwave secret keys, webhook hashes or AI provider keys in browser code, `VITE_` variables, or public source control.

## Vercel environment variables

Set these in the Vercel project:

- `VITE_SUPABASE_URL` = `https://wfspgiuhyiopuduylrpf.supabase.co`
- `VITE_SUPABASE_PUBLISHABLE_KEY` = the project's Supabase publishable key

The app also accepts `VITE_SUPABASE_ANON_KEY` for older project setups. Use only the publishable/anon key in the website.

## Supabase Edge Function Secrets

Manage server-side secrets here:

https://supabase.com/dashboard/project/wfspgiuhyiopuduylrpf/functions/secrets

Payment secrets:

- `FLUTTERWAVE_SECRET_KEY`
- `FLUTTERWAVE_WEBHOOK_SECRET_HASH`

Webhook URL:

`https://wfspgiuhyiopuduylrpf.supabase.co/functions/v1/flutterwave-webhook`

AI provider secrets (at least one is required for real AI replies):

- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `GOOGLE_AI_API_KEY`

Use Flutterwave Test Mode until a full test payment, webhook activation, duplicate notification, failed payment and first-renewal flow have all been verified. No successful end-to-end payment was confirmed during this release preparation.

## Channel integrations

Website chat, Telegram and WhatsApp can currently be prepared as channel records. A saved channel is not yet a live connection. Real message delivery requires the relevant provider credentials, webhook setup, message handling and connection checks. The user interface explicitly reflects that status.

## Database changes

The `supabase/migrations` folder contains foundation and billing-preference migrations. The live Supabase project already has its database schema and access policies applied. Do not blindly re-run migrations against production; check migration history first.

## Quality and release status

- Production deployment: `READY` on 8 December 2026; the existing production bundle remains in place until the updated frontend package is deployed.
- Production deployment ID: `dpl_3r84FzyDP1u7HS6v3uMqXezXhVoY`.
- Preview deployment ID: `dpl_EpYyh7WoLuzwziHE1y47z3Y3vt8h`, also `READY`.
- Vercel ran `tsc -b && vite build` successfully; 1,610 modules were transformed.
- Production website, JavaScript bundle, stylesheet and logo returned HTTP 200 during release verification.
- The compiled JavaScript is 507.38 kB before gzip (142.31 kB gzip). Vite reports a non-blocking chunk-size warning above its 500 kB guideline; code splitting is a future performance improvement.
- Flutterwave end-to-end payment: still pending a Test Mode transaction and webhook confirmation. The credentials were added by the project owner, but a successful test transaction has not yet been observed.
- AI provider validation is implemented in Supabase; real successful validation and a live AI prompt still require an actual provider key to be present in Function Secrets.
- Frontend connection-status and live model-selection updates are included in this source package; deploy this package to Vercel to publish those UI changes.
- User-account workflows and role boundaries should be manually checked with real owner, admin and member accounts using `tests/manual-qa.md`.

See `tests/manual-qa.md` for the release test checklist and `supabase/DEPLOYED-SERVICES.md` for hosted function notes.
