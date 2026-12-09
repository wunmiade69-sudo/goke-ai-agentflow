# Goke AI AgentFlow — Gemini model repair and usage overview

## Production backend changes

Supabase project: `wfspgiuhyiopuduylrpf`

- `agentflow-agent-chat` is ACTIVE version 17.
- The current Google agent record was updated from `gemini-2.5-flash` to `gemini-3.5-flash-lite`.
- The chat service also maps a remaining `gemini-2.5-flash` agent setting to `gemini-3.5-flash-lite` at runtime.
- The Google model catalogue no longer offers Gemini 2.5 model IDs in the agent editor.
- Provider HTTP failures include a stable error code, provider name and HTTP status where available. Provider failure payloads use HTTP 200 for compatibility with the already-deployed preview, which reads JSON error fields directly.
- An owner/admin-only `usage_summary` action calculates calendar-month request, input-token and output-token totals from existing `usage_events` records.
- Existing AI messages continue to save provider, effective model and token counts to message history and `usage_events`.

The Google API key is an account credential; it is not a Gemini model. The model is a separate choice stored on the agent. No API key value is stored in frontend code or this release package.

## Frontend updates in this package

- AI preview errors now read the JSON response from Supabase Functions HTTP errors, so provider details can be shown instead of the generic "Your agent could not reply" message.
- Google agent forms omit Gemini 2.5 IDs and prefer `gemini-3.5-flash-lite`.
- Editing a legacy Google agent changes the draft model to the replacement before it is saved.
- Plan & billing includes owner/admin calendar-month usage totals: successful AI replies, total tokens, input tokens, output tokens, and provider breakdown.
- The UI explicitly does not display estimated API spend or enforce plan usage caps until model prices and allowances have been agreed and configured.

## Deployment status and validation

- Supabase Edge Function version 15 is deployed and ACTIVE.
- The production database agent model has been updated and queried back successfully.
- The updated `App.tsx` passed a TypeScript TSX syntax/transpile check (zero syntax diagnostics).
- A full `tsc -b && vite build` was not completed in this environment because dependencies could not be installed; no local `node_modules` were present and npm install timed out.
- The Vercel production domain currently points to the previous Phase 1 frontend deployment. Push the updated source in this package to the connected GitHub production branch to trigger a new Vercel build and deploy.

## Git deployment

From the extracted source folder:

```bash
git add src/App.tsx supabase/migrations/202612090001_gemini_flash_model_replacement.sql RELEASE-2026-12-09-Gemini-usage-upgrade.md supabase/DEPLOYED-SERVICES.md
git commit -m "Fix Gemini agent model and add monthly usage overview"
git push origin main
```

Vercel should then build the connected `main` branch. Confirm the deployment reaches READY before testing the production domain.

The database model update has already been applied in the live project. The migration is included for repository history and is safe to re-run because it only updates the legacy model ID.

## Acceptance checks

1. Reload the application and open the Àdmin support agent; its model should display `gemini-3.5-flash-lite`.
2. Send `Reply with exactly OK.` in Test agent.
3. If Google rejects the request, the preview should show the provider error instead of the generic failure message.
4. Open Plan & billing as owner/admin and confirm the monthly usage panel loads.
5. Confirm non-admin members cannot retrieve detailed organization usage.
6. Confirm no provider key appears in browser storage, network-visible frontend environment variables, or source code.
