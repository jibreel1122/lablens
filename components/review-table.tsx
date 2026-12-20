"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Badge, Button, Card, ConfidenceBadge, inputCls, useToast } from "./ui";
import type { LabTestResult, Locale } from "@/lib/types";

interface ReviewRow {
  id?: string;
  rawName: string;
  resultRaw: string;
  unit: string;
  rangeRaw: string;
  reportFlag: string;
  needsReview: boolean;
  confidence: number;
}

export function ReviewTable({
  reportId,
  tests,
  files,
  locale: _locale,
  labels,
  hasNeedsReview,
}: {
  reportId: string;
  tests: LabTestResult[];
  files: Array<{ id: string; kind: string; filename: string }>;
  locale: Locale;
  labels: Record<string, string>;
  hasNeedsReview: boolean;
}) {
  const router = useRouter();
  const { toast } = useToast();
  const [rows, setRows] = useState<ReviewRow[]>(() =>
    tests.map((x) => ({
      id: x.id,
      rawName: x.rawName,
      resultRaw: x.resultRaw,
      unit: x.unit ?? "",
      rangeRaw: x.rangeRaw ?? "",
      reportFlag: x.reportFlag ?? "",
      needsReview: x.needsReview,
      confidence: x.extractionConfidence,
    }))
  );
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [newRow, setNewRow] = useState<ReviewRow>({ rawName: "", resultRaw: "", unit: "", rangeRaw: "", reportFlag: "", needsReview: false, confidence: 1 });

  const confirmDisabled = busy || (hasNeedsReview && !checked) || rows.length === 0;

  function update(id: string | undefined, patch: Partial<ReviewRow>) {
    setRows((prev) =>
      prev.map((r) => {
        if (r.id !== id) return r;
        const next = { ...r, ...patch };
        if (patch.rawName !== undefined && patch.rawName.trim().length > 1) next.needsReview = false;
        if (patch.resultRaw !== undefined && patch.resultRaw.trim()) next.needsReview = false;
        return next;
      })
    );
  }

  function addRow() {
    if (!newRow.rawName.trim() || !newRow.resultRaw.trim()) return;
    setRows((prev) => [...prev, { ...newRow, needsReview: false, confidence: 1 }]);
    setNewRow({ rawName: "", resultRaw: "", unit: "", rangeRaw: "", reportFlag: "", needsReview: false, confidence: 1 });
    setAddOpen(false);
  }

  async function confirm() {
    setBusy(true);
    const payload = {
      confirmed: true,
      tests: rows.map((r) => ({
        id: r.id || undefined,
        rawName: r.rawName,
        resultRaw: r.resultRaw,
        unit: r.unit || null,
        rangeRaw: r.rangeRaw || null,
        reportFlag: r.reportFlag || null,
        needsReview: r.needsReview,
      })),
    };
    try {
      const res = await fetch(`/api/reports/${reportId}/review`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (!res.ok) throw new Error();
      toast(labels.saved, "success");
      router.push(`/reports/${reportId}`);
    } catch {
      toast(labels.error, "error");
      setBusy(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
      <div className="space-y-4">
        {rows.map((r, i) => (
          <Card key={r.id ?? `new-${i}`} className={`p-4 ${r.needsReview ? "ring-2 ring-amber-400/60" : ""}`}>
            <div className="mb-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-400 ltr-num">#{i + 1}</span>
                {r.needsReview ? (
                  <Badge tone="warning">
                    <svg className="size-3" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a1 1 0 000 2v3a1 1 0 001 1h1a1 1 0 100-2v-3a1 1 0 00-1-1H9z" clipRule="evenodd" /></svg>
                    {labels.check}
                  </Badge>
                ) : (
                  <ConfidenceBadge score={r.confidence} labels={{ high: labels.highConf, medium: labels.medConf, low: labels.lowConf }} />
                )}
              </div>
              <button
                onClick={() => setRows((prev) => prev.filter((x) => x.id !== r.id))}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800"
                aria-label={labels.removeRow}
              >
                <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M18 6L6 18M6 6l12 12" />
                </svg>
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <div className="lg:col-span-2">
                <label className="mb-1 block text-xs font-medium text-slate-500">{labels.test}</label>
                <input className={inputCls} value={r.rawName} onChange={(e) => update(r.id, { rawName: e.target.value })} dir="auto" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">{labels.result}</label>
                <input className={inputCls} value={r.resultRaw} onChange={(e) => update(r.id, { resultRaw: e.target.value })} dir="ltr" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">{labels.unit}</label>
                <input className={inputCls} value={r.unit} onChange={(e) => update(r.id, { unit: e.target.value })} dir="ltr" />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-500">{labels.range}</label>
                <input className={inputCls} value={r.rangeRaw} onChange={(e) => update(r.id, { rangeRaw: e.target.value })} dir="ltr" />
              </div>
            </div>
          </Card>
        ))}

        {addOpen ? (
          <Card className="p-4 ring-2 ring-brand-400/50">
            <h3 className="mb-3 text-sm font-semibold">{labels.addTest}</h3>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <input className={inputCls} placeholder={labels.addName} value={newRow.rawName} onChange={(e) => setNewRow((p) => ({ ...p, rawName: e.target.value }))} dir="auto" />
              <input className={inputCls} placeholder={labels.result} value={newRow.resultRaw} onChange={(e) => setNewRow((p) => ({ ...p, resultRaw: e.target.value }))} dir="ltr" />
              <input className={inputCls} placeholder={labels.unit} value={newRow.unit} onChange={(e) => setNewRow((p) => ({ ...p, unit: e.target.value }))} dir="ltr" />
              <input className={inputCls} placeholder={labels.addRange} value={newRow.rangeRaw} onChange={(e) => setNewRow((p) => ({ ...p, rangeRaw: e.target.value }))} dir="ltr" />
            </div>
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setAddOpen(false)}>
                {labels.cancel}
              </Button>
              <Button size="sm" onClick={addRow}>
                {labels.addTest}
              </Button>
            </div>
          </Card>
        ) : (
          <Button variant="outline" onClick={() => setAddOpen(true)}>
            + {labels.addTest}
          </Button>
        )}

        {hasNeedsReview ? (
          <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-4 dark:border-slate-700">
            <input
              type="checkbox"
              checked={checked}
              onChange={(e) => setChecked(e.target.checked)}
              className="mt-0.5 size-4 accent-brand-600"
            />
            <span className="text-sm text-slate-600 dark:text-slate-300">{labels.confirmCheck}</span>
          </label>
        ) : null}

        {confirmDisabled && hasNeedsReview && !checked ? (
          <p role="alert" className="text-sm text-amber-600 dark:text-amber-400">
            {labels.mustConfirm}
          </p>
        ) : null}

        <Button size="lg" className="w-full" onClick={confirm} loading={busy} disabled={confirmDisabled}>
          {labels.confirm}
        </Button>
      </div>

      <aside className="hidden lg:block">
        <h3 className="mb-2 text-sm font-semibold text-slate-600 dark:text-slate-300">{labels.docPreview}</h3>
        <div className="space-y-3">
          {files.map((f) =>
            f.kind === "image" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={f.id} src={`/api/reports/${reportId}/files/${f.id}`} alt={f.filename} className="w-full rounded-xl border border-slate-200 dark:border-slate-700" />
            ) : (
              <a
                key={f.id}
                href={`/api/reports/${reportId}/files/${f.id}`}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-2 rounded-xl border border-slate-200 p-3 text-sm text-brand-700 hover:bg-slate-50 dark:border-slate-700 dark:text-brand-400 dark:hover:bg-slate-800"
              >
                <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
                {f.filename}
              </a>
            )
          )}
        </div>
      </aside>
    </div>
  );
}
