import { expect, test } from "vitest";
import { chicken, rice } from "@/lib/fixtures";
import { withToken } from "@/lib/checkout";
import { EMPTY_ORDER, orderTotals, parseNewOrder } from "./new-order";
import type { OrderOptions } from "./types";

const options: OrderOptions = {
  products: [{ ...chicken, available: false }, rice],
  delivery_days: [],
  min_order_cents: 3000,
  delivery_fee_cents: 200,
  free_delivery_from_cents: null,
};

test("broken data gives an empty draft", () => {
  for (const raw of [null, "", "{", "[]", "null", "5"]) {
    expect(parseNewOrder(raw)).toEqual(EMPTY_ORDER);
  }
  expect(EMPTY_ORDER).toMatchObject({ source: "whatsapp_chat", locale: "de", basket: {} });
});

test("a saved draft survives, without values that make no sense", () => {
  const draft = { ...EMPTY_ORDER, name: "Alex", locale: "en", basket: { "1": 2 }, deliveryDayId: 4 };
  expect(parseNewOrder(JSON.stringify(draft))).toEqual(draft);
  expect(parseNewOrder(JSON.stringify({ ...draft, source: "x", locale: "fr" }))).toEqual({
    ...draft,
    source: "whatsapp_chat",
    locale: "de",
  });
});

test("only changed content gets a new token", () => {
  const first = withToken({ ...EMPTY_ORDER, name: "Alex" }, { "1": 1 });
  expect(withToken(first, { "1": 1 }).clientToken).toBe(first.clientToken);
  expect(withToken(first, { "1": 2 }).clientToken).not.toBe(first.clientToken);
  expect(withToken({ ...first, source: "website" }, { "1": 1 }).clientToken).not.toBe(
    first.clientToken,
  );
});

test("sold-out items count, removed items are left out", () => {
  expect(orderTotals({ "1": 2, "4": 1, "99": 3 }, options)).toEqual({
    items: [
      { option_id: 1, quantity: 2 },
      { option_id: 4, quantity: 1 },
    ],
    subtotalCents: 2 * 799 + 1299,
    deliveryCents: 200,
    discountCents: 0,
    totalCents: 2 * 799 + 1299 + 200,
  });
});

test.each([
  [2897, 0, 2897],
  [2898, 200, 3097],
])("free delivery from %s", (free_delivery_from_cents, deliveryCents, totalCents) => {
  const totals = orderTotals({ "1": 2, "4": 1 }, { ...options, free_delivery_from_cents });
  expect(totals).toMatchObject({ deliveryCents, totalCents });
});
