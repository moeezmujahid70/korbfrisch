import type { Category, Locale, PackUnit } from "@/lib/api";
import { euroText, parseEuro, parseGrams } from "./money";
import type { AdminProduct } from "./types";

export const REQUIRED_TEXTS = ["name", "description"] as const;
export const MORE_TEXTS = ["origin", "ingredients", "allergens", "storage", "producer", "nutrition"] as const;
const LOCALES = ["de", "en"] as const;

type TextName = (typeof REQUIRED_TEXTS)[number] | (typeof MORE_TEXTS)[number];
export type TextKey = `${TextName}_${Locale}`;

export type OptionForm = {
  id: number | null;
  /** Identifies the fields on screen, also before the cut is saved. */
  key: string;
  name_de: string;
  name_en: string;
  explanation_de: string;
  explanation_en: string;
  pieces: string;
  serves: string;
  price: string;
  pack: string;
  pack_unit: PackUnit;
  pack_approx: boolean;
  available: boolean;
  hidden: boolean;
  is_default: boolean;
};

export type ProductForm = Record<TextKey, string> & {
  category: Category;
  available: boolean;
  hidden: boolean;
  goes_with: number[];
  options: OptionForm[];
};

export type FieldError = "required" | "price" | "pack" | "default" | "check";
export type FieldErrors = Record<string, FieldError>;

let added = 0;

export function newOption(): OptionForm {
  added += 1;
  return {
    id: null,
    key: `new-${added}`,
    name_de: "",
    name_en: "",
    explanation_de: "",
    explanation_en: "",
    pieces: "",
    serves: "",
    price: "",
    pack: "",
    pack_unit: "g",
    pack_approx: false,
    available: true,
    hidden: false,
    is_default: false,
  };
}

const TEXT_KEYS = [...REQUIRED_TEXTS, ...MORE_TEXTS].flatMap((name) =>
  LOCALES.map((locale): TextKey => `${name}_${locale}`),
);

export const EMPTY_PRODUCT: ProductForm = {
  ...(Object.fromEntries(TEXT_KEYS.map((key) => [key, ""])) as Record<TextKey, string>),
  category: "meat",
  available: true,
  hidden: false,
  goes_with: [],
  options: [{ ...newOption(), key: "first", is_default: true }],
};

export function toForm(product: AdminProduct, locale: Locale): ProductForm {
  return {
    ...(Object.fromEntries(TEXT_KEYS.map((key) => [key, product[key] ?? ""])) as Record<
      TextKey,
      string
    >),
    category: product.category,
    available: product.available,
    hidden: product.hidden,
    goes_with: product.goes_with,
    options: product.options.map((option) => ({
      id: option.id,
      key: String(option.id),
      name_de: option.name_de ?? "",
      name_en: option.name_en ?? "",
      explanation_de: option.explanation_de ?? "",
      explanation_en: option.explanation_en ?? "",
      pieces: option.pieces ?? "",
      serves: option.serves ?? "",
      price: euroText(option.price_cents, locale),
      pack: String(option.pack_amount),
      pack_unit: option.pack_unit,
      pack_approx: option.pack_approx,
      available: option.available,
      hidden: option.hidden,
      is_default: option.is_default,
    })),
  };
}

export function parsePrice(text: string): number | null {
  const cents = parseEuro(text);
  return cents !== null && cents >= 1 && cents <= 100_000 ? cents : null;
}

/** A preview, rounded like the API does it. */
export function pricePerKg(option: OptionForm): number | null {
  const price = parsePrice(option.price);
  const pack = parseGrams(option.pack);
  if (price === null || pack === null) return null;
  return Math.floor((price * 2000 + pack) / (pack * 2));
}

/** Errors use the same field names as the API, so both can be shown in the same place. */
export function checkProduct(form: ProductForm): { errors: FieldErrors; payload: object } {
  const errors: FieldErrors = {};
  for (const name of REQUIRED_TEXTS) {
    for (const locale of LOCALES) {
      if (!form[`${name}_${locale}`].trim()) errors[`${name}_${locale}`] = "required";
    }
  }
  form.options.forEach((option, index) => {
    const named = form.options.length > 1 || option.name_de.trim() || option.name_en.trim();
    if (named && !option.name_de.trim()) errors[`options.${index}.name_de`] = "required";
    if (named && !option.name_en.trim()) errors[`options.${index}.name_en`] = "required";
    if (parsePrice(option.price) === null) errors[`options.${index}.price_cents`] = "price";
    if (parseGrams(option.pack) === null) errors[`options.${index}.pack_amount`] = "pack";
  });
  if (form.options.filter((o) => o.is_default && !o.hidden).length !== 1) errors.options = "default";
  return {
    errors,
    payload: {
      ...form,
      options: form.options.map(({ price, pack, ...option }) => ({
        ...option,
        key: undefined, // only needed on screen
        price_cents: parsePrice(price),
        pack_amount: parseGrams(pack),
      })),
    },
  };
}
