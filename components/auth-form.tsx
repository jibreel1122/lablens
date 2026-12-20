"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Field, Input } from "./ui";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

export function AuthForm({
  mode,
  locale,
}: {
  mode: "login" | "signup";
  locale: Locale;
}) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isSignup = mode === "signup";

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (isSignup && !name.trim()) {
      setError(t(locale, "auth.nameRequired"));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError(t(locale, "auth.badEmail"));
      return;
    }
    if (isSignup && password.length < 8) {
      setError(t(locale, "auth.weak"));
      return;
    }
    setBusy(true);
    try {
      const res = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email, password, name }),
      });
      const data = (await res.json()) as { ok: boolean; error?: string };
      if (!res.ok || !data.ok) {
        const map: Record<string, string> = {
          "invalid credentials": t(locale, "auth.invalid"),
          "email exists": t(locale, "auth.exists"),
          "weak password": t(locale, "auth.weak"),
          "bad email": t(locale, "auth.badEmail"),
          "rate limited": t(locale, "err.tooMany"),
        };
        setError(map[data.error ?? ""] ?? data.error ?? t(locale, "common.error"));
        setBusy(false);
        return;
      }
      router.push("/dashboard");
      router.refresh();
    } catch {
      setError(t(locale, "common.error"));
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {isSignup ? (
        <Field label={t(locale, "auth.name")} htmlFor="name">
          <Input id="name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" dir="auto" />
        </Field>
      ) : null}
      <Field label={t(locale, "auth.email")} htmlFor="email">
        <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" dir="ltr" required />
      </Field>
      <Field label={t(locale, "auth.password")} htmlFor="password">
        <Input id="password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={isSignup ? "new-password" : "current-password"} required />
      </Field>
      {error ? (
        <p role="alert" className="rounded-xl bg-rose-50 px-4 py-2.5 text-sm text-rose-700 dark:bg-rose-950 dark:text-rose-300">
          {error}
        </p>
      ) : null}
      <Button type="submit" size="lg" className="w-full" loading={busy}>
        {busy ? (isSignup ? t(locale, "auth.signingUp") : t(locale, "auth.signingIn")) : isSignup ? t(locale, "nav.signUp") : t(locale, "nav.signIn")}
      </Button>
    </form>
  );
}
