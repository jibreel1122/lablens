import { ANALYTES } from "../knowledge/analytes";

function normalizeForMatch(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[.\-–—_/\\'":,()\[\]{}]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

let aliasIndex: Map<string, string> | null = null;

function buildAliasIndex(): Map<string, string> {
  if (aliasIndex) return aliasIndex;
  const map = new Map<string, string>();
  for (const analyte of Object.values(ANALYTES)) {
    const keys = new Set<string>([analyte.id, analyte.nameEn.toLowerCase(), analyte.nameAr.toLowerCase()]);
    for (const a of analyte.aliases) {
      keys.add(normalizeForMatch(a));
      keys.add(normalizeForMatch(analyte.nameEn));
      keys.add(normalizeForMatch(analyte.nameAr));
    }
    for (const k of keys) {
      if (!map.has(k)) map.set(k, analyte.id);
    }
  }
  aliasIndex = map;
  return map;
}

/**
 * Map a raw extracted test name to a canonical analyte id, or null.
 * Tolerates OCR noise: punctuation, case, and approved specimen/test
 * qualifiers such as "(Fasting)" or "Serum". It intentionally does not use
 * arbitrary substring matching: "Mercuric chloride" is not the chloride
 * blood test.
 */
export function normalizeAnalyteName(raw: string): { id: string; normalized: string; exact: boolean } | null {
  const map = buildAliasIndex();
  const cleaned = normalizeForMatch(raw);
  if (!cleaned) return null;

  // 1. Exact alias match.
  const direct = map.get(cleaned);
  if (direct) return { id: direct, normalized: ANALYTES[direct].nameEn, exact: true };

  // 2. Approved leading/trailing qualifiers (e.g. "Serum Creatinine" or
  // "Glucose (Fasting)"). Direct matching above protects canonical names
  // such as "Total Bilirubin" before qualifiers are removed.
  const withoutSuffix = cleaned
    .replace(/^(?:(?:serum|plasma|whole blood|blood|urine)\s+)+/, "")
    .replace(/\s+(?:fasting|random|serum|plasma|blood|urine|total|direct|free|quantitative|quant|qualitative)\s*$/, "")
    .trim();
  if (withoutSuffix && withoutSuffix !== cleaned) {
    const d2 = map.get(withoutSuffix);
    if (d2) return { id: d2, normalized: ANALYTES[d2].nameEn, exact: false };
  }

  // 3. Arabic leading article "ال" handling is done inside aliases already.
  return null;
}

/** True when two raw names plausibly refer to the same test. */
export function sameAnalyte(a: string, b: string): boolean {
  const na = normalizeAnalyteName(a);
  const nb = normalizeAnalyteName(b);
  if (na && nb) return na.id === nb.id;
  if (!na && !nb) return normalizeForMatch(a) === normalizeForMatch(b);
  return false;
}
