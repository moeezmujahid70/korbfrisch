"use client";

import { Copy, MessageCircle, Phone } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import { customerMessageUrl } from "@/lib/admin/message";
import type { AdminOrder, OrderStatus } from "@/lib/admin/types";
import { useChange } from "@/lib/admin/use-change";
import { formatDay, formatDeadline, formatMoney, formatPack, itemName } from "@/lib/format";
import { BackHeader } from "../back-header";
import { Notice } from "../notice";
import { Sheet } from "../sheet";
import { ActionBar } from "./action-bar";
import { Failure } from "./failure";
import { FinalWeights } from "./final-weights";
import { LeaveGuard } from "./leave-guard";
import { StatusBadge } from "./order-row";
import { Switch } from "./switch";

const NEXT: Partial<Record<OrderStatus, OrderStatus>> = {
  new: "confirmed",
  confirmed: "packed",
  packed: "delivered",
  cancelled: "new",
};
const BACK: Partial<Record<OrderStatus, OrderStatus>> = {
  confirmed: "new",
  packed: "confirmed",
  delivered: "packed",
};
const PLAIN = "btn border border-aubergine bg-white text-aubergine";

export function OrderDetail({ order }: { order: AdminOrder }) {
  const t = useTranslations();
  const locale = useLocale();
  const { change, busy, failure } = useChange();
  const [cancelling, setCancelling] = useState(false);
  const [copied, setCopied] = useState(false);
  const [unsaved, setUnsaved] = useState(false);
  const problem = useRef<HTMLDivElement>(null);
  // The button can be far below the message that explains why it did not work.
  useEffect(() => {
    if (failure) problem.current?.scrollIntoView({ block: "center" });
  }, [failure]);
  const next = NEXT[order.status];
  const back = BACK[order.status];
  const address = [order.address, order.room].filter(Boolean).join(", ");

  // Otherwise the customer would be charged the estimate.
  const mustSave = unsaved && order.status !== "new";

  const setStatus = (to: OrderStatus) =>
    change("PATCH", `/orders/${order.id}/status`, { from: order.status, to });

  async function copyAddress() {
    try {
      await navigator.clipboard.writeText(address);
      setCopied(true);
    } catch {
      setCopied(false); // not allowed by the browser; the address can still be selected
    }
  }

  return (
    <>
      <BackHeader title={order.number} href="/admin/orders" heading>
        <StatusBadge status={order.status} />
      </BackHeader>
      <main className="flex flex-col gap-4 shell pt-4 pb-6">
        <LeaveGuard active={unsaved} />
        <div ref={problem} className="empty:hidden">
          {failure?.code === "status_changed" ? (
            <Notice role="alert">
              {t("admin.order.statusChanged", {
                status: t(`admin.status.${failure.details.status as OrderStatus}`),
              })}
            </Notice>
          ) : (
            <Failure failure={failure} />
          )}
        </div>

        <section className="flex flex-col gap-3 rounded-card border border-line bg-white p-4">
          <h2 className="text-[21px] font-extrabold">{order.name}</h2>
          <p>
            {address}
            <button
              type="button"
              onClick={copyAddress}
              className="flex min-h-12 items-center gap-2 font-bold text-aubergine"
            >
              <Copy aria-hidden size={20} />
              <span aria-live="polite">
                {t(copied ? "admin.order.copied" : "admin.order.copyAddress")}
              </span>
            </button>
          </p>
          {order.note && (
            <p className="rounded-field bg-saffron-soft p-3 break-words whitespace-pre-line text-saffron-ink">
              <strong>{t("admin.order.note")}:</strong> {order.note}
            </p>
          )}
          {order.email && <p className="break-all">{order.email}</p>}
          <a href={`tel:${order.phone}`} className={PLAIN}>
            <Phone aria-hidden size={20} />
            {t("admin.order.call", { phone: order.phone })}
          </a>
        </section>

        <section className="rounded-card border border-line bg-white p-4">
          <h2 className="mb-3 text-[21px] font-extrabold">{t("admin.order.items")}</h2>
          <ul className="mb-3 flex flex-col gap-3 border-b border-line pb-3">
            {order.items.map((item) => (
              <li key={item.id} className="flex justify-between gap-3">
                <span>
                  <strong>{item.quantity} ×</strong>{" "}
                  {itemName(
                    item,
                    { name_de: item.option_name_de, name_en: item.option_name_en },
                    locale,
                  )}
                  <span className="block text-muted">
                    {item.final_weight_g
                      ? t("admin.order.packed", {
                          weight: formatPack(item.final_weight_g, "g", locale),
                        })
                      : formatPack(item.pack_amount, item.pack_unit, locale)}
                  </span>
                </span>
                <span>
                  {formatMoney(
                    item.final_price_cents ?? item.unit_price_cents * item.quantity,
                    locale,
                  )}
                </span>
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
                <span>
                  −
                  {formatMoney(
                    order.final_discount_cents ?? order.estimated_discount_cents,
                    locale,
                  )}
                </span>
              </li>
            )}
          </ul>
          <dl className="flex flex-col gap-1.5">
            {[
              [
                t(order.is_final ? "admin.order.finalTotal" : "admin.order.estimatedTotal"),
                formatMoney(order.total_cents, locale),
              ],
              [t("checkout.day"), formatDay(order.delivery_date, locale)],
              [t("checkout.payment"), t(`checkout.${order.payment_method}`)],
              [t("admin.orders.source"), t(`admin.source.${order.source}`)],
              [t("admin.order.received"), formatDeadline(order.created_at, locale)],
            ].map(([label, value]) => (
              <div key={label} className="flex justify-between gap-4">
                <dt className="text-muted">{label}</dt>
                <dd className="text-right font-bold">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-3 border-t border-line pt-2">
            <Switch
              label={t("admin.order.paid")}
              checked={order.paid}
              disabled={busy}
              onChange={(paid) => change("PATCH", `/orders/${order.id}/paid`, { paid })}
            />
          </div>
        </section>

        {order.status !== "cancelled" && (
          <FinalWeights
            key={JSON.stringify(order.items.map((i) => [i.final_weight_g, i.final_price_cents]))}
            order={order}
            change={change}
            busy={busy}
            onUnsaved={setUnsaved}
          />
        )}

        {back && (
          <button type="button" disabled={busy} onClick={() => setStatus(back)} className={PLAIN}>
            {t("admin.order.back", { status: t(`admin.status.${back}`) })}
          </button>
        )}
        {order.status !== "cancelled" && order.status !== "delivered" && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setCancelling(true)}
            className="min-h-12 font-bold text-aubergine underline underline-offset-3"
          >
            {t("admin.order.cancel")}
          </button>
        )}
      </main>

      {next && (
        <ActionBar>
          <div className="flex flex-col gap-2">
            {order.status === "confirmed" && (
              <a
                href={customerMessageUrl(order)}
                target="_blank"
                rel="noreferrer"
                className="btn bg-whatsapp text-whatsapp-ink"
              >
                <MessageCircle aria-hidden size={22} />
                {t("admin.order.message")}
              </a>
            )}
            {mustSave && (
              <p className="text-center font-semibold">{t("admin.weights.saveFirst")}</p>
            )}
            <button
              type="button"
              disabled={busy || mustSave}
              onClick={() => setStatus(next)}
              className={order.status === "cancelled" ? PLAIN : "btn bg-aubergine text-white"}
            >
              {t(`admin.next.${order.status as "new" | "confirmed" | "packed" | "cancelled"}`)}
            </button>
          </div>
        </ActionBar>
      )}

      <Sheet
        title={t("admin.order.cancelTitle", { number: order.number })}
        open={cancelling}
        onClose={() => setCancelling(false)}
      >
        <p>{t("admin.order.cancelText")}</p>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            await setStatus("cancelled");
            setCancelling(false);
          }}
          className="btn bg-aubergine text-white"
        >
          {t("admin.order.cancel")}
        </button>
        <button type="button" onClick={() => setCancelling(false)} className={PLAIN}>
          {t("admin.order.keep")}
        </button>
      </Sheet>
    </>
  );
}
