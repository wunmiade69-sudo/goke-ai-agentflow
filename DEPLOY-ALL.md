# Deploy Guide — Goke AI AgentFlow

This is the single deployment checklist for the source branch. Read all safety notes before deploying.

## 1. Frontend

\`\`\`bash
npm install
cp .env.example .env.local
\`\`\`

Set \`VITE_SUPABASE_URL\` and \`VITE_SUPABASE_PUBLISHABLE_KEY\` in \`.env.local\`, then:

\`\`\`bash
npm run build
\`\`\`

Deploy the generated \`dist/\` folder to the Vercel project \`agentflow-source-fixed\`, or merge PR #4 into \`main\` after approval so the connected Vercel Git deployment runs automatically.

## 2. Backend

The production \`agentflow-agent-chat\` Edge Function is currently version 32 and lacks the web-search source in this branch. Configure provider secrets in Supabase Function Secrets; do not add them to this repository.

Deploy the changed functions:

\`\`\`bash
supabase login
supabase link --project-ref wfspgiuhyiopuduylrpf
supabase functions deploy agentflow-agent-chat --project-ref wfspgiuhyiopuduylrpf --no-verify-jwt
supabase functions deploy agentflow-channel-gateway --project-ref wfspgiuhyiopuduylrpf --no-verify-jwt
\`\`\`

Use \`GOOGLE_AI_API_KEY\` for Gemini search (the function also recognises \`GOOGLE_API_KEY\` or \`GEMINI_API_KEY\`). Add \`OPENROUTER_API_KEY\` in Supabase Function Secrets only if you want the optional free fallback. The fallback is used only after a transient primary-provider failure when the request has no business tools and does not require web search. Existing provider/channel secrets remain in Supabase Function Secrets. Keep the project's current authentication design: the deployed functions use \`verify_jwt=false\` with application-level checks in the handler; review these checks before changing gateway settings.

After the function is deployed, an owner/admin must edit the intended agent and set Internet Access to **When asked**. The production \`Àdmin support\` agent was last observed with this setting off.

## 3. Database

The production registry shows 22 applied migrations, but the repository contains exact SQL for only a subset. See \`supabase/migrations/PRODUCTION-APPLIED-MIGRATIONS.md\`.

**Do not run \`supabase db push\`, replay the migration folder, or reset production from this archive.** Recover the missing migration source files and reconcile the migration history first. The branch adds \`202612100001_reduce_trial_credit_to_two_usd.sql\`, which changes the default trial credit to $2 and adjusts existing trial rows still at $3. It is not applied. Because the production migration inventory is incomplete, do not apply it until the migration history is reconciled and a separate production change is approved.

## 4. Subscription model access and fallbacks

- Starter: Google Gemini.
- Growth: Google Gemini and OpenAI GPT.
- Business: Google Gemini, OpenAI GPT and Anthropic Claude.
- The Edge Function enforces provider access from the active subscription; hiding a provider in the UI alone is not the security boundary.
- Optional OpenRouter free fallback requires \`OPENROUTER_API_KEY\`. When used, the request text and retained conversation context are sent to OpenRouter and the selected upstream model; enable this only if that data-sharing path is acceptable under your privacy terms. OpenRouter's free models are rate-limited and availability changes. The free fallback is deliberately disabled for web-search requests and agents with enabled business tools so it cannot bypass search permissions, action approvals or tool behaviour.

## 5. Provider/channel setup

Keep AI provider keys, Supabase service-role credentials, Telegram bot tokens, Meta/WhatsApp secrets, X OAuth secrets and Flutterwave secrets in Supabase Function Secrets or the relevant provider console. Never put secrets in \`VITE_\` values or this ZIP.

For channel setup, complete each provider's webhook/OAuth configuration and confirm the channel's actual stored connection state after the backend gateway has been updated.

## 6. Release boundary

This branch currently has a successful Vercel preview build. It has not been merged to \`main\`, and no Supabase production functions or production agent settings have been changed by this source export. Proceed to production only after separate approval and after reviewing the missing migration inventory.
