import { cookies } from "next/headers";
import { AppNav } from "@/components/nav";
import { DemoUploader } from "@/components/demo-uploader";
import { Card } from "@/components/ui";
import { t } from "@/lib/i18n";
import { getAccessContext } from "@/lib/auth";
import type { Metadata } from "next";
import type { Locale } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? "en";
  return { title: t(locale, "demo.title") };
}

export default async function DemoPage() {
  const { user } = await getAccessContext();
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? user?.locale ?? "en";
  return (
    <div className="min-h-screen">
      <AppNav locale={locale} user={user} />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t(locale, "demo.title")}</h1>
        <p className="mt-2 text-slate-600 dark:text-slate-300">{t(locale, "demo.sub")}</p>
        <Card className="mt-6 overflow-hidden p-0">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/sample-report-en.png"
            alt=""
            className="w-full"
          />
        </Card>
        <div className="mt-6">
          <DemoUploader locale={locale} imageUrl="/sample-report-en.png" />
        </div>
      </main>
    </div>
  );
}
