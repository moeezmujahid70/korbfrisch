"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";

export function LanguageSwitch() {
  const t = useTranslations("common");
  const current = useLocale();
  const pathname = usePathname();
  return (
    <nav
      aria-label={t("language")}
      className="flex overflow-hidden rounded-[14px] border border-line bg-white"
    >
      {routing.locales.map((locale) => (
        <Link
          key={locale}
          href={pathname}
          locale={locale}
          hrefLang={locale}
          aria-current={locale === current ? "true" : undefined}
          className="flex size-12 items-center justify-center text-muted uppercase aria-[current]:bg-lilac aria-[current]:font-bold aria-[current]:text-aubergine"
        >
          {locale}
        </Link>
      ))}
    </nav>
  );
}
