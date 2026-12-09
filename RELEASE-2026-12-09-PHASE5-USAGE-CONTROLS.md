# 9 December 2026 — Phase 5: configurable usage allowances and safe enforcement

## Live Supabase changes

- `agentflow-agent-chat` is ACTIVE version 25.
- Added per-plan monthly request, token and estimated-spend allowance settings for Starter, Growth and Business.
- Added owner/admin per-business overrides. A business can lower its effective caps, but cannot exceed the plan defaults.
- Added monthly usage reservations so concurrent requests are checked before a provider call.
- Added finalization of successful and failed requests with actual token counts and estimated cost where provider pricing is known.
- Added in-app threshold alerts with acknowledgement state.
- Added three enforcement modes: `off`, `warn`, and `block`.
- Platform plan-default controls are limited to the bootstrapped platform administrator.

## Safe defaults

Starter, Growth and Business all currently have:

- No monthly request cap.
- No monthly token cap.
- No estimated-spend cap.
- Enforcement mode `off`.
- Warning thresholds at 50%, 80%, 90% and 100% (these do not have an effect until a corresponding allowance is set).

No plan price, discount or billing setting was changed. Current plan prices remain Starter $8/month, Growth $18/month and Business $48/month.

## How enforcement works

1. The Edge Function estimates a conservative preflight token requirement and known provider cost.
2. It asks the server-side reservation function to lock the organization's billing period and check usage plus in-flight reservations.
3. When `block` mode is enabled, a request that would exceed a configured limit is rejected before an AI provider is called.
4. When `warn` mode is enabled, alerts are generated but requests continue.
5. When `off` mode is enabled, requests continue; in-app alerts are still available when an allowance exists and alerts are enabled.
6. After the provider responds, the reservation is finalized using actual input/output token counts and a cost estimate only for models with a maintained price entry.
7. If a spend cap is active in `block` mode but the selected model has no verified price entry, the request fails closed before the provider is called. Unknown prices are never treated as zero.

The token preflight estimate deliberately errs on the conservative side. It can reserve more tokens than the provider eventually bills, to reduce the chance of exceeding a hard cap.

## In-app management

- Business owners/admins can configure a lower organization budget, warning thresholds and the enforcement mode in Plan & billing.
- Platform administrators can set the plan defaults for all three plans.
- Usage alerts appear inside Plan & billing and can be acknowledged by owners/admins.
- Alerts are in-app only in this release; email/SMS/push delivery is not enabled.

## Production migrations

Applied to Supabase project `wfspgiuhyiopuduylrpf`:

- `20261209034726_agentflow_configurable_usage_allowances_and_safe_enforcement`
- `20261209034750_agentflow_finalize_usage_plan_lookup_fix`
- `20261209035302_agentflow_post_finalize_alerts_respect_business_overrides`
- `20261209035627_agentflow_service_role_only_usage_accounting_policies`

The live Edge Function source is maintained in Supabase and is not copied into this website source archive. Keep the active version 25 function as the source of truth; do not deploy an older snapshot over it.

## Verification

- Normal reserve/finalize transaction passed; test transaction rolled back.
- Temporary one-request hard limit rejected a request before provider call; test transaction rolled back.
- Business-specific token budget warning was emitted by finalization; test transaction rolled back.
- Verified Starter/Growth/Business still have all limits `NULL` and enforcement `off`.
- TypeScript/JSX check passed using local ambient dependency stubs.
- A full npm/Vite production build was not verified in this environment because npm registry access failed (`EAI_AGAIN`). Run `npm install && npm run build` after extracting this package.

## Supabase advisory notes

- RLS is enabled on `usage_periods` and `usage_reservations` with no client policies intentionally: they are server-only accounting/reservation tables and all client access is denied.
- The Supabase security advisor also reports leaked-password protection disabled. This is an existing Auth setting, not caused by Phase 5; enable it in Supabase Auth security settings before launch.

See `tests/phase-5-usage-controls-qa.md` for the remaining authenticated production and non-production checks.
