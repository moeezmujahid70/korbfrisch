import { createTranslator } from "next-intl";
import { formatDay, formatMoney } from "@/lib/format";
import de from "@/messages/de.json";
import en from "@/messages/en.json";
import type { AdminOrder } from "./types";

/** WhatsApp chat with the customer. The text never lists items or personal details. */
export function customerMessageUrl(order: AdminOrder): string {
  const { locale } = order;
  const t = createTranslator({ locale, messages: locale === "de" ? de : en });
  const text = t(order.is_final ? "whatsapp.confirmedFinal" : "whatsapp.confirmed", {
    number: order.number,
    day: formatDay(order.delivery_date, locale),
    total: formatMoney(order.total_cents, locale),
    payment: t(`checkout.${order.payment_method}`),
  });
  return `https://wa.me/${order.phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
