import { expect, test } from "vitest";
import { type Coupon, discountCents, parseCoupon, shareText } from "./coupon";

const coupon: Coupon = {
  code: "WELCOME10",
  kind: "percent",
  value: 10,
  min_order_cents: 3500,
  ends_on: "2027-01-31",
};

// The same cases as in api/tests/test_coupons.py.
test.each([
  ["percent", 10, 3500, 200, 350],
  ["percent", 10, 3476, 200, 348],
  ["percent", 10, 3475, 200, 348],
  ["percent", 10, 3474, 200, 347],
  ["percent", 100, 3500, 200, 3500],
  ["fixed", 500, 3500, 200, 500],
  ["fixed", 5000, 3500, 200, 3500],
  ["free_delivery", 0, 3500, 200, 200],
  ["free_delivery", 0, 3500, 0, 0],
] as const)("%s %i on %i + %i", (kind, value, goods, fee, discount) => {
  expect(discountCents({ kind, value }, goods, fee)).toBe(discount);
});

test("a saved coupon is read back, anything else is ignored", () => {
  expect(parseCoupon(JSON.stringify(coupon))).toEqual(coupon);
  for (const raw of [
    null,
    "{broken",
    "null",
    "[]",
    '{"code":"X"}',
    '{"code":1,"kind":"percent"}',
  ]) {
    expect(parseCoupon(raw)).toBeNull();
  }
});

test("the message to share names the offer and never a product", () => {
  expect(shareText(coupon, "en", "https://shop.example")).toBe(
    "10% off your next Korbfrisch order.\nFrom €35.00, until 31 January 2027.\nhttps://shop.example/en/c/WELCOME10",
  );
  expect(
    shareText(
      { ...coupon, kind: "free_delivery", min_order_cents: null },
      "de",
      "https://shop.example",
    ),
  ).toBe(
    "Kostenlose Lieferung für deine nächste Bestellung bei Korbfrisch.\nBis 31. Januar 2027.\nhttps://shop.example/de/c/WELCOME10",
  );
});
