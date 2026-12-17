export type UsageEventCostInput = {
  event_type?: unknown;
  metadata?: unknown;
};

export type ProviderUsageCostSummary = {
  estimatedCostUsd: number;
  knownCostEvents: number;
};

export type UsageCostSummary = ProviderUsageCostSummary & {
  byProvider: Record<string, ProviderUsageCostSummary>;
};

/**
 * Sum recorded provider costs from both successful and failed AI attempts.
 * Failed provider calls can incur partial cost and are included in the
 * reservation ledger's hard spend checks, so the customer summary must use
 * the same recorded-cost basis.
 */
export function summarizeUsageCosts(events: readonly UsageEventCostInput[]): UsageCostSummary {
  let totalEstimatedCostUsd = 0;
  let knownCostEvents = 0;
  const byProvider: Record<string, ProviderUsageCostSummary> = {};

  for (const event of events) {
    if (event.event_type !== "agent_message" && event.event_type !== "agent_message_failed") continue;

    const metadata = event.metadata && typeof event.metadata === "object" && !Array.isArray(event.metadata)
      ? event.metadata as Record<string, unknown>
      : {};
    const rawCost = metadata.estimated_cost_usd;
    if (typeof rawCost !== "number" || !Number.isFinite(rawCost) || rawCost < 0) continue;

    totalEstimatedCostUsd += rawCost;
    knownCostEvents += 1;

    const providerUsage = Array.isArray(metadata.provider_usage)
      ? metadata.provider_usage.filter((segment): segment is Record<string, unknown> =>
        !!segment && typeof segment === "object" && !Array.isArray(segment))
      : [];

    if (providerUsage.length) {
      for (const segment of providerUsage) {
        const segmentCost = segment.estimated_cost_usd;
        if (typeof segmentCost !== "number" || !Number.isFinite(segmentCost) || segmentCost < 0) continue;
        const provider = typeof segment.provider === "string" && segment.provider.trim()
          ? segment.provider
          : "other";
        const providerSummary = byProvider[provider] ??= { estimatedCostUsd: 0, knownCostEvents: 0 };
        providerSummary.estimatedCostUsd += segmentCost;
        providerSummary.knownCostEvents += 1;
      }
    } else {
      // Legacy events contain one provider/model and no provider-level breakdown.
      const provider = typeof metadata.provider === "string" && metadata.provider.trim()
        ? metadata.provider
        : "other";
      const providerSummary = byProvider[provider] ??= { estimatedCostUsd: 0, knownCostEvents: 0 };
      providerSummary.estimatedCostUsd += rawCost;
      providerSummary.knownCostEvents += 1;
    }
  }

  const roundUsd = (value: number) => Number(value.toFixed(8));
  return {
    estimatedCostUsd: roundUsd(totalEstimatedCostUsd),
    knownCostEvents,
    byProvider: Object.fromEntries(
      Object.entries(byProvider).map(([provider, summary]) => [
        provider,
        { estimatedCostUsd: roundUsd(summary.estimatedCostUsd), knownCostEvents: summary.knownCostEvents }
      ])
    )
  };
}

/** Return the non-negative trial balance without rounding away sub-cent usage. */
export function calculateTrialCreditRemaining(
  trialCreditUsd: number | null | undefined,
  estimatedCostUsd: number
): number | null {
  if (trialCreditUsd == null || !Number.isFinite(trialCreditUsd) || trialCreditUsd < 0) return null;
  const used = Number.isFinite(estimatedCostUsd) ? Math.max(0, estimatedCostUsd) : 0;
  return Number(Math.max(0, trialCreditUsd - used).toFixed(8));
}


export type UsageEventTokenInput = {
  event_type?: unknown;
  unit?: unknown;
  quantity?: unknown;
  metadata?: unknown;
};

export type UsageTokenSummary = {
  requestCount: number;
  failedRequests: number;
  totalTokens: number;
  inputTokens: number;
  outputTokens: number;
};

/**
 * Count provider-reported tokens from completed and failed AI requests.
 * Failed responses can still consume billable input/output tokens.
 */
export function summarizeUsageTokenTotals(events: readonly UsageEventTokenInput[]): UsageTokenSummary {
  const summary: UsageTokenSummary = {
    requestCount: 0,
    failedRequests: 0,
    totalTokens: 0,
    inputTokens: 0,
    outputTokens: 0
  };

  for (const event of events) {
    if (event.event_type !== "agent_message" && event.event_type !== "agent_message_failed") continue;

    if (event.event_type === "agent_message") summary.requestCount += 1;
    else summary.failedRequests += 1;

    if (event.unit === "token") {
      const quantity = Number(event.quantity);
      if (Number.isFinite(quantity) && quantity > 0) summary.totalTokens += Math.floor(quantity);
    }

    const metadata = event.metadata && typeof event.metadata === "object" && !Array.isArray(event.metadata)
      ? event.metadata as Record<string, unknown>
      : {};
    const inputTokens = Number(metadata.input_tokens);
    const outputTokens = Number(metadata.output_tokens);
    if (Number.isFinite(inputTokens) && inputTokens > 0) summary.inputTokens += Math.floor(inputTokens);
    if (Number.isFinite(outputTokens) && outputTokens > 0) summary.outputTokens += Math.floor(outputTokens);
  }

  return summary;
}
