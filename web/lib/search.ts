import type { Product } from "./api";

const lower = (text: string) => text.toLowerCase();
const withoutDots = (text: string) => lower(text).normalize("NFD").replace(/\p{M}/gu, "");
const spelledOut = (text: string) =>
  lower(text).replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss");

function searchText(product: Product): string {
  const text = [
    product.name_de,
    product.name_en,
    product.description_de,
    product.description_en,
    ...product.options.flatMap((o) => [o.name_de, o.name_en]),
  ]
    .filter(Boolean)
    .join(" ")
    .normalize("NFC");
  return [lower(text), withoutDots(text), spelledOut(text)].join(" ");
}

export function searchProducts(products: Product[], query: string): Product[] {
  const words = lower(query.normalize("NFC")).split(/\s+/).filter(Boolean);
  return products.filter((product) => {
    const text = searchText(product);
    return words.every((word) => text.includes(word));
  });
}
