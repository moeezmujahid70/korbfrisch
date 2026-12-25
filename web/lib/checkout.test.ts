import { expect, test } from "vitest";
import {
  type CheckoutDraft,
  EMPTY_DRAFT,
  isUnanswered,
  parseDraft,
  validateDraft,
  withToken,
} from "./checkout";

const draft: CheckoutDraft = {
  ...EMPTY_DRAFT,
  name: "Alex Muster",
  phone: "0151 23456789",
  address: "Example Dorm",
  deliveryDayId: 1,
};
const failing = (changes: Partial<CheckoutDraft>) =>
  Object.keys(validateDraft({ ...draft, ...changes })).sort();

test("complete details are valid", () => {
  expect(failing({})).toEqual([]);
  expect(failing({ email: "alex@example.com" })).toEqual([]);
});

test("missing details are reported", () => {
  expect(failing({ name: " ", phone: "", address: "" })).toEqual(["address", "name", "phone"]);
  expect(failing({ deliveryDayId: null })).toEqual(["deliveryDayId"]);
});

test("obviously wrong phone and email are reported", () => {
  expect(failing({ phone: "123" })).toEqual(["phone"]);
  expect(failing({ phone: "call me" })).toEqual(["phone"]);
  expect(failing({ email: "alex@" })).toEqual(["email"]);
});

test("a retry of the same order keeps its token, an edited order gets a new one", () => {
  const first = withToken(draft, { "1": 2 });
  expect(first.clientToken).toMatch(/^[0-9a-f-]{36}$/);
  expect(withToken(first, { "1": 2 }).clientToken).toBe(first.clientToken);
  expect(withToken(first, { "1": 3 }).clientToken).not.toBe(first.clientToken);
  expect(withToken({ ...first, address: "Other" }, { "1": 2 }).clientToken).not.toBe(
    first.clientToken,
  );
});

test("the same order with another coupon is a different order", () => {
  const first = withToken(draft, { "1": 2 }, "WELCOME10");
  expect(withToken(first, { "1": 2 }, "WELCOME10").clientToken).toBe(first.clientToken);
  expect(withToken(first, { "1": 2 }).clientToken).not.toBe(first.clientToken);
  const sent = { ...first, unanswered: first.clientToken };
  expect(isUnanswered(sent, { "1": 2 }, "WELCOME10")).toBe(true);
  expect(isUnanswered(sent, { "1": 2 })).toBe(false);
});

test("accepting a new total does not make it a different order", () => {
  const first = withToken({ ...draft, agreedTotalCents: 3676 }, { "1": 2 });
  expect(withToken({ ...first, agreedTotalCents: 3776 }, { "1": 2 }).clientToken).toBe(
    first.clientToken,
  );
});

test("bad stored data gives an empty draft", () => {
  expect(parseDraft("{broken")).toEqual(EMPTY_DRAFT);
  expect(parseDraft('{"name":5,"phone":"0151","paymentMethod":"gold"}')).toEqual({
    ...EMPTY_DRAFT,
    phone: "0151",
  });
  expect(parseDraft(JSON.stringify(draft))).toEqual(draft);
});

test("an order without an answer is recognised until its content changes", () => {
  const sent = withToken({ ...EMPTY_DRAFT, name: "Alex" }, { "1": 1 });
  const waiting = { ...sent, unanswered: sent.clientToken };
  expect(isUnanswered(sent, { "1": 1 })).toBe(false);
  expect(isUnanswered(parseDraft(JSON.stringify(waiting)), { "1": 1 })).toBe(true);
  expect(withToken(waiting, { "1": 1 }).clientToken).toBe(sent.clientToken);
  expect(isUnanswered(waiting, { "1": 2 })).toBe(false);
  expect(isUnanswered({ ...waiting, name: "Sam" }, { "1": 1 })).toBe(false);
});
