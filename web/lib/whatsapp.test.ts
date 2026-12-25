import { expect, test } from "vitest";
import type { Order } from "./api";
import { whatsappUrl } from "./whatsapp";

const order: Order = {
  public_code: "abc",
  number: "KF-1042",
  source: "website_whatsapp",
  status: "new",
  delivery_date: "2027-01-15",
  payment_method: "cash",
  items: [],
  delivery_fee_cents: 200,
  coupon_code: null,
  estimated_discount_cents: 0,
  final_discount_cents: null,
  estimated_total_cents: 3676,
  final_total_cents: null,
};
const text = (url: string) => new URL(url).searchParams.get("text")?.replace(/\u00a0/g, " ");

test("English message", () => {
  const url = whatsappUrl("https://wa.me/4915100000000", order, "en");
  expect(url.startsWith("https://wa.me/4915100000000?text=")).toBe(true);
  expect(text(url)).toBe(
    "Hello Korbfrisch! I placed order KF-1042.\nDelivery: Friday, 15 January\nEstimated total: €36.76",
  );
});

test("German message", () => {
  expect(text(whatsappUrl("https://wa.me/4915100000000", order, "de"))).toBe(
    "Hallo Korbfrisch! Ich habe die Bestellung KF-1042 aufgegeben.\nLieferung: Freitag, 15. Januar\nVoraussichtlicher Gesamtbetrag: 36,76 €",
  );
});
