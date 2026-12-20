import { cookies } from "next/headers";
import Link from "next/link";
import { AppNav } from "@/components/nav";
import { Footer } from "@/components/footer";
import { Badge, Button, Card } from "@/components/ui";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { getSessionUser } from "@/lib/auth";

function HeroPreview({ locale }: { locale: Locale }) {
  const rows = [
    { name: "Hemoglobin", value: "13.2", unit: "g/dL", range: "13.0–17.0", status: "within" as const },
    { name: "Hematocrit", value: "38.1", unit: "%", range: "40.0–50.0", status: "below" as const },
    { name: "Vitamin D", value: "18", unit: "ng/mL", range: "30–100", status: "below" as const },
  ];
  const tone = { within: "bg-emerald-100 text-emerald-800", below: "bg-amber-100 text-amber-800" } as const;
  return (
    <div className="relative mx-auto w-full max-w-md rounded-3xl border border-slate-200 bg-white p-6 shadow-xl shadow-slate-900/5 dark:border-slate-800 dark:bg-slate-900">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <p className="text-sm font-semibold">{t(locale, "landing.previewTitle")}</p>
          <p className="text-xs text-slate-500">{t(locale, "landing.previewLab")}</p>
        </div>
        <Badge tone="brand">{t(locale, "landing.previewCount", { n: 3 })}</Badge>
      </div>
      <div className="space-y-2.5">
        {rows.map((r) => (
          <div key={r.name} className="flex items-center justify-between rounded-xl bg-slate-50 px-4 py-3 dark:bg-slate-800/60">
            <div>
              <p className="text-sm font-medium">{r.name}</p>
              <p className="text-xs text-slate-500 ltr-num">{r.range}</p>
            </div>
            <div className="text-end">
              <p className="font-mono text-sm font-semibold ltr-num">
                {r.value} <span className="text-xs font-normal text-slate-500">{r.unit}</span>
              </p>
              <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-medium ${tone[r.status]}`}>
                {r.status === "within" ? t(locale, "landing.previewWithin") : t(locale, "landing.previewBelow")}
              </span>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-xl border border-brand-200 bg-brand-50 p-3 text-xs text-brand-900 dark:border-brand-900 dark:bg-brand-950 dark:text-brand-200">
        {t(locale, "landing.previewNote")}
      </div>
    </div>
  );
}

function FaqItem({ q, a }: { q: string; a: string }) {
  return (
    <details className="group rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 font-medium">
        {q}
        <svg className="size-4 shrink-0 text-slate-400 transition-transform group-open:rotate-180" viewBox="0 0 20 20" fill="currentColor">
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 11.17l3.71-3.94a.75.75 0 111.08 1.04l-4.25 4.5a.75.75 0 01-1.08 0l-4.25-4.5a.75.75 0 01.02-1.06z" clipRule="evenodd" />
        </svg>
      </summary>
      <p className="mt-3 text-sm leading-relaxed text-slate-600 dark:text-slate-300">{a}</p>
    </details>
  );
}

export default async function LandingPage() {
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? "en";
  const user = await getSessionUser();

  const faqs = [
    { q: t(locale, "faq.diag.q"), a: t(locale, "faq.diag.a") },
    { q: t(locale, "faq.priv.q"), a: t(locale, "faq.priv.a") },
    { q: t(locale, "faq.phone.q"), a: t(locale, "faq.phone.a") },
    { q: t(locale, "faq.format.q"), a: t(locale, "faq.format.a") },
    { q: t(locale, "faq.ranges.q"), a: t(locale, "faq.ranges.a") },
    { q: t(locale, "faq.ar.q"), a: t(locale, "faq.ar.a") },
    { q: t(locale, "faq.unclear.q"), a: t(locale, "faq.unclear.a") },
  ];
  const features = [
    { icon: "💬", title: t(locale, "feat.f1"), sub: t(locale, "feat.f1d") },
    { icon: "📈", title: t(locale, "feat.f2"), sub: t(locale, "feat.f2d") },
    { icon: "❓", title: t(locale, "feat.f3"), sub: t(locale, "feat.f3d") },
    { icon: "🌐", title: t(locale, "feat.f4"), sub: t(locale, "feat.f4d") },
    { icon: "📱", title: t(locale, "feat.f5"), sub: t(locale, "feat.f5d") },
  ];

  return (
    <div className="min-h-screen">
      <AppNav locale={locale} user={user} />
      <main>
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pt-16 pb-14 sm:pt-24">
          <div className="grid items-center gap-12 lg:grid-cols-2">
            <div className="animate-fade-in-up">
              <Badge tone="brand" className="mb-4">{t(locale, "landing.previewBadge")}</Badge>
              <h1 className="text-4xl font-bold leading-tight tracking-tight sm:text-5xl">{t(locale, "app.tagline")}</h1>
              <p className="mt-4 max-w-lg text-lg text-slate-600 dark:text-slate-300">{t(locale, "app.heroSub")}</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <Link href="/reports/new">
                  <Button size="lg">{t(locale, "app.uploadCta")}</Button>
                </Link>
                <Link href="/demo">
                  <Button size="lg" variant="outline">{t(locale, "app.trySample")}</Button>
                </Link>
              </div>
            </div>
            <div className="animate-fade-in-up">
              <HeroPreview locale={locale} />
            </div>
          </div>
        </section>

        {/* Trust strip */}
        <section className="border-y border-slate-200 bg-white py-6 dark:border-slate-800 dark:bg-slate-900">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-8 gap-y-2 px-4 text-sm font-medium text-slate-600 dark:text-slate-300">
            <span className="inline-flex items-center gap-2">
              <svg className="size-4 text-emerald-600" viewBox="0 0 20 20" fill="currentColor"><path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.7-9.3a1 1 0 00-1.4-1.4L9 10.6 7.7 9.3a1 1 0 00-1.4 1.4l2 2a1 1 0 001.4 0l4-4z" clipRule="evenodd" /></svg>
              {t(locale, "app.trustLine")}
            </span>
          </div>
        </section>

        {/* How it works */}
        <section className="mx-auto max-w-6xl px-4 py-16">
          <h2 className="text-center text-3xl font-bold">{t(locale, "how.title")}</h2>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <Card key={n} className="p-6 text-center">
                <span className="mx-auto flex size-10 items-center justify-center rounded-full bg-brand-100 text-lg font-bold text-brand-800 dark:bg-brand-950 dark:text-brand-300">{n}</span>
                <h3 className="mt-4 text-lg font-semibold">{t(locale, `how.step${n}`)}</h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{t(locale, `how.step${n}d`)}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Features */}
        <section className="bg-white py-16 dark:bg-slate-900">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-center text-3xl font-bold">{t(locale, "feat.title")}</h2>
            <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {features.map((f) => (
                <div key={f.title} className="rounded-2xl border border-slate-200 p-6 dark:border-slate-800">
                  <span className="text-2xl">{f.icon}</span>
                  <h3 className="mt-3 font-semibold">{f.title}</h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">{f.sub}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Safety */}
        <section className="mx-auto max-w-4xl px-4 py-16 text-center">
          <div className="rounded-3xl bg-brand-50 p-8 dark:bg-brand-950/40">
            <h2 className="text-2xl font-bold text-brand-900 dark:text-brand-100">{t(locale, "safety.title")}</h2>
            <p className="mt-3 text-slate-700 dark:text-slate-300">{t(locale, "safety.p1")}</p>
            <p className="mt-2 text-slate-600 dark:text-slate-400">{t(locale, "safety.p2")}</p>
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-3xl px-4 pb-16">
          <h2 className="mb-8 text-center text-3xl font-bold">{t(locale, "faq.title")}</h2>
          <div className="space-y-3">
            {faqs.map((f) => (
              <FaqItem key={f.q} q={f.q} a={f.a} />
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-3xl px-4 pb-20 text-center">
          <h2 className="text-3xl font-bold">{t(locale, "landing.ready")}</h2>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link href="/reports/new">
              <Button size="lg">{t(locale, "app.uploadCta")}</Button>
            </Link>
            <Link href="/demo">
              <Button size="lg" variant="outline">{t(locale, "app.trySample")}</Button>
            </Link>
          </div>
        </section>
      </main>
      <Footer locale={locale} />
    </div>
  );
}
