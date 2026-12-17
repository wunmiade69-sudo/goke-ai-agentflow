export type ProviderCostEstimate = {
  usd: number | null;
  source: string | null;
};

type ModelRate = {
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
  source: string;
};

// Exact model IDs/families below are intentionally allowlisted. A model with
// unknown pricing is rejected before a provider request can bypass the spend cap.
const MODEL_RATES: Record<string, Record<string, ModelRate>> = {
  google: {
    "gemini-3.5-flash-lite": {
      inputUsdPerMillion: 0.30,
      outputUsdPerMillion: 2.50,
      source: "https://ai.google.dev/gemini-api/docs/pricing"
    },
    "gemini-3.5-flash": {
      inputUsdPerMillion: 1.50,
      outputUsdPerMillion: 9.00,
      source: "https://ai.google.dev/gemini-api/docs/pricing"
    }
  },
  openai: {
    "gpt-5.4-mini": {
      inputUsdPerMillion: 0.75,
      outputUsdPerMillion: 4.50,
      source: "https://developers.openai.com/api/docs/models/gpt-5.4-mini"
    }
  },
  anthropic: {
    "claude-haiku-4-5": {
      inputUsdPerMillion: 1.00,
      outputUsdPerMillion: 5.00,
      source: "https://platform.claude.com/docs/en/models/haiku-4-5/overview"
    },
    "claude-haiku-4-5-20251001": {
      inputUsdPerMillion: 1.00,
      outputUsdPerMillion: 5.00,
      source: "https://platform.claude.com/docs/en/models/haiku-4-5/overview"
    }
  }
};

/**
 * Estimate standard paid-tier text token costs in USD.
 * Unknown provider/model combinations return null so a hard spend limit
 * can fail closed instead of silently reserving zero or an unpriced amount.
 */
export function estimateProviderCost(
  provider: string,
  model: string,
  inputTokens: number,
  outputTokens: number
): ProviderCostEstimate {
  const normalizedProvider = provider.trim().toLowerCase();
  const normalizedModel = model.trim().toLowerCase();

  if (normalizedProvider === "openrouter") {
    return { usd: 0, source: "https://openrouter.ai/collections/free-models/" };
  }

  const models = MODEL_RATES[normalizedProvider];
  if (!models) return { usd: null, source: null };

  const exactRate = models[normalizedModel];
  const familyRate = normalizedProvider === "openai" && normalizedModel.startsWith("gpt-5.4-mini")
    ? models["gpt-5.4-mini"]
    : undefined;
  const rate = exactRate ?? familyRate;
  if (!rate) return { usd: null, source: null };

  const safeInput = Number.isFinite(inputTokens) ? Math.max(0, inputTokens) : 0;
  const safeOutput = Number.isFinite(outputTokens) ? Math.max(0, outputTokens) : 0;
  const usd = (
    safeInput * rate.inputUsdPerMillion +
    safeOutput * rate.outputUsdPerMillion
  ) / 1_000_000;

  return { usd: Number(usd.toFixed(10)), source: rate.source };
}


export type ProviderUsageCall = {
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  continuation: boolean;
};

export type ProviderUsageSegment = {
  provider: string;
  model: string;
  inputTokens: number;
  outputTokens: number;
  providerCalls: number;
  continuationCalls: number;
  estimatedCostUsd: number | null;
  costSource: string | null;
};

export type ProviderUsageCostSummary = {
  segments: ProviderUsageSegment[];
  estimatedCostUsd: number | null;
  costSource: string | null;
};

function safeTokenCount(value: number): number {
  return Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
}

/**
 * Price every provider/model segment independently. A continuation that moves
 * from a paid provider to a free fallback must not reprice earlier paid tokens
 * at the fallback provider's rate.
 */
export function summarizeProviderUsageCosts(calls: readonly ProviderUsageCall[]): ProviderUsageCostSummary {
  const grouped = new Map<string, {
    provider: string;
    model: string;
    inputTokens: number;
    outputTokens: number;
    providerCalls: number;
    continuationCalls: number;
  }>();

  for (const call of calls) {
    const provider = String(call.provider ?? "").trim().toLowerCase();
    const model = String(call.model ?? "").trim();
    if (!provider || !model) continue;

    const key = JSON.stringify([provider, model.toLowerCase()]);
    const group = grouped.get(key) ?? {
      provider,
      model,
      inputTokens: 0,
      outputTokens: 0,
      providerCalls: 0,
      continuationCalls: 0
    };
    group.inputTokens += safeTokenCount(call.inputTokens);
    group.outputTokens += safeTokenCount(call.outputTokens);
    group.providerCalls += 1;
    if (call.continuation) group.continuationCalls += 1;
    grouped.set(key, group);
  }

  let totalCostUsd = 0;
  let hasUnknownPrice = false;
  const sources = new Set<string>();
  const segments: ProviderUsageSegment[] = [];

  for (const group of grouped.values()) {
    const estimate = estimateProviderCost(
      group.provider,
      group.model,
      group.inputTokens,
      group.outputTokens
    );
    if (estimate.usd === null) hasUnknownPrice = true;
    else totalCostUsd += estimate.usd;
    if (estimate.source) sources.add(estimate.source);

    segments.push({
      ...group,
      estimatedCostUsd: estimate.usd,
      costSource: estimate.source
    });
  }

  const costSource = hasUnknownPrice
    ? null
    : sources.size === 0
      ? null
      : sources.size === 1
        ? Array.from(sources)[0]
        : "multiple_model_rate_cards";

  return {
    segments,
    estimatedCostUsd: hasUnknownPrice ? null : Number(totalCostUsd.toFixed(10)),
    costSource
  };
}
