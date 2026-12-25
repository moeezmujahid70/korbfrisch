import { createTranslator } from "next-intl";
import de from "@/messages/de.json";
import en from "@/messages/en.json";
import type { Locale } from "./api";
import { formatDate, formatMoney } from "./format";

export const COUPON_KINDS = ["percent", "fixed", "free_delivery"] as const;
export type CouponKind = (typeof COUPON_KINDS)[number];

export type Coupon = {
  code: string;
  kind: CouponKind;
  /** Percent or cents. */
  value: number;
  min_order_cents: number | null;
  ends_on: string;
};

export const COUPON_REASONS = [
  "unknown",
  "not_started",
  "ended",
  "used_up",
  "used_phone",
  "minimum",
] as const;
export type CouponReason = (typeof COUPON_REASONS)[number];

export const couponReason = (value: unknown): CouponReason =>
  COUPON_REASONS.find((reason) => reason === value) ?? "unknown";

/** A preview. The API calculates the discount that is saved in the same way. */
export function discountCents(
  { kind, value }: Pick<Coupon, "kind" | "value">,
  goodsCents: number,
  deliveryCents: number,
): number {
  if (kind === "percent") return Math.floor((goodsCents * value + 50) / 100);
  if (kind === "fixed") return Math.min(value, goodsCents);
  return deliveryCents;
}

export function parseCoupon(raw: string | null): Coupon | null {
  let data: Record<string, unknown>;
  try {
    data = JSON.parse(raw ?? "") ?? {};
  } catch {
    return null;
  }
  const kind = COUPON_KINDS.find((k) => k === data.kind);
  const { code, value, min_order_cents: minimum, ends_on: end } = data;
  if (!kind || typeof code !== "string" || !Number.isInteger(value) || typeof end !== "string") {
    return null;
  }
  return {
    code,
    kind,
    value: value as number,
    min_order_cents: Number.isInteger(minimum) ? (minimum as number) : null,
    ends_on: end,
  };
}

const translator = (locale: Locale) =>
  createTranslator({ locale, messages: locale === "de" ? de : en, namespace: "coupon" });

/** "10% off", "€5.00 off" or "Free delivery". */
export function offerText({ kind, value }: Pick<Coupon, "kind" | "value">, locale: Locale): string {
  return translator(locale)(`offer.${kind}`, { value, amount: formatMoney(value, locale) });
}

export function termsText(
  { min_order_cents: minimum, ends_on }: Pick<Coupon, "min_order_cents" | "ends_on">,
  locale: Locale,
): string {
  const t = translator(locale);
  const day = formatDate(ends_on, locale);
  return minimum === null
    ? t("until", { day })
    : t("fromUntil", { amount: formatMoney(minimum, locale), day });
}

export const couponLink = (code: string, locale: Locale, origin: string) =>
  `${origin}/${locale}/c/${code}`;

/** Never names products, because WhatsApp does not permit offers of raw meat. */
export function shareText(coupon: Coupon, locale: Locale, origin: string): string {
  const { kind, value } = coupon;
  return [
    translator(locale)(`share.${kind}`, { value, amount: formatMoney(value, locale) }),
    termsText(coupon, locale),
    couponLink(coupon.code, locale, origin),
  ].join("\n");
}
