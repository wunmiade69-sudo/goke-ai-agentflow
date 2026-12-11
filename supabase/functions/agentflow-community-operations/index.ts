import { createClient } from "npm:@supabase/supabase-js@2";

const url = Deno.env.get("SUPABASE_URL") ?? "";
const rawSecrets = Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}";
let secrets: Record<string, string> = {};
try { secrets = JSON.parse(rawSecrets); } catch { secrets = {}; }
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? secrets.default ?? "";
if (!url || !serviceKey) throw new Error("Supabase server credentials are not configured.");

const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization,x-client-info,apikey,content-type",
  "Access-Control-Allow-Methods": "POST,OPTIONS",
  "Content-Type": "application/json; charset=utf-8"
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
const uuid = (value: unknown): value is string =>
  typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
const safe = (value: unknown, max = 500) => typeof value === "string" ? value.trim().slice(0, max) : "";

async function getTelegramCredentials(channelId: string): Promise<Record<string, unknown> | null> {
  const { data, error } = await admin.rpc("agentflow_get_channel_credentials", { p_channel_id: channelId });
  if (error || !data) return null;
  if (typeof data === "string") {
    try { return JSON.parse(data) as Record<string, unknown>; } catch { return null; }
  }
  return data as Record<string, unknown>;
}

async function publishCampaign(organizationId: string, campaignId: string, userId: string) {
  const { data: campaign, error: campaignError } = await admin.from("community_campaigns")
    .select("id,organization_id,community_id,title,description,status,starts_at,ends_at")
    .eq("id", campaignId).eq("organization_id", organizationId).maybeSingle();
  if (campaignError || !campaign) return json({ ok: false, error: "Campaign not found in this business." }, 404);
  if (campaign.status === "active") return json({ ok: true, alreadyActive: true, message: "This campaign is already published." });
  if (!["draft", "pending_approval", "paused", "scheduled"].includes(campaign.status)) {
    return json({ ok: false, error: "Only a draft, scheduled or paused campaign can be published." }, 409);
  }
  const now = Date.now();
  if (campaign.starts_at && new Date(campaign.starts_at).getTime() > now) {
    return json({ ok: false, error: "This campaign has a future start date. It cannot be published early; publish it when the start time arrives." }, 409);
  }
  if (campaign.ends_at && new Date(campaign.ends_at).getTime() <= now) {
    return json({ ok: false, error: "This campaign has already passed its end date." }, 409);
  }

  const { data: community } = await admin.from("community_spaces")
    .select("id,organization_id,channel_id,platform_space_id,display_name,status")
    .eq("id", campaign.community_id).eq("organization_id", organizationId).maybeSingle();
  if (!community || community.status !== "active" || !community.platform_space_id) {
    return json({ ok: false, error: "The selected Telegram group or channel is not connected." }, 409);
  }
  const { data: channel } = await admin.from("channels")
    .select("id,channel_type,status,settings").eq("id", community.channel_id)
    .eq("organization_id", organizationId).maybeSingle();
  if (!channel || channel.channel_type !== "telegram" || channel.status !== "connected") {
    return json({ ok: false, error: "Campaign publishing currently requires a connected Telegram channel." }, 409);
  }
  const { data: policy } = await admin.from("community_channel_policies")
    .select("enabled,create_campaigns").eq("organization_id", organizationId)
    .eq("community_id", community.id).maybeSingle();
  if (!policy?.enabled || policy.create_campaigns !== true) {
    return json({ ok: false, error: "Enable campaign creation for this community before publishing." }, 403);
  }
  const { data: tasks, error: taskError } = await admin.from("community_tasks")
    .select("id,title,description,task_key,points,verification_method")
    .eq("organization_id", organizationId).eq("campaign_id", campaign.id)
    .order("position", { ascending: true }).limit(50);
  if (taskError || !tasks?.length) return json({ ok: false, error: "Add at least one task before publishing this campaign." }, 400);

  const credentials = await getTelegramCredentials(channel.id);
  const botToken = safe(credentials?.bot_token, 300);
  if (!botToken) return json({ ok: false, error: "Telegram bot credentials are missing. Reconnect the channel." }, 409);

  let botUsername = safe(channel.settings?.bot_username, 80).replace(/^@/, "");
  if (!botUsername) {
    try {
      const meResponse = await fetch("https://api.telegram.org/bot" + botToken + "/getMe", { signal: AbortSignal.timeout(8000) });
      const me = await meResponse.json().catch(() => ({}));
      if (meResponse.ok && me.ok === true) {
        botUsername = safe(me.result?.username, 80).replace(/^@/, "");
        if (botUsername) {
          await admin.from("channels").update({
            settings: { ...(channel.settings ?? {}), bot_username: botUsername },
            updated_at: new Date().toISOString()
          }).eq("id", channel.id).eq("organization_id", organizationId);
        }
      }
    } catch { /* The announcement can still be posted without a private bot link. */ }
  }
  const privateBotLink = botUsername
    ? "https://t.me/" + botUsername + "?start=c_" + community.id.replace(/-/g, "")
    : null;

  const idempotencyKey = "campaign-publish:" + campaign.id;
  const { data: previousJob } = await admin.from("community_action_jobs")
    .select("id,status,platform_result").eq("organization_id", organizationId)
    .eq("idempotency_key", idempotencyKey).maybeSingle();
  if (previousJob?.status === "succeeded") {
    const { error: activationError } = await admin.from("community_campaigns").update({
      status: "active", approved_by: userId, approved_at: new Date().toISOString(), updated_at: new Date().toISOString()
    }).eq("id", campaign.id).eq("organization_id", organizationId).neq("status", "active");
    if (activationError) {
      return json({ ok: true, published: true, activationPending: true, actionId: previousJob.id,
        privateBotLink, message: "Telegram already confirmed this mission post. Campaign activation is still pending; do not publish it again." }, 202);
    }
    return json({ ok: true, alreadyPublished: true, campaignId: campaign.id, actionId: previousJob.id,
      privateBotLink, message: "Telegram has already confirmed this mission. The campaign is active." });
  }
  if (previousJob?.status === "processing") {
    return json({ ok: false, error: "A publish request for this mission is already processing. Check its action history before trying again." }, 409);
  }
  if (previousJob?.status === "failed") {
    return json({ ok: false, error: "A previous Telegram publish attempt was not confirmed. Check the target chat and action history before creating a replacement mission; automatic retry is disabled to prevent duplicate posts." }, 409);
  }

  const { data: job, error: jobError } = await admin.from("community_action_jobs").insert({
    organization_id: organizationId, community_id: community.id, requested_by: userId,
    requested_by_agent_id: null, action_type: "send_task",
    payload: { campaign_id: campaign.id, task_count: tasks.length, source: "community_missions_dashboard" },
    status: "processing", approval_required: false, approved_by: userId,
    approved_at: new Date().toISOString(), idempotency_key: idempotencyKey
  }).select("id").single();
  if (jobError || !job) return json({ ok: false, error: "The publish action could not be recorded." }, 500);

  const taskSummary = tasks.slice(0, 8).map((task: any, index: number) =>
    (index + 1) + ". " + safe(task.title, 120) +
    (Number(task.points) > 0 ? " — " + Number(task.points) + " points" : "")
  ).join("\n");
  const botLink = privateBotLink ? "\n\nOpen the bot for the full task list: " + privateBotLink : "";
  const message = [
    "🚀 NEW COMMUNITY MISSION",
    safe(campaign.title, 160),
    safe(campaign.description, 1200),
    "",
    "Tasks:",
    taskSummary,
    tasks.length > 8 ? "\nOpen the bot to see all " + tasks.length + " tasks." : "",
    "",
    "Use /tasks in this group to join a task. Submit proof with /complete TASK_KEY | proof.",
    botLink
  ].filter(Boolean).join("\n");

  try {
    const response = await fetch("https://api.telegram.org/bot" + botToken + "/sendMessage", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: community.platform_space_id, text: message, disable_web_page_preview: true }),
      signal: AbortSignal.timeout(12000)
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok || result.ok !== true || !result.result?.message_id) {
      throw new Error(safe(result.description, 260) || "Telegram did not confirm the campaign post.");
    }
    const nowIso = new Date().toISOString();
    const { error: actionUpdateError } = await admin.from("community_action_jobs").update({
      status: "succeeded", platform_result: {
        provider: "telegram", chat_id: String(result.result.chat?.id ?? community.platform_space_id),
        message_id: Number(result.result.message_id), campaign_id: campaign.id
      }, executed_at: nowIso, updated_at: nowIso
    }).eq("id", job.id).eq("organization_id", organizationId);
    if (actionUpdateError) {
      return json({ ok: true, published: true, activationPending: true, campaignId: campaign.id,
        actionId: job.id, telegramMessageId: Number(result.result.message_id), privateBotLink,
        message: "Telegram confirmed the post, but AgentFlow could not finalize its action record. Do not publish again; use the action ID when contacting support." }, 202);
    }
    const { error: activationError } = await admin.from("community_campaigns").update({
      status: "active", approved_by: userId, approved_at: nowIso, published_at: nowIso, updated_at: nowIso
    }).eq("id", campaign.id).eq("organization_id", organizationId);
    if (activationError) {
      return json({ ok: true, published: true, activationPending: true, campaignId: campaign.id,
        actionId: job.id, telegramMessageId: Number(result.result.message_id), privateBotLink,
        message: "Telegram confirmed the post, but AgentFlow could not activate the campaign. Do not publish again; use the action ID when contacting support." }, 202);
    }
    return json({
      ok: true, campaignId: campaign.id, actionId: job.id,
      telegramMessageId: Number(result.result.message_id), privateBotLink,
      message: "Telegram confirmed the mission announcement. The campaign is now active."
    });
  } catch (error) {
    const detail = safe(error instanceof Error ? error.message : "Telegram publishing failed.", 500);
    await admin.from("community_action_jobs").update({
      status: "failed", error_message: detail,
      platform_result: { provider: "telegram", error: detail }, executed_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    }).eq("id", job.id).eq("organization_id", organizationId);
    return json({ ok: false, error: "The campaign was not activated because Telegram did not confirm publication: " + detail }, 502);
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return json({ ok: false, error: "Method not allowed." }, 405);
  try {
    const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
    if (!token) return json({ ok: false, error: "Sign in to continue." }, 401);
    const { data: userData, error: authError } = await admin.auth.getUser(token);
    const user = userData.user;
    if (authError || !user) return json({ ok: false, error: "Your session could not be verified." }, 401);

    const body = await req.json().catch(() => ({}));
    const organizationId = body?.organizationId;
    const action = safe(body?.action, 60);
    if (!uuid(organizationId)) return json({ ok: false, error: "A valid business is required." }, 400);

    const { data: member, error: memberError } = await admin.from("organization_members")
      .select("role,status").eq("organization_id", organizationId).eq("user_id", user.id).maybeSingle();
    if (memberError || !member || member.status !== "active" || !["owner", "admin"].includes(String(member.role))) {
      return json({ ok: false, error: "Only an active business owner or administrator can manage community missions." }, 403);
    }

    if (action === "get_community_leaderboard") {
      const communityId = body?.communityId;
      const requestedLimit = Number(body?.limit ?? 20);
      if (!uuid(communityId)) return json({ ok: false, error: "A valid community is required." }, 400);
      const { data: community, error: communityError } = await admin.from("community_spaces")
        .select("id").eq("id", communityId).eq("organization_id", organizationId).maybeSingle();
      if (communityError || !community) return json({ ok: false, error: "The community could not be found in this business." }, 404);
      const { data: rows, error } = await admin.rpc("agentflow_community_leaderboard", {
        p_organization_id: organizationId, p_community_id: communityId,
        p_limit: Number.isFinite(requestedLimit) ? Math.max(1, Math.min(50, Math.trunc(requestedLimit))) : 20
      });
      if (error) return json({ ok: false, error: "The leaderboard could not be loaded." }, 500);
      return json({ ok: true, rows: rows ?? [] });
    }

    if (action === "review_participation") {
      const participationId = body?.participationId;
      const decision = body?.decision;
      const note = safe(body?.note, 500);
      if (!uuid(participationId) || !["verify", "reject"].includes(decision)) {
        return json({ ok: false, error: "Invalid community review request." }, 400);
      }
      const { data, error } = await admin.rpc("agentflow_review_community_participation", {
        p_organization_id: organizationId, p_participation_id: participationId,
        p_decision: decision, p_reviewer_id: user.id, p_review_note: note || null
      });
      if (error) {
        const message = error.message.includes("already reviewed") ? "This submission has already been reviewed."
          : error.message.includes("not found") ? "The submission could not be found in this business."
          : "The submission could not be reviewed. Check the Phase 3 database migration.";
        return json({ ok: false, error: message }, 409);
      }
      return json({ ok: true, ...((data && typeof data === "object") ? data : {}) });
    }

    if (action === "review_reward_redemption") {
      const redemptionId = body?.redemptionId;
      const decision = body?.decision;
      const note = safe(body?.note, 500);
      if (!uuid(redemptionId) || !["approve", "reject", "fulfill"].includes(decision)) {
        return json({ ok: false, error: "Invalid reward redemption review request." }, 400);
      }
      const { data, error } = await admin.rpc("agentflow_review_community_reward_redemption", {
        p_organization_id: organizationId, p_redemption_id: redemptionId,
        p_decision: decision, p_reviewer_id: user.id, p_review_note: note || null
      });
      if (error || !data?.ok) {
        const message = data?.error === "redemption_not_found" ? "The redemption could not be found in this business."
          : data?.error === "redemption_not_approved" ? "Approve the redemption before marking it fulfilled."
          : data?.error === "redemption_already_reviewed" ? "This redemption has already moved to another status."
          : "The reward redemption could not be updated.";
        return json({ ok: false, error: message }, 409);
      }
      return json({ ok: true, ...data });
    }

    if (action === "publish_campaign") {
      const campaignId = body?.campaignId;
      if (!uuid(campaignId)) return json({ ok: false, error: "A valid campaign is required." }, 400);
      return await publishCampaign(organizationId, campaignId, user.id);
    }

    if (action === "set_campaign_status") {
      const campaignId = body?.campaignId;
      const status = safe(body?.status, 30);
      if (!uuid(campaignId) || !["paused", "completed", "cancelled"].includes(status)) {
        return json({ ok: false, error: "Invalid campaign status change." }, 400);
      }
      const { data: campaign, error } = await admin.from("community_campaigns").update({
        status, updated_at: new Date().toISOString()
      }).eq("id", campaignId).eq("organization_id", organizationId)
        .in("status", ["active", "paused", "scheduled"]).select("id,status").maybeSingle();
      if (error || !campaign) return json({ ok: false, error: "The campaign was not in a state that can be changed." }, 409);
      return json({ ok: true, campaignId: campaign.id, status: campaign.status });
    }

    return json({ ok: false, error: "Unsupported community operations action." }, 400);
  } catch (error) {
    console.error("Community operations request failed:", error instanceof Error ? error.message : "unknown");
    return json({ ok: false, error: "The community operation could not be completed." }, 500);
  }
});
