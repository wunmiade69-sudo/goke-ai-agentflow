export type UsageEventCostInput = {
  event_type?: unknown;
  metadata?: unknown;
  estimated_cost_usd?: unknown;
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

  const addProviderCost = (providerValue: unknown, costValue: unknown) => {
    if (typeof costValue !== "number" || !Number.isFinite(costValue) || costValue < 0) return;
    const provider = typeof providerValue === "string" && providerValue.trim()
      ? providerValue.trim()
      : "other";
    const providerSummary = byProvider[provider] ??= { estimatedCostUsd: 0, knownCostEvents: 0 };
    providerSummary.estimatedCostUsd += costValue;
    providerSummary.knownCostEvents += 1;
  };

  for (const event of events) {
    if (event.event_type !== "agent_message" && event.event_type !== "agent_message_failed") continue;

    const metadata = event.metadata && typeof event.metadata === "object" && !Array.isArray(event.metadata)
      ? event.metadata as Record<string, unknown>
      : {};
    const rawCost = typeof event.estimated_cost_usd === "number" || typeof event.estimated_cost_usd === "string"
      ? Number(event.estimated_cost_usd)
      : metadata.estimated_cost_usd;
    const breakdown = Array.isArray(metadata.provider_cost_breakdown)
      ? metadata.provider_cost_breakdown.filter((item) => item && typeof item === "object" && !Array.isArray(item)) as Record<string, unknown>[]
      : [];

    if (typeof rawCost === "number" && Number.isFinite(rawCost) && rawCost >= 0) {
      totalEstimatedCostUsd += rawCost;
      knownCostEvents += 1;
    } else if (breakdown.length) {
      const breakdownTotal = breakdown.reduce((total, item) => {
        const cost = item.estimated_cost_usd;
        return typeof cost === "number" && Number.isFinite(cost) && cost >= 0 ? total + cost : total;
      }, 0);
      totalEstimatedCostUsd += breakdownTotal;
      knownCostEvents += 1;
    }

    if (breakdown.length) {
      for (const item of breakdown) addProviderCost(item.provider, item.estimated_cost_usd);
    } else {
      addProviderCost(metadata.provider, rawCost);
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
