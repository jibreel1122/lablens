import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AiError } from "./client";

async function loadClient(overrides: Record<string, string> = {}) {
  process.env.LL_AI_BASE_URL = "https://agentrouter.org/v1";
  process.env.LL_AI_API_KEY = "test-key";
  process.env.LL_AI_MODEL = "gpt-5.6-sol";
  for (const name of [
    "LL_AI_MODEL_FALLBACK",
    "LL_AI_FALLBACK_BASE_URL",
    "LL_AI_FALLBACK_API_KEY",
    "LL_AI_FALLBACK_PROTOCOL",
    "LL_AI_FALLBACK_MODEL",
    "LL_AI_MODEL_VALIDATION",
  ]) delete process.env[name];
  Object.assign(process.env, overrides);
  vi.resetModules();
  return import("./client");
}

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("chatCompletion failure engineering", () => {
  const originalFetch = globalThis.fetch;
  const originalEnv = { ...process.env };

  beforeEach(() => {
    vi.restoreAllMocks();
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    process.env = { ...originalEnv };
    vi.resetModules();
  });

  it("succeeds on a normal response", async () => {
    const { chatCompletion } = await loadClient();
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse(200, { choices: [{ message: { content: "ok" } }] })
    );
    const out = await chatCompletion([{ role: "user", content: "hi" }], { retries: 1 });
    expect(out).toBe("ok");
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it("sends AgentRouter GPT headers and supports a model override", async () => {
    const { chatCompletion } = await loadClient();
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse(200, { choices: [{ message: { content: "ok" } }] })
    );
    await chatCompletion([{ role: "user", content: "hi" }], { model: "validator-model" });
    const [, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(body.model).toBe("validator-model");
    expect(body.max_tokens).toBe(900);
    expect(body.temperature).toBe(0);
    expect(JSON.parse(body.messages[0].content)).toEqual({ message: "hi" });
    expect((init.headers as Record<string, string>)["content-type"]).toBe("application/json; charset=utf-8");
    expect((init.headers as Record<string, string>)["accept"]).toBe("application/json");
    expect((init.headers as Record<string, string>)["authorization"]).toBe("Bearer test-key");
    expect((init.headers as Record<string, string>)["user-agent"]).toBe("QwenCode/0.2.0 (linux; x64)");
    expect((globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0][0]).toBe("https://agentrouter.org/v1/chat/completions");
  });

  it("routes Claude overrides through AgentRouter Messages with the same key", async () => {
    const { chatCompletion } = await loadClient({
      LL_AI_FALLBACK_BASE_URL: "https://agentrouter.org",
      LL_AI_FALLBACK_PROTOCOL: "anthropic",
    });
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse(200, { content: [{ type: "text", text: "ok" }] })
    );

    await expect(chatCompletion([{ role: "user", content: "hi" }], { model: "claude-opus-4-8" })).resolves.toBe("ok");
    const [url, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    const headers = init.headers as Record<string, string>;
    const body = JSON.parse(String(init.body));
    expect(url).toBe("https://agentrouter.org/v1/messages");
    expect(headers["x-api-key"]).toBe("test-key");
    expect(headers["anthropic-version"]).toBe("2023-06-01");
    expect(headers["user-agent"]).toBe("claude-cli/2.0.0 (external, cli)");
    expect(body.model).toBe("claude-opus-4-8");
    expect(JSON.parse(body.messages[0].content)).toEqual({ message: "hi" });
  });

  it("attaches a high-detail image to the OpenAI request", async () => {
    const { chatCompletion } = await loadClient();
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse(200, { choices: [{ message: { content: "ok" } }] })
    );

    await chatCompletion([{ role: "user", content: "read the table" }], {
      image: { data: "aGVsbG8=", mediaType: "image/png" },
    });
    const [, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(body.messages[0].content[1]).toMatchObject({
      type: "image_url",
      image_url: { url: "data:image/png;base64,aGVsbG8=", detail: "high" },
    });
  });

  it("passes provider reasoning controls through when requested", async () => {
    const { chatCompletion } = await loadClient();
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse(200, { choices: [{ message: { content: "ok" } }] })
    );
    await chatCompletion([{ role: "user", content: "extract" }], { reasoning: { effort: "none" } });
    const [, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(init.body)).reasoning.effort).toBe("none");
  });

  it("preserves Arabic text in the UTF-8 request body", async () => {
    const { chatCompletion } = await loadClient();
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse(200, { choices: [{ message: { content: "حسناً" } }] })
    );
    await chatCompletion([{ role: "user", content: "اقرأ هذا التقرير بالعربية" }]);
    const [, init] = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body));
    expect(JSON.parse(body.messages[0].content)).toEqual({ message: "اقرأ هذا التقرير بالعربية" });
  });

  it("does NOT retry authentication failures (401)", async () => {
    const { chatCompletion } = await loadClient();
    globalThis.fetch = vi.fn().mockResolvedValue(jsonResponse(401, { error: { message: "Invalid API Key!" } }));
    const err = (await chatCompletion([{ role: "user", content: "hi" }], { retries: 2 }).catch((e) => e)) as AiError;
    expect(err.code).toBe("http");
    expect(err.status).toBe(401);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it("does NOT retry 400/403/404", async () => {
    const { chatCompletion } = await loadClient();
    for (const status of [400, 403, 404]) {
      globalThis.fetch = vi.fn().mockResolvedValue(jsonResponse(status, { error: { message: "x" } }));
      const err = (await chatCompletion([{ role: "user", content: "hi" }], { retries: 2 }).catch((e) => e)) as AiError;
      expect(err.status).toBe(status);
      expect(globalThis.fetch).toHaveBeenCalledTimes(1);
    }
  });

  it("retries 429 with bounded attempts", async () => {
    const { chatCompletion } = await loadClient();
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(429, { error: { message: "rate limited" } }))
      .mockResolvedValueOnce(jsonResponse(200, { choices: [{ message: { content: "ok" } }] }));
    const out = await chatCompletion([{ role: "user", content: "hi" }], { retries: 1 });
    expect(out).toBe("ok");
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it("honors a provider Retry-After hint without exposing the response body", async () => {
    const { chatCompletion } = await loadClient();
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: { message: "slow down" } }), { status: 429, headers: { "retry-after": "0" } }))
      .mockResolvedValueOnce(jsonResponse(200, { choices: [{ message: { content: "ok" } }] }));
    await expect(chatCompletion([{ role: "user", content: "hi" }], { retries: 1 })).resolves.toBe("ok");
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it("classifies OpenAI usage quota without exposing the provider body", async () => {
    const { chatCompletion } = await loadClient();
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse(429, {
        error: { code: "insufficient_quota", message: "Add credits." },
      })
    );
    const err = (await chatCompletion([{ role: "user", content: "hi" }], { retries: 0 }).catch((e) => e)) as AiError;
    expect(err.status).toBe(429);
    expect(err.message).toBe("ai quota");
    expect(err.message).not.toContain("Add credits");
  });

  it("retries 504 then gives up after bounded retries", async () => {
    const { chatCompletion } = await loadClient();
    globalThis.fetch = vi.fn().mockResolvedValue(jsonResponse(504, {}));
    const err = (await chatCompletion([{ role: "user", content: "hi" }], { retries: 2 }).catch((e) => e)) as AiError;
    expect(err.code).toBe("http");
    expect(err.status).toBe(504);
    expect(globalThis.fetch).toHaveBeenCalledTimes(3);
  });

  it("retries 500 and 503", async () => {
    const { chatCompletion } = await loadClient();
    for (const status of [500, 503]) {
      globalThis.fetch = vi
        .fn()
        .mockResolvedValueOnce(jsonResponse(status, {}))
        .mockResolvedValueOnce(jsonResponse(200, { choices: [{ message: { content: "ok" } }] }));
      const out = await chatCompletion([{ role: "user", content: "hi" }], { retries: 1 });
      expect(out).toBe("ok");
    }
  });

  it("handles timeouts as AiError timeout and retries once", async () => {
    const { chatCompletion } = await loadClient();
    const timeout = Object.assign(new Error("The operation was aborted due to timeout"), { name: "TimeoutError" });
    globalThis.fetch = vi
      .fn()
      .mockRejectedValueOnce(timeout)
      .mockResolvedValueOnce(jsonResponse(200, { choices: [{ message: { content: "ok" } }] }));
    const out = await chatCompletion([{ role: "user", content: "hi" }], { retries: 1 });
    expect(out).toBe("ok");
    expect(globalThis.fetch).toHaveBeenCalledTimes(2);
  });

  it("surfaces timeout after retries exhausted", async () => {
    const { chatCompletion } = await loadClient();
    const timeout = Object.assign(new Error("aborted"), { name: "TimeoutError" });
    globalThis.fetch = vi.fn().mockRejectedValue(timeout);
    const err = (await chatCompletion([{ role: "user", content: "hi" }], { retries: 1 }).catch((e) => e)) as AiError;
    expect(err.code).toBe("timeout");
  });

  it("rescues a timed-out primary model with the configured fallback model", async () => {
    const { chatCompletion } = await loadClient({ LL_AI_MODEL_FALLBACK: "gpt-5.5" });
    const timeout = Object.assign(new Error("aborted"), { name: "TimeoutError" });
    globalThis.fetch = vi
      .fn()
      .mockRejectedValueOnce(timeout) // primary, attempt 1
      .mockRejectedValueOnce(timeout) // primary, attempt 2 (retry 1)
      .mockResolvedValueOnce(jsonResponse(200, { choices: [{ message: { content: "ok" } }] })); // fallback
    const out = await chatCompletion([{ role: "user", content: "hi" }], { retries: 1 });
    expect(out).toBe("ok");
    expect(globalThis.fetch).toHaveBeenCalledTimes(3);
  });

  it("rescues a transient GPT failure with Opus on the Messages route", async () => {
    const { chatCompletion } = await loadClient({
      LL_AI_FALLBACK_BASE_URL: "https://agentrouter.org",
      LL_AI_FALLBACK_PROTOCOL: "anthropic",
      LL_AI_FALLBACK_MODEL: "claude-opus-4-8",
    });
    globalThis.fetch = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse(503, {}))
      .mockResolvedValueOnce(jsonResponse(200, { content: [{ type: "text", text: "ok" }] }));

    await expect(chatCompletion([{ role: "user", content: "hi" }], { retries: 0 })).resolves.toBe("ok");
    const calls = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls as Array<[string, RequestInit]>;
    expect(calls.map(([url]) => url)).toEqual([
      "https://agentrouter.org/v1/chat/completions",
      "https://agentrouter.org/v1/messages",
    ]);
    expect(JSON.parse(String(calls[1][1].body)).model).toBe("claude-opus-4-8");
  });

  it("does not switch to the fallback model for authentication failures", async () => {
    const { chatCompletion } = await loadClient({ LL_AI_MODEL_FALLBACK: "gpt-5.5" });
    globalThis.fetch = vi.fn().mockResolvedValue(jsonResponse(401, { error: { message: "Invalid API Key!" } }));
    const err = (await chatCompletion([{ role: "user", content: "hi" }], { retries: 1 }).catch((e) => e)) as AiError;
    expect(err.code).toBe("http");
    expect(err.status).toBe(401);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);
  });

  it("classifies network failures as network errors", async () => {
    const { chatCompletion } = await loadClient();
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError("fetch failed"));
    const err = (await chatCompletion([{ role: "user", content: "hi" }], { retries: 0 }).catch((e) => e)) as AiError;
    expect(err.code).toBe("network");
  });

  it("treats malformed JSON from the provider as an error", async () => {
    const { chatCompletion } = await loadClient();
    globalThis.fetch = vi.fn().mockResolvedValue(new Response("<html>gateway error</html>", { status: 200 }));
    const err = (await chatCompletion([{ role: "user", content: "hi" }], { retries: 0 }).catch((e) => e)) as AiError;
    expect(err.code).toBe("network");
  });

  it("treats empty content as an error", async () => {
    const { chatCompletion } = await loadClient();
    globalThis.fetch = vi.fn().mockResolvedValue(jsonResponse(200, { choices: [{ message: { content: "  " } }] }));
    const err = (await chatCompletion([{ role: "user", content: "hi" }], { retries: 0 }).catch((e) => e)) as AiError;
    expect(err.code).toBe("empty");
  });

  it("never echoes provider response bodies in error messages (report data stays server-internal)", async () => {
    const { chatCompletion } = await loadClient();
    const bodyWithReportData = JSON.stringify({
      error: { message: '{"tests":[{"name":"Hemoglobin","result":"13.2","range":"13-17"}]}' },
    });
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(bodyWithReportData, { status: 500 }));
    const err = (await chatCompletion([{ role: "user", content: "hi" }], { retries: 0 }).catch((e) => e)) as AiError;
    expect(err.message).toBe("ai http 500");
    expect(err.message).not.toContain("Hemoglobin");
    expect(err.message).not.toContain("13.2");
  });

  it("throws not-configured when the AI is disabled", async () => {
    delete process.env.LL_AI_BASE_URL;
    delete process.env.LL_AI_API_KEY;
    vi.resetModules();
    const { chatCompletion } = await import("./client");
    const err = (await chatCompletion([{ role: "user", content: "hi" }]).catch((e) => e)) as AiError;
    expect(err.code).toBe("not-configured");
  });
});
