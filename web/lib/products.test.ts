import { expect, test } from "vitest";
import { chicken, karahi, mutton, muttonCurry } from "./fixtures";
import { categoriesOf, defaultOption, isSoldOut } from "./products";

test("the default option is used", () => {
  expect(defaultOption(chicken)).toBe(karahi);
});

test("when the default cut is sold out, the next available cut is shown", () => {
  const product = {
    ...chicken,
    options: [{ ...karahi, available: false }, chicken.options[1]],
  };
  expect(defaultOption(product).name_en).toBe("biryani cut");
  expect(isSoldOut(product)).toBe(false);
});

test("sold out when the product or all its cuts are unavailable", () => {
  expect(isSoldOut({ ...mutton, available: false })).toBe(true);
  expect(isSoldOut({ ...mutton, options: [{ ...muttonCurry, available: false }] })).toBe(true);
  expect(isSoldOut(mutton)).toBe(false);
});

test("only categories with products are listed, in shop order", () => {
  const products = [{ ...mutton, category: "masalas" as const }, chicken];
  expect(categoriesOf(products)).toEqual(["meat", "masalas"]);
});
