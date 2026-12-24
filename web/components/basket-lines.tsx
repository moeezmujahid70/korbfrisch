"use client";

import { useLocale, useTranslations } from "next-intl";
import { useBasket, useBasketSummary } from "@/lib/basket-context";
import type { BasketLine } from "@/lib/basket";
import { formatMoney, formatPerKg, itemName } from "@/lib/format";
import { useFacts } from "./product-facts";
import { ProductPhoto } from "./product-photo";
import { QuantityStepper } from "./quantity-stepper";

export function BasketLines() {
  const { lines } = useBasketSummary();
  return (
    <ul>
      {lines.map((line) => (
        <li key={line.optionId} className="border-b border-line py-3">
          {line.orderable ? <Line line={line} /> : <GoneLine line={line} />}
        </li>
      ))}
    </ul>
  );
}

function Line({ line }: { line: BasketLine }) {
  const locale = useLocale();
  const { setQuantity } = useBasket();
  const product = line.product!;
  const option = line.option!;
  const facts = useFacts(option);
  const name = itemName(product, option, locale);
  return (
    <div className="flex gap-3">
      <ProductPhoto
        name={product[`name_${locale}`]}
        imageKey={product.image_key}
        className="size-16 shrink-0 text-[14px]"
      />
      <div className="min-w-0 flex-1">
        <p className="text-[17px] leading-snug font-bold">{name}</p>
        <p className="text-muted">
          {facts.pack} · {formatPerKg(option.price_per_kg_cents, option.pack_unit, locale)}
        </p>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <QuantityStepper
            name={name}
            quantity={line.quantity}
            onChange={(quantity) => setQuantity(line.optionId, quantity)}
          />
          <strong className="text-[18px] font-bold">{formatMoney(line.lineCents, locale)}</strong>
        </div>
      </div>
    </div>
  );
}

function GoneLine({ line }: { line: BasketLine }) {
  const t = useTranslations("basket");
  const locale = useLocale();
  const { setQuantity } = useBasket();
  return (
    <div className="flex items-center justify-between gap-3">
      <p>
        {line.product && line.option && (
          <span className="block text-[17px] font-bold text-muted line-through">
            {itemName(line.product, line.option, locale)}
          </span>
        )}
        <span className="font-semibold">{t("unavailable")}</span>
      </p>
      <button
        type="button"
        onClick={() => setQuantity(line.optionId, 0)}
        className="min-h-12 px-2 font-bold text-aubergine underline underline-offset-3"
      >
        {t("remove")}
      </button>
    </div>
  );
}
