import path from "node:path";

const SECRET_PATTERNS = [
  /\bsk-[A-Za-z0-9_-]{20,}\b/g,
  /\bgh[pousr]_[A-Za-z0-9_]{20,}\b/g,
  /\bAKIA[0-9A-Z]{16}\b/g,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}\b/g,
  /\bBearer\s+[A-Za-z0-9._~+/-]{16,}/gi,
  /\b(goke_(?:dev|remote|pair)_[A-Za-z0-9_-]{16,})\b/g,
  /\b(password|passwd|api[_-]?key|secret|access[_-]?token)\s*[:=]\s*[^\s,;]+/gi
];

export function redactSensitiveText(value, maxLength = 5000) {
  let text = String(value ?? "").slice(0, maxLength);
  for (const pattern of SECRET_PATTERNS) {
    text = text.replace(pattern, (match, label) => label ? label + "=[REDACTED]" : "[REDACTED]");
  }
  return text;
}

export function normalizeWorkspacePath(value) {
  const resolved = path.resolve(String(value ?? "").trim());
  if (!path.isAbsolute(resolved) || resolved === path.parse(resolved).root) {
    throw new Error("Choose a project folder below the filesystem root.");
  }
  return resolved;
}

/**
 * Reject commands targeting sessions outside the paired workspace.
 * OpenCode's directory-scoped session list is the source of truth.
 */
export function requireWorkspaceSession(sessions, sessionId) {
  const requestedId = String(sessionId ?? "").trim();
  if (!requestedId) throw new Error("A session ID is required.");
  const found = Array.isArray(sessions) && sessions.some((session) =>
    String(session?.id ?? session?.session_id ?? "") === requestedId
  );
  if (!found) throw new Error("That session does not belong to the paired workspace.");
  return requestedId;
}

/**
 * Permission replies are allowed only while the request is still pending
 * for the already workspace-validated session.
 */
export function requirePendingPermission(permissions, requestId) {
  const requestedId = String(requestId ?? "").trim();
  if (!requestedId) throw new Error("A permission request ID is required.");
  const found = Array.isArray(permissions) && permissions.some((permission) =>
    String(permission?.id ?? permission?.request_id ?? "") === requestedId
  );
  if (!found) throw new Error("That permission request is no longer pending in the paired workspace.");
  return requestedId;
}

export function summarizeOpenCodeEvent(event, workspaceDirectory, knownSessionIds = new Set()) {
  if (!event || typeof event !== "object") return null;
  const type = String(event.type ?? "");
  const allowed = new Set([
    "session.created",
    "session.execution.started",
    "session.execution.succeeded",
    "session.execution.failed",
    "session.execution.interrupted",
    "session.idle",
    "session.status",
    "session.text.delta",
    "session.text.ended",
    "session.tool.called",
    "session.tool.success",
    "session.tool.failed",
    "permission.asked",
    "permission.replied"
  ]);
  if (!allowed.has(type)) return null;

  const locationDirectory = event.location?.directory ?? event.data?.directory;
  const data = event.data ?? {};
  const sessionId = String(
    data.sessionID ?? data.sessionId ?? data.session?.id ??
    data.info?.id ?? data.part?.sessionID ?? ""
  ).slice(0, 180);
  if (!sessionId) return null;

  // OpenCode's event location is optional in its V2 event schema. If absent,
  // accept only sessions already discovered inside the paired project folder.
  if (locationDirectory) {
    if (path.resolve(String(locationDirectory)) !== path.resolve(workspaceDirectory)) return null;
  } else if (!knownSessionIds.has(sessionId)) {
    return null;
  }

  let summary = type.replaceAll(".", " ");
  const metadata = {};

  if (type === "session.text.delta") {
    const delta = redactSensitiveText(data.delta ?? data.text ?? "", 4000);
    if (!delta) return null;
    summary = delta;
    metadata.stream = "assistant_text";
  } else if (type.startsWith("permission.")) {
    const action = redactSensitiveText(data.action ?? "operation", 100);
    const resources = Array.isArray(data.resources) ? data.resources.slice(0, 8).map((item) => redactSensitiveText(item, 240)) : [];
    summary = type === "permission.asked"
      ? "Approval required: " + action + (resources.length ? " · " + resources.join(", ") : "")
      : "Permission decision recorded";
    metadata.action = action;
    metadata.resources = resources;
    metadata.request_id = String(data.id ?? data.requestID ?? "").slice(0, 180);
  } else if (type.startsWith("session.tool.")) {
    const tool = redactSensitiveText(data.tool ?? data.part?.tool ?? data.name ?? "tool", 100);
    summary = type.endsWith("called") ? "Tool started: " + tool : type.endsWith("success") ? "Tool completed: " + tool : "Tool failed: " + tool;
    metadata.tool = tool;
  } else if (type === "session.status") {
    summary = redactSensitiveText(data.status?.type ?? data.status ?? type, 200);
  } else if (type === "session.created") {
    summary = "OpenCode session created";
  } else if (type === "session.execution.started") {
    summary = "Agent execution started";
  } else if (type === "session.execution.succeeded") {
    summary = "Agent execution completed";
  } else if (type === "session.execution.failed") {
    summary = "Agent execution failed";
  } else if (type === "session.execution.interrupted") {
    summary = "Agent execution interrupted";
  } else if (type === "session.idle") {
    summary = "Session is idle";
  } else if (type === "session.text.ended") {
    summary = "Assistant response completed";
  }

  return {
    event_key: String(event.id ?? crypto.randomUUID()).slice(0, 180),
    session_id: sessionId,
    event_type: type,
    summary: redactSensitiveText(summary, 5000),
    metadata
  };
}

export function normalizeSnapshot(sessions, permissions, workspaceLabel = "OpenCode workstation") {
  const safeSessions = (Array.isArray(sessions) ? sessions : []).slice(0, 40).map((item) => ({
    session_id: String(item.session_id ?? item.id ?? "").slice(0, 180),
    title: redactSensitiveText(item.title || "Untitled session", 180),
    status: ["running", "idle", "interrupted", "error"].includes(item.status) ? item.status : "idle",
    created_at: item.created_at ?? null,
    updated_at: item.updated_at ?? null
  })).filter((item) => item.session_id);
  const safePermissions = (Array.isArray(permissions) ? permissions : []).slice(0, 60).map((item) => ({
    session_id: String(item.session_id ?? "").slice(0, 180),
    request_id: String(item.request_id ?? item.id ?? "").slice(0, 180),
    action: redactSensitiveText(item.action || "operation", 100),
    resources: (Array.isArray(item.resources) ? item.resources : []).slice(0, 8).map((resource) => redactSensitiveText(resource, 240)),
    message: redactSensitiveText(item.message ?? "", 600),
    requested_at: item.requested_at ?? null
  })).filter((item) => item.session_id && item.request_id);
  return {
    workspace_label: redactSensitiveText(workspaceLabel, 100),
    sessions: safeSessions,
    pending_permissions: safePermissions
  };
}
