import type { RangeStatus } from "../types";
import { normalizeAnalyteName } from "./aliases";
import { determineRangeStatus, normalizeDigits, parseReferenceRange } from "./range";
import { canonicalizeUnit } from "./units";

export interface OcrLine {
  text: string;
  confidence: number;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface PageInput {
  page: number;
  lines: OcrLine[];
  /** Privacy-preserving table crop for vision-capable AI extraction. */
  visionImage?: {
    data: string;
    mediaType: "image/png";
  };
}

export interface RawTest {
  rawName: string;
  normalizedName: string | null;
  category: string | null;
  resultRaw: string;
  numericValue: number | null;
  textualValue: string | null;
  unit: string | null;
  unitCanonical: string | null;
  rangeRaw: string | null;
  reportFlag: string | null;
  computedStatus: RangeStatus;
  extractionConfidence: number;
  needsReview: boolean;
  sourcePage: number;
}

const FLAG_TOKEN_RE = /(^|[\s])(H{1,2}|L{1,2})(?=[\s,;]|$)/g;
const AR_FLAG_RE = /(مرتفع|منخفض|عالي|منخفض جدا|مرتفع جدا|عال جدا|مضاعف|طبيعي|غير طبيعي)/g;
const ARROW_UP = /[↑▲]/;
const ARROW_DOWN = /[↓▼]/;
const STAR_RE = /[!*]/;

const RANGE_PAIR_RE = /(?:من\s*)?(\d+(?:[.,]\d+)?)\s*(?:-|–|—|إلى|to|el)\s*(\d+(?:[.,]\d+)?)/gi;
const RANGE_CMP_RE = /[<>≤≥]=?\s*\d+(?:[.,]\d+)?/g;
const RANGE_PAREN_RE = /\(([^)]*\d[^)]*)\)/g;
const CATEGORICAL_RE = /(negative|positive|reactive|non[- ]?reactive|not[- ]?detected|non[- ]?detected|detected|not found|trace|سلبي|إيجابي|موجود|غير موجود|لا يوجد|غير محسوس|أثر)/i;

const UNIT_RE = new RegExp(
  [
    "x\\s*10\\^?\\s*\\d{1,3}\\s*/\\s*(?:ul|µl|μl|mml|l|ml)",
    "x\\s*10\\^?\\s*\\d{1,3}\\s*/(?:ul|µl|μl|mml|l|ml)",
    "10\\^?\\s*\\d{1,3}\\s*/\\s*(?:ul|l|ml|µl|μl)",
    "(?:u\\s*|µ\\s*|μ\\s*)?(?:g|mg|ng|pg|mcg|ug)\\s*/\\s*(?:dl|l|ml|ul|µl|μl|g|24h|hr|100\\s*ml)",
    "(?:g|mg|ng|pg|ug)\\s*%",
    "g\\s*/\\s*(?:dl|l|24h|day)",
    "(?:miu|uiu|iu|u|mu|uuiu|uul)\\s*/\\s*(?:ml|l)",
    "mmol\\s*/\\s*l",
    "µmol\\s*/\\s*l",
    "u?mol\\s*/\\s*l",
    "meq\\s*/\\s*l",
    "mm\\s*/\\s*(?:h|hr)",
    "mmol\\s*/\\s*mmol",
    "mg\\s*/\\s*mmol",
    "(?:ng|ug|pg|mg)\\s*/\\s*ml\\s*/\\s*h",
    "fL|fl|pL|pl|mm3|%|\\d+\\s*%",
    "ml|µl|μl|ul",
    "\\d+\\s*/\\s*\\d+",
    "ratio|index",
    "pg|ng|ug|mcg|mg|g",
    "x10\\^?3|x10\\^?6|x10\\^?9",
  ].join("|"),
  "gi"
);

// A token that is exactly one unit (used to detect unit-only "names").
const UNIT_TOKEN_RE = new RegExp(`^(?:${UNIT_RE.source})$`, "i");

const HEADER_RE =
  /^(test|result|unit|reference|range|ref\.? range|flag|item|value|normal|name|component|abnormal|findings|parameter|الفحص|النتيجة|الوحدة|النطاق|المرجعي|العلم|مؤشر|اسم|الاختبار|النتائج|المؤشر|الحد)/i;

const PAGE_FOOTER_RE = /^(?:page|p\.?|صفحة)\s*\d+\s*(?:(?:of|من)\s*\d+)?$/i;
const PAGE_NUM_RE = /^\d+\s*$/;
const LAB_HEADER_RE = /^(?:doctor|laboratory|مختبر|دكتور)/i;

function tokenize(s: string): string[] {
  return s.split(/\s+/).filter(Boolean);
}

function isArabic(s: string): boolean {
  return /[\u0600-\u06FF]/.test(s);
}

function cleanOcrText(s: string): string {
  let out = normalizeDigits(s);
  out = out.replace(/(\d)\.(\d)/g, "$1.$2"); // keep decimals intact (no-op safeguard)
  // Split values glued to their unit by OCR: "92mg/dL" -> "92 mg/dL"
  out = out.replace(
    /(\d)(g\/dl|mg\/dl|ug\/dl|ng\/dl|pg\/dl|mg\/ml|ng\/ml|pg\/ml|ug\/ml|meq\/l|mmol\/l|umol\/l|mol\/l|u\/l|iu\/l|miu\/ml|uiu\/ml|uuiu\/ml|mu\/l|uul\/ml|fL|pL|pg|ng|ug|mg|g%|mg%|%|x\s*10\^?\s*\d{1,3}\s*\/\s*(?:ul|µl|μl|l|ml))/gi,
    "$1 $2"
  );
  out = out.replace(/(\d)\s*[xX×]\s*10\s*\^?\s*(\d{1,3})/g, "$1 x10^$2");
  out = out.replace(/[xX×]10\s*(\d{1,3})/g, "x10^$1");
  out = out.replace(/\b(?:uIUI|uIU|U IU|uiu|IU|UiU)\b/gi, "uIU");
  out = out.replace(/\bg\s*\/\s*dl\b/gi, "g/dL");
  out = out.replace(/\bu\s*\/\s*l\b/gi, "U/L");
  out = out.replace(/\bml\b/g, "mL");
  out = out.replace(/\bµl\b/gi, "uL");
  out = out.replace(/\bmcg\b/gi, "ug");
  out = out.replace(/\bno\.?\b/gi, "");
  out = out.replace(/\s{2,}/g, " ");
  return out.trim();
}

interface RowParse {
  rawName: string;
  normalizedName: string | null;
  category: string | null;
  resultRaw: string;
  numericValue: number | null;
  textualValue: string | null;
  unit: string | null;
  unitCanonical: string | null;
  rangeRaw: string | null;
  reportFlag: string | null;
  computedStatus: RangeStatus;
  confidence: number;
  needsReview: boolean;
}

function parseRow(text: string, lineConfidence: number): RowParse | null {
  const base = lineConfidence / 100;
  // Arrows can be stripped by digit normalization below, so note them first.
  const hasArrowUp = ARROW_UP.test(text);
  const hasArrowDown = ARROW_DOWN.test(text);
  let s = cleanOcrText(text);
  if (!s) return null;

  // ---- flags ----
  const flags: string[] = [];
  let m: RegExpExecArray | null;
  FLAG_TOKEN_RE.lastIndex = 0;
  while ((m = FLAG_TOKEN_RE.exec(s)) !== null) {
    flags.push(m[2]);
    s = s.replace(m[2], " ");
  }
  AR_FLAG_RE.lastIndex = 0;
  while ((m = AR_FLAG_RE.exec(s)) !== null) {
    flags.push(m[1]);
    s = s.replace(m[1], " ");
  }
  if (hasArrowUp) flags.push("H");
  if (hasArrowDown) flags.push("L");
  if (STAR_RE.test(s)) flags.push("!");
  s = s.replace(/[↑↓▲▼!*]/g, " ").replace(/\s+/g, " ").trim();
  const flagLower = flags
    .map((f) => {
      if (/^(H{1,2})$/.test(f)) return "H";
      if (/^(L{1,2})$/.test(f)) return "L";
      if (/مرتفع|عالي/.test(f)) return "H";
      if (/منخفض/.test(f)) return "L";
      if (f === "!") return "!";
      return f;
    })
    .join("/");
  const reportFlag = flagLower || null;

  // ---- categorical (no numbers) ----
  const catMatch = CATEGORICAL_RE.exec(s);
  if (catMatch && !/\d/.test(s)) {
    const before = s.slice(0, catMatch.index).trim();
    const after = s.slice(catMatch.index + catMatch[0].length).trim();
    const name = (before || after).trim();
    // No name on this line: value-only categorical row, attach the pending
    // name from the previous OCR line (e.g. "Urine Protein" / "Not Detected").
    const status: RangeStatus = "unknown";
    const needReview = !name;
    const norm = name ? normalizeAnalyteName(name) : null;
    return {
      rawName: name,
      normalizedName: norm ? norm.normalized : null,
      category: null,
      resultRaw: catMatch[0].trim(),
      numericValue: null,
      textualValue: catMatch[0].trim(),
      unit: null,
      unitCanonical: null,
      rangeRaw: null,
      reportFlag,
      computedStatus: status,
      confidence: clamp01(base + (needReview ? 0 : 0.05)),
      needsReview: needReview || base < 0.5,
    };
  }

  // ---- ranges ----
  const ranges: string[] = [];
  RANGE_PAIR_RE.lastIndex = 0;
  while ((m = RANGE_PAIR_RE.exec(s)) !== null) {
    ranges.push(m[0]);
  }
  RANGE_CMP_RE.lastIndex = 0;
  while ((m = RANGE_CMP_RE.exec(s)) !== null) {
    ranges.push(m[0]);
  }
  // parenthesized ranges that the pair regex missed
  RANGE_PAREN_RE.lastIndex = 0;
  while ((m = RANGE_PAREN_RE.exec(s)) !== null) {
    const inner = m[1];
    RANGE_PAIR_RE.lastIndex = 0;
    RANGE_CMP_RE.lastIndex = 0;
    if (RANGE_PAIR_RE.test(inner) || RANGE_CMP_RE.test(inner)) {
      if (!ranges.some((r) => inner.includes(r))) {
        ranges.push(inner);
      }
    }
  }
  for (const r of ranges) s = s.replace(r, " ");
  s = s.replace(/\s+/g, " ").trim();
  const rangeRaw = ranges.length ? ranges.join(" ") : null;
  const parsedRange = parseReferenceRange(rangeRaw);

  // ---- tokens now: name... value unit ... (name trailing for RTL x-sorted rows) ----
  const toks = tokenize(s);
  if (!toks.length) return null;

  // find unit-like tokens (a token must be *exactly* a unit, not contain one)
  const unitIndexes: number[] = [];
  const unitStrs: string[] = [];
  toks.forEach((tok, i) => {
    const t = tok.replace(/,/g, "");
    if (UNIT_TOKEN_RE.test(t)) {
      unitIndexes.push(i);
      unitStrs.push(t);
    }
  });

  // find numeric token indexes (with optional < > <= >= prefix)
  const numIdx: number[] = [];
  toks.forEach((tok, i) => {
    const t = tok.replace(/,/g, ".");
    if (/^([<>]=?)?\d+(?:\.\d+)?$/.test(t)) numIdx.push(i);
  });

  // Range numbers must not be chosen as the value. A dash-separated range that
  // survived removal is the only case where a numeric token is NOT the value:
  // a number adjacent to a bare "-" token is a range component.
  const rangeNumbers = new Set<number>();
  for (const [i, tok] of toks.entries()) {
    if (toks[i - 1] === "-" || toks[i + 1] === "-") {
      const t = tok.replace(/,/g, ".");
      if (/^\d+(?:\.\d+)?$/.test(t)) rangeNumbers.add(i);
    }
  }
  const valueCandidates = numIdx.filter((i) => !rangeNumbers.has(i));

  let valueIndex = -1;
  let valueText = "";
  let numericValue: number | null = null;
  let textualValue: string | null = null;
  let comparatorPrefix = "";
  let nameOverride: string | null = null;

  // Categorical value token (Positive / Negative / ...) as the value itself
  const catValueIdx = toks.findIndex((t) => CATEGORICAL_RE.test(t.replace(/[,.]/g, "")));
  if (catValueIdx >= 0) {
    valueIndex = catValueIdx;
    valueText = toks[catValueIdx];
    textualValue = toks[catValueIdx];
  } else if (valueCandidates.length) {
    // prefer candidate adjacent to a unit
    let chosen = -1;
    for (const ci of valueCandidates) {
      if (unitIndexes.includes(ci - 1) || unitIndexes.includes(ci + 1)) {
        chosen = ci;
        break;
      }
    }
    if (chosen < 0) {
      // fall back: rightmost number before the range position (LTR), else leftmost
      chosen = valueCandidates[valueCandidates.length - 1];
    }
    valueIndex = chosen;
    const rawTok = toks[chosen];
    const mm = /^([<>]=?)(.+)$/.exec(rawTok);
    if (mm) {
      comparatorPrefix = mm[1];
      valueText = mm[2].replace(/,/g, ".");
    } else {
      valueText = rawTok.replace(/,/g, ".");
    }
    numericValue = Number(valueText);
    if (!Number.isFinite(numericValue)) numericValue = null;
  } else {
    // multi-token categorical value (e.g. "Not Detected", "Non Reactive")
    const catFull = CATEGORICAL_RE.exec(s);
    if (catFull) {
      const before = s.slice(0, catFull.index).trim();
      const name = before.length >= 2 ? before : s.slice(catFull.index + catFull[0].length).trim();
      if (name && /[A-Za-z\u0600-\u06FF]/.test(name)) {
        valueIndex = 0;
        valueText = catFull[0];
        textualValue = catFull[0];
        nameOverride = name;
      }
    }
  }

  if (valueIndex < 0) return null;

  // unit = the unit token closest to the value (right-side wins ties)
  let unitStr: string | null = null;
  let bestKey: number | null = null;
  for (const ui of unitIndexes) {
    const d = Math.abs(ui - valueIndex);
    if (d > 3) continue;
    const key = d * 10 + (ui > valueIndex ? 0 : 1);
    if (bestKey === null || key < bestKey) {
      bestKey = key;
      unitStr = unitStrs[unitIndexes.indexOf(ui)];
    }
  }

  // name = everything before the value (LTR), or after it when RTL x-sorted
  let nameStr = nameOverride ?? toks.slice(0, valueIndex).join(" ");
  const afterToks = toks.slice(valueIndex + 1).filter((_, i) => !unitIndexes.includes(valueIndex + 1 + i));
  if (nameStr.length < 2) nameStr = afterToks.join(" ");

  // drop trailing unit-like tokens glued into the name (e.g. "ALT ui",
  // RTL "Glucose mmol/L" when a unit sat after the name)
  const nameToks = nameStr.split(/\s+/);
  const auxiliaryRatio = /^\d+(?:[.,]\d+)?\/\d+(?:[.,]\d+)?$/;
  while (
    nameToks.length > 1 &&
    (auxiliaryRatio.test(nameToks[nameToks.length - 1]) ||
      (nameToks[nameToks.length - 1] !== "G" && UNIT_TOKEN_RE.test(nameToks[nameToks.length - 1].replace(/,/g, ""))))
  ) {
    nameToks.pop();
  }
  nameStr = nameToks.join(" ").trim();

  // a "name" made only of unit tokens is really a value-only row (name comes
  // from the previous line when the report splits name/value across OCR rows)
  if (
    nameStr &&
    nameStr
      .split(/\s+/)
      .every((w) => UNIT_TOKEN_RE.test(w))
  ) {
    nameStr = "";
  }

  if (nameStr && !/[A-Za-z\u0600-\u06FF]/.test(nameStr)) return null;

  const normalized = normalizeAnalyteName(nameStr);
  const unitCanonical = canonicalizeUnit(unitStr);

  const status: RangeStatus =
    textualValue || numericValue === null
      ? parsedRange.numeric
        ? "unknown"
        : "unknown"
      : determineRangeStatus(numericValue, parsedRange);

  // confidence & review
  let conf = base;
  if (unitStr) conf += 0.05;
  if (parsedRange.numeric || parsedRange.categoricalLabel) conf += 0.05;
  if (normalized) conf += 0.12;
  else conf -= 0.12;
  conf = clamp01(conf);

  const needsReview = [
    numericValue === null && !textualValue,
    numericValue !== null && !unitStr && !parsedRange.numeric && normalized === null,
    normalized === null && conf < 0.6,
    conf < 0.5,
    reportFlag === "H" && status === "below",
    reportFlag === "L" && status === "above",
  ].some(Boolean);

  return {
    rawName: nameStr,
    normalizedName: normalized ? normalized.normalized : null,
    category: normalized ? null : null,
    resultRaw: comparatorPrefix ? comparatorPrefix + valueText : valueText,
    numericValue,
    textualValue,
    unit: unitStr ?? null,
    unitCanonical,
    rangeRaw,
    reportFlag,
    computedStatus: status,
    confidence: conf,
    needsReview,
  };
}

function clamp01(x: number): number {
  return Math.max(0, Math.min(1, x));
}

/** Group OCR lines into table rows by vertical position, preserving page order. */
export function groupLinesIntoRows(pages: PageInput[]): Array<{ page: number; text: string; confidence: number }> {
  const rows: Array<{ page: number; text: string; confidence: number }> = [];
  for (const pg of pages) {
    if (!pg.lines.length) continue;
    const sorted = [...pg.lines].sort((a, b) => a.y0 - b.y0 || a.x0 - b.x0);
    const heights = sorted.map((l) => l.y1 - l.y0).filter((h) => h > 0);
    const medH = heights.length ? heights.sort((a, b) => a - b)[Math.floor(heights.length / 2)] : 20;
    const tol = Math.max(medH * 0.7, 10);
    let current: OcrLine[] = [sorted[0]];
    const flush = () => {
      if (!current.length) return;
      const texts = isArabic(current[0].text) ? current : [...current].sort((a, b) => a.x0 - b.x0);
      const text = texts.map((l) => l.text.trim()).filter(Boolean).join(" ");
      const conf = texts.reduce((acc, l) => acc + l.confidence, 0) / texts.length;
      if (text) rows.push({ page: pg.page, text, confidence: conf });
      current = [];
    };
    for (let i = 1; i < sorted.length; i++) {
      const prev = sorted[i - 1];
      const cur = sorted[i];
      const prevC = (prev.y0 + prev.y1) / 2;
      const curC = (cur.y0 + cur.y1) / 2;
      if (Math.abs(curC - prevC) <= tol) current.push(cur);
      else {
        flush();
        current = [cur];
      }
    }
    flush();
  }
  return rows;
}

const NAME_ONLY_RE = /^[A-Za-z\u0600-\u06FF][A-Za-z\u0600-\u06FF .'()\-–/\\]{2,}$/;

/** Main entry: pages of OCR lines -> extracted tests (pre-deduplication). */
export function parseLabReport(pages: PageInput[]): RawTest[] {
  const rows = groupLinesIntoRows(pages);
  const out: RawTest[] = [];
  let pendingName: string | null = null;

  for (const row of rows) {
    const text = row.text.trim();
    if (!text || text.length < 2) continue;
    if (HEADER_RE.test(text) && !/\d/.test(text)) continue;
    if (/\d{1,3}[-/]\d{1,3}[-/]\d{2,4}/.test(text) && !/g\/dl|mg\/dl|u\/l|fL|%/i.test(text)) {
      // date-only row (e.g. report date) — skip unless it carries a parseable test
      const parsed = parseRow(text, row.confidence);
      if (!parsed || !parsed.rawName) continue;
      out.push(toRawTest(parsed, row.page));
      continue;
    }
    const isFooter =
      (PAGE_FOOTER_RE.test(text) || PAGE_NUM_RE.test(text) || LAB_HEADER_RE.test(text)) &&
      !/\d[.,]\d/.test(text);
    if (isFooter && !pendingName) continue;

    const parsed = parseRow(text, row.confidence);
    if (!parsed) {
      // name-only row: hold it as a pending name for the next row
      if (NAME_ONLY_RE.test(text) && pendingName === null) {
        pendingName = text;
      }
      continue;
    }

    // value-only row (name split across OCR lines): attach the pending name
    if (!parsed.rawName) {
      if (pendingName) {
        parsed.rawName = pendingName;
        pendingName = null;
      } else {
        continue;
      }
    } else if (pendingName) {
      // row parsed with a value but a weak name while a pending name exists
      if (parsed.rawName.length < 3) {
        parsed.rawName = pendingName + " " + parsed.rawName;
        pendingName = null;
      } else if (/^\s*([<>]=?)?\d/.test(parsed.rawName)) {
        // merge: pending name + current value-only row
        parsed.rawName = pendingName;
        pendingName = null;
      }
    }
    if (parsed.rawName) {
      const merged = normalizeAnalyteName(parsed.rawName);
      if (merged) {
        parsed.normalizedName = merged.normalized;
        parsed.confidence = clamp01(parsed.confidence + 0.12);
        parsed.needsReview = false;
      }
    }
    out.push(toRawTest(parsed, row.page));
  }
  return dedupe(out);
}

/** Provider-independent extraction. Every row requires human confirmation. */
export function parseLabReportForReview(pages: PageInput[]): RawTest[] {
  return parseLabReport(pages).map((test) => ({
    ...test,
    extractionConfidence: Math.min(test.extractionConfidence, 0.6),
    needsReview: true,
  }));
}

function toRawTest(p: RowParse, page: number): RawTest {
  return {
    rawName: p.rawName,
    normalizedName: p.normalizedName,
    category: null,
    resultRaw: p.resultRaw,
    numericValue: p.numericValue,
    textualValue: p.textualValue,
    unit: p.unit,
    unitCanonical: p.unitCanonical,
    rangeRaw: p.rangeRaw,
    reportFlag: p.reportFlag,
    computedStatus: p.computedStatus,
    extractionConfidence: p.confidence,
    needsReview: p.needsReview,
    sourcePage: page,
  };
}

/** Remove safe duplicates: same canonical analyte and same value on the same page. */
function dedupe(tests: RawTest[]): RawTest[] {
  const seen = new Map<string, RawTest>();
  const out: RawTest[] = [];
  for (const t of tests) {
    const norm = t.normalizedName ?? t.rawName.toLowerCase().trim();
    const key = `${norm}|${t.resultRaw}|${t.sourcePage}`;
    const prev = seen.get(key);
    if (prev) {
      if (t.extractionConfidence > prev.extractionConfidence) {
        out[out.indexOf(prev)] = t;
        seen.set(key, t);
      }
      continue;
    }
    seen.set(key, t);
    out.push(t);
  }
  return out;
}

/** Recompute normalized name + category + status for a manually edited test. */
export function renormalizeTest(input: { rawName: string; resultRaw: string; rangeRaw?: string | null }): {
  normalizedName: string | null;
  status: RangeStatus;
  numericValue: number | null;
} {
  const normalized = normalizeAnalyteName(input.rawName);
  const range = parseReferenceRange(input.rangeRaw);
  const m = /^[<>]=?\s*(.+)$/.exec(input.resultRaw.trim());
  const valueStr = m ? m[1] : input.resultRaw.trim();
  const numericValue = /^\d+(?:[.,]\d+)?$/.test(valueStr.replace(",", "."))
    ? Number(valueStr.replace(",", "."))
    : null;
  const status =
    numericValue === null ? "unknown" : determineRangeStatus(numericValue, range);
  return { normalizedName: normalized ? normalized.normalized : null, status, numericValue };
}
