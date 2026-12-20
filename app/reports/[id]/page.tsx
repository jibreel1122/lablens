import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppNav } from "@/components/nav";
import { ChatPanel } from "@/components/chat-panel";
import { ReportResults } from "@/components/report-results";
import { DeleteReportButton, ExportButton } from "@/components/report-actions";
import { Badge, Button, Card } from "@/components/ui";
import {
  buildReportExplanation,
  buildTestCard,
  collectClinicianQuestions,
  type TestCardContent,
} from "@/lib/explain/engine";
import { flatLabels, t } from "@/lib/i18n";
import { getAccessContext } from "@/lib/auth";
import { getReportAccess, listChatMessages, listTests } from "@/lib/db";
import type { Locale } from "@/lib/types";

function fmtDate(iso: string | null, locale: Locale): string | null {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString(locale === "ar" ? "ar-EG" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export default async function ReportPage({ params }: { params: Promise<{ id: string }> }) {
  const { user, userId, guestId, isAdmin } = await getAccessContext();
  if (!user && !guestId) redirect("/login");
  const { id } = await params;
  const report = getReportAccess(id, { userId, guestId, isAdmin });
  if (!report) redirect(user ? "/dashboard" : "/");
  if (report.status === "queued" || report.status === "processing") redirect(`/reports/${id}/processing`);
  if (report.status === "needs_review") redirect(`/reports/${id}/review`);

  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? user?.locale ?? "en";

  const tests = listTests(id);
  const counts = { within: 0, above: 0, below: 0, unknown: 0 };
  for (const test of tests) {
    if (test.computedStatus in counts) counts[test.computedStatus as keyof typeof counts] += 1;
  }
  const totalOutside = counts.above + counts.below;

  const cards: TestCardContent[] = tests.map((test) => buildTestCard(test, user?.explanationMode ?? "simple", locale, tests));
  const explanation = buildReportExplanation(tests, locale);
  const questions = collectClinicianQuestions(tests, locale);
  const chatHistory = listChatMessages(id).map((m) => ({ role: m.role, content: m.content }));

  const exportData = {
    app: "LabLens",
    version: 1,
    exportedAt: new Date().toISOString(),
    report: {
      title: report.title,
      labName: report.labName,
      collectedAt: report.collectedAt,
      reportedAt: report.reportedAt,
      pages: report.pages,
    },
    summary: {
      within: counts.within,
      above: counts.above,
      below: counts.below,
      unknown: counts.unknown,
      overall: explanation.overallLine,
    },
    tests: cards.map((c) => ({
      name: c.test.rawName,
      normalized: c.test.normalizedName,
      result: c.test.resultRaw,
      unit: c.test.unit,
      range: c.test.rangeRaw,
      flag: c.test.reportFlag,
      status: c.test.computedStatus,
      whatIs: c.whatIs,
      affects: c.affects,
      questions: c.questions,
    })),
  };

  const labels = {
    ...flatLabels(locale, [
      "report.summary",
      "report.within",
      "report.above",
      "report.below",
      "report.unknown",
      "report.outsideLine",
      "report.noOutside",
      "report.reportSummary",
      "report.drQuestions",
      "report.edit",
      "report.export",
      "report.delete",
      "report.noResults",
      "common.cancel",
      "err.notFound",
    ]),
    ...flatLabels(locale, [
      "report.card.what",
      "report.card.result",
      "report.card.ref",
      "report.card.status",
      "report.card.affect",
      "report.card.related",
      "report.card.questions",
      "report.card.seeMore",
      "report.card.seeLess",
      "report.card.meaning",
      "report.card.nextSteps",
    ]),
    ...flatLabels(locale, ["status.within", "status.above", "status.below", "status.unknown"]),
    ...flatLabels(locale, ["report.filterAll", "report.filterOutside", "report.filterWithin", "report.filterNeeds"]),
    ...flatLabels(locale, ["aria.filters"]),
    deleteConfirm: t(locale, "dash.deleteConfirm"),
    cardResult: t(locale, "report.card.result"),
    cardRef: t(locale, "report.card.ref"),
    cardStatus: t(locale, "report.card.status"),
  };

  if (report.status === "failed" || tests.length === 0) {
    return (
      <div className="min-h-screen">
        <AppNav locale={locale} user={user} page="report" />
        <main className="mx-auto max-w-2xl px-4 py-16">
          <Card className="p-8 text-center">
            <h1 className="text-xl font-semibold">{t(locale, "err.noData")}</h1>
            <div className="mt-6 flex justify-center gap-2">
              <Link href={`/reports/${id}/review`}>
                <Button variant="outline">{t(locale, "review.title")}</Button>
              </Link>
              <Link href="/reports/new">
                <Button>{t(locale, "upload.process")}</Button>
              </Link>
            </div>
          </Card>
        </main>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <AppNav locale={locale} user={user} page="report" />
      <main className="mx-auto max-w-6xl px-4 py-8">
        <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">{t(locale, "report.title")}</h1>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
              {report.title}
              {report.labName ? <span className="ltr-num"> — {report.labName}</span> : null}
            </p>
            <p className="mt-0.5 text-xs text-slate-400 ltr-num">
              {fmtDate(report.collectedAt, locale) ? ` ${fmtDate(report.collectedAt, locale)}` : ""}
              {fmtDate(report.reportedAt, locale) ? ` · ${fmtDate(report.reportedAt, locale)}` : ""}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Link href={`/reports/${id}/review`}>
              <Button variant="outline" size="sm">
                {t(locale, "report.edit")}
              </Button>
            </Link>
            <Link href={`/reports/${id}/trends`}>
              <Button variant="outline" size="sm">
                {t(locale, "trends.title")}
              </Button>
            </Link>
            <ExportButton data={exportData} label={t(locale, "report.export")} />
            <DeleteReportButton reportId={id} labels={{ delete: t(locale, "report.delete"), deleteConfirm: t(locale, "dash.deleteConfirm") }} />
          </div>
        </div>

        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <div className="min-w-0 space-y-6">
            <Card className="p-5">
              <div className="mb-4 flex flex-wrap items-center gap-2">
                <h2 className="font-semibold">{t(locale, "report.summary")}</h2>
                <span className="ms-auto flex gap-2">
                  <Badge tone="success">{t(locale, "report.within")} {counts.within}</Badge>
                  <Badge tone="danger">{t(locale, "report.above")} {counts.above}</Badge>
                  <Badge tone="warning">{t(locale, "report.below")} {counts.below}</Badge>
                  <Badge tone="neutral">{t(locale, "report.unknown")} {counts.unknown}</Badge>
                </span>
              </div>
              <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                {totalOutside > 0
                  ? `${totalOutside} ${t(locale, "report.outsideLine")}`
                  : t(locale, "report.noOutside")}
              </p>
              <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-400">{explanation.overallLine}</p>
            </Card>

            {explanation.sections.length > 0 ? (
              <Card className="p-5">
                <h2 className="mb-3 font-semibold">{t(locale, "report.reportSummary")}</h2>
                <ul className="space-y-2 text-sm leading-relaxed text-slate-600 dark:text-slate-400">
                  {explanation.sections.map((s) => (
                    <li key={s.category} className="flex gap-2">
                      <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-500" />
                      <span>{s.line}</span>
                    </li>
                  ))}
                </ul>
                {explanation.notes.map((n) => (
                  <p key={n} className="mt-2 text-xs text-slate-400">{n}</p>
                ))}
              </Card>
            ) : null}

            <ReportResults cards={cards} labels={labels} />

            {questions.length > 0 ? (
              <Card className="p-5">
                <h2 className="mb-3 font-semibold">{t(locale, "report.drQuestions")}</h2>
                <ul className="space-y-2">
                  {questions.map((q) => (
                    <li key={q} className="flex gap-2 text-sm text-slate-700 dark:text-slate-300">
                      <span className="text-brand-600">•</span>
                      <span>{q}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            ) : null}
          </div>

          <div className="space-y-6">
            <ChatPanel reportId={id} locale={locale} initialMessages={chatHistory} />
            <Card className="border-amber-200 bg-amber-50/60 p-4 dark:border-amber-900 dark:bg-amber-950/30">
              <p className="text-xs leading-relaxed text-amber-900 dark:text-amber-200">{t(locale, "disclaimer.short")}</p>
              <Link href="/safety" className="mt-2 inline-block text-xs font-medium text-amber-800 underline-offset-2 hover:underline dark:text-amber-300">
                {t(locale, "footer.disclaimer")}
              </Link>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
}
