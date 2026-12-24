import type { Category, Product, ProductOption } from "./api";

const CATEGORY_ORDER: Category[] = ["meat", "groceries", "masalas", "meal_boxes"];

/** The option shown on cards: the default, or the first available one if that is sold out. */
export function defaultOption(product: Product): ProductOption {
  const preferred = product.options.find((o) => o.is_default) ?? product.options[0];
  return preferred.available ? preferred : (product.options.find((o) => o.available) ?? preferred);
}

export function isSoldOut(product: Product): boolean {
  return !product.available || !product.options.some((o) => o.available);
}

export function categoriesOf(products: Product[]): Category[] {
  return CATEGORY_ORDER.filter((c) => products.some((p) => p.category === c));
}
