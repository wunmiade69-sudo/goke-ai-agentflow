export type ProviderCostEstimate = {
  usd: number | null;
  source: string | null;
};

type ModelRate = {
  inputUsdPerMillion: number;
  outputUsdPerMillion: number;
  cachedInputUsdPerMillion?: number;
  cacheWriteInputUsdPerMillion?: number;
  source: string;
};

// Exact model IDs/families below are intentionally allowlisted. A model with
// unknown pricing is rejected before a provider request can bypass the spend cap.
const MODEL_RATES: Record<string, Record<string, ModelRate>> = {
  google: {
    "gemini-3.5-flash-lite": {
      inputUsdPerMillion: 0.30,
      outputUsdPerMillion: 2.50,
      cachedInputUsdPerMillion: 0.03,
      source: "https://ai.google.dev/gemini-api/docs/pricing"
    },
    "gemini-3.8-flash": {
      inputUsdPerMillion: 0.75,
      outputUsdPerMillion: 3.75,
      cachedInputUsdPerMillion: 0.075,
      source: "https://ai.google.dev/gemini-api/docs/pricing"
    }
  },
  openai: {
    "gpt-5.4-mini": {
      inputUsdPerMillion: 0.75,
      outputUsdPerMillion: 4.50,
      cachedInputUsdPerMillion: 0.075,
      source: "https://developers.openai.com/api/docs/models/gpt-5.4-mini"
    }
  },
  anthropic: {
    "claude-haiku-4-5": {
      inputUsdPerMillion: 1.00,
      outputUsdPerMillion: 5.00,
      cachedInputUsdPerMillion: 0.10,
      cacheWriteInputUsdPerMillion: 1.25,
      source: "https://platform.claude.com/docs/en/models/haiku-4-5/overview"
    },
    "claude-haiku-4-5-20251001": {
      inputUsdPerMillion: 1.00,
      outputUsdPerMillion: 5.00,
      cachedInputUsdPerMillion: 0.10,
      cacheWriteInputUsdPerMillion: 1.25,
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
  outputTokens: number,
  cachedInputTokens = 0,
  cacheWriteInputTokens = 0,
  pricingDate: Date = new Date()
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
  const selectedRate = exactRate ?? familyRate;
  if (!selectedRate) return { usd: null, source: null };
  const rate = { ...selectedRate };

  if (normalizedProvider === "google" && normalizedModel === "gemini-3.8-flash"
      && pricingDate.getTime() >= Date.UTC(2027, 0, 1)) {
    rate.inputUsdPerMillion = 1.50;
    rate.outputUsdPerMillion = 7.50;
    rate.cachedInputUsdPerMillion = 0.15;
  }

  const safeInput = Number.isFinite(inputTokens) ? Math.max(0, inputTokens) : 0;
  const safeOutput = Number.isFinite(outputTokens) ? Math.max(0, outputTokens) : 0;
  const safeCacheWrite = Math.min(safeInput, Number.isFinite(cacheWriteInputTokens) ? Math.max(0, cacheWriteInputTokens) : 0);
  const safeCacheRead = Math.min(
    safeInput - safeCacheWrite,
    Number.isFinite(cachedInputTokens) ? Math.max(0, cachedInputTokens) : 0
  );
  if ((safeCacheRead > 0 && rate.cachedInputUsdPerMillion == null)
      || (safeCacheWrite > 0 && rate.cacheWriteInputUsdPerMillion == null)) {
    return { usd: null, source: null };
  }
  const normalInput = safeInput - safeCacheRead - safeCacheWrite;
  const usd = (
    normalInput * rate.inputUsdPerMillion +
    safeCacheRead * (rate.cachedInputUsdPerMillion ?? rate.inputUsdPerMillion) +
    safeCacheWrite * (rate.cacheWriteInputUsdPerMillion ?? rate.inputUsdPerMillion) +
    safeOutput * rate.outputUsdPerMillion
  ) / 1_000_000;

  return { usd: Number(usd.toFixed(10)), source: rate.source };
}
