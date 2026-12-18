import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertCircle, CheckCircle2, Copy, Link2, LoaderCircle, Plus, RefreshCw, Send, ShieldCheck, Users, X } from "lucide-react";
import { supabase } from "./lib/supabase";
import { AgentflowGatewayClient } from "../reference-modules/ai-identity-and-channels/src/lib/agentflow-channel-client";
import "./whatsapp-groups.css";

type Channel = { id: string; display_name: string; status: string; settings: Record<string, unknown> | null };
type Group = { id: string; channel_id: string; platform_space_id: string | null; display_name: string; status: string; settings: Record<string, unknown> | null; created_at: string };
type GroupPolicy = { community_id: string; enabled: boolean; track_members: boolean; publish_posts: boolean; reply_comments: boolean };
type Props = { organizationId: string; role: string; currentUserId: string };

const defaultPolicy = (communityId: string): GroupPolicy => ({ community_id: communityId, enabled: true, track_members: true, publish_posts: false, reply_comments: false });
const formatStatus = (value: string) => value.replace(/_/g, " ").replace(/\b\w/g, (x) => x.toUpperCase());

function gatewayClient() {
  return new AgentflowGatewayClient({
    supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
    getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null
  });
}

export default function WhatsAppGroupsPanel({ organizationId, role, currentUserId }: Props) {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [groups, setGroups] = useState<Group[]>([]);
  const [policies, setPolicies] = useState<Record<string, GroupPolicy>>({});
  const [memberCounts, setMemberCounts] = useState<Record<string, number>>({});
  const [channelId, setChannelId] = useState("");
  const [groupId, setGroupId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [confirmedOBA, setConfirmedOBA] = useState(false);
  const [confirmedCloudApi, setConfirmedCloudApi] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [subject, setSubject] = useState("");
  const [description, setDescription] = useState("");
  const [joinApprovalMode, setJoinApprovalMode] = useState<"auto_approve" | "approval_required">("approval_required");
  const [draftMessage, setDraftMessage] = useState("");

  async function load(quiet = false) {
    if (!quiet) setLoading(true);
    setError("");
    const { data: channelRows, error: channelError } = await supabase.from("channels")
      .select("id,display_name,status,settings").eq("organization_id", organizationId)
      .eq("channel_type", "whatsapp").order("created_at", { ascending: false }).limit(100);
    if (channelError) {
      setError("WhatsApp channel records could not be loaded: " + channelError.message);
      setLoading(false);
      return;
    }
    const nextChannels = (channelRows ?? []) as Channel[];
    setChannels(nextChannels);
    const activeChannelId = nextChannels.some((x) => x.id === channelId) ? channelId : nextChannels[0]?.id ?? "";
    setChannelId(activeChannelId);

    const { data: groupRows, error: groupError } = await supabase.from("community_spaces")
      .select("id,channel_id,platform_space_id,display_name,status,settings,created_at")
      .eq("organization_id", organizationId).eq("space_type", "whatsapp_group")
      .order("created_at", { ascending: false }).limit(500);
    if (groupError) {
      setError("WhatsApp group records could not be loaded: " + groupError.message);
      setLoading(false);
      return;
    }
    const nextGroups = (groupRows ?? []) as Group[];
    setGroups(nextGroups);
    const firstGroup = nextGroups.find((x) => x.channel_id === activeChannelId);
    const nextGroupId = nextGroups.some((x) => x.id === groupId && x.channel_id === activeChannelId) ? groupId : firstGroup?.id ?? "";
    setGroupId(nextGroupId);

    if (nextGroups.length) {
      const ids = nextGroups.map((x) => x.id);
      const [policyResult, memberResult] = await Promise.all([
        supabase.from("community_channel_policies").select("community_id,enabled,track_members,publish_posts,reply_comments")
          .eq("organization_id", organizationId).in("community_id", ids),
        supabase.from("community_members").select("community_id,membership_status")
          .eq("organization_id", organizationId).in("community_id", ids).limit(5000)
      ]);
      if (policyResult.error) setError("Group permissions could not be loaded: " + policyResult.error.message);
      const nextPolicies: Record<string, GroupPolicy> = {};
      for (const row of policyResult.data ?? []) nextPolicies[row.community_id] = row as GroupPolicy;
      setPolicies(nextPolicies);
      const counts: Record<string, number> = {};
      for (const row of memberResult.data ?? []) {
        if (["member", "administrator"].includes(row.membership_status)) counts[row.community_id] = (counts[row.community_id] ?? 0) + 1;
      }
      setMemberCounts(counts);
      if (memberResult.error) setError("Observed member counts could not be loaded: " + memberResult.error.message);
    } else {
      setPolicies({});
      setMemberCounts({});
    }
    setLoading(false);
  }

  useEffect(() => { void load(); }, [organizationId]);

  const selectedChannel = channels.find((x) => x.id === channelId) ?? null;
  const selectedGroup = groups.find((x) => x.id === groupId && x.channel_id === channelId) ?? null;
  const channelGroups = useMemo(() => groups.filter((x) => x.channel_id === channelId), [groups, channelId]);
  const enabled = selectedChannel?.settings?.whatsapp_groups_enabled === true;
  const policy = selectedGroup ? policies[selectedGroup.id] ?? defaultPolicy(selectedGroup.id) : null;
  const webhookFields = ["messages", "group_lifecycle_update", "group_participants_update", "group_settings_update", "group_status_update"];

  async function runAction(action: string, payload: Record<string, unknown> = {}) {
    if (!channelId) throw new Error("Select a WhatsApp Cloud API channel first.");
    const result = await gatewayClient().manageWhatsAppGroups({ action, channelId, ...payload });
    if (!result.ok) throw new Error(result.error || result.message || "WhatsApp Groups API request failed.");
    return result;
  }

  async function enableGroups() {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await runAction("enable", { confirmedOBA, confirmedCloudApi });
      setNotice(result.message || "WhatsApp Groups API eligibility was recorded.");
      await load(true);
    } catch (e) { setError(e instanceof Error ? e.message : "Groups API could not be enabled."); }
    finally { setBusy(false); }
  }

  async function refreshGroups() {
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await runAction("list");
      setNotice("Synced " + Number(result.synced ?? 0) + " group records from Meta.");
      await load(true);
    } catch (e) { setError(e instanceof Error ? e.message : "Groups could not be refreshed."); }
    finally { setBusy(false); }
  }

  async function createGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (subject.trim().length < 1 || subject.trim().length > 128) { setError("Group name must be between 1 and 128 characters."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await runAction("create", { subject: subject.trim(), description: description.trim(), joinApprovalMode });
      setNotice(result.message || "Meta accepted the group creation request. The group will appear after its lifecycle webhook.");
      setSubject(""); setDescription(""); setFormOpen(false);
      await load(true);
    } catch (e) { setError(e instanceof Error ? e.message : "Group creation failed."); }
    finally { setBusy(false); }
  }

  async function getInviteLink(group: Group, reset = false) {
    if (!group.platform_space_id) return;
    if (reset && !window.confirm("Reset the invite link? The previous link will stop working.")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await runAction(reset ? "reset_invite_link" : "invite_link", { groupId: group.platform_space_id });
      if (result.inviteLink) {
        await navigator.clipboard.writeText(result.inviteLink).catch(() => undefined);
        setNotice((reset ? "New invite link generated." : "Invite link retrieved.") + " The link was copied when clipboard access was available.");
      } else setNotice("No invite link was returned by Meta.");
      await load(true);
    } catch (e) { setError(e instanceof Error ? e.message : "Invite link could not be retrieved."); }
    finally { setBusy(false); }
  }

  async function sendGroupMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedGroup?.platform_space_id || !policy?.publish_posts) return;
    if (!window.confirm("Send this message to " + selectedGroup.display_name + "?")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      await runAction("send_message", { groupId: selectedGroup.platform_space_id, message: draftMessage.trim(), idempotencyKey: crypto.randomUUID() });
      setDraftMessage("");
      setNotice("Message sent to the WhatsApp group and recorded in the action audit.");
      await load(true);
    } catch (e) { setError(e instanceof Error ? e.message : "Group message could not be sent."); }
    finally { setBusy(false); }
  }

  async function savePolicyFor(group: Group, current: GroupPolicy, key: "track_members" | "publish_posts" | "reply_comments", value: boolean) {
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    const next = { ...current, [key]: value, organization_id: organizationId, updated_by: currentUserId, updated_at: new Date().toISOString() };
    const { error: saveError } = await supabase.from("community_channel_policies").upsert(next, { onConflict: "community_id" });
    if (saveError) setError("Group permission was not saved: " + saveError.message);
    else {
      setPolicies((old) => ({ ...old, [group.id]: next }));
      setNotice(key === "track_members" ? (value ? "Participant tracking enabled." : "Participant tracking disabled.") : key === "publish_posts" ? (value ? "Group posting permission enabled." : "Group posting permission disabled.") : (value ? "AI replies to direct mentions and replies enabled." : "AI group replies disabled."));
    }
    setBusy(false);
  }

  if (role !== "owner" && role !== "admin") return null;
  if (loading) return <section className="panel whatsapp-groups-panel"><div className="wa-groups-loading"><LoaderCircle size={18} className="wa-spin"/> Loading WhatsApp Groups API…</div></section>;

  return <section id="whatsapp-groups-panel" className="panel whatsapp-groups-panel">
    <div className="wa-groups-heading"><div><div className="eyebrow">WHATSAPP GROUPS API</div><h2>Manage official WhatsApp groups</h2><p>Create API-managed groups, track observed participants, manage invite links and send approved text updates.</p></div><div className={"wa-groups-state " + (enabled ? "enabled" : "disabled")}>{enabled ? "Eligibility enabled" : "Not enabled"}</div></div>
    {error && <div className="notice error"><AlertCircle size={15}/><span>{error}</span><button className="wa-close" onClick={() => setError("")} aria-label="Close error"><X size={14}/></button></div>}
    {notice && <div className="notice success"><CheckCircle2 size={15}/><span>{notice}</span><button className="wa-close" onClick={() => setNotice("")} aria-label="Close notice"><X size={14}/></button></div>}

    {!channels.length ? <div className="wa-empty"><AlertCircle size={21}/><strong>No WhatsApp Cloud API channel is configured.</strong><span>Connect and verify a WhatsApp Business Cloud API number in Channels before setting up Groups API.</span></div> : <>
      <div className="wa-channel-toolbar"><label>WhatsApp channel<select value={channelId} onChange={(e) => { setChannelId(e.target.value); setGroupId(groups.find((x) => x.channel_id === e.target.value)?.id ?? ""); }}>
        {channels.map((channel) => <option key={channel.id} value={channel.id}>{channel.display_name} · {formatStatus(channel.status)}</option>)}
      </select></label><button className="button ghost small" onClick={() => void load(true)} disabled={busy}><RefreshCw size={14}/> Refresh records</button></div>
      {selectedChannel?.status !== "connected" && <div className="wa-warning"><AlertCircle size={16}/><span>This number is not fully connected yet. Finish Meta webhook verification in Channels before using Groups API.</span></div>}
      {!enabled && <div className="wa-eligibility">
        <div className="wa-eligibility-copy"><ShieldCheck size={20}/><div><strong>Confirm Meta Groups API eligibility</strong><p>Meta restricts Groups API access. This must be an Official Business Account (OBA) using a WhatsApp Cloud API number, not the WhatsApp Business app or a coexistence connection. Meta validates eligibility on each API call.</p></div></div>
        <label className="wa-check"><input type="checkbox" checked={confirmedOBA} onChange={(e) => setConfirmedOBA(e.target.checked)}/> This WhatsApp business is an Official Business Account.</label>
        <label className="wa-check"><input type="checkbox" checked={confirmedCloudApi} onChange={(e) => setConfirmedCloudApi(e.target.checked)}/> This number uses WhatsApp Cloud API and is not an app/coexistence connection.</label>
        <button className="button primary small" onClick={() => void enableGroups()} disabled={busy || !confirmedOBA || !confirmedCloudApi || selectedChannel?.status !== "connected"}>{busy ? "Saving…" : "Enable Groups API"}</button>
      </div>}
      {enabled && <>
        <div className="wa-enabled-note"><CheckCircle2 size={16}/><span>Eligibility acknowledgement is saved. Subscribe to these fields in your Meta app's Webhooks settings for the WhatsApp Business Account. Group creation and outbound actions may work before webhook subscription, but participant tracking and automatic group registration need these events.</span></div>
        <div className="wa-webhook-fields">{webhookFields.map((field) => <code key={field}>{field}</code>)}</div>
        <div className="wa-groups-toolbar"><div><strong>{channelGroups.length} registered groups</strong><small>Groups created by this Cloud API number or returned by Meta's active-groups endpoint.</small></div>
          <div className="wa-toolbar-actions"><button className="button ghost small" onClick={() => void refreshGroups()} disabled={busy}><RefreshCw size={14}/> Sync from Meta</button><button className="button primary small" onClick={() => setFormOpen((x) => !x)} disabled={busy}><Plus size={14}/> Create group</button></div>
        </div>
        {formOpen && <form className="wa-group-form" onSubmit={createGroup}>
          <label>Group name<input value={subject} onChange={(e) => setSubject(e.target.value)} maxLength={128} required placeholder="e.g. Goke customer community"/></label>
          <label>Description<textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} maxLength={2048} placeholder="What is this group for?"/></label>
          <label>Who can join<select value={joinApprovalMode} onChange={(e) => setJoinApprovalMode(e.target.value as "auto_approve" | "approval_required")}><option value="approval_required">Require admin approval</option><option value="auto_approve">Allow invite-link joins automatically</option></select></label>
          <div className="wa-form-actions"><button type="button" className="button ghost small" onClick={() => setFormOpen(false)}>Cancel</button><button className="button primary small" disabled={busy}>{busy ? "Submitting…" : "Create API group"}</button></div>
        </form>}
        {channelGroups.length ? <div className="wa-group-list">{channelGroups.map((group) => {
          const inviteLink = typeof group.settings?.invite_link === "string" ? group.settings.invite_link : "";
          const groupPolicy = policies[group.id] ?? defaultPolicy(group.id);
          const observed = memberCounts[group.id] ?? 0;
          return <article className="wa-group-card" key={group.id}>
            <div className="wa-group-card-head"><div className="wa-group-symbol"><Users size={18}/></div><div className="grow"><strong>{group.display_name}</strong><small>{observed} observed participants · {formatStatus(group.status)}</small></div><span className={"wa-status " + group.status}>{formatStatus(group.status)}</span></div>
            {group.status === "pending_setup" && <p className="wa-pending-hint">Waiting for Meta's group lifecycle webhook to return the group ID and invite link.</p>}
            {inviteLink && <div className="wa-invite-link"><Link2 size={14}/><a href={inviteLink} target="_blank" rel="noreferrer">Open invite link</a><button className="button ghost tiny" onClick={() => { void navigator.clipboard.writeText(inviteLink).then(() => setNotice("Invite link copied.")); }}><Copy size={13}/> Copy</button></div>}
            <div className="wa-group-actions">{group.platform_space_id && <button className="button ghost small" onClick={() => void getInviteLink(group)} disabled={busy}><Link2 size={13}/> Get invite</button>}{group.platform_space_id && inviteLink && <button className="button ghost small" onClick={() => void getInviteLink(group, true)} disabled={busy}>Reset invite</button>}</div>
            <div className="wa-group-policy">
              <label><input type="checkbox" checked={groupPolicy.track_members} disabled={busy || group.status !== "active"} onChange={(e) => void savePolicyFor(group, groupPolicy, "track_members", e.target.checked)}/> Track observed participants and activity</label>
              <label><input type="checkbox" checked={groupPolicy.publish_posts} disabled={busy || group.status !== "active"} onChange={(e) => void savePolicyFor(group, groupPolicy, "publish_posts", e.target.checked)}/> Allow owner/admin group posting</label>
              <label><input type="checkbox" checked={groupPolicy.reply_comments} disabled={busy || group.status !== "active"} onChange={(e) => void savePolicyFor(group, groupPolicy, "reply_comments", e.target.checked)}/> Let the agent reply to direct mentions and replies</label>
            </div>
          </article>;
        })}</div> : <div className="wa-empty"><Users size={22}/><strong>No API-managed groups are registered.</strong><span>Create a group or sync active groups from Meta. AgentFlow cannot import or take over existing consumer WhatsApp groups or Communities.</span></div>}
        {selectedGroup?.platform_space_id && policy?.publish_posts && <form className="wa-send-form" onSubmit={sendGroupMessage}>
          <label>Send a text update<select value={groupId} onChange={(e) => setGroupId(e.target.value)}>{channelGroups.filter((x) => x.status === "active" && x.platform_space_id).map((group) => <option key={group.id} value={group.id}>{group.display_name}</option>)}</select></label>
          <textarea value={draftMessage} onChange={(e) => setDraftMessage(e.target.value)} rows={3} maxLength={4000} placeholder="Write a message for this group…" required/>
          <div className="wa-send-footer"><small>This sends immediately after your confirmation and is recorded in the action audit. Wait for at least one participant to join before sending.</small><button className="button primary small" disabled={busy || !draftMessage.trim()}><Send size={14}/> {busy ? "Sending…" : "Send to group"}</button></div>
        </form>}
      </>}
    </>}
    <div className="wa-groups-footnote">Groups API is not a bridge into ordinary WhatsApp groups or WhatsApp Communities. It can create and manage only the groups Meta permits for this Cloud API number, and the documented capacity is limited to eight participants per group. Observed participant counts are based on delivered events, not a guaranteed full export.</div>
  </section>;
}
