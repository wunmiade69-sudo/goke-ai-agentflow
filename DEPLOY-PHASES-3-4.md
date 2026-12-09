# Deploying Goke AI AgentFlow Phases 3 and 4

## What's already deployed

The Supabase database migrations, private `agentflow-knowledge` bucket, RLS policies, one-minute `pg_cron` runner and `agentflow-agent-chat` Edge Function v23 are already live in project `wfspgiuhyiopuduylrpf`.

Do not re-run the included SQL migrations in the live dashboard. They are included here for source control and repeatable environment setup. The hosted project already records them as applied.

## Publish the website changes

1. Download and extract this archive.
2. Copy/merge its contents into your existing clone of `wunmiade69-sudo/goke-ai-agentflow` (the folder containing `.git`). Keep your existing Vercel and Supabase environment variables.
3. From the repository root, run:

```bash
npm install
npm run build
```

4. Only continue if `npm run build` succeeds. Then run:

```bash
git add package.json src/App.tsx src/index.css supabase/migrations supabase/DEPLOYED-SERVICES.md tests RELEASE-2026-12-09-PHASES-3-4.md DEPLOY-PHASES-3-4.md
git commit -m "Add smarter agents and scheduled workflows"
git push origin main
```

5. Vercel should build the new `main` commit through the existing Git connection. Confirm the deployment reaches **Ready** before testing the site.

## Post-deployment checks

- Open Business knowledge as an owner/admin and upload a text-based PDF or DOCX (up to 10 MB).
- Open an agent's settings, set conversation memory on/off and choose 6, 12 or 20 recent messages.
- Enable the approved follow-up tool for an active agent.
- Create a one-time workflow a few minutes in the future. When it runs, review the approval; the task is created only after approval.
- Check Workflows run history for `awaiting_approval`, then `executed` or `rejected`.

Scanned image-only PDFs are not OCR'd in this release. The upload screen explains that they need OCR before their content can be used.
