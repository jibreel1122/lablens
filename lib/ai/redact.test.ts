import { describe, expect, it } from "vitest";
import { redactOcrForAi } from "./redact";

describe("redactOcrForAi", () => {
  it("strips a realistic English patient header block but keeps the lab table intact", () => {
    const ocr = [
      "Sunrise Medical Laboratories",
      "Patient Name: John Michael Smith",
      "DOB: 12/05/1982",
      "MRN: 812705364",
      "Phone: (09) 1234 5678",
      "Email: john.smith@example.com",
      "Accession Number: 2025-0812-0047",
      "Hemoglobin 13.2 g/dL 13-17",
      "Hematocrit 38 % 40-50",
      "Vitamin D 18 ng/mL 30-100",
    ].join("\n");
    const out = redactOcrForAi(ocr);
    expect(out).not.toContain("John Michael Smith");
    expect(out).not.toContain("12/05/1982");
    expect(out).not.toContain("812705364");
    expect(out).not.toContain("(09) 1234 5678");
    expect(out).not.toContain("john.smith@example.com");
    expect(out).not.toContain("2025-0812-0047");
    expect(out).toContain("Sunrise Medical Laboratories");
    expect(out).toContain("Hemoglobin 13.2 g/dL 13-17");
    expect(out).toContain("Hematocrit 38 % 40-50");
    expect(out).toContain("Vitamin D 18 ng/mL 30-100");
  });

  it("drops combined patient headers and bidi marks without changing lab rows", () => {
    const out = redactOcrForAi("Patient: Fictional Test | Age: 34 | Date: 2026-08-10\u200F\n\u200Eالهيموغلوبين 12 g/dL 11-16");
    expect(out).not.toContain("Fictional Test");
    expect(out).not.toContain("2026-08-10");
    expect(out).toContain("الهيموغلوبين 12 g/dL 11-16");
    expect(out).not.toMatch(/[\u061C\u200E\u200F\u202A-\u202E\u2066-\u2069]/);
  });

  it("strips Arabic patient identifiers but keeps Arabic test rows", () => {
    const ocr = [
      "المختبر المركزي",
      "اسم المريض: أحمد محمد علي",
      "تاريخ الميلاد: 1985-03-14",
      "رقم الهوية: 123456789012",
      "رقم الجوال: 0501234567",
      "الهيموجلوبين 13.2 g/dL 13-17",
      "فيتامين د 18 ng/mL 30-100",
    ].join("\n");
    const out = redactOcrForAi(ocr);
    expect(out).not.toContain("أحمد محمد علي");
    expect(out).not.toContain("1985-03-14");
    expect(out).not.toContain("123456789012");
    expect(out).not.toContain("0501234567");
    expect(out).toContain("المختبر المركزي");
    expect(out).toContain("الهيموجلوبين 13.2 g/dL 13-17");
    expect(out).toContain("فيتامين د 18 ng/mL 30-100");
  });

  it("masks inline emails and phone runs without touching surrounding text", () => {
    const out = redactOcrForAi("Referred by Dr. D. House — email fixture1@example.invalid, tel 050 123 4567\nGlucose 140 mg/dL 70-110");
    expect(out).toContain("<EMAIL>");
    expect(out).toContain("<PHONE>");
    expect(out).not.toContain("fixture1@example.invalid");
    expect(out).not.toContain("050 123 4567");
    expect(out).toContain("Glucose 140 mg/dL 70-110");
  });

  it("never redacts lab content: values, units, ranges, flags, x10^3 notation", () => {
    const rows = [
      "WBC 6.5 x10^3/uL 4.0-11.0",
      "RBC 4.52 x10^6/uL 4.14-5.80",
      "HbA1c 5.4 % 4.0-5.6",
      "TSH 1.8 uIU/mL 0.4-4.0",
      "Glucose (Fasting) 140 mg/dL 70-110 H",
      "Vitamin D 18 ng/mL 30-100 L",
      "Creatinine 0.9 mg/dL 0.6-1.2",
      "CRP <5 mg/L",
      "Hemoglobin 13.2 g/dL 13.5-17.5",
    ];
    const out = redactOcrForAi(rows.join("\n"));
    for (const row of rows) expect(out).toContain(row);
  });

  it("keeps standalone numeric ranges and decimals (no false positives)", () => {
    const rows = ["135-145", "4.0-5.4", "10.5 - 13.5", "0.5-1.2", "1,234.5", "6.5"];
    const out = redactOcrForAi(rows.join("\n"));
    for (const row of rows) expect(out).toContain(row);
  });

  it("drops standalone numeric identifier lines (MRN/accession/phone/national ID)", () => {
    const out = redactOcrForAi(["12345678901", "8127 0536 4", "2025-0812-0047", "9921 345 678"].join("\n"));
    expect(out.trim()).toBe("");
  });

  it("is a no-op for plain lab-only OCR text", () => {
    const ocr = "Hemoglobin 13.2 g/dL 13-17\nHematocrit 38 % 40-50";
    expect(redactOcrForAi(ocr)).toBe(ocr);
  });

  it("does not drop header-column-like or title lines that are not identifiers", () => {
    const ocr = "Test Result Range Flag\nHemoglobin 13.2 g/dL 13-17";
    const out = redactOcrForAi(ocr);
    expect(out).toContain("Test Result Range Flag");
    expect(out).toContain("Hemoglobin 13.2 g/dL 13-17");
  });

  it("survives odd whitespace and empty lines", () => {
    const out = redactOcrForAi("\n  Patient Name :  Jean Doe  \n\nGlucose 90 mg/dL\n");
    expect(out).not.toContain("Jean Doe");
    expect(out).toContain("Glucose 90 mg/dL");
  });
});
