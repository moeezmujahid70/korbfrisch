import type { Metadata, Viewport } from "next";
import { hasLocale, NextIntlClientProvider } from "next-intl";
import { getLocale, getTranslations } from "next-intl/server";
import { Figtree } from "next/font/google";
import { cookies, headers } from "next/headers";
import { notFound } from "next/navigation";
import { routing } from "@/i18n/routing";
import { PAGE, readTheme, THEME_COOKIE } from "@/lib/theme";
import "../globals.css";

const figtree = Figtree({ variable: "--font-figtree", subsets: ["latin", "latin-ext"] });

const getTheme = async () => readTheme((await cookies()).get(THEME_COOKIE)?.value);

export async function generateViewport(): Promise<Viewport> {
  const theme = await getTheme();
  if (theme !== "auto") return { themeColor: PAGE[theme] };
  return {
    themeColor: [
      { media: "(prefers-color-scheme: light)", color: PAGE.light },
      { media: "(prefers-color-scheme: dark)", color: PAGE.dark },
    ],
  };
}

export async function generateMetadata(): Promise<Metadata> {
  const [t, locale, sent] = await Promise.all([getTranslations("meta"), getLocale(), headers()]);
  const host = sent.get("x-forwarded-host") ?? sent.get("host") ?? "localhost";
  const scheme = sent.get("x-forwarded-proto")?.split(",")[0] ?? "http";
  return {
    // Link previews need full addresses. Read from the request, so a new domain just works.
    metadataBase: URL.canParse(`${scheme}://${host}`) ? new URL(`${scheme}://${host}`) : null,
    title: { default: t("title"), template: "%s · Korbfrisch" },
    description: t("description"),
    // Pages fill in their own title and description.
    openGraph: {
      type: "website",
      siteName: "Korbfrisch",
      locale: locale === "de" ? "de_DE" : "en_GB",
      images: [{ url: `/preview-${locale}.png`, width: 1200, height: 630, alt: t("title") }],
    },
  };
}

export default async function LocaleLayout({ children, params }: LayoutProps<"/[locale]">) {
  const { locale } = await params;
  if (!hasLocale(routing.locales, locale)) notFound();
  const theme = await getTheme();
  return (
    <html
      lang={locale}
      data-theme={theme === "auto" ? undefined : theme}
      className={figtree.variable}
    >
      <body className="flex min-h-dvh flex-col font-sans text-base antialiased">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
