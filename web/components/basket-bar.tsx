"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useBasketSummary, useCatalogue } from "@/lib/basket-context";
import { formatMoney } from "@/lib/format";
import { StickyBar } from "./sticky-bar";

export function BasketBar() {
  const t = useTranslations("shop");
  const tBasket = useTranslations("basket");
  const locale = useLocale();
  const { settings } = useCatalogue();
  const {
    count,
    subtotalCents,
    missingCents,
    freeDeliveryMissingCents: freeCents,
  } = useBasketSummary();
  if (count === 0) return null;
  return (
    <StickyBar className="lg:hidden">
      <Link
        href="/basket"
        className="flex min-h-14 items-center justify-between gap-3 rounded-button bg-aubergine px-5 py-1.5 text-white"
      >
        <span>
          <strong className="block text-[17px]">
            {t("items", { count, amount: formatMoney(subtotalCents, locale) })}
          </strong>
          <span className="block leading-tight">
            {missingCents > 0
              ? t("missing", { amount: formatMoney(missingCents, locale) })
              : freeCents === null
                ? t("minimumReached", { amount: formatMoney(settings.min_order_cents, locale) })
                : freeCents > 0
                  ? tBasket("freeMissing", { amount: formatMoney(freeCents, locale) })
                  : tBasket("freeReached")}
          </span>
        </span>
        <span className="text-right text-[17px] font-bold">{t("viewBasket")}</span>
      </Link>
    </StickyBar>
  );
}
