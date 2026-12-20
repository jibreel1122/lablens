import { describe, expect, it } from "vitest";
import { canonicalizeUnit, convertUnitValue, normalizeUnit, unitsComparable } from "./units";

describe("normalizeUnit", () => {
  it("normalizes OCR artifacts", () => {
    expect(normalizeUnit("x103 /uL")).toBe("x10^3/uL");
    expect(normalizeUnit("µL")).toBe("µL"); // µ → u happens at canonicalize time
    expect(normalizeUnit("")).toBeNull();
  });
});

describe("canonicalizeUnit", () => {
  it("maps common units to canonical tokens", () => {
    expect(canonicalizeUnit("mg/dl")).toBe("mg/dL");
    expect(canonicalizeUnit("µL")).toBe("uL");
    expect(canonicalizeUnit("x10^3/ul")).toBe("x10^3/uL");
    expect(canonicalizeUnit("g/L")).toBe("g/L");
  });
  it("rejects unknown units", () => {
    expect(canonicalizeUnit("bananas")).toBeNull();
    expect(canonicalizeUnit(null)).toBeNull();
  });
});

describe("unitsComparable", () => {
  it("accepts identical units", () => {
    expect(unitsComparable("mg/dL", "mg/dl")).toBe(true);
  });
  it("accepts convertibility families", () => {
    expect(unitsComparable("mg/dL", "mmol/L")).toBe(true);
    expect(unitsComparable("mIU/mL", "IU/L")).toBe(true);
  });
  it("rejects unrelated units", () => {
    expect(unitsComparable("mg/dL", "g/dL")).toBe(false);
    expect(unitsComparable("mg/dL", null)).toBe(false);
  });
});

describe("convertUnitValue", () => {
  it("converts glucose between mg/dL and mmol/L", () => {
    expect(convertUnitValue(126, "mg/dL", "mmol/L")).toBe(7);
    expect(convertUnitValue(7, "mmol/L", "mg/dL")).toBe(126);
  });
  it("returns the value unchanged for identical units", () => {
    expect(convertUnitValue(5, "mg/dL", "mg/dL")).toBe(5);
  });
  it("refuses unsafe conversions", () => {
    expect(convertUnitValue(5, "mg/dL", "g/L")).toBeNull();
  });
});
