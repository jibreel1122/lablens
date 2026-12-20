import { cookies } from "next/headers";
import { AppNav } from "@/components/nav";
import { Footer } from "@/components/footer";
import { t } from "@/lib/i18n";
import { getSessionUser } from "@/lib/auth";
import type { Locale } from "@/lib/types";

export default async function PrivacyPage() {
  const user = await getSessionUser();
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? user?.locale ?? "en";
  const blocks: Array<{ key: string; bodyKey: string }> = [
    { key: "privacy.intro", bodyKey: "privacy.intro" },
    { key: "privacy.what", bodyKey: "privacy.what" },
    { key: "privacy.ai", bodyKey: "privacy.ai" },
    { key: "privacy.retention", bodyKey: "privacy.retention" },
    { key: "privacy.logs", bodyKey: "privacy.logs" },
    { key: "privacy.sales", bodyKey: "privacy.sales" },
  ];
  return (
    <div className="min-h-screen">
      <AppNav locale={locale} user={user} />
      <main className="mx-auto max-w-3xl px-4 py-12">
        <h1 className="text-2xl font-bold">{t(locale, "privacy.title")}</h1>
        <div className="mt-6 space-y-4 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
          {blocks.map((b) => (
            <p key={b.key}>{t(locale, b.bodyKey)}</p>
          ))}
        </div>
      </main>
      <Footer locale={locale} />
    </div>
  );
}
