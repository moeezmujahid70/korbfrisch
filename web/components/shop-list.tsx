"use client";

import { Search } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import type { Category } from "@/lib/api";
import { useCatalogue } from "@/lib/basket-context";
import { itemName } from "@/lib/format";
import { categoriesOf, defaultOption } from "@/lib/products";
import { searchProducts } from "@/lib/search";
import { AddControl } from "./add-control";
import { BasketPanel } from "./basket-panel";
import { Notice } from "./notice";
import { ProductCard } from "./product-card";

export function ShopList({ initialCategory }: { initialCategory?: Category }) {
  const t = useTranslations();
  const locale = useLocale();
  const { products } = useCatalogue();
  const [category, setCategory] = useState(initialCategory);
  const [query, setQuery] = useState("");
  // A search looks through everything, whatever category is selected.
  const visible = query.trim()
    ? searchProducts(products, query)
    : products.filter((p) => !category || p.category === category);

  return (
    <main className="flex flex-col gap-3 shell pt-3 pb-6 lg:grid lg:grid-cols-[11rem_1fr_18rem] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-6 lg:pt-6">
      <h1 className="sr-only">{t("shop.title")}</h1>
      <label className="flex min-h-13 lg:col-start-2 items-center gap-3 rounded-field border border-field bg-white px-4 focus-within:outline-3 focus-within:outline-saffron">
        <Search aria-hidden size={20} className="shrink-0" />
        <span className="sr-only">{t("shop.search")}</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={t("shop.search")}
          className="h-12 w-full min-w-0 bg-transparent text-[17px] outline-none placeholder:text-muted focus-visible:shadow-none"
        />
      </label>
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1 lg:sticky lg:top-4 lg:col-start-1 lg:row-span-2 lg:row-start-1 lg:mx-0 lg:flex-col lg:overflow-visible lg:p-0">
        {[undefined, ...categoriesOf(products)].map((c) => (
          <button
            key={c ?? "all"}
            type="button"
            aria-pressed={!query.trim() && category === c}
            onClick={() => {
              setCategory(c);
              setQuery("");
            }}
            className="min-h-12 shrink-0 rounded-button border border-line bg-white px-5 text-[17px] font-bold lg:text-left aria-pressed:border-aubergine aria-pressed:bg-aubergine aria-pressed:text-white"
          >
            {t(`category.${c ?? "all"}`)}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-3 lg:col-start-2">
        {visible.length === 0 ? (
          <p role="status" className="py-8 text-center">
            {t("shop.nothing")}
          </p>
        ) : (
          <ul className="flex flex-col gap-3 lg:grid lg:grid-cols-2 xl:grid-cols-3">
            {visible.map((product) => {
              const option = defaultOption(product);
              return (
                <li key={product.id} className="lg:*:h-full">
                  <ProductCard
                    product={product}
                    action={
                      <AddControl optionId={option.id} name={itemName(product, option, locale)} />
                    }
                  />
                </li>
              );
            })}
          </ul>
        )}
        {visible.some((p) => p.category === "meat") && <Notice>{t("common.weightNote")}</Notice>}
      </div>
      <BasketPanel />
    </main>
  );
}
