import { assertEquals } from "jsr:@std/assert@1";
import { estimateProviderCost } from "./provider-cost.ts";

Deno.test("prices the default Starter Google model using the paid-tier rate", () => {
  assertEquals(
    estimateProviderCost("google", "gemini-3.5-flash-lite", 1_000_000, 1_000_000).usd,
    2.8
  );
});

Deno.test("prices the default Growth OpenAI model and dated model IDs", () => {
  assertEquals(
    estimateProviderCost("openai", "gpt-5.4-mini-2026-03-17", 1_000_000, 1_000_000).usd,
    5.25
  );
});

Deno.test("prices the default Business Anthropic model and its API alias", () => {
  assertEquals(
    estimateProviderCost("anthropic", "claude-haiku-4-5-20251001", 1_000_000, 1_000_000).usd,
    6
  );
  assertEquals(
    estimateProviderCost("anthropic", "claude-haiku-4-5", 1_000_000, 1_000_000).usd,
    6
  );
});

Deno.test("calculates token costs proportionally and never returns negative cost", () => {
  assertEquals(estimateProviderCost("google", "gemini-3.5-flash-lite", 100, 200).usd, 0.00053);
  assertEquals(estimateProviderCost("google", "gemini-3.5-flash-lite", -100, -200).usd, 0);
});

Deno.test("fails closed for unknown providers and unpriced models", () => {
  assertEquals(estimateProviderCost("google", "unknown-model", 100, 100), { usd: null, source: null });
  assertEquals(estimateProviderCost("anthropic", "claude-opus-latest", 100, 100), { usd: null, source: null });
  assertEquals(estimateProviderCost("unknown", "model", 100, 100), { usd: null, source: null });
});
