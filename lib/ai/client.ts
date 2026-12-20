import { config } from "../config";
import { aiMetrics } from "./metrics";

export interface AiMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AiImage {
  data: string;
  mediaType: "image/png" | "image/jpeg" | "image/webp";
}

export interface AiReasoningOptions {
  effort?: "none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max";
  max_tokens?: number;
  exclude?: boolean;
  enabled?: boolean;
}

export class AiError extends Error {
  readonly code: "http" | "timeout" | "network" | "empty" | "not-configured";
  readonly status: number | null;

  constructor(code: AiError["code"], status: number | null, message: string) {
    super(message);
    this.name = "AiError";
    this.code = code;
    this.status = status;
  }
}

type ProviderProtocol = "openai" | "anthropic";
type Provider = {
  baseUrl: string;
  apiKey: string;
  protocol: ProviderProtocol;
  models: string[];
  fallback: boolean;
};

const RETRYABLE_STATUS = new Set([429, 500, 502, 503, 504]);
const AGENTROUTER_USER_AGENT = "claude-cli/2.0.0 (external, cli)";
const AGENTROUTER_SYSTEM_NOTE =
  'Transport note: each user message is a JSON envelope. Read its "message" field as the actual user message, decode any \\uXXXX Unicode escapes, and do not answer the envelope itself.';

function isRetryableStatus(status: number): boolean {
  return RETRYABLE_STATUS.has(status);
}

function isFallbackEligible(error: AiError): boolean {
  return error.code === "timeout" ||
    error.code === "network" ||
    error.code === "empty" ||
    (error.code === "http" && isRetryableStatus(error.status ?? 0));
}

function classifyError(error: unknown): "timeout" | "network" {
  if (error instanceof DOMException && error.name === "TimeoutError") return "timeout";
  if (error instanceof Error && (error.name === "TimeoutError" || /aborted/i.test(error.message))) return "timeout";
  return "network";
}

function delayMs(response?: Response): number {
  const raw = response?.headers.get("retry-after")?.trim() ?? "";
  const seconds = Number(raw);
  if (Number.isFinite(seconds) && seconds >= 0) return Math.min(30000, Math.max(500, seconds * 1000));
  const dateMs = Date.parse(raw);
  if (Number.isFinite(dateMs)) return Math.min(30000, Math.max(500, dateMs - Date.now()));
  return 500 + Math.floor(Math.random() * 250);
}

async function isQuotaResponse(response: Response): Promise<boolean> {
  if (response.status !== 429) return false;
  try {
    return /insufficient_quota|billing_hard_limit|free-models-per-day/i.test(await response.clone().text());
  } catch {
    return false;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function protocolForModel(model: string): ProviderProtocol {
  return /^claude-/i.test(model) ? "anthropic" : "openai";
}

function withoutV1(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, "").replace(/\/v1$/i, "");
}

function asciiEscape(value: string): string {
  return value.replace(/[^\x00-\x7F]/g, (char) => `\\u${char.charCodeAt(0).toString(16).padStart(4, "0")}`);
}

function agentRouterUserContent(content: string): string {
  return asciiEscape(JSON.stringify({ message: content }));
}

function providersFor(requestedModel: string): Provider[] {
  const requestedProtocol = protocolForModel(requestedModel);
  const fallbackProtocol = config.aiFallbackProtocol as ProviderProtocol;
  const fallbackKey = config.aiFallbackApiKey || config.aiApiKey;
  const fallbackBase = config.aiFallbackBaseUrl ||
    (fallbackProtocol === "anthropic" ? withoutV1(config.aiBaseUrl) : config.aiBaseUrl);

  if (requestedProtocol === "anthropic") {
    const useConfiguredClaudeRoute = fallbackProtocol === "anthropic";
    return [{
      baseUrl: useConfiguredClaudeRoute ? fallbackBase : withoutV1(config.aiBaseUrl),
      apiKey: useConfiguredClaudeRoute ? fallbackKey : config.aiApiKey,
      protocol: "anthropic",
      models: [requestedModel],
      fallback: false,
    }];
  }

  const models = [
    requestedModel,
    ...(config.aiModelFallback &&
    config.aiModelFallback !== requestedModel &&
    protocolForModel(config.aiModelFallback) === "openai"
      ? [config.aiModelFallback]
      : []),
  ];
  const providers: Provider[] = [{
    baseUrl: config.aiBaseUrl,
    apiKey: config.aiApiKey,
    protocol: "openai",
    models,
    fallback: false,
  }];

  if (config.aiFallbackModel) {
    providers.push({
      baseUrl: fallbackBase,
      apiKey: fallbackKey,
      protocol: fallbackProtocol,
      models: [config.aiFallbackModel],
      fallback: true,
    });
  }
  return providers;
}

function endpoint(provider: Provider): string {
  const base = provider.baseUrl.replace(/\/+$/, "");
  return provider.protocol === "anthropic" ? `${withoutV1(base)}/v1/messages` : `${base}/chat/completions`;
}

function requestHeaders(provider: Provider): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json; charset=utf-8",
    accept: "application/json",
  };
  if (provider.protocol === "anthropic") {
    headers["x-api-key"] = provider.apiKey;
    headers["anthropic-version"] = "2023-06-01";
    headers["user-agent"] = AGENTROUTER_USER_AGENT;
  } else {
    headers.authorization = `Bearer ${provider.apiKey}`;
    headers["user-agent"] = config.aiUserAgent;
    headers["http-referer"] = config.aiHttpReferer;
    headers["x-title"] = config.aiTitle;
  }
  return headers;
}

function requestBody(
  provider: Provider,
  model: string,
  messages: AiMessage[],
  opts: {
    maxTokens: number;
    json?: boolean;
    reasoning?: AiReasoningOptions;
    image?: AiImage;
  }
): string {
  let imageAttached = false;
  if (provider.protocol === "anthropic") {
    const system = messages.filter(({ role }) => role === "system").map(({ content }) => content).join("\n\n");
    const body = {
      model,
      max_tokens: opts.maxTokens,
      temperature: 0,
      system: system ? `${system}\n\n${AGENTROUTER_SYSTEM_NOTE}` : AGENTROUTER_SYSTEM_NOTE,
      messages: messages
        .filter(({ role }) => role !== "system")
        .map(({ role, content }) => {
          if (role !== "user") return { role, content };
          const text = agentRouterUserContent(content);
          if (!opts.image || imageAttached) return { role, content: text };
          imageAttached = true;
          return {
            role,
            content: [
              { type: "text", text },
              {
                type: "image",
                source: { type: "base64", media_type: opts.image.mediaType, data: opts.image.data },
              },
            ],
          };
        }),
    };
    return asciiEscape(JSON.stringify(body));
  }

  const body = {
    model,
    messages: messages.map(({ role, content }) => {
      if (role === "system") return { role, content: `${content}\n\n${AGENTROUTER_SYSTEM_NOTE}` };
      const transportedContent = role === "user" ? agentRouterUserContent(content) : content;
      if (role !== "user" || !opts.image || imageAttached) return { role, content: transportedContent };
      imageAttached = true;
      return {
        role,
        content: [
          { type: "text", text: transportedContent },
          {
            type: "image_url",
            image_url: { url: `data:${opts.image.mediaType};base64,${opts.image.data}`, detail: "high" },
          },
        ],
      };
    }),
    max_tokens: opts.maxTokens,
    temperature: 0,
    reasoning: opts.reasoning,
    response_format: opts.json ? { type: "json_object" } : undefined,
  };
  return asciiEscape(JSON.stringify(body));
}

function responseContent(
  provider: Provider,
  json: {
    choices?: Array<{ message?: { content?: string } }>;
    content?: string | Array<{ type?: string; text?: string }>;
  }
): string {
  if (provider.protocol === "openai") return json.choices?.[0]?.message?.content?.trim() ?? "";
  if (typeof json.content === "string") return json.content.trim();
  return json.content?.filter((block) => block.type === "text" && block.text).map((block) => block.text).join("\n").trim() ?? "";
}

/**
 * Minimal server-only AgentRouter client. It selects Chat Completions for GPT
 * and Messages for Claude, retries only transient failures, and never exposes
 * provider response bodies because they may contain report data.
 */
export async function chatCompletion(
  messages: AiMessage[],
  opts: {
    maxTokens?: number;
    json?: boolean;
    timeoutMs?: number;
    retries?: number;
    metric?: "extract" | "chat";
    model?: string;
    reasoning?: AiReasoningOptions;
    image?: AiImage;
  } = {}
): Promise<string> {
  if (!config.aiEnabled) throw new AiError("not-configured", null, "ai not configured");

  const metric = opts.metric;
  const retries = Math.max(0, Math.min(2, opts.retries ?? 1));
  const providers = providersFor(opts.model ?? config.aiModel);
  let lastError = new AiError("network", null, "ai request failed");

  for (let providerIndex = 0; providerIndex < providers.length; providerIndex++) {
    const provider = providers[providerIndex];
    for (let modelIndex = 0; modelIndex < provider.models.length; modelIndex++) {
      const model = provider.models[modelIndex];
      const isFallbackModel = modelIndex > 0;
      const modelRetries = provider.fallback || isFallbackModel ? 0 : retries;

      for (let attempt = 0; attempt <= modelRetries; attempt++) {
        if (attempt > 0 && metric === "extract") aiMetrics.recordExtractionRetry();
        const startedAt = Date.now();
        try {
          const response = await fetch(endpoint(provider), {
            method: "POST",
            headers: requestHeaders(provider),
            body: requestBody(provider, model, messages, {
              maxTokens: opts.maxTokens ?? 900,
              json: opts.json,
              reasoning: opts.reasoning,
              image: opts.image,
            }),
            signal: AbortSignal.timeout(provider.protocol === "anthropic"
              ? Math.max(opts.timeoutMs ?? 60000, 90000)
              : opts.timeoutMs ?? 60000),
          });

          if (!response.ok) {
            lastError = new AiError(
              "http",
              response.status,
              (await isQuotaResponse(response)) ? "ai quota" : `ai http ${response.status}`
            );
            if (isRetryableStatus(response.status) && attempt < modelRetries) {
              await sleep(delayMs(response));
              continue;
            }
            throw lastError;
          }

          const content = responseContent(provider, await response.json());
          if (!content) {
            lastError = new AiError("empty", response.status, "empty ai response");
            if (attempt < modelRetries) {
              await sleep(delayMs());
              continue;
            }
            throw lastError;
          }

          if (metric === "extract") {
            if (attempt > 0 || isFallbackModel || provider.fallback) aiMetrics.recordExtractionRetryRescue();
            aiMetrics.recordExtraction("success", Date.now() - startedAt);
          } else if (metric === "chat") {
            aiMetrics.recordChat("success", Date.now() - startedAt);
          }
          return content;
        } catch (error) {
          if (error instanceof AiError) {
            lastError = error;
            if (metric === "extract") aiMetrics.recordExtraction("providerError", Date.now() - startedAt);
            else if (metric === "chat") aiMetrics.recordChat("providerError", Date.now() - startedAt);
            if (isRetryableStatus(error.status ?? 0) && attempt < modelRetries) {
              await sleep(delayMs());
              continue;
            }
            break;
          }

          const kind = classifyError(error);
          lastError = new AiError(kind, null, kind === "timeout" ? "ai timeout" : "ai network error");
          if (metric === "extract") aiMetrics.recordExtraction(kind === "timeout" ? "timeout" : "providerError", Date.now() - startedAt);
          else if (metric === "chat") aiMetrics.recordChat(kind === "timeout" ? "timeout" : "providerError", Date.now() - startedAt);
          if (attempt < modelRetries) {
            await sleep(delayMs());
            continue;
          }
          break;
        }
      }

      if (modelIndex < provider.models.length - 1 && isFallbackEligible(lastError)) {
        if (metric === "extract") aiMetrics.recordExtractionModelFallback();
        else if (metric === "chat") aiMetrics.recordChatFallback();
        continue;
      }
      break;
    }

    if (providerIndex < providers.length - 1 && isFallbackEligible(lastError)) {
      if (metric === "extract") aiMetrics.recordExtractionModelFallback();
      else if (metric === "chat") aiMetrics.recordChatFallback();
      continue;
    }
    throw lastError;
  }

  throw lastError;
}
