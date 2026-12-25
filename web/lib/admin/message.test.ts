import { expect, test } from "vitest";
import { customerMessageUrl } from "./message";
import type { AdminOrder } from "./types";

const order: AdminOrder = {
  id: 1,
  number: "KF-1042",
  name: "Alex Muster",
  phone: "+4915123456789",
  email: null,
  address: "Musterstraße 1",
  room: null,
  note: null,
  source: "website",
  status: "confirmed",
  paid: false,
  locale: "de",
  public_code: "abc",
  payment_method: "cash",
  delivery_date: "2027-01-01",
  delivery_fee_cents: 200,
  coupon_code: null,
  coupon_kind: null,
  coupon_value: null,
  estimated_discount_cents: 0,
  final_discount_cents: null,
  estimated_total_cents: 3676,
  total_cents: 3676,
  is_final: false,
  created_at: "2026-12-30T10:00:00Z",
  items: [
    {
      id: 1,
      category: "meat",
      name_de: "Hammelfleisch",
      name_en: "Mutton",
      option_name_de: "Curry-Schnitt",
      option_name_en: "curry cut",
      pack_amount: 1000,
      pack_unit: "g",
      unit_price_cents: 1699,
      quantity: 1,
      final_weight_g: null,
      final_price_cents: null,
    },
  ],
};
const text = (url: string) => new URL(url).searchParams.get("text")?.replace(/\u00a0/g, " ");

test("uses the customer's language and has no personal details", () => {
  const url = customerMessageUrl(order);
  expect(url).toMatch(/^https:\/\/wa\.me\/4915123456789\?text=/);
  expect(text(url)).toBe(
    "Korbfrisch: Deine Bestellung KF-1042 ist bestätigt.\nLieferung: Freitag, 1. Januar\nGesamt: 36,76 € (voraussichtlich)\nZahlung: Bar",
  );
  for (const secret of [order.name, order.address, order.phone, order.items[0].name_de]) {
    expect(text(url)).not.toContain(secret);
  }
});

test("a final total is not called estimated", () => {
  const url = customerMessageUrl({ ...order, locale: "en", total_cents: 3812, is_final: true });
  expect(text(url)).toBe(
    "Korbfrisch: Your order KF-1042 is confirmed.\nDelivery: Friday, 1 January\nTotal: €38.12\nPayment: Cash",
  );
});
