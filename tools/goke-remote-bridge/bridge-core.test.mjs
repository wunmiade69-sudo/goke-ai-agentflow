import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeSnapshot,
  normalizeWorkspacePath,
  redactSensitiveText,
  requirePendingPermission,
  requireWorkspaceSession,
  summarizeOpenCodeEvent
} from "./bridge-core.mjs";

test("redacts common credential shapes from streamed assistant output", () => {
  const result = redactSensitiveText("Use Bearer abcdefghijklmnop and api_key=topsecret sk-abcdefghijklmnopqrstuvwxyz");
  assert.match(result, /\[REDACTED\]/);
  assert.doesNotMatch(result, /topsecret|abcdefghijklmnopqrstuvwxyz/);
});

test("normalizes a workspace without allowing a filesystem root", () => {
  assert.throws(() => normalizeWorkspacePath("/"));
  assert.equal(normalizeWorkspacePath("/tmp/project"), "/tmp/project");
});

test("ignores events outside the selected workspace", () => {
  const event = { id: "evt-1", type: "session.execution.started", location: { directory: "/tmp/other" }, data: { sessionID: "ses-1" } };
  assert.equal(summarizeOpenCodeEvent(event, "/tmp/project"), null);
});

test("streams assistant text but excludes reasoning and raw shell events", () => {
  const event = { id: "evt-2", type: "session.text.delta", location: { directory: "/tmp/project" }, data: { sessionID: "ses-2", delta: "Build completed." } };
  const result = summarizeOpenCodeEvent(event, "/tmp/project");
  assert.equal(result.summary, "Build completed.");
  assert.equal(summarizeOpenCodeEvent({ ...event, type: "session.reasoning.delta" }, "/tmp/project"), null);
  assert.equal(summarizeOpenCodeEvent({ ...event, type: "shell.created" }, "/tmp/project"), null);
});

test("normalizes bounded session and approval snapshots", () => {
  const result = normalizeSnapshot(
    [{ id: "s1", title: "Test project", status: "running" }, { id: "", title: "skip" }],
    [{ session_id: "s1", request_id: "p1", action: "shell", resources: ["/tmp/project"], message: "Run build" }],
    "local-dev"
  );
  assert.equal(result.sessions.length, 1);
  assert.equal(result.pending_permissions.length, 1);
  assert.equal(result.workspace_label, "local-dev");
});

test("drops session events without a location unless the session was discovered in the paired workspace", () => {
  const event = { id: "evt-3", type: "session.execution.started", data: { sessionID: "ses-known" } };
  assert.equal(summarizeOpenCodeEvent(event, "/tmp/project"), null);
  assert.equal(summarizeOpenCodeEvent(event, "/tmp/project", new Set(["ses-known"])).session_id, "ses-known");
  assert.equal(summarizeOpenCodeEvent(event, "/tmp/project", new Set(["ses-other"])), null);
});

test("rejects remote commands for sessions outside the paired workspace", () => {
  assert.equal(requireWorkspaceSession([{ id: "session-in-project" }], "session-in-project"), "session-in-project");
  assert.throws(
    () => requireWorkspaceSession([{ id: "session-in-project" }], "session-from-another-project"),
    /does not belong to the paired workspace/
  );
  assert.throws(() => requireWorkspaceSession([], ""), /session ID is required/);
});

test("allows only still-pending permission requests for a workspace session", () => {
  assert.equal(requirePendingPermission([{ id: "permission-1" }], "permission-1"), "permission-1");
  assert.throws(
    () => requirePendingPermission([{ id: "permission-1" }], "already-answered"),
    /no longer pending in the paired workspace/
  );
});
