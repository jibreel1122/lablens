const AR_DIGITS_RE = /[٠-٩]/;

/** Strip common OCR artifacts from unit tokens (x10^3, x10-3, µ vs u, etc.). */
export function normalizeUnit(raw: string | null | undefined): string | null {
  if (!raw) return null;
  let s = raw
    .trim()
    .replace(AR_DIGITS_RE, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)))
    .replace(/[\u00a0\u202f]/g, " ")
    .replace(/[×xX]/g, "x")
    .replace(/[−–—]/g, "-")
    .replace(/\s+/g, "");
  // OCR frequently turns ^ into nothing: x103 -> x10^3
  s = s.replace(/x10(\d{1,3})/g, "x10^$1");
  s = s.replace(/\^?(-?\d+)$/, "^$1"); // trailing exponent
  s = s.replace(/[|]/g, "/");
  s = s.replace(/[/]+/g, "/");
  s = s.replace(/x10\^?3/g, "x10^3");
  s = s.replace(/x10\^?6/g, "x10^6");
  s = s.replace(/x10\^?9/g, "x10^9");
  s = s.replace(/x10\^?12/g, "x10^12");
  return s || null;
}

/** Map a normalized unit to a canonical token, or null when unrecognized. */
export function canonicalizeUnit(raw: string | null | undefined): string | null {
  const s = normalizeUnit(raw);
  if (!s) return null;
  const lower = s.toLowerCase();
  const table: Record<string, string> = {
    "%": "%",
    "g/dl": "g/dL",
    "g/l": "g/L",
    "mg/dl": "mg/dL",
    "mg/ml": "mg/mL",
    "mg/l": "mg/L",
    "mg%": "mg/dL",
    "g%": "g/dL",
    "mg/100ml": "mg/dL",
    "g/100ml": "g/dL",
    "meq/l": "mEq/L",
    "meq/l1": "mEq/L",
    "meq/dl": "mEq/dL",
    "ug/l": "ug/L",
    "µg/l": "ug/L",
    "ug/dl": "ug/dL",
    "µg/dl": "ug/dL",
    "ng/dl": "ng/dL",
    "ng/ml": "ng/mL",
    "ng/l": "ng/L",
    "pg/ml": "pg/mL",
    "pg/dl": "pg/dL",
    "ng/ml/h": "ng/mL/h",
    "ug/ml": "ug/mL",
    "µg/ml": "ug/mL",
    "mmol/l": "mmol/L",
    "umol/l": "umol/L",
    "µmol/l": "umol/L",
    "iu/l": "IU/L",
    "miu/ml": "mIU/mL",
    "miu/l": "mIU/L",
    "u/l": "U/L",
    "u/ml": "U/mL",
    "uiu/ml": "uIU/mL",
    "uiu/l": "uIU/L",
    "uuiu/ml": "uIU/mL",
    "uul/ml": "uIU/mL",
    "uuiu/l": "uIU/L",
    "uul/l": "uIU/L",
    "uu/ml": "uIU/mL",
    "mu/l": "mIU/L",
    "mu/ml": "mIU/mL",
    "iu/ml": "IU/mL",
    "fl": "fL",
    "pl": "pL",
    "ul": "uL",
    "µl": "uL",
    "ml": "mL",
    "mm3": "mm3",
    "cells/mm3": "cells/mm3",
    "mm/h": "mm/h",
    "mm/hr": "mm/h",
    "pg": "pg",
    "ng": "ng",
    "g": "g",
    "mg": "mg",
    "ug": "ug",
    "µg": "ug",
    "days": "days",
    "weeks": "weeks",
    "x10^3/ul": "x10^3/uL",
    "x10^3/µl": "x10^3/uL",
    "x10^3/mm3": "x10^3/mm3",
    "x10^3/μl": "x10^3/uL",
    "x10^6/ul": "x10^6/uL",
    "x10^6/µl": "x10^6/uL",
    "x10^6/mm3": "x10^6/mm3",
    "x10^9/l": "x10^9/L",
    "x10^9/ul": "x10^9/uL",
    "cells/ul": "cells/uL",
    "k/ul": "x10^3/uL",
    "k/µl": "x10^3/uL",
    "x1000/ul": "x10^3/uL",
    "x1000/µl": "x10^3/uL",
    "10^3/ul": "x10^3/uL",
    "10^6/ul": "x10^6/uL",
    "10^9/l": "x10^9/L",
    "g/24h": "g/24h",
    "mg/24h": "mg/24h",
    "mg/mmol": "mg/mmol",
    "ratio": "ratio",
    "index": "index",
  };
  if (table[lower]) return table[lower];
  return null;
}

/** True when two canonical units are the same physical measurement family. */
export function unitsComparable(a: string | null | undefined, b: string | null | undefined): boolean {
  const ca = canonicalizeUnit(a);
  const cb = canonicalizeUnit(b);
  if (!ca || !cb) return false;
  if (ca === cb) return true;
  // Same denominator family with a fixed factor.
  const familyOf = (u: string): string | null => {
    if (["mg/dL", "mmol/L"].includes(u)) return "glucose-conc";
    if (["mg/dL", "g/L"].includes(u)) return "mass-conc";
    if (["ug/dL", "mmol/L"].includes(u)) return "cholesterol-mmol"; // not used; safety
    if (["mIU/mL", "IU/L"].includes(u)) return "hormone-iu";
    if (["uIU/mL", "mIU/L"].includes(u)) return "tsh";
    if (["mEq/L", "mmol/L"].includes(u)) return "electrolyte-conc";
    return null;
  };
  const fa = familyOf(ca);
  const fb = familyOf(cb);
  return fa !== null && fa === fb;
}

/**
 * Convert a value between units in the same family.
 * Returns null when not safely convertible. Stored units are always preserved
 * in the original; conversions are only ever shown transparently.
 */
export function convertUnitValue(
  value: number,
  fromUnit: string | null | undefined,
  toUnit: string | null | undefined
): number | null {
  const cf = canonicalizeUnit(fromUnit);
  const ct = canonicalizeUnit(toUnit);
  if (!cf || !ct || cf === ct) return cf === ct ? value : null;
  if (cf === "mg/dL" && ct === "mmol/L") return Number((value / 18.0).toFixed(2));
  if (cf === "mmol/L" && ct === "mg/dL") return Number((value * 18.0).toFixed(1));
  if (cf === "mIU/mL" && ct === "IU/L") return value;
  if (cf === "IU/L" && ct === "mIU/mL") return value;
  return null;
}
