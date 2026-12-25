import { CalendarDays } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import type { DeliveryDay } from "@/lib/api";
import { formatDay, formatDeadline } from "@/lib/format";

export function DeliveryBanner({ day }: { day?: DeliveryDay }) {
  const t = useTranslations("banner");
  const locale = useLocale();
  return (
    <div className="flex items-center gap-3 border-b-2 border-saffron bg-saffron-soft shell py-2.5 text-ink">
      <CalendarDays aria-hidden size={24} className="shrink-0 text-saffron-ink" />
      {day ? (
        <p>
          <strong className="block text-[17px] font-bold">
            {t("next", { day: formatDay(day.date, locale) })}
          </strong>
          <span className="text-saffron-ink">
            {t("deadline", { deadline: formatDeadline(day.deadline_at, locale) })}
          </span>
        </p>
      ) : (
        <p className="font-bold">{t("none")}</p>
      )}
    </div>
  );
}
