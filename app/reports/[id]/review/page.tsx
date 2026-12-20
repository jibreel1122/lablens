import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppNav } from "@/components/nav";
import { ReviewTable } from "@/components/review-table";
import { Badge, Button } from "@/components/ui";
import { t, flatLabels } from "@/lib/i18n";
import { getAccessContext } from "@/lib/auth";
import { getReportAccess, listReportFiles, listTests, reportCounts } from "@/lib/db";
import type { Locale } from "@/lib/types";

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { user, userId, guestId, isAdmin } = await getAccessContext();
  if (!user && !guestId) redirect("/login");
  const { id } = await params;
  const report = getReportAccess(id, { userId, guestId, isAdmin });
  if (!report) redirect(user ? "/dashboard" : "/");
  if (report.status === "confirmed") redirect(`/reports/${id}`);
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? user?.locale ?? "en";

  const tests = listTests(id);
  const files = listReportFiles(id);
  const counts = reportCounts(id);
  const hasNeedsReview = counts.needsReview > 0;

  const labels = flatLabels(locale, [
    "review.test",
    "review.result",
    "review.unit",
    "review.range",
    "review.check",
    "review.removeRow",
    "review.addTest",
    "review.addName",
    "review.addRange",
    "review.cancel",
    "review.confirm",
    "review.confirmCheck",
    "review.mustConfirm",
    "review.saved",
    "review.docPreview",
    "review.highConf",
    "review.medConf",
    "review.lowConf",
    "common.error",
    "report.needsReview",
    "upload.addPage",
  ]);

  return (
    <div className="min-h-screen">
      <AppNav locale={locale} user={user} page="report" />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{t(locale, "review.title")}</h1>
            <p className="mt-1 max-w-2xl text-sm text-slate-500 dark:text-slate-400">{t(locale, "review.sub")}</p>
          </div>
          <div className="flex items-center gap-2">
            {tests.length === 0 ? <Badge tone="warning">{t(locale, "err.noData")}</Badge> : null}
            <Link href={`/reports/${id}/processing`}>
              <Button variant="outline" size="sm">
                {t(locale, "upload.addPage")}
              </Button>
            </Link>
          </div>
        </div>

        {tests.length === 0 ? (
          <div className="rounded-2xl border border-slate-200 p-8 text-center dark:border-slate-700">
            <p className="text-sm text-slate-500 dark:text-slate-400">{t(locale, "err.noData")}</p>
            <p className="mt-2 text-sm text-slate-500 dark:text-slate-400">{t(locale, "review.addTest")}</p>
          </div>
        ) : null}

        <ReviewTable
          reportId={id}
          tests={tests}
          files={files}
          locale={locale}
          labels={labels}
          hasNeedsReview={hasNeedsReview}
        />
      </main>
    </div>
  );
}
