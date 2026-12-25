import type { Locale } from "@/lib/api";
import { type Basket, deliveryFee, parseBasket } from "@/lib/basket";
import { type CheckoutDraft, EMPTY_DRAFT, parseDraft } from "@/lib/checkout";
import { type Coupon, discountCents, parseCoupon } from "@/lib/coupon";
import { type OrderOptions, type OrderSource, SOURCES } from "./types";

export type NewOrder = CheckoutDraft & {
  basket: Basket;
  source: OrderSource;
  locale: Locale;
  coupon: Coupon | null;
};

export const EMPTY_ORDER: NewOrder = {
  ...EMPTY_DRAFT,
  basket: {},
  source: "whatsapp_chat",
  locale: "de",
  coupon: null,
};

export function parseNewOrder(raw: string | null): NewOrder {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw ?? "") ?? {};
  } catch {
    return EMPTY_ORDER;
  }
  return {
    ...parseDraft(raw),
    basket: parseBasket(JSON.stringify(data.basket ?? null)),
    source: SOURCES.find((source) => source === data.source) ?? EMPTY_ORDER.source,
    locale: data.locale === "en" ? "en" : "de",
    coupon: parseCoupon(JSON.stringify(data.coupon ?? null)),
  };
}

/** Sold-out items and any coupon count here, because the founder may still allow them. */
export function orderTotals(basket: Basket, options: OrderOptions, coupon: Coupon | null = null) {
  const prices = new Map(
    options.products.flatMap((p) => p.options.map((o) => [o.id, o.price_cents] as const)),
  );
  const items = Object.entries(basket)
    .map(([id, quantity]) => ({ option_id: Number(id), quantity }))
    .filter((item) => prices.has(item.option_id));
  const subtotalCents = items.reduce(
    (sum, item) => sum + (prices.get(item.option_id) ?? 0) * item.quantity,
    0,
  );
  const deliveryCents = deliveryFee(subtotalCents, options);
  const discount = coupon ? discountCents(coupon, subtotalCents, deliveryCents) : 0;
  return {
    items,
    subtotalCents,
    deliveryCents,
    discountCents: discount,
    totalCents: subtotalCents + deliveryCents - discount,
  };
}
