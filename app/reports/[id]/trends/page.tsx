import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppNav } from "@/components/nav";
import { TrendChart } from "@/components/trend-chart";
import { EmptyState } from "@/components/ui";
import { t } from "@/lib/i18n";
import { getAccessContext } from "@/lib/auth";
import { getReportAccess, listReportsForOwner, listTests } from "@/lib/db";
import { buildTrends } from "@/lib/trends";
import type { Locale } from "@/lib/types";

export default async function TrendsPage({ params }: { params: Promise<{ id: string }> }) {
  const { user, userId, guestId, isAdmin } = await getAccessContext();
  if (!user && !guestId) redirect("/login");
  const { id } = await params;
  const current = getReportAccess(id, { userId, guestId, isAdmin });
  if (!current) redirect(user ? "/dashboard" : "/");

  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? user?.locale ?? "en";

  const currentTests = listTests(id);
  const owner: { userId: string | null; guestId: string | null } = isAdmin && userId !== current.userId
    ? { userId: current.userId, guestId: current.guestId }
    : { userId, guestId };
  const history = listReportsForOwner(owner, { sort: "newest" })
    .filter((r) => r.status === "confirmed")
    .slice(0, 12)
    .map((r) => ({ report: r, tests: listTests(r.id) }));

  const trends = buildTrends(current, currentTests, history, locale);
  const trendLabels = {
    trendNote: t(locale, "trends.note"),
    disclaimerShort: t(locale, "disclaimer.short"),
    "aria.trendChart": t(locale, "aria.trendChart"),
  };

  return (
    <div className="min-h-screen">
      <AppNav locale={locale} user={user} page="report" />
      <main className="mx-auto max-w-4xl px-4 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{t(locale, "trends.title")}</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t(locale, "trends.sub")}</p>
          </div>
          <Link href={`/reports/${id}`} className="text-sm font-medium text-brand-700 hover:underline dark:text-brand-400">
            {t(locale, "common.back")} — {current.title}
          </Link>
        </div>

        {trends.length === 0 ? (
          <EmptyState
            icon={
              <svg className="size-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M3 3v18h18" />
                <path d="M7 14l3-3 3 3 5-6" />
              </svg>
            }
            title={t(locale, "trends.title")}
            subtitle={t(locale, "trends.noMatch")}
          />
        ) : (
          <div className="space-y-6">
            <p className="text-xs text-slate-400">{t(locale, "trends.periods")}</p>
            {trends.map((trend) => (
              <section key={trend.analyteId}>
                <h2 className="mb-2 text-lg font-semibold ltr-num">{trend.label}</h2>
                <TrendChart
                  points={trend.points}
                  unit={trend.points[trend.points.length - 1]?.unit ?? null}
                  directionNote={trend.directionNote}
                  labels={trendLabels}
                  locale={locale}
                />
              </section>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
