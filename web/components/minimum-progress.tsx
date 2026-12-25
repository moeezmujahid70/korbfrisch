"use client";

import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useBasketSummary, useCatalogue } from "@/lib/basket-context";
import { formatMoney } from "@/lib/format";

/** The way to the minimum order, and after that to free delivery. */
export function MinimumProgress() {
  const t = useTranslations("basket");
  const locale = useLocale();
  const minimumCents = useCatalogue().settings.min_order_cents;
  const { subtotalCents, missingCents, freeDeliveryMissingCents: freeCents } = useBasketSummary();
  if (minimumCents === 0 && freeCents === null) return null;

  const minimum = formatMoney(minimumCents, locale);
  const [reached, text, goalCents] =
    missingCents > 0
      ? [
          false,
          t("missing", { amount: formatMoney(missingCents, locale), minimum }),
          minimumCents,
        ]
      : freeCents === null
        ? [true, t("minimumReached", { amount: minimum }), minimumCents]
        : freeCents > 0
          ? [
              false,
              t("freeMissing", { amount: formatMoney(freeCents, locale) }),
              subtotalCents + freeCents,
            ]
          : [true, t("freeReached"), subtotalCents];
  return (
    <div className="rounded-[16px] bg-lilac p-3 text-aubergine">
      <p role="status" className="flex items-center gap-2 font-semibold">
        {reached && <Check aria-hidden size={20} />}
        {text}
      </p>
      <div aria-hidden className="mt-2 h-3 overflow-hidden rounded-full border border-field bg-white">
        <div
          className="h-full bg-aubergine"
          style={{ width: `${reached ? 100 : (subtotalCents / goalCents) * 100}%` }}
        />
      </div>
    </div>
  );
}
