import { cookies } from "next/headers";
import Link from "next/link";
import { redirect } from "next/navigation";
import { AuthForm } from "@/components/auth-form";
import { Logo } from "@/components/nav";
import { t } from "@/lib/i18n";
import type { Locale } from "@/lib/types";
import { getSessionUser } from "@/lib/auth";

export default async function SignupPage() {
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? "en";
  const user = await getSessionUser();
  if (user) redirect("/dashboard");
  return (
    <div className="flex min-h-screen flex-col items-center justify-center px-4 py-10">
      <Logo />
      <div className="mt-8 w-full max-w-sm animate-fade-in-up">
        <h1 className="text-2xl font-bold">{t(locale, "auth.signUp.title")}</h1>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{t(locale, "auth.signUp.sub")}</p>
        <div className="mt-6">
          <AuthForm mode="signup" locale={locale} />
        </div>
        <p className="mt-6 text-center text-sm text-slate-500 dark:text-slate-400">
          {t(locale, "auth.hasAccount")}{" "}
          <Link href="/login" className="font-medium text-brand-700 hover:underline dark:text-brand-400">
            {t(locale, "nav.signIn")}
          </Link>
        </p>
      </div>
    </div>
  );
}
