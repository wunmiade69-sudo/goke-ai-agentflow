# Goke AI AgentFlow — Gemini model repair and usage overview

## Production backend changes

Supabase project: `wfspgiuhyiopuduylrpf`

- `agentflow-agent-chat` is ACTIVE version 22.
- The current Google agent record was updated from `gemini-2.5-flash` to `gemini-3.5-flash-lite`.
- The chat service also maps a remaining `gemini-2.5-flash` agent setting to `gemini-3.5-flash-lite` at runtime.
- The Google model catalogue no longer offers Gemini 2.5 model IDs in the agent editor.
- Provider HTTP failures include a stable error code, provider name and HTTP status where available. Provider failure payloads use HTTP 200 for compatibility with the already-deployed preview, which reads JSON error fields directly.
- An owner/admin-only `usage_summary` action calculates calendar-month request, input-token, output-token, provider and estimated-cost totals from `usage_events` records.
- Existing AI messages save provider, effective model and token counts to message history and `usage_events`. The inbound row explicitly supplies zero token values to prevent PostgreSQL `23502` errors in PostgREST array inserts.

The Google API key is an account credential; it is not a Gemini model. The model is a separate choice stored on the agent. No API key value is stored in frontend code or this release package.

## Frontend updates in this package

- AI preview errors now read the JSON response from Supabase Functions HTTP errors, so provider details can be shown instead of the generic "Your agent could not reply" message.
- Google agent forms omit Gemini 2.5 IDs and prefer `gemini-3.5-flash-lite`.
- Editing a legacy Google agent changes the draft model to the replacement before it is saved.
- Plan & billing includes owner/admin calendar-month usage totals: successful AI replies, total tokens, input tokens, output tokens, and provider breakdown.
- Plan & billing now displays Gemini 3.5 Flash-Lite paid-tier cost estimates. Other models without a verified price entry display unavailable, not a guessed cost. Hard monthly usage limits remain unconfigured and are not enforced.

## Deployment status and validation

- Supabase Edge Function version 20 is deployed and ACTIVE.
- The production database agent model has been updated and queried back successfully.
- The updated `App.tsx` passed a TypeScript TSX syntax/transpile check (zero syntax diagnostics).
- A full `tsc -b && vite build` was not completed in this environment because dependency installation timed out; no local `node_modules` were available. Vercel must run the full production build after the GitHub push.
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


## Runtime hotfix and cost metering (December 9, 2026)

- Fixed the inbound chat-message insert by explicitly writing `input_tokens: 0` and `output_tokens: 0`. PostgREST batches the inbound and assistant records into one insert; omitted token fields in the inbound row were being materialized as NULL and violating the `messages.input_tokens` NOT NULL constraint.
- Deployed agent service version 18 with the message-save fix and version 19 with usage cost estimation.
- Monthly usage now includes a paid-tier estimate for Gemini 3.5 Flash-Lite based on Google's published Gemini Developer API rates: USD $0.30 per 1M input tokens and USD $2.50 per 1M output tokens. Free-tier accounts may pay less. The source URL is stored with each usage event.
- Costs for other models without an implemented price entry are marked unavailable rather than guessed.
- Updated Plan & billing usage panel to display monthly estimated cost, provider-level costs, token usage and the estimate disclaimer.
- Usage limits remain unconfigured and are not enforced; do not advertise these as available until plan allowances are approved and tested.


## Runtime fix and cost meter

- **Root cause found:** Supabase/PostgREST batched the inbound user row and assistant row together. Because only the assistant row supplied `input_tokens` and `output_tokens`, PostgREST filled the omitted inbound fields with NULL; PostgreSQL rejected the batch with SQLSTATE `23502`.
- **Fix deployed:** inbound rows now explicitly set `input_tokens: 0` and `output_tokens: 0`; assistant rows retain actual provider token counts.
- **Agent service:** ACTIVE version 22. It returns a clear `message_save_failed` result for future persistence errors.
- **Estimated cost:** Gemini 3.5 Flash-Lite uses the published Google Gemini Developer API Standard paid-tier rates of $0.30 / 1M input tokens and $2.50 / 1M output tokens. Values are estimates; free-tier use may cost less. Other models without a current verified rate are unestimated. Source: https://ai.google.dev/gemini-api/docs/pricing
- **Usage UI:** includes estimated monthly cost and per-provider cost where known, plus a disclaimer. No monthly plan caps are enabled.


### Usage reliability addition — Edge Function version 22
- Successful provider usage is recorded before attempting to persist chat history, so provider usage is still metered if a later history insert fails.
- Provider/key/model failures are logged as `agent_message_failed` events; the owner/admin monthly summary distinguishes successful replies from failed attempts and total requests. Failed attempts do not receive invented token counts or costs.
