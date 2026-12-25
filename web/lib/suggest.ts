import type { Catalogue, Product } from "./api";
import type { Basket } from "./basket";
import { isSoldOut } from "./products";

const MOST = 3;
const MOST_IN_BASKET = 2; // keeps the checkout form close

function pick(ids: number[], catalogue: Catalogue): Product[] {
  // Hidden products are not part of the catalogue.
  return [...new Set(ids)]
    .map((id) => catalogue.products.find((p) => p.id === id))
    .filter((p): p is Product => p !== undefined && !isSoldOut(p));
}

/** What the founder chose to go with this product, best first. */
export function matchesFor(product: Product, catalogue: Catalogue): Product[] {
  return pick(product.goes_with, catalogue).slice(0, MOST);
}

/** Matches of everything in the basket, without what is already in it. */
export function suggestionsFor(basket: Basket, catalogue: Catalogue): Product[] {
  const inBasket = catalogue.products.filter((p) => p.options.some((o) => basket[o.id]));
  const ids = inBasket.flatMap((p) => p.goes_with);
  return pick(ids, catalogue)
    .filter((p) => !inBasket.includes(p))
    .slice(0, MOST_IN_BASKET);
}
