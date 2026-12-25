import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { LoginForm } from "@/components/admin/login-form";
import { LanguageSwitch } from "@/components/language-switch";
import { nextPath } from "@/lib/admin/next-path";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.login"))("title") };
}

export default async function LoginPage({
  params,
  searchParams,
}: PageProps<"/[locale]/admin/login">) {
  const [{ locale }, { next }, t] = await Promise.all([
    params,
    searchParams,
    getTranslations("admin"),
  ]);
  return (
    <>
      <header className="flex items-center justify-between gap-2 border-b border-line shell py-2">
        <span className="text-[19px] font-extrabold text-aubergine">{t("title")}</span>
        <LanguageSwitch />
      </header>
      <main className="flex flex-col gap-4 shell pt-8">
        <h1 className="text-[26px] font-extrabold text-aubergine">{t("login.title")}</h1>
        <LoginForm next={nextPath(typeof next === "string" ? next : undefined, locale as Locale)} />
      </main>
    </>
  );
}
