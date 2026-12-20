import { cookies } from "next/headers";
import { AppNav } from "@/components/nav";
import { Uploader } from "@/components/uploader";
import { t, flatLabels } from "@/lib/i18n";
import { getAccessContext } from "@/lib/auth";
import type { Locale } from "@/lib/types";

export default async function NewReportPage() {
  const { user } = await getAccessContext();
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? user?.locale ?? "en";

  const labels = flatLabels(locale, [
    "upload.badType",
    "upload.tooBig",
    "upload.empty",
    "upload.camera",
    "upload.gallery",
    "upload.pdf",
    "upload.drop",
    "upload.browse",
    "upload.images",
    "upload.rotate",
    "upload.remove",
    "upload.process",
    "upload.tips.title",
    "upload.tips.1",
    "upload.tips.2",
    "upload.tips.3",
    "upload.tips.4",
    "err.noFiles",
    "err.emptyFile",
    "err.tooManyPages",
    "err.corruptImage",
    "common.error",
    "err.session",
    "err.tooMany",
  ]);
  // camelCase keys used by the component
  labels.tipsTitle = labels["upload.tips.title"];
  labels.tips1 = labels["upload.tips.1"];
  labels.tips2 = labels["upload.tips.2"];
  labels.tips3 = labels["upload.tips.3"];
  labels.tips4 = labels["upload.tips.4"];

  return (
    <div className="min-h-screen">
      <AppNav locale={locale} user={user} page="new" />
      <main className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="text-2xl font-bold">{t(locale, "upload.title")}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t(locale, "upload.sub")}</p>
        <div className="mt-6">
          <Uploader locale={locale} labels={labels} />
        </div>
      </main>
    </div>
  );
}
