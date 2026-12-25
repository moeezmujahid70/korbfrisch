import { User } from "lucide-react";
import { getTranslations } from "next-intl/server";
import { getAccount, getCatalogue } from "@/lib/server";
import { BasketLink } from "./basket-link";
import { Logo } from "./header";
import { LanguageSwitch } from "./language-switch";
import { NavLink } from "./nav-link";
import { ThemeSwitch } from "./theme-switch";

/** On every shop page from laptop size on. */
export async function SiteHeader() {
  const [t, { info, settings }, account] = await Promise.all([
    getTranslations(),
    getCatalogue(),
    getAccount(),
  ]);
  return (
    <header className="hidden items-center gap-6 border-b border-line shell py-2 lg:flex">
      <Logo />
      <nav aria-label={t("common.pages")} className="flex flex-1 gap-6">
        <NavLink href="/shop">{t("shop.title")}</NavLink>
        <NavLink href="/delivery">{t("delivery.title")}</NavLink>
        <NavLink href="/faq">{t("faq.title")}</NavLink>
        <NavLink href="/contact">{t("contact.title")}</NavLink>
        {info.halal && <NavLink href="/halal">{t("halal.title")}</NavLink>}
      </nav>
      {settings.accounts && (
        <NavLink href={account ? "/account" : "/login"}>
          <User aria-hidden size={22} className="mr-1.5" />
          {t(account ? "account.title" : "login.title")}
        </NavLink>
      )}
      <ThemeSwitch />
      <LanguageSwitch />
      <BasketLink />
    </header>
  );
}
