# Telegram operator commands and preview UX QA

Run these checks in a Preview deployment with a connected Telegram test bot. Do not use a real customer account or real customer data.

## Chat preview and search presentation
- [ ] Send a request that performs web research. Confirm the chat does not display the search provider name (for example Wikipedia) or raw search query text.
- [ ] Confirm useful source links remain visible under Sources.
- [ ] Confirm the OpenRouter backup notice is still shown only when the backup model was actually used.
- [ ] Select a Telegram channel in Test as channel. Confirm the footer clearly says this is a simulation and does not send Telegram messages or verify staff identity.
- [ ] Confirm the ordinary agent preview also says external messages and business actions are not executed.

## Skill Markdown downloads
- [ ] Choose Download .md to device on Android or desktop. Confirm the browser downloads the file to that device.
- [ ] Confirm downloading does not create an MCP connection, upload a file, or install the skill automatically.
- [ ] Enable the skill under Project skill access, save the project skills, and confirm the connected coding agent can call Goke MCP load_skill for that enabled skill.
- [ ] Confirm load_skill rejects a skill that is not enabled for the selected project.

## Real Telegram bot identity and access
- [ ] In the actual Telegram bot conversation (not the AgentFlow preview), send /whoami.
- [ ] Confirm the bot returns only the sending account's Telegram numeric user ID and instructions for the owner/admin to allowlist it.
- [ ] Add that numeric ID under Authorized Telegram operator IDs, save/reconnect the channel, and send /help.
- [ ] Confirm /help lists only commands enabled by the subscription, agent tool configuration, tool-slot allowance and approval settings.
- [ ] Confirm /help@BotName and /whoami@BotName work when Telegram appends the bot username.
- [ ] Confirm a Telegram user not in the allowlist cannot use customer lookup or staff actions. /whoami may show that user's own numeric ID, but must never reveal another user's ID or any CRM data.
- [ ] In a Telegram group/supergroup, confirm even an allowlisted staff account is asked to use a private one-to-one chat before any internal customer lookup or write request; no customer data is returned to the group.

## Allowed Telegram actions
- [ ] When search_customers is enabled without approval, send /find_customer <name or email>. Confirm it searches only the current organisation and returns a small, staff-only result set.
- [ ] When create_customer is available and configured with approval required, send /create_customer Full name | email | phone. Confirm only a pending approval is created; no customer row is written before approval.
- [ ] When create_follow_up is available and configured with approval required, send /create_follow_up Task title | description | optional ISO due date. Confirm only a pending approval is created; no task is written before approval.
- [ ] Approve each pending action in AgentFlow and verify the expected business record appears once.
- [ ] Disable each tool or test a plan without that entitlement. Confirm the corresponding action is unavailable and /help does not advertise it.
- [ ] Confirm direct Telegram staff commands are handled without a provider-generation request or AI token charge.
- [ ] Confirm ordinary natural-language customer support still uses the assigned agent and does not expose internal business tools.

## Important scope boundary
The Telegram integration currently supports only the actions listed above. Do not describe the bot as able to send emails, process payments, change orders, book appointments, deploy software, or perform arbitrary business operations unless those integrations are separately implemented, connected, entitled and tested.
