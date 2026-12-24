import { expect, test } from "vitest";
import { catalogue } from "./fixtures";
import { searchProducts } from "./search";

const find = (query: string) => searchProducts(catalogue.products, query).map((p) => p.slug);

test("finds German and English names, ignoring case", () => {
  expect(find("hähnchen")).toEqual(["chicken"]);
  expect(find("CHICKEN")).toEqual(["chicken"]);
});

test("umlauts can be typed without dots", () => {
  expect(find("hahnchen")).toEqual(["chicken"]);
  expect(find("haehnchen")).toEqual(["chicken"]);
});

test("finds cut names, and every word must match", () => {
  expect(find("biryani")).toEqual(["chicken", "biryani-masala"]);
  expect(find("chicken biryani")).toEqual(["chicken"]);
});

test("an empty search shows everything", () => {
  expect(find("  ")).toHaveLength(4);
});
