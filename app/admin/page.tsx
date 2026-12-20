import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AppNav } from "@/components/nav";
import { Card } from "@/components/ui";
import { t } from "@/lib/i18n";
import { getAccessContext } from "@/lib/auth";
import { listAdminUsers } from "@/lib/db";
import type { Metadata } from "next";
import type { Locale } from "@/lib/types";

export async function generateMetadata(): Promise<Metadata> {
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? "en";
  return { title: t(locale, "admin.title") };
}

export default async function AdminPage() {
  const { user } = await getAccessContext();
  if (!user) redirect("/login");
  if (user.role !== "admin") redirect("/dashboard");
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? user.locale ?? "en";
  const stats = listAdminUsers();
  const roleLabel = (r: string) => (r === "admin" ? t(locale, "admin.roleAdmin") : t(locale, "admin.roleUser"));

  return (
    <div className="min-h-screen">
      <AppNav locale={locale} user={user} page="admin" />
      <main className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t(locale, "admin.title")}</h1>
        <p className="mt-1 text-slate-600 dark:text-slate-300">{t(locale, "admin.sub")}</p>

        <Card className="mt-6 overflow-hidden p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500 dark:border-slate-700 dark:text-slate-400">
                  <th className="px-4 py-3 font-medium">{t(locale, "admin.name")}</th>
                  <th className="px-4 py-3 font-medium">{t(locale, "admin.email")}</th>
                  <th className="px-4 py-3 font-medium">{t(locale, "admin.role")}</th>
                  <th className="px-4 py-3 font-medium">{t(locale, "admin.reports")}</th>
                  <th className="px-4 py-3 font-medium">{t(locale, "admin.files")}</th>
                  <th className="px-4 py-3 font-medium">{t(locale, "admin.tests")}</th>
                  <th className="px-4 py-3 font-medium">{t(locale, "admin.chat")}</th>
                  <th className="px-4 py-3 font-medium">{t(locale, "admin.created")}</th>
                  <th className="px-4 py-3" />
                </tr>
              </thead>
              <tbody>
                {stats.map((s) => (
                  <tr key={s.user.id} className="border-b border-slate-100 last:border-0 dark:border-slate-800">
                    <td className="px-4 py-3 font-medium text-slate-900 dark:text-white">{s.user.name}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{s.user.email}</td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block rounded-full px-2 py-0.5 text-xs font-medium ${
                          s.user.role === "admin"
                            ? "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-300"
                            : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                        }`}
                      >
                        {roleLabel(s.user.role)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{s.reports}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{s.files}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{s.tests}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">{s.chatMessages}</td>
                    <td className="px-4 py-3 text-slate-600 dark:text-slate-300">
                      {s.user.createdAt.slice(0, 10)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/admin/users/${s.user.id}`}
                        className="font-medium text-brand-700 underline-offset-2 hover:underline dark:text-brand-400"
                      >
                        {t(locale, "admin.open")}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      </main>
    </div>
  );
}
