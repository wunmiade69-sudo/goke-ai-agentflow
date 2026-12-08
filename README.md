# Goke AI AgentFlow

Goke AI is the product brand; AgentFlow is its multi-tenant AI agent platform for businesses. The current foundation includes user authentication, organization workspaces, owner/admin/member roles, agent configuration, knowledge sources, channel drafts, conversation history, approval records, usage events and subscription/payment data structures.

## Current hosted backend

- Supabase project ref: `wfspgiuhyiopuduylrpf`
- Region: `eu-west-2` (London)
- Project URL: `https://wfspgiuhyiopuduylrpf.supabase.co`
- Edge Function: `agentflow-agent-chat`
- Function URL: `https://wfspgiuhyiopuduylrpf.supabase.co/functions/v1/agentflow-agent-chat`

The database schema and RLS policies have already been applied to this project. The `supabase/migrations` directory contains the foundation migration for version control and repeatable setup on another project. Do not re-run this migration on the already provisioned project without first checking its migration history.

## Run the web app locally

Requirements: Node.js 20.19+ or 22.12+, npm.

```bash
npm install
npm run dev
```

For a production build:

```bash
npm run build
npm run preview
```

The browser app uses only the Supabase publishable key. The key is intentionally public; all exposed data tables have RLS enabled.

## AI provider secrets

Add at least one of these in Supabase Dashboard → Edge Functions → Secrets:

- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`
- `GOOGLE_AI_API_KEY`

Use the Supabase function secrets page:

`https://supabase.com/dashboard/project/wfspgiuhyiopuduylrpf/functions/secrets`

Do not put provider keys in React code, Vite environment variables, GitHub, or this README. Do not paste secret keys into a public chat. The function uses Supabase's server-side admin client only after it verifies the user's authenticated session and active organization membership.

## Deploy the Edge Function

The `agentflow-agent-chat` function is already deployed and active on the hosted project. To deploy the source again using Supabase CLI:

```bash
npx supabase login
npx supabase link --project-ref wfspgiuhyiopuduylrpf
npx supabase functions deploy agentflow-agent-chat --no-verify-jwt
```

The function uses `withSupabase({ auth: 'user' })` to validate a signed-in user. `verify_jwt=false` is required for the modern publishable/secret API-key setup; the function itself performs user authentication and organization membership checks.

## Deploy the frontend

AppDeploy returned `FREE_DEPLOYMENT_WINDOW_EXPIRED` for this account, so this source package has not been published through AppDeploy. You can deploy the Vite app on a supported static host such as Vercel or Netlify:

1. Push this folder to a private GitHub repository.
2. Import the repository into your chosen host.
3. Set the build command to `npm run build` and output directory to `dist`.
4. Deploy and add your production domain to Supabase Auth → URL Configuration (Site URL and Redirect URLs).

The frontend has no secret environment variables: the Supabase URL and publishable key are in `src/lib/supabase.ts`. Keep provider credentials only in Supabase Edge Function Secrets.

## Implemented in this foundation

- Supabase Auth: email/password sign-up and sign-in.
- Multi-tenant workspaces with automatic owner membership and Starter trial record.
- Agent configuration for support, sales, operations and custom roles.
- Model provider selection for OpenAI, Anthropic and Google AI.
- Business knowledge/FAQ records.
- Website, Telegram and WhatsApp channel draft records. They do not show as connected until a real provider handshake is implemented.
- Conversation/message review for persisted agent test chats.
- Approval records with owner/admin review controls.
- Usage-event records and subscription/payment schema.
- Authenticated AI agent test chat through the deployed Supabase Edge Function.
- RLS isolation across all 15 public tables.

## Not yet production-enabled

The following are intentionally not represented as live features yet: website widget delivery, Telegram webhook and bot setup, WhatsApp Cloud API, external action tools, automated execution of approved tool requests, Flutterwave/Stripe subscription collection, document extraction/vector retrieval, team invitations, full admin console, rate limits/quotas and load/security testing. Channel draft creation is not channel connectivity. Payment rows/plans are database structures, not a live billing integration.

AI test chat needs one provider API key added to Edge Function Secrets. Agent test chat only produces text; it does not execute external actions.

## TypeScript build fixes (December 8, 2026)

The source includes fixes for the strict TypeScript errors previously reported:

- Replaced `String.prototype.replaceAll` with a global regular-expression replacement so the code remains compatible with the existing ES2020 TypeScript library target.
- Explicitly typed the `String.replace` callback parameter as `string`.
- Added a local `org`/`session` null guard inside `renderPage()`. The renderer is declared before the component's outer authentication/workspace checks, so it must narrow these values inside its own closure.

The TS/TSX files pass TypeScript's syntax-transpilation check and `tests/tests.json` parses successfully. A full `npm run build` was not confirmed in this environment because `npm install` timed out before dependencies were installed. Run `npm install` and `npm run build` in the deployment environment to verify the complete dependency-aware build.

## Vercel environment variables

The frontend reads Supabase configuration from build-time environment variables. In Vercel, set:

- `VITE_SUPABASE_URL` = `https://wfspgiuhyiopuduylrpf.supabase.co`
- `VITE_SUPABASE_ANON_KEY` = your Supabase `sb_publishable_...` key, or use `VITE_SUPABASE_PUBLISHABLE_KEY` instead.

The source accepts either key variable name. After adding or changing variables, trigger a new deployment so Vite can embed the values into the frontend build. Only use a Supabase publishable/anon key in the frontend; never put a service-role key or AI provider key in a `VITE_` variable.
