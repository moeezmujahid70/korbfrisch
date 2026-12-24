"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import type { ProductOption } from "@/lib/api";
import { formatPerKg } from "@/lib/format";
import { Sheet } from "./sheet";

type Props = {
  options: ProductOption[];
  selected: ProductOption;
  onSelect: (option: ProductOption) => void;
  onClose: () => void;
};

export function CutSheet({ options, selected, onSelect, onClose }: Props) {
  const t = useTranslations();
  const locale = useLocale();
  const [choice, setChoice] = useState(selected);
  return (
    <Sheet title={t("product.chooseCut")} open onClose={onClose}>
      <fieldset className="flex flex-col gap-2.5">
        <legend className="sr-only">{t("product.chooseCut")}</legend>
        {options.map((option) => (
          <label
            key={option.id}
            className="flex min-h-16 items-center gap-3 rounded-[16px] border-2 border-line bg-white px-3 py-2.5 has-checked:border-aubergine has-checked:bg-lilac has-disabled:opacity-60"
          >
            <span className="flex-1">
              <span className="block text-[17px] font-bold first-letter:uppercase">
                {option[`name_${locale}`]}
              </span>
              {option[`explanation_${locale}`] && (
                <span className="block text-muted">{option[`explanation_${locale}`]}</span>
              )}
              <span className="block font-bold">
                {option.available
                  ? formatPerKg(option.price_per_kg_cents, option.pack_unit, locale)
                  : t("common.soldOut")}
              </span>
            </span>
            <input
              type="radio"
              name="cut"
              className="size-6 shrink-0 accent-aubergine"
              checked={choice.id === option.id}
              disabled={!option.available}
              onChange={() => setChoice(option)}
            />
          </label>
        ))}
      </fieldset>
      <button
        type="button"
        onClick={() => onSelect(choice)}
        className="btn sticky bottom-0 bg-aubergine text-white"
      >
        {t("product.useCut", { cut: choice[`name_${locale}`] ?? "" })}
      </button>
    </Sheet>
  );
}
