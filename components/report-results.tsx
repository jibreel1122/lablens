"use client";

import { useMemo, useState } from "react";
import { LabResultCard, type TestCardContentProps } from "./report-card";

type FilterKey = "all" | "outside" | "within" | "below" | "above" | "unknown";

export function ReportResults({
  cards,
  labels,
}: {
  cards: TestCardContentProps[];
  labels: Record<string, string>;
}) {
  const [filter, setFilter] = useState<FilterKey>("all");

  const counts = useMemo(() => {
    const c = { all: cards.length, outside: 0, within: 0, above: 0, below: 0, unknown: 0 };
    for (const card of cards) {
      const s = card.test.computedStatus;
      if (s === "within") c.within += 1;
      else if (s === "above") c.above += 1;
      else if (s === "below") c.below += 1;
      else c.unknown += 1;
    }
    c.outside = c.above + c.below;
    return c;
  }, [cards]);

  const filtered = useMemo(() => {
    if (filter === "all") return cards;
    if (filter === "outside") return cards.filter((c) => c.test.computedStatus === "above" || c.test.computedStatus === "below");
    if (filter === "within") return cards.filter((c) => c.test.computedStatus === "within");
    if (filter === "below") return cards.filter((c) => c.test.computedStatus === "below");
    if (filter === "above") return cards.filter((c) => c.test.computedStatus === "above");
    return cards.filter((c) => c.test.computedStatus === "unknown");
  }, [cards, filter]);

  const tabs: Array<{ key: FilterKey; label: string; count: number }> = [
    { key: "all", label: labels.filterAll, count: counts.all },
    { key: "outside", label: labels.filterOutside, count: counts.outside },
    { key: "within", label: labels.filterWithin, count: counts.within },
    { key: "unknown", label: labels.filterNeeds, count: counts.unknown },
  ];

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2" role="tablist" aria-label={labels["aria.filters"] ?? "Result filters"}>
        {tabs.map((tab) => (
          <button
            key={tab.key}
            role="tab"
            aria-selected={filter === tab.key}
            onClick={() => setFilter(tab.key)}
            className={`rounded-full px-4 py-1.5 text-sm font-medium transition-colors ${
              filter === tab.key
                ? "bg-brand-600 text-white shadow-sm"
                : "bg-white text-slate-600 hover:bg-slate-100 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            }`}
          >
            {tab.label} <span className={`ltr-num ${filter === tab.key ? "text-brand-200" : "text-slate-400"}`}>{tab.count}</span>
          </button>
        ))}
      </div>
      <div className="space-y-4">
        {filtered.map((card) => (
          <LabResultCard key={card.test.id} content={card} labels={labels} />
        ))}
        {filtered.length === 0 ? <p className="py-8 text-center text-sm text-slate-400">{labels.noResults}</p> : null}
      </div>
    </div>
  );
}
