"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import { Link } from "@/i18n/navigation";
import { useBasket, useBasketSummary } from "@/lib/basket-context";
import { formatMoney, itemName } from "@/lib/format";
import { MinimumProgress } from "./minimum-progress";

/** The basket beside the products. Phones have the bar at the bottom instead. */
export function BasketPanel() {
  const t = useTranslations();
  const locale = useLocale();
  const { ready } = useBasket();
  const { lines, subtotalCents } = useBasketSummary();
  const titleId = useId();
  return (
    <aside
      aria-labelledby={titleId}
      className="sticky top-4 col-start-3 row-span-2 row-start-1 hidden max-h-[calc(100dvh-2rem)] flex-col gap-3 overflow-y-auto rounded-card border border-line bg-white p-4 lg:flex"
    >
      <h2 id={titleId} className="text-[21px] font-extrabold">
        {t("basket.title")}
      </h2>
      {ready && lines.length === 0 && (
        <>
          <p className="font-semibold">{t("basket.empty")}</p>
          <p className="text-muted">{t("basket.emptyText")}</p>
        </>
      )}
      {ready && lines.length > 0 && (
        <>
          <ul className="flex flex-col gap-2 border-b border-line pb-3">
            {lines.map(({ optionId, quantity, product, option, orderable, lineCents }) => (
              <li key={optionId} className="flex justify-between gap-3">
                <span className={orderable ? "" : "text-muted line-through"}>
                  {quantity} × {product && option ? itemName(product, option, locale) : "–"}
                </span>
                <span className="shrink-0">
                  {orderable ? formatMoney(lineCents, locale) : t("common.soldOut")}
                </span>
              </li>
            ))}
          </ul>
          <p className="flex justify-between gap-3 text-[19px] font-extrabold">
            <span>{t("basket.items")}</span>
            <span>{formatMoney(subtotalCents, locale)}</span>
          </p>
          <MinimumProgress />
          <Link href="/basket" className="btn bg-aubergine text-white">
            {t("shop.viewBasket")}
          </Link>
        </>
      )}
    </aside>
  );
}
