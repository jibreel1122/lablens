import type { RangeStatus } from "../types";

export interface ParsedRange {
  low: number | null;
  high: number | null;
  comparator: "<" | "<=" | ">" | ">=" | null;
  raw: string;
  /** True when the range was expressed with numeric bounds (or a comparator). */
  numeric: boolean;
  /** Categorical ranges (Negative / Positive / ...) keep the raw wording. */
  categoricalLabel?: string;
}

const AR_DIGITS = ["٠", "١", "٢", "٣", "٤", "٥", "٦", "٧", "٨", "٩"];

/** Normalize Arabic-Indic digits and common OCR lookalikes to ASCII. */
export function normalizeDigits(s: string): string {
  let out = "";
  for (const ch of s) {
    const idx = AR_DIGITS.indexOf(ch);
    if (idx >= 0) out += String(idx);
    else out += ch;
  }
  return out
    .replace(/[٠-٩]/g, "")
    .replace(/[،]/g, ".")
    .replace(/[\u00a0\u2000-\u200f\u202f]/g, " ")
    .replace(/[−–—~]/g, "-")
    .replace(/[×xX]/g, "x")
    .replace(/[≥]/g, ">=")
    .replace(/[≤]/g, "<=")
    .replace(/[↑]/g, "")
    .replace(/[↓]/g, "");
}

const RANGE_DASH_RE = /^\s*(?:من\s*)?(\d+(?:[.,]\d+)?)\s*(?:-|–|—|إلى|to|el)\s*(\d+(?:[.,]\d+)?)\s*$/i;
const COMPARATOR_RE = /^\s*([<>]=?)\s*(\d+(?:[.,]\d+)?)\s*$/;

const CATEGORICAL = new Set([
  "negative",
  "positive",
  "reactive",
  "non-reactive",
  "nonreactive",
  "non reactive",
  "detected",
  "not detected",
  "not-detected",
  "trace",
  "abnormal",
  "normal",
  "pending",
  "see comment",
  "سلبي",
  "إيجابي",
  "سلبي/إيجابي",
  "لا يوجد",
  "موجود",
  "غير محسوس",
  "غير موجود",
  "أثر",
  "طبيعي",
  "غير طبيعي",
]);

/**
 * Parse a reference range string into structured bounds.
 * Handles: 12-16, 12 - 16, 12 to 16, <5, <=5, >10, >=10,
 * Arabic "من 12 إلى 16", Arabic-Indic digits, and categorical labels.
 */
export function parseReferenceRange(raw: string | null | undefined): ParsedRange {
  const fallback: ParsedRange = {
    low: null,
    high: null,
    comparator: null,
    raw: raw ?? "",
    numeric: false,
  };
  if (!raw) return fallback;
  const s = normalizeDigits(raw).trim();
  if (!s) return fallback;

  const lower = s.toLowerCase();
  if (CATEGORICAL.has(lower)) {
    return { ...fallback, categoricalLabel: raw.trim() };
  }

  const dash = RANGE_DASH_RE.exec(s);
  if (dash) {
    const low = Number(dash[1].replace(",", "."));
    const high = Number(dash[2].replace(",", "."));
    if (!Number.isFinite(low) || !Number.isFinite(high)) return fallback;
    return { low, high, comparator: null, raw: raw.trim(), numeric: true };
  }

  const cmp = COMPARATOR_RE.exec(s);
  if (cmp) {
    const v = Number(cmp[2].replace(",", "."));
    if (!Number.isFinite(v)) return fallback;
    const op = cmp[1] as "<" | "<=" | ">" | ">=";
    if (op === "<" || op === "<=") {
      return { low: null, high: v, comparator: op, raw: raw.trim(), numeric: true };
    }
    return { low: v, high: null, comparator: op, raw: raw.trim(), numeric: true };
  }

  // "0-10" with stray words like "x10^3/uL" appended after — strip unit tails.
  const tailStripped = s.replace(/\s*(?:x\s*10\^?\s*\d+|uL|µL|mL|L|dl|dL)\s*$/i, "").trim();
  if (tailStripped !== s) return parseReferenceRange(tailStripped);

  return fallback;
}

/**
 * Decide whether a numeric value is below / within / above the parsed range.
 * Pure deterministic logic — never delegated to an LLM.
 */
export function determineRangeStatus(
  value: number | null | undefined,
  range: ParsedRange
): RangeStatus {
  if (value === null || value === undefined || !Number.isFinite(value)) return "unknown";
  if (!range.numeric) return "unknown";
  if (range.comparator === "<" || range.comparator === "<=") {
    if (range.high === null) return "unknown";
    if (value < range.high) return "within";
    if (value === range.high && range.comparator === "<=") return "within";
    return "above";
  }
  if (range.comparator === ">" || range.comparator === ">=") {
    if (range.low === null) return "unknown";
    if (value > range.low) return "within";
    if (value === range.low && range.comparator === ">=") return "within";
    return "below";
  }
  const { low, high } = range;
  if (low === null || high === null) return "unknown";
  if (value < low) return "below";
  if (value > high) return "above";
  return "within";
}

/**
 * Parse a numeric token from a raw result string.
 *
 * Locale-ambiguity rule (deterministic, never silent reinterpretation):
 * - A comma followed by EXACTLY three digits is a thousands separator: "1,234" -> 1234.
 * - Any other comma is a decimal separator: "13,5" -> 13.5.
 * - A dot is always a decimal separator: "1.234" -> 1.234.
 * - A leading comparator (<, >, <=, >=) is detected and stripped.
 * Returns null when the token is not a plain number.
 */
export function parseNumericToken(
  raw: string
): { num: number | null; comparator: "<" | "<=" | ">" | ">=" | null } {
  const trimmed = (raw ?? "").trim();
  const cmpMatch = /^([<>]=?)\s*(.+)$/.exec(trimmed);
  const comparator = cmpMatch ? (cmpMatch[1] as "<" | "<=" | ">" | ">=") : null;
  const body = cmpMatch ? cmpMatch[2].trim() : trimmed;

  // Thousands separators: "1,234" / "1,234,567"
  const thousands = /^(\d{1,3}(?:,\d{3})+)$/.test(body);
  if (thousands) {
    const n = Number(body.replace(/,/g, ""));
    return Number.isFinite(n) ? { num: n, comparator } : { num: null, comparator };
  }
  // Decimal comma or dot: "13,5" / "13.5" / "0.004"
  if (/^\d+[.,]\d+$/.test(body) || /^\d+$/.test(body)) {
    const n = Number(body.replace(",", "."));
    return Number.isFinite(n) ? { num: n, comparator } : { num: null, comparator };
  }
  return { num: null, comparator };
}

/** Recompute a full status object from raw parts (used after manual edits). */
export function statusFromParts(input: {
  resultRaw: string;
  rangeRaw?: string | null;
}): { status: RangeStatus; numericValue: number | null } {
  const { num } = parseNumericToken(input.resultRaw);
  const range = parseReferenceRange(input.rangeRaw);
  return { status: determineRangeStatus(num, range), numericValue: num };
}
