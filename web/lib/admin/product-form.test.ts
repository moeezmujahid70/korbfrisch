import { expect, test } from "vitest";
import { chicken } from "@/lib/fixtures";
import { checkProduct, EMPTY_PRODUCT, newOption, pricePerKg, toForm } from "./product-form";
import type { AdminProduct } from "./types";

const product: AdminProduct = {
  ...chicken,
  description_de: "Ganz",
  description_en: "Whole",
  hidden: false,
  version: 1,
  options: chicken.options.map((option) => ({ ...option, hidden: false })),
};
const form = toForm(product, "de");

test("an unchanged product is sent back as it was", () => {
  const { errors, payload } = checkProduct(form);
  expect(errors).toEqual({});
  expect(payload).toMatchObject({
    name_de: "Hähnchen",
    hidden: false,
    options: [
      { id: 1, price_cents: 799, pack_amount: 1000, is_default: true },
      { id: 2, price_cents: 799, pack_amount: 1000, is_default: false },
    ],
  });
});

test("prices are shown in the way the language writes them", () => {
  expect(form.options[0].price).toBe("7,99");
  expect(toForm(product, "en").options[0].price).toBe("7.99");
});

test("a new product names every missing text", () => {
  expect(checkProduct(EMPTY_PRODUCT).errors).toEqual({
    name_de: "required",
    name_en: "required",
    description_de: "required",
    description_en: "required",
    "options.0.price_cents": "price",
    "options.0.pack_amount": "pack",
  });
});

test("unclear prices are not guessed", () => {
  for (const price of ["1.299", "0", "1000,01", "abc"]) {
    const options = [{ ...form.options[0], price }, form.options[1]];
    expect(checkProduct({ ...form, options }).errors).toEqual({ "options.0.price_cents": "price" });
  }
});

test("several cuts need names in both languages, one cut needs both or none", () => {
  const unnamed = { ...form.options[1], name_de: "", name_en: "" };
  expect(checkProduct({ ...form, options: [form.options[0], unnamed] }).errors).toEqual({
    "options.1.name_de": "required",
    "options.1.name_en": "required",
  });
  const single = { ...form.options[0], name_de: "", name_en: "" };
  expect(checkProduct({ ...form, options: [single] }).errors).toEqual({});
  expect(checkProduct({ ...form, options: [{ ...single, name_en: "cut" }] }).errors).toEqual({
    "options.0.name_de": "required",
  });
});

test("the preselected cut must be visible", () => {
  const options = [{ ...form.options[0], hidden: true }, form.options[1]];
  expect(checkProduct({ ...form, options }).errors).toEqual({ options: "default" });
});

test("price per kg follows the typed values", () => {
  expect(pricePerKg({ ...newOption(), price: "12,99", pack: "5000" })).toBe(260);
  expect(pricePerKg({ ...newOption(), price: "", pack: "5000" })).toBeNull();
});

test("matching products are sent in the chosen order", () => {
  expect(checkProduct(toForm({ ...product, goes_with: [4, 3] }, "de")).payload).toMatchObject({
    goes_with: [4, 3],
  });
  expect(checkProduct(EMPTY_PRODUCT).payload).toMatchObject({ goes_with: [] });
});
