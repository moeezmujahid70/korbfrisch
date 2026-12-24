"use client";

import { useLocale, useTranslations } from "next-intl";
import type { DeliveryDay } from "@/lib/api";
import { formatDay, formatDeadline } from "@/lib/format";
import { Sheet } from "./sheet";

type Props = {
  days: DeliveryDay[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onClose: () => void;
};

export function DeliveryDaySheet({ days, selectedId, onSelect, onClose }: Props) {
  const t = useTranslations();
  const locale = useLocale();
  return (
    <Sheet title={t("checkout.chooseDay")} open onClose={onClose}>
      {days.length === 0 && <p>{t("checkout.noDay")}</p>}
      <fieldset className="flex flex-col gap-2.5">
        <legend className="sr-only">{t("checkout.chooseDay")}</legend>
        {days.map((day) => (
          <label
            key={day.id}
            className="flex min-h-16 cursor-pointer items-center justify-between gap-3 rounded-[16px] border-2 border-line bg-white px-4 py-2.5 has-checked:border-aubergine has-checked:bg-lilac"
          >
            <span>
              <strong className="block text-[17px]">{formatDay(day.date, locale)}</strong>
              <span className="text-muted">
                {t("banner.deadline", { deadline: formatDeadline(day.deadline_at, locale) })}
              </span>
            </span>
            <input
              type="radio"
              name="delivery-day"
              className="size-6 shrink-0 accent-aubergine"
              checked={day.id === selectedId}
              onChange={() => onSelect(day.id)}
            />
          </label>
        ))}
      </fieldset>
      <button
        type="button"
        onClick={onClose}
        className="btn sticky bottom-0 bg-aubergine text-white"
      >
        {t("checkout.done")}
      </button>
    </Sheet>
  );
}
