/**
 * Client-side helpers for the AgentFlow channel gateway.
 *
 * This file does not store provider credentials. It uses the signed-in
 * Supabase user's access token only to call owner/admin-protected routes.
 */

export type AgentflowChannel =
  | "website"
  | "telegram"
  | "whatsapp"
  | "x";

export type ChannelConfigureInput = {
  organizationId: string;
  agentId: string;
  channelId?: string;
  channelType: Exclude<AgentflowChannel, "x">;
  displayName: string;
  allowedOrigins?: string[];
  botToken?: string;
  operatorTelegramUserIds?: string[];
  accessToken?: string;
  appSecret?: string;
  phoneNumberId?: string;
  wabaId?: string;
};

export type XConnectInput = {
  organizationId: string;
  agentId: string;
  channelId?: string;
  displayName?: string;
};

export type GatewayOptions = {
  supabaseUrl: string;
  getAccessToken: () => Promise<string | null>;
};

export class AgentflowGatewayClient {
  private readonly baseUrl: string;
  private readonly getAccessToken: () => Promise<string | null>;

  constructor(options: GatewayOptions) {
    const url = options.supabaseUrl.replace(/\/+$/, "");
    if (!/^https:\/\/.+/.test(url)) {
      throw new Error("A valid HTTPS Supabase project URL is required.");
    }
    this.baseUrl = `${url}/functions/v1/agentflow-channel-gateway`;
    this.getAccessToken = options.getAccessToken;
  }

  private async authorizedPost<T>(
    route: string,
    payload: Record<string, unknown>
  ): Promise<T> {
    const token = await this.getAccessToken();
    if (!token) {
      throw new Error("Your session has expired. Sign in again.");
    }

    const response = await fetch(`${this.baseUrl}/${route}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });

    const result = (await response.json().catch(() => ({}))) as
      | T
      | { error?: string };

    if (!response.ok) {
      const message =
        typeof result === "object" &&
        result !== null &&
        "error" in result &&
        typeof result.error === "string"
          ? result.error
          : `The channel service returned HTTP ${response.status}.`;
      throw new Error(message);
    }

    return result as T;
  }

  configureChannel(input: ChannelConfigureInput) {
    return this.authorizedPost<{
      ok: boolean;
      channel: {
        id: string;
        display_name: string;
        channel_type: string;
        status: string;
      };
      setup: Record<string, unknown>;
    }>("configure", input as unknown as Record<string, unknown>);
  }

  async startXAuthorization(input: XConnectInput): Promise<{
    ok: boolean;
    channelId: string;
    authorizationUrl: string;
    redirectUri: string;
    scope: string[];
  }> {
    const result = await this.authorizedPost<{
      ok: boolean;
      channelId: string;
      authorizationUrl: string;
      redirectUri: string;
      scope: string[];
    }>("x-connect", input as unknown as Record<string, unknown>);

    if (!result.authorizationUrl.startsWith("https://x.com/")) {
      throw new Error("The X authorization URL returned by the server is invalid.");
    }
    return result;
  }

  syncXMentions(channelId: string) {
    return this.authorizedPost<{
      ok: boolean;
      fetched: number;
      processed: number;
      skipped: number;
      failed: number;
      account?: string;
      baselineEstablished?: boolean;
      moreAvailable?: boolean;
      retryPending?: boolean;
    }>("x-sync", { channelId });
  }

  getXOperatorInsights(channelId: string, action: "summary" | "queue") {
    return this.authorizedPost<{
      ok: boolean;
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
    }>("x-ops", { channelId, action });
  }

  generateXReplyDraft(input: { channelId: string; tweetId: string; confirmedOptIn: boolean }) {
    return this.authorizedPost<{ ok: boolean; draft: string; provider: string; model: string }>("x-ai-draft", input);
  }

  replyToXMention(input: {
    channelId: string;
    tweetId: string;
    text: string;
    confirmedOptIn: boolean;
  }) {
    return this.authorizedPost<{
      ok: boolean;
      duplicate?: boolean;
      providerPostId?: string;
      messageSaved?: boolean;
    }>("x-reply", input);
  }

  publishXPost(input: {
    channelId: string;
    requestId: string;
    text: string;
    confirmedPublish: boolean;
  }) {
    return this.authorizedPost<{
      ok: boolean;
      duplicate?: boolean;
      providerPostId?: string;
    }>("x-publish", input);
  }

  flagXMention(input: {
    channelId: string;
    tweetId: string;
    detectionType: "spam" | "scam" | "phishing" | "harassment" | "abuse" | "flooding" | "suspicious_link" | "other";
  }) {
    return this.authorizedPost<{
      ok: boolean;
      duplicate?: boolean;
      caseId?: string;
    }>("x-flag", input);
  }

  checkChannel(channelId: string, repairWebhook = false) {
    return this.authorizedPost<{
      ok: boolean;
      status: string;
      message: string;
      details?: Record<string, unknown>;
    }>("status", { channelId, repairWebhook });
  }

  disconnectChannel(channelId: string) {
    return this.authorizedPost<{ ok: boolean; channelId: string; status: string; warning?: string }>(
      "disconnect", { channelId }
    );
  }


  manageWhatsAppGroups<T extends Record<string, unknown>>(input: T) {
    return this.authorizedPost<{
      ok: boolean; enabled?: boolean; requestId?: string; inviteLink?: string; synced?: number;
      status?: string; jobId?: string; providerMessageId?: string; requiredWebhookFields?: string[];
      groups?: Array<{ id: string; subject: string; status: string }>; message?: string; error?: string;
    }>("whatsapp-groups", input);
  }

  getWebsiteWidgetScriptUrl(publicIdentifier: string): string {
    if (!/^[A-Za-z0-9_-]{8,100}$/.test(publicIdentifier)) {
      throw new Error("The website channel identifier is invalid.");
    }
    return `${this.baseUrl}/widget.js?key=${encodeURIComponent(
      publicIdentifier
    )}`;
  }

  getWebsiteEmbedCode(publicIdentifier: string): string {
    const src = this.getWebsiteWidgetScriptUrl(publicIdentifier);
    return `<script async src="${src}"></script>`;
  }
}
