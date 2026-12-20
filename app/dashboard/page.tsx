import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppNav } from "@/components/nav";
import { Badge, Button, Card, EmptyState } from "@/components/ui";
import { t, flatLabels } from "@/lib/i18n";
import { getSessionUser } from "@/lib/auth";
import { listReportsForUser, reportCounts, listTests } from "@/lib/db";
import type { Locale } from "@/lib/types";
import { DeleteReportButton } from "@/components/report-actions";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; sort?: string }>;
}) {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? user.locale ?? "en";
  const params = await searchParams;
  const q = params.q ?? "";
  const sort = params.sort === "oldest" ? "oldest" : "newest";

  const reports = listReportsForUser(user.id, { q: q || undefined, sort });
  const tracked = new Set<string>();
  let latest: { reportId: string; date: string } | null = null;
  for (const r of reports) {
    if (!latest) latest = { reportId: r.id, date: r.reportedAt ?? r.createdAt };
    for (const test of listTests(r.id)) {
      if (test.normalizedName) tracked.add(test.normalizedName);
    }
  }

  const deleteLabels = flatLabels(locale, ["dash.delete", "dash.deleteConfirm", "common.cancel"]);

  return (
    <div className="min-h-screen">
      <AppNav locale={locale} user={user} page="dashboard" />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">
              {t(locale, "dash.greeting")}, {user.name} 👋
            </h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t(locale, "dash.subtitle")}</p>
          </div>
          <Link href="/reports/new">
            <Button size="lg">+ {t(locale, "dash.newReport")}</Button>
          </Link>
        </div>

        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <Card className="p-5">
            <p className="text-sm text-slate-500 dark:text-slate-400">{t(locale, "dash.recent")}</p>
            <p className="mt-1 text-3xl font-bold ltr-num">{reports.length}</p>
          </Card>
          <Card className="p-5">
            <p className="text-sm text-slate-500 dark:text-slate-400">{t(locale, "dash.tracked")}</p>
            <p className="mt-1 text-3xl font-bold ltr-num">{tracked.size}</p>
          </Card>
          <Card className="p-5">
            <p className="text-sm text-slate-500 dark:text-slate-400">{t(locale, "dash.latest")}</p>
            <p className="mt-1 text-sm font-semibold">
              {latest ? new Date(latest.date).toLocaleDateString(locale === "ar" ? "ar" : "en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—"}
            </p>
          </Card>
        </div>

        <form className="mt-6 flex flex-wrap items-center gap-3" method="GET">
          <input
            name="q"
            defaultValue={q}
            placeholder={t(locale, "dash.search")}
            className="w-full max-w-sm rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
          />
          <select name="sort" defaultValue={sort} className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100">
            <option value="newest">{t(locale, "dash.sortNewest")}</option>
            <option value="oldest">{t(locale, "dash.sortOldest")}</option>
          </select>
          <Button variant="outline" size="sm" type="submit">
            {t(locale, "common.filter")}
          </Button>
        </form>

        <section className="mt-8">
          <h2 className="mb-4 text-lg font-semibold">{t(locale, "dash.recent")}</h2>
          {reports.length === 0 ? (
            <EmptyState
              icon={
                <svg className="size-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 16V4m0 0l-4 4m4-4l4 4" />
                  <path d="M4 16v3a2 2 0 002 2h12a2 2 0 002-2v-3" />
                </svg>
              }
              title={t(locale, "dash.empty.title")}
              subtitle={t(locale, "dash.empty.sub")}
              action={
                <Link href="/reports/new">
                  <Button>+ {t(locale, "dash.newReport")}</Button>
                </Link>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {reports.map((r) => {
                const counts = reportCounts(r.id);
                return (
                  <Card key={r.id} className="flex flex-col p-5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h3 className="truncate font-semibold">{r.title}</h3>
                        <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {r.labName ?? "—"} ·{" "}
                          {new Date(r.reportedAt ?? r.createdAt).toLocaleDateString(locale === "ar" ? "ar" : "en-GB", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </p>
                      </div>
                      {r.status === "processing" ? (
                        <Badge tone="info">{t(locale, "dash.processing")}</Badge>
                      ) : r.status === "failed" ? (
                        <Badge tone="danger">{t(locale, "common.error")}</Badge>
                      ) : r.status === "needs_review" ? (
                        <Badge tone="warning">{t(locale, "report.needsReview")}</Badge>
                      ) : null}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="ltr-num">
                        {counts.total} {t(locale, "dash.reportTests")}
                      </span>
                      {counts.above + counts.below > 0 ? (
                        <Badge tone={counts.above + counts.below > 0 ? "danger" : "neutral"}>
                          <span className="ltr-num">
                            {counts.above + counts.below} {t(locale, "dash.outside")}
                          </span>
                        </Badge>
                      ) : null}
                    </div>
                    <div className="mt-5 flex items-center gap-2">
                      <Link href={`/reports/${r.id}`} className="flex-1">
                        <Button size="sm" className="w-full">
                          {t(locale, "dash.open")}
                        </Button>
                      </Link>
                      <DeleteReportButton reportId={r.id} labels={deleteLabels} onDeleted={() => undefined} />
                    </div>
                  </Card>
                );
              })}
            </div>
          )}
        </section>
      </main>
    </div>
  );
}
