import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { Order } from "@/lib/api";
import { formatDay, formatMoney, itemName } from "@/lib/format";
import { Notice } from "./notice";
import { Steps } from "./steps";
import { StickyBar } from "./sticky-bar";
import { WhatsappButton } from "./whatsapp-button";

type Props = {
  order: Order;
  whatsapp?: string;
  /** Offers a guest to keep the order in an account. */
  canSave: boolean;
};

export function OrderConfirmation({ order, whatsapp, canSave }: Props) {
  const t = useTranslations();
  const locale = useLocale();
  const day = formatDay(order.delivery_date, locale);
  return (
    <div className="contents lg:[--shell-width:44rem]">
      <main className="flex flex-col gap-4 shell pt-5 pb-6">
        <h1 className="text-[26px] leading-tight font-extrabold text-aubergine">
          {order.status === "new"
            ? t("confirmation.heading")
            : t(`confirmation.state.${order.status}`)}
        </h1>
        <p>
          {t("confirmation.number")}
          <strong className="block text-[32px] leading-tight font-extrabold">{order.number}</strong>
        </p>
        {order.status === "new" && (
          <Notice>
            <p>
              <strong>{t("confirmation.request")}</strong>
            </p>
            {order.source === "website_whatsapp" && <p>{t("confirmation.whatsappHint")}</p>}
          </Notice>
        )}
        <div className="rounded-card border border-line bg-white p-4">
          <ul className="mb-3 flex flex-col gap-1.5 border-b border-line pb-3">
            {order.items.map((item, index) => (
              <li key={index} className="flex justify-between gap-3">
                <span>
                  {item.quantity} ×{" "}
                  {itemName(
                    item,
                    { name_de: item.option_name_de, name_en: item.option_name_en },
                    locale,
                  )}
                </span>
                <span>{formatMoney(item.unit_price_cents * item.quantity, locale)}</span>
              </li>
            ))}
            <li className="flex justify-between gap-3">
              <span>{t("basket.delivery")}</span>
              <span>{formatMoney(order.delivery_fee_cents, locale)}</span>
            </li>
            {order.coupon_code && (
              <li className="flex justify-between gap-3">
                <span className="wrap-anywhere">
                  {t("coupon.line", { code: order.coupon_code })}
                </span>
                <span>−{formatMoney(order.estimated_discount_cents, locale)}</span>
              </li>
            )}
          </ul>
          <dl className="flex flex-col gap-1.5">
            {[
              [
                t(order.final_total_cents === null ? "basket.total" : "confirmation.estimated"),
                formatMoney(order.estimated_total_cents, locale),
              ],
              ...(order.final_total_cents === null
                ? []
                : [[t("confirmation.finalTotal"), formatMoney(order.final_total_cents, locale)]]),
              [t("checkout.day"), day],
              [t("checkout.payment"), t(`checkout.${order.payment_method}`)],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-muted">{label}</dt>
                <dd className="text-right font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
        {order.status === "new" && (
          <>
            <h2 className="mt-2 text-[21px] font-extrabold">{t("review.next")}</h2>
            <Steps
              steps={[
                { title: t("steps.confirm"), text: t("steps.confirmText") },
                { title: t("steps.butcher"), text: t("steps.butcherText") },
                { title: t("steps.delivery"), text: day },
              ]}
            />
          </>
        )}
        {canSave && order.status === "new" && (
          <section className="flex flex-col gap-3 rounded-card bg-lilac p-4">
            <h2 className="text-[19px] font-extrabold">{t("confirmation.save")}</h2>
            <p>{t("confirmation.saveText")}</p>
            <Link
              href={`/login?order=${order.public_code}`}
              className="btn border border-aubergine bg-white text-aubergine"
            >
              {t("confirmation.saveButton")}
            </Link>
          </section>
        )}
      </main>
      <StickyBar className="lg:shell lg:pb-10">
        <div className="flex flex-col gap-2">
          {whatsapp && order.status === "new" && <WhatsappButton url={whatsapp} />}
          <Link href="/shop" className="btn border border-aubergine bg-white text-aubergine">
            {t("confirmation.continue")}
          </Link>
        </div>
      </StickyBar>
    </div>
  );
}
