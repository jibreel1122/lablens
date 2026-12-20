import { cookies } from "next/headers";
import { AppNav } from "@/components/nav";
import { Footer } from "@/components/footer";
import { t } from "@/lib/i18n";
import { getSessionUser } from "@/lib/auth";
import type { Locale } from "@/lib/types";

export default async function TermsPage() {
  const user = await getSessionUser();
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? user?.locale ?? "en";
  const blocks = ["terms.educational", "terms.emergency", "terms.accuracy"];
  return (
    <div className="min-h-screen">
      <AppNav locale={locale} user={user} />
      <main className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-2xl font-bold">{t(locale, "terms.title")}</h1>
        <div className="mt-6 space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {blocks.map((k) => (
            <p key={k}>{t(locale, k)}</p>
          ))}
        </div>
      </main>
      <Footer locale={locale} />
    </div>
  );
}
