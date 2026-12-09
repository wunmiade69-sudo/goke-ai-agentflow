# Source recovery status

## Included

- Saved React/Vite frontend snapshot from the project Phase 5 source archive.
- Four current active Supabase Edge Function source exports (agent chat, channel gateway, Flutterwave billing and Flutterwave webhook).
- Ten archived migration SQL files, with production registry comparison in `supabase/migrations/PRODUCTION-APPLIED-MIGRATIONS.md`.
- Supporting channel client and AI identity/conversation-style modules.
- Historical release notes, configuration and QA documents.

## Not confirmed/recovered

1. **Exact latest frontend source:** Vercel confirms the production app was built from Git commit `60e9ac6f4e18800b9fbc5a3566480a27732d3cbb` (`Billing contrast patch`). The saved frontend snapshot predates or is otherwise not proven to include every change in that commit. GitHub repository `wunmiade69-sudo/goke-ai-agentflow` returned 404 through the current connector, and installed-repository search returned no matching repository.
2. **All migration SQL:** production has 22 migrations registered, but the saved archive preserved only a subset of exact SQL files. See the inventory for precise gaps.
3. **Secrets and production data:** intentionally excluded.

## To recover the exact missing repository files

Authorize the ChatGPT Codex Connector for the private repository, then the current frontend files, original migration directory, lockfile and any other project source can be retrieved from the existing repository:

https://github.com/apps/chatgpt-codex-connector/installations/select_target

Select the account/installation that owns `wunmiade69-sudo/goke-ai-agentflow` and grant the connector access to that repository. This source export did not change the repository, Supabase production project or Vercel deployment.
