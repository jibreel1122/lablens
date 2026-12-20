import { describe, expect, it } from "vitest";
import { parseLabReport, parseLabReportForReview, type OcrLine, type PageInput, type RawTest } from "./lab-parser";

function ocrLine(text: string, y0: number): OcrLine {
  return { text, confidence: 92, x0: 0, y0, x1: 200, y1: y0 + 18 };
}

function page(rows: string[]): PageInput {
  return { page: 0, lines: rows.map((t, i) => ocrLine(t, i * 30)) };
}

function run(rows: string[]): RawTest[] {
  return parseLabReport([page(rows)]);
}

function byName(tests: RawTest[], name: string): RawTest {
  const found = tests.find(
    (t) => t.normalizedName === name || t.rawName.toLowerCase().includes(name.toLowerCase())
  );
  if (!found) throw new Error(`test not found: ${name} — got ${JSON.stringify(tests.map((t) => t.rawName))}`);
  return found;
}

describe("parseLabReport across lab formats", () => {
  it("provides a provider-independent fallback and requires review", () => {
    const tests = parseLabReportForReview([page([
      "Potassium dichromate 2.0/0.25 100%",
      "Mercuric chloride 2.0/0.05 92%",
    ])]);
    expect(tests).toHaveLength(2);
    expect(tests.map((test) => test.rawName)).toEqual(["Potassium dichromate", "Mercuric chloride"]);
    expect(tests.map((test) => test.resultRaw)).toEqual(["100", "92"]);
    expect(tests.every((test) => test.needsReview && test.extractionConfidence <= 0.6)).toBe(true);
  });

  it("preserves a meaningful uppercase G at the end of a test name", () => {
    const test = parseLabReportForReview([page(["Penicillin G 0/0 58%"])])[0];
    expect(test.rawName).toBe("Penicillin G");
    expect(test.resultRaw).toBe("58");
  });

  it("parses a standard 5-column row", () => {
    const t = byName(run(["Hemoglobin 13.2 g/dL 13.0 - 17.0"]), "Hemoglobin");
    expect(t.numericValue).toBe(13.2);
    expect(t.unitCanonical).toBe("g/dL");
    expect(t.rangeRaw).toContain("13.0");
    expect(t.computedStatus).toBe("within");
  });

  it("parses a row without a unit", () => {
    const t = byName(run(["Glucose 92 70 - 100"]), "Glucose");
    expect(t.numericValue).toBe(92);
    expect(t.computedStatus).toBe("within");
  });

  it("splits a value glued to its unit", () => {
    const t = byName(run(["Glucose 92mg/dL 70 - 100"]), "Glucose");
    expect(t.numericValue).toBe(92);
    expect(t.unitCanonical).toBe("mg/dL");
  });

  it("handles comma decimals (mmol/L style)", () => {
    const t = byName(run(["Glucose 5,6 mmol/L 3,9 - 6,1"]), "Glucose");
    expect(t.numericValue).toBe(5.6);
    expect(t.unitCanonical).toBe("mmol/L");
    expect(t.computedStatus).toBe("within");
  });

  it("splits a value glued to x10-style units", () => {
    const t = byName(run(["WBC 9.8x10^3/uL 4.0 - 11.0"]), "WBC");
    expect(t.numericValue).toBe(9.8);
    expect(t.unitCanonical).toBe("x10^3/uL");
  });

  it("captures an arrow flag (H) without losing the range", () => {
    const t = byName(run(["ALT 45 U/L 7 - 56 ↑"]), "ALT");
    expect(t.reportFlag).toBe("H");
    expect(t.computedStatus).toBe("within");
  });

  it("captures an H/L flag token", () => {
    const t = byName(run(["Hematocrit 38.1 % 40.0 - 50.0 L"]), "Hematocrit");
    expect(t.reportFlag).toBe("L");
    expect(t.computedStatus).toBe("below");
  });

  it("parses a parenthesized reference range", () => {
    const t = byName(run(["Creatinine 0.95 mg/dL (0.70 - 1.30)"]), "Creatinine");
    expect(t.numericValue).toBe(0.95);
    expect(t.computedStatus).toBe("within");
  });

  it("parses a comparator-only range (< 130)", () => {
    const t = byName(run(["LDL 118 mg/dL < 130"]), "LDL");
    expect(t.computedStatus).toBe("within");
    const high = byName(run(["LDL 145 mg/dL < 130"]), "LDL");
    expect(high.computedStatus).toBe("above");
  });

  it("parses a single-word categorical result", () => {
    const t = byName(run(["HBsAg Negative"]), "HBsAg");
    expect(t.textualValue).toBe("Negative");
    expect(t.numericValue).toBeNull();
  });

  it("parses a multi-word categorical result", () => {
    const t = byName(run(["Urine Glucose Not Detected"]), "Urine Glucose");
    expect(t.textualValue).toBe("Not Detected");
    expect(t.normalizedName).toBe("Urine glucose");
    const r = byName(run(["HIV Ab Non Reactive"]), "HIV Ab");
    expect(r.textualValue).toBe("Non Reactive");
  });

  it("handles value-before-name rows (RTL x-sorted)", () => {
    const t = byName(run(["92 Glucose 70 - 100 mg/dL"]), "Glucose");
    expect(t.numericValue).toBe(92);
    expect(t.unitCanonical).toBe("mg/dL");
  });

  it("parses an Arabic row with Arabic flag words", () => {
    const t = byName(run(["الهيموجلوبين 11.2 جم/دل 12.0 - 16.0 منخفض"]), "Hemoglobin");
    expect(t.numericValue).toBe(11.2);
    expect(t.reportFlag).toBe("L");
    expect(t.computedStatus).toBe("below");
  });

  it("attaches a pending name line to a value-only row", () => {
    const tests = run(["Fasting Blood Sugar", "92 mg/dL 70 - 100"]);
    const t = byName(tests, "Fasting Blood Sugar");
    expect(t.numericValue).toBe(92);
    expect(t.unitCanonical).toBe("mg/dL");
  });

  it("recognizes new analytes and normalizes them", () => {
    const tests = run([
      "LDH 210 U/L 125 - 220",
      "CRP 3.2 mg/dL 0.0 - 1.0",
      "D-Dimer 0.4 mg/L < 0.5",
      "Amylase 86 U/L 30 - 110",
      "Troponin I 0.02 ng/mL 0.00 - 0.04",
    ]);
    expect(byName(tests, "LDH").normalizedName).toBe("LDH");
    expect(byName(tests, "CRP").normalizedName).toBe("C-reactive protein (CRP)");
    expect(byName(tests, "D-Dimer").normalizedName).toBe("D-dimer");
    expect(byName(tests, "Amylase").normalizedName).toBe("Amylase");
    expect(byName(tests, "Troponin").normalizedName).toBe("Troponin");
  });

  it("parses urine dipstick rows", () => {
    const tests = run([
      "Urine pH 5.5 4.5 - 8.0",
      "Urine Specific Gravity 1.015 1.005 - 1.030",
      "Urine Protein Negative",
      "Urine Ketones Trace",
      "Urine Leukocytes Negative",
    ]);
    expect(byName(tests, "Urine pH").normalizedName).toBe("Urine pH");
    expect(byName(tests, "Specific Gravity").normalizedName).toBe("Urine specific gravity");
    expect(byName(tests, "Urine Protein").textualValue).toBe("Negative");
    expect(byName(tests, "Urine Ketones").textualValue).toBe("Trace");
    expect(byName(tests, "Urine Leukocytes").textualValue).toBe("Negative");
  });

  it("handles mEq/L electrolytes", () => {
    const t = byName(run(["Potassium 4.2 mEq/L 3.5 - 5.1"]), "Potassium");
    expect(t.numericValue).toBe(4.2);
    expect(t.unitCanonical).toBe("mEq/L");
    expect(t.computedStatus).toBe("within");
  });

  it("handles mg% legacy units", () => {
    const t = byName(run(["Glucose 95 mg% 70 - 110"]), "Glucose");
    expect(t.numericValue).toBe(95);
    expect(t.unitCanonical).toBe("mg/dL");
  });

  it("skips date-only and footer rows", () => {
    const tests = run([
      "12/08/2026",
      "Page 1 of 2",
      "Hemoglobin 13.2 g/dL 13.0 - 17.0",
    ]);
    expect(tests).toHaveLength(1);
    expect(tests[0].rawName).toBe("Hemoglobin");
  });

  it("merges a value-only categorical row split across OCR lines", () => {
    const t = byName(run(["Urine Protein", "Not Detected"]), "Protein");
    expect(t.textualValue).toBe("Not Detected");
    expect(t.needsReview).toBe(false);
    expect(t.normalizedName).toBe("Urine protein");
  });

  it("drops the trailing unit from an RTL value-first row name", () => {
    const t = byName(run(["120 Glucose 70 - 100 mmol/L"]), "Glucose");
    expect(t.rawName).toBe("Glucose");
    expect(t.numericValue).toBe(120);
    expect(t.unitCanonical).toBe("mmol/L");
  });

  it("does not drop a value equal to the range low boundary", () => {
    const t = byName(run(["CRP 5 mg/L (5-10)"]), "CRP");
    expect(t.numericValue).toBe(5);
  });

  it("does not drop a value equal to a comparator threshold", () => {
    const t = byName(run(["PCT 0.5 ng/mL (<0.5)"]), "PCT");
    expect(t.numericValue).toBe(0.5);
    expect(t.computedStatus).toBe("above");
  });
});
