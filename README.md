# Goke AI AgentFlow — Consolidated Source Package

This package combines the saved React/Vite frontend source, reusable AgentFlow modules, four current Supabase Edge Function exports, and the database migration SQL files that were available in the saved project archives.

## What's included

- **Frontend:** `src/App.tsx`, `src/index.css`, `src/main.tsx`, Supabase browser client, Vite/TypeScript configuration, `package.json`, app HTML and brand asset.
- **Production Edge Functions:**
  - `agentflow-agent-chat` — ACTIVE v32
  - `agentflow-channel-gateway` — ACTIVE v8
  - `flutterwave-billing` — ACTIVE v11
  - `flutterwave-webhook` — ACTIVE v8
- **Migration SQL:** the preserved SQL files are in `supabase/migrations/`.
- **Migration inventory:** `supabase/migrations/PRODUCTION-APPLIED-MIGRATIONS.md` records all 22 migrations currently listed as applied in the production database and identifies which exact migration source files were available in the archive.
- **Supporting modules:** `reference-modules/` contains the AI identity/conversation-style and channel-client helper modules from the earlier development work. They are supporting source/reference files and are not all wired into the saved frontend snapshot.
- **Release notes and QA documents:** included from the saved Phase 5 project archive.

## Important source-accuracy note

The frontend source under `src/` comes from the saved `Goke-AI-AgentFlow-Phase5-Usage-Allowances-and-Spending-Controls.zip` archive. It is a real project frontend snapshot, not a newly invented replacement. However, it could not be compared byte-for-byte with the latest Vercel Git deployment (`60e9ac6f4e18800b9fbc5a3566480a27732d3cbb`, commit message `Billing contrast patch`) because the private GitHub repository is not currently accessible to the connected GitHub account. Therefore this package does **not** claim that the frontend snapshot contains every later production UI change.

The four Edge Function source files were retrieved from the active Supabase project on 9 December 2026. Their current versions are listed in `docs/PRODUCTION-SOURCE-MANIFEST.md`.

The production database reports 22 applied migrations. The archive contained exact SQL sources for only some of those entries; the rest are listed as missing in the migration inventory. An earlier foundation and billing migration source is also retained, but its archived filename/version does not exactly match the production migration registry entry. Do not treat a similarly named migration as proof that it is the exact applied SQL.

## Run the saved frontend locally

Requirements: Node.js 20.19+ or 22.12+, npm.

```bash
npm install
npm run dev
```

Build command (not run as part of this source export):

```bash
npm run build
```

## Frontend environment

Copy `.env.example` to `.env.local` and fill in the public Supabase project values:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

The app also supports `VITE_SUPABASE_ANON_KEY` for older configurations. Only the public publishable/anon key belongs in browser code.

## Supabase Edge Function secrets

Configure secrets in Supabase Function Secrets, not in this repository:

- `GOOGLE_AI_API_KEY`
- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `FLUTTERWAVE_SECRET_KEY`
- `FLUTTERWAVE_WEBHOOK_SECRET_HASH`
- `X_CLIENT_ID`
- `X_CLIENT_SECRET` (only where required by the registered X client type)
- `X_REDIRECT_URI`
- `AGENTFLOW_APP_URL`

Never put service-role keys, provider API keys, bot tokens, Flutterwave secrets, Meta credentials, or X client secrets in a `VITE_` variable or frontend source file.

## Production project references

- Supabase project ref: `wfspgiuhyiopuduylrpf`
- Supabase URL: `https://wfspgiuhyiopuduylrpf.supabase.co`
- Vercel project: `agentflow-source-fixed`
- Production app domain: `https://agentflow-paxibot.vercel.app`
- Current production Vercel deployment recorded: `dpl_4fxncy7Qj4NsRCfG8X5w841VpYek`

## Source-only export

This package is an export of source files and metadata. It does not deploy code, change production settings, rotate secrets, or run the application build/tests. Before deployment, reconcile the frontend against the latest private GitHub commit and recover the missing migration SQL sources using the repository history.
