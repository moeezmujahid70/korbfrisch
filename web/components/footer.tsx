import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { getAccount, getCatalogue } from "@/lib/server";
import { ThemeSwitch } from "./theme-switch";

export async function Footer() {
  const [t, catalogue, account] = await Promise.all([
    getTranslations(),
    getCatalogue(),
    getAccount(),
  ]);
  const links = [
    { href: "/shop", text: t("shop.title"), known: true },
    { href: "/delivery", text: t("delivery.title"), known: true },
    { href: "/faq", text: t("faq.title"), known: true },
    { href: "/halal", text: t("halal.title"), known: catalogue.info.halal !== null },
    { href: "/contact", text: t("contact.title"), known: true },
    {
      href: account ? "/account" : "/login",
      text: t(account ? "account.title" : "login.title"),
      known: catalogue.settings.accounts,
    },
    ...catalogue.info.legal.map((kind) => ({
      href: `/legal/${kind}`,
      text: t(`legal.${kind}`),
      known: true,
    })),
  ];
  return (
    <footer className="mt-auto bg-footer shell pt-6 pb-4 text-white">
      <p className="text-[18px] font-extrabold">Korbfrisch</p>
      <p className="mt-2">{t("home.footer")}</p>
      <ul className="mt-3 grid grid-cols-2 gap-x-4 lg:flex lg:flex-wrap lg:gap-x-8">
        {links
          .filter(({ known }) => known)
          .map(({ href, text }) => (
            <li key={href}>
              <Link
                href={href}
                className="flex min-h-12 min-w-12 items-center font-semibold underline underline-offset-3"
              >
                {text}
              </Link>
            </li>
          ))}
      </ul>
      <ThemeSwitch className="mt-4 lg:hidden" />
    </footer>
  );
}
