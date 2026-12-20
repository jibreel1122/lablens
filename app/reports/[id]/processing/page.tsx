import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { AppNav } from "@/components/nav";
import { ProcessingClient } from "@/components/processing";
import { getAccessContext } from "@/lib/auth";
import { getReportAccess } from "@/lib/db";
import type { Locale } from "@/lib/types";

export default async function ProcessingPage({ params }: { params: Promise<{ id: string }> }) {
  const { user, userId, guestId, isAdmin } = await getAccessContext();
  if (!user && !guestId) redirect("/login");
  const { id } = await params;
  const report = getReportAccess(id, { userId, guestId, isAdmin });
  if (!report) redirect(user ? "/dashboard" : "/");
  if (report.status === "needs_review") redirect(`/reports/${id}/review`);
  if (report.status === "confirmed") redirect(`/reports/${id}`);
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? user?.locale ?? "en";
  return (
    <div className="min-h-screen">
      <AppNav locale={locale} user={user} />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <ProcessingClient reportId={id} locale={locale} />
      </main>
    </div>
  );
}
