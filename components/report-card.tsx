"use client";

import { Badge, Card, Expandable, StatusBadge } from "./ui";
import type { LabTestResult } from "@/lib/types";

export interface TestCardContentProps {
  test: LabTestResult;
  displayName: string;
  printedAs: string;
  whatIs: string;
  yourResult: string;
  refRange: string;
  statusSentence: string;
  statusLabel: string;
  traffic: "green" | "yellow" | "red" | "gray";
  icon: string;
  meaningForYou: string;
  nextSteps: string[];
  affects: string[];
  relatedPresent: Array<{ name: string; test: LabTestResult }>;
  relatedMissing: string[];
  relatedUsefulLine: string;
  questions: string[];
  unitNote: string | null;
}

export function LabResultCard({
  content,
  labels,
}: {
  content: TestCardContentProps;
  labels: Record<string, string>;
}) {
  const { test } = content;
  const statusKey =
    test.computedStatus === "within" ? "within" : test.computedStatus === "above" ? "above" : test.computedStatus === "below" ? "below" : "unknown";
  const summaryTone = test.computedStatus === "within"
    ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/20"
    : test.computedStatus === "above" || test.computedStatus === "below"
      ? "border-amber-200 bg-amber-50/80 dark:border-amber-900 dark:bg-amber-950/20"
      : "border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900/50";

  return (
    <Card className="overflow-hidden">
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-4 dark:border-slate-800">
        <div className="min-w-0">
          <h3 className="text-base font-semibold leading-snug text-slate-950 dark:text-white">{content.displayName}</h3>
          {content.printedAs ? <p className="mt-0.5 text-xs font-medium text-slate-400">{content.printedAs}</p> : null}
          <p className="mt-2 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{content.whatIs}</p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {test.reportFlag ? <Badge tone="neutral" className="ltr-num">{test.reportFlag}</Badge> : null}
          <StatusBadge status={statusKey} labels={labels} />
          <span className="text-2xl" aria-hidden="true">{content.icon}</span>
        </div>
      </div>

      <div className="grid gap-3 px-5 py-4 sm:grid-cols-3">
        <div>
          <p className="text-xs font-medium text-slate-400">{labels.result}</p>
          <p className="mt-1 font-mono text-xl font-semibold ltr-num">
            {test.resultRaw} {test.unit ? <span className="text-sm font-normal text-slate-500">{test.unit}</span> : null}
          </p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-400">{labels.ref}</p>
          <p className="mt-1 font-mono text-sm text-slate-700 ltr-num dark:text-slate-300">{content.refRange}</p>
        </div>
        <div>
          <p className="text-xs font-medium text-slate-400">{labels.status}</p>
          <p className="mt-1 text-sm text-slate-700 dark:text-slate-300">{content.statusSentence}</p>
        </div>
      </div>

      {(content.meaningForYou || content.nextSteps?.length) ? (
        <div className={`border-y px-5 py-3 ${summaryTone}`}>
          <div className="space-y-2">
            {content.meaningForYou && (
              <div className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                <p>{content.meaningForYou}</p>
              </div>
            )}
            {content.nextSteps?.length ? (
              <div>
                <p className="text-xs font-semibold text-brand-700 dark:text-brand-300 mb-1">
                  {labels.nextSteps}
                </p>
                <ul className="list-inside space-y-1 text-sm text-slate-700 dark:text-slate-300">
                  {content.nextSteps.map((step, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="text-brand-600 dark:text-brand-400">→</span>
                      <span>{step}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="border-t border-slate-100 dark:border-slate-800">
        <Expandable
          summary={
            <span className="flex items-center gap-2">
              <svg className="size-4 text-brand-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="12" r="10" />
                <path d="M12 16v-4M12 8h.01" />
              </svg>
              {labels.seeMore}
            </span>
          }
        >
          <div className="space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            <div>
              <h4 className="mb-1 font-semibold text-slate-800 dark:text-slate-100">{labels.affect}</h4>
              <ul className="list-inside space-y-1">
                {content.affects.map((a, i) => (
                  <li key={i}>• {a}</li>
                ))}
              </ul>
            </div>

            {content.relatedPresent.length > 0 ? (
              <div>
                <h4 className="mb-1 font-semibold text-slate-800 dark:text-slate-100">{labels.related}</h4>
                <div className="flex flex-wrap gap-2">
                  {content.relatedPresent.map((r) => (
                    <Badge key={r.name} tone="brand" className="ltr-num">
                      {r.name}: {r.test.resultRaw}
                    </Badge>
                  ))}
                </div>
              </div>
            ) : null}

            {content.relatedMissing.length > 0 ? (
              <p className="text-xs text-slate-400">{content.relatedUsefulLine}</p>
            ) : null}

            <div>
              <h4 className="mb-1 font-semibold text-slate-800 dark:text-slate-100">{labels.questions}</h4>
              <ul className="list-inside space-y-1">
                {content.questions.map((q, i) => (
                  <li key={i}>• {q}</li>
                ))}
              </ul>
            </div>
          </div>
        </Expandable>
      </div>
    </Card>
  );
}
