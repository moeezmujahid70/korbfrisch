import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InfoPage } from "@/components/info-page";
import { LoginForm } from "@/components/login-form";
import { redirect } from "@/i18n/navigation";
import { getAccount, getCatalogue } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await getTranslations("login"))("title"),
    robots: { index: false, follow: false },
  };
}

export default async function LoginPage({ searchParams }: PageProps<"/[locale]/login">) {
  const [t, locale, query, { settings }, account] = await Promise.all([
    getTranslations("login"),
    getLocale(),
    searchParams,
    getCatalogue(),
    getAccount(),
  ]);
  if (!settings.accounts) notFound();
  // Only these two, so a link cannot send people elsewhere.
  const next = query.next === "basket" ? "/basket" : "/account";
  if (account) redirect({ href: next, locale });
  const order = typeof query.order === "string" && query.order.length <= 100 ? query.order : "";
  return (
    <InfoPage title={t("title")}>
      <LoginForm next={next} orderCode={order || undefined} />
    </InfoPage>
  );
}
