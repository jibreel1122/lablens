import type { LabTestResult, Locale, Report } from "./types";
import { convertUnitValue, unitsComparable } from "./extract/units";

export interface TrendPoint {
  reportId: string;
  reportTitle: string;
  date: string;
  value: number | null;
  resultRaw: string;
  unit: string | null;
  unitCanonical: string | null;
  rangeLow: number | null;
  rangeHigh: number | null;
}

export interface Trend {
  analyteId: string;
  label: string;
  points: TrendPoint[];
  direction: "up" | "down" | "stable" | "unknown";
  directionNote: string;
}

function directionBetween(a: number | null, b: number | null): "up" | "down" | "stable" | "unknown" {
  if (a === null || b === null) return "unknown";
  const diff = b - a;
  const pct = Math.abs(diff / (Math.abs(a) || 1));
  if (pct < 0.03) return "stable";
  return diff > 0 ? "up" : "down";
}

/**
 * Build trends for comparable tests across a user's reports.
 * Only numeric values with compatible units are compared; nothing is merged
 * unless the canonical analyte matches exactly.
 */
export function buildTrends(
  current: Report,
  currentTests: LabTestResult[],
  history: Array<{ report: Report; tests: LabTestResult[] }>,
  locale: Locale
): Trend[] {
  const byAnalyte = new Map<string, LabTestResult[]>();
  const add = (tests: LabTestResult[]) => {
    for (const test of tests) {
      const key = test.normalizedName?.toLowerCase();
      if (!key) continue;
      if (!byAnalyte.has(key)) byAnalyte.set(key, []);
      byAnalyte.get(key)!.push(test);
    }
  };
  add(currentTests);
  for (const h of history) add(h.tests);

  const trends: Trend[] = [];
  const isAr = locale === "ar";
  for (const [analyteId, tests] of byAnalyte) {
    const comparable = tests.filter((x) => x.numericValue !== null);
    if (comparable.length < 2) continue;
    const unit = comparable[0].unitCanonical ?? null;
    const sameUnit = comparable.every((x) => unitsComparable(x.unitCanonical, unit));
    if (!sameUnit) continue;

    const map = new Map<string, TrendPoint>();
    const collect = (rep: Report, t: LabTestResult) => {
      const existing = map.get(rep.id);
      if (existing && existing.resultRaw !== t.resultRaw) return; // conflicting values on one report
      map.set(rep.id, {
        reportId: rep.id,
        reportTitle: rep.title,
        date: rep.reportedAt ?? rep.createdAt,
        value: t.numericValue ?? null,
        resultRaw: t.resultRaw,
        unit: t.unit ?? null,
        unitCanonical: t.unitCanonical ?? null,
        rangeLow: t.rangeLow ?? null,
        rangeHigh: t.rangeHigh ?? null,
      });
    };
    // tie tests to their report
    for (const t of tests) {
      const rep = t.reportId === current.id ? current : history.find((h) => h.report.id === t.reportId)?.report;
      if (rep) collect(rep, t);
    }
    const points = [...map.values()].sort((a, b) => a.date.localeCompare(b.date)).slice(-12);

    // Normalize to the most recent point's unit. Values are only converted
    // within a known conversion family; otherwise the point is dropped.
    const targetUnit = points[points.length - 1]?.unitCanonical ?? null;
    const convertedPoints: TrendPoint[] = [];
    for (const p of points) {
      if (p.value === null) {
        convertedPoints.push(p);
        continue;
      }
      if (targetUnit === null || p.unitCanonical === targetUnit) {
        convertedPoints.push(p);
        continue;
      }
      const v = convertUnitValue(p.value, p.unitCanonical, targetUnit);
      if (v === null) continue; // unsafe conversion — never mix raw values
      convertedPoints.push({ ...p, value: v });
    }
    if (convertedPoints.length < 2) continue;

    const values = convertedPoints.map((p) => p.value).filter((v): v is number => v !== null);
    let direction: Trend["direction"] = "unknown";
    if (values.length >= 2) {
      direction = directionBetween(values[0], values[values.length - 1]);
    }
    let directionNote: string;
    if (direction === "up") {
      directionNote = isAr
        ? "تزداد القيمة المقيسة عبر هذه التقارير."
        : "The measured value increased across these reports.";
    } else if (direction === "down") {
      directionNote = isAr
        ? "تنخفض القيمة المقيسة عبر هذه التقارير."
        : "The measured value decreased across these reports.";
    } else if (direction === "stable") {
      directionNote = isAr
        ? "بقيت القيمة المقيسة ثابتة تقريباً عبر هذه التقارير."
        : "The measured value stayed roughly steady across these reports.";
    } else {
      directionNote = isAr
        ? "لا يمكن تحديد اتجاه مع بيانات متاحة."
        : "No clear direction can be determined from the available data.";
    }
    trends.push({ analyteId, label: comparable[0].normalizedName ?? analyteId, points: convertedPoints, direction, directionNote });
  }

  return trends.sort((a, b) => a.label.localeCompare(b.label));
}
