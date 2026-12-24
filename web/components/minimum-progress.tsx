"use client";

import { Check } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useBasketSummary, useCatalogue } from "@/lib/basket-context";
import { formatMoney } from "@/lib/format";

export function MinimumProgress() {
  const t = useTranslations("basket");
  const locale = useLocale();
  const minimumCents = useCatalogue().settings.min_order_cents;
  const { subtotalCents, missingCents } = useBasketSummary();
  if (minimumCents === 0) return null;
  const minimum = formatMoney(minimumCents, locale);
  return (
    <div className="rounded-[16px] bg-lilac p-3 text-aubergine">
      <p role="status" className="flex items-center gap-2 font-semibold">
        {missingCents === 0 && <Check aria-hidden size={20} />}
        {missingCents === 0
          ? t("minimumReached", { amount: minimum })
          : t("missing", { amount: formatMoney(missingCents, locale), minimum })}
      </p>
      <div aria-hidden className="mt-2 h-3 overflow-hidden rounded-full border border-field bg-white">
        <div
          className="h-full bg-aubergine"
          style={{ width: `${Math.min(100, (subtotalCents / minimumCents) * 100)}%` }}
        />
      </div>
    </div>
  );
}
