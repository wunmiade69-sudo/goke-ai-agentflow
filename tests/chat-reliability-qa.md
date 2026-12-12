# Chat reliability QA — safe continuation fallback

## Scope
Verify that a transient provider failure during a multi-call response can use the configured free text fallback to finish the same answer, without weakening plan allowances or business-action safeguards.

## Automated checks
- `deno test --no-lock --node-modules-dir=none supabase/functions/_shared/provider-fallback.test.ts`
- `deno check --no-lock --node-modules-dir=none supabase/functions/agentflow-agent-chat/index.ts`
- Existing provider-cost, usage-summary, frontend layout, remote-bridge and production-build checks.

## Manual provider scenarios
1. Use a long ordinary conversation on a plan with more than one provider call allowed; force the primary provider to truncate its first response and then return a transient 429/5xx/network failure on continuation. Confirm the free fallback receives the continuation prompt and accumulated assistant context, not the original user message alone.
2. Confirm the answer is joined to the earlier chunk and the final reply is saved once in the same conversation.
3. Confirm provider-call and continuation-call counts include the fallback call and usage is finalized under the actual active provider/model.
4. Confirm web-research requests do not switch to the text-only fallback.
5. Confirm customer lookup, record changes, approvals, messaging, bookings and other business actions do not switch to the text-only fallback.
6. Confirm invalid provider credentials and non-transient errors still surface as errors rather than being hidden by fallback.
7. Confirm Starter, Growth and Business output-token, per-call, per-response, request, concurrency and spending limits remain enforced.
8. Confirm a continuation that reaches the plan call/output ceiling is clearly marked as limited and does not silently claim the answer is complete.

## Deployment boundary
Preview only. Do not deploy the Edge Function to production or change Supabase migrations as part of this feature.
