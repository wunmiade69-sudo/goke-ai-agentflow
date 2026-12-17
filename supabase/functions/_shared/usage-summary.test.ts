import {
  calculateTrialCreditRemaining,
  summarizeUsageCosts,
  summarizeUsageTokenTotals
} from "./usage-summary.ts";

function assertEquals(actual: unknown, expected: unknown, message: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(message + ": expected " + JSON.stringify(expected) + ", got " + JSON.stringify(actual));
  }
}

Deno.test("includes costs from successful and failed AI provider attempts", () => {
  const summary = summarizeUsageCosts([
    { event_type: "agent_message", metadata: { provider: "google", estimated_cost_usd: 0.0003957 } },
    { event_type: "agent_message_failed", metadata: { provider: "google", estimated_cost_usd: 0.0001 } },
    { event_type: "agent_message", metadata: { provider: "openai", estimated_cost_usd: 0.00125 } }
  ]);

  assertEquals(summary.estimatedCostUsd, 0.0017457, "All AI attempt costs");
  assertEquals(summary.knownCostEvents, 3, "Known-cost event count");
  assertEquals(summary.byProvider, {
    google: { estimatedCostUsd: 0.0004957, knownCostEvents: 2 },
    openai: { estimatedCostUsd: 0.00125, knownCostEvents: 1 }
  }, "Per-provider costs include failed attempts");
});

Deno.test("ignores unrelated events and missing, negative or non-numeric cost metadata", () => {
  const summary = summarizeUsageCosts([
    { event_type: "agent_message", metadata: { estimated_cost_usd: 0.0002 } },
    { event_type: "agent_message_failed", metadata: { estimated_cost_usd: -1 } },
    { event_type: "agent_message", metadata: { estimated_cost_usd: "0.5" } },
    { event_type: "community_event", metadata: { provider: "google", estimated_cost_usd: 9 } },
    { event_type: "agent_message_failed", metadata: { provider: "google" } }
  ]);

  assertEquals(summary.estimatedCostUsd, 0.0002, "Only valid AI cost metadata");
  assertEquals(summary.knownCostEvents, 1, "Only one known-cost event");
});

Deno.test("calculates a precise remaining trial balance and clamps it at zero", () => {
  assertEquals(calculateTrialCreditRemaining(1.5, 0.0187782), 1.4812218, "Remaining trial credit");
  assertEquals(calculateTrialCreditRemaining(1.5, 1.6), 0, "No negative credit balance");
  assertEquals(calculateTrialCreditRemaining(null, 0.1), null, "No trial balance for paid subscriptions");
});


Deno.test("attributes mixed-provider event cost to each provider segment without double counting", () => {
  const summary = summarizeUsageCosts([
    {
      event_type: "agent_message",
      metadata: {
        provider: "mixed",
        model: "multiple_models",
        estimated_cost_usd: 0.00155,
        provider_usage: [
          { provider: "google", model: "gemini-3.5-flash-lite", estimated_cost_usd: 0.00155, input_tokens: 1_000, output_tokens: 500 },
          { provider: "openrouter", model: "openrouter/free", estimated_cost_usd: 0, input_tokens: 500, output_tokens: 250 }
        ]
      }
    }
  ]);

  assertEquals(summary.estimatedCostUsd, 0.00155, "The event total is counted once");
  assertEquals(summary.knownCostEvents, 1, "The event remains one known-cost event");
  assertEquals(summary.byProvider, {
    google: { estimatedCostUsd: 0.00155, knownCostEvents: 1 },
    openrouter: { estimatedCostUsd: 0, knownCostEvents: 1 }
  }, "The event cost is attributed to its actual provider segments");
});

Deno.test("keeps legacy single-provider events compatible", () => {
  const summary = summarizeUsageCosts([
    { event_type: "agent_message", metadata: { provider: "google", estimated_cost_usd: 0.0004 } }
  ]);

  assertEquals(summary.byProvider, {
    google: { estimatedCostUsd: 0.0004, knownCostEvents: 1 }
  }, "Legacy provider attribution");
});


Deno.test("counts provider-reported tokens from failed requests in allowance totals", () => {
  const summary = summarizeUsageTokenTotals([
    {
      event_type: "agent_message",
      unit: "token",
      quantity: 1_500,
      metadata: { input_tokens: 1_000, output_tokens: 500 }
    },
    {
      event_type: "agent_message_failed",
      unit: "token",
      quantity: 420,
      metadata: { input_tokens: 300, output_tokens: 120 }
    },
    {
      event_type: "agent_message_failed",
      unit: "request",
      quantity: 1,
      metadata: { input_tokens: 0, output_tokens: 0 }
    },
    {
      event_type: "community_event",
      unit: "token",
      quantity: 99_999,
      metadata: { input_tokens: 99_999, output_tokens: 0 }
    }
  ]);

  assertEquals(summary, {
    requestCount: 1,
    failedRequests: 2,
    totalTokens: 1_920,
    inputTokens: 1_300,
    outputTokens: 620
  }, "Successful and failed provider-reported usage");
});

Deno.test("keeps legacy failed events without token-unit metadata as request-only", () => {
  const summary = summarizeUsageTokenTotals([
    { event_type: "agent_message_failed", quantity: 1, unit: "request", metadata: {} }
  ]);
  assertEquals(summary.totalTokens, 0, "No invented tokens for legacy failed events");
});
