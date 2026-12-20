import Link from "next/link";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";

export function Footer({ locale }: { locale: Locale }) {
  return (
    <footer className="border-t border-slate-200 py-10 dark:border-slate-800">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-6 px-4 sm:flex-row">
        <div className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
          <span className="flex size-6 items-center justify-center rounded-lg bg-brand-600 text-white">
            <svg className="size-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M3 3v18h18" />
              <path d="M7 14l3-3 3 3 5-6" />
            </svg>
          </span>
          LabLens
        </div>
        <nav className="flex flex-wrap items-center justify-center gap-5 text-sm text-slate-500 dark:text-slate-400">
          <Link href="/privacy" className="hover:text-brand-700 dark:hover:text-brand-400">{t(locale, "footer.privacy")}</Link>
          <Link href="/terms" className="hover:text-brand-700 dark:hover:text-brand-400">{t(locale, "footer.terms")}</Link>
          <Link href="/safety" className="hover:text-brand-700 dark:hover:text-brand-400">{t(locale, "footer.disclaimer")}</Link>
        </nav>
      </div>
      <p className="mx-auto mt-6 max-w-6xl px-4 text-center text-xs text-slate-400 dark:text-slate-500">
        {t(locale, "disclaimer.short")}
      </p>
    </footer>
  );
}
