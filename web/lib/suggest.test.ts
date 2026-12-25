import { expect, test } from "vitest";
import { biryaniMasala, catalogue, chicken, masala, mutton, rice } from "./fixtures";
import { matchesFor, suggestionsFor } from "./suggest";

const slugs = (products: { slug: string }[]) => products.map((p) => p.slug);

const shop = {
  ...catalogue,
  products: [
    { ...chicken, goes_with: [rice.id, biryaniMasala.id] },
    { ...mutton, goes_with: [biryaniMasala.id, rice.id] },
    rice,
    biryaniMasala,
  ],
};

test("matches keep the chosen order", () => {
  expect(slugs(matchesFor(shop.products[1], shop))).toEqual(["biryani-masala", "basmati-rice"]);
  expect(matchesFor(rice, shop)).toEqual([]);
});

test("hidden and sold-out matches are left out", () => {
  const products = shop.products
    .filter((p) => p.slug !== "biryani-masala")
    .map((p) => (p.slug === "basmati-rice" ? { ...p, available: false } : p));
  expect(matchesFor(shop.products[1], { ...shop, products })).toEqual([]);
});

test("the basket suggests each match once and nothing that is already in it", () => {
  const chickenAndMutton = { "1": 1, "3": 1 };
  expect(slugs(suggestionsFor(chickenAndMutton, shop))).toEqual(["basmati-rice", "biryani-masala"]);
  expect(slugs(suggestionsFor({ ...chickenAndMutton, [masala.id]: 1 }, shop))).toEqual([
    "basmati-rice",
  ]);
  expect(suggestionsFor({}, shop)).toEqual([]);
  expect(suggestionsFor({ "99999": 1 }, shop)).toEqual([]);
});

test("the basket shows two suggestions at most, so the form stays close", () => {
  const products = [
    { ...chicken, goes_with: [mutton.id, rice.id, biryaniMasala.id] },
    ...shop.products.slice(1),
  ];
  expect(slugs(suggestionsFor({ "1": 1 }, { ...shop, products }))).toEqual(["mutton", "basmati-rice"]);
  expect(matchesFor(products[0], { ...shop, products })).toHaveLength(3);
});
