import { describe, expect, it } from "vitest";
import { buildReportExplanation, buildTestCard, collectClinicianQuestions } from "./engine";
import type { LabTestResult } from "../types";

function t(
  rawName: string,
  normalizedName: string | null,
  resultRaw: string,
  numericValue: number | null,
  rangeRaw: string | null,
  computedStatus: LabTestResult["computedStatus"]
): LabTestResult {
  return {
    id: rawName,
    reportId: "r1",
    rawName,
    normalizedName,
    category: normalizedName === "glucose" ? "diabetes" : "other",
    resultRaw,
    numericValue,
    unit: "mg/dL",
    unitCanonical: "mg/dL",
    rangeRaw,
    rangeLow: 70,
    rangeHigh: 110,
    computedStatus,
    extractionConfidence: 0.9,
    needsReview: false,
    sourcePage: 1,
    edited: false,
    createdAt: "",
  };
}

describe("buildTestCard", () => {
  it("uses knowledge base content when the analyte is known", () => {
    const card = buildTestCard(t("Glucose", "glucose", "140", 140, "70-110", "above"), "simple", "en", []);
    expect(card.whatIs.length).toBeGreaterThan(0);
    expect(card.statusSentence).toMatch(/above/i);
    expect(card.affects.length).toBeGreaterThan(0);
  });

  it("expands a printed abbreviation into the full test name", () => {
    const card = buildTestCard(t("WBC", "White blood cells", "7.4", 7.4, "4-11", "within"), "simple", "en", []);
    expect(card.displayName).toBe("White blood cell count");
    expect(card.printedAs).toContain("WBC");
    expect(card.whatIs.length).toBeGreaterThan(10);
  });

  it("falls back gracefully for unknown analytes", () => {
    const card = buildTestCard(t("Frobnicator", null, "5", 5, null, "unknown"), "simple", "en", []);
    expect(card.whatIs).toMatch(/knowledge base/i);
    expect(card.refRange).toMatch(/no reference range/i);
  });

  it("lists related results present on the same report", () => {
    const all = [
      t("Glucose", "glucose", "140", 140, "70-110", "above"),
      t("HbA1c", "hba1c", "7.2", 7.2, "4-5.6", "above"),
    ];
    const card = buildTestCard(all[0], "simple", "en", all);
    expect(card.relatedPresent.length).toBeGreaterThan(0);
  });
});

describe("buildReportExplanation", () => {
  it("groups by category and reports out-of-range counts", () => {
    const tests = [
      t("Glucose", "glucose", "140", 140, "70-110", "above"),
      t("ALT", "alt", "30", 30, "5-40", "within"),
    ];
    const ex = buildReportExplanation(tests, "en");
    expect(ex.sections.length).toBe(2);
    const diabetes = ex.sections.find((s) => s.category === "diabetes");
    expect(diabetes?.outside).toBe(1);
    expect(ex.overallLine).toMatch(/1 result.*outside/i);
  });

  it("says everything is within range when nothing is outside", () => {
    const tests = [t("ALT", "alt", "30", 30, "5-40", "within")];
    const ex = buildReportExplanation(tests, "en");
    expect(ex.overallLine).toMatch(/all results are within/i);
  });

  it("translates the overall line into Arabic", () => {
    const tests = [t("ALT", "alt", "30", 30, "5-40", "within")];
    const ex = buildReportExplanation(tests, "ar");
    expect(ex.overallLine).toMatch(/ضمن/);
  });
});

describe("collectClinicianQuestions", () => {
  it("collects questions only from out-of-range tests", () => {
    const tests = [
      t("Glucose", "glucose", "140", 140, "70-110", "above"),
      t("ALT", "alt", "30", 30, "5-40", "within"),
    ];
    const questions = collectClinicianQuestions(tests, "en");
    expect(questions.length).toBeGreaterThan(0);
    expect(questions.length).toBeLessThanOrEqual(6);
  });

  it("returns no questions when nothing is out of range", () => {
    const tests = [t("ALT", "alt", "30", 30, "5-40", "within")];
    expect(collectClinicianQuestions(tests, "en")).toEqual([]);
  });
});
