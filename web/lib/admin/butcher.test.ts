import { expect, test } from "vitest";
import { butcherText } from "./butcher";
import type { ButcherList } from "./types";

const list: ButcherList = {
  date: "2027-01-15",
  orders: 9,
  waiting: 2,
  total_g: 14_505,
  lines: [
    {
      name_de: "Hammelfleisch",
      name_en: "Mutton",
      option_name_de: "Curry-Schnitt",
      option_name_en: "curry cut",
      pack_amount: 1000,
      approx: true,
      packs: 12,
      total_g: 12_000,
    },
    {
      name_de: "Rindfleisch",
      name_en: "Beef",
      option_name_de: null,
      option_name_en: null,
      pack_amount: 501,
      approx: false,
      packs: 5,
      total_g: 2505,
    },
  ],
};

test("the copied list is short and adds nothing about customers", () => {
  expect(butcherText(list, "en")).toBe(
    "Korbfrisch, Friday, 15 January\n" +
      "Mutton, curry cut: 12 × about 1 kg = 12 kg\n" +
      "Beef: 5 × 501 g = 2.505 kg\n" +
      "Total: 14.505 kg",
  );
  expect(butcherText(list, "de")).toBe(
    "Korbfrisch, Freitag, 15. Januar\n" +
      "Hammelfleisch, Curry-Schnitt: 12 × ca. 1 kg = 12 kg\n" +
      "Rindfleisch: 5 × 501 g = 2,505 kg\n" +
      "Gesamt: 14,505 kg",
  );
});
