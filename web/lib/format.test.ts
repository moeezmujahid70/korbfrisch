import { expect, test } from "vitest";
import { chicken, karahi, rice, riceOption } from "./fixtures";
import { formatDate, formatDateOf, formatDay, formatDeadline, formatMoney, formatPack, formatPerKg, itemName } from "./format";

const plain = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

test("money", () => {
  expect(plain(formatMoney(799, "en"))).toBe("€7.99");
  expect(plain(formatMoney(799, "de"))).toBe("7,99 €");
});

test("price per kg or litre", () => {
  expect(plain(formatPerKg(260, "g", "en"))).toBe("€2.60/kg");
  expect(plain(formatPerKg(260, "ml", "de"))).toBe("2,60 €/l");
});

test("pack size", () => {
  expect(plain(formatPack(1000, "g", "en"))).toBe("1 kg");
  expect(plain(formatPack(50, "g", "en"))).toBe("50 g");
  expect(plain(formatPack(1500, "ml", "de"))).toBe("1,5 l");
});

test("delivery day", () => {
  expect(formatDay("2027-01-12", "en")).toBe("Tuesday, 12 January");
  expect(formatDay("2027-01-12", "de")).toBe("Dienstag, 12. Januar");
});

test("deadline in Berlin time", () => {
  expect(formatDeadline("2027-01-11T17:00:00Z", "en")).toBe("Monday 11 January, 6 pm");
  expect(formatDeadline("2027-01-11T17:00:00Z", "de")).toBe("Montag, 11. Januar, 18 Uhr");
  expect(formatDeadline("2027-07-05T15:30:00Z", "en")).toBe("Monday 5 July, 5:30 pm");
  expect(formatDeadline("2027-07-05T15:30:00Z", "de")).toBe("Montag, 5. Juli, 17:30 Uhr");
});

test("item name", () => {
  expect(itemName(chicken, karahi, "en")).toBe("Chicken, karahi cut");
  expect(itemName(chicken, karahi, "de")).toBe("Hähnchen, Karahi-Schnitt");
  expect(itemName(rice, riceOption, "en")).toBe("Basmati rice");
});

test("a date with its year", () => {
  expect(formatDate("2027-03-01", "de")).toBe("1. März 2027");
  expect(formatDate("2027-03-01", "en")).toBe("1 March 2027");
});

test("a moment becomes the date in Berlin", () => {
  expect(formatDateOf("2027-01-12T23:30:00Z", "en")).toBe("13 January 2027");
  expect(formatDateOf("2027-01-12T23:30:00Z", "de")).toBe("13. Januar 2027");
});
