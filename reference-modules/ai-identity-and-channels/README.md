# Goke AI AgentFlow — Complete AI Identity & Channel Client Kit

This package groups the reusable customer-facing identity/style module and
frontend channel-gateway client helpers in one place.

## Included source files

- `supabase/functions/_shared/agentflow-ai-identity-and-style.ts`
  - Public agent identity, business role, natural conversation style.
  - Supports app, website, Telegram, WhatsApp and X.
  - Preserves honesty about AI identity and avoids fake human experiences.
- `src/lib/agentflow-channel-client.ts`
  - Typed frontend wrapper for channel setup, X OAuth start, X mention sync,
    and website widget embed code.
  - Does not hold Telegram, Meta or X provider credentials in the browser.
- `docs/EDGE-FUNCTION-INTEGRATION.ts`
  - Example import and use of the shared identity module.

## Production backend state checked on 9 December 2026

The live Supabase project has:
- `agentflow-agent-chat` version 32 (ACTIVE)
- `agentflow-channel-gateway` version 8 (ACTIVE)

The production Edge Functions contain the identity/style instructions and
X OAuth backend routes. This download is the reusable shared module and
frontend helper kit; it is **not a byte-for-byte export of the two full
production Edge Function `index.ts` files**.

## Channel gateway routes

Base URL:
`https://<SUPABASE_PROJECT_REF>.supabase.co/functions/v1/agentflow-channel-gateway`

- `POST /configure` — connect website, Telegram or WhatsApp (owner/admin).
- `POST /x-connect` — create/prepare X channel and return OAuth authorization URL.
- `GET /x-callback` — process X OAuth callback.
- `POST /x-sync` — sync new X mentions for the connected X account.
- `GET /widget.js?key=...` — serve website widget script.
- `GET|POST /website?key=...` — website chat API.
- `POST /telegram?channel_id=...` — Telegram webhook.
- `GET|POST /whatsapp?channel_id=...` — Meta webhook verification and events.

## X app settings

Configure these Supabase Edge Function secrets:
- `X_CLIENT_ID`
- `X_CLIENT_SECRET` (needed for confidential web clients; not required for a
  public PKCE client)
- `X_REDIRECT_URI`
- `AGENTFLOW_APP_URL`

The redirect URI must exactly match the callback URL registered in the X
developer portal:
`https://<SUPABASE_PROJECT_REF>.supabase.co/functions/v1/agentflow-channel-gateway/x-callback`

The X account owner must authorize via X OAuth. Never collect their X
password in AgentFlow or put app secrets in frontend code.

## Example use in React

```ts
import { AgentflowGatewayClient } from "./lib/agentflow-channel-client";
import { supabase } from "./supabase";

const channels = new AgentflowGatewayClient({
  supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
  getAccessToken: async () => {
    const { data } = await supabase.auth.getSession();
    return data.session?.access_token ?? null;
  }
});

// Start X connection after the signed-in owner/admin clicks "Connect X".
const result = await channels.startXAuthorization({
  organizationId,
  agentId,
  displayName: "Company X"
});
window.location.assign(result.authorizationUrl);
```

## Notes

- The X mention sync is an explicit endpoint call. Configure a scheduled
  worker or a dashboard action to call it periodically after confirming
  X API access and account plan limits.
- WhatsApp activation still requires Meta App credentials, WABA setup and
  webhook verification.
- Telegram activation requires a valid bot token entered through the
  authenticated AgentFlow setup flow.
- Website widget publishing requires an allowed HTTPS origin.
- Natural style is for better communication quality, not for bypassing AI
  detection systems.
