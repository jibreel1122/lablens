"use client";

import { useMemo, useState } from "react";
import { Card, Badge } from "./ui";
import type { TrendPoint } from "@/lib/trends";

export function TrendChart({ points, unit, directionNote, labels, locale }: { points: TrendPoint[]; unit: string | null; directionNote: string; labels: Record<string, string>; locale: "en" | "ar" }) {
  const [hover, setHover] = useState<number | null>(null);

  const W = 640;
  const H = 260;
  const PAD = { top: 20, right: 16, bottom: 34, left: 44 };

  const { min, max } = useMemo(() => {
    const vals = points.flatMap((p) => {
      const arr: number[] = [];
      if (p.value !== null) arr.push(p.value);
      if (p.rangeLow !== null) arr.push(p.rangeLow);
      if (p.rangeHigh !== null) arr.push(p.rangeHigh);
      return arr;
    });
    let lo = Math.min(...vals);
    let hi = Math.max(...vals);
    const span = hi - lo || 1;
    lo -= span * 0.15;
    hi += span * 0.15;
    return { min: lo, max: hi };
  }, [points]);

  const x = (i: number) => PAD.left + (i * (W - PAD.left - PAD.right)) / Math.max(1, points.length - 1);
  const y = (v: number) => PAD.top + ((max - v) / (max - min)) * (H - PAD.top - PAD.bottom);
  const fmt = (v: number | null) => (v === null ? "—" : String(Math.round(v * 100) / 100));

  const path =
    points.length > 1
      ? points
          .map((p, i) => (p.value === null ? "" : `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`))
          .filter(Boolean)
          .join(" ")
      : "";

  return (
    <Card className="p-5">
      <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-slate-600 dark:text-slate-300">{directionNote}</p>
        {unit ? <Badge tone="neutral" className="ltr-num">{unit}</Badge> : null}
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={labels["aria.trendChart"] ?? "Trend chart"}>
        {/* grid */}
        {[0.2, 0.4, 0.6, 0.8].map((f) => {
          const gy = PAD.top + f * (H - PAD.top - PAD.bottom);
          const gv = max - f * (max - min);
          return (
            <g key={f}>
              <line x1={PAD.left} x2={W - PAD.right} y1={gy} y2={gy} stroke="currentColor" className="text-slate-200 dark:text-slate-800" strokeDasharray="3 3" />
              <text x={PAD.left - 8} y={gy + 4} textAnchor="end" fontSize="11" className="fill-slate-400 ltr-num">
                {fmt(gv)}
              </text>
            </g>
          );
        })}
        {/* range band (from the latest report's printed range) */}
        {(() => {
          const last = points[points.length - 1];
          if (last && last.rangeLow !== null && last.rangeHigh !== null) {
            const yl = y(last.rangeLow);
            const yh = y(last.rangeHigh);
            return (
              <rect
                x={PAD.left}
                y={yh}
                width={W - PAD.left - PAD.right}
                height={yl - yh}
                fill="currentColor"
                className="text-brand-100/70 dark:text-brand-950/60"
              />
            );
          }
          return null;
        })()}
        {/* line */}
        {path ? <path d={path} fill="none" stroke="var(--color-brand-600)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /> : null}
        {/* points */}
        {points.map((p, i) => {
          if (p.value === null) return null;
          const cx = x(i);
          const cy = y(p.value);
          const outside = p.rangeLow !== null && p.rangeHigh !== null && (p.value < p.rangeLow || p.value > p.rangeHigh);
          return (
            <g key={p.reportId}>
              <circle cx={cx} cy={cy} r={hover === i ? 7 : 5} fill={outside ? "var(--color-amber-500)" : "var(--color-brand-600)"} className="cursor-pointer" onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} />
              <text x={cx} y={H - 10} textAnchor="middle" fontSize="11" className="fill-slate-400 ltr-num">
                {new Date(p.date).toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB", { month: "short", year: "2-digit" })}
              </text>
            </g>
          );
        })}
        {hover !== null && points[hover] && points[hover].value !== null ? (
          <g pointerEvents="none">
            <rect x={Math.min(Math.max(x(hover) - 60, 0), W - 130)} y={4} width="130" height="34" rx="8" className="fill-slate-800/90" />
            <text x={Math.min(Math.max(x(hover), 0), W - 130) + 8} y={18} fontSize="11" className="fill-white font-medium ltr-num">
              {points[hover].resultRaw} {points[hover].unit ?? ""}
            </text>
            <text x={Math.min(Math.max(x(hover), 0), W - 130) + 8} y={32} fontSize="10" className="fill-slate-300 ltr-num">
              {fmt(points[hover].rangeLow)}–{fmt(points[hover].rangeHigh)}
            </text>
          </g>
        ) : null}
      </svg>
      <p className="mt-1 text-[11px] text-slate-400">
        {labels.trendNote} {labels.disclaimerShort}
      </p>
    </Card>
  );
}
