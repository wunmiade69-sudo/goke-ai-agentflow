import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle, CheckCircle2, ExternalLink, Flag, LoaderCircle, MessageSquare, Sparkles,
  RefreshCw, Send, ShieldCheck, X
} from "lucide-react";
import { supabase } from "./lib/supabase";
import { AgentflowGatewayClient } from "../reference-modules/ai-identity-and-channels/src/lib/agentflow-channel-client";
import "./x-engagement.css";

type XChannel = {
  id: string;
  display_name: string;
  channel_type: string;
  status: string;
  settings: Record<string, unknown> | null;
};
type XCommunity = {
  id: string;
  channel_id: string;
  platform_space_id: string | null;
  display_name: string;
  status: string;
};
type XPolicy = {
  enabled: boolean;
  track_members: boolean;
  publish_posts: boolean;
  reply_comments: boolean;
  detect_spam: boolean;
  delete_spam: boolean;
  restrict_members: boolean;
  create_campaigns: boolean;
  award_points: boolean;
  approval_required_actions: string[];
  updated_by?: string | null;
};
type XMessage = {
  id: string;
  conversation_id: string;
  direction: string;
  content: string;
  metadata: Record<string, unknown> | null;
  created_at: string;
  delivery_status: string | null;
};
type XMention = {
  id: string;
  conversationId: string;
  tweetId: string;
  authorName: string;
  content: string;
  createdAt: string;
  hasReply: boolean;
};
type XOperatorReport = {
  action: "summary" | "queue";
  account?: string;
  periodDays?: number;
  inboundMentions?: number;
  outboundRepliesAndPosts?: number;
  pendingApprovals?: number;
  lastSyncedAt?: string | null;
  moreMentionsToSync?: boolean;
  pendingCount?: number;
  pendingActions?: Array<{ id: string; type: string; createdAt: string }>;
  note?: string;
};

type Props = { organizationId: string; currentUserId: string; role: string };

const flagReasons = [
  { value: "spam", label: "Spam" },
  { value: "scam", label: "Scam" },
  { value: "phishing", label: "Phishing" },
  { value: "harassment", label: "Harassment" },
  { value: "abuse", label: "Abuse" },
  { value: "flooding", label: "Flooding" },
  { value: "suspicious_link", label: "Suspicious link" },
  { value: "other", label: "Other" }
] as const;
type XFlagReason = typeof flagReasons[number]["value"];

function gatewayClient() {
  return new AgentflowGatewayClient({
    supabaseUrl: import.meta.env.VITE_SUPABASE_URL,
    getAccessToken: async () => (await supabase.auth.getSession()).data.session?.access_token ?? null
  });
}
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : {};
}
function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Date unavailable"
    : new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(date);
}
function xUsername(channel: XChannel | null) {
  return String(channel?.settings?.x_username ?? "").replace(/^@/, "");
}

export default function XEngagementPanel({ organizationId, currentUserId, role }: Props) {
  const [channels, setChannels] = useState<XChannel[]>([]);
  const [communities, setCommunities] = useState<XCommunity[]>([]);
  const [channelId, setChannelId] = useState("");
  const [community, setCommunity] = useState<XCommunity | null>(null);
  const [policy, setPolicy] = useState<XPolicy | null>(null);
  const [mentions, setMentions] = useState<XMention[]>([]);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [optInConfirmed, setOptInConfirmed] = useState<Record<string, boolean>>({});
  const [flagTypes, setFlagTypes] = useState<Record<string, string>>({});
  const [postText, setPostText] = useState("");
  const [publishRequestId, setPublishRequestId] = useState(() => crypto.randomUUID());
  const [publishConfirmed, setPublishConfirmed] = useState(false);
  const [loading, setLoading] = useState(true);
  const [inboxLoading, setInboxLoading] = useState(false);
  const [busyAction, setBusyAction] = useState("");
  const [savingPolicy, setSavingPolicy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [operatorReport, setOperatorReport] = useState<XOperatorReport | null>(null);

  const selectedChannel = useMemo(
    () => channels.find((item) => item.id === channelId) ?? null,
    [channels, channelId]
  );
  const accountName = xUsername(selectedChannel);
  const canReply = community?.status === "active" && policy?.enabled === true && policy.reply_comments === true;
  const canPublish = community?.status === "active" && policy?.enabled === true && policy.publish_posts === true;

  async function loadChannels() {
    setLoading(true);
    setError("");
    const [channelResult, communityResult] = await Promise.all([
      supabase.from("channels")
        .select("id,display_name,channel_type,status,settings")
        .eq("organization_id", organizationId)
        .eq("channel_type", "x")
        .order("created_at", { ascending: false })
        .limit(50),
      supabase.from("community_spaces")
        .select("id,channel_id,platform_space_id,display_name,status")
        .eq("organization_id", organizationId)
        .eq("space_type", "x_account")
        .limit(100)
    ]);
    if (channelResult.error || communityResult.error) {
      setError("X engagement data could not be loaded: " + (channelResult.error?.message ?? communityResult.error?.message));
      setChannels([]);
      setCommunities([]);
      setLoading(false);
      return;
    }
    const nextChannels = (channelResult.data ?? []) as XChannel[];
    setChannels(nextChannels);
    setCommunities((communityResult.data ?? []) as XCommunity[]);
    const nextId = nextChannels.some((item) => item.id === channelId)
      ? channelId
      : nextChannels.find((item) => item.status === "connected")?.id ?? nextChannels[0]?.id ?? "";
    setChannelId(nextId);
    setLoading(false);
  }

  async function loadInbox(selectedId: string) {
    if (!selectedId) {
      setOperatorReport(null);
      setCommunity(null);
      setPolicy(null);
      setMentions([]);
      return;
    }
    setInboxLoading(true);
    setOperatorReport(null);
    setError("");
    const foundCommunity = communities.find((item) => item.channel_id === selectedId) ?? null;
    setCommunity(foundCommunity);
    let nextPolicy: XPolicy | null = null;
    if (foundCommunity) {
      const { data, error: policyError } = await supabase.from("community_channel_policies")
        .select("*")
        .eq("organization_id", organizationId)
        .eq("community_id", foundCommunity.id)
        .maybeSingle();
      if (policyError) {
        setError("X permissions could not be loaded: " + policyError.message);
      } else {
        nextPolicy = data as XPolicy | null;
      }
    }
    setPolicy(nextPolicy);

    const { data: conversationRows, error: conversationError } = await supabase.from("conversations")
      .select("id,customer_id")
      .eq("organization_id", organizationId)
      .eq("channel_id", selectedId)
      .order("last_message_at", { ascending: false })
      .limit(100);
    if (conversationError) {
      setError("X conversations could not be loaded: " + conversationError.message);
      setMentions([]);
      setInboxLoading(false);
      return;
    }
    const conversationIds = (conversationRows ?? []).map((item) => item.id as string);
    if (!conversationIds.length) {
      setMentions([]);
      setInboxLoading(false);
      return;
    }

    const { data: messageRows, error: messageError } = await supabase.from("messages")
      .select("id,conversation_id,direction,content,metadata,created_at,delivery_status")
      .eq("organization_id", organizationId)
      .eq("provider", "x")
      .in("conversation_id", conversationIds)
      .order("created_at", { ascending: false })
      .limit(300);
    if (messageError) {
      setError("X mention messages could not be loaded: " + messageError.message);
      setMentions([]);
      setInboxLoading(false);
      return;
    }

    const messages = (messageRows ?? []) as XMessage[];
    const inbound = messages.filter((item) => item.direction === "inbound" && String(record(item.metadata).external_event_id ?? "").length > 0);
    const outbound = messages.filter((item) => item.direction === "outbound");
    const customerIds = [...new Set((conversationRows ?? []).map((item) => item.customer_id).filter(Boolean) as string[])];
    let customerNames = new Map<string, string>();
    if (customerIds.length) {
      const { data: customers } = await supabase.from("customers")
        .select("id,full_name")
        .eq("organization_id", organizationId)
        .in("id", customerIds);
      customerNames = new Map((customers ?? []).map((item) => [item.id as string, String(item.full_name ?? "X user")]));
    }
    const conversationMap = new Map((conversationRows ?? []).map((item) => [item.id as string, item]));
    const seen = new Set<string>();
    const nextMentions: XMention[] = [];
    for (const item of inbound) {
      const metadata = record(item.metadata);
      const tweetId = String(metadata.external_event_id ?? "");
      if (!tweetId || seen.has(tweetId)) continue;
      seen.add(tweetId);
      const conversation = conversationMap.get(item.conversation_id);
      const hasReply = outbound.some((reply) => {
        return reply.conversation_id === item.conversation_id
          && String(record(reply.metadata).reply_to_tweet_id ?? "") === tweetId;
      });
      nextMentions.push({
        id: item.id,
        conversationId: item.conversation_id,
        tweetId,
        authorName: conversation?.customer_id ? customerNames.get(String(conversation.customer_id)) ?? "X user" : "X user",
        content: item.content,
        createdAt: item.created_at,
        hasReply
      });
    }
    setMentions(nextMentions);
    setInboxLoading(false);
  }

  useEffect(() => { void loadChannels(); }, [organizationId]);
  useEffect(() => { void loadInbox(channelId); }, [channelId, organizationId, communities.length]);

  async function refreshAll() {
    await loadChannels();
    if (channelId) await loadInbox(channelId);
  }

  async function syncMentions() {
    if (!selectedChannel || selectedChannel.status !== "connected") return;
    setBusyAction("sync");
    setError("");
    setNotice("");
    try {
      const result = await gatewayClient().syncXMentions(channelId);
      if (!result.ok) throw new Error("X mentions could not be synchronized.");
      setNotice(result.baselineEstablished
        ? "Initial mention baseline established. Future syncs will bring new mentions into this review inbox."
        : result.retryPending
          ? "Some mentions could not be saved. The sync position was held so this page can be safely retried."
          : result.moreAvailable
            ? "This page was imported. Older mention pages remain; press Sync mentions again to continue without skipping events."
            : "X mention sync completed. New items are ready for owner/admin review; no automatic replies were sent.");
      await loadChannels();
      await loadInbox(channelId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "X mention sync failed.");
    } finally {
      setBusyAction("");
    }
  }

  async function loadOperatorReport(action: "summary" | "queue") {
    if (!selectedChannel || selectedChannel.status !== "connected") return;
    setBusyAction("ops:" + action);
    setError("");
    setNotice("");
    try {
      const result = await gatewayClient().getXOperatorInsights(channelId, action);
      if (!result.ok) throw new Error("X operator report could not be loaded.");
      setOperatorReport(result);
      setNotice(action === "summary" ? "X seven-day activity summary loaded from the protected operations endpoint." : "The read-only X approval queue is up to date.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "X operator report could not be loaded.");
    } finally {
      setBusyAction("");
    }
  }

  async function updateCommunityStatus(status: "active" | "paused") {
    if (!community) return;
    setBusyAction("community-status");
    setError("");
    setNotice("");
    const { data, error: updateError } = await supabase.from("community_spaces")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("organization_id", organizationId)
      .eq("id", community.id)
      .select("id,channel_id,platform_space_id,display_name,status")
      .single();
    if (updateError || !data) {
      setError("X community status could not be updated: " + (updateError?.message ?? "No updated community returned."));
    } else {
      setCommunity(data as XCommunity);
      setNotice(status === "paused"
        ? "X community paused. Mention sync and all public actions are disabled."
        : "X community resumed. Owner-controlled actions remain subject to their individual permission switches.");
    }
    setBusyAction("");
  }

  async function updatePermission(field: "enabled" | "reply_comments" | "publish_posts", value: boolean) {
    if (!community) return;
    setSavingPolicy(field);
    setError("");
    setNotice("");
    const next: XPolicy & { organization_id: string; community_id: string; updated_by: string } = {
      organization_id: organizationId,
      community_id: community.id,
      enabled: field === "enabled" ? value : policy?.enabled ?? true,
      track_members: policy?.track_members ?? true,
      publish_posts: field === "publish_posts" ? value : policy?.publish_posts ?? false,
      reply_comments: field === "reply_comments" ? value : policy?.reply_comments ?? false,
      detect_spam: policy?.detect_spam ?? false,
      delete_spam: policy?.delete_spam ?? false,
      restrict_members: policy?.restrict_members ?? false,
      create_campaigns: policy?.create_campaigns ?? false,
      award_points: policy?.award_points ?? false,
      approval_required_actions: policy?.approval_required_actions ?? ["publish_post", "reply_comment", "delete_spam", "restrict_member"],
      updated_by: currentUserId
    };
    const { error: saveError } = await supabase.from("community_channel_policies")
      .upsert(next, { onConflict: "community_id" });
    if (saveError) {
      setError("X permission could not be saved: " + saveError.message);
    } else {
      setPolicy(next);
      setNotice(field === "reply_comments"
        ? (value ? "AI-assisted X reply drafts and owner-approved replies are enabled. Each response still requires explicit opt-in and an owner/admin send action." : "X replies and AI drafting are disabled.")
        : (value ? "Manual X publishing is enabled. Each post still requires explicit confirmation." : "Manual X publishing is disabled."));
    }
    setSavingPolicy("");
  }

  async function generateAiReplyDraft(mention: XMention) {
    if (!optInConfirmed[mention.tweetId]) {
      setError("Confirm that this person wants a response before generating an AI draft.");
      return;
    }
    setBusyAction("ai-draft:" + mention.tweetId);
    setError("");
    setNotice("");
    try {
      const result = await gatewayClient().generateXReplyDraft({
        channelId,
        tweetId: mention.tweetId,
        confirmedOptIn: true
      });
      if (!result.ok || !result.draft?.trim()) throw new Error("The AI did not return a usable reply draft.");
      setReplyDrafts((old) => ({ ...old, [mention.tweetId]: result.draft }));
      setNotice("Business-aware AI reply drafted from the agent's trusted knowledge. Review and edit it before sending.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The AI reply draft could not be generated.");
    } finally {
      setBusyAction("");
    }
  }

  async function sendManualReply(event: FormEvent, mention: XMention) {
    event.preventDefault();
    const text = String(replyDrafts[mention.tweetId] ?? "").trim();
    if (!text || !optInConfirmed[mention.tweetId]) return;
    setBusyAction("reply:" + mention.tweetId);
    setError("");
    setNotice("");
    try {
      const result = await gatewayClient().replyToXMention({
        channelId,
        tweetId: mention.tweetId,
        text,
        confirmedOptIn: true
      });
      if (!result.ok) throw new Error("X did not confirm the reply.");
      setNotice(result.duplicate ? "This reply was already recorded; no second reply was sent." : "Manual reply published to X.");
      setReplyDrafts((old) => ({ ...old, [mention.tweetId]: "" }));
      setOptInConfirmed((old) => ({ ...old, [mention.tweetId]: false }));
      await loadInbox(channelId);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The X reply could not be sent.");
    } finally {
      setBusyAction("");
    }
  }

  async function flagMention(mention: XMention) {
    const detectionType = flagTypes[mention.tweetId] || "other";
    setBusyAction("flag:" + mention.tweetId);
    setError("");
    setNotice("");
    try {
      const result = await gatewayClient().flagXMention({ channelId, tweetId: mention.tweetId, detectionType: detectionType as XFlagReason });
      if (!result.ok) throw new Error("The moderation flag could not be saved.");
      setNotice("Mention flagged for owner/admin moderation review. No content was hidden or deleted.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "The moderation flag could not be saved.");
    } finally {
      setBusyAction("");
    }
  }

  async function publishPost(event: FormEvent) {
    event.preventDefault();
    const text = postText.trim();
    if (!text || !publishConfirmed) return;
    setBusyAction("publish");
    setError("");
    setNotice("");
    try {
      const result = await gatewayClient().publishXPost({
        channelId,
        requestId: publishRequestId,
        text,
        confirmedPublish: true
      });
      if (!result.ok) throw new Error("X did not confirm the post.");
      setNotice(result.duplicate ? "This post request was already recorded." : "Your manually approved post was published to X.");
      setPostText("");
      setPublishConfirmed(false);
      setPublishRequestId(crypto.randomUUID());
    } catch (err) {
      setError(err instanceof Error ? err.message : "The X post could not be published.");
    } finally {
      setBusyAction("");
    }
  }

  if (role !== "owner" && role !== "admin") return null;

  return (
    <section id="x-engagement-panel" className="panel xeng-panel">
      <div className="xeng-heading">
        <div>
          <div className="eyebrow">X COMMUNITY OPERATIONS</div>
          <h2>Mentions, replies and publishing</h2>
          <p>Goke can draft replies using your approved business knowledge. An owner/admin reviews, edits and explicitly sends each response.</p>
        </div>
        <div className="xeng-heading-icon"><MessageSquare size={21}/></div>
      </div>

      {error && <div className="xeng-alert error"><AlertCircle size={16}/><span>{error}</span><button onClick={() => setError("")} aria-label="Dismiss error"><X size={14}/></button></div>}
      {notice && <div className="xeng-alert success"><CheckCircle2 size={16}/><span>{notice}</span><button onClick={() => setNotice("")} aria-label="Dismiss notice"><X size={14}/></button></div>}

      {loading ? <div className="xeng-empty"><LoaderCircle className="xeng-spin" size={20}/>Loading X channels…</div> : !channels.length ? (
        <div className="xeng-empty">
          <MessageSquare size={25}/>
          <strong>No X channel connected yet.</strong>
          <span>Connect an X account from Channels first. Once connected, its mentions can be synchronized into this owner/admin inbox.</span>
        </div>
      ) : (
        <>
          <div className="xeng-toolbar">
            <label className="xeng-channel-select">X account
              <select value={channelId} onChange={(event) => setChannelId(event.target.value)}>
                {channels.map((item) => <option key={item.id} value={item.id}>{item.settings?.x_username ? "@" + String(item.settings.x_username).replace(/^@/, "") : item.display_name} · {item.status.replace(/_/g, " ")}</option>)}
              </select>
            </label>
            <button className="button ghost small" onClick={() => void refreshAll()} disabled={loading || inboxLoading}><RefreshCw size={14}/> Refresh</button>
            <button className="button primary small" onClick={() => void syncMentions()} disabled={!selectedChannel || selectedChannel.status !== "connected" || community?.status === "paused" || community?.status === "disconnected" || busyAction === "sync"}>
              {busyAction === "sync" ? <LoaderCircle className="xeng-spin" size={14}/> : <RefreshCw size={14}/>}
              Sync mentions
            </button>
            <button className="button ghost small" onClick={() => void loadOperatorReport("summary")} disabled={!selectedChannel || selectedChannel.status !== "connected" || community?.status !== "active" || busyAction.startsWith("ops:")}>
              {busyAction === "ops:summary" ? <LoaderCircle className="xeng-spin" size={14}/> : null} 7-day summary
            </button>
            <button className="button ghost small" onClick={() => void loadOperatorReport("queue")} disabled={!selectedChannel || selectedChannel.status !== "connected" || community?.status !== "active" || busyAction.startsWith("ops:")}>
              {busyAction === "ops:queue" ? <LoaderCircle className="xeng-spin" size={14}/> : null} Approval queue
            </button>
          </div>

          {selectedChannel?.status !== "connected" && <div className="xeng-alert warning"><AlertCircle size={16}/><span>This X channel is not connected. Reconnect it in Channels before synchronizing or publishing.</span></div>}
          {(community?.status === "paused" || community?.status === "disconnected") && <div className="xeng-alert warning"><AlertCircle size={16}/><span>This X community is paused or disconnected. Resume it in Community Operations before syncing or sending content.</span></div>}

          {operatorReport && (
            <section className="xeng-ops-report" aria-live="polite">
              <div className="xeng-ops-report-heading">
                <div><strong>{operatorReport.action === "summary" ? "X activity · last 7 days" : "X approval queue"}</strong><span>{operatorReport.account || accountName || "Connected X account"} · {operatorReport.note}</span></div>
                <button className="button ghost tiny" type="button" onClick={() => setOperatorReport(null)}>Dismiss</button>
              </div>
              {operatorReport.action === "summary" ? (
                <div className="xeng-ops-stats">
                  <div><span>Recorded inbound mentions</span><strong>{operatorReport.inboundMentions ?? 0}</strong></div>
                  <div><span>Recorded replies and posts</span><strong>{operatorReport.outboundRepliesAndPosts ?? 0}</strong></div>
                  <div><span>Pending approvals</span><strong>{operatorReport.pendingApprovals ?? 0}</strong></div>
                  <div><span>Last synced</span><strong>{operatorReport.lastSyncedAt ? formatDate(operatorReport.lastSyncedAt) : "Not recorded"}</strong></div>
                </div>
              ) : (
                <>
                  <div className="xeng-queue-count"><strong>{operatorReport.pendingCount ?? 0}</strong><span>pending action(s)</span></div>
                  {(operatorReport.pendingActions ?? []).length ? (
                    <div className="xeng-queue-list">
                      {operatorReport.pendingActions!.map((item) => <div key={item.id}><span><strong>{item.type.replace(/_/g, " ")}</strong><small>{formatDate(item.createdAt)}</small></span><code>{item.id}</code></div>)}
                    </div>
                  ) : <p className="xeng-queue-empty">No actions are waiting for approval.</p>}
                  <small className="xeng-queue-note">Read-only queue. Use the existing review controls to approve or send an action.</small>
                </>
              )}
              {operatorReport.moreMentionsToSync && <p className="xeng-queue-note">Additional mention pages remain. Use Sync mentions to continue safely.</p>}
            </section>
          )}

          {community && (
            <div className="xeng-permissions">
              <div className="xeng-permissions-copy">
                <strong>Owner-controlled permissions</strong>
                <span>These controls apply only to the selected X account. Enabling a permission does not send anything on its own.</span>
                <button className="button ghost small" type="button" onClick={() => void updateCommunityStatus(community.status === "paused" ? "active" : "paused")} disabled={busyAction === "community-status"}>
                  {busyAction === "community-status" ? <LoaderCircle className="xeng-spin" size={13}/> : <ShieldCheck size={13}/>}
                  {community.status === "paused" ? "Resume community" : "Pause community"}
                </button>
              </div>
              <label className="xeng-toggle">
                <span><strong>Enable X community controls</strong><small>Master switch for this account's owner-controlled engagement tools.</small></span>
                <input type="checkbox" checked={policy?.enabled === true} disabled={savingPolicy === "enabled"} onChange={(event) => void updatePermission("enabled", event.target.checked)}/>
              </label>
              <label className="xeng-toggle">
                <span><strong>Allow AI-assisted replies</strong><small>AI drafts use trusted business knowledge; an owner/admin must approve and send each reply.</small></span>
                <input type="checkbox" checked={canReply} disabled={savingPolicy === "reply_comments"} onChange={(event) => void updatePermission("reply_comments", event.target.checked)}/>
              </label>
              <label className="xeng-toggle">
                <span><strong>Allow manual posts</strong><small>Every public post requires a separate owner/admin confirmation.</small></span>
                <input type="checkbox" checked={canPublish} disabled={savingPolicy === "publish_posts"} onChange={(event) => void updatePermission("publish_posts", event.target.checked)}/>
              </label>
            </div>
          )}

          {!community && <div className="xeng-alert warning"><AlertCircle size={16}/><span>The X community record will be created the first time you synchronize mentions. Run Sync mentions to finish setup.</span></div>}

          <div className="xeng-section-title">
            <div><strong>Recent mentions</strong><span>{mentions.length} inbox items loaded · up to 100 mentions fetched per sync page</span></div>
            <span className="xeng-human-badge"><ShieldCheck size={13}/> AI-assisted · owner approved</span>
          </div>

          {inboxLoading ? <div className="xeng-empty"><LoaderCircle className="xeng-spin" size={18}/>Loading mentions…</div> : !mentions.length ? (
            <div className="xeng-empty compact"><MessageSquare size={22}/><strong>No mention items in this inbox.</strong><span>Use Sync mentions to check the connected X account. The first sync establishes a baseline and intentionally does not replay older mentions.</span></div>
          ) : (
            <div className="xeng-mentions">
              {mentions.map((mention) => (
                <article className="xeng-mention" key={mention.tweetId}>
                  <div className="xeng-mention-top">
                    <div><strong>{mention.authorName}</strong><time>{formatDate(mention.createdAt)}</time></div>
                    <a href={"https://x.com/i/web/status/" + encodeURIComponent(mention.tweetId)} target="_blank" rel="noreferrer">Open on X <ExternalLink size={13}/></a>
                  </div>
                  <p className="xeng-mention-text">{mention.content}</p>
                  {mention.hasReply ? (
                    <div className="xeng-already-replied"><CheckCircle2 size={15}/> Reply activity is already recorded in this conversation. Check the X thread before sending another response.</div>
                  ) : (
                    <form className="xeng-reply-form" onSubmit={(event) => void sendManualReply(event, mention)}>
                      <div className="xeng-ai-draft-row">
                        <button className="button ghost small" type="button" onClick={() => void generateAiReplyDraft(mention)} disabled={!canReply || selectedChannel?.status !== "connected" || !optInConfirmed[mention.tweetId] || busyAction === "ai-draft:" + mention.tweetId}>
                          {busyAction === "ai-draft:" + mention.tweetId ? <LoaderCircle className="xeng-spin" size={14}/> : <Sparkles size={14}/>} Generate with business knowledge
                        </button>
                        <span>Uses the assigned agent, recent conversation and approved business knowledge.</span>
                      </div>
                      <label>Review and edit reply
                        <textarea
                          value={replyDrafts[mention.tweetId] ?? ""}
                          onChange={(event) => setReplyDrafts((old) => ({ ...old, [mention.tweetId]: event.target.value }))}
                          placeholder="Generate a business-aware draft or write your own reply."
                          maxLength={260}
                          rows={3}
                          disabled={!canReply || selectedChannel?.status !== "connected"}
                        />
                      </label>
                      <div className="xeng-reply-bottom">
                        <span>{(replyDrafts[mention.tweetId] ?? "").length}/260</span>
                        <label className="xeng-consent">
                          <input type="checkbox" checked={Boolean(optInConfirmed[mention.tweetId])} onChange={(event) => setOptInConfirmed((old) => ({ ...old, [mention.tweetId]: event.target.checked }))}/>
                          I confirm this person explicitly requested or clearly indicated they want a response.
                        </label>
                        <button className="button primary small" type="submit" disabled={!canReply || !optInConfirmed[mention.tweetId] || !(replyDrafts[mention.tweetId] ?? "").trim() || busyAction === "reply:" + mention.tweetId}>
                          {busyAction === "reply:" + mention.tweetId ? <LoaderCircle className="xeng-spin" size={14}/> : <Send size={14}/>} Send approved reply
                        </button>
                      </div>
                      {!canReply && <small className="xeng-permission-hint">Enable “Allow manual replies” above before sending.</small>}
                    </form>
                  )}
                  <div className="xeng-flag-row">
                    <label>Flag for review
                      <select value={flagTypes[mention.tweetId] ?? "other"} onChange={(event) => setFlagTypes((old) => ({ ...old, [mention.tweetId]: event.target.value }))}>
                        {flagReasons.map((reason) => <option key={reason.value} value={reason.value}>{reason.label}</option>)}
                      </select>
                    </label>
                    <button className="button ghost small" onClick={() => void flagMention(mention)} disabled={busyAction === "flag:" + mention.tweetId}>
                      {busyAction === "flag:" + mention.tweetId ? <LoaderCircle className="xeng-spin" size={14}/> : <Flag size={14}/>} Flag for admin review
                    </button>
                  </div>
                </article>
              ))}
            </div>
          )}

          <form className="xeng-publish" onSubmit={publishPost}>
            <div className="xeng-publish-heading"><div><strong>Publish a new X post</strong><span>Owner/admin-written content only. Publishing always requires explicit confirmation.</span></div><Send size={17}/></div>
            <label>Post text
              <textarea value={postText} onChange={(event) => setPostText(event.target.value)} maxLength={260} rows={3} placeholder="Write the post to publish from the connected X account." disabled={!canPublish || selectedChannel?.status !== "connected"}/>
            </label>
            <div className="xeng-publish-bottom">
              <span>{postText.length}/260</span>
              <label className="xeng-consent">
                <input type="checkbox" checked={publishConfirmed} onChange={(event) => setPublishConfirmed(event.target.checked)}/>
                I approve publishing this exact text publicly from this X account.
              </label>
              <button className="button primary small" type="submit" disabled={!canPublish || !publishConfirmed || !postText.trim() || busyAction === "publish"}>
                {busyAction === "publish" ? <LoaderCircle className="xeng-spin" size={14}/> : <Send size={14}/>} Publish post
              </button>
            </div>
            {!canPublish && <small className="xeng-permission-hint">Enable “Allow manual posts” above before publishing.</small>}
          </form>

          <div className="xeng-footnote"><ShieldCheck size={15}/><span>Replies and posts are sent only after a direct owner/admin action. Flags create a review case; Goke does not automatically like, follow, hide, delete or restrict X content. X API usage may incur separate pay-per-use charges in the connected developer account.</span></div>
        </>
      )}
    </section>
  );
}
