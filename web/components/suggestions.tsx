"use client";

import { useLocale, useTranslations } from "next-intl";
import { useId } from "react";
import type { Product } from "@/lib/api";
import { itemName } from "@/lib/format";
import { defaultOption } from "@/lib/products";
import { AddControl } from "./add-control";
import { ProductCard } from "./product-card";

export function Suggestions({
  products,
  className = "",
}: {
  products: Product[];
  className?: string;
}) {
  const t = useTranslations("suggestions");
  const locale = useLocale();
  const titleId = useId();
  if (products.length === 0) return null;
  return (
    <section aria-labelledby={titleId} className={`flex flex-col gap-3 ${className}`}>
      <h2 id={titleId} className="mt-2 text-[21px] font-extrabold">
        {t("title")}
      </h2>
      <div className="contents lg:grid lg:grid-cols-[repeat(auto-fill,minmax(13rem,1fr))] lg:gap-3">
        {products.map((product) => {
          const option = defaultOption(product);
          return (
            <ProductCard
              key={product.id}
              product={product}
              action={<AddControl optionId={option.id} name={itemName(product, option, locale)} />}
            />
          );
        })}
      </div>
    </section>
  );
}
