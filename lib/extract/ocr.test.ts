import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ocrImage } from "./ocr";
import { preprocessImage } from "./preprocess";

describe("report OCR", () => {
  it("upscales and reads a small table-style report", async () => {
    const fixture = fs.readFileSync(path.join(process.cwd(), "scripts", "fixtures", "sample-report-en.png"));
    const prepared = await preprocessImage(fixture);
    expect(Math.max(prepared.width, prepared.height)).toBeGreaterThanOrEqual(1600);

    const result = await ocrImage(prepared.buffer);
    const text = result.lines.map((line) => line.text).join(" ");
    const expectedTokens = ["Hemoglobin", "Hematocrit", "WBC", "MCV", "Vitamin D"];
    expect(expectedTokens.filter((token) => text.includes(token)).length).toBeGreaterThanOrEqual(4);
  }, 120_000);
});
