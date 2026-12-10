# Goke AI AgentFlow — complete project source

This archive contains the tracked project source at the \`fix/web-browsing-intent-detection\` branch, including the latest AgentFlow visual refresh, chat browsing controls, Supabase Edge Function source, reusable modules, migration files present in the repository, and deployment documentation.

## Included

- React 19 + TypeScript + Vite frontend (\`src/\`, \`public/\`, \`index.html\`).
- Global AgentFlow UI system and responsive visual refresh (\`src/index.css\`).
- Agent chat browsing indicators, clear access errors, message retention, retry controls and resumable test conversations (\`src/App.tsx\`).
- Scrollable mobile hamburger navigation and subscription-based model access: Starter Gemini, Growth Gemini + OpenAI, Business Gemini + OpenAI + Claude.
- Optional OpenRouter free-model fallback for eligible text-only requests; configure \`OPENROUTER_API_KEY\` as a Supabase Function Secret.
- Supabase Edge Functions:
  - \`agentflow-agent-chat\`
  - \`agentflow-channel-gateway\`
  - \`flutterwave-billing\`
  - \`flutterwave-webhook\`
- Supporting channel and conversation-style modules in \`reference-modules/\`.
- Supabase configuration and the migration SQL files present in this repository.
- Source manifest, release notes, QA notes and this deployment guide.

## Latest source and build

- Source branch: \`fix/web-browsing-intent-detection\`
- Latest source revision is recorded in \`SOURCE-REVISION.txt\` in the generated source archive.
- GitHub pull request: https://github.com/wunmiade69-sudo/goke-ai-agentflow/pull/4
- Vercel preview: Latest preview URL is linked from PR #4 and the deployment guide.
- The Vercel preview build for this revision reached \`READY\` and its GitHub Vercel status is \`success\`.
- This verifies the TypeScript/Vite build. It does not verify external provider, channel webhook or live browsing behaviour.

## Run locally

Requirements: Node.js 20.19+ or 22.12+, and npm.

\`\`\`bash
npm install
cp .env.example .env.local
npm run dev
\`\`\`

Set the public Supabase values in \`.env.local\`:

- \`VITE_SUPABASE_URL\`
- \`VITE_SUPABASE_PUBLISHABLE_KEY\`

The app also accepts the legacy \`VITE_SUPABASE_ANON_KEY\` alias. Only the public browser key belongs in Vite variables. Never expose service-role or provider secrets in frontend source, \`VITE_\` variables, local storage or browser bundles.

To produce the static production build:

\`\`\`bash
npm run build
npm run preview
\`\`\`

## Trial allowance

The source includes \`supabase/migrations/202612100001_reduce_trial_credit_to_two_usd.sql\` to reduce the introductory AI trial from $3 to $2. It has not been applied to production. Reconcile the production migration history and obtain separate approval before applying it.

## Existing Supabase project

- Project ref: \`wfspgiuhyiopuduylrpf\`
- Project URL: \`https://wfspgiuhyiopuduylrpf.supabase.co\`
- Vercel project: \`agentflow-source-fixed\`
- Production app domain: \`https://agentflow-paxibot.vercel.app\`

### Important backend rollout boundary

The active production Supabase \`agentflow-agent-chat\` function was last observed at version 32. That deployed version does **not** contain the web-search implementation in this source branch. The source branch includes the updated Google Search grounding path, correct search-intent detection, and a clear \`web_browsing_disabled\` response. These changes only become active after the Edge Function is separately deployed.

The production \`Àdmin support\` agent was last observed with web browsing set to \`off\`. After the updated function has been deployed, an owner/admin must edit the agent and set Internet Access to **When asked**. Do not enable browsing before the updated backend is live.

### Deploy the changed Edge Functions

Use the Supabase CLI and the intended Supabase project. First configure the required function secrets through Supabase Function Secrets. The source uses these names where applicable:

- AI providers: \`GOOGLE_AI_API_KEY\` (the function also recognises \`GOOGLE_API_KEY\` and \`GEMINI_API_KEY\`), \`OPENAI_API_KEY\`, \`ANTHROPIC_API_KEY\`.
- Supabase server access: \`SUPABASE_URL\`, \`SUPABASE_SERVICE_ROLE_KEY\`, and \`SUPABASE_SECRET_KEYS\` where configured by the existing project.
- Channel/X OAuth: \`X_CLIENT_ID\`, \`X_CLIENT_SECRET\`, \`X_REDIRECT_URI\`, \`AGENTFLOW_APP_URL\`.

Then deploy the changed functions:

\`\`\`bash
supabase login
supabase link --project-ref wfspgiuhyiopuduylrpf
supabase functions deploy agentflow-agent-chat --project-ref wfspgiuhyiopuduylrpf --no-verify-jwt
supabase functions deploy agentflow-channel-gateway --project-ref wfspgiuhyiopuduylrpf --no-verify-jwt
\`\`\`

The hosted functions currently use \`verify_jwt=false\` and enforce their own application authentication/authorization. Preserve that configuration only after verifying the function-level checks in this source. Do not deploy billing/webhook functions just because they are in the bundle; they are unchanged by this visual/chat task.

### Database migration warning

The production migration registry lists 22 applied migrations, but this repository does not contain the exact SQL source for all 22. The inventory is in \`supabase/migrations/PRODUCTION-APPLIED-MIGRATIONS.md\`. Some similarly named earlier SQL files are not confirmed byte-for-byte matches for the production registry entries.

**Do not run \`supabase db push\` or replay the included migrations blindly against production.** Recover and reconcile the missing migration SQL first. For the existing production project, this visual update does not require a new database migration; the current schema already contains the agent settings, channels and conversation fields used by the UI.

## Frontend release

The current work is in PR #4 and has not been merged to \`main\`. Once separately approved, merging the PR into \`main\` will trigger the Vercel Git integration. Alternatively, build the frontend locally and deploy the generated \`dist/\` directory to the linked Vercel project after configuring its environment variables.

## Production safety

This source export does not itself deploy anything, change production settings, migrate the database, or enable browsing. Production deployment requires a separate approval. The source ZIP intentionally excludes \`.git\`, \`node_modules\`, local \`.env\` files and untracked secrets.
