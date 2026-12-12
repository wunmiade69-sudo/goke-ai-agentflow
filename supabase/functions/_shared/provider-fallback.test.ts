import { shouldUseFreeFallback } from "./provider-fallback.ts";

const base = {
  activeProvider: "anthropic",
  hasFallbackKey: true,
  webBrowsingRequested: false,
  businessActionRequested: false,
  transientProviderFailure: true,
  primaryAuthFailure: false
};

Deno.test("allows a free fallback after a transient continuation failure", () => {
  if (!shouldUseFreeFallback(base)) throw new Error("A safe continuation should be eligible for fallback");
});

Deno.test("allows fallback after a transient first-call failure", () => {
  if (!shouldUseFreeFallback({ ...base, activeProvider: "google" })) {
    throw new Error("A safe first call should be eligible for fallback");
  }
});

Deno.test("does not fall back for web research or business actions", () => {
  if (shouldUseFreeFallback({ ...base, webBrowsingRequested: true })) throw new Error("Web research must stay on its selected provider");
  if (shouldUseFreeFallback({ ...base, businessActionRequested: true })) throw new Error("Business actions must not use a text-only fallback");
});

Deno.test("does not retry fallback, auth failures, or permanent failures", () => {
  if (shouldUseFreeFallback({ ...base, activeProvider: "openrouter" })) throw new Error("Fallback must not recursively fall back");
  if (shouldUseFreeFallback({ ...base, primaryAuthFailure: true })) throw new Error("Authentication failures need owner action");
  if (shouldUseFreeFallback({ ...base, transientProviderFailure: false })) throw new Error("Permanent failures must not fall back");
  if (shouldUseFreeFallback({ ...base, hasFallbackKey: false })) throw new Error("Fallback requires a configured key");
});
