/**
 * Minimal production-safe in-memory AI observability.
 * Counters + latency percentiles. Never stores report content,
 * OCR text, prompts, answers, or any medical values.
 */
export type ExtractionStage = "ocr" | "redaction" | "ai" | "validation" | "persist" | "total";

export interface StageStats {
  count: number;
  p50Ms: number | null;
  p95Ms: number | null;
  p99Ms: number | null;
}

export interface InputCharBuckets {
  lt5k: number;
  m5to10k: number;
  m10to20k: number;
  gt20k: number;
}

export interface AiMetricSnapshot {
  extraction: {
    attempts: number;
    requests: number;
    retries: number;
    retryRescues: number;
    modelFallbacks: number;
    validations: number;
    aiSuccess: number;
    fallback: number;
    validationFailures: number;
    timeouts: number;
    providerErrors: number;
    p50Ms: number | null;
    p95Ms: number | null;
    p99Ms: number | null;
    inputChars: InputCharBuckets;
    stages: Record<ExtractionStage, StageStats>;
  };
  chat: {
    attempts: number;
    requests: number;
    aiSuccess: number;
    fallback: number;
    timeouts: number;
    providerErrors: number;
    p50Ms: number | null;
    p95Ms: number | null;
    p99Ms: number | null;
    requestP50Ms: number | null;
    requestP95Ms: number | null;
    requestP99Ms: number | null;
  };
}

interface Series {
  attempts: number;
  success: number;
  fallback: number;
  validationFailures: number;
  timeouts: number;
  providerErrors: number;
  latencies: number[];
}

interface RequestSeries {
  count: number;
  latencies: number[];
}

function newSeries(): Series {
  return { attempts: 0, success: 0, fallback: 0, validationFailures: 0, timeouts: 0, providerErrors: 0, latencies: [] };
}

function newRequestSeries(): RequestSeries {
  return { count: 0, latencies: [] };
}

const MAX_LATENCY_SAMPLES = 1000;
const STAGES: ExtractionStage[] = ["ocr", "redaction", "ai", "validation", "persist", "total"];

type PercentileSet = { p50: number | null; p95: number | null; p99: number | null };

function emptyStages(): Record<ExtractionStage, RequestSeries> {
  return Object.fromEntries(STAGES.map((s) => [s, newRequestSeries()])) as Record<ExtractionStage, RequestSeries>;
}

class Metrics {
  private extraction = newSeries();
  private extractionRequests = newRequestSeries();
  private chat = newSeries();
  private chatRequests = newRequestSeries();
  private extractionRetries = 0;
  private extractionRetryRescues = 0;
  private extractionModelFallbacks = 0;
  private extractionValidations = 0;
  private inputChars: InputCharBuckets = { lt5k: 0, m5to10k: 0, m10to20k: 0, gt20k: 0 };
  private stages = emptyStages();

  private record(series: Series, outcome: "success" | "timeout" | "providerError", latencyMs: number): void {
    series.attempts += 1;
    if (outcome === "success") series.success += 1;
    else if (outcome === "timeout") series.timeouts += 1;
    else series.providerErrors += 1;
    if (Number.isFinite(latencyMs) && latencyMs >= 0) {
      series.latencies.push(latencyMs);
      if (series.latencies.length > MAX_LATENCY_SAMPLES) series.latencies.shift();
    }
  }

  recordExtraction(outcome: "success" | "timeout" | "providerError", latencyMs: number): void {
    this.record(this.extraction, outcome, latencyMs);
  }

  recordExtractionFallback(): void {
    this.extraction.fallback += 1;
  }

  recordExtractionValidationFailure(): void {
    this.extraction.validationFailures += 1;
  }

  /** One full extraction AI request (may contain several attempts). */
  recordExtractionRequest(latencyMs: number): void {
    this.extractionRequests.count += 1;
    if (Number.isFinite(latencyMs) && latencyMs >= 0) {
      this.extractionRequests.latencies.push(latencyMs);
      if (this.extractionRequests.latencies.length > MAX_LATENCY_SAMPLES) this.extractionRequests.latencies.shift();
    }
  }

  /** A retry attempt was started (attempt > 1). */
  recordExtractionRetry(): void {
    this.extractionRetries += 1;
  }

  /** A request succeeded on a retry attempt after the first attempt failed. */
  recordExtractionRetryRescue(): void {
    this.extractionRetryRescues += 1;
  }

  /** The configured fallback model was tried because the primary failed. */
  recordExtractionModelFallback(): void {
    this.extractionModelFallbacks += 1;
  }

  /** Cross-validation run completed (both primary and validation models). */
  recordExtractionValidation(): void {
    this.extractionValidations += 1;
  }

  /** Input size bucket for one extraction request (chars of redacted OCR). */
  recordExtractionInputChars(chars: number): void {
    if (chars < 5000) this.inputChars.lt5k += 1;
    else if (chars < 10000) this.inputChars.m5to10k += 1;
    else if (chars < 20000) this.inputChars.m10to20k += 1;
    else this.inputChars.gt20k += 1;
  }

  /** Per-pipeline-stage latency (OCR, redaction, AI call, validation, persist, total). */
  recordExtractionStage(stage: ExtractionStage, latencyMs: number): void {
    const series = this.stages[stage];
    series.count += 1;
    if (Number.isFinite(latencyMs) && latencyMs >= 0) {
      series.latencies.push(latencyMs);
      if (series.latencies.length > MAX_LATENCY_SAMPLES) series.latencies.shift();
    }
  }

  recordChat(outcome: "success" | "timeout" | "providerError", latencyMs: number): void {
    this.record(this.chat, outcome, latencyMs);
  }

  /** One full chat request (may contain several attempts, or a fallback). */
  recordChatRequest(latencyMs: number): void {
    this.chatRequests.count += 1;
    if (Number.isFinite(latencyMs) && latencyMs >= 0) {
      this.chatRequests.latencies.push(latencyMs);
      if (this.chatRequests.latencies.length > MAX_LATENCY_SAMPLES) this.chatRequests.latencies.shift();
    }
  }

  recordChatFallback(): void {
    this.chat.fallback += 1;
  }

  /** Reset all counters (test isolation; harmless in production). */
  reset(): void {
    this.extraction = newSeries();
    this.extractionRequests = newRequestSeries();
    this.chat = newSeries();
    this.chatRequests = newRequestSeries();
    this.extractionRetries = 0;
    this.extractionRetryRescues = 0;
    this.extractionModelFallbacks = 0;
    this.inputChars = { lt5k: 0, m5to10k: 0, m10to20k: 0, gt20k: 0 };
    this.stages = emptyStages();
  }

  /** Percentiles from a sorted copy of the latency series. */
  private percentiles(series: Series): { p50: number | null; p95: number | null; p99: number | null } {
    if (!series.latencies.length) return { p50: null, p95: null, p99: null };
    const sorted = [...series.latencies].sort((a, b) => a - b);
    const at = (q: number): number => {
      const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)));
      return sorted[idx];
    };
    return { p50: at(0.5), p95: at(0.95), p99: at(0.99) };
  }

  private percentilesFrom(list: number[]): PercentileSet {
    if (!list.length) return { p50: null, p95: null, p99: null };
    const sorted = [...list].sort((a, b) => a - b);
    const at = (q: number): number => {
      const idx = Math.min(sorted.length - 1, Math.max(0, Math.floor(q * sorted.length)));
      return sorted[idx];
    };
    return { p50: at(0.5), p95: at(0.95), p99: at(0.99) };
  }

  private stageStats(series: RequestSeries): StageStats {
    const p = this.percentilesFrom(series.latencies);
    return { count: series.count, p50Ms: p.p50, p95Ms: p.p95, p99Ms: p.p99 };
  }

  snapshot(): AiMetricSnapshot {
    const e = this.percentiles(this.extraction);
    const c = this.percentiles(this.chat);
    const cr = this.percentilesFrom(this.chatRequests.latencies);
    const stages = Object.fromEntries(
      STAGES.map((s) => [s, this.stageStats(this.stages[s])])
    ) as Record<ExtractionStage, StageStats>;
    return {
      extraction: {
        attempts: this.extraction.attempts,
        requests: this.extractionRequests.count,
        retries: this.extractionRetries,
        retryRescues: this.extractionRetryRescues,
        modelFallbacks: this.extractionModelFallbacks,
        validations: this.extractionValidations,
        aiSuccess: this.extraction.success,
        fallback: this.extraction.fallback,
        validationFailures: this.extraction.validationFailures,
        timeouts: this.extraction.timeouts,
        providerErrors: this.extraction.providerErrors,
        p50Ms: e.p50,
        p95Ms: e.p95,
        p99Ms: e.p99,
        inputChars: { ...this.inputChars },
        stages,
      },
      chat: {
        attempts: this.chat.attempts,
        requests: this.chatRequests.count,
        aiSuccess: this.chat.success,
        fallback: this.chat.fallback,
        timeouts: this.chat.timeouts,
        providerErrors: this.chat.providerErrors,
        p50Ms: c.p50,
        p95Ms: c.p95,
        p99Ms: c.p99,
        requestP50Ms: cr.p50,
        requestP95Ms: cr.p95,
        requestP99Ms: cr.p99,
      },
    };
  }
}

export const aiMetrics = new Metrics();
