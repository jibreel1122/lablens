"use client";

import { useEffect, useState } from "react";
import { Button } from "./ui";

async function setCookie(name: string, value: string) {
  await fetch("/api/prefs", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ [name]: value }),
  });
  window.location.reload();
}

export function LocaleSwitcher({ current, labels }: { current: string; labels: { en: string; ar: string } }) {
  const isAr = current === "ar";
  return (
    <button
      onClick={() => setCookie("ll_locale", isAr ? "en" : "ar")}
      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
      title={isAr ? labels.en : labels.ar}
    >
      <svg className="size-4" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M4.083 9h1.946c.088-1.478.488-2.88 1.104-4.07A9.51 9.51 0 004.083 9zm.538 2a9.51 9.51 0 003.05 5.07A13.284 13.284 0 016.571 11H4.621zm2.62-2h2.043c.06-1.39.31-2.68.696-3.82A11.036 11.036 0 007.24 9zm2.043 2H7.24c.34 1.43.82 2.72 1.38 3.82.386-1.14.636-2.43.696-3.82zm1.735-2h2.043a13.287 13.287 0 00-1.947-5.07A9.51 9.51 0 0010.999 9zm2.043 2c-.062 1.39-.313 2.68-.698 3.82.56-1.1 1.04-2.39 1.38-3.82h-.682zm2.854-2h1.946a9.51 9.51 0 00-3.05-5.07c.616 1.19 1.016 2.592 1.104 4.07zm0 2h-1.946a13.288 13.288 0 01-1.948 5.07A9.51 9.51 0 0015.896 11zm-11.78 0h-1.05A9.51 9.51 0 004.105 6.93c-.524 1.04-.875 2.24-.964 3.44h-.01A9.51 9.51 0 002.416 11h1.701z" clipRule="evenodd" />
      </svg>
      <span>{isAr ? "English" : "العربية"}</span>
    </button>
  );
}

export function ThemeToggle({ theme, darkLabel, lightLabel }: { theme: string; darkLabel: string; lightLabel: string }) {
  const [isDark, setIsDark] = useState(theme === "dark");
  useEffect(() => {
    setIsDark(theme === "dark");
  }, [theme]);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
  }, [isDark]);
  return (
    <button
      onClick={() => {
        const next = !isDark;
        setIsDark(next);
        void setCookie("ll_theme", next ? "dark" : "light");
      }}
      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
      title={isDark ? lightLabel : darkLabel}
      aria-label={isDark ? lightLabel : darkLabel}
    >
      {isDark ? (
        <svg className="size-4" viewBox="0 0 20 20" fill="currentColor"><path d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 003.5 14h13a1 1 0 00.707-1.707L17 11.586V8a6 6 0 00-6-6zm2.5 14.5a2.5 2.5 0 01-5 0h5z" /></svg>
      ) : (
        <svg className="size-4" viewBox="0 0 20 20" fill="currentColor"><path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" /></svg>
      )}
    </button>
  );
}

export function SignOutButton({ label }: { label: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="ghost"
      size="sm"
      loading={busy}
      onClick={async () => {
        setBusy(true);
        await fetch("/api/auth/logout", { method: "POST" });
        window.location.href = "/";
      }}
    >
      {label}
    </Button>
  );
}

export function DeleteAccountButton({ label, confirmText }: { label: string; confirmText: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="danger"
      loading={busy}
      onClick={async () => {
        if (!window.confirm(confirmText)) return;
        setBusy(true);
        await fetch("/api/account", { method: "DELETE" });
        window.location.href = "/";
      }}
    >
      {label}
    </Button>
  );
}

export function DeleteAllReportsButton({ label, confirmText }: { label: string; confirmText: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      variant="danger"
      loading={busy}
      onClick={async () => {
        if (!window.confirm(confirmText)) return;
        setBusy(true);
        const res = await fetch("/api/account", { method: "POST", body: JSON.stringify({ action: "delete_all_reports" }) });
        if (res.ok) window.location.reload();
      }}
    >
      {label}
    </Button>
  );
}
