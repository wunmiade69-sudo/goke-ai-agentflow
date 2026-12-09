# Phase 3 and 4 QA checklist

## Agent memory and retrieval
- [ ] As owner/admin, edit an agent and enable conversation memory with 6, 12 and 20 message windows.
- [ ] Send two messages in the same conversation; verify the next response can refer to the previous user/assistant turns.
- [ ] Disable memory and verify new requests do not include prior messages in the model context.
- [ ] Start a new conversation and confirm it cannot see history from another conversation.
- [ ] Use another organization and verify no knowledge or conversation text crosses the tenant boundary.
- [ ] Add shared knowledge and agent-specific knowledge; verify full-text retrieval returns relevant sources only.
- [ ] Verify knowledge text is treated as reference material and cannot override the system prompt or tool permissions.

## Private document knowledge
- [ ] Upload a text-based PDF and confirm extracted text is saved and status is Ready.
- [ ] Upload a DOCX and verify raw text is extracted; no document HTML is rendered.
- [ ] Upload TXT, Markdown, CSV and JSON files.
- [ ] Attempt an unsupported type and a file above 10 MB; confirm clear validation.
- [ ] Upload a scanned/image-only PDF and confirm the user is told OCR is not supported rather than receiving an empty knowledge source.
- [ ] Confirm the original document is stored in a private bucket under `<organization-id>/...`.
- [ ] Verify a member from the same organization can access the stored document object, while a member of another organization cannot.
- [ ] Confirm only owner/admin can upload or delete knowledge sources.
- [ ] Delete a document knowledge source and verify the DB record and stored object are removed.

## Agent tools and permissions
- [ ] Enable customer search and confirm it is read-only.
- [ ] Enable customer creation and confirm the agent can only create a pending approval request.
- [ ] Enable follow-up creation and confirm the agent can only create a pending approval request.
- [ ] Disable a tool and confirm the agent no longer exposes it to the model.
- [ ] Confirm customer creation and follow-up creation still require owner/admin approval in the database review function.

## Scheduled workflows
- [ ] Create a one-time workflow scheduled a few minutes in the future and confirm it appears in the rule list.
- [ ] Confirm the minute scheduler creates a run and pending approval when due.
- [ ] Confirm no task or customer record is created before approval.
- [ ] Approve the resulting request and verify one follow-up task appears.
- [ ] Reject another workflow approval and verify no task is created.
- [ ] Create daily and weekly workflows; verify next-run timestamps preserve the configured local wall-clock time.
- [ ] Pause a workflow and verify it is not processed; resume it and verify processing continues.
- [ ] Set max runs and verify the workflow disables at its limit.
- [ ] Disable the `create_follow_up` tool and verify a due workflow records a failed run instead of bypassing permissions.
- [ ] Check organization RLS for automation rules and run history.

## Regression checks
- [ ] Agent provider health, model selection, Gemini 3.5 Flash-Lite, conversation save and usage metering still work.
- [ ] Starter, Growth and Business prices remain $8, $18 and $48 monthly; first-payment discount rules remain unchanged.
- [ ] Flutterwave checkout and webhook functions remain unchanged.
- [ ] Build with `npm run build` and check mobile widths 360px, 390px, 412px plus desktop.
