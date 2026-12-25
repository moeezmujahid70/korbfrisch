"use client";

import { RotateCcw } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { type AccountOrder, basketOf } from "@/lib/account";
import { orderableAgain } from "@/lib/basket";
import { useBasket, useCatalogue } from "@/lib/basket-context";
import { formatDay, formatMoney, itemName } from "@/lib/format";

export function AccountOrderCard({ order }: { order: AccountOrder }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const catalogue = useCatalogue();
  const { basket, setQuantity } = useBasket();
  const again = Object.entries(orderableAgain(basketOf(order.items), catalogue));
  return (
    <article
      aria-label={order.number}
      tabIndex={-1}
      className="flex flex-col gap-2 rounded-card border border-line bg-white p-4"
    >
      <div className="flex items-center justify-between gap-3">
        <strong className="text-[19px] font-extrabold">{order.number}</strong>
        <span className="rounded-full bg-lilac px-3 py-0.5 font-bold text-aubergine">
          {t(`account.status.${order.status}`)}
        </span>
      </div>
      <p className="flex justify-between gap-3">
        <span className="text-muted">{formatDay(order.delivery_date, locale)}</span>
        <strong>
          {formatMoney(order.final_total_cents ?? order.estimated_total_cents, locale)}
        </strong>
      </p>
      <ul className="flex flex-col gap-0.5">
        {order.items.map((item) => {
          const option = { name_de: item.option_name_de, name_en: item.option_name_en };
          return (
            <li key={item.option_id}>
              {item.quantity} × {itemName(item, option, locale)}
            </li>
          );
        })}
      </ul>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2">
        <Link
          href={`/order/${order.public_code}`}
          className="flex min-h-12 items-center font-bold text-aubergine underline underline-offset-3"
        >
          {t("account.view")}
        </Link>
        {again.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              // Added to what is already in the basket, so nothing gets lost.
              for (const [id, quantity] of again) {
                setQuantity(Number(id), (basket[Number(id)] ?? 0) + quantity);
              }
              router.push("/basket");
            }}
            className="flex min-h-12 items-center gap-2 rounded-full border border-aubergine px-5 font-bold text-aubergine"
          >
            <RotateCcw aria-hidden size={20} />
            {t("account.again")}
          </button>
        ) : (
          <p className="text-muted">{t("account.gone")}</p>
        )}
      </div>
    </article>
  );
}
