import { expect, test } from "vitest";
import { type CouponForm, readCouponForm, readValue } from "./coupon-form";

const form: CouponForm = {
  code: "",
  kind: "percent",
  value: "10",
  min_order_cents: "35,00",
  starts_on: "2027-01-01",
  ends_on: "2027-01-31",
  max_uses: "",
  max_uses_per_phone: "1",
  note: "",
};

test("a complete form", () => {
  expect(readCouponForm(form)).toEqual({
    offer: { code: "", kind: "percent", value: 10 },
    terms: {
      min_order_cents: 3500,
      starts_on: "2027-01-01",
      ends_on: "2027-01-31",
      max_uses: null,
      max_uses_per_phone: 1,
      note: "",
    },
    wrong: [],
  });
});

test.each([
  [{ code: "abc" }, "code"],
  [{ code: "10%OFF" }, "code"],
  [{ value: "0" }, "value"],
  [{ value: "101" }, "value"],
  [{ value: "7.5" }, "value"],
  [{ kind: "fixed", value: "500.01" }, "value"],
  [{ min_order_cents: "abc" }, "min_order_cents"],
  [{ starts_on: "" }, "starts_on"],
  [{ ends_on: "2026-12-31" }, "ends_on"],
  [{ max_uses: "0" }, "max_uses"],
  [{ max_uses_per_phone: "1.5" }, "max_uses_per_phone"],
] as [Partial<CouponForm>, string][])("%o is wrong", (change, field) => {
  expect(readCouponForm({ ...form, ...change }).wrong).toEqual([field]);
});

test("the value depends on the type", () => {
  expect(readValue("percent", "10 %")).toBe(10);
  expect(readValue("fixed", "5,50")).toBe(550);
  expect(readValue("free_delivery", "")).toBe(0);
});
