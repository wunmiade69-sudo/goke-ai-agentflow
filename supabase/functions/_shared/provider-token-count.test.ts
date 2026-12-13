import {
  countProviderInputTokens,
  estimateProviderInputTokens
} from "./provider-token-count.ts";

function assertEquals(actual: unknown, expected: unknown, message: string): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error(message + ": expected " + JSON.stringify(expected) + ", got " + JSON.stringify(actual));
  }
}

Deno.test("fallback token estimate is not one token per UTF-8 byte", () => {
  const estimated = estimateProviderInputTokens({
    systemPrompt: "You are a helpful business assistant.",
    history: [],
    message: "Summarise this invoice and explain the key dates.",
    tools: []
  });
  if (estimated <= 0 || estimated >= 120) {
    throw new Error("Expected a bounded token estimate, received " + estimated);
  }
});

Deno.test("uses Google's complete generateContentRequest for token counting", async () => {
  let captured: any;
  const result = await countProviderInputTokens({
    provider: "google",
    model: "gemini-3.5-flash-lite",
    apiKey: "test-key",
    systemPrompt: "System instructions",
    history: [{ role: "assistant", content: "Earlier answer" }],
    message: "Latest question",
    tools: [{
      name: "lookup",
      description: "Look up a record",
      parameters: { type: "object", properties: { query: { type: "string" } }, additionalProperties: false }
    }]
  }, async (input, init) => {
    captured = { url: String(input), body: JSON.parse(String(init?.body)), headers: init?.headers };
    return new Response(JSON.stringify({ totalTokens: 100 }), { status: 200 });
  });

  assertEquals(result, { inputTokens: 114, method: "google-count-tokens" }, "Google token count plus safety margin");
  assertEquals(captured.url, "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:countTokens", "Google count endpoint");
  const request = captured.body.generateContentRequest;
  assertEquals(request.model, "models/gemini-3.5-flash-lite", "Google model resource name");
  assertEquals(request.systemInstruction.parts[0].text, "System instructions", "System instruction is counted");
  assertEquals(request.contents.length, 2, "History and new message are counted");
  assertEquals(request.tools[0].functionDeclarations[0].name, "lookup", "Tool declarations are counted");
});

Deno.test("uses Anthropic's token-count endpoint and includes tools", async () => {
  let captured: any;
  const result = await countProviderInputTokens({
    provider: "anthropic",
    model: "claude-haiku-4-5-20251001",
    apiKey: "test-key",
    systemPrompt: "System instructions",
    history: [],
    message: "Latest question",
    tools: [{ name: "lookup", description: "Look up a record", parameters: { type: "object" } }]
  }, async (input, init) => {
    captured = { url: String(input), body: JSON.parse(String(init?.body)), headers: init?.headers };
    return new Response(JSON.stringify({ input_tokens: 250 }), { status: 200 });
  });

  assertEquals(result, { inputTokens: 273, method: "anthropic-count-tokens" }, "Anthropic token count plus safety margin");
  assertEquals(captured.url, "https://api.anthropic.com/v1/messages/count_tokens", "Anthropic count endpoint");
  assertEquals(captured.body.system, "System instructions", "System prompt is counted");
  assertEquals(captured.body.tools[0].name, "lookup", "Tools are counted");
});

Deno.test("uses OpenAI's input-token endpoint with instructions, history and tools", async () => {
  let captured: any;
  const result = await countProviderInputTokens({
    provider: "openai",
    model: "gpt-5.4-mini",
    apiKey: "test-key",
    systemPrompt: "System instructions",
    history: [{ role: "assistant", content: "Earlier answer" }],
    message: "Latest question",
    tools: [{ name: "lookup", description: "Look up a record", parameters: { type: "object" } }]
  }, async (input, init) => {
    captured = { url: String(input), body: JSON.parse(String(init?.body)), headers: init?.headers };
    return new Response(JSON.stringify({ input_tokens: 250 }), { status: 200 });
  });

  assertEquals(result, { inputTokens: 288, method: "openai-input-tokens" }, "OpenAI count plus safety margin");
  assertEquals(captured.url, "https://api.openai.com/v1/responses/input_tokens", "OpenAI count endpoint");
  assertEquals(captured.body.instructions, "System instructions", "OpenAI system instructions");
  assertEquals(captured.body.input.length, 2, "OpenAI history and current question");
  assertEquals(captured.body.tools[0].name, "lookup", "OpenAI tools are counted");
});

Deno.test("falls back conservatively when a provider's count endpoint fails", async () => {
  const result = await countProviderInputTokens({
    provider: "google",
    model: "gemini-3.5-flash-lite",
    apiKey: "test-key",
    systemPrompt: "System instructions",
    history: [],
    message: "Latest question",
    tools: []
  }, async () => new Response("unavailable", { status: 503 }));

  assertEquals(result.method, "heuristic-fallback", "Fallback source is explicit");
  if (result.inputTokens <= 0) throw new Error("Fallback token estimate must be positive");
});
