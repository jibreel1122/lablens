import Link from "next/link";
import { cookies } from "next/headers";
import { dirFor, t } from "@/lib/i18n";
import type { Locale, Theme, User } from "@/lib/types";
import { LocaleSwitcher, SignOutButton, ThemeToggle } from "./prefs";
import { Button } from "./ui";

export function Logo() {
  return (
    <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight text-slate-900 dark:text-white">
      <span className="flex size-8 items-center justify-center rounded-xl bg-brand-600 text-white shadow-sm">
        <svg className="size-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M3 3v18h18" />
          <path d="M7 14l3-3 3 3 5-6" />
        </svg>
      </span>
      <span>LabLens</span>
    </Link>
  );
}

export async function AppNav({
  locale,
  user,
  page,
}: {
  locale: Locale;
  user: User | null;
  page?: "dashboard" | "new" | "settings" | "report" | "admin";
}) {
  const store = await cookies();
  const theme = (store.get("ll_theme")?.value as Theme | undefined) ?? "light";
  const items = [
    { key: "dashboard" as const, href: "/dashboard", label: t(locale, "nav.dashboard") },
    { key: "new" as const, href: "/reports/new", label: t(locale, "nav.newReport") },
    { key: "settings" as const, href: "/settings", label: t(locale, "nav.settings") },
    ...(user?.role === "admin"
      ? [{ key: "admin" as const, href: "/admin", label: t(locale, "nav.admin") }]
      : []),
  ];
  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/70 bg-white/80 backdrop-blur dark:border-slate-800 dark:bg-slate-950/80">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4">
        <div className="flex items-center gap-4">
          <Logo />
          {user ? (
            <nav className="hidden items-center gap-1 sm:flex" aria-label={t(locale, "aria.menu")}>
              {items.map((it) => (
                <Link
                  key={it.key}
                  href={it.href}
                  className={`rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    page === it.key
                      ? "bg-brand-50 text-brand-800 dark:bg-brand-950 dark:text-brand-300"
                      : "text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                  }`}
                >
                  {it.label}
                </Link>
              ))}
            </nav>
          ) : null}
        </div>
        <div className="flex items-center gap-1" dir={dirFor(locale)}>
          <LocaleSwitcher current={locale} labels={{ en: "English", ar: "العربية" }} />
          <ThemeToggle
            theme={theme}
            darkLabel={t(locale, "settings.dark")}
            lightLabel={t(locale, "settings.light")}
          />
          {user ? (
            <div className="hidden items-center gap-2 sm:flex">
              <span className="max-w-40 truncate text-sm text-slate-600 dark:text-slate-300">{user.name}</span>
              <SignOutButton label={t(locale, "nav.signOut")} />
            </div>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  {t(locale, "nav.signIn")}
                </Button>
              </Link>
              <Link href="/signup">
                <Button size="sm">{t(locale, "nav.signUp")}</Button>
              </Link>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
