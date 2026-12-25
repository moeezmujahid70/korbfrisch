"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { Link } from "@/i18n/navigation";
import { type AccountOrder, splitOrders } from "@/lib/account";
import { AccountOrderCard } from "./account-order-card";

const SHOWN = 3;

export function AccountOrders({ orders, today }: { orders: AccountOrder[]; today: string }) {
  const t = useTranslations();
  const [all, setAll] = useState(false);
  const firstNew = useRef<HTMLLIElement>(null);
  const { current, earlier } = splitOrders(orders, today);

  // The button is gone after pressing it, so go on where the list continues.
  useEffect(() => {
    if (all) firstNew.current?.querySelector<HTMLElement>("article")?.focus();
  }, [all]);

  if (orders.length === 0) {
    return (
      <>
        <h2 className="text-[21px] font-extrabold">{t("account.orders")}</h2>
        <p className="text-muted">{t("account.none")}</p>
        <Link href="/shop" className="btn bg-aubergine text-white">
          {t("common.shopNow")}
        </Link>
      </>
    );
  }
  return (
    <>
      {current.length > 0 && (
        <section aria-labelledby="current-orders" className="flex flex-col gap-3">
          <h2 id="current-orders" className="text-[21px] font-extrabold">
            {t("account.current", { count: current.length })}
          </h2>
          <ul className="flex flex-col gap-3">
            {current.map((order) => (
              <li key={order.public_code}>
                <AccountOrderCard order={order} />
              </li>
            ))}
          </ul>
        </section>
      )}
      {earlier.length > 0 && (
        <section aria-labelledby="earlier-orders" className="flex flex-col gap-3">
          <h2 id="earlier-orders" className="text-[21px] font-extrabold">
            {t("account.earlier")}
          </h2>
          <ul className="flex flex-col gap-3">
            {(all ? earlier : earlier.slice(0, SHOWN)).map((order, index) => (
              <li key={order.public_code} ref={index === SHOWN ? firstNew : undefined}>
                <AccountOrderCard order={order} />
              </li>
            ))}
          </ul>
          {!all && earlier.length > SHOWN && (
            <button
              type="button"
              onClick={() => setAll(true)}
              className="btn border border-aubergine bg-white text-aubergine"
            >
              {t("account.showAll", { count: earlier.length })}
            </button>
          )}
        </section>
      )}
    </>
  );
}
