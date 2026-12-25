import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";
import type { Product } from "@/lib/api";
import { itemName } from "@/lib/format";
import { defaultOption, isSoldOut } from "@/lib/products";
import { Price, useFacts } from "./product-facts";
import { ProductPhoto } from "./product-photo";

export function ProductCard({ product, action }: { product: Product; action?: ReactNode }) {
  const t = useTranslations("common");
  const locale = useLocale();
  const option = defaultOption(product);
  const facts = useFacts(option);
  const soldOut = isSoldOut(product);
  return (
    <article className="relative flex gap-3 rounded-card border border-line bg-white p-2 lg:flex-col">
      <div className="relative min-h-32 w-[102px] shrink-0 lg:h-40 lg:w-full">
        <ProductPhoto
          name={product[`name_${locale}`]}
          imageKey={product.image_key}
          className="absolute inset-0 size-full"
        />
        {soldOut && (
          <span className="absolute inset-x-1 top-1 rounded-[10px] bg-ink py-0.5 text-center font-bold text-white">
            {t("soldOut")}
          </span>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col py-1 lg:px-2">
        <h3 className="text-[18px] leading-snug font-bold">
          <Link
            href={`/product/${product.slug}`}
            className="after:absolute after:inset-0 after:rounded-card"
          >
            {itemName(product, option, locale)}
          </Link>
        </h3>
        <p className="text-muted">
          {option[`explanation_${locale}`] ?? product[`description_${locale}`]}
        </p>
        <p className="font-semibold">{[facts.pack, facts.pieces].filter(Boolean).join(" · ")}</p>
        {facts.serves && <p className="text-muted">{facts.serves}</p>}
        <div className="mt-auto flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pt-1">
          <Price option={option} />
          {!soldOut && action && <div className="relative z-10 ml-auto">{action}</div>}
        </div>
      </div>
    </article>
  );
}
