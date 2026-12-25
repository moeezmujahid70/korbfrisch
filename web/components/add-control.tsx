"use client";

import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useBasket } from "@/lib/basket-context";
import { QuantityStepper } from "./quantity-stepper";

/** A plus button that turns into a stepper once the item is in the basket. */
export function AddControl({ optionId, name }: { optionId: number; name: string }) {
  const t = useTranslations("common");
  const { basket, setQuantity } = useBasket();
  const quantity = basket[optionId] ?? 0;
  if (quantity > 0) {
    return (
      <QuantityStepper name={name} quantity={quantity} onChange={(q) => setQuantity(optionId, q)} />
    );
  }
  return (
    <button
      type="button"
      aria-label={t("add", { name })}
      onClick={() => setQuantity(optionId, 1)}
      className="flex size-12 items-center justify-center rounded-full bg-saffron text-saffron-text"
    >
      <Plus aria-hidden size={20} strokeWidth={3} />
    </button>
  );
}
