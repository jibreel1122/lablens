"use client";

import { useEffect, useRef, useState } from "react";
import { Button, Card } from "./ui";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

interface Msg {
  role: "user" | "assistant";
  content: string;
}

export function ChatPanel({
  reportId,
  locale,
  initialMessages,
}: {
  reportId: string;
  locale: Locale;
  initialMessages: Msg[];
}) {
  const [messages, setMessages] = useState<Msg[]>(initialMessages);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const isAr = locale === "ar";

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  async function send(text: string) {
    const message = text.trim();
    if (!message || busy) return;
    setMessages((m) => [...m, { role: "user", content: message }]);
    setInput("");
    setBusy(true);
    try {
      const res = await fetch(`/api/reports/${reportId}/chat`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message, locale }),
      });
      const data = (await res.json()) as { ok: boolean; reply?: string; errorKey?: string };
      setMessages((m) => [...m, { role: "assistant", content: data.ok && data.reply ? data.reply : t(locale, data.errorKey ?? "common.error") }]);
    } catch {
      setMessages((m) => [...m, { role: "assistant", content: t(locale, "err.aiDown") }]);
    }
    setBusy(false);
  }

  const chips = [
    t(locale, "report.chat.chip1"),
    t(locale, "report.chat.chip2"),
    t(locale, "report.chat.chip3"),
    t(locale, "report.chat.chip4"),
    t(locale, "report.chat.chip5"),
  ];

  return (
    <Card className="flex h-[min(520px,70dvh)] min-w-0 flex-col overflow-hidden">
      <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5 dark:border-slate-800">
        <svg className="size-5 text-brand-600" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M8 10h8M8 14h5M21 12a8.96 8.96 0 01-9 9 9 9 0 01-4.3-1L3 21l1.05-4.13A9 9 0 113 12a9 9 0 019-9c5 0 9 4 9 9z" />
        </svg>
        <h3 className="font-semibold">{t(locale, "report.chat.title")}</h3>
      </div>

      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-4 sm:p-5" aria-live="polite">
        {messages.length === 0 ? (
          <div className="flex flex-wrap gap-2">
            {chips.map((c) => (
              <button
                key={c}
                onClick={() => send(c)}
                className="rounded-full border border-brand-200 bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-800 transition-colors hover:bg-brand-100 dark:border-brand-900 dark:bg-brand-950 dark:text-brand-300 dark:hover:bg-brand-900"
              >
                {c}
              </button>
            ))}
          </div>
        ) : (
          messages.map((m, i) => (
            <div key={i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
              <div
                className={`max-w-[85%] whitespace-pre-wrap break-words [overflow-wrap:anywhere] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                  m.role === "user"
                    ? "rounded-br-md bg-brand-600 text-white"
                    : "rounded-bl-md bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-200"
                }`}
              >
                {m.content}
              </div>
            </div>
          ))
        )}
        {busy ? (
          <div className="flex justify-start">
            <div className="animate-pulse-soft rounded-2xl rounded-bl-md bg-slate-100 px-4 py-2.5 text-sm text-slate-400 dark:bg-slate-800">
              {t(locale, "report.chat.thinking")}
            </div>
          </div>
        ) : null}
        <div ref={endRef} />
      </div>

      <form
        className="flex min-w-0 items-center gap-2 border-t border-slate-100 p-3 dark:border-slate-800"
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
      >
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t(locale, "report.chat.placeholder")}
          className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          disabled={busy}
          dir={isAr ? "rtl" : "ltr"}
        />
        <Button type="submit" loading={busy} size="sm">
          {t(locale, "report.chat.send")}
        </Button>
      </form>
    </Card>
  );
}
