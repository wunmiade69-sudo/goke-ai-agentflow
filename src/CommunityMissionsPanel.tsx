import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "./lib/supabase";
import {
  Award, Check, CheckCircle2, Copy, Gift, LoaderCircle, Pause, Play,
  Plus, RefreshCw, Send, ShieldCheck, Sparkles, Trophy, X
} from "lucide-react";
import "./community-missions.css";

type Community = { id: string; channel_id: string; platform_space_id: string | null; space_type: string; display_name: string; status: string; settings: Record<string, unknown> | null };
type Channel = { id: string; channel_type: string; display_name: string; status: string; settings: Record<string, unknown> | null };
type Policy = { community_id: string; enabled: boolean; create_campaigns: boolean; award_points: boolean };
type Campaign = { id: string; community_id: string; title: string; description: string; campaign_type: string; status: string; starts_at: string | null; ends_at: string | null; created_at: string };
type Task = { id: string; campaign_id: string; task_key: string; title: string; description: string; task_type: string; verification_method: string; points: number; config: Record<string, unknown>; position: number };
type Reward = { id: string; community_id: string; reward_key: string; title: string; description: string; points_cost: number; status: string; inventory_limit: number | null; max_per_member: number; fulfillment_type: string; fulfillment_instructions: string; created_at: string };
type Redemption = { id: string; community_id: string; reward_id: string; member_id: string; points_cost: number; status: string; request_note: string; review_note: string | null; created_at: string; reviewed_at: string | null; fulfilled_at: string | null };
type Member = { id: string; display_name: string | null; username: string | null; external_member_id: string };
type Leader = { member_id: string; display_name: string | null; username: string | null; total_points: number };
type TaskDraft = { localId: string; title: string; description: string; taskType: string; verificationMethod: string; points: string; expectedAnswer: string };
type Props = { organizationId: string; currentUserId: string; role: string };

const statusLabel = (value: string) => value.replace(/_/g, " ").replace(/\b\w/g, (m) => m.toUpperCase());
const fmtDate = (value: string | null) => value ? new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Not scheduled";
const newTask = (): TaskDraft => ({ localId: crypto.randomUUID(), title: "", description: "", taskType: "submit_proof", verificationMethod: "admin_review", points: "10", expectedAnswer: "" });

export default function CommunityMissionsPanel({ organizationId, currentUserId, role }: Props) {
  const [communities, setCommunities] = useState<Community[]>([]);
  const [channels, setChannels] = useState<Channel[]>([]);
  const [policies, setPolicies] = useState<Record<string, Policy>>({});
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [rewards, setRewards] = useState<Reward[]>([]);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [members, setMembers] = useState<Record<string, Member>>({});
  const [leaderboard, setLeaderboard] = useState<Leader[]>([]);
  const [communityId, setCommunityId] = useState("");
  const [section, setSection] = useState<"missions" | "rewards" | "redemptions" | "leaderboard">("missions");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [privateBotLink, setPrivateBotLink] = useState("");
  const [campaignFormOpen, setCampaignFormOpen] = useState(false);
  const [rewardFormOpen, setRewardFormOpen] = useState(false);
  const [campaignDraft, setCampaignDraft] = useState({ title: "", description: "", type: "challenge", startsAt: "", endsAt: "" });
  const [taskDrafts, setTaskDrafts] = useState<TaskDraft[]>([newTask()]);
  const [rewardDraft, setRewardDraft] = useState({ title: "", description: "", pointsCost: "100", inventoryLimit: "", maxPerMember: "1", fulfillmentType: "manual", instructions: "" });

  async function load() {
    setLoading(true);
    setError("");
    const [communityResult, channelResult, policyResult, campaignResult, taskResult, rewardResult, redemptionResult, memberResult] = await Promise.all([
      supabase.from("community_spaces").select("id,channel_id,platform_space_id,space_type,display_name,status,settings").eq("organization_id", organizationId).order("created_at", { ascending: false }).limit(300),
      supabase.from("channels").select("id,channel_type,display_name,status,settings").eq("organization_id", organizationId).limit(100),
      supabase.from("community_channel_policies").select("community_id,enabled,create_campaigns,award_points").eq("organization_id", organizationId).limit(300),
      supabase.from("community_campaigns").select("id,community_id,title,description,campaign_type,status,starts_at,ends_at,created_at").eq("organization_id", organizationId).order("created_at", { ascending: false }).limit(300),
      supabase.from("community_tasks").select("id,campaign_id,task_key,title,description,task_type,verification_method,points,config,position").eq("organization_id", organizationId).order("position", { ascending: true }).limit(1000),
      supabase.from("community_rewards").select("id,community_id,reward_key,title,description,points_cost,status,inventory_limit,max_per_member,fulfillment_type,fulfillment_instructions,created_at").eq("organization_id", organizationId).order("created_at", { ascending: false }).limit(500),
      supabase.from("community_reward_redemptions").select("id,community_id,reward_id,member_id,points_cost,status,request_note,review_note,created_at,reviewed_at,fulfilled_at").eq("organization_id", organizationId).order("created_at", { ascending: false }).limit(500),
      supabase.from("community_members").select("id,display_name,username,external_member_id").eq("organization_id", organizationId).limit(5000)
    ]);
    const failed = [communityResult, channelResult, policyResult, campaignResult, taskResult, rewardResult, redemptionResult, memberResult].find((item) => item.error);
    if (failed?.error) {
      setError("Missions and rewards could not be loaded: " + failed.error.message);
      setLoading(false);
      return;
    }
    const nextCommunities = (communityResult.data ?? []) as Community[];
    const nextChannels = (channelResult.data ?? []) as Channel[];
    setCommunities(nextCommunities);
    setChannels(nextChannels);
    const channelMap = new Map(nextChannels.map((item) => [item.id, item]));
    const available = nextCommunities.filter((item) => ["group", "supergroup", "channel"].includes(item.space_type) && item.status === "active" && channelMap.get(item.channel_id)?.channel_type === "telegram" && channelMap.get(item.channel_id)?.status === "connected");
    setCommunityId((old) => available.some((item) => item.id === old) ? old : available[0]?.id ?? "");
    const nextPolicies: Record<string, Policy> = {};
    for (const item of policyResult.data ?? []) nextPolicies[item.community_id] = item as Policy;
    setPolicies(nextPolicies);
    setCampaigns((campaignResult.data ?? []) as Campaign[]);
    setTasks((taskResult.data ?? []) as Task[]);
    setRewards((rewardResult.data ?? []) as Reward[]);
    setRedemptions((redemptionResult.data ?? []) as Redemption[]);
    const nextMembers: Record<string, Member> = {};
    for (const item of memberResult.data ?? []) nextMembers[item.id] = item as Member;
    setMembers(nextMembers);
    setLoading(false);
  }

  useEffect(() => { void load(); }, [organizationId]);

  const telegramCommunities = communities.filter((item) => {
    const channel = channels.find((candidate) => candidate.id === item.channel_id);
    return ["group", "supergroup", "channel"].includes(item.space_type) && item.status === "active" && channel?.channel_type === "telegram" && channel.status === "connected";
  });
  const selectedCommunity = telegramCommunities.find((item) => item.id === communityId) ?? null;
  const selectedPolicy = selectedCommunity ? policies[selectedCommunity.id] : null;
  const selectedChannel = selectedCommunity ? channels.find((item) => item.id === selectedCommunity.channel_id) : null;
  const communityCampaigns = campaigns.filter((item) => item.community_id === communityId);
  const communityRewards = rewards.filter((item) => item.community_id === communityId);
  const communityRedemptions = redemptions.filter((item) => item.community_id === communityId);
  const pendingRedemptions = communityRedemptions.filter((item) => item.status === "pending_review");
  const approvedRedemptions = communityRedemptions.filter((item) => item.status === "approved");
  const botUsername = String(selectedChannel?.settings?.bot_username ?? "").replace(/^@/, "").trim();
  const generatedPrivateLink = botUsername && selectedCommunity ? "https://t.me/" + botUsername + "?start=c_" + selectedCommunity.id.replace(/-/g, "") : "";

  async function invokeAction(action: string, args: Record<string, unknown>) {
    const { data, error: invokeError } = await supabase.functions.invoke("agentflow-community-operations", { body: { action, organizationId, ...args } });
    if (invokeError) throw new Error(invokeError.message);
    if (data?.ok === false || data?.error) throw new Error(data.error || "The community operation failed.");
    return data;
  }

  async function createCampaign(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCommunity || busy || !selectedPolicy?.enabled || !selectedPolicy.create_campaigns) {
      setError("Enable campaign creation for this community before saving a mission.");
      return;
    }
    const title = campaignDraft.title.trim();
    if (title.length < 3 || taskDrafts.length < 1 || taskDrafts.length > 30) {
      setError("A mission needs a title and between 1 and 30 tasks.");
      return;
    }
    const preparedTasks: Array<Record<string, unknown>> = [];
    for (const [index, item] of taskDrafts.entries()) {
      const points = Number(item.points);
      if (item.title.trim().length < 2 || !Number.isInteger(points) || points < 0 || points > 1000000) {
        setError("Every task needs a title and a whole-number points value between 0 and 1,000,000.");
        return;
      }
      if (item.verificationMethod === "answer_match" && !item.expectedAnswer.trim()) {
        setError("Tasks with automatic answer checking need an expected answer.");
        return;
      }
      preparedTasks.push({
        organization_id: organizationId,
        task_key: "gk-" + crypto.randomUUID().replace(/-/g, "").slice(0, 12),
        title: item.title.trim(), description: item.description.trim(),
        task_type: item.taskType, verification_method: item.verificationMethod,
        points, is_required: true, position: index,
        config: {
          submission_type: item.taskType === "submit_proof" ? "text_or_link" : "text",
          ...(item.verificationMethod === "answer_match" ? { expected_answer: item.expectedAnswer.trim().slice(0, 300) } : {}),
          created_via: "community_missions_dashboard"
        }
      });
    }
    const startsAt = campaignDraft.startsAt ? new Date(campaignDraft.startsAt) : null;
    const endsAt = campaignDraft.endsAt ? new Date(campaignDraft.endsAt) : null;
    if (startsAt && Number.isNaN(startsAt.getTime())) { setError("Enter a valid mission start time."); return; }
    if (endsAt && Number.isNaN(endsAt.getTime())) { setError("Enter a valid mission end time."); return; }
    if (startsAt && endsAt && endsAt.getTime() <= startsAt.getTime()) { setError("The end time must be after the start time."); return; }
    setBusy(true); setError(""); setNotice("");
    try {
      const initialStatus = startsAt && startsAt.getTime() > Date.now() ? "scheduled" : "draft";
      const { data: campaign, error: campaignError } = await supabase.from("community_campaigns").insert({
        organization_id: organizationId, community_id: selectedCommunity.id,
        title, description: campaignDraft.description.trim(), campaign_type: campaignDraft.type,
        status: initialStatus, starts_at: startsAt?.toISOString() ?? null, ends_at: endsAt?.toISOString() ?? null,
        rules: { source: "community_missions_dashboard", task_count: preparedTasks.length }, created_by: currentUserId
      }).select("id").single();
      if (campaignError || !campaign) throw new Error("Mission draft could not be saved: " + (campaignError?.message ?? "No campaign ID returned."));
      const { error: taskError } = await supabase.from("community_tasks").insert(preparedTasks.map((task) => ({ ...task, campaign_id: campaign.id })));
      if (taskError) {
        await supabase.from("community_campaigns").delete().eq("id", campaign.id).eq("organization_id", organizationId);
        throw new Error("The task list could not be saved; the unused mission draft was removed. " + taskError.message);
      }
      setCampaignDraft({ title: "", description: "", type: "challenge", startsAt: "", endsAt: "" });
      setTaskDrafts([newTask()]); setCampaignFormOpen(false);
      setNotice(initialStatus === "scheduled" ? "Scheduled mission saved. Publishing still requires an owner/admin action after its start time." : "Mission draft saved with " + preparedTasks.length + " task(s). It has not been published.");
      await load();
    } catch (error) {
      setError(error instanceof Error ? error.message : "The mission could not be saved.");
    } finally { setBusy(false); }
  }

  async function publishCampaign(campaign: Campaign) {
    if (!window.confirm("Publish " + campaign.title + " to " + selectedCommunity?.display_name + "? This sends a message to the connected Telegram community.")) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await invokeAction("publish_campaign", { campaignId: campaign.id });
      setNotice(result.message || "The mission was published.");
      if (typeof result.privateBotLink === "string") setPrivateBotLink(result.privateBotLink);
      await load();
    } catch (error) {
      setError(error instanceof Error ? error.message : "The mission could not be published.");
    } finally { setBusy(false); }
  }

  async function changeCampaignStatus(campaign: Campaign, status: "paused" | "completed" | "cancelled") {
    const question = status === "paused" ? "Pause this mission? Existing submissions can still be reviewed." : status === "completed" ? "Mark this mission completed? New joins and submissions will stop." : "Cancel this mission? It will no longer appear in /tasks.";
    if (!window.confirm(question)) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const result = await invokeAction("set_campaign_status", { campaignId: campaign.id, status });
      setNotice("Mission status changed to " + statusLabel(result.status || status) + ".");
      await load();
    } catch (error) { setError(error instanceof Error ? error.message : "Mission status could not be changed."); }
    finally { setBusy(false); }
  }

  async function createReward(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedCommunity || busy) return;
    if (!selectedPolicy?.enabled || !selectedPolicy.award_points) {
      setError("Enable verified points for this community before creating redeemable rewards.");
      return;
    }
    const title = rewardDraft.title.trim();
    const pointsCost = Number(rewardDraft.pointsCost);
    const maxPerMember = Number(rewardDraft.maxPerMember);
    const inventoryLimit = rewardDraft.inventoryLimit.trim() ? Number(rewardDraft.inventoryLimit) : null;
    if (title.length < 3 || !Number.isInteger(pointsCost) || pointsCost < 1 || pointsCost > 100000000 ||
        !Number.isInteger(maxPerMember) || maxPerMember < 1 || maxPerMember > 100 ||
        (inventoryLimit !== null && (!Number.isInteger(inventoryLimit) || inventoryLimit < 1))) {
      setError("Check the reward name, points cost, stock and per-member limit.");
      return;
    }
    setBusy(true); setError(""); setNotice("");
    try {
      const rewardKey = "rw-" + crypto.randomUUID().replace(/-/g, "").slice(0, 14);
      const { error: insertError } = await supabase.from("community_rewards").insert({
        organization_id: organizationId, community_id: selectedCommunity.id,
        reward_key: rewardKey, title, description: rewardDraft.description.trim(),
        points_cost: pointsCost, status: "draft", inventory_limit: inventoryLimit,
        max_per_member: maxPerMember, fulfillment_type: rewardDraft.fulfillmentType,
        fulfillment_instructions: rewardDraft.instructions.trim(), created_by: currentUserId
      });
      if (insertError) throw new Error("Reward could not be saved: " + insertError.message);
      setRewardDraft({ title: "", description: "", pointsCost: "100", inventoryLimit: "", maxPerMember: "1", fulfillmentType: "manual", instructions: "" });
      setRewardFormOpen(false); setNotice("Reward saved as a draft. Activate it when its details are ready.");
      await load();
    } catch (error) { setError(error instanceof Error ? error.message : "Reward could not be saved."); }
    finally { setBusy(false); }
  }

  async function setRewardStatus(reward: Reward, status: "active" | "paused" | "archived") {
    if (status === "active" && (!selectedPolicy?.enabled || !selectedPolicy.award_points)) {
      setError("Enable verified points for this community before activating rewards.");
      return;
    }
    if (status === "active" && !window.confirm("Make " + reward.title + " available to participants in Telegram?")) return;
    setBusy(true); setError(""); setNotice("");
    const { error: updateError } = await supabase.from("community_rewards").update({ status })
      .eq("organization_id", organizationId).eq("community_id", communityId).eq("id", reward.id);
    if (updateError) setError("Reward status was not changed: " + updateError.message);
    else { setNotice("Reward is now " + statusLabel(status).toLowerCase() + "."); await load(); }
    setBusy(false);
  }

  async function reviewRedemption(redemption: Redemption, decision: "approve" | "reject" | "fulfill") {
    const note = decision === "reject" ? window.prompt("Reason for rejecting this redemption?") : decision === "fulfill" ? window.prompt("Optional fulfilment note or dispatch reference:") : null;
    if (decision === "reject" && note === null) return;
    if (decision === "fulfill" && note === null) return;
    const reward = rewards.find((item) => item.id === redemption.reward_id);
    if (decision === "approve" && !window.confirm("Approve " + (reward?.title || "this reward") + "? The member's points remain spent.")) return;
    if (decision === "fulfill" && !window.confirm("Confirm that " + (reward?.title || "this reward") + " has been supplied?")) return;
    setReviewing(redemption.id); setError(""); setNotice("");
    try {
      const result = await invokeAction("review_reward_redemption", { redemptionId: redemption.id, decision, note: note ?? "" });
      setNotice(decision === "reject"
        ? "Redemption rejected. " + Number(result.pointsRefunded ?? 0) + " points were refunded exactly once."
        : decision === "approve" ? "Redemption approved. Points remain deducted until fulfilment or rejection."
        : "Redemption marked fulfilled.");
      await load();
    } catch (error) { setError(error instanceof Error ? error.message : "Redemption could not be reviewed."); }
    finally { setReviewing(""); }
  }

  async function loadLeaderboard() {
    if (!communityId) { setLeaderboard([]); return; }
    const { data, error: rpcError } = await supabase.rpc("agentflow_community_leaderboard", {
      p_organization_id: organizationId, p_community_id: communityId, p_limit: 20
    });
    if (rpcError) setError("Leaderboard could not be loaded: " + rpcError.message);
    else setLeaderboard((data ?? []) as Leader[]);
  }

  useEffect(() => { if (section === "leaderboard") void loadLeaderboard(); }, [section, communityId]);

  async function copyPrivateBotLink() {
    const value = privateBotLink || generatedPrivateLink;
    if (!value) { setError("The Telegram bot username is not available yet. Check the Telegram channel connection and refresh."); return; }
    try { await navigator.clipboard.writeText(value); setNotice("Private bot link copied."); }
    catch { setError("Clipboard access was unavailable. Copy the private bot link shown below."); }
  }

  if (role !== "owner" && role !== "admin") return null;
  if (loading) return <section className="panel community-missions-panel"><div className="cm-loading"><LoaderCircle size={18} className="cm-spin"/> Loading missions and rewards…</div></section>;

  return <section className="panel community-missions-panel">
    <header className="cm-header"><div><div className="eyebrow">PHASE 5 · COMMUNITY MISSIONS</div><h2>Missions, points and rewards</h2><p>Build multi-task challenges, publish them to Telegram, and manage point-funded reward requests.</p></div><button className="button ghost small" onClick={() => void load()} disabled={busy}><RefreshCw size={14}/> Refresh</button></header>
    {error && <div className="notice error"><span>{error}</span><button className="cm-close" onClick={() => setError("")} aria-label="Dismiss error"><X size={14}/></button></div>}
    {notice && <div className="notice success"><CheckCircle2 size={15}/><span>{notice}</span><button className="cm-close" onClick={() => setNotice("")} aria-label="Dismiss notice"><X size={14}/></button></div>}
    {!telegramCommunities.length ? <div className="cm-empty"><Sparkles size={22}/><strong>No connected Telegram community found.</strong><span>Connect a Telegram bot, add it to a group or channel as an administrator, and verify it under Channels first.</span></div> : <>
      <div className="cm-toolbar">
        <label>Telegram community<select value={communityId} onChange={(event) => { setCommunityId(event.target.value); setPrivateBotLink(""); }}>{telegramCommunities.map((item) => <option key={item.id} value={item.id}>{item.display_name}</option>)}</select></label>
        <div className="cm-private-link"><button className="button ghost small" onClick={() => void copyPrivateBotLink()} disabled={!generatedPrivateLink && !privateBotLink}><Copy size={14}/> Copy private bot link</button>{generatedPrivateLink && <small>{generatedPrivateLink}</small>}</div>
      </div>
      {(!selectedPolicy?.enabled || !selectedPolicy.create_campaigns) && <div className="cm-warning"><ShieldCheck size={16}/> Enable community operation and campaign creation in Community Operations permissions before creating or publishing missions.</div>}
      {(!selectedPolicy?.enabled || !selectedPolicy.award_points) && <div className="cm-warning"><Award size={16}/> Enable verified task points in Community Operations permissions before activating redeemable rewards.</div>}
      <nav className="cm-tabs" aria-label="Mission and reward sections">
        {([
          ["missions","Missions",Sparkles],["rewards","Rewards",Gift],["redemptions","Redemptions",CheckCircle2],["leaderboard","Leaderboard",Trophy]
        ] as const).map(([key,label,Icon]) => <button key={key} className={section===key?"active":""} onClick={() => setSection(key)}><Icon size={15}/>{label}</button>)}
      </nav>

      {section === "missions" && <div className="cm-section">
        <div className="cm-section-heading"><div><strong>Campaign studio</strong><small>One mission can contain up to 30 ordered tasks.</small></div><button className="button primary small" onClick={() => setCampaignFormOpen((value) => !value)} disabled={busy || !selectedPolicy?.enabled || !selectedPolicy.create_campaigns}><Plus size={14}/> New mission</button></div>
        {campaignFormOpen && <form className="cm-form" onSubmit={createCampaign}>
          <div className="cm-form-grid">
            <label>Mission title<input value={campaignDraft.title} onChange={(e) => setCampaignDraft({ ...campaignDraft, title: e.target.value })} minLength={3} maxLength={180} required placeholder="e.g. Launch week community challenge"/></label>
            <label>Mission type<select value={campaignDraft.type} onChange={(e) => setCampaignDraft({ ...campaignDraft, type: e.target.value })}><option value="challenge">Challenge</option><option value="daily_check_in">Daily check-in</option><option value="quiz">Quiz</option><option value="referral">Referral</option><option value="survey">Survey</option><option value="announcement">Announcement</option><option value="custom">Custom</option></select></label>
            <label>Starts at (optional)<input type="datetime-local" value={campaignDraft.startsAt} onChange={(e) => setCampaignDraft({ ...campaignDraft, startsAt: e.target.value })}/></label>
            <label>Ends at (optional)<input type="datetime-local" value={campaignDraft.endsAt} onChange={(e) => setCampaignDraft({ ...campaignDraft, endsAt: e.target.value })}/></label>
          </div>
          <label>Mission instructions<textarea value={campaignDraft.description} onChange={(e) => setCampaignDraft({ ...campaignDraft, description: e.target.value })} rows={3} maxLength={3000} placeholder="Describe the goal and how tasks should be completed."/></label>
          <div className="cm-task-editor-heading"><strong>Tasks ({taskDrafts.length}/30)</strong><button type="button" className="button ghost tiny" onClick={() => setTaskDrafts((old) => old.length < 30 ? [...old, newTask()] : old)} disabled={taskDrafts.length >= 30}><Plus size={13}/> Add task</button></div>
          {taskDrafts.map((task, index) => <article className="cm-task-draft" key={task.localId}>
            <div className="cm-task-draft-top"><strong>Task {index + 1}</strong>{taskDrafts.length > 1 && <button type="button" className="cm-remove" onClick={() => setTaskDrafts((old) => old.filter((item) => item.localId !== task.localId))} aria-label={"Remove task " + (index + 1)}><X size={14}/></button>}</div>
            <div className="cm-form-grid">
              <label>Task name<input value={task.title} onChange={(e) => setTaskDrafts((old) => old.map((item) => item.localId === task.localId ? { ...item, title: e.target.value } : item))} maxLength={180} minLength={2} required placeholder="What should members do?"/></label>
              <label>Task type<select value={task.taskType} onChange={(e) => setTaskDrafts((old) => old.map((item) => item.localId === task.localId ? { ...item, taskType: e.target.value } : item))}><option value="submit_proof">Submit proof</option><option value="check_in">Check-in</option><option value="quiz">Quiz</option><option value="referral">Referral</option><option value="survey">Survey</option><option value="custom">Custom</option></select></label>
              <label>Verification<select value={task.verificationMethod} onChange={(e) => setTaskDrafts((old) => old.map((item) => item.localId === task.localId ? { ...item, verificationMethod: e.target.value } : item))}><option value="admin_review">Owner/admin review</option><option value="answer_match">Exact answer match</option></select></label>
              <label>Points<input type="number" min="0" max="1000000" step="1" value={task.points} onChange={(e) => setTaskDrafts((old) => old.map((item) => item.localId === task.localId ? { ...item, points: e.target.value } : item))} required/></label>
            </div>
            <small className="cm-field-hint">Use exact-answer matching for simple quizzes. All other task categories collect proof for owner/admin review in this phase.</small>
            <label>Instructions<textarea value={task.description} onChange={(e) => setTaskDrafts((old) => old.map((item) => item.localId === task.localId ? { ...item, description: e.target.value } : item))} rows={2} maxLength={2000} placeholder="Task instructions and proof requirements."/></label>
            {task.verificationMethod === "answer_match" && <label>Expected answer<input value={task.expectedAnswer} onChange={(e) => setTaskDrafts((old) => old.map((item) => item.localId === task.localId ? { ...item, expectedAnswer: e.target.value } : item))} maxLength={300} required placeholder="Exact answer expected from the member."/></label>}
          </article>)}
          <div className="cm-form-footer"><small>New missions are saved as drafts. Telegram only receives them after you explicitly publish.</small><button className="button primary small" disabled={busy}>{busy ? "Saving…" : "Save mission draft"}</button></div>
        </form>}
        <div className="cm-card-list">{communityCampaigns.map((campaign) => {
          const campaignTasks = tasks.filter((task) => task.campaign_id === campaign.id).sort((a,b) => a.position-b.position);
          return <article className="cm-card" key={campaign.id}>
            <div className="cm-card-top"><div className="cm-card-copy"><strong>{campaign.title}</strong><small>{statusLabel(campaign.campaign_type)} · {campaignTasks.length} tasks · {fmtDate(campaign.created_at)}</small><p>{campaign.description || "No mission description."}</p></div><span className={"cm-status " + campaign.status}>{statusLabel(campaign.status)}</span></div>
            <div className="cm-task-summary">{campaignTasks.map((task) => <div key={task.id}><span>{task.title}</span><small>{task.points} pts · {statusLabel(task.verification_method)}</small></div>)}</div>
            {(campaign.starts_at || campaign.ends_at) && <small className="cm-dates">{fmtDate(campaign.starts_at)} — {fmtDate(campaign.ends_at)}</small>}
            <div className="cm-card-actions">
              {["draft","pending_approval","scheduled","paused"].includes(campaign.status) && <button className="button primary tiny" onClick={() => void publishCampaign(campaign)} disabled={busy || campaignTasks.length===0}><Send size={13}/> Publish to Telegram</button>}
              {campaign.status === "active" && <button className="button ghost tiny" onClick={() => void changeCampaignStatus(campaign,"paused")} disabled={busy}><Pause size={13}/> Pause</button>}
              {["active","paused","scheduled"].includes(campaign.status) && <button className="button ghost tiny" onClick={() => void changeCampaignStatus(campaign,"completed")} disabled={busy}><Check size={13}/> Complete</button>}
              <small>Join and completion commands become available after the campaign is active.</small>
            </div>
          </article>;
        })}{!communityCampaigns.length && <div className="cm-empty"><Sparkles size={20}/><strong>No missions yet.</strong><span>Create a multi-task mission and publish it to your Telegram community.</span></div>}</div>
      </div>}

      {section === "rewards" && <div className="cm-section">
        <div className="cm-section-heading"><div><strong>Reward catalogue</strong><small>Participants redeem verified points. Requests are reviewed before fulfilment.</small></div><button className="button primary small" onClick={() => setRewardFormOpen((value) => !value)} disabled={busy || !selectedPolicy?.enabled || !selectedPolicy.award_points}><Plus size={14}/> New reward</button></div>
        {rewardFormOpen && <form className="cm-form" onSubmit={createReward}>
          <div className="cm-form-grid">
            <label>Reward name<input value={rewardDraft.title} onChange={(e) => setRewardDraft({ ...rewardDraft, title: e.target.value })} maxLength={160} minLength={3} required placeholder="e.g. Premium membership"/></label>
            <label>Points cost<input type="number" min="1" max="100000000" step="1" value={rewardDraft.pointsCost} onChange={(e) => setRewardDraft({ ...rewardDraft, pointsCost: e.target.value })} required/></label>
            <label>Stock limit (blank = unlimited)<input type="number" min="1" step="1" value={rewardDraft.inventoryLimit} onChange={(e) => setRewardDraft({ ...rewardDraft, inventoryLimit: e.target.value })} placeholder="Unlimited"/></label>
            <label>Maximum per participant<input type="number" min="1" max="100" step="1" value={rewardDraft.maxPerMember} onChange={(e) => setRewardDraft({ ...rewardDraft, maxPerMember: e.target.value })} required/></label>
            <label>Fulfilment type<select value={rewardDraft.fulfillmentType} onChange={(e) => setRewardDraft({ ...rewardDraft, fulfillmentType: e.target.value })}><option value="manual">Manual fulfilment</option><option value="digital">Digital delivery</option><option value="physical">Physical delivery</option></select></label>
          </div>
          <label>Reward description<textarea value={rewardDraft.description} onChange={(e) => setRewardDraft({ ...rewardDraft, description: e.target.value })} rows={2} maxLength={1500} placeholder="Explain what the member receives."/></label>
          <label>Fulfilment instructions<textarea value={rewardDraft.instructions} onChange={(e) => setRewardDraft({ ...rewardDraft, instructions: e.target.value })} rows={2} maxLength={2000} placeholder="Internal note for the owner/admin who fulfils the reward."/></label>
          <div className="cm-form-footer"><small>New rewards are private drafts. No points are taken until a member redeems an active reward.</small><button className="button primary small" disabled={busy}>{busy ? "Saving…" : "Save reward draft"}</button></div>
        </form>}
        <div className="cm-card-list">{communityRewards.map((reward) => {
          const claims = communityRedemptions.filter((item) => item.reward_id === reward.id && ["pending_review","approved","fulfilled"].includes(item.status)).length;
          return <article className="cm-card" key={reward.id}>
            <div className="cm-card-top"><div className="cm-card-copy"><strong>{reward.title}</strong><small>{reward.points_cost} points · {statusLabel(reward.fulfillment_type)} · {claims} reserved/fulfilled</small><p>{reward.description || "No description supplied."}</p></div><span className={"cm-status " + reward.status}>{statusLabel(reward.status)}</span></div>
            <small className="cm-dates">Stock: {reward.inventory_limit === null ? "Unlimited" : Math.max(0,reward.inventory_limit-claims)+" remaining"} · Limit per member: {reward.max_per_member}</small>
            <div className="cm-card-actions">
              {reward.status === "draft" && <button className="button primary tiny" onClick={() => void setRewardStatus(reward,"active")} disabled={busy}><Play size={13}/> Activate</button>}
              {reward.status === "active" && <button className="button ghost tiny" onClick={() => void setRewardStatus(reward,"paused")} disabled={busy}><Pause size={13}/> Pause</button>}
              {reward.status === "paused" && <button className="button primary tiny" onClick={() => void setRewardStatus(reward,"active")} disabled={busy}><Play size={13}/> Reactivate</button>}
              {reward.status !== "archived" && <button className="button ghost tiny" onClick={() => void setRewardStatus(reward,"archived")} disabled={busy}>Archive</button>}
            </div>
          </article>;
        })}{!communityRewards.length && <div className="cm-empty"><Gift size={20}/><strong>No rewards available.</strong><span>Create a draft reward and activate it after checking its point cost and fulfilment details.</span></div>}</div>
      </div>}

      {section === "redemptions" && <div className="cm-section">
        <div className="cm-section-heading"><div><strong>Redemption queue</strong><small>Points are deducted when a participant requests an active reward. Rejecting refunds them once.</small></div><span className="cm-count">{pendingRedemptions.length} pending · {approvedRedemptions.length} approved</span></div>
        <div className="cm-card-list">{communityRedemptions.map((item) => {
          const reward = rewards.find((candidate) => candidate.id === item.reward_id);
          const member = members[item.member_id];
          return <article className="cm-card cm-redemption" key={item.id}>
            <div className="cm-card-top"><div className="cm-card-copy"><strong>{reward?.title ?? "Reward request"}</strong><small>{member?.display_name || (member?.username ? "@"+member.username : member?.external_member_id) || "Telegram participant"} · {fmtDate(item.created_at)}</small><p>{item.points_cost} points · {item.request_note || "No request note."}</p></div><span className={"cm-status " + item.status}>{statusLabel(item.status)}</span></div>
            {item.review_note && <small className="cm-dates">Note: {item.review_note}</small>}
            <div className="cm-card-actions">
              {item.status === "pending_review" && <><button className="button primary tiny" onClick={() => void reviewRedemption(item,"approve")} disabled={reviewing===item.id}><Check size={13}/> Approve</button><button className="button reject tiny" onClick={() => void reviewRedemption(item,"reject")} disabled={reviewing===item.id}>Reject & refund</button></>}
              {item.status === "approved" && <><button className="button primary tiny" onClick={() => void reviewRedemption(item,"fulfill")} disabled={reviewing===item.id}><CheckCircle2 size={13}/> Mark fulfilled</button><button className="button reject tiny" onClick={() => void reviewRedemption(item,"reject")} disabled={reviewing===item.id}>Reject & refund</button></>}
              {item.status === "fulfilled" && <small>Fulfilled {fmtDate(item.fulfilled_at)}.</small>}
              {item.status === "rejected" && <small>Refunded if points were originally deducted.</small>}
            </div>
          </article>;
        })}{!communityRedemptions.length && <div className="cm-empty"><CheckCircle2 size={20}/><strong>No redemption requests.</strong><span>Participant requests for active rewards will appear here.</span></div>}</div>
      </div>}

      {section === "leaderboard" && <div className="cm-section">
        <div className="cm-section-heading"><div><strong>Verified points leaderboard</strong><small>Calculated from the complete points ledger, including reward debits and refunds.</small></div><button className="button ghost small" onClick={() => void loadLeaderboard()}><RefreshCw size={14}/> Refresh</button></div>
        <div className="cm-leaderboard">{leaderboard.map((member,index) => <div className="cm-leader-row" key={member.member_id}><span className="cm-rank">{index+1}</span><div className="cm-leader-name"><strong>{member.display_name || (member.username ? "@"+member.username : "Telegram participant")}</strong><small>{member.username ? "@"+member.username : "Verified participant"}</small></div><strong className="cm-points">{Number(member.total_points).toLocaleString()} pts</strong></div>)}{!leaderboard.length && <div className="cm-empty"><Trophy size={20}/><strong>No points earned yet.</strong><span>Points appear after a task is verified by an owner/admin or through an approved automatic answer check.</span></div>}</div>
      </div>}
      {(generatedPrivateLink || privateBotLink) && <div className="cm-private-link-panel"><div><strong>Participant private bot link</strong><small>Share this link so a member can select this community in the bot's private chat.</small><code>{privateBotLink || generatedPrivateLink}</code></div><button className="button ghost small" onClick={() => void copyPrivateBotLink()}><Copy size={14}/> Copy link</button></div>}
    </>}
    <div className="cm-footnote">Mission publishing is Telegram-only in this phase. Telegram member counts reflect activity delivered to the bot, not a complete export of silent members. Points are awarded through verified task review and reward debits/refunds are recorded in the ledger.</div>
  </section>;
}
