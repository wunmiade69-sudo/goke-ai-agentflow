# Deployed Supabase services

The hosted Supabase project `wfspgiuhyiopuduylrpf` currently has these active functions:

- `agentflow-agent-chat`, version 25
- `flutterwave-billing`, version 8
- `flutterwave-webhook`, version 8

Function URLs use:

`https://wfspgiuhyiopuduylrpf.supabase.co/functions/v1/<function-name>`

The `agentflow-agent-chat` function validates the signed-in user and active organization membership, enforces subscription status before normal AI messages, and routes approval decisions through the protected owner/admin review action. Its health action performs real API-key checks for OpenAI, Anthropic and Google AI and returns provider model IDs. Google AI keys are sent through the `x-goog-api-key` request header. The chat path maps a legacy `gemini-2.5-flash` selection to `gemini-3.5-flash-lite`. Provider failures are returned as structured JSON at HTTP 200 so the current preview can render provider errors. The owner/admin-only `usage_summary` action returns billing-period request, failed-attempt, input/output token and estimated-cost totals, effective limits, plan allowance settings and in-app usage alerts. Version 24 added plan/business usage policy actions and server-side preflight reservations. Version 25 uses a conservative UTF-8 byte-based token estimate before contacting providers and clamps fallback billing-period dates safely.

Version 23 adds per-agent conversation memory and indexed business-knowledge retrieval. Conversation memory is configurable per agent through `settings.conversation_memory_enabled` and `settings.conversation_memory_turns` (6, 12 or 20 messages). The function loads history only for the validated organization, agent and conversation. Knowledge retrieval uses the `knowledge_sources.search_vector` full-text index and scopes results to shared sources or the selected agent within the current organization.

The chat save path explicitly writes zero token counts for inbound messages to avoid a PostgREST batched-insert NULL constraint failure. Usage events record successful provider requests and failed attempts separately. Gemini 3.5 Flash-Lite, Gemini 3.5 Flash and OpenAI GPT-4.1-mini have cost estimates in the live service; unsupported model prices are not guessed. The usage reservation/finalization functions write the central usage ledger.

## Deployed schema and scheduled automation

- Migration `20261209030627_agentflow_smarter_agents_and_automation`
- Migration `20261209030827_agentflow_automation_timezone_safe_recurrence`
- Migration `20261209031349_agentflow_sync_automation_run_approval_status`
- Private Storage bucket: `agentflow-knowledge` (10 MB maximum per object)
- Scheduled database job: `agentflow-automation-runner` (`* * * * *`)
- Runner function: `private.process_due_automation_rules()`
- Rules and run history: `public.automation_rules`, `public.automation_runs`

Scheduled workflows create pending `create_follow_up` approval requests only. The existing `private.review_and_execute_agent_approval` procedure remains the only route that creates the actual follow-up task after an active owner/admin approves it. The scheduler confirms the agent is active and the follow-up tool is enabled with `approval_required=true` before it creates a request. Recurrence uses the workflow timezone to preserve the configured local wall-clock time across daylight-saving changes. The `tool_approvals` status trigger updates the corresponding run to `executed`, `rejected`, `expired` or `failed` when the approval is resolved.

## Security notes

- Provider API keys and Flutterwave secrets must remain in Supabase Function Secrets. Never expose them in browser code, local storage, `VITE_` variables or public source control.
- Document files are stored in a private bucket and keyed by organization ID in the object path. Owner/admin roles can upload/delete; members can read files belonging to their organization.
- Automation rules are owner/admin managed. Run history is visible only to members of the owning organization.
- AI-created customer and follow-up actions remain approval-gated.

## Website source status

The latest frontend source includes the Phase 3 and Phase 4 screens, agent configuration controls, private document upload, and workflow management. This frontend source package still needs a successful dependency install and `npm run build`, followed by a GitHub push to the connected production branch (or a direct Vercel source deployment) before the new screens appear on the production website. The locally attempted npm install timed out because the package registry did not respond; no frontend production deployment is claimed for this release package.

The scheduled automation runner was verified with successful Cron executions. A transactional end-to-end check confirmed that a due rule produces an approval, and the existing owner/admin approval RPC creates the task and the automation-run status trigger records the final outcome. Test rows were rolled back; no sample task or approval was left in the organization.


## Phase 5 — configurable usage allowances

- Migration `20261209034726_agentflow_configurable_usage_allowances_and_safe_enforcement`
- Migration `20261209034750_agentflow_finalize_usage_plan_lookup_fix`
- Migration `20261209035302_agentflow_post_finalize_alerts_respect_business_overrides`
- Migration `20261209035627_agentflow_service_role_only_usage_accounting_policies`
- Tables: `public.plan_usage_allowances`, `public.organization_usage_policies`, `public.usage_periods`, `public.usage_reservations`, `public.usage_alerts`
- Server-side functions: `public.reserve_ai_usage(...)`, `public.finalize_ai_usage(...)`
- The three plan defaults currently have NULL request/token/spend caps and enforcement mode `off`. Prices are unchanged.
- Business owners/admins can set lower per-business limits and configure in-app alert thresholds. Platform plan defaults are restricted to the platform administrator.
- Reservation checks run before the AI provider request. When hard blocking is enabled, a request projected to exceed an active allowance does not reach the provider.
- Failed provider attempts count as requests; successful replies count actual input/output tokens. Cost estimates are only stored where a model price is maintained.
- Usage alerts are displayed in Plan & billing. Email/SMS/push delivery is not enabled in this phase.

The service-role-only usage period/reservation tables intentionally have RLS enabled and no client policies. This denies direct client access; Edge Functions use the server-side service role to reserve and finalize usage. The Supabase advisor also reports Auth leaked-password protection disabled; that existing Auth setting should be enabled before public launch.
