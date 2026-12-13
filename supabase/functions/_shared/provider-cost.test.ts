import { estimateProviderCost } from "./provider-cost.ts";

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
    estimateProviderCost("google", "gemini-3.5-flash", 100, 100),
    { usd: null, source: null },
    "Unlisted Google model"
  );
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

Deno.test("prices cached input at provider-specific cache rates", () => {
  assertEquals(
    estimateProviderCost("openai", "gpt-5.4-mini", 1_000_000, 0, 500_000).usd,
    0.4125,
    "OpenAI cached input price"
  );
  assertEquals(
    estimateProviderCost("anthropic", "claude-haiku-4-5", 1_000_000, 0, 500_000, 250_000).usd,
    0.6125,
    "Anthropic read and 5-minute cache-write price"
  );
  assertEquals(
    estimateProviderCost("google", "gemini-3.5-flash-lite", 1_000_000, 0, 500_000).usd,
    0.165,
    "Gemini context-cache input price"
  );
});

Deno.test("fails closed when cache usage has no verified cache price", () => {
  assertEquals(
    estimateProviderCost("google", "gemini-3.5-flash", 1_000_000, 0, 500_000),
    { usd: null, source: null },
    "Unknown Google cache rate"
  );
});

Deno.test("uses the dated Gemini 3.8 Flash price on the correct effective date", () => {
  assertEquals(
    estimateProviderCost("google", "gemini-3.8-flash", 1_000_000, 1_000_000, 1_000_000, 0, new Date("2026-12-31T23:59:59Z")).usd,
    4.5,
    "Promotional Gemini 3.8 Flash price through December 31"
  );
  assertEquals(
    estimateProviderCost("google", "gemini-3.8-flash", 1_000_000, 1_000_000, 1_000_000, 0, new Date("2027-01-01T00:00:00Z")).usd,
    9,
    "Standard Gemini 3.8 Flash price from January 1"
  );
});
