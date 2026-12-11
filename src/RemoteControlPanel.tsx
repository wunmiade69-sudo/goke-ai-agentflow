import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertTriangle, Check, CheckCircle2, Clock3, Copy, Laptop, LoaderCircle,
  Plus, RefreshCw, Send, ShieldAlert, Square, Wifi, WifiOff, XCircle
} from "lucide-react";
import { supabase } from "./lib/supabase";
import "./remote-control.css";

type RemoteDevice = {
  id: string; device_name: string; status: "active" | "revoked" | "expired";
  token_prefix: string; created_at: string; last_seen_at: string | null;
  expires_at: string; revoked_at: string | null;
};
type RemoteSession = {
  session_id: string; title: string; status: "running" | "idle" | "interrupted" | "error";
  created_at: string | null; updated_at: string | null;
};
type RemotePermission = {
  session_id: string; request_id: string; action: string; resources: string[];
  message: string; requested_at: string | null;
};
type RemoteSnapshot = {
  device_id: string; workspace_label: string; sessions: RemoteSession[];
  pending_permissions: RemotePermission[]; updated_at: string;
};
type RemoteEvent = {
  id: string; device_id: string; session_id: string | null; event_type: string;
  summary: string; metadata: Record<string, unknown>; created_at: string;
};

async function invokeBridge(action: string, body: Record<string, unknown>) {
  const { data, error } = await supabase.functions.invoke("agentflow-remote-bridge", { body: { action, ...body } });
  if (error) throw new Error(error.message || "Goke remote bridge request failed.");
  if (data?.error) throw new Error(String(data.error));
  return data;
}
function timeLabel(value: string | null | undefined) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
}
function isDeviceOnline(device: RemoteDevice) {
  if (device.status !== "active" || !device.last_seen_at) return false;
  return Date.now() - new Date(device.last_seen_at).getTime() < 45_000;
}

export default function RemoteControlPanel({
  organizationId, projectId, projectName, role
}: { organizationId: string; projectId: string; projectName: string; role: string }) {
  const [devices, setDevices] = useState<RemoteDevice[]>([]);
  const [snapshots, setSnapshots] = useState<RemoteSnapshot[]>([]);
  const [events, setEvents] = useState<RemoteEvent[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState("");
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [pairCode, setPairCode] = useState("");
  const [pairCodeExpiry, setPairCodeExpiry] = useState("");
  const [deviceName, setDeviceName] = useState("My workstation");
  const [sessionTitle, setSessionTitle] = useState("Goke remote session");
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState("");
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const isAdmin = role === "owner" || role === "admin";
  const selectedDevice = useMemo(() => devices.find((item) => item.id === selectedDeviceId) ?? null, [devices, selectedDeviceId]);
  const selectedSnapshot = useMemo(() => snapshots.find((item) => item.device_id === selectedDeviceId) ?? null, [snapshots, selectedDeviceId]);
  const sessions = selectedSnapshot?.sessions ?? [];
  const permissions = selectedSnapshot?.pending_permissions ?? [];
  const sessionEvents = useMemo(
    () => events.filter((item) => item.device_id === selectedDeviceId && (!selectedSessionId || item.session_id === selectedSessionId)).slice(0, 120),
    [events, selectedDeviceId, selectedSessionId]
  );
  const selectedSession = sessions.find((item) => item.session_id === selectedSessionId) ?? null;
  const sessionStatus = useMemo(() => {
    const latest = events.find((item) => item.device_id === selectedDeviceId && item.session_id === selectedSessionId &&
      ["session.execution.started", "session.execution.succeeded", "session.execution.failed", "session.execution.interrupted", "session.idle"].includes(item.event_type));
    if (latest?.event_type === "session.execution.started") return "running";
    if (latest?.event_type === "session.execution.interrupted") return "interrupted";
    if (latest?.event_type === "session.execution.failed") return "error";
    if (latest) return "idle";
    return selectedSession?.status ?? "idle";
  }, [events, selectedDeviceId, selectedSessionId, selectedSession]);

  const loadState = useCallback(async (quiet = false) => {
    if (!projectId) return;
    if (!quiet) setLoading(true);
    try {
      const data = await invokeBridge("list_state", { organizationId, projectId });
      setDevices((data.devices ?? []) as RemoteDevice[]);
      setSnapshots((data.snapshots ?? []) as RemoteSnapshot[]);
      setEvents((data.events ?? []) as RemoteEvent[]);
      const currentIds = new Set<string>((data.devices ?? []).map((item: RemoteDevice) => item.id));
      if (selectedDeviceId && !currentIds.has(selectedDeviceId)) setSelectedDeviceId("");
      if (!selectedDeviceId) {
        const first = (data.devices ?? []).find((item: RemoteDevice) => item.status === "active");
        if (first) setSelectedDeviceId(first.id);
      }
      setError("");
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Remote workstation state could not be loaded.");
    } finally {
      setLoading(false);
    }
  }, [organizationId, projectId, selectedDeviceId]);

  useEffect(() => {
    void loadState(false);
    const refresh = window.setInterval(() => void loadState(true), 4000);
    return () => window.clearInterval(refresh);
  }, [loadState]);

  useEffect(() => {
    if (sessions.length && !sessions.some((item) => item.session_id === selectedSessionId)) {
      setSelectedSessionId(sessions[0].session_id);
    }
    if (!sessions.length) setSelectedSessionId("");
  }, [selectedDeviceId, selectedSnapshot?.updated_at, sessions, selectedSessionId]);

  async function copyText(value: string, success = "Copied to clipboard.") {
    try {
      await navigator.clipboard.writeText(value);
      setError("");
      setNotice(success);
    } catch {
      setError("Clipboard access is unavailable. Select the text and copy it manually.");
    }
  }

  async function createPairCode() {
    if (!isAdmin) return;
    setBusy("pair"); setNotice(""); setError("");
    try {
      const data = await invokeBridge("create_pair_code", { organizationId, projectId });
      setPairCode(String(data.code ?? ""));
      setPairCodeExpiry(String(data.expires_at ?? ""));
      setNotice("One-time pairing code created. It expires in five minutes and can only be used once.");
    } catch (pairError) {
      setError(pairError instanceof Error ? pairError.message : "Pairing code could not be created.");
    } finally { setBusy(""); }
  }

  async function queueCommand(commandType: string, payload: Record<string, unknown>, label: string) {
    if (!isAdmin || !selectedDeviceId) return null;
    setBusy(commandType); setNotice(""); setError("");
    try {
      const data = await invokeBridge("queue_command", { organizationId, projectId, deviceId: selectedDeviceId, commandType, payload });
      setNotice(label + " queued. The workstation must be online to receive it.");
      await loadState(true);
      return data.command;
    } catch (commandError) {
      setError(commandError instanceof Error ? commandError.message : "Remote command could not be queued.");
      return null;
    } finally { setBusy(""); }
  }

  async function createSession() {
    const title = sessionTitle.trim() || "Goke remote session";
    const result = await queueCommand("session.create", { title }, "New session");
    if (result) setSessionTitle("Goke remote session");
  }
  async function sendPrompt(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedSessionId || !prompt.trim()) return;
    const result = await queueCommand("session.prompt", { session_id: selectedSessionId, text: prompt.trim() }, "Message");
    if (result) setPrompt("");
  }
  async function stopSession() {
    if (!selectedSessionId) return;
    await queueCommand("session.interrupt", { session_id: selectedSessionId }, "Stop request");
  }
  async function replyPermission(permission: RemotePermission, response: "once" | "reject") {
    await queueCommand("permission.reply", {
      session_id: permission.session_id, request_id: permission.request_id, response
    }, response === "once" ? "One-time approval" : "Rejection");
  }
  async function revokeDevice(device: RemoteDevice) {
    if (!isAdmin || !window.confirm("Revoke " + device.device_name + "? This blocks future Goke commands and clears the stored remote session feed. Any OpenCode operation that has already started may continue locally until stopped on the workstation.")) return;
    setBusy("revoke");
    try {
      await invokeBridge("revoke_device", { organizationId, projectId, deviceId: device.id });
      setNotice(device.device_name + " has been revoked.");
      setPairCode("");
      await loadState(true);
    } catch (revokeError) {
      setError(revokeError instanceof Error ? revokeError.message : "Workstation could not be revoked.");
    } finally { setBusy(""); }
  }

  const safeDeviceName = deviceName.replace(/[^a-zA-Z0-9 _.-]/g, "").slice(0, 80) || "My workstation";
  const pairCommand = "node tools/goke-remote-bridge/bridge.mjs pair --app-root '<GOKE_APP_FOLDER>' --workspace '<PROJECT_FOLDER>' --device-name '" + safeDeviceName + "'";

  if (!projectId) return <div className="remote-empty">Select a Developer Studio project before pairing a workstation.</div>;

  return (
    <div className="remote-dashboard">
      <div className="remote-dashboard-header">
        <div>
          <div className="eyebrow">GOKE MOBILE DEVELOPER CONTROL</div>
          <h2>Control OpenCode from your phone</h2>
          <p>Connect Goke to an OpenCode process running on your own workstation. Sessions stay inside the selected project folder.</p>
        </div>
        <div className="remote-dashboard-status">
          {selectedDevice && isDeviceOnline(selectedDevice)
            ? <span className="remote-pill online"><Wifi size={13}/> Workstation online</span>
            : <span className="remote-pill offline"><WifiOff size={13}/> Workstation offline</span>}
          <button className="button ghost small" type="button" onClick={() => void loadState(false)} disabled={loading}><RefreshCw size={14}/> Refresh</button>
        </div>
      </div>

      {(notice || error) && <div className={"remote-feedback " + (error ? "is-error" : "is-success")} role="status">
        {error ? <AlertTriangle size={15}/> : <CheckCircle2 size={15}/>}<span>{error || notice}</span>
      </div>}
      {!isAdmin && <div className="remote-policy"><ShieldAlert size={16}/> Only project owners and admins can pair workstations, send commands or approve OpenCode permissions.</div>}

      <section className="remote-pair-panel">
        <div className="remote-section-title">
          <div><div className="eyebrow">PAIR A TRUSTED DEVICE</div><h3>Workstations</h3></div>
          <span className="remote-count">{devices.length} paired</span>
        </div>
        <div className="remote-device-list">
          {devices.map((device) => <article key={device.id} className={"remote-device " + (selectedDeviceId === device.id ? "selected" : "")}>
            <button type="button" className="remote-device-select" onClick={() => setSelectedDeviceId(device.id)}>
              <span className="remote-device-icon"><Laptop size={18}/></span>
              <span className="remote-device-copy">
                <strong>{device.device_name}</strong>
                <small>{isDeviceOnline(device) ? "Connected · last seen " + timeLabel(device.last_seen_at) : device.status === "active" ? "Offline · last seen " + timeLabel(device.last_seen_at) : "Revoked"}</small>
              </span>
              <span className={"remote-device-state " + (isDeviceOnline(device) ? "online" : "offline")}>{isDeviceOnline(device) ? "Online" : device.status}</span>
            </button>
            {isAdmin && device.status === "active" && <button type="button" className="remote-revoke" onClick={() => void revokeDevice(device)} disabled={busy === "revoke"}>Revoke</button>}
          </article>)}
          {!devices.length && <div className="remote-empty">No workstations are paired with this project yet.</div>}
        </div>

        <div className="remote-pair-form">
          <div>
            <strong>Pair a new workstation</strong>
            <p>Generate a one-time code, then pair the local bridge on the computer that contains the OpenCode project.</p>
          </div>
          <div className="remote-pair-actions">
            <label>Device label<input value={deviceName} onChange={(event) => setDeviceName(event.target.value)} maxLength={80} placeholder="My workstation"/></label>
            <button className="button primary" type="button" onClick={() => void createPairCode()} disabled={!isAdmin || busy === "pair"}>
              {busy === "pair" ? <LoaderCircle className="spin" size={15}/> : <Plus size={15}/>} Generate one-time code
            </button>
          </div>
          {pairCode && <div className="remote-pair-code">
            <div><span className="eyebrow">ONE-TIME PAIRING CODE</span><strong>{pairCode}</strong><small>Expires {timeLabel(pairCodeExpiry)} · usable once only</small></div>
            <button className="button ghost small" type="button" onClick={() => void copyText(pairCode, "Pairing code copied. Do not share it.")}><Copy size={14}/> Copy code</button>
          </div>}
          {pairCode && <div className="remote-setup-commands">
            <div className="remote-command-row"><small>1. Install the local bridge from your Goke repository root</small><code>npm --prefix tools/goke-remote-bridge install</code><button type="button" onClick={() => void copyText("npm --prefix tools/goke-remote-bridge install")}><Copy size={13}/></button></div>
            <div className="remote-command-row"><small>2. Run the pairing command. It will prompt you for the one-time code.</small><code>{pairCommand}</code><button type="button" onClick={() => void copyText(pairCommand, "Pairing command copied. Paste the one-time code only at the terminal prompt.")}><Copy size={13}/></button></div>
            <p>When the terminal asks for the Goke pairing code, paste it there. The code is not written into shell history by this command. The Goke app folder must contain its local Supabase URL and publishable key in .env.local or .env. The workspace folder is the codebase OpenCode should control. The pairing code expires in five minutes.</p>
          </div>}
        </div>
      </section>

      {selectedDevice && <section className="remote-workspace-panel">
        <div className="remote-section-title">
          <div><div className="eyebrow">REMOTE WORKSPACE</div><h3>{selectedSnapshot?.workspace_label || selectedDevice.device_name}</h3></div>
          <span className={"remote-pill " + (isDeviceOnline(selectedDevice) ? "online" : "offline")}>{isDeviceOnline(selectedDevice) ? "Connected" : "Waiting for workstation"}</span>
        </div>
        {!isDeviceOnline(selectedDevice) && <div className="remote-policy"><WifiOff size={15}/> Start the bridge process on the paired workstation. Commands expire after two minutes if not received.</div>}

        <div className="remote-workspace-grid">
          <div className="remote-session-list">
            <div className="remote-subheading"><strong>OpenCode sessions</strong><span>{sessions.length}</span></div>
            <div className="remote-new-session">
              <input value={sessionTitle} onChange={(event) => setSessionTitle(event.target.value)} maxLength={120} aria-label="New session title" placeholder="Session title"/>
              <button type="button" className="button ghost small" onClick={() => void createSession()} disabled={!isAdmin || !isDeviceOnline(selectedDevice) || !!busy}><Plus size={14}/> New</button>
            </div>
            <div className="remote-session-options">
              {sessions.map((session) => <button type="button" key={session.session_id} className={"remote-session-option " + (selectedSessionId === session.session_id ? "active" : "")} onClick={() => setSelectedSessionId(session.session_id)}>
                <span><strong>{session.title}</strong><small>{timeLabel(session.updated_at || session.created_at)}</small></span>
                {selectedSessionId === session.session_id && <Check size={14}/>}
              </button>)}
              {!sessions.length && <div className="remote-empty compact">No sessions found in this workspace. Create one to start.</div>}
            </div>
          </div>

          <div className="remote-session-detail">
            <div className="remote-session-detail-top">
              <div><strong>{selectedSession?.title || "Select a session"}</strong><small>{selectedSession ? selectedSession.session_id : "No session selected"}</small></div>
              {selectedSession && <span className={"remote-pill " + (sessionStatus === "running" ? "online" : sessionStatus === "error" ? "offline" : "")}>{sessionStatus}</span>}
              <button className="button ghost small" type="button" disabled={!isAdmin || !selectedSessionId || !isDeviceOnline(selectedDevice) || !!busy} onClick={() => void stopSession()}><Square size={13}/> Stop</button>
            </div>
            <div className="remote-output" aria-live="polite">
              {sessionEvents.map((item) => <article key={item.id} className={"remote-output-event " + (item.metadata?.stream === "assistant_text" ? "assistant" : "")}>
                <small><span>{item.event_type.replace(/\./g, " ")}</span><time>{timeLabel(item.created_at)}</time></small>
                <p>{item.summary}</p>
              </article>)}
              {!sessionEvents.length && <div className="remote-empty compact">Live session activity will appear here when the bridge is online.</div>}
            </div>
            <form className="remote-prompt-form" onSubmit={sendPrompt}>
              <label htmlFor="remote-session-prompt">Send a message or continue this session</label>
              <textarea id="remote-session-prompt" rows={3} value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={9000} placeholder="Describe the next task or tell OpenCode where to continue…" disabled={!selectedSessionId || !isAdmin}/>
              <div><small>{prompt.length}/9000 · OpenCode's own tool permissions remain active.</small>
                <button className="button primary" type="submit" disabled={!isAdmin || !selectedSessionId || !prompt.trim() || !isDeviceOnline(selectedDevice) || !!busy}><Send size={14}/> Send / continue</button>
              </div>
            </form>
          </div>
        </div>

        <div className="remote-permissions">
          <div className="remote-subheading"><strong><ShieldAlert size={15}/> Permission approvals</strong><span>{permissions.length} pending</span></div>
          {permissions.map((permission) => <article key={permission.request_id} className="remote-permission-card">
            <div><strong>{permission.action}</strong><p>{permission.message || "OpenCode is requesting permission for this action."}</p>
              {permission.resources.length > 0 && <small>{permission.resources.join(" · ")}</small>}
            </div>
            <div className="remote-permission-actions">
              <button type="button" className="button ghost small" onClick={() => void replyPermission(permission, "reject")} disabled={!isAdmin || !isDeviceOnline(selectedDevice) || !!busy}><XCircle size={13}/> Reject</button>
              <button type="button" className="button primary small" onClick={() => void replyPermission(permission, "once")} disabled={!isAdmin || !isDeviceOnline(selectedDevice) || !!busy}><CheckCircle2 size={13}/> Approve once</button>
            </div>
          </article>)}
          {!permissions.length && <div className="remote-empty compact">No OpenCode permission requests are waiting.</div>}
        </div>
      </section>}

      <section className="remote-security-note">
        <ShieldAlert size={16}/>
        <div><strong>Access and safety</strong>
          <p>Goke sends typed prompts and one-time permission decisions only to the paired OpenCode workspace. The bridge opens no inbound shell port, never forwards hidden reasoning or raw tool arguments, and redacts common credential patterns in streamed assistant text.</p>
          <p>Keep OpenCode's native permission prompts enabled. Revoke a workstation immediately if it is lost or no longer trusted. Revocation blocks future commands and clears the stored remote session feed, but cannot guarantee that an operation already running on the workstation will stop. Stop that operation locally if needed.</p>
          <p>Recent remote session activity is visible to project owners/admins. The bridge prunes older events during active heartbeats and clears the session snapshot/feed when a device expires or is revoked.</p>
        </div>
      </section>
      <div className="remote-footnote"><Clock3 size={13}/> Device heartbeat and session state refresh automatically. Last activity: {timeLabel(selectedDevice?.last_seen_at)}. Project: {projectName}.</div>
    </div>
  );
}
