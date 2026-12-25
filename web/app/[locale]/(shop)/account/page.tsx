import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { AccountForm } from "@/components/account-form";
import { AccountExit } from "@/components/account-exit";
import { AccountOrderCard } from "@/components/account-order-card";
import { InfoPage } from "@/components/info-page";
import { redirect } from "@/i18n/navigation";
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
      <h2 className="text-[21px] font-extrabold">{t("orders")}</h2>
      {orders.length === 0 ? (
        <p className="text-muted">{t("none")}</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {orders.map((order) => (
            <li key={order.public_code}>
              <AccountOrderCard order={order} />
            </li>
          ))}
        </ul>
      )}
      <AccountForm account={account} />
      <AccountExit />
    </InfoPage>
  );
}
