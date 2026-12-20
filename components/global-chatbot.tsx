"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { Button } from "./ui";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

interface Msg {
  role: "user" | "assistant";
  content: string;
}

function BornatDoctor({ locale, compact = false }: { locale: Locale; compact?: boolean }) {
  const portrait = (
    <svg className={compact ? "size-10" : "h-20 w-24"} viewBox="0 0 96 82" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="bornat-coat" x1="48" y1="43" x2="48" y2="80" gradientUnits="userSpaceOnUse">
          <stop stopColor="#ffffff" />
          <stop offset="1" stopColor="#dff8f4" />
        </linearGradient>
      </defs>
      <path d="M23 21c-8-7-13 2-8 10l8-10ZM73 21c8-7 13 2 8 10l-8-10Z" fill="#d89b63" stroke="#783f2a" strokeWidth="2" />
      <rect x="22" y="7" width="52" height="48" rx="24" fill="#f2bd82" stroke="#783f2a" strokeWidth="2.5" />
      <path d="M25 23c4-14 14-18 24-18 11 0 19 5 23 16-11-5-22-6-47 2Z" fill="#6b3d2b" />
      <circle cx="37" cy="30" r="3.2" fill="#1e293b" />
      <circle cx="59" cy="30" r="3.2" fill="#1e293b" />
      <circle cx="36" cy="29" r="1" fill="white" />
      <circle cx="58" cy="29" r="1" fill="white" />
      <path d="M42 40c4 3 8 3 12 0" stroke="#8b4b3b" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M20 80c1-20 10-31 28-31s27 11 28 31H20Z" fill="url(#bornat-coat)" stroke="#0f766e" strokeWidth="2.5" />
      <path d="M40 51 48 64l8-13M48 64v16" stroke="#0f766e" strokeWidth="2" strokeLinejoin="round" />
      <path d="M32 53v10c0 7 5 10 11 10M64 53v10c0 7-5 10-11 10" stroke="#334155" strokeWidth="2.2" strokeLinecap="round" />
      <circle cx="48" cy="74" r="4" fill="#14b8a6" stroke="#334155" strokeWidth="2" />
      <rect x="58" y="59" width="11" height="11" rx="3" fill="#0d9488" />
      <path d="M63.5 61.5v6M60.5 64.5h6" stroke="white" strokeWidth="1.8" strokeLinecap="round" />
    </svg>
  );

  if (compact) return <span className="shrink-0 rounded-2xl bg-brand-50 p-1 dark:bg-brand-950">{portrait}</span>;
  return (
    <div className="pointer-events-none absolute -top-28 end-0 z-10 hidden flex-col items-center bornat-float sm:flex" aria-hidden="true">
      <span className="mb-1 rounded-full border border-brand-100 bg-white px-3 py-1 text-[10px] font-bold text-brand-800 shadow-lg dark:border-brand-900 dark:bg-slate-900 dark:text-brand-200">
        {t(locale, "assistant.mascotName")}
      </span>
      {portrait}
    </div>
  );
}

export function GlobalChatbot({
  locale,
  initialMessages,
  enabled,
}: {
  locale: Locale;
  initialMessages: Msg[];
  enabled: boolean;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Msg[]>(initialMessages);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const isAr = locale === "ar";

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, open]);

  if (!enabled) return null;

  const activeReportMatch = pathname.match(/^\/reports\/([^/]+)/);
  const activeReportId = activeReportMatch?.[1] && activeReportMatch[1] !== "new" ? activeReportMatch[1] : undefined;
  const chips = [t(locale, "assistant.chip1"), t(locale, "assistant.chip2"), t(locale, "assistant.chip3")];

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setMessages((current) => [...current, { role: "user", content: message }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, reportId: activeReportId, locale }),
      });
      const data = (await res.json()) as { ok: boolean; reply?: string; errorKey?: string };
      setMessages((current) => [
        ...current,
        { role: "assistant", content: data.ok && data.reply ? data.reply : t(locale, data.errorKey ?? "common.error") },
      ]);
    } catch {
      setMessages((current) => [...current, { role: "assistant", content: t(locale, "err.aiDown") }]);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-x-3 bottom-3 z-50 sm:inset-x-auto sm:bottom-5 sm:end-5" dir={isAr ? "rtl" : "ltr"}>
      {!open ? <BornatDoctor locale={locale} /> : null}
      {open ? (
        <div className="relative">
          <section className="mb-3 flex h-[min(620px,calc(100dvh-6.5rem))] w-full min-w-0 flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xl shadow-slate-900/20 sm:w-[390px] dark:border-slate-700 dark:bg-slate-900">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
            <div className="flex min-w-0 items-center gap-2.5">
              <BornatDoctor locale={locale} compact />
              <div className="min-w-0">
                <h2 className="text-sm font-semibold">{t(locale, "assistant.title")}</h2>
                <p className="text-[11px] text-slate-400">{t(locale, "assistant.subtitle")}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              aria-label={t(locale, "aria.close")}
            >
              <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          </div>

          <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {messages.length === 0 ? (
              <div className="space-y-3">
                <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">{t(locale, "assistant.welcome")}</p>
                <div className="flex flex-wrap gap-2">
                  {chips.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => void send(chip)}
                      className="rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-800 hover:bg-brand-100 dark:border-brand-900 dark:bg-brand-950 dark:text-brand-300 dark:hover:bg-brand-900"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              messages.map((message, index) => (
                <div key={`${message.role}-${index}`} className={`flex ${message.role === "user" ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[88%] whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                      message.role === "user"
                        ? "rounded-br-md bg-brand-600 text-white"
                        : "rounded-bl-md bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200"
                    }`}
                  >
                    {message.content}
                  </div>
                </div>
              ))
            )}
            {busy ? <p className="text-sm text-slate-400 animate-pulse-soft">{t(locale, "assistant.thinking")}</p> : null}
            <div ref={endRef} />
          </div>

          <form
            className="flex min-w-0 items-end gap-2 border-t border-slate-100 p-3 dark:border-slate-800"
            onSubmit={(event) => {
              event.preventDefault();
              void send(input);
            }}
          >
            <textarea
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={t(locale, "assistant.placeholder")}
              rows={1}
              maxLength={2000}
              disabled={busy}
              className="max-h-24 min-h-10 min-w-0 flex-1 resize-none rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm outline-none focus:border-brand-500 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              dir={isAr ? "rtl" : "ltr"}
            />
            <Button type="submit" size="sm" loading={busy} aria-label={t(locale, "assistant.send")}>
              {t(locale, "assistant.send")}
            </Button>
          </form>
          </section>
        </div>
      ) : null}

      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="ms-auto flex size-14 items-center justify-center rounded-2xl bg-brand-600 text-white shadow-lg shadow-brand-900/20 transition-transform hover:scale-105 hover:bg-brand-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600"
        aria-label={open ? t(locale, "aria.close") : t(locale, "assistant.open")}
        title={t(locale, "assistant.open")}
      >
        {open ? (
          <svg className="size-6" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        ) : (
          <>
            <span className="sm:hidden"><BornatDoctor locale={locale} compact /></span>
            <svg className="hidden size-6 sm:block" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M8 10h8M8 14h5M21 12a8.96 8.96 0 01-9 9 9 9 0 01-4.3-1L3 21l1.05-4.13A9 9 0 113 12a9 9 0 019-9c5 0 9 4 9 9z" />
            </svg>
          </>
        )}
      </button>
    </div>
  );
}
