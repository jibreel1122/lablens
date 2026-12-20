import { describe, expect, it } from "vitest";
import { detectEscalation, escalationMessage, isEmergencyKeyword } from "./safety";

describe("detectEscalation", () => {
  it("detects English urgent symptoms", () => {
    expect(detectEscalation("I have chest pain", "en")).toBe(true);
    expect(detectEscalation("what does hba1c mean", "en")).toBe(false);
  });
  it("detects Arabic urgent symptoms", () => {
    expect(detectEscalation("عندي ألم في الصدر", "ar")).toBe(true);
    expect(detectEscalation("ما معنى السكر التراكمي", "ar")).toBe(false);
  });
  it("is case-insensitive", () => {
    expect(detectEscalation("CHEST PAIN", "en")).toBe(true);
  });
});

describe("escalationMessage", () => {
  it("directs users to urgent care and never interprets", () => {
    const en = escalationMessage("en");
    expect(en).toMatch(/emergency/i);
    expect(en).not.toMatch(/diagnos/i);
    const ar = escalationMessage("ar");
    expect(ar).toMatch(/الطوارئ|طوارئ/);
  });
});

describe("isEmergencyKeyword", () => {
  it("recognizes keywords in both languages", () => {
    expect(isEmergencyKeyword("chest pain")).toBe(true);
    expect(isEmergencyKeyword("ألم في الصدر")).toBe(true);
    expect(isEmergencyKeyword("banana")).toBe(false);
  });
});
