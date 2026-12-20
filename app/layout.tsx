import type { Metadata, Viewport } from "next";
import { Inter, Noto_Sans_Arabic } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";
import { dirFor, t } from "@/lib/i18n";
import type { Locale, Theme } from "@/lib/types";
import { getAccessContext } from "@/lib/auth";
import { listAssistantMessages } from "@/lib/db";
import { GlobalChatbot } from "@/components/global-chatbot";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });
const noto = Noto_Sans_Arabic({
  subsets: ["arabic"],
  variable: "--font-noto-arabic",
  weight: ["400", "500", "600", "700"],
});

export async function generateMetadata(): Promise<Metadata> {
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? "en";
  const title = t(locale, "meta.title");
  const description = t(locale, "meta.description");
  return {
    title: { default: title, template: "%s · LabLens" },
    description,
    robots: { index: true, follow: true },
    openGraph: { title, description: t(locale, "meta.ogDesc"), type: "website" },
  };
}

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0d9488",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const store = await cookies();
  const locale = (store.get("ll_locale")?.value as Locale | undefined) ?? "en";
  const theme = (store.get("ll_theme")?.value as Theme | undefined) ?? "light";
  const { user, userId, guestId } = await getAccessContext();
  const assistantMessages = listAssistantMessages({ userId, guestId }, 20).map((message) => ({
    role: message.role,
    content: message.content,
  }));
  return (
    <html
      lang={locale}
      dir={dirFor(locale)}
      className={`${theme === "dark" ? "dark " : ""}${locale === "ar" ? noto.variable : `${inter.variable} ${noto.variable}`}`}
      suppressHydrationWarning
    >
      <body className="min-h-screen">
        {children}
        <GlobalChatbot locale={locale} initialMessages={assistantMessages} enabled={Boolean(user || guestId)} />
      </body>
    </html>
  );
}
