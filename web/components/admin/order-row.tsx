import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { OrderRow as Row, OrderStatus } from "@/lib/admin/types";
import { formatDay, formatMoney } from "@/lib/format";

const LOOK: Record<OrderStatus, string> = {
  new: "bg-saffron-soft text-saffron-ink",
  confirmed: "bg-lilac text-aubergine",
  packed: "bg-lilac text-aubergine",
  delivered: "bg-sand text-ink",
  cancelled: "bg-sand text-muted line-through",
};

export function StatusBadge({ status }: { status: OrderStatus }) {
  const t = useTranslations("admin.status");
  return (
    <span className={`rounded-full px-3 py-0.5 font-bold whitespace-nowrap ${LOOK[status]}`}>
      {t(status)}
    </span>
  );
}

export function OrderRow({ order }: { order: Row }) {
  const t = useTranslations("admin");
  const locale = useLocale();
  return (
    <li>
      <Link
        href={`/admin/orders/${order.id}`}
        className="flex flex-col gap-1 rounded-card border border-line bg-white p-4"
      >
        <span className="flex items-center justify-between gap-2">
          <strong className="text-[18px]">{order.number}</strong>
          <StatusBadge status={order.status} />
        </span>
        <span className="flex items-baseline justify-between gap-3">
          <span className="min-w-0 truncate">{order.name}</span>
          <strong className="whitespace-nowrap">
            {!order.is_final && <span className="font-normal text-muted">{t("order.about")} </span>}
            {formatMoney(order.total_cents, locale)}
          </strong>
        </span>
        <span className="text-muted">{formatDay(order.delivery_date, locale)}</span>
        <span className="flex justify-between gap-3 text-muted">
          <span>{t(`source.${order.source}`)}</span>
          <span>{t(order.paid ? "order.paid" : "order.unpaid")}</span>
        </span>
      </Link>
    </li>
  );
}
