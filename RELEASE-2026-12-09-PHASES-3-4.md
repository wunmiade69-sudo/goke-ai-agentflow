# Goke AI AgentFlow — Phases 3 and 4

## What changed

### Phase 3 — Smarter agents
- Agent owners/admins can control whether recent conversation context is used and select a 6, 12 or 20-message memory window.
- Conversation history is fetched only for the same organization, agent and conversation, then passed to the selected AI provider in chronological order.
- Knowledge retrieval now uses Postgres full-text search over the business knowledge index. Results stay scoped to the current organization and either shared sources or the selected agent.
- Owners/admins can configure three explicit tools: read-only customer search, customer creation requiring approval, and follow-up task creation requiring approval.
- PDF, DOCX, TXT, Markdown, CSV and JSON files can be extracted as text in the browser and uploaded to the private `agentflow-knowledge` bucket. The original file is not made public. Each upload is limited to 10 MB and extracted text is capped at 180,000 characters.
- Scanned image-only PDFs are not OCR'd; they show a clear message because OCR is not part of this release.

### Phase 4 — Scheduled business workflows
- Owners/admins can create one-time, daily or weekly follow-up workflows.
- Workflow times are stored as timestamps and recurring schedules preserve local wall-clock time across daylight-saving changes.
- A hosted `pg_cron` job runs once per minute and processes up to 50 due workflows per run.
- The run history follows each approval request through execution, rejection, expiry or failure.
- A workflow creates a pending `create_follow_up` approval request only. It does not send messages or create customer/task records itself.
- The existing `private.review_and_execute_agent_approval` function remains the only way an owner/admin can approve and create the follow-up task.
- The app shows active/paused workflows, next run, recent run history and links to pending approvals.

## Deployed Supabase changes

- Migration `20261209030627_agentflow_smarter_agents_and_automation`
- Migration `20261209030827_agentflow_automation_timezone_safe_recurrence`
- Migration `20261209031349_agentflow_sync_automation_run_approval_status`
- Private bucket: `agentflow-knowledge`
- Cron job: `agentflow-automation-runner` (`* * * * *`)
- Edge Function `agentflow-agent-chat`: version 23 (conversation memory and full-text knowledge retrieval)

## Safety and limitations

- All knowledge and automation rows are organization-scoped with RLS.
- Document objects are in a non-public bucket. Member reads are restricted to their organization; upload and delete require owner/admin role.
- AI actions that create customer or task data are still approval-gated.
- Scheduled runs do not send emails, WhatsApp or Telegram messages. External delivery remains a separate integration phase.
- Memory is per-conversation only. It does not create a cross-customer/global profile or share conversation history across agents.
- Full build and browser QA are not claimed as complete in this source snapshot because the local npm registry connection timed out during dependency installation. Vercel/GitHub deployment must run the full `npm run build` before this frontend package is considered production-published.

## Verification performed

- Confirmed the private Storage bucket is non-public, with a 10 MB object limit and the supported PDF/DOCX/text/CSV/JSON MIME types.
- Confirmed all three organization-scoped automation tables/policies and the active one-minute Cron job.
- Confirmed the last five scheduler executions completed successfully.
- Ran an end-to-end transactional test: a due workflow generated a pending `create_follow_up` approval; approving it through the existing approval RPC created one task and moved the automation run to `executed`. The transaction was rolled back, leaving no test rule, approval or task in the business account.
- Checked the frontend TypeScript/JSX parser: no syntax diagnostics. A full dependency-backed `npm run build` has not yet been completed because the local package registry connection was unavailable.
