# Goke AgentFlow OpenCode Remote Bridge

A small, outbound-only workstation companion that lets an owner/admin control an OpenCode workspace from the Goke Developer Studio Phone control tab.

## Security model

- The workstation initiates all connections to Supabase; this bridge does not create a public workstation HTTP listener, inbound firewall port, SSH tunnel or general-purpose shell endpoint.
- Pairing codes are one-use and expire after five minutes. Only SHA-256 hashes are stored in Supabase.
- The workstation token is stored locally with owner-only file permissions and only its hash is stored in Supabase. It expires after 30 days and can be revoked from Goke.
- The bridge supports only four typed operations: create session, send a prompt to a session inside the paired workspace, interrupt that session, and allow a permission once or reject it. It does not accept remote shell commands or arbitrary URLs.
- OpenCode retains its own tool permissions. Do not configure it to auto-approve untrusted code actions.
- Assistant output is filtered to the paired workspace, common credential patterns are redacted, and reasoning events, raw tool arguments and terminal output are not forwarded.
- Permission decisions from Goke are always one-time; persistent approvals are intentionally unavailable.
- The bridge uses the official @opencode/client API and Service.discover() / Service.headers() to connect to the locally registered OpenCode service. It does not store OpenCode passwords or model-provider API keys.

## Requirements

- Node.js 22 or later.
- OpenCode installed on the workstation.
- A healthy local OpenCode background service. Start OpenCode in the intended project, then run opencode serve --service if needed.
- A local Goke AI AgentFlow checkout with the public Supabase URL and publishable/anon key in .env.local or .env. These are public client credentials; never use a service-role key here.

## Install

From the Goke repository root:

    npm --prefix tools/goke-remote-bridge install

## Pair the workstation

In Goke Developer Studio, open a project and choose Phone control → Pair workstation. Copy the one-time code. Then run:

    node tools/goke-remote-bridge/bridge.mjs pair \
      --code 'PASTE_ONE_TIME_CODE' \
      --app-root '/path/to/goke-ai-agentflow' \
      --workspace '/path/to/your-coding-project' \
      --device-name 'My workstation'

The bridge reads VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY) from the Goke app's local environment files. It writes the device token to:

    ~/.config/goke-agentflow/remote-bridge/device-<project>-<device>.json

The directory is created as 0700 and the credential file as 0600 on POSIX systems. Windows uses the current user's profile ACL.

## Connect

Start the bridge in a second terminal:

    node tools/goke-remote-bridge/bridge.mjs start --config '/path/to/the/device-config.json'

Keep that process running. Goke shows the workstation as connected after its first heartbeat. Press Ctrl+C to stop the local process. Use Revoke in Goke to invalidate the credential when the workstation is no longer trusted.

## Work from your phone

1. Select the paired workstation.
2. Create or select an OpenCode session in the paired project folder.
3. Send prompts to the selected session. The same OpenCode session history is continued.
4. Use Stop to interrupt current execution. To continue, send the next prompt in that same session.
5. Review pending OpenCode permission requests. Approve once or reject; Goke does not offer persistent approvals.

Session output, tool lifecycle summaries and approval status are streamed into the Goke event feed. The bridge reconnects its event stream and resumes polling after transient network errors. OpenCode remains the authority for the full session history.

## Development checks

    npm test

The tests cover workspace restrictions, secret redaction, event filtering and bounded snapshot shaping.
