"use client";

import { Minus, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { MAX_QUANTITY } from "@/lib/basket";

type Props = {
  name: string;
  quantity: number;
  min?: number;
  onChange: (quantity: number) => void;
};

export function QuantityStepper({ name, quantity, min = 0, onChange }: Props) {
  const t = useTranslations("common");
  return (
    <div className="flex items-center">
      <button
        type="button"
        aria-label={t("less", { name })}
        disabled={quantity <= min}
        onClick={() => onChange(quantity - 1)}
        className="flex size-12 items-center justify-center rounded-full border border-aubergine bg-white text-aubergine disabled:opacity-45"
      >
        <Minus aria-hidden size={20} strokeWidth={3} />
      </button>
      <span role="status" className="w-11 text-center text-[19px] font-bold">
        {quantity}
      </span>
      <button
        type="button"
        aria-label={t("more", { name })}
        disabled={quantity >= MAX_QUANTITY}
        onClick={() => onChange(quantity + 1)}
        className="flex size-12 items-center justify-center rounded-full bg-saffron text-saffron-text disabled:opacity-45"
      >
        <Plus aria-hidden size={20} strokeWidth={3} />
      </button>
    </div>
  );
}
