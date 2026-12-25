import type { Catalogue, Product, ProductOption } from "./api";

function option(id: number, price: number, pack: number, more: Partial<ProductOption> = {}): ProductOption {
  return {
    id,
    name_de: null,
    name_en: null,
    explanation_de: null,
    explanation_en: null,
    pieces: null,
    serves: null,
    pack_amount: pack,
    pack_unit: "g",
    pack_approx: false,
    price_cents: price,
    price_per_kg_cents: Math.round((price * 1000) / pack),
    available: true,
    is_default: true,
    ...more,
  };
}

function product(id: number, slug: string, de: string, en: string, options: ProductOption[]): Product {
  return {
    id,
    slug,
    category: "meat",
    name_de: de,
    name_en: en,
    description_de: "",
    description_en: "",
    origin_de: null,
    origin_en: null,
    ingredients_de: null,
    ingredients_en: null,
    allergens_de: null,
    allergens_en: null,
    storage_de: null,
    storage_en: null,
    producer_de: null,
    producer_en: null,
    nutrition_de: null,
    nutrition_en: null,
    image_key: null,
    available: true,
    goes_with: [],
    options,
  };
}

export const karahi = option(1, 799, 1000, { name_de: "Karahi-Schnitt", name_en: "karahi cut" });
export const biryaniCut = option(2, 799, 1000, {
  name_de: "Biryani-Schnitt",
  name_en: "biryani cut",
  is_default: false,
});
export const muttonCurry = option(3, 1699, 1000, { name_de: "Curry-Schnitt", name_en: "curry cut" });
export const riceOption = option(4, 1299, 5000);
export const masala = option(5, 179, 50);

export const chicken = product(1, "chicken", "Hähnchen", "Chicken", [karahi, biryaniCut]);
export const mutton = product(2, "mutton", "Hammelfleisch", "Mutton", [muttonCurry]);
export const rice = product(3, "basmati-rice", "Basmatireis", "Basmati rice", [riceOption]);
export const biryaniMasala = product(4, "biryani-masala", "Biryani-Masala", "Biryani masala", [masala]);

export const catalogue: Catalogue = {
  products: [chicken, mutton, rice, biryaniMasala],
  delivery_days: [{ id: 1, date: "2027-01-12", deadline_at: "2027-01-11T17:00:00Z" }],
  settings: {
    min_order_cents: 3000,
    delivery_fee_cents: 200,
    free_delivery_from_cents: null,
    notice: null,
    whatsapp_number: "4915100000000",
    demo_mode: true, accounts: false,
  },
  info: { phone: null, email: null, telegram: null, halal: null, legal: [] },
};
