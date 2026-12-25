import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AccountForm } from "@/components/account-form";
import { AccountExit } from "@/components/account-exit";
import { AccountOrders } from "@/components/account-orders";
import { InfoPage } from "@/components/info-page";
import { redirect } from "@/i18n/navigation";
import { berlinDay } from "@/lib/format";
import { getAccount, getAccountOrders } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await getTranslations("account"))("title"),
    robots: { index: false, follow: false },
  };
}

export default async function AccountPage() {
  const [t, locale, account, orders] = await Promise.all([
    getTranslations("account"),
    getLocale(),
    getAccount(),
    getAccountOrders(),
  ]);
  if (!account || !orders) return redirect({ href: "/login", locale });
  return (
    <InfoPage title={t("title")}>
      <p className="break-words">{t("loggedIn", { email: account.email })}</p>
      <AccountOrders orders={orders} today={berlinDay(new Date())} />
      <AccountForm account={account} />
      <AccountExit />
    </InfoPage>
  );
}
