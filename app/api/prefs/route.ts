import { NextRequest, NextResponse } from "next/server";
import { isSameOrigin, jsonError } from "@/lib/security";
import { getSessionUser } from "@/lib/auth";
import { updateUser } from "@/lib/db";
import type { ExplanationMode, Locale, Theme } from "@/lib/types";

const COOKIE_TTL = 60 * 60 * 24 * 365 * 2; // 2 years

export async function POST(req: NextRequest) {
  if (!(await isSameOrigin(req.headers.get("origin")))) return jsonError("bad origin", 403);
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return jsonError("bad request", 400);
  }
  const b = (body ?? {}) as Record<string, unknown>;
  const res = NextResponse.json({ ok: true });

  if (typeof b.ll_locale === "string" && (b.ll_locale === "en" || b.ll_locale === "ar")) {
    res.cookies.set("ll_locale", b.ll_locale, { path: "/", maxAge: COOKIE_TTL, sameSite: "lax" });
  }
  if (typeof b.ll_theme === "string" && (b.ll_theme === "light" || b.ll_theme === "dark")) {
    res.cookies.set("ll_theme", b.ll_theme, { path: "/", maxAge: COOKIE_TTL, sameSite: "lax" });
  }
  if (typeof b.ll_mode === "string" && ["simple", "detailed", "technical"].includes(b.ll_mode)) {
    res.cookies.set("ll_mode", b.ll_mode, { path: "/", maxAge: COOKIE_TTL, sameSite: "lax" });
  }

  // Persist prefs to the account when signed in.
  const user = await getSessionUser();
  if (user) {
    const patch: Partial<{ name: string; locale: Locale; theme: Theme; explanationMode: ExplanationMode }> = {};
    if (typeof b.name === "string" && b.name.trim()) patch.name = b.name.trim();
    if (typeof b.ll_locale === "string" && (b.ll_locale === "en" || b.ll_locale === "ar")) patch.locale = b.ll_locale as Locale;
    if (typeof b.ll_theme === "string" && (b.ll_theme === "light" || b.ll_theme === "dark")) patch.theme = b.ll_theme as Theme;
    if (typeof b.ll_mode === "string" && ["simple", "detailed", "technical"].includes(b.ll_mode)) patch.explanationMode = b.ll_mode as ExplanationMode;
    updateUser(user.id, patch);
  }
  return res;
}
