import { describe, expect, it } from "vitest";
import { compareExtractions } from "./validate";
import type { RawTest } from "../extract/lab-parser";

function test(overrides: Partial<RawTest> = {}): RawTest {
  return {
    rawName: "Hemoglobin",
    normalizedName: "Hemoglobin",
    category: "blood",
    resultRaw: "14.2",
    numericValue: 14.2,
    textualValue: null,
    unit: "g/dL",
    unitCanonical: "g/dL",
    rangeRaw: "13.5-17.5",
    reportFlag: null,
    computedStatus: "within",
    extractionConfidence: 0.9,
    needsReview: false,
    sourcePage: 1,
    ...overrides,
  };
}

describe("AI extraction cross-validation", () => {
  it("keeps one reviewable row when models disagree", () => {
    const result = compareExtractions(
      [test({ resultRaw: "14.2", numericValue: 14.2 })],
      [test({ resultRaw: "4.2", numericValue: 4.2 })]
    );

    expect(result.conflicts).toHaveLength(1);
    expect(result.consensus).toHaveLength(1);
    expect(result.consensus[0].resultRaw).toBe("14.2");
    expect(result.consensus[0].needsReview).toBe(true);
  });

  it("matches common-name variants without losing the printed range", () => {
    const result = compareExtractions(
      [test({ rawName: "Hemoglobin", rangeRaw: "13.5 - 17.5" })],
      [test({ rawName: "Hgb", rangeRaw: "13.5-17.5" })]
    );

    expect(result.conflicts).toHaveLength(0);
    expect(result.consensus).toHaveLength(1);
  });

  it("flags even a small digit disagreement instead of accepting a tolerance", () => {
    const result = compareExtractions(
      [test({ resultRaw: "14.2", numericValue: 14.2 })],
      [test({ resultRaw: "14.3", numericValue: 14.3 })]
    );

    expect(result.conflicts).toHaveLength(1);
    expect(result.consensus[0].needsReview).toBe(true);
  });

  it("requires review when only one reader found a row", () => {
    const result = compareExtractions([test()], []);

    expect(result.consensus).toHaveLength(1);
    expect(result.consensus[0].needsReview).toBe(true);
  });
});
