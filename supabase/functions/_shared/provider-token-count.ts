export type ProviderTokenCountMessage = {
  role: "user" | "assistant";
  content: string;
};

export type ProviderTokenCountTool = {
  name: string;
  description: string;
  parameters: Record<string, unknown>;
};

export type ProviderInputTokenCount = {
  inputTokens: number;
  method: "google-count-tokens" | "anthropic-count-tokens" | "openai-input-tokens" | "heuristic-fallback";
};

export type CountProviderInputArgs = {
  provider: string;
  model: string;
  apiKey: string;
  systemPrompt: string;
  message: string;
  history: readonly ProviderTokenCountMessage[];
  tools: readonly ProviderTokenCountTool[];
};

/** A conservative fallback for providers whose native count endpoint is unavailable. */
export function estimateProviderInputTokens(args: Pick<
  CountProviderInputArgs,
  "systemPrompt" | "message" | "history" | "tools"
>): number {
  const serialized = [
    args.systemPrompt,
    ...args.history.map((turn) => turn.role + ": " + turn.content),
    "user: " + args.message,
    JSON.stringify(args.tools)
  ].join("\n");
  const bytes = new TextEncoder().encode(serialized).length;
  return Math.max(1, Math.ceil(bytes / 2.5) + 16);
}

function withSafetyMargin(provider: string, tokens: number): number {
  const ratio = provider.toLowerCase() === "openai" ? 1.12 : 1.06;
  return Math.max(1, Math.ceil(tokens * ratio) + 8);
}

function googleTools(tools: readonly ProviderTokenCountTool[]): unknown[] {
  if (!tools.length) return [];
  return [{
    functionDeclarations: tools.map((tool) => {
      const parameters = { ...tool.parameters };
      delete (parameters as Record<string, unknown>).additionalProperties;
      return { name: tool.name, description: tool.description, parameters };
    })
  }];
}

/**
 * Uses native input token counting for Google, Anthropic and OpenAI.
 * If counting is unavailable, it returns a labelled conservative estimate.
 */
export async function countProviderInputTokens(
  args: CountProviderInputArgs,
  fetcher: typeof fetch = fetch
): Promise<ProviderInputTokenCount> {
  const provider = args.provider.trim().toLowerCase();
  const fallback = (): ProviderInputTokenCount => ({
    inputTokens: estimateProviderInputTokens(args),
    method: "heuristic-fallback"
  });

  if (!args.apiKey.trim() || provider === "openrouter") return fallback();

  const history = args.history.map((turn) => ({ role: turn.role, content: turn.content }));
  const messages = [...history, { role: "user" as const, content: args.message }];
  let url = "";
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  let body: Record<string, unknown> = {};
  let method: ProviderInputTokenCount["method"];

  if (provider === "google") {
    url = "https://generativelanguage.googleapis.com/v1beta/models/"
      + encodeURIComponent(args.model) + ":countTokens";
    headers["x-goog-api-key"] = args.apiKey;
    body = {
      generateContentRequest: {
        model: "models/" + args.model,
        systemInstruction: { parts: [{ text: args.systemPrompt }] },
        contents: messages.map((turn) => ({
          role: turn.role === "assistant" ? "model" : "user",
          parts: [{ text: turn.content }]
        })),
        ...(args.tools.length ? { tools: googleTools(args.tools) } : {})
      }
    };
    method = "google-count-tokens";
  } else if (provider === "anthropic") {
    url = "https://api.anthropic.com/v1/messages/count_tokens";
    headers["x-api-key"] = args.apiKey;
    headers["anthropic-version"] = "2023-06-01";
    body = {
      model: args.model,
      system: args.systemPrompt,
      messages,
      ...(args.tools.length ? {
        tools: args.tools.map((tool) => ({
          name: tool.name,
          description: tool.description,
          input_schema: tool.parameters
        }))
      } : {})
    };
    method = "anthropic-count-tokens";
  } else if (provider === "openai") {
    url = "https://api.openai.com/v1/responses/input_tokens";
    headers.Authorization = "Bearer " + args.apiKey;
    body = {
      model: args.model,
      instructions: args.systemPrompt,
      input: messages,
      ...(args.tools.length ? {
        tools: args.tools.map((tool) => ({
          type: "function",
          name: tool.name,
          description: tool.description,
          parameters: tool.parameters,
          strict: false
        }))
      } : {})
    };
    method = "openai-input-tokens";
  } else {
    return fallback();
  }

  try {
    const response = await fetcher(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(9000)
    });
    if (!response.ok) return fallback();
    const data = await response.json() as Record<string, unknown>;
    const tokens = Number(provider === "google" ? data.totalTokens : data.input_tokens);
    if (!Number.isSafeInteger(tokens) || tokens < 0) return fallback();
    return { inputTokens: withSafetyMargin(provider, tokens), method };
  } catch {
    return fallback();
  }
}
