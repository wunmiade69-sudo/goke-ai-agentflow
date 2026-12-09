# Deployed Supabase services

The hosted Supabase project `wfspgiuhyiopuduylrpf` currently has these active functions:

- `agentflow-agent-chat`, version 22
- `flutterwave-billing`, version 8
- `flutterwave-webhook`, version 8

Function URLs use:

`https://wfspgiuhyiopuduylrpf.supabase.co/functions/v1/<function-name>`

The local website source package intentionally excludes a deployable copy of `agentflow-agent-chat` so an older snapshot cannot accidentally replace the live service. Export the active function source from Supabase before maintaining it in a separate source repository.

The `agentflow-agent-chat` function validates the signed-in user and active organization membership, enforces subscription status before normal AI messages, and routes approval decisions through the protected owner/admin review action. Its health action performs real API-key checks for OpenAI, Anthropic and Google AI and returns provider model IDs. Google AI keys are sent through the `x-goog-api-key` request header. The chat path automatically maps a legacy `gemini-2.5-flash` selection to `gemini-3.5-flash-lite`. Provider failures are returned as structured JSON at HTTP 200 so the currently deployed preview can render the actual provider error; the payload includes `ok`/error details for the client. The owner/admin-only `usage_summary` action returns monthly request, failed-attempt, input/output token and estimated-cost totals from `usage_events`. Gemini 3.5 Flash-Lite estimates use the published Gemini Developer API Standard paid-tier rates; models without a verified price entry are marked unavailable rather than guessed. The chat save path explicitly writes zero token counts for inbound messages to avoid a PostgREST batched-insert NULL constraint failure.

Provider API keys and Flutterwave secrets must remain in Supabase Function Secrets. Never expose them in browser code, local storage, `VITE_` variables or public source control.

## Website source status

The Phase 1 frontend with detailed provider connection states, live model catalogue and automatic connection rechecks is already deployed to Vercel. The additional Gemini error-display and monthly usage overview changes in the 9 December upgrade package still require a GitHub push to the connected production branch before they appear on the production website.
