import { expect, test } from "vitest";
import { type Account, basketOf, detailsFrom, detailsOf, ownDraft } from "./account";
import type { OrderItem } from "./api";
import { EMPTY_DRAFT } from "./checkout";

const account: Account = {
  email: "alex@example.com",
  name: "Alex Muster",
  phone: "+4915123456789",
  address: "Musterstraße 1",
  room: null,
  payment_method: "bank_transfer",
};
const empty: Account = {
  email: "alex@example.com",
  name: null,
  phone: null,
  address: null,
  room: null,
  payment_method: null,
};
const typed = { ...EMPTY_DRAFT, name: "Sam", phone: "0151", address: "Elsewhere 2", room: "9" };

test("saved details replace everything typed before, so two addresses never mix", () => {
  expect({ ...typed, ...detailsFrom(account) }).toEqual({
    ...EMPTY_DRAFT,
    filledFor: "alex@example.com",
    email: "alex@example.com",
    name: "Alex Muster",
    phone: "+4915123456789",
    address: "Musterstraße 1",
    room: "",
    paymentMethod: "bank_transfer",
  });
});

test("a new account keeps what was typed", () => {
  expect({ ...typed, ...detailsFrom(empty) }).toEqual({
    ...typed,
    filledFor: "alex@example.com",
    email: "alex@example.com",
  });
});

test("details of an order can be saved", () => {
  expect(detailsOf(typed)).toEqual({
    name: "Sam",
    phone: "0151",
    address: "Elsewhere 2",
    room: "9",
    payment_method: "cash",
  });
});

test("the basket of an earlier order", () => {
  const item = (option_id: number, quantity: number) =>
    ({ option_id, quantity }) as OrderItem & { option_id: number };
  expect(basketOf([item(3, 2), item(5, 1)])).toEqual({ 3: 2, 5: 1 });
});

test("a draft only stays with the person it belongs to", () => {
  const mine = { ...typed, ...detailsFrom(account) };
  const other = { ...empty, email: "sam@example.com" };
  expect(ownDraft(typed, null)).toBe(typed);
  expect(ownDraft(mine, account)).toBe(mine);
  expect(ownDraft(mine, null)).toEqual(EMPTY_DRAFT);
  expect(ownDraft(mine, other)).toEqual({ ...EMPTY_DRAFT, ...detailsFrom(other) });
  expect(ownDraft(typed, other)).toEqual({ ...typed, ...detailsFrom(other) });
});
