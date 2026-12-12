export type FreeFallbackEligibility = {
  activeProvider: string;
  hasFallbackKey: boolean;
  webBrowsingRequested: boolean;
  businessActionRequested: boolean;
  transientProviderFailure: boolean;
  primaryAuthFailure: boolean;
};

/**
 * Permit the no-key free fallback for ordinary conversation after any provider
 * call, including a continuation call, but never for web research, business
 * actions, authentication failures, or a request already running on fallback.
 */
export function shouldUseFreeFallback(input: FreeFallbackEligibility): boolean {
  return input.activeProvider !== "openrouter"
    && input.hasFallbackKey
    && !input.webBrowsingRequested
    && !input.businessActionRequested
    && input.transientProviderFailure
    && !input.primaryAuthFailure;
}
