# Production source and deployment manifest — 10 December 2026

## Frontend source

- Source branch: `fix/web-browsing-intent-detection`
- Pull request: [#4 — Improve agent chat browsing controls and error recovery](https://github.com/wunmiade69-sudo/goke-ai-agentflow/pull/4)
- Latest checked preview deployment for the visual refresh: `dpl_4MtNiMjKVbfxJCJ8bsNgMv24ZgWK`
- Preview status: `READY`; TypeScript/Vite build passed.
- Production Vercel deployment remains on `main`, commit `a87b3db1862d7cbe15316e6eebae70e8db4f5a21`, deployment `dpl_61rTSd3WNwWM9g97g7g3qwiZBGyW`.
- PR #4 is not merged; the refreshed dashboard and chat styles are preview-only.

## Active Supabase Edge Functions

The live Supabase function list was checked on 10 December 2026:

| Function | Active version | Status | verify_jwt |
|---|---:|---|---|
| `agentflow-agent-chat` | 32 | ACTIVE | false |
| `agentflow-channel-gateway` | 8 | ACTIVE | false |
| `flutterwave-billing` | 11 | ACTIVE | false |
| `flutterwave-webhook` | 8 | ACTIVE | false |

The branch's `agentflow-agent-chat` file includes Google Search grounding, request-intent detection and explicit browsing permission errors. The live version 32 does not yet include that branch implementation. The branch gateway file includes the current integration/disconnection code, but the live gateway is still version 8.

## Browsing configuration

The production `Àdmin support` agent is saved with web browsing mode `off`. After the updated chat function is deliberately deployed, an owner/admin must set the mode to **When asked**. Provider keys must remain in Supabase Function Secrets, not in frontend source or `VITE_` values.

## Database migration source coverage

- Production migration registry: 22 applied entries.
- Exact SQL source files present for registry entries: 7.
- The other 3 SQL files in the archive are historical/older or unregistered sources, not exact substitutes for the remaining 15 applied registry entries.
- See `../supabase/migrations/PRODUCTION-APPLIED-MIGRATIONS.md` for each production version and whether its exact SQL source is present.

Do not use this incomplete migration directory to recreate or reset production. Do not replay applied SQL. Recover the missing exact migration sources and reconcile schema history before any full project reconstruction.

## Source bundle

The repository contains `.github/workflows/build-source-bundle.yml`, which packages all tracked files at the branch head. It excludes Git internals, local dependencies, untracked files and local environment secrets. The artifact is retained for 14 days by GitHub Actions.

## Deployment boundary

No Supabase production functions, production agent settings or production database migrations were changed for this visual refresh. Production remains on the `main` deployment until separately approved.
