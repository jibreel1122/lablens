import { describe, expect, it } from "vitest";
import {
  determineRangeStatus,
  normalizeDigits,
  parseNumericToken,
  parseReferenceRange,
  statusFromParts,
} from "./range";

describe("normalizeDigits", () => {
  it("converts Arabic-Indic digits and separators", () => {
    expect(normalizeDigits("١٥")).toBe("15");
    expect(normalizeDigits("1،5")).toBe("1.5");
    expect(normalizeDigits("1–2")).toBe("1-2");
    expect(normalizeDigits("≥5")).toBe(">=5");
    expect(normalizeDigits("≤5")).toBe("<=5");
    expect(normalizeDigits("الهيموجلوبين")).toBe("الهيموجلوبين");
  });
});

describe("parseReferenceRange", () => {
  it("parses dash ranges", () => {
    expect(parseReferenceRange("12-16")).toEqual({ low: 12, high: 16, comparator: null, raw: "12-16", numeric: true });
  });
  it("parses spaced and worded ranges", () => {
    expect(parseReferenceRange("12 to 16").low).toBe(12);
    expect(parseReferenceRange("من 12 إلى 16").high).toBe(16);
  });
  it("parses comparator-only ranges", () => {
    expect(parseReferenceRange("<5")).toMatchObject({ low: null, high: 5, comparator: "<", numeric: true });
    expect(parseReferenceRange(">=10")).toMatchObject({ low: 10, high: null, comparator: ">=", numeric: true });
  });
  it("treats categorical labels as non-numeric", () => {
    expect(parseReferenceRange("Negative").numeric).toBe(false);
    expect(parseReferenceRange("سلبي").numeric).toBe(false);
  });
  it("returns fallback for garbage", () => {
    expect(parseReferenceRange("abc").numeric).toBe(false);
    expect(parseReferenceRange(null).numeric).toBe(false);
  });
});

describe("determineRangeStatus", () => {
  const range = parseReferenceRange("4-10");
  it("classifies below/within/above", () => {
    expect(determineRangeStatus(3, range)).toBe("below");
    expect(determineRangeStatus(7, range)).toBe("within");
    expect(determineRangeStatus(11, range)).toBe("above");
  });
  it("handles boundaries", () => {
    expect(determineRangeStatus(4, range)).toBe("within");
    expect(determineRangeStatus(10, range)).toBe("within");
  });
  it("returns unknown without a numeric value or range", () => {
    expect(determineRangeStatus(null, range)).toBe("unknown");
    expect(determineRangeStatus(5, parseReferenceRange("Negative"))).toBe("unknown");
  });
});

describe("statusFromParts", () => {
  it("recomputes status and numeric value from raw parts", () => {
    expect(statusFromParts({ resultRaw: "6.5", rangeRaw: "4-10" })).toEqual({ status: "within", numericValue: 6.5 });
    expect(statusFromParts({ resultRaw: "<5", rangeRaw: null })).toEqual({ status: "unknown", numericValue: 5 });
    expect(statusFromParts({ resultRaw: "abc", rangeRaw: "4-10" })).toEqual({ status: "unknown", numericValue: null });
  });
});

describe("parseNumericToken", () => {
  it("parses plain integers and decimals", () => {
    expect(parseNumericToken("13")).toEqual({ num: 13, comparator: null });
    expect(parseNumericToken("13.0")).toEqual({ num: 13, comparator: null });
    expect(parseNumericToken("13.25")).toEqual({ num: 13.25, comparator: null });
    expect(parseNumericToken("0.004")).toEqual({ num: 0.004, comparator: null });
  });

  it("treats comma+exactly-3-digits as a thousands separator, never silently", () => {
    expect(parseNumericToken("1,234")).toEqual({ num: 1234, comparator: null });
    expect(parseNumericToken("1,234,567")).toEqual({ num: 1234567, comparator: null });
  });

  it("treats other commas as decimal separators", () => {
    expect(parseNumericToken("13,5")).toEqual({ num: 13.5, comparator: null });
    expect(parseNumericToken("1,23")).toEqual({ num: 1.23, comparator: null });
    expect(parseNumericToken("12,34")).toEqual({ num: 12.34, comparator: null });
  });

  it("keeps a dot as a decimal separator", () => {
    expect(parseNumericToken("1.234")).toEqual({ num: 1.234, comparator: null });
  });

  it("detects and strips comparators", () => {
    expect(parseNumericToken("<5")).toEqual({ num: 5, comparator: "<" });
    expect(parseNumericToken(">100")).toEqual({ num: 100, comparator: ">" });
    expect(parseNumericToken("<=10")).toEqual({ num: 10, comparator: "<=" });
    expect(parseNumericToken(">=20")).toEqual({ num: 20, comparator: ">=" });
  });

  it("returns null for non-numeric tokens", () => {
    expect(parseNumericToken("Negative")).toEqual({ num: null, comparator: null });
    expect(parseNumericToken("abc")).toEqual({ num: null, comparator: null });
    expect(parseNumericToken("")).toEqual({ num: null, comparator: null });
    expect(parseNumericToken("1.2.3")).toEqual({ num: null, comparator: null });
  });

  it("supports Arabic-Indic digits via normalization before parsing", () => {
    // statusFromParts does not normalize; callers must normalize first.
    expect(parseNumericToken(normalizeDigits("١٣,٥"))).toEqual({ num: 13.5, comparator: null });
  });
});
