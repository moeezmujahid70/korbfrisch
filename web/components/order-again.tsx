"use client";

import { RotateCcw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import { useRouter } from "@/i18n/navigation";
import { orderableAgain, summarise } from "@/lib/basket";
import { useBasket, useCatalogue } from "@/lib/basket-context";
import { itemName } from "@/lib/format";

/** Offers the last order from this phone while the basket is empty. */
export function OrderAgain() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const catalogue = useCatalogue();
  const { basket, ready, last, replace } = useBasket();
  const titleId = useId();
  const again = orderableAgain(last, catalogue);
  if (!ready || Object.keys(basket).length > 0 || Object.keys(again).length === 0) return null;
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-card border border-line bg-white p-4 text-left"
    >
      <h2 id={titleId} className="text-[21px] font-extrabold">
        {t("again.title")}
      </h2>
      <ul className="flex flex-col gap-1">
        {summarise(last, catalogue)
          .lines.filter((line) => line.product && line.option)
          .map((line) => {
            const name = itemName(line.product!, line.option!, locale);
            return line.orderable ? (
              <li key={line.optionId}>
                {line.quantity} × {name}
              </li>
            ) : (
              <li key={line.optionId} className="flex justify-between gap-3 text-muted">
                <s>{name}</s>
                <span className="shrink-0 font-semibold">{t("common.soldOut")}</span>
              </li>
            );
          })}
      </ul>
      <p className="text-muted">{t("again.prices")}</p>
      <button
        type="button"
        onClick={() => {
          replace(again);
          router.push("/basket");
        }}
        className="btn border border-aubergine bg-white text-aubergine"
      >
        <RotateCcw aria-hidden size={20} />
        {t("again.add")}
      </button>
    </section>
  );
}
