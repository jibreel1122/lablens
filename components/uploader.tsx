"use client";

import { useCallback, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Spinner } from "./ui";
import type { Locale } from "@/lib/types";

interface PageFile {
  id: string;
  file: File;
  url: string;
  rotation: number;
}

const ACCEPT = "image/jpeg,image/png,image/webp,application/pdf,.jpg,.jpeg,.png,.webp,.pdf";

export function Uploader({ locale: _locale, reportId, labels }: { locale: Locale; reportId?: string; labels: Record<string, string> }) {
  const router = useRouter();
  const [files, setFiles] = useState<PageFile[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const idCounter = useRef(0);

  const addFiles = useCallback(
    (list: FileList | File[]) => {
      setError(null);
      const arr = Array.from(list);
      const ok: File[] = [];
      for (const f of arr) {
        const isImage = ["image/jpeg", "image/png", "image/webp"].includes(f.type);
        const isPdf = f.type === "application/pdf" || f.name.toLowerCase().endsWith(".pdf");
        if (!isImage && !isPdf) {
          setError(labels.badType);
          continue;
        }
        if (f.size > 15 * 1024 * 1024) {
          setError(labels.tooBig);
          continue;
        }
        ok.push(f);
      }
      if (!ok.length) return;
      const next: PageFile[] = ok.map((f) => ({
        id: `f${++idCounter.current}`,
        file: f,
        url: URL.createObjectURL(f),
        rotation: 0,
      }));
      setFiles((prev) => [...prev, ...next]);
    },
    [labels]
  );

  function rotate(id: string) {
    setFiles((prev) => prev.map((f) => (f.id === id ? { ...f, rotation: (f.rotation + 90) % 360 } : f)));
  }
  function remove(id: string) {
    setFiles((prev) => {
      const removed = prev.find((f) => f.id === id);
      if (removed) URL.revokeObjectURL(removed.url);
      return prev.filter((f) => f.id !== id);
    });
  }

  async function submit() {
    if (!files.length) {
      setError(labels.empty);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const fd = new FormData();
      if (reportId) fd.append("reportId", reportId);
      for (const f of files) {
        // PDFs are sent as-is; images get rotation applied client-side first.
        if (f.file.type === "application/pdf" || f.file.name.toLowerCase().endsWith(".pdf")) {
          fd.append("files", f.file);
        } else if (f.rotation % 360 === 0) {
          fd.append("files", f.file);
        } else {
          const canvas = document.createElement("canvas");
          const img = new Image();
          img.src = f.url;
          await new Promise<void>((resolve, reject) => {
            img.onload = () => resolve();
            img.onerror = () => reject(new Error("image preview failed"));
          });
          const quarterTurn = f.rotation % 180 !== 0;
          canvas.width = quarterTurn ? img.height : img.width;
          canvas.height = quarterTurn ? img.width : img.height;
          const ctx = canvas.getContext("2d")!;
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate((f.rotation * Math.PI) / 180);
          ctx.drawImage(img, -img.width / 2, -img.height / 2);
          const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/jpeg", 0.92));
          if (blob) fd.append("files", new File([blob], f.file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }));
        }
      }
      const res = await fetch("/api/upload", {
        method: "POST",
        body: fd,
      });
      const data = (await res.json()) as { ok: boolean; reportId?: string; error?: string };
      if (!res.ok || !data.ok || !data.reportId) {
        const keyMap: Record<string, string> = {
          "bad type": labels.badType,
          "too big": labels.tooBig,
          "no files": labels.empty,
          "no files saved": labels.empty,
          "empty file": labels.emptyFile,
          "too many pages": labels.tooManyPages,
          "corrupt image": labels.corruptImage,
          "session expired": labels.session,
          "rate limited": labels.tooMany,
        };
        setError(keyMap[data.error ?? ""] ?? data.error ?? labels.error);
        setBusy(false);
        return;
      }
      router.push(`/reports/${data.reportId}/processing`);
    } catch {
      setError(labels.error);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div
        className={`rounded-2xl border-2 border-dashed p-8 text-center transition-colors ${
          dragging ? "border-brand-500 bg-brand-50 dark:bg-brand-950/40" : "border-slate-300 dark:border-slate-700"
        }`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          addFiles(e.dataTransfer.files);
        }}
      >
        <svg className="mx-auto size-12 text-brand-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 16V4m0 0l-4 4m4-4l4 4" />
          <path d="M4 16v3a2 2 0 002 2h12a2 2 0 002-2v-3" />
        </svg>
        <p className="mt-3 text-slate-600 dark:text-slate-300">
          {labels.drop}{" "}
          <button onClick={() => inputRef.current?.click()} className="font-medium text-brand-700 underline-offset-2 hover:underline dark:text-brand-400">
            {labels.browse}
          </button>
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Button variant="outline" size="sm" onClick={() => cameraRef.current?.click()}>
            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M15.75 6.75L18 9.75l1.5-3m-11.25 3l2.25-3 1.5 3" />
              <path d="M4.5 6.75h4.5l1.5-1.5h3l1.5 1.5h4.5a1.5 1.5 0 011.5 1.5v9a1.5 1.5 0 01-1.5 1.5h-15a1.5 1.5 0 01-1.5-1.5v-9a1.5 1.5 0 011.5-1.5z" />
            </svg>
            {labels.camera}
          </Button>
          <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 16l4.586-4.586a2 2 0 012.828 0L16 16m-2-2l1.586-1.586a2 2 0 012.828 0L20 14m-6-6h.01M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
            {labels.gallery}
          </Button>
          <Button variant="outline" size="sm" onClick={() => inputRef.current?.click()}>
            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
            </svg>
            {labels.pdf}
          </Button>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPT}
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = "";
          }}
        />
        <input
          ref={cameraRef}
          type="file"
          accept="image/*"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            if (e.target.files) addFiles(e.target.files);
            e.target.value = "";
          }}
        />
      </div>

      {error ? (
        <p role="alert" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:bg-rose-950 dark:text-rose-300">
          {error}
        </p>
      ) : null}

      {files.length ? (
        <Card className="p-5">
          <h3 className="mb-3 text-sm font-semibold text-slate-700 dark:text-slate-200">{labels.images}</h3>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
            {files.map((f) => (
              <div key={f.id} className="group relative overflow-hidden rounded-xl border border-slate-200 dark:border-slate-700">
                <div className="flex aspect-[3/4] items-center justify-center bg-slate-100 dark:bg-slate-800">
                  {f.file.type === "application/pdf" || f.file.name.toLowerCase().endsWith(".pdf") ? (
                    <svg className="size-10 text-slate-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                    </svg>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={f.url}
                      alt=""
                      className="h-full w-full object-cover"
                      style={{ transform: `rotate(${f.rotation}deg)`, transition: "transform 0.2s" }}
                    />
                  )}
                </div>
                <div className="absolute inset-x-0 bottom-0 flex justify-between bg-gradient-to-t from-black/60 to-transparent p-1.5 opacity-0 transition-opacity group-hover:opacity-100">
                  <button onClick={() => rotate(f.id)} className="rounded-lg bg-white/90 p-1 text-slate-700 hover:bg-white" title={labels.rotate} aria-label={labels.rotate}>
                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M1 4v6h6M3.51 15a9 9 0 102.13-9.36L1 10" />
                    </svg>
                  </button>
                  <button onClick={() => remove(f.id)} className="rounded-lg bg-white/90 p-1 text-rose-600 hover:bg-white" title={labels.remove} aria-label={labels.remove}>
                    <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M18 6L6 18M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-5 flex justify-end">
            <Button size="lg" onClick={submit} loading={busy}>
              {busy ? <Spinner className="size-4" /> : null}
              {labels.process}
            </Button>
          </div>
        </Card>
      ) : (
        <div className="rounded-2xl bg-brand-50 p-5 dark:bg-brand-950/40">
          <h3 className="text-sm font-semibold text-brand-900 dark:text-brand-200">{labels.tipsTitle}</h3>
          <ul className="mt-2 list-inside space-y-1 text-sm text-slate-600 dark:text-slate-300">
            {[1, 2, 3, 4].map((n) => (
              <li key={n}>• {labels[`tips${n}`]}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
