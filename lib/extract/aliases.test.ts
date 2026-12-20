import { describe, expect, it } from "vitest";
import { normalizeAnalyteName, sameAnalyte } from "./aliases";

describe("normalizeAnalyteName", () => {
  it("matches common aliases", () => {
    expect(normalizeAnalyteName("Glucose")?.id).toBe("glucose");
    expect(normalizeAnalyteName("Hb")?.id).toBe("hemoglobin");
    expect(normalizeAnalyteName("WBC")?.id).toBe("wbc");
    expect(normalizeAnalyteName("TSH")?.id).toBe("tsh");
  });
  it("handles parenthetical suffixes", () => {
    const r = normalizeAnalyteName("Glucose (Fasting)");
    expect(r?.id).toBe("glucose");
    expect(r?.exact).toBe(false);
  });
  it("handles approved specimen qualifiers without substring collisions", () => {
    expect(normalizeAnalyteName("Serum Creatinine")?.id).toBe("creatinine");
    expect(normalizeAnalyteName("Mercuric chloride")).toBeNull();
    expect(normalizeAnalyteName("Gold chloride")).toBeNull();
    expect(normalizeAnalyteName("Aluminum chloride")).toBeNull();
  });
  it("returns null for unknown names", () => {
    expect(normalizeAnalyteName("Frobnicator")).toBeNull();
    expect(normalizeAnalyteName("")).toBeNull();
  });
});

describe("sameAnalyte", () => {
  it("compares two spellings of the same test", () => {
    expect(sameAnalyte("Hemoglobin", "Hgb")).toBe(true);
    expect(sameAnalyte("Glucose", "WBC")).toBe(false);
  });
});
