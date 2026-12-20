"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Spinner } from "./ui";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

const STAGES = ["processing.stage1", "processing.stage2", "processing.stage3", "processing.stage4"] as const;
const STAGE_INDEX: Record<string, number> = { reading: 0, ocr: 1, ai: 2, persist: 3 };
const MAX_WAIT_MS = 240_000;

export function ProcessingClient({ reportId, locale }: { reportId: string; locale: Locale }) {
  const router = useRouter();
  const [stage, setStage] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const stopRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const started = Date.now();
    const tick = setInterval(() => setElapsed(Date.now() - started), 1000);

    async function poll() {
      while (!cancelled && !stopRef.current) {
        try {
          const res = await fetch(`/api/reports/${reportId}/status`, { cache: "no-store" });
          const data = (await res.json()) as {
            ok: boolean;
            report?: { status: string; errorKey?: string | null; testsCount: number };
            stage?: string | null;
            error?: string;
          };
          if (!data.ok) {
            setError(data.error ?? t(locale, "common.error"));
            return;
          }
          const status = data.report?.status;
          if (status === "needs_review") {
            router.replace(`/reports/${reportId}/review`);
            return;
          }
          if (status === "confirmed") {
            router.replace(`/reports/${reportId}`);
            return;
          }
          if (status === "failed") {
            setError(data.report?.errorKey ? t(locale, data.report.errorKey) : t(locale, "err.noData"));
            return;
          }
          if (data.stage && data.stage in STAGE_INDEX) {
            setStage(STAGE_INDEX[data.stage]);
          } else if (!data.stage) {
            // no in-process progress available (e.g. worker restarted) — fall back to timing
            setStage(Math.min(3, Math.floor((Date.now() - started) / 12000)));
          }
          if (Date.now() - started > MAX_WAIT_MS) {
            setError(t(locale, "err.aiDown"));
            return;
          }
        } catch {
          // transient network error — keep polling
        }
        await new Promise((r) => setTimeout(r, 2000));
      }
    }
    void poll();
    return () => {
      cancelled = true;
      clearInterval(tick);
    };
  }, [reportId, locale, router]);

  const seconds = Math.floor(elapsed / 1000);

  return (
    <Card className="mx-auto mt-10 max-w-md p-8 text-center">
      {error ? (
        <div className="space-y-4">
          <div className="text-4xl">😕</div>
          <p className="text-sm text-slate-600 dark:text-slate-300">{error}</p>
          <Button
            onClick={async () => {
              setError(null);
              setElapsed(0);
              stopRef.current = false;
              try {
                const res = await fetch(`/api/reports/${reportId}/extract`, { method: "POST" });
                if (!res.ok) throw new Error("retry failed");
                window.location.reload();
              } catch {
                setError(t(locale, "common.error"));
              }
            }}
          >
            {t(locale, "common.retry")}
          </Button>
          <a href={`/reports/${reportId}/review`} className="block text-sm font-medium text-brand-700 hover:underline dark:text-brand-400">
            {t(locale, "review.title")}
          </a>
        </div>
      ) : (
        <div className="space-y-5">
          <Spinner className="mx-auto size-10 text-brand-600" />
          <h2 className="text-lg font-semibold">{t(locale, STAGES[stage])}</h2>
          <p className="text-xs text-slate-400 ltr-num">{seconds}s</p>
          <div className="flex justify-center gap-1.5">
            {STAGES.map((s, i) => (
              <span
                key={s}
                className={`h-1.5 rounded-full transition-all ${i <= stage ? "w-8 bg-brand-500" : "w-3 bg-slate-200 dark:bg-slate-700"}`}
              />
            ))}
          </div>
        </div>
      )}
    </Card>
  );
}
