# Deployed Supabase services

The hosted Supabase project `wfspgiuhyiopuduylrpf` currently has these active functions:

- `agentflow-agent-chat`, version 13
- `flutterwave-billing`, version 8
- `flutterwave-webhook`, version 8

Function URLs use:

`https://wfspgiuhyiopuduylrpf.supabase.co/functions/v1/<function-name>`

The local website source package intentionally excludes a deployable copy of `agentflow-agent-chat` so an older snapshot cannot accidentally replace the live service. Export the active function source from Supabase before maintaining it in a separate source repository.

The `agentflow-agent-chat` function validates the signed-in user and active organization membership, enforces subscription status before normal AI messages, and routes approval decisions through the protected owner/admin review action. Its health action performs real API-key checks for OpenAI, Anthropic and Google AI. It also returns the provider's available model IDs when the provider catalogue request succeeds. Google AI keys are sent through the `x-goog-api-key` request header.

Provider API keys and Flutterwave secrets must remain in Supabase Function Secrets. Never expose them in browser code, local storage, `VITE_` variables or public source control.

## Website source status

The frontend source in this package contains detailed provider connection states, a live model selector in the agent editor, and connection rechecks on page load and when the browser tab becomes active. These frontend changes still need a Vercel deployment before they appear on the production website.
