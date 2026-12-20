import { cookies } from "next/headers";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { AppNav } from "@/components/nav";
import { Card } from "@/components/ui";
import { t } from "@/lib/i18n";
import { getAccessContext } from "@/lib/auth";
import {
  findUserById,
  listChatMessages,
  listReportFiles,
  listReportsByUser,
  listTests,
} from "@/lib/db";
import type { Metadata } from "next";
import type { Locale } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? "en";
  return { title: t(locale, "admin.title") };
}

export default async function AdminUserPage({ params }: { params: Promise<{ userId: string }> }) {
  const { user } = await getAccessContext();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");
  const { userId } = await params;
  const target = findUserById(userId);
  if (!target) notFound();
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? user.locale ?? "en";
  const roleLabel = (r: string) => (r === "admin" ? t(locale, "admin.roleAdmin") : t(locale, "admin.roleUser"));
  const statusLabel = (s: string) =>
    s === "queued"
      ? t(locale, "admin.statusQueued")
      : s === "processing"
        ? t(locale, "admin.statusProcessing")
        : s === "needs_review"
          ? t(locale, "admin.statusNeedsReview")
          : s === "confirmed"
            ? t(locale, "admin.statusConfirmed")
            : t(locale, "admin.statusFailed");
  const chatRoleLabel = (r: string) => (r === "user" ? t(locale, "admin.roleUser") : t(locale, "admin.roleAssistant"));
  const reports = listReportsByUser(userId);

  return (
    <div className="min-h-screen">
      <AppNav locale={locale} user={user} page="admin" />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <Link
          href="/admin"
          className="text-sm font-medium text-brand-700 underline-offset-2 hover:underline dark:text-brand-400"
        >
          {t(locale, "admin.back")}
        </Link>
        <div className="mt-4">
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{target.name}</h1>
          <p className="mt-1 text-slate-600 dark:text-slate-300">
            {target.email} · {t(locale, "admin.role")}: {roleLabel(target.role)} ·{" "}
            {t(locale, "admin.created")}: {target.createdAt.slice(0, 10)}
          </p>
        </div>

        {!reports.length ? (
          <Card className="mt-6 p-6 text-sm text-slate-600 dark:text-slate-300">
            {t(locale, "admin.noReports")}
          </Card>
        ) : (
          <div className="mt-6 space-y-4">
            {reports.map((r) => {
              const files = listReportFiles(r.id);
              const tests = listTests(r.id);
              const chat = listChatMessages(r.id);
              return (
                <Card key={r.id} className="p-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-semibold text-slate-900 dark:text-white">{r.title}</h3>
                      <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                        {t(locale, "admin.date")}: {r.createdAt.slice(0, 10)} ·{" "}
                        {t(locale, "admin.status")}: {statusLabel(r.status)}
                      </p>
                    </div>
                    <Link
                      href={`/reports/${r.id}`}
                      className="rounded-xl bg-brand-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-700"
                    >
                      {t(locale, "admin.viewReport")}
                    </Link>
                  </div>
                  <div className="mt-4 grid gap-4 sm:grid-cols-3">
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {t(locale, "admin.documents")} ({files.length})
                      </h4>
                      <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                        {files.length ? (
                          files.slice(0, 6).map((f) => (
                            <li key={f.id}>
                              <Link
                                href={`/reports/${r.id}/files/${f.id}`}
                                className="underline-offset-2 hover:underline"
                              >
                                {f.filename}
                              </Link>
                            </li>
                          ))
                        ) : (
                          <li>{t(locale, "admin.noFiles")}</li>
                        )}
                      </ul>
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {t(locale, "admin.extracted")} ({tests.length})
                      </h4>
                      <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                        {tests.slice(0, 8).map((test) => (
                          <li key={test.id}>
                            {test.rawName}: {test.resultRaw}
                            {test.unit ? ` ${test.unit}` : ""}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                        {t(locale, "admin.chat")} ({chat.length})
                      </h4>
                      <ul className="mt-1.5 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                        {chat.slice(0, 5).map((c) => (
                          <li key={c.id}>
                            <span className={c.role === "user" ? "font-medium" : "text-brand-700 dark:text-brand-400"}>
                              {chatRoleLabel(c.role)}:
                            </span>{" "}
                            {c.content.slice(0, 120)}
                            {c.content.length > 120 ? "…" : ""}
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </Card>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
