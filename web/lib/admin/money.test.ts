import { expect, test } from "vitest";
import { finalPriceCents, parseEuro, parseGrams } from "./money";

test.each([
  ["7,99", 799],
  ["7.99", 799],
  ["12", 1200],
  ["0,5", 50],
  [" 7,99 € ", 799],
  ["1.299", null],
  ["1,299", null],
  ["-3", null],
  ["", null],
  ["abc", null],
  ["7,9,9", null],
])("parseEuro(%s) is %s", (text, cents) => expect(parseEuro(text)).toBe(cents));

test.each([
  ["1080", 1080],
  [" 950 g", 950],
  ["0", null],
  ["1,08", null],
  ["100001", null],
  ["", null],
])("parseGrams(%s) is %s", (text, grams) => expect(parseGrams(text)).toBe(grams));

// The same examples as in the API tests, so the preview matches the saved price.
test.each([
  [1699, 1000, 1080, 1835],
  [799, 1000, 950, 759],
  [1299, 5000, 5000, 1299],
  [1, 1000, 500, 1],
])("%s cents per %s g, packed %s g", (price, pack, grams, expected) =>
  expect(finalPriceCents(price, pack, grams)).toBe(expected),
);
