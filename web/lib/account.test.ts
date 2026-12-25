import { expect, test } from "vitest";
import {
  type Account,
  type AccountOrder,
  addressChoices,
  basketOf,
  chosenAddress,
  detailsFrom,
  detailsOf,
  ownDraft,
  splitOrders,
} from "./account";
import type { OrderItem } from "./api";
import { EMPTY_DRAFT } from "./checkout";

const account: Account = {
  email: "alex@example.com",
  name: "Alex Muster",
  phone: "+4915123456789",
  address: "Musterstraße 1",
  room: null,
  payment_method: "bank_transfer",
  addresses: [],
};
const empty: Account = {
  email: "alex@example.com",
  name: null,
  phone: null,
  address: null,
  room: null,
  payment_method: null,
  addresses: [],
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

test("current orders are open and not delivered on an earlier day", () => {
  const order = (number: string, status: AccountOrder["status"], delivery_date: string) =>
    ({ number, status, delivery_date }) as AccountOrder;
  const orders = [
    order("later", "new", "2027-01-09"),
    order("today", "packed", "2027-01-02"),
    order("cancelled", "cancelled", "2027-01-09"),
    order("forgotten", "confirmed", "2027-01-01"),
    order("done", "delivered", "2027-01-02"),
  ];
  const { current, earlier } = splitOrders(orders, "2027-01-02");
  expect(current.map((o) => o.number)).toEqual(["later", "today"]);
  expect(earlier.map((o) => o.number)).toEqual(["cancelled", "forgotten", "done"]);
});

test("addresses to choose from", () => {
  const work = { label: "Work", address: "Arbeitsweg 2", room: "3" };
  expect(addressChoices(account)).toEqual([]);
  expect(addressChoices({ ...account, addresses: [work] })).toEqual([
    { label: null, address: "Musterstraße 1", room: null, main: true },
    { ...work, main: false },
  ]);
  expect(addressChoices({ ...empty, addresses: [work] })).toEqual([{ ...work, main: false }]);

  const choices = addressChoices({ ...account, addresses: [work, work] });
  expect(chosenAddress(choices, { ...typed, address: "Musterstraße 1", room: "" })).toBe(0);
  expect(chosenAddress(choices, { ...typed, address: "Arbeitsweg 2", room: "3" })).toBe(1);
  expect(chosenAddress(choices, { ...typed, address: "Arbeitsweg 2", room: "4" })).toBe(-1);
});
