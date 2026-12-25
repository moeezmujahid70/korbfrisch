import type { Locale } from "@/lib/api";
import type { CouponKind } from "@/lib/coupon";
import { euroText, parseEuro } from "./money";
import type { AdminCoupon } from "./types";

export type CouponForm = {
  code: string;
  kind: CouponKind;
  value: string;
  min_order_cents: string;
  starts_on: string;
  ends_on: string;
  max_uses: string;
  max_uses_per_phone: string;
  note: string;
};
export type CouponField = keyof CouponForm;

export function toCouponForm(coupon: AdminCoupon, locale: Locale): CouponForm {
  const { kind, value, min_order_cents: minimum } = coupon;
  return {
    code: coupon.code,
    kind,
    value: kind === "fixed" ? euroText(value, locale) : String(value),
    min_order_cents: minimum === null ? "" : euroText(minimum, locale),
    starts_on: coupon.starts_on,
    ends_on: coupon.ends_on,
    max_uses: coupon.max_uses?.toString() ?? "",
    max_uses_per_phone: coupon.max_uses_per_phone?.toString() ?? "",
    note: coupon.note ?? "",
  };
}

/** Percent or cents, or null while it makes no sense. */
export function readValue(kind: CouponKind, text: string): number | null {
  if (kind === "free_delivery") return 0;
  if (kind === "fixed") {
    const cents = parseEuro(text);
    return cents !== null && cents >= 1 && cents <= 50_000 ? cents : null;
  }
  const percent = /^(\d{1,3})\s*%?$/.exec(text.trim());
  const value = percent ? Number(percent[1]) : 0;
  return value >= 1 && value <= 100 ? value : null;
}

/** What is sent, and the fields that make no sense. An empty limit switches it off. */
export function readCouponForm(form: CouponForm) {
  const wrong: CouponField[] = [];
  const count = (key: "max_uses" | "max_uses_per_phone", most: number) => {
    const text = form[key].trim();
    if (!text) return null;
    const value = /^\d{1,6}$/.test(text) ? Number(text) : 0;
    if (value < 1 || value > most) wrong.push(key);
    return value;
  };
  const code = form.code.replace(/[\s-]/g, "");
  if (code && !/^[a-z0-9]{4,20}$/i.test(code)) wrong.push("code");
  const value = readValue(form.kind, form.value);
  if (value === null) wrong.push("value");
  const minimum = form.min_order_cents.trim() ? parseEuro(form.min_order_cents) : null;
  if (form.min_order_cents.trim() && (minimum === null || minimum < 1 || minimum > 50_000)) {
    wrong.push("min_order_cents");
  }
  if (!form.starts_on) wrong.push("starts_on");
  if (!form.ends_on || form.ends_on < form.starts_on) wrong.push("ends_on");
  const terms = {
    min_order_cents: minimum,
    starts_on: form.starts_on,
    ends_on: form.ends_on,
    max_uses: count("max_uses", 100_000),
    max_uses_per_phone: count("max_uses_per_phone", 1000),
    note: form.note,
  };
  return { terms, offer: { code: form.code, kind: form.kind, value }, wrong };
}
