# AgentFlow web search and channel operations

This document covers the development-branch implementation. Production Edge Functions and provider secrets are not changed by the source-code pull request.

## Configure server-side web search

Search API keys belong in **Supabase Dashboard → Project → Edge Functions → Secrets**. Never place them in Vite variables, browser local storage, source files, chat messages, or Git.

The chat and channel gateways support these external search providers in fallback order:

1. Tavily: one basic search generally consumes one credit. Its free allowance is limited and can stop when exhausted.
2. Exa: can be used as the next provider when its API key and account credits are available.
3. Brave Search: can be used as the final provider when its API key and credit balance are available.

Add one or more of these secrets to enable the matching adapters:

- `TAVILY_API_KEY`
- `EXA_API_KEY`
- `BRAVE_SEARCH_API_KEY`

Gemini agents use native Google Search grounding first, so they do not need one of the external search keys if the existing Google AI key and model support grounding. If Google grounding fails, Gemini can use the configured external search adapters. OpenAI and Claude agents require at least one external search API key.

Free allowances are provider-specific, rate-limited and subject to change. When all configured providers have exhausted quota or are unavailable, AgentFlow reports that live search is unavailable rather than silently giving an ungrounded answer. The existing AI usage reservation is used for model and search estimates. Search and model usage are still subject to plan caps.

## Supported channel setup

### Website chat

1. Configure an HTTPS origin on the Website channel.
2. Copy the generated script in the setup result panel.
3. Add the script before the closing `</body>` tag on that site.
4. Confirm the origin exactly matches the allowed-origin list.
5. Use **Check connection** to confirm the identifier and script configuration, then send a real visitor message to verify inbound delivery.

A Website channel can be configured before the script is installed. The dashboard distinguishes ready-to-embed from proof that the website is already receiving visitors.

### Telegram

1. Create a bot with BotFather and paste its token into AgentFlow.
2. AgentFlow verifies the bot token and registers the webhook using a secret-token header.
3. Use **Check connection** to call Telegram's bot and webhook status APIs.
4. Use **Repair webhook** to re-register a missing or mismatched webhook.
5. Send a message from a real Telegram account to the bot and confirm the conversation appears in the unified inbox.

A local AgentFlow preview chat is not a test of Telegram's external webhook.

### WhatsApp Cloud API

1. Provide a Meta access token, App Secret, Phone Number ID and WhatsApp Business Account ID.
2. AgentFlow validates the phone-number credentials and subscribes the WABA app.
3. Copy the callback URL and verify token shown in the channel setup result.
4. In Meta for Developers, configure the WhatsApp webhook callback, enter the verify token and subscribe to the `messages` field.
5. Use **Check connection** after Meta completes webhook verification. Then send a real WhatsApp message to the connected number.

WhatsApp requires a plan that includes the integration. The channel remains pending until Meta verifies the webhook.

### X

1. Configure the X developer application and OAuth callback.
2. Store `X_CLIENT_ID` and `X_REDIRECT_URI` as Supabase Edge Function secrets. The OAuth redirect must match the X developer application.
3. Start **Connect with X** and authorize the account.
4. Use **Check connection** to verify the X account token and **Sync mentions** to fetch mentions.
5. X mention handling is currently an explicit-mention workflow and relies on synchronization; it is not a real-time streaming webhook.

## Provider keys for channel agents

The channel gateway uses the agent's selected AI provider, subject to the plan entitlement:

- Starter: Google Gemini.
- Growth: Google Gemini or OpenAI.
- Business: Google Gemini, OpenAI or Claude.

Set the provider keys as Supabase Edge Function secrets:

- `GOOGLE_AI_API_KEY` (or the supported Google key aliases already used by the app)
- `OPENAI_API_KEY`
- `ANTHROPIC_API_KEY`

Only channel models with a known AgentFlow token-rate estimate are enabled for metered channel execution. Unsupported or unpriced model IDs are stopped before the provider request so that the hard spending cap is not bypassed.

## Validate end-to-end

A successful frontend build only confirms that the UI compiles. Before calling a provider connection complete, verify all of the following in the relevant live environment:

- Provider token was accepted.
- Credential storage succeeded.
- Provider webhook or OAuth authorization is confirmed.
- A real external message reaches the channel gateway.
- A conversation and inbound message are stored.
- Agent response uses the selected plan-approved provider and stays within reserved AI usage.
- Outbound provider API confirms delivery.

The PR does not add provider secrets or deploy Edge Functions to the production project. Those are separate, explicitly approved rollout steps.
