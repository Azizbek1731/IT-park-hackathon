import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { LANGS } from "@/i18n/config";
import { I18nProvider } from "@/i18n/client";
import { getI18n } from "@/i18n/server";
import { messagesFor } from "@/i18n/translate";
import "../globals.css";

const inter = Inter({
  variable: "--font-inter",
  // Preloaded on every page. Uzbek oʻ and gʻ (U+02BB) are in "latin"; the browser still
  // fetches latin-ext (85 KB) by itself if a name ever needs a letter from it.
  subsets: ["latin", "cyrillic"],
});

/** Every page is prerendered in each language; the proxy picks one by the `lang` cookie. */
export function generateStaticParams() {
  return LANGS.map((lang) => ({ lang }));
}

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getI18n();
  return {
    title: {
      default: t("NeuroAI — insultdan keyingi nutqni uyda tiklash"),
      template: "%s · NeuroAI",
    },
    description: t(
      "Afaziyali bemorlar uchun oʻzbek, rus va ingliz tillaridagi AI reabilitatsiya hamrohi: ovozli mashqlar, yuz mashqlari, AI ovoz, GPT hamroh, oila va vrach paneli.",
    ),
    applicationName: "NeuroAI",
    appleWebApp: { capable: true, title: "NeuroAI", statusBarStyle: "default" },
    // favicon.ico is picked up from the app folder; the SVG stays sharp on high-density screens.
    icons: { icon: [{ url: "/icon.svg", type: "image/svg+xml" }], apple: "/icons/apple-touch-icon.png" },
    formatDetection: { telephone: false },
  };
}

/** Phones: full width, content under the notch handled with safe-area padding, browser bar in the app's colors (light theme only). */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#ffffff",
};

export default async function RootLayout({ children }: LayoutProps<"/[lang]">) {
  const { lang } = await getI18n();
  return (
    <html lang={lang} className={`${inter.variable} h-full`}>
      <body className="min-h-full">
        <I18nProvider lang={lang} messages={messagesFor(lang)}>
          {children}
        </I18nProvider>
      </body>
    </html>
  );
}
