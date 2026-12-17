import { estimateProviderCost, summarizeProviderUsageCosts } from "./provider-cost.ts";

function assertEquals(actual: unknown, expected: unknown, message: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(message + ": expected " + JSON.stringify(expected) + ", got " + JSON.stringify(actual));
  }
}

Deno.test("prices the default Starter Google model using the paid-tier rate", () => {
  assertEquals(
    estimateProviderCost("google", "gemini-3.5-flash-lite", 1_000_000, 1_000_000).usd,
    2.8,
    "Google model price"
  );
});

Deno.test("prices the default Growth OpenAI model and dated model IDs", () => {
  assertEquals(
    estimateProviderCost("openai", "gpt-5.4-mini-2026-03-17", 1_000_000, 1_000_000).usd,
    5.25,
    "OpenAI model price"
  );
});

Deno.test("prices the default Business Anthropic model and its API alias", () => {
  assertEquals(
    estimateProviderCost("anthropic", "claude-haiku-4-5-20251001", 1_000_000, 1_000_000).usd,
    6,
    "Anthropic dated model price"
  );
  assertEquals(
    estimateProviderCost("anthropic", "claude-haiku-4-5", 1_000_000, 1_000_000).usd,
    6,
    "Anthropic model alias price"
  );
});

Deno.test("calculates token costs proportionally and never returns negative cost", () => {
  assertEquals(
    estimateProviderCost("google", "gemini-3.5-flash-lite", 100, 200).usd,
    0.00053,
    "Proportional token cost"
  );
  assertEquals(
    estimateProviderCost("google", "gemini-3.5-flash-lite", -100, -200).usd,
    0,
    "Negative token counts"
  );
});

Deno.test("fails closed for unknown providers and unpriced models", () => {
  assertEquals(
    estimateProviderCost("google", "unknown-model", 100, 100),
    { usd: null, source: null },
    "Unknown Google model"
  );
  assertEquals(
    estimateProviderCost("anthropic", "claude-opus-latest", 100, 100),
    { usd: null, source: null },
    "Unpriced Anthropic model"
  );
  assertEquals(
    estimateProviderCost("unknown", "model", 100, 100),
    { usd: null, source: null },
    "Unknown provider"
  );
});


Deno.test("prices paid-provider output separately from a free fallback continuation", () => {
  const summary = summarizeProviderUsageCosts([
    {
      provider: "google",
      model: "gemini-3.5-flash-lite",
      inputTokens: 1_000,
      outputTokens: 500,
      continuation: false
    },
    {
      provider: "openrouter",
      model: "openrouter/free",
      inputTokens: 500,
      outputTokens: 250,
      continuation: true
    }
  ]);

  assertEquals(summary.estimatedCostUsd, 0.00155, "Paid Google segment is not repriced as free");
  assertEquals(summary.segments, [
    {
      provider: "google",
      model: "gemini-3.5-flash-lite",
      inputTokens: 1_000,
      outputTokens: 500,
      providerCalls: 1,
      continuationCalls: 0,
      estimatedCostUsd: 0.00155,
      costSource: "https://ai.google.dev/gemini-api/docs/pricing"
    },
    {
      provider: "openrouter",
      model: "openrouter/free",
      inputTokens: 500,
      outputTokens: 250,
      providerCalls: 1,
      continuationCalls: 1,
      estimatedCostUsd: 0,
      costSource: "https://openrouter.ai/collections/free-models/"
    }
  ], "Provider-specific usage segments");
});

Deno.test("groups repeated calls by provider and model before pricing", () => {
  const summary = summarizeProviderUsageCosts([
    { provider: "google", model: "gemini-3.5-flash-lite", inputTokens: 100, outputTokens: 50, continuation: false },
    { provider: "google", model: "gemini-3.5-flash-lite", inputTokens: 200, outputTokens: 100, continuation: true }
  ]);

  assertEquals(summary.segments, [{
    provider: "google",
    model: "gemini-3.5-flash-lite",
    inputTokens: 300,
    outputTokens: 150,
    providerCalls: 2,
    continuationCalls: 1,
    estimatedCostUsd: 0.000465,
    costSource: "https://ai.google.dev/gemini-api/docs/pricing"
  }], "Grouped provider and model usage");
});
