"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Spinner } from "./ui";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

function mapError(code: string, locale: Locale): string {
  const map: Record<string, string> = {
    "no files": t(locale, "err.noFiles"),
    "empty file": t(locale, "err.emptyFile"),
    "too many pages": t(locale, "err.tooManyPages"),
    "bad type": t(locale, "upload.badType"),
    "too big": t(locale, "upload.tooBig"),
    "corrupt image": t(locale, "err.corruptImage"),
    "session expired": t(locale, "err.session"),
    "rate limited": t(locale, "err.tooMany"),
  };
  return map[code] ?? t(locale, "demo.error");
}

export function DemoUploader({ locale, imageUrl }: { locale: Locale; imageUrl: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function start() {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(imageUrl);
      if (!res.ok) throw new Error("fetch failed");
      const blob = await res.blob();
      const file = new File([blob], "sample-report.png", { type: "image/png" });
      const fd = new FormData();
      fd.append("files", file);
      const up = await fetch("/api/upload", { method: "POST", body: fd });
      const data = (await up.json()) as { ok: boolean; reportId?: string; error?: string };
      if (!up.ok || !data.ok || !data.reportId) {
        setError(data.error ? mapError(data.error, locale) : t(locale, "demo.error"));
        setBusy(false);
        return;
      }
      router.push(`/reports/${data.reportId}/processing`);
    } catch {
      setError(t(locale, "demo.error"));
      setBusy(false);
    }
  }

  return (
    <Card className="p-5">
      {error ? (
        <p role="alert" className="mb-4 rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:bg-rose-950 dark:text-rose-300">
          {t(locale, "demo.error")}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-4">
        <Button size="lg" onClick={start} loading={busy}>
          {busy ? <Spinner className="size-4" /> : null}
          {t(locale, "demo.cta")}
        </Button>
        <p className="text-sm text-slate-500 dark:text-slate-400">{t(locale, "demo.note")}</p>
      </div>
    </Card>
  );
}
