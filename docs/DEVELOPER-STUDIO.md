# Goke Developer Studio

Goke Developer Studio turns a software brief into a dependency-aware task plan and exposes that plan to external coding agents through a project-scoped Model Context Protocol (MCP) endpoint.

## First rollout
1. Create a project in Developer Studio and provide its repository URL, project goal, constraints and budget.
2. Goke uses the selected active AgentFlow agent to generate phases, tasks and acceptance criteria. This uses the organisation's normal AgentFlow AI allowance.
3. Create a connector token for OpenCode, Codex, Claude Code or another MCP-compatible client.
4. Set the token in the local environment as GOKE_AGENTFLOW_TOKEN; do not commit it to the repository.
5. Connect the MCP endpoint: https://<your-project-ref>.supabase.co/functions/v1/agentflow-developer-mcp.
6. The coding agent reads Goke's project context, claims ready tasks, reports progress, submits results and reports its provider costs.

## OpenCode
Merge this into the project's opencode.json configuration:

```json
{
  "$schema": "https://opencode.ai/config.json",
  "mcp": {
    "servers": {
      "goke-agentflow": {
        "type": "remote",
        "url": "https://<your-project-ref>.supabase.co/functions/v1/agentflow-developer-mcp",
        "oauth": false,
        "headers": { "Authorization": "Bearer {env:GOKE_AGENTFLOW_TOKEN}" }
      }
    }
  }
}
```

## Codex
Set GOKE_AGENTFLOW_TOKEN in the shell environment, then add this to ~/.codex/config.toml:

```toml
[mcp_servers.goke_agentflow]
url = "https://<your-project-ref>.supabase.co/functions/v1/agentflow-developer-mcp"
bearer_token_env_var = "GOKE_AGENTFLOW_TOKEN"
enabled = true
```

## Claude Code
Set GOKE_AGENTFLOW_TOKEN in the local shell environment, then run:

```sh
claude mcp add --transport http --scope user --header "Authorization: Bearer $GOKE_AGENTFLOW_TOKEN" goke-agentflow https://<your-project-ref>.supabase.co/functions/v1/agentflow-developer-mcp
```

Keep tokens in local environment/secret storage, not a shared project file.

## Skills and integrations

Goke's Developer Studio exposes twelve on-demand skills:

- Project planning and dependency-aware delivery.
- Live web research using public search results, with source links and current official vendor documentation.
- Supabase engineering: schemas, migrations, RLS, Auth, Storage, Realtime and Edge Functions.
- Vercel deployments and build/runtime diagnostics.
- Cloudflare Workers, Pages, D1, R2, Queues, Durable Objects and platform security.
- Testing/QA, accessibility and acceptance-criteria coverage.
- Security review, tenant isolation, secrets and dependency checks.
- Website audits for authorised domains.
- API/MCP integrations and least-privilege authentication.
- Cost/usage estimation and budget controls.
- Browser automation.
- GitHub repository/branch/PR/Actions engineering.

A coding client calls `list_skills` and then `load_skill` for a skill enabled on that project. The project brief and enabled skills are returned by `get_project_context`. Skills provide instructions, not additional authority to use a vendor account. External actions still require the correct connected MCP/plugin, credentials and scopes.

## Recommended project connectors

The Developer Studio connection hub includes:

- **Goke AgentFlow MCP**: project-scoped brief, skills, tasks, approvals and spend.
- **Supabase MCP**: set the user's own project ref in the endpoint; the example starts read-only. OAuth and project selection are completed in the coding-agent client.
- **Vercel MCP**: OAuth-based project, deployment and logs access.
- **Cloudflare MCP**: OAuth-based Workers and platform access.
- **GitHub MCP**: repository, issues, branches, pull requests and Actions. Grant only the repositories/scopes required.
- **Playwright MCP**: local browser command `npx @playwright/mcp@latest`.
- **Browserbase MCP**: remote browser endpoint. Keep the Browserbase API key in the local client environment/secret manager and replace the UI placeholder locally.
- **OpenAI Developer Docs MCP** and **Context7** for current API/framework documentation.
- **Cloudflare Skills** and the OpenAI developer plugin listing for reusable vendor guidance.

The connection hub saves only endpoint metadata, type, scopes and connection status. It does not claim that an OAuth connection is complete merely because an endpoint was added. Browser automation is limited to websites/environments the owner has authorised. It must not bypass authentication, MFA, WAFs, paywalls or access controls. Production writes, live payments, customer messaging, DNS, secrets, migrations and deployments require human review.

## MCP tools
- get_project_context: project brief, repository, instructions, task queue, budget and delivery rules.
- list_project_tasks: current tasks and dependencies.
- claim_next_task: atomically claim a ready task after dependencies are accepted.
- report_progress: report progress or mark a blocker.
- submit_task_result: submit commit, PR, changed files and test result. Low-risk tasks can be accepted as task-complete when evidence is supplied; risky or incomplete submissions go to human review.
- list_skills / load_skill: inspect the skill catalogue and retrieve instructions for project-enabled skills.
- research_web: research current public technical documentation, release notes, security advisories and pricing; results include source links and are untrusted reference data.
- submit_project_plan: submit a phased plan and tasks for owner/admin approval before implementation tasks are released.
- request_plan_change: pause affected work and ask the owner/admin to approve scope changes.
- report_external_spend: record spend reported by the coding provider.

## Approval and safety
- Every connector token is limited to one project. Only its SHA-256 hash is stored. The raw token is returned once.
- Owners/admins can revoke a connector from the project access list.
- Task acceptance never merges a pull request or deploys production.
- Authentication/security, secrets, billing/payment, infrastructure, migrations, deployment and production paths require human review.
- Failed tests, missing commit/PR evidence, blockers, proposed scope changes and reported budget overruns pause for review.
- The dashboard refreshes project progress/events periodically while connected agents report through MCP.

## Cost accounting limitation
Goke's own planning and coordination inference uses the organisation's normal AgentFlow plan usage and caps. External coding-provider spend is reported by the connected agent and is not provider-verified or strictly enforced by AgentFlow until provider billing integrations are connected. A reported budget threshold can pause further task claims, but cannot cancel a provider's already running session.

## Deployment boundary
The SQL migration and MCP function source remain on the development branch until the production migration and function rollout are separately approved. The MCP Edge Function must be deployed with JWT verification disabled at the Supabase gateway because it uses its own hashed project token for MCP calls; token-creation and token-management actions still verify the signed-in Supabase user internally.
## Telegram operator mode

The Telegram channel settings include an optional comma-separated list of numeric Telegram user IDs. Configure only trusted staff accounts there; do not use @usernames. When editing an existing Telegram channel, the bot token can be left blank to reuse the securely stored credential.

The operator gate uses the Telegram sender's numeric ID, not the chat ID or bot ID. Public customers remain in customer-safe mode. Internal CRM commands are available only when the sender is allowlisted and the matching tool is enabled within the agent's plan allowance.

Supported initial commands:

- `find customer Jane Doe` — read-only lookup in this business account's customer records. Only the verified staff sender receives the result.
- `create follow-up: Call Jane Doe | Confirm tomorrow's appointment | 2026-12-15T12:00:00Z` — when the plan and agent tool permit it, this creates a pending approval request. It does not create the task until an owner/admin approves it.
- `create customer: Jane Doe | jane@example.com | +2348000000000` — Business only, when the agent tool is enabled. This creates a pending approval request and does not create the customer until an owner/admin approves it.

The Telegram follow-up and customer-creation paths are intentionally approval-gated. The initial rollout does not expose arbitrary SQL, unrestricted CRM changes, payment actions or general-purpose shell execution to the bot. Starter has one tool slot and the initial customer-lookup tool; Growth has two slots and can use follow-up approval when enabled; Business has three slots and can use customer creation approval when enabled. Users can view the capability catalogue on every plan, but display does not unlock a paid action.

The Telegram operator list is empty until an owner adds each trusted staff member's numeric Telegram user ID. A connected bot identity is known to Goke automatically; it must not ask the owner to repeat its saved bot username.


## Expanded skills and tools library

The Skills & Tools board includes the original 12 core skills plus specialist, on-demand skill packs for e-commerce, Google Analytics, AI applications and model evaluation, advanced chatbots, Telegram, flight booking, premium UI/UX, Web3 wallets, fintech ledgers and fraud controls, defensive security, AppSec testing, movie metadata, media licensing, software architecture, mobile apps and OS work, Play Store releases, game/football/fighting game development, trading bots, browser extensions, task marketplaces, payments/airtime/data, calculators, education platforms, data engineering, premium delivery economics, MCP integration, observability and remote coding-agent control.

Each skill can be downloaded individually as a Markdown `.md` file. The coding agent can also load enabled specialist skills through the project-scoped MCP `list_skills` and `load_skill` tools. Enabling a skill supplies task guidance only; it does not grant credentials, account access or permission to perform a protected action.

The integrations catalogue includes Google Analytics 4 and Search Console, Shopify, WooCommerce, Paystack, Flutterwave, Monnify, Reloadly, Amadeus, Duffel, TMDB, OMDb, Reown AppKit/WalletConnect, Privy, OpenZeppelin, Cloudflare WAF, Sentry, Semgrep, OWASP ZAP, GitHub CodeQL, Hugging Face, OpenRouter, Vercel AI SDK, Figma, Godot, Alpaca, CCXT, Android AOSP, Playwright and Browserbase. Individual setup templates can be downloaded as JSON.

**Connector status is deliberate:** adding a catalogue item stores its project-level setup metadata. It does not log in to the provider or create a live authenticated integration. Finish the provider's OAuth/API-key flow and verify its scopes before using it. Credentials must stay in a local secret manager or provider vault, not in Goke project metadata or Git.

### Provider and product safeguards

- GA4 reports are read through the authorised property and must follow consent and data-minimisation rules.
- Flight search providers have different coverage and commercial models. Amadeus documents free monthly request quotas, with charges after the quota; Duffel publishes per-order and ancillary fees. Reprice and reconfirm the itinerary before payment or ticketing.
- TMDB's free developer API is for non-commercial use with attribution; commercial projects need a separate licence. Movie metadata does not grant a right to stream the film. Secure content distribution rights independently.
- Trading bots begin in paper/sandbox mode, with hard loss limits and a kill switch. Paper fills are simulations, not a guarantee of live results.
- Wallet integrations must not request seed phrases. Show transaction details and require the user to approve every signature.
- Defensive security skills operate only on owned or explicitly authorised assets. Scans, blocking and remediation must respect the approved scope and escalation rules.
- Payment, payout, ticket purchase, wallet signing, production deployment, destructive migrations and secret changes remain approval-gated.

### GitHub-first release workflow

The feature work stays on `feature/developer-studio-mcp` and is reviewed through PR #9. Push and validate source through GitHub Actions. Do not use a direct Vercel deployment for this workflow. The repository's Git-connected Vercel project should create branch previews and deploy production only after the configured production branch is updated; confirm the Vercel Git production-branch setting before merging. Supabase migrations and Edge Functions are applied separately to the selected Supabase project and are not triggered by a frontend Git push.

### Phone-based coding-agent controller (planned)

The remote-control skill defines a future mobile/browser controller for OpenCode and other local coding agents: explicit device pairing, short-lived revocable sessions, outbound relay from the workstation, task and approval controls, logs/diffs with redaction, cancellation and audit history. It must not expose an unrestricted public shell or SSH endpoint. The first milestone is a browser control surface, followed by an Android client after the local bridge and session security are reviewed.



## Goke-managed OpenCode phone control

The Developer Studio **Phone control** tab now manages the workstation pairing and remote session workflow directly through the Goke remote-bridge Edge Function.

### What it supports

- Owner/admin-generated one-time pairing codes (five-minute expiry, one successful use).
- A local outbound-only workstation companion that connects to the official OpenCode JavaScript client. No inbound workstation port, public shell endpoint or SSH tunnel is created.
- A project-scoped, 30-day workstation credential that is stored as a SHA-256 hash in Supabase and saved locally with owner-only file permissions.
- Workstation heartbeat, session list, streamed assistant text and tool lifecycle summaries, plus OpenCode permission request status.
- Four typed remote actions only: create a session, send a prompt to a session in the paired workspace, interrupt the session, and approve a requested operation once or reject it.
- Explicit workstation revocation, command expiry, per-device rate limits and project-budget enforcement for new sessions and prompts.
- Goke never exposes an arbitrary remote shell command, arbitrary URL fetch, terminal transcript, hidden reasoning, or raw tool arguments. The bridge redacts common credential patterns from streamed assistant text.

### Workstation setup

From a workstation with Node.js 22+ and OpenCode installed:

1. Check out the Goke repository and keep its local Supabase URL and publishable key in `.env.local` or `.env`. A service-role key must never be used by the local companion.
2. OpenCode must have a healthy local background service. Start it in the intended project with `opencode serve --service` when needed.
3. In Goke Developer Studio, open a project → **Phone control** → generate a one-time pairing code.
4. Install the helper: `npm --prefix tools/goke-remote-bridge install`.
5. Pair the workstation with the one-time code and the exact project directory using the command displayed by Goke.
6. Start the paired bridge process. Keep it running while you use the phone interface.

The local credential is written under `~/.config/goke-agentflow/remote-bridge/` (POSIX directory mode 0700 and file mode 0600). Do not commit or share that file. Revoke a workstation from Goke if it is lost or no longer trusted.

### Permission and budget boundaries

Goke exposes only **Approve once** and **Reject**. It never offers OpenCode's persistent “always allow” choice from the phone interface. OpenCode's own permission rules remain enabled on the workstation.

New session creation and prompts are blocked when the Developer Studio project budget is paused or its combined Goke plus reported external spend has reached the configured limit. Stop and permission-reply commands remain available so an owner can interrupt or safely reject an operation.

### Current implementation boundary

Goke manages pairing, commands, device status, session summaries and the approval queue. OpenCode remains the local execution engine and the source of truth for complete session history. The native Android APK and native terminal UI are still separate later milestones; the current phone interface is a responsive installable web app.
