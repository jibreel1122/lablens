import { describe, expect, it } from "vitest";
import { buildTrends } from "./trends";
import type { LabTestResult, Report } from "./types";

function report(id: string, title: string, date: string): Report {
  return {
    id,
    userId: "u1",
    guestId: null,
    title,
    note: null,
    labName: null,
    collectedAt: date,
    reportedAt: date,
    pages: 1,
    status: "confirmed",
    createdAt: date,
    updatedAt: date,
  };
}

function test(
  reportId: string,
  name: string,
  resultRaw: string,
  numericValue: number | null,
  unit: string | null
): LabTestResult {
  return {
    id: `${reportId}-${name}`,
    reportId,
    rawName: name,
    normalizedName: name,
    resultRaw,
    numericValue,
    unit,
    unitCanonical: unit ? unit.toLowerCase() : null,
    rangeRaw: null,
    computedStatus: "unknown",
    extractionConfidence: 1,
    needsReview: false,
    sourcePage: 1,
    edited: false,
    createdAt: "",
  };
}

describe("buildTrends", () => {
  const current = report("r3", "Third", "2025-03-01");
  const history = [
    { report: report("r1", "First", "2025-01-01"), tests: [test("r1", "glucose", "90", 90, "mg/dL")] },
    { report: report("r2", "Second", "2025-02-01"), tests: [test("r2", "glucose", "110", 110, "mg/dL")] },
  ];
  const currentTests = [test("r3", "glucose", "130", 130, "mg/dL")];

  it("matches the same analyte across reports and sorts by date", () => {
    const trends = buildTrends(current, currentTests, history, "en");
    expect(trends).toHaveLength(1);
    expect(trends[0].points.map((p) => p.value)).toEqual([90, 110, 130]);
    expect(trends[0].direction).toBe("up");
  });

  it("excludes non-numeric tests", () => {
    const trends = buildTrends(current, [test("r3", "crp", "Negative", null, null)], [], "en");
    expect(trends).toHaveLength(0);
  });

  it("does not merge tests with incompatible units", () => {
    const withOtherUnit = [test("r3", "glucose", "7", 7, "pg")];
    const trends = buildTrends(current, withOtherUnit, history, "en");
    expect(trends).toHaveLength(0);
  });

  it("converts values within a known unit family to the latest unit", () => {
    const trends = buildTrends(current, [test("r3", "glucose", "7", 7, "mmol/L")], history, "en");
    expect(trends).toHaveLength(1);
    expect(trends[0].points.map((p) => p.value)).toEqual([5, 6.11, 7]);
  });

  it("reports a stable direction for identical values", () => {
    const flat = [
      { report: report("r1", "A", "2025-01-01"), tests: [test("r1", "sodium", "140", 140, "mmol/L")] },
      { report: report("r2", "B", "2025-02-01"), tests: [test("r2", "sodium", "140", 140, "mmol/L")] },
    ];
    const trends = buildTrends(current, [test("r3", "sodium", "140", 140, "mmol/L")], flat, "en");
    expect(trends[0].direction).toBe("stable");
  });
});
