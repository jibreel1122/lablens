import { beforeEach, describe, expect, it } from "vitest";
import { aiMetrics } from "./metrics";

beforeEach(() => {
  aiMetrics.reset();
});

describe("aiMetrics", () => {
  it("starts empty", () => {
    const s = aiMetrics.snapshot();
    expect(s.extraction.attempts).toBe(0);
    expect(s.chat.attempts).toBe(0);
    expect(s.extraction.p50Ms).toBeNull();
  });

  it("counts outcomes and computes latency percentiles", () => {
    const latencies = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000];
    latencies.forEach((ms) => aiMetrics.recordExtraction("success", ms));
    aiMetrics.recordExtraction("timeout", 0);
    aiMetrics.recordExtraction("providerError", 0);
    aiMetrics.recordExtractionFallback();

    const s = aiMetrics.snapshot();
    expect(s.extraction.attempts).toBe(12);
    expect(s.extraction.aiSuccess).toBe(10);
    expect(s.extraction.timeouts).toBe(1);
    expect(s.extraction.providerErrors).toBe(1);
    expect(s.extraction.fallback).toBe(1);
    // 12 samples sorted: [0,0,100..1000] -> p50 = sorted[floor(0.5*12)] = sorted[6] = 500
    expect(s.extraction.p50Ms).toBe(500);
    expect(s.extraction.p95Ms).toBe(1000);
    expect(s.extraction.p99Ms).toBe(1000);
  });

  it("tracks chat separately", () => {
    aiMetrics.recordChat("success", 42);
    aiMetrics.recordChatFallback();
    const s = aiMetrics.snapshot();
    expect(s.chat.attempts).toBe(1);
    expect(s.chat.aiSuccess).toBe(1);
    expect(s.chat.fallback).toBe(1);
    expect(s.chat.p50Ms).toBe(42);
    expect(s.extraction.attempts).toBe(0);
  });

  it("caps the latency ring buffer", () => {
    for (let i = 0; i < 1500; i++) aiMetrics.recordChat("success", i);
    const s = aiMetrics.snapshot();
    expect(s.chat.attempts).toBe(1500);
    expect(s.chat.p99Ms).toBeLessThanOrEqual(1500);
  });

  it("tracks request-level latency separately from attempts", () => {
    aiMetrics.recordChatRequest(1000);
    aiMetrics.recordChatRequest(2000);
    aiMetrics.recordChat("success", 250);
    aiMetrics.recordChat("success", 260);
    const s = aiMetrics.snapshot();
    expect(s.chat.requests).toBe(2);
    expect(s.chat.requestP50Ms).toBe(2000);
    expect(s.chat.attempts).toBe(2);
    expect(s.chat.p50Ms).toBe(260);
  });

  it("tracks extraction retries, rescues and requests", () => {
    aiMetrics.recordExtractionRequest(91000);
    aiMetrics.recordExtractionRetry();
    aiMetrics.recordExtractionRetryRescue();
    aiMetrics.recordExtractionModelFallback();
    const s = aiMetrics.snapshot();
    expect(s.extraction.requests).toBe(1);
    expect(s.extraction.retries).toBe(1);
    expect(s.extraction.retryRescues).toBe(1);
    expect(s.extraction.modelFallbacks).toBe(1);
  });

  it("tracks validation reads separately from provider fallbacks", () => {
    aiMetrics.recordExtractionValidation();
    aiMetrics.recordExtractionValidation();
    const s = aiMetrics.snapshot();
    expect(s.extraction.validations).toBe(2);
    expect(s.extraction.modelFallbacks).toBe(0);
  });

  it("buckets input sizes", () => {
    aiMetrics.recordExtractionInputChars(4000);
    aiMetrics.recordExtractionInputChars(7000);
    aiMetrics.recordExtractionInputChars(15000);
    aiMetrics.recordExtractionInputChars(23000);
    const s = aiMetrics.snapshot();
    expect(s.extraction.inputChars).toEqual({ lt5k: 1, m5to10k: 1, m10to20k: 1, gt20k: 1 });
  });

  it("records per-stage latency percentiles", () => {
    aiMetrics.recordExtractionStage("ocr", 3000);
    aiMetrics.recordExtractionStage("ocr", 5000);
    aiMetrics.recordExtractionStage("ai", 90000);
    aiMetrics.recordExtractionStage("total", 95000);
    const s = aiMetrics.snapshot();
    expect(s.extraction.stages.ocr.count).toBe(2);
    expect(s.extraction.stages.ocr.p50Ms).toBe(5000);
    expect(s.extraction.stages.ai.p95Ms).toBe(90000);
    expect(s.extraction.stages.total.count).toBe(1);
    expect(s.extraction.stages.redaction.count).toBe(0);
    expect(s.extraction.stages.redaction.p50Ms).toBeNull();
  });

  it("reset clears stages and request series", () => {
    aiMetrics.recordExtractionRequest(1);
    aiMetrics.recordExtractionStage("total", 1);
    aiMetrics.reset();
    const s = aiMetrics.snapshot();
    expect(s.extraction.requests).toBe(0);
    expect(s.extraction.stages.total.count).toBe(0);
    expect(s.chat.requestP50Ms).toBeNull();
  });
});
