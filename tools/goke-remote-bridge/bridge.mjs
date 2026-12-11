#!/usr/bin/env node
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { createInterface } from "node:readline/promises";
import { OpenCode } from "@opencode/client";
import { Service } from "@opencode/client/service";
import {
  normalizeSnapshot,
  normalizeWorkspacePath,
  requirePendingPermission,
  requireWorkspaceSession,
  summarizeOpenCodeEvent
} from "./bridge-core.mjs";

const EVENT_TYPES = [
  "session.created", "session.execution.started", "session.execution.succeeded",
  "session.execution.failed", "session.execution.interrupted", "session.idle",
  "session.status", "session.text.delta", "session.text.ended",
  "session.tool.called", "session.tool.success", "session.tool.failed",
  "permission.asked", "permission.replied"
];

function readArgs(argv) {
  const result = { _: [] };
  for (let index = 0; index < argv.length; index++) {
    const item = argv[index];
    if (!item.startsWith("--")) result._.push(item);
    else result[item.slice(2)] = argv[index + 1]?.startsWith("--") ? true : argv[++index];
  }
  return result;
}

async function readPairCode(args) {
  const supplied = String(args.code ?? "").trim();
  if (supplied) return supplied;
  if (!process.stdin.isTTY) {
    throw new Error("Run this pairing command in an interactive terminal so you can enter the one-time code without storing it in shell history.");
  }
  const terminal = createInterface({ input: process.stdin, output: process.stdout });
  try {
    return (await terminal.question("Paste the one-time Goke pairing code (expires in five minutes): ")).trim();
  } finally {
    terminal.close();
  }
}

function parseEnvFile(content) {
  const result = {};
  for (const line of String(content ?? "").split(/\r?\n/)) {
    const match = line.match(/^\s*(?:export\s+)?([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (!match) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) value = value.slice(1, -1);
    result[match[1]] = value.replace(/\\n/g, "\n");
  }
  return result;
}

async function readAppConfig(appRoot) {
  const values = { ...process.env };
  for (const filename of [".env.local", ".env", ".env.production.local", ".env.production"]) {
    try {
      const parsed = parseEnvFile(await fs.readFile(path.join(appRoot, filename), "utf8"));
      for (const [key, value] of Object.entries(parsed)) if (!values[key]) values[key] = value;
    } catch { /* Optional environment files may not exist. */ }
  }
  const url = values.VITE_SUPABASE_URL ?? values.SUPABASE_URL ?? "";
  const anonKey = values.VITE_SUPABASE_PUBLISHABLE_KEY ?? values.VITE_SUPABASE_ANON_KEY ?? values.SUPABASE_ANON_KEY ?? "";
  if (!url || !anonKey) {
    throw new Error("Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY (or VITE_SUPABASE_ANON_KEY) in the Goke app's local environment file.");
  }
  return { url: url.replace(/\/$/, ""), anonKey };
}

async function apiRequest(config, action, payload, bearer = config.anonKey) {
  const response = await fetch(config.url + "/functions/v1/agentflow-remote-bridge", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: config.anonKey,
      Authorization: "Bearer " + bearer
    },
    body: JSON.stringify({ action, ...payload }),
    signal: AbortSignal.timeout(15_000),
    redirect: "error"
  });
  let body = {};
  try { body = await response.json(); } catch { /* Empty response. */ }
  if (!response.ok || body.error) throw new Error(body.error || "Remote bridge request failed with HTTP " + response.status + ".");
  return body;
}

function configDirectory() {
  return path.join(process.env.XDG_CONFIG_HOME || path.join(os.homedir(), ".config"), "goke-agentflow", "remote-bridge");
}
async function saveDeviceConfig(projectId, deviceId, value) {
  const directory = configDirectory();
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const filename = path.join(directory, "device-" + projectId + "-" + deviceId + ".json");
  await fs.writeFile(filename, JSON.stringify(value, null, 2) + "\n", { mode: 0o600 });
  try { await fs.chmod(directory, 0o700); await fs.chmod(filename, 0o600); } catch { /* Windows ACLs control profile access. */ }
  return filename;
}
async function loadDeviceConfig(filename) {
  const parsed = JSON.parse(await fs.readFile(path.resolve(filename), "utf8"));
  if (!parsed.url || !parsed.anonKey || !parsed.token || !parsed.workspace || !parsed.projectId || !parsed.deviceId) {
    throw new Error("The paired-device configuration is incomplete. Pair this workstation with Goke again.");
  }
  return parsed;
}

async function pair(args) {
  const code = await readPairCode(args);
  const appRoot = path.resolve(String(args["app-root"] ?? process.cwd()));
  const workspace = normalizeWorkspacePath(args.workspace ?? process.cwd());
  const stat = await fs.stat(workspace).catch(() => null);
  if (!stat?.isDirectory()) throw new Error("The selected workspace folder does not exist or is not a directory.");
  if (!code.startsWith("goke_pair_")) throw new Error("Use the one-time pairing code shown in Goke Developer Studio.");
  const config = await readAppConfig(appRoot);
  const response = await apiRequest(config, "pair_device", {
    code,
    deviceName: args["device-name"] || os.hostname()
  });
  const filename = await saveDeviceConfig(response.device.project_id ?? "project", response.device.id, {
    url: config.url,
    anonKey: config.anonKey,
    token: response.token,
    workspace,
    projectId: response.device.project_id ?? "",
    deviceId: response.device.id,
    deviceName: response.device.name,
    pairedAt: new Date().toISOString()
  });
  console.log("Workstation paired with Goke Developer Studio.");
  console.log("Credential saved locally with owner-only file permissions.");
  console.log("Config file:", filename);
  console.log("Start the bridge with:");
  console.log("node tools/goke-remote-bridge/bridge.mjs start --config \"" + filename + "\"");
  console.log("Keep this workstation process running to receive remote tasks. Never share the config file.");
}

async function getOpenCodeClient() {
  const endpoint = await Service.discover({ version: (version) => version.startsWith("2.") });
  if (!endpoint?.url) throw new Error("No healthy OpenCode v2 service was found. Start it with 'opencode serve --service' from the selected workstation.");
  const client = OpenCode.make({ baseUrl: endpoint.url, headers: Service.headers(endpoint) });
  await client.server.info();
  return client;
}

function unwrapList(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.data)) return value.data;
  if (Array.isArray(value?.items)) return value.items;
  if (Array.isArray(value?.requests)) return value.requests;
  return [];
}

async function buildSnapshot(client, workspace, workspaceLabel, knownSessionIds) {
  const page = await client.session.list({ directory: workspace, limit: 40, order: "desc" });
  const rawSessions = unwrapList(page);
  knownSessionIds.clear();
  for (const session of rawSessions) if (session.id) knownSessionIds.add(String(session.id));
  const sessions = rawSessions.map((session) => ({
    session_id: session.id,
    title: session.title,
    status: "idle",
    created_at: session.time?.created ? new Date(session.time.created).toISOString() : null,
    updated_at: session.time?.updated ? new Date(session.time.updated).toISOString() : null
  }));
  const pending = [];
  for (const session of rawSessions.slice(0, 25)) {
    try {
      const result = await client.permission.list({ sessionID: session.id });
      for (const request of unwrapList(result)) {
        pending.push({
          session_id: session.id,
          request_id: request.id,
          action: request.action,
          resources: request.resources,
          message: request.message,
          requested_at: request.time?.created ? new Date(request.time.created).toISOString() : null
        });
      }
    } catch { /* The session may have closed during snapshot collection. */ }
  }
  return normalizeSnapshot(sessions, pending, workspaceLabel);
}

async function executeCommand(client, workspace, command) {
  const payload = command.payload ?? {};
  const sessionID = String(payload.session_id ?? "");
  switch (command.command_type) {
    case "session.create": {
      const created = await client.session.create({
        location: { directory: workspace },
        title: String(payload.title ?? "Goke remote session").slice(0, 120)
      });
      return { summary: "Created OpenCode session " + created.id };
    }
    case "session.prompt": {
      if (!sessionID || typeof payload.text !== "string" || !payload.text.trim()) throw new Error("A session and message are required.");
      const sessions = unwrapList(await client.session.list({ directory: workspace, limit: 60 }));
      requireWorkspaceSession(sessions, sessionID);
      await client.session.prompt({ sessionID, text: payload.text.slice(0, 9000) });
      return { summary: "Message sent to the selected OpenCode session." };
    }
    case "session.interrupt": {
      if (!sessionID) throw new Error("A session ID is required.");
      const sessions = unwrapList(await client.session.list({ directory: workspace, limit: 60 }));
      requireWorkspaceSession(sessions, sessionID);
      await client.session.interrupt({ sessionID });
      return { summary: "Interrupt requested for the selected session." };
    }
    case "permission.reply": {
      if (!sessionID || !payload.request_id || !["once", "reject"].includes(payload.response)) {
        throw new Error("Only one-time permission approval or rejection is supported.");
      }
      const sessions = unwrapList(await client.session.list({ directory: workspace, limit: 60 }));
      requireWorkspaceSession(sessions, sessionID);
      const pendingPermissions = unwrapList(await client.permission.list({ sessionID }));
      requirePendingPermission(pendingPermissions, payload.request_id);
      await client.permission.reply({
        sessionID,
        requestID: String(payload.request_id),
        decision: payload.response
      });
      return { summary: payload.response === "once" ? "Permission approved once." : "Permission rejected." };
    }
    default:
      throw new Error("Unsupported remote command.");
  }
}

async function start(args) {
  if (!args.config) throw new Error("Specify the paired device configuration with --config.");
  const config = await loadDeviceConfig(String(args.config));
  const workspace = normalizeWorkspacePath(config.workspace);
  const client = await getOpenCodeClient();
  const info = await client.server.info();
  const workspaceLabel = path.basename(workspace) || "OpenCode workspace";
  console.log("Connected to OpenCode", info.version ?? "");
  console.log("Remote bridge active for:", workspaceLabel);
  console.log("Press Ctrl+C to disconnect. Revoking the workstation in Goke also blocks its saved credential.");

  let stopped = false;
  let eventBuffer = [];
  let lastSnapshot = null;
  let lastSnapshotAt = 0;
  const knownSessionIds = new Set();
  let activeEventController = null;
  const stop = () => {
    stopped = true;
    activeEventController?.abort();
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  async function streamEvents() {
    while (!stopped) {
      const controller = new AbortController();
      activeEventController = controller;
      try {
        for await (const event of client.event.subscribe({ types: EVENT_TYPES, signal: controller.signal })) {
          const safe = summarizeOpenCodeEvent(event, workspace, knownSessionIds);
          if (!safe) continue;
          eventBuffer.push(safe);
          if (eventBuffer.length > 500) eventBuffer.splice(0, eventBuffer.length - 500);
        }
      } catch {
        if (!stopped) console.error("OpenCode event stream disconnected; reconnecting.");
      } finally {
        controller.abort();
        if (activeEventController === controller) activeEventController = null;
      }
      if (!stopped) await new Promise((resolve) => setTimeout(resolve, 2500));
    }
  }

  const eventsTask = streamEvents();
  while (!stopped) {
    try {
      const now = Date.now();
      if (!lastSnapshot || now - lastSnapshotAt > 8000) {
        lastSnapshot = await buildSnapshot(client, workspace, workspaceLabel, knownSessionIds);
        lastSnapshotAt = now;
      }
      const batch = eventBuffer.slice(0, 30);
      const response = await apiRequest(config, "poll", { snapshot: lastSnapshot, events: batch }, config.token);
      if (batch.length) eventBuffer.splice(0, batch.length);

      for (const command of response.commands ?? []) {
        try {
          const result = await executeCommand(client, workspace, command);
          await apiRequest(config, "complete_command", { commandId: command.id, ok: true, summary: result.summary }, config.token);
        } catch (error) {
          await apiRequest(config, "complete_command", {
            commandId: command.id,
            ok: false,
            summary: error instanceof Error ? error.message : "OpenCode command failed."
          }, config.token).catch(() => undefined);
        }
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : "Bridge request failed.";
      if (/invalid|expired|revoked/i.test(message)) {
        console.error(message);
        stopped = true;
        break;
      }
      console.error("Bridge temporarily offline. Reconnecting in 3 seconds.");
      await new Promise((resolve) => setTimeout(resolve, 3000));
    }
    if (!stopped) await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  process.removeListener("SIGINT", stop);
  process.removeListener("SIGTERM", stop);
  console.log("Goke remote workstation bridge stopped.");
  await eventsTask.catch(() => undefined);
}

async function main() {
  const args = readArgs(process.argv.slice(2));
  const command = args._[0];
  if (command === "pair") return await pair(args);
  if (command === "start") return await start(args);
  console.log("Goke AgentFlow OpenCode bridge");
  console.log("  pair  --code <one-time-code> --app-root <goke-repo> --workspace <project-folder>");
  console.log("  start --config <paired-device-config>");
  console.log("Use --device-name <label> to name a workstation.");
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : "Remote bridge could not start.");
  process.exitCode = 1;
});
