import type { Catalogue, Product, ProductOption, ShopSettings } from "./api";
import { type Coupon, discountCents } from "./coupon";
import { isSoldOut } from "./products";

export const MAX_QUANTITY = 20;

/** Option id to quantity. */
export type Basket = Record<string, number>;

export type BasketLine = {
  optionId: number;
  product?: Product;
  option?: ProductOption;
  quantity: number;
  lineCents: number;
  orderable: boolean;
};

export type BasketSummary = {
  lines: BasketLine[];
  count: number;
  subtotalCents: number;
  deliveryCents: number;
  /** Null when free delivery is not offered. */
  freeDeliveryMissingCents: number | null;
  /** The coupon on this phone, and whether it counts for this basket. */
  coupon: {
    code: string;
    discountCents: number;
    missingCents: number;
    /** "free": delivery costs nothing anyway, so the coupon is kept for later. */
    state: "applied" | "minimum" | "free";
  } | null;
  totalCents: number;
  missingCents: number;
  canCheckout: boolean;
};

export function setQuantity(basket: Basket, optionId: number, quantity: number): Basket {
  const next = { ...basket };
  if (quantity <= 0) delete next[optionId];
  else next[optionId] = Math.min(quantity, MAX_QUANTITY);
  return next;
}

type Fees = Pick<ShopSettings, "delivery_fee_cents" | "free_delivery_from_cents">;

/** A preview. The API calculates the fee that is saved in the same way. */
export function deliveryFee(goodsCents: number, fees: Fees): number {
  const from = fees.free_delivery_from_cents;
  return from !== null && goodsCents >= from ? 0 : fees.delivery_fee_cents;
}

/** The amount to advertise. Nothing when delivery costs nothing anyway. */
export const freeDeliveryFrom = (fees: Fees): number | null =>
  fees.delivery_fee_cents > 0 ? fees.free_delivery_from_cents : null;

function couponUse(
  coupon: Coupon,
  goodsCents: number,
  deliveryCents: number,
): BasketSummary["coupon"] {
  const { code } = coupon;
  const missingCents = Math.max(0, (coupon.min_order_cents ?? 0) - goodsCents);
  if (missingCents > 0) return { code, discountCents: 0, missingCents, state: "minimum" };
  const discount = discountCents(coupon, goodsCents, deliveryCents);
  return { code, discountCents: discount, missingCents, state: discount > 0 ? "applied" : "free" };
}

/** Items that cannot be ordered stay in the list but are not counted. */
export function summarise(
  basket: Basket,
  catalogue: Catalogue,
  coupon: Coupon | null = null,
): BasketSummary {
  const lines = Object.entries(basket).map(([id, quantity]): BasketLine => {
    const optionId = Number(id);
    const product = catalogue.products.find((p) => p.options.some((o) => o.id === optionId));
    const option = product?.options.find((o) => o.id === optionId);
    const orderable = !!product && !!option && option.available && !isSoldOut(product);
    return {
      optionId,
      product,
      option,
      quantity,
      lineCents: orderable ? option.price_cents * quantity : 0,
      orderable,
    };
  });
  const orderable = lines.filter((line) => line.orderable);
  const subtotalCents = orderable.reduce((sum, line) => sum + line.lineCents, 0);
  const missingCents = Math.max(0, catalogue.settings.min_order_cents - subtotalCents);
  const deliveryCents = deliveryFee(subtotalCents, catalogue.settings);
  const freeFrom = freeDeliveryFrom(catalogue.settings);
  const used = coupon && couponUse(coupon, subtotalCents, deliveryCents);
  return {
    lines,
    count: orderable.reduce((sum, line) => sum + line.quantity, 0),
    subtotalCents,
    deliveryCents,
    freeDeliveryMissingCents: freeFrom === null ? null : Math.max(0, freeFrom - subtotalCents),
    coupon: used,
    totalCents: subtotalCents + deliveryCents - (used?.discountCents ?? 0),
    missingCents,
    canCheckout: lines.length > 0 && orderable.length === lines.length && missingCents === 0,
  };
}

/** An earlier basket without the items that are sold out or gone. */
export function orderableAgain(last: Basket, catalogue: Catalogue): Basket {
  return Object.fromEntries(
    summarise(last, catalogue)
      .lines.filter((line) => line.orderable)
      .map((line) => [line.optionId, line.quantity]),
  );
}

export function parseBasket(raw: string | null): Basket {
  let data: unknown;
  try {
    data = JSON.parse(raw ?? "");
  } catch {
    return {};
  }
  if (typeof data !== "object" || data === null || Array.isArray(data)) return {};
  return Object.entries(data).reduce<Basket>(
    (basket, [id, quantity]) =>
      /^\d+$/.test(id) && Number.isInteger(quantity)
        ? setQuantity(basket, Number(id), quantity)
        : basket,
    {},
  );
}
