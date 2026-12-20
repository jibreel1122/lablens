import path from "node:path";
import fs from "node:fs";

const root = path.resolve(process.cwd());
const PRODUCTION_AI_MODELS = new Set([
  "gpt-5.6-sol",
]);

export const config = {
  appName: "LabLens",
  root,
  env: process.env.NODE_ENV || "development",
  isProd: process.env.NODE_ENV === "production",
  dataDir: process.env.LL_DATA_DIR || path.join(root, "data"),
  dbPath: process.env.LL_DB_PATH || path.join(root, "data", "lablens.db"),
  uploadsDir: process.env.LL_UPLOADS_DIR || path.join(root, "data", "uploads"),
  tessdataDir: process.env.LL_TESSDATA_DIR || path.join(root, "data", "tessdata"),
  authSecret: process.env.LL_AUTH_SECRET || "",
  sessionTtlSec: 30 * 24 * 60 * 60,
  maxUploadBytes: 15 * 1024 * 1024,
  maxPagesPerReport: 12,
  maxTestsPerReport: 80,
  // Server-only AgentRouter configuration. GPT uses its OpenAI-compatible
  // route; Claude uses its Anthropic-compatible Messages route.
  aiBaseUrl: process.env.LL_AI_BASE_URL || "",
  aiApiKey: process.env.LL_AI_API_KEY || "",
  aiModel: process.env.LL_AI_MODEL || "",
  // Optional fallback model: tried once when the primary model fails
  // (timeout / retryable provider error). If a model is unreliable on the
  // gateway, a different model often still answers. Empty by default.
  aiModelFallback: process.env.LL_AI_MODEL_FALLBACK || "",
  // Optional independent provider/model. For AgentRouter, the API key can be
  // omitted here and the primary key is reused safely on the Claude route.
  aiFallbackBaseUrl: process.env.LL_AI_FALLBACK_BASE_URL || "",
  aiFallbackApiKey: process.env.LL_AI_FALLBACK_API_KEY || "",
  aiFallbackModel: process.env.LL_AI_FALLBACK_MODEL || "",
  aiFallbackProtocol: process.env.LL_AI_FALLBACK_PROTOCOL === "anthropic" ? "anthropic" : "openai",
  // Optional validation model: used for cross-checking primary extraction.
  // When set, runs extraction with both primary and validation models,
  // compares results, and flags disagreements for review.
  aiModelValidation: process.env.LL_AI_MODEL_VALIDATION || "",
  // AgentRouter uses these headers to identify compatible clients.
  aiUserAgent: process.env.LL_AI_USER_AGENT || "QwenCode/0.2.0 (linux; x64)",
  aiHttpReferer: process.env.LL_AI_HTTP_REFERER || "https://health.31.97.72.28.sslip.io",
  aiTitle: process.env.LL_AI_TITLE || "LabLens",
  // Production accepts only explicitly approved remote models. When remote
  // readers are unavailable, the extraction pipeline uses its deterministic
  // parser and marks every recovered row for review.
  aiEnabled: Boolean(
    process.env.LL_AI_BASE_URL &&
      process.env.LL_AI_API_KEY &&
      process.env.LL_AI_MODEL &&
      (process.env.NODE_ENV !== "production" || PRODUCTION_AI_MODELS.has(process.env.LL_AI_MODEL))
  ),
} as const;

export function ensureDirs(): void {
  for (const d of [config.dataDir, config.uploadsDir, config.tessdataDir]) {
    if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true });
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}
