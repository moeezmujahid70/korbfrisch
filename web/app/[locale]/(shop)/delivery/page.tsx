import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { InfoPage } from "@/components/info-page";
import { Notice } from "@/components/notice";
import { Steps } from "@/components/steps";
import { freeDeliveryFrom } from "@/lib/basket";
import { formatDay, formatDeadline, formatMoney } from "@/lib/format";
import { getCatalogue } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("delivery");
  return { title: t("title"), description: t("description") };
}

export default async function DeliveryPage() {
  const [t, locale, { delivery_days: days, settings }] = await Promise.all([
    getTranslations(),
    getLocale(),
    getCatalogue(),
  ]);
  const facts = [
    [t("delivery.area"), t("delivery.areaText")],
    [t("delivery.minimum"), formatMoney(settings.min_order_cents, locale)],
    [t("delivery.fee"), formatMoney(settings.delivery_fee_cents, locale)],
    [t("checkout.payment"), t("delivery.paymentText")],
  ];
  const freeFrom = freeDeliveryFrom(settings);
  return (
    <InfoPage title={t("delivery.title")}>
      <Steps
        steps={[
          { title: t("steps.confirm"), text: t("steps.confirmText") },
          { title: t("steps.butcher"), text: t("steps.butcherText") },
          { title: t("steps.delivery"), text: t("steps.deliveryText") },
        ]}
      />
      <h2 className="mt-2 text-[21px] font-extrabold">{t("delivery.next")}</h2>
      {days.length === 0 ? (
        <p>{t("banner.none")}</p>
      ) : (
        <ul className="rounded-card border border-line bg-white px-4">
          {days.slice(0, 4).map((day) => (
            <li key={day.id} className="border-b border-line py-3 last:border-0">
              <strong className="block text-[17px]">{formatDay(day.date, locale)}</strong>
              <span className="text-muted">
                {t("banner.deadline", { deadline: formatDeadline(day.deadline_at, locale) })}
              </span>
            </li>
          ))}
        </ul>
      )}
      <h2 className="mt-2 text-[21px] font-extrabold">{t("delivery.costs")}</h2>
      <dl className="rounded-card border border-line bg-white px-4">
        {facts.map(([label, value]) => (
          <div
            key={label}
            className="flex justify-between gap-4 border-b border-line py-3 last:border-0"
          >
            <dt className="text-muted">{label}</dt>
            <dd className="text-right font-bold">{value}</dd>
          </div>
        ))}
      </dl>
      {freeFrom !== null && (
        <p>{t("delivery.freeFrom", { amount: formatMoney(freeFrom, locale) })}</p>
      )}
      <Notice>
        <strong className="block">{t("delivery.weight")}</strong>
        {t("common.weightNote")}
      </Notice>
    </InfoPage>
  );
}
