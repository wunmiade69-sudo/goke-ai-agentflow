import { createClient } from "npm:@supabase/supabase-js@2.50.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false }
});

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json"
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: cors });
const asText = (value: unknown, max = 4000) => String(value ?? "").trim().slice(0, max);
const nowIso = () => new Date().toISOString();
const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
const randomSecret = (prefix: string) => prefix + encode(crypto.getRandomValues(new Uint8Array(32)));
const sha256 = async (value: string) => {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
};

async function authenticatedUser(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  const token = header.replace(/^Bearer\s+/i, "").trim();
  if (!token || !ANON_KEY) return null;
  const client = createClient(SUPABASE_URL, ANON_KEY, {
    global: { headers: { Authorization: "Bearer " + token } },
    auth: { persistSession: false, autoRefreshToken: false }
  });
  const { data, error } = await client.auth.getUser(token);
  return error ? null : data.user;
}

async function authorizeProject(req: Request, body: any) {
  const user = await authenticatedUser(req);
  if (!user) return { response: json({ error: "Sign in again to manage remote workstations." }, 401) };
  const organizationId = asText(body.organizationId, 64);
  const projectId = asText(body.projectId, 64);
  if (!organizationId || !projectId) return { response: json({ error: "A business and Developer Studio project are required." }, 400) };

  const { data: membership } = await admin.from("organization_members").select("role,status")
    .eq("organization_id", organizationId).eq("user_id", user.id).eq("status", "active").maybeSingle();
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    return { response: json({ error: "Only a business owner or admin can control a remote workstation." }, 403) };
  }
  const { data: project } = await admin.from("developer_projects").select("id,organization_id,name,status,budget_limit_usd,goke_spend_usd,reported_external_spend_usd")
    .eq("id", projectId).eq("organization_id", organizationId).maybeSingle();
  if (!project) return { response: json({ error: "Developer Studio project not found in this business account." }, 404) };
  if (project.status === "archived") return { response: json({ error: "Archived Developer Studio projects cannot pair or control workstations." }, 409) };
  return { user, project };
}

async function createPairCode(req: Request, body: any) {
  const auth = await authorizeProject(req, body);
  if (auth.response) return auth.response;
  await admin.from("developer_remote_pairing_codes").delete()
    .lt("expires_at", new Date(Date.now() - 24 * 60 * 60_000).toISOString());
  const code = randomSecret("goke_pair_");
  const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
  const { error } = await admin.from("developer_remote_pairing_codes").insert({
    organization_id: auth.project.organization_id,
    project_id: auth.project.id,
    created_by: auth.user.id,
    code_hash: await sha256(code),
    expires_at: expiresAt
  });
  if (error) return json({ error: "A one-time pairing code could not be created. Try again." }, 500);
  await admin.from("developer_project_events").insert({
    organization_id: auth.project.organization_id,
    project_id: auth.project.id,
    actor_type: "user",
    actor_label: auth.user.email ?? "Project admin",
    event_type: "remote_pair_code_created",
    summary: "A short-lived remote workstation pairing code was created.",
    metadata: { expires_at: expiresAt }
  });
  return json({ ok: true, code, expires_at: expiresAt, expires_in_seconds: 300 });
}

async function pairDevice(body: any) {
  const rawCode = asText(body.code, 160);
  const deviceName = asText(body.deviceName || "OpenCode workstation", 80);
  if (!rawCode.startsWith("goke_pair_")) return json({ error: "The one-time pairing code is invalid or expired." }, 401);

  const { data: pairing, error: consumeError } = await admin.from("developer_remote_pairing_codes")
    .update({ consumed_at: nowIso() })
    .eq("code_hash", await sha256(rawCode))
    .is("consumed_at", null)
    .gt("expires_at", nowIso())
    .select("id,organization_id,project_id,created_by")
    .maybeSingle();
  if (consumeError || !pairing) return json({ error: "The one-time pairing code is invalid, expired or already used. Generate a new code in Goke." }, 401);

  const { data: membership } = await admin.from("organization_members").select("role,status")
    .eq("organization_id", pairing.organization_id).eq("user_id", pairing.created_by).eq("status", "active").maybeSingle();
  if (!membership || !["owner", "admin"].includes(membership.role)) {
    return json({ error: "The person who generated this pairing code is no longer an active project administrator. Generate a new code." }, 403);
  }

  const token = randomSecret("goke_remote_");
  const { data: device, error } = await admin.from("developer_remote_devices").insert({
    organization_id: pairing.organization_id,
    project_id: pairing.project_id,
    created_by: pairing.created_by,
    device_name: deviceName,
    token_hash: await sha256(token),
    token_prefix: token.slice(0, 20),
    expires_at: new Date(Date.now() + 30 * 24 * 60 * 60_000).toISOString()
  }).select("id,organization_id,project_id,device_name,expires_at,created_at").single();

  if (error || !device) return json({ error: "The pairing code was consumed but device registration failed. Generate a new pairing code." }, 500);

  await admin.from("developer_project_events").insert({
    organization_id: device.organization_id,
    project_id: device.project_id,
    actor_type: "system",
    actor_label: "Remote bridge",
    event_type: "remote_device_paired",
    summary: "A workstation was paired with this Developer Studio project.",
    metadata: { device_id: device.id, device_name: device.device_name }
  });
  return json({ ok: true, device: { id: device.id, project_id: device.project_id, name: device.device_name, expires_at: device.expires_at }, token });
}

async function authenticateDevice(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  const raw = header.replace(/^Bearer\s+/i, "").trim();
  if (!raw.startsWith("goke_remote_")) return null;
  const { data } = await admin.from("developer_remote_devices")
    .select("id,organization_id,project_id,device_name,expires_at,status")
    .eq("token_hash", await sha256(raw))
    .eq("status", "active")
    .is("revoked_at", null)
    .gt("expires_at", nowIso())
    .maybeSingle();
  return data ?? null;
}

function cleanSession(value: any) {
  return {
    session_id: asText(value?.session_id, 180),
    title: asText(value?.title || "Untitled session", 180),
    status: ["running", "idle", "interrupted", "error"].includes(value?.status) ? value.status : "idle",
    created_at: value?.created_at ? asText(value.created_at, 50) : null,
    updated_at: value?.updated_at ? asText(value.updated_at, 50) : null
  };
}
function cleanPermission(value: any) {
  const resources = Array.isArray(value?.resources) ? value.resources.slice(0, 8).map((item: unknown) => asText(item, 240)) : [];
  return {
    session_id: asText(value?.session_id, 180),
    request_id: asText(value?.request_id, 180),
    action: asText(value?.action || "operation", 100),
    resources,
    message: asText(value?.message, 600),
    requested_at: value?.requested_at ? asText(value.requested_at, 50) : null
  };
}

async function poll(req: Request, body: any) {
  const device = await authenticateDevice(req);
  if (!device) return json({ error: "The workstation token is invalid, expired or revoked. Pair this device again." }, 401);

  const { data: allowed, error: limitError } = await admin.rpc("agentflow_consume_remote_device_request", {
    p_device_id: device.id,
    p_limit: 120
  });
  if (limitError || allowed !== true) return json({ error: "Workstation bridge rate limit reached. Back off and retry." }, 429);

  const incomingEvents = Array.isArray(body.events) ? body.events.slice(0, 30) : [];
  if (incomingEvents.length) {
    const rows = incomingEvents
      .filter((event: any) => asText(event?.event_key, 180) && asText(event?.event_type, 100))
      .map((event: any) => ({
        organization_id: device.organization_id,
        project_id: device.project_id,
        device_id: device.id,
        event_key: asText(event.event_key, 180),
        session_id: asText(event.session_id, 180) || null,
        event_type: asText(event.event_type, 100),
        summary: asText(event.summary, 5000),
        metadata: {
          ...(event.metadata?.stream ? { stream: asText(event.metadata.stream, 40) } : {}),
          ...(event.metadata?.action ? { action: asText(event.metadata.action, 100) } : {}),
          ...(Array.isArray(event.metadata?.resources) ? { resources: event.metadata.resources.slice(0, 8).map((item: unknown) => asText(item, 240)) } : {}),
          ...(event.metadata?.request_id ? { request_id: asText(event.metadata.request_id, 180) } : {}),
          ...(event.metadata?.tool ? { tool: asText(event.metadata.tool, 100) } : {})
        }
      }));
    if (rows.length) {
      await admin.from("developer_remote_events").upsert(rows, { onConflict: "device_id,event_key", ignoreDuplicates: true });
    }
  }

  if (body.snapshot && typeof body.snapshot === "object" && !Array.isArray(body.snapshot)) {
    const sessions = Array.isArray(body.snapshot.sessions) ? body.snapshot.sessions.slice(0, 40).map(cleanSession).filter((item: any) => item.session_id) : [];
    const pendingPermissions = Array.isArray(body.snapshot.pending_permissions)
      ? body.snapshot.pending_permissions.slice(0, 60).map(cleanPermission).filter((item: any) => item.session_id && item.request_id)
      : [];
    await admin.from("developer_remote_snapshots").upsert({
      device_id: device.id,
      organization_id: device.organization_id,
      project_id: device.project_id,
      workspace_label: asText(body.snapshot.workspace_label || device.device_name, 100),
      sessions,
      pending_permissions: pendingPermissions,
      updated_at: nowIso()
    }, { onConflict: "device_id" });
  }
  await admin.from("developer_remote_devices").update({ last_seen_at: nowIso() }).eq("id", device.id);
  await admin.from("developer_remote_commands").update({ status: "expired", completed_at: nowIso(), payload: {} })
    .eq("device_id", device.id).in("status", ["queued", "claimed"]).lte("expires_at", nowIso());
  await admin.from("developer_remote_events").delete()
    .eq("device_id", device.id).lt("created_at", new Date(Date.now() - 14 * 24 * 60 * 60_000).toISOString());

  const { data: commands, error: commandError } = await admin.rpc("agentflow_claim_remote_commands", {
    p_device_id: device.id,
    p_limit: 10
  });
  if (commandError) return json({ error: "Remote commands could not be claimed." }, 500);
  return json({ ok: true, server_time: nowIso(), commands: commands ?? [] });
}

async function completeCommand(req: Request, body: any) {
  const device = await authenticateDevice(req);
  if (!device) return json({ error: "The workstation token is invalid, expired or revoked." }, 401);
  const { data: allowed, error: limitError } = await admin.rpc("agentflow_consume_remote_device_request", {
    p_device_id: device.id,
    p_limit: 180
  });
  if (limitError || allowed !== true) return json({ error: "Workstation bridge rate limit reached." }, 429);
  const commandId = asText(body.commandId, 64);
  const outcome = body.ok === true ? "completed" : "failed";
  if (!commandId) return json({ error: "A command ID is required." }, 400);
  const { data, error } = await admin.from("developer_remote_commands")
    .update({
      status: outcome,
      completed_at: nowIso(),
      payload: {},
      result: { summary: asText(body.summary || (body.ok ? "Completed" : "Failed"), 700) }
    })
    .eq("id", commandId).eq("device_id", device.id).eq("status", "claimed")
    .select("id,status").maybeSingle();
  if (error || !data) return json({ error: "The command was not found or is no longer claimable." }, 404);
  return json({ ok: true, command: data });
}

async function listState(req: Request, body: any) {
  const auth = await authorizeProject(req, body);
  if (auth.response) return auth.response;
  const deviceId = asText(body.deviceId, 64);
  const { data: expiredDevices } = await admin.from("developer_remote_devices").update({ status: "expired" })
    .eq("organization_id", auth.project.organization_id).eq("project_id", auth.project.id)
    .eq("status", "active").lte("expires_at", nowIso()).select("id");
  const expiredIds = (expiredDevices ?? []).map((item: any) => item.id);
  if (expiredIds.length) {
    await admin.from("developer_remote_snapshots").delete().in("device_id", expiredIds);
    await admin.from("developer_remote_events").delete().in("device_id", expiredIds);
  }
  let devicesQuery = admin.from("developer_remote_devices")
    .select("id,device_name,status,token_prefix,created_at,last_seen_at,expires_at,revoked_at")
    .eq("organization_id", auth.project.organization_id).eq("project_id", auth.project.id)
    .order("created_at", { ascending: false });
  if (deviceId) devicesQuery = devicesQuery.eq("id", deviceId);
  const { data: devices, error: devicesError } = await devicesQuery;
  if (devicesError) return json({ error: "Remote workstations could not be loaded." }, 500);
  const ids = (devices ?? []).map((item: any) => item.id);
  await admin.from("developer_remote_commands").update({ status: "expired", completed_at: nowIso(), payload: {} })
    .eq("organization_id", auth.project.organization_id).eq("project_id", auth.project.id)
    .in("status", ["queued", "claimed"]).lte("expires_at", nowIso());
  await admin.from("developer_remote_events").delete()
    .eq("organization_id", auth.project.organization_id).eq("project_id", auth.project.id)
    .lt("created_at", new Date(Date.now() - 14 * 24 * 60 * 60_000).toISOString());
  if (!ids.length) return json({ ok: true, devices: [], snapshots: [], events: [] });

  const [snapshotsResult, eventsResult] = await Promise.all([
    admin.from("developer_remote_snapshots").select("device_id,workspace_label,sessions,pending_permissions,updated_at")
      .in("device_id", ids),
    admin.from("developer_remote_events").select("id,device_id,session_id,event_type,summary,metadata,created_at")
      .in("device_id", ids).order("created_at", { ascending: false }).limit(120)
  ]);
  if (snapshotsResult.error || eventsResult.error) return json({ error: "Remote workstation activity could not be loaded." }, 500);
  return json({ ok: true, devices: devices ?? [], snapshots: snapshotsResult.data ?? [], events: eventsResult.data ?? [] });
}

async function queueCommand(req: Request, body: any) {
  const auth = await authorizeProject(req, body);
  if (auth.response) return auth.response;
  const deviceId = asText(body.deviceId, 64);
  const commandType = asText(body.commandType, 80);
  const payload = body.payload && typeof body.payload === "object" && !Array.isArray(body.payload) ? body.payload : {};
  const allowed = new Set(["session.create", "session.prompt", "session.interrupt", "permission.reply"]);
  if (!allowed.has(commandType)) return json({ error: "That remote command is not supported." }, 400);

  if (commandType === "session.create" || commandType === "session.prompt") {
    const spend = Number(auth.project.goke_spend_usd ?? 0) + Number(auth.project.reported_external_spend_usd ?? 0);
    const limit = Number(auth.project.budget_limit_usd ?? 0);
    if (auth.project.status === "budget_paused" || (limit > 0 && spend >= limit)) {
      return json({ error: "The Developer Studio project budget has been reached. Review the project budget before starting or continuing coding work." }, 402);
    }
  }

  const { data: device } = await admin.from("developer_remote_devices").select("id")
    .eq("id", deviceId).eq("organization_id", auth.project.organization_id).eq("project_id", auth.project.id)
    .eq("status", "active").is("revoked_at", null).gt("expires_at", nowIso()).maybeSingle();
  if (!device) return json({ error: "Choose an active workstation before sending a command." }, 404);

  let safePayload: Record<string, unknown> = {};
  if (commandType === "session.create") {
    safePayload = { title: asText(payload.title || "Goke remote session", 120) };
  } else if (commandType === "session.prompt") {
    const sessionId = asText(payload.session_id, 180);
    const text = asText(payload.text, 9000);
    if (!sessionId || !text) return json({ error: "A session and a non-empty message are required." }, 400);
    safePayload = { session_id: sessionId, text };
  } else if (commandType === "session.interrupt") {
    const sessionId = asText(payload.session_id, 180);
    if (!sessionId) return json({ error: "A session is required." }, 400);
    safePayload = { session_id: sessionId };
  } else if (commandType === "permission.reply") {
    const sessionId = asText(payload.session_id, 180);
    const requestId = asText(payload.request_id, 180);
    const response = payload.response === "once" ? "once" : payload.response === "reject" ? "reject" : "";
    if (!sessionId || !requestId || !response) return json({ error: "Permission decisions must be approve once or reject. Persistent approvals are disabled." }, 400);
    safePayload = { session_id: sessionId, request_id: requestId, response };
  }

  const { data: command, error } = await admin.from("developer_remote_commands").insert({
    organization_id: auth.project.organization_id,
    project_id: auth.project.id,
    device_id: device.id,
    command_type: commandType,
    payload: safePayload,
    requested_by: auth.user.id,
    expires_at: new Date(Date.now() + 2 * 60_000).toISOString()
  }).select("id,command_type,status,requested_at,expires_at").single();
  if (error) return json({ error: "The remote command could not be queued." }, 500);

  await admin.from("developer_project_events").insert({
    organization_id: auth.project.organization_id,
    project_id: auth.project.id,
    actor_type: "user",
    actor_label: auth.user.email ?? "Project admin",
    event_type: "remote_command_queued",
    summary: "A " + commandType + " command was sent to the paired workstation.",
    metadata: { device_id: device.id, command_id: command.id }
  });
  return json({ ok: true, command });
}

async function revokeDevice(req: Request, body: any) {
  const auth = await authorizeProject(req, body);
  if (auth.response) return auth.response;
  const deviceId = asText(body.deviceId, 64);
  const { data: device, error } = await admin.from("developer_remote_devices")
    .update({ status: "revoked", revoked_at: nowIso() })
    .eq("id", deviceId).eq("organization_id", auth.project.organization_id).eq("project_id", auth.project.id)
    .eq("status", "active").select("id,device_name").maybeSingle();
  if (error || !device) return json({ error: "That workstation is already disconnected or was not found." }, 404);
  await admin.from("developer_remote_commands").update({ status: "cancelled", completed_at: nowIso(), payload: {} })
    .eq("device_id", deviceId).in("status", ["queued", "claimed"]);
  // Clear stored session text and permission snapshots when a device is revoked.
  await admin.from("developer_remote_snapshots").delete().eq("device_id", deviceId);
  await admin.from("developer_remote_events").delete().eq("device_id", deviceId);
  await admin.from("developer_project_events").insert({
    organization_id: auth.project.organization_id,
    project_id: auth.project.id,
    actor_type: "user",
    actor_label: auth.user.email ?? "Project admin",
    event_type: "remote_device_revoked",
    summary: "Remote access for " + device.device_name + " was revoked.",
    metadata: { device_id: device.id }
  });
  return json({ ok: true, revoked: true });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST for remote bridge actions." }, 405);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON body." }, 400); }
  try {
    switch (body?.action) {
      case "create_pair_code": return await createPairCode(req, body);
      case "pair_device": return await pairDevice(body);
      case "poll": return await poll(req, body);
      case "complete_command": return await completeCommand(req, body);
      case "list_state": return await listState(req, body);
      case "queue_command": return await queueCommand(req, body);
      case "revoke_device": return await revokeDevice(req, body);
      default: return json({ error: "Unknown remote bridge action." }, 400);
    }
  } catch {
    return json({ error: "The remote bridge could not complete this request." }, 500);
  }
});
