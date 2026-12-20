import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const originalEnv = { ...process.env };

afterEach(() => {
  process.env = { ...originalEnv };
  vi.restoreAllMocks();
  vi.resetModules();
});

describe("report extraction fallback", () => {
  it("persists review-required OCR rows when both AI readers fail", async () => {
    process.env.LL_DB_PATH = ":memory:";
    process.env.LL_AI_BASE_URL = "https://primary.invalid/v1";
    process.env.LL_AI_API_KEY = "test-key";
    process.env.LL_AI_MODEL = "gpt-5.6-sol";
    process.env.LL_AI_FALLBACK_BASE_URL = "https://fallback.invalid";
    process.env.LL_AI_FALLBACK_API_KEY = "test-key";
    process.env.LL_AI_FALLBACK_MODEL = "claude-opus-4-8";
    process.env.LL_AI_FALLBACK_PROTOCOL = "anthropic";
    process.env.LL_AI_MODEL_VALIDATION = "claude-opus-4-8";

    const rows = [
      "Glucose 92 mg/dL 70 - 100",
      "Hemoglobin 14.2 g/dL 12 - 16",
      "Platelets 250 x10^3/uL 150 - 400",
      "Creatinine 0.9 mg/dL 0.6 - 1.2",
      "Sodium 140 mmol/L 135 - 145",
    ].map((text, index) => ({
      text,
      confidence: 95,
      x0: 0,
      y0: index * 20,
      x1: 100,
      y1: index * 20 + 10,
    }));

    vi.doMock("./ocr", () => ({
      ocrImage: vi.fn().mockResolvedValue({ text: rows.map((row) => row.text).join("\n"), confidence: 95, lines: rows }),
    }));
    const request = vi.spyOn(globalThis, "fetch").mockRejectedValue(new TypeError("provider offline"));

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "lablens-fallback-"));
    const imagePath = path.join(tempDir, "report.png");
    const { Jimp } = await import("jimp");
    const image = new Jimp({ width: 120, height: 120, color: 0xffffffff });
    fs.writeFileSync(imagePath, await image.getBuffer("image/png"));

    const db = await import("../db");
    try {
      const report = db.createReport({ userId: null, guestId: "offline-test" });
      db.addReportFile({
        reportId: report.id,
        filename: "report.png",
        storedPath: imagePath,
        kind: "image",
        page: 1,
        width: 120,
        height: 120,
        sha256: "test",
      });

      const { processReportExtraction } = await import("./pipeline");
      const result = await processReportExtraction(report.id, "offline-test");
      const persisted = db.listTests(report.id);

      expect(request.mock.calls.length).toBeGreaterThanOrEqual(2);
      expect(result.status).toBe("needs_review");
      expect(result.tests).toHaveLength(5);
      expect(persisted).toHaveLength(5);
      expect(result.tests.every((test) => test.needsReview && test.extractionConfidence <= 0.6)).toBe(true);
      expect(db.getReportById(report.id)?.status).toBe("needs_review");
    } finally {
      db.closeDb();
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  }, 15000);
});
