import { createTranslator } from "next-intl";
import de from "@/messages/de.json";
import en from "@/messages/en.json";
import type { Locale, Order } from "./api";
import { withText } from "./contact";
import { formatDay, formatMoney } from "./format";

/** The message never lists items or customer details. See section 8 of the version 1 spec. */
export function whatsappUrl(chat: string, order: Order, locale: Locale): string {
  const t = createTranslator({ locale, messages: locale === "de" ? de : en, namespace: "whatsapp" });
  const text = t("message", {
    number: order.number,
    day: formatDay(order.delivery_date, locale),
    total: formatMoney(order.estimated_total_cents, locale),
  });
  return withText(chat, text);
}
