import { expect, test } from "vitest";
import { orderableAgain, parseBasket, setQuantity, summarise } from "./basket";
import type { Coupon } from "./coupon";
import { catalogue, karahi, masala, muttonCurry } from "./fixtures";

test("totals of a normal basket", () => {
  const s = summarise({ [karahi.id]: 2, [muttonCurry.id]: 1, [masala.id]: 1 }, catalogue);
  expect([s.count, s.subtotalCents, s.totalCents, s.missingCents]).toEqual([4, 3476, 3676, 0]);
  expect(s.canCheckout).toBe(true);
});

test("below the minimum order", () => {
  const s = summarise({ [masala.id]: 1 }, catalogue);
  expect(s.missingCents).toBe(2821);
  expect(s.canCheckout).toBe(false);
});

test("a removed item stays visible, costs nothing and blocks checkout", () => {
  const s = summarise({ "99999": 1, [muttonCurry.id]: 2 }, catalogue);
  expect(s.lines.find((l) => l.optionId === 99999)?.orderable).toBe(false);
  expect([s.count, s.subtotalCents, s.missingCents]).toEqual([2, 3398, 0]);
  expect(s.canCheckout).toBe(false);
});

test("a sold-out product blocks checkout", () => {
  const soldOut = {
    ...catalogue,
    products: catalogue.products.map((p) => (p.slug === "mutton" ? { ...p, available: false } : p)),
  };
  const s = summarise({ [muttonCurry.id]: 2 }, soldOut);
  expect(s.lines[0].orderable).toBe(false);
  expect(s.canCheckout).toBe(false);
});

test("an empty basket cannot be checked out", () => {
  const free = { ...catalogue, settings: { ...catalogue.settings, min_order_cents: 0 } };
  expect(summarise({}, free).canCheckout).toBe(false);
});

test("quantities stay between 0 and 20", () => {
  expect(setQuantity({ "1": 1 }, 1, 0)).toEqual({});
  expect(setQuantity({}, 1, 50)).toEqual({ "1": 20 });
  expect(setQuantity({ "1": 1 }, 2, 3)).toEqual({ "1": 1, "2": 3 });
});

test("bad stored data gives an empty or cleaned basket", () => {
  expect(parseBasket("{broken")).toEqual({});
  expect(parseBasket(null)).toEqual({});
  expect(parseBasket("[1,2]")).toEqual({});
  expect(parseBasket('{"1":2,"2":-1,"3":"x","abc":1,"4":99,"5":1.5}')).toEqual({ "1": 2, "4": 20 });
});

test("ordering again leaves out what cannot be ordered any more", () => {
  const soldOut = {
    ...catalogue,
    products: catalogue.products.map((p) => (p.slug === "mutton" ? { ...p, available: false } : p)),
  };
  const last = { [karahi.id]: 2, [muttonCurry.id]: 1, "99999": 1 };
  expect(orderableAgain(last, soldOut)).toEqual({ [karahi.id]: 2 });
  expect(orderableAgain({ [muttonCurry.id]: 1 }, soldOut)).toEqual({});
});

const withFree = (free: number | null, fee = 200) => ({
  ...catalogue,
  settings: { ...catalogue.settings, free_delivery_from_cents: free, delivery_fee_cents: fee },
});

test.each([
  [3476, 200, 0, 0],
  [3477, 200, 200, 1],
  [null, 200, 200, null],
  [5000, 0, 0, null],
])("free delivery from %s with a fee of %s", (free, fee, deliveryCents, missing) => {
  const s = summarise({ [karahi.id]: 2, [muttonCurry.id]: 1, [masala.id]: 1 }, withFree(free, fee));
  expect([s.deliveryCents, s.freeDeliveryMissingCents]).toEqual([deliveryCents, missing]);
  expect(s.totalCents).toBe(3476 + deliveryCents);
});

const coupon = (more: Partial<Coupon>): Coupon => ({
  code: "WELCOME10",
  kind: "percent",
  value: 10,
  min_order_cents: null,
  ends_on: "2027-01-31",
  ...more,
});

test.each([
  [coupon({}), null, { discountCents: 348, missingCents: 0, state: "applied" }, 3328],
  [
    coupon({ kind: "fixed", value: 500 }),
    null,
    { discountCents: 500, missingCents: 0, state: "applied" },
    3176,
  ],
  [
    coupon({ kind: "free_delivery", value: 0 }),
    null,
    { discountCents: 200, missingCents: 0, state: "applied" },
    3476,
  ],
  [
    coupon({ kind: "free_delivery", value: 0 }),
    3000,
    { discountCents: 0, missingCents: 0, state: "free" },
    3476,
  ],
  [
    coupon({ min_order_cents: 3500 }),
    null,
    { discountCents: 0, missingCents: 24, state: "minimum" },
    3676,
  ],
])("a basket with the coupon %o", (used, free, expected, total) => {
  const basket = { [karahi.id]: 2, [muttonCurry.id]: 1, [masala.id]: 1 };
  const s = summarise(basket, withFree(free), used);
  expect(s.coupon).toEqual({ code: "WELCOME10", ...expected });
  expect(s.totalCents).toBe(total);
});
