# Source and production recovery status

**Last verified:** 11 December 2026

## Repository access and source

The private GitHub repository is currently accessible through the connected GitHub integration:

- Repository: `wunmiade69-sudo/goke-ai-agentflow`
- Main branch currently includes the merge of Phase 6 X Community Engagement (PR #20).
- A new responsive-layout/Phase 1–6 closure branch is being developed separately so the fix can be reviewed and previewed before release.

The current repository contains the React 19 + TypeScript + Vite frontend, active Edge Function source files, channel clients, developer tooling, migrations retained in Git, QA documents and workflows.

## Production facts verified

Supabase project `wfspgiuhyiopuduylrpf` was reachable and reported 29 applied migrations. Active functions were:

- `agentflow-agent-chat` v40
- `agentflow-channel-gateway` v16
- `agentflow-community-operations` v2
- `agentflow-developer-mcp` v2
- `agentflow-remote-bridge` v1
- `flutterwave-billing` v11
- `flutterwave-webhook` v8

The live plan allowances are finite with hard-block enforcement. The current Phase 6 X migration is present in GitHub main but is not in the production migration registry.

## Remaining source/database reconciliation

The production migration history is ahead of the retained migration files for several earlier billing, usage-control and channel migrations. Similar filenames or earlier archived SQL are not assumed byte-for-byte identical to the SQL already applied in production.

Use the migration inventory to identify which production versions have source files and which need exact recovery. Never replay an already-applied migration or use the current partial migration directory as a database reset/rebuild source.

## Secrets and user data

Production secrets and customer records are intentionally not copied into source archives or generated source bundles. Keep provider keys, OAuth secrets, bot tokens, service-role keys and customer records in their existing secret-managed services.
