"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import type { Product } from "@/lib/api";
import { MAX_QUANTITY } from "@/lib/basket";
import { useBasket, useCatalogue } from "@/lib/basket-context";
import { formatMoney, itemName } from "@/lib/format";
import { defaultOption, isSoldOut } from "@/lib/products";
import { matchesFor } from "@/lib/suggest";
import { CutSheet } from "./cut-sheet";
import { Notice } from "./notice";
import { Price, useFacts } from "./product-facts";
import { ProductPhoto } from "./product-photo";
import { QuantityStepper } from "./quantity-stepper";
import { StickyBar } from "./sticky-bar";
import { Suggestions } from "./suggestions";

const DETAILS = ["origin", "ingredients", "allergens", "storage", "producer", "nutrition"] as const;

export function ProductDetail({ product }: { product: Product }) {
  const t = useTranslations();
  const locale = useLocale();
  const catalogue = useCatalogue();
  const { basket, setQuantity: setInBasket } = useBasket();
  const [optionId, setOptionId] = useState(defaultOption(product).id);
  const [quantity, setQuantity] = useState(1);
  const [choosing, setChoosing] = useState(false);
  const [added, setAdded] = useState(false);

  const option = product.options.find((o) => o.id === optionId) ?? defaultOption(product);
  const name = itemName(product, option, locale);
  const facts = useFacts(option);
  const soldOut = isSoldOut(product) || !option.available;
  const details = DETAILS.filter((key) => product[`${key}_${locale}`]);

  return (
    <>
      <main className="flex flex-1 flex-col lg:grid lg:flex-none lg:grid-cols-2 lg:grid-rows-[auto_1fr_auto] lg:items-start lg:gap-x-10 lg:gap-y-4 lg:shell lg:pt-3 lg:pb-10">
        <div className="shell pt-3 lg:row-span-2 lg:p-0">
          <ProductPhoto
            name={product[`name_${locale}`]}
            imageKey={product.image_key}
            size="large"
            className="h-50 w-full lg:h-104"
          />
        </div>
        <div className="flex flex-col gap-3 shell pt-3 lg:p-0">
          <div>
            <h1 className="text-[26px] leading-tight font-extrabold">{name}</h1>
            <p className="text-[17px] text-muted">
              {option[`explanation_${locale}`] ?? product[`description_${locale}`]}
            </p>
          </div>
          <ul className="flex flex-wrap gap-2">
            {[facts.pack, facts.pieces, facts.serves].filter(Boolean).map((fact) => (
              <li
                key={fact}
                className="rounded-full bg-lilac px-3 py-1 font-semibold text-aubergine"
              >
                {fact}
              </li>
            ))}
          </ul>
          <Price option={option} large />
          {product.options.length > 1 && (
            <div className="flex items-center justify-between gap-3 rounded-field border border-field bg-white px-4 py-1">
              <p>
                <span className="block leading-tight text-muted">{t("product.selectedCut")}</span>
                <strong className="block first-letter:uppercase">{option[`name_${locale}`]}</strong>
              </p>
              <button
                type="button"
                onClick={() => setChoosing(true)}
                className="min-h-12 font-bold text-aubergine underline underline-offset-3"
              >
                {t("product.changeCut")}
              </button>
            </div>
          )}
          {!soldOut && (
            <div className="flex items-center justify-between">
              <span className="text-[17px] font-bold">{t("product.quantity")}</span>
              <QuantityStepper
                name={name}
                quantity={quantity}
                min={1}
                onChange={(q) => {
                  setQuantity(q);
                  setAdded(false);
                }}
              />
            </div>
          )}
          {product.category === "meat" && <Notice>{t("common.weightNote")}</Notice>}
        </div>
        <div className="flex flex-col gap-3 shell pt-3 pb-6 lg:col-span-2 lg:row-start-3 lg:p-0">
          {details.length > 0 && (
            <dl>
              {details.map((key) => (
                <div key={key} className="border-b border-line py-3 last:border-0">
                  <dt className="text-[17px] font-bold">{t(`product.${key}`)}</dt>
                  <dd className="whitespace-pre-line text-muted">{product[`${key}_${locale}`]}</dd>
                </div>
              ))}
            </dl>
          )}
          <Suggestions products={matchesFor(product, catalogue)} />
        </div>
        <StickyBar className="lg:col-start-2 lg:row-start-2">
          <div role="status">
            {added && (
              <p className="flex items-center justify-between pb-1">
                {t("product.added")}
                <Link
                  href="/basket"
                  className="flex min-h-12 items-center font-bold text-aubergine underline underline-offset-3"
                >
                  {t("shop.viewBasket")}
                </Link>
              </p>
            )}
          </div>
          <button
            type="button"
            disabled={soldOut}
            onClick={() => {
              setInBasket(option.id, Math.min((basket[option.id] ?? 0) + quantity, MAX_QUANTITY));
              setQuantity(1);
              setAdded(true);
            }}
            className="btn bg-aubergine text-white"
          >
            {soldOut
              ? t("common.soldOut")
              : t("product.addToBasket", {
                  amount: formatMoney(option.price_cents * quantity, locale),
                })}
          </button>
        </StickyBar>
      </main>
      {choosing && (
        <CutSheet
          options={product.options}
          selected={option}
          onSelect={(chosen) => {
            setOptionId(chosen.id);
            setAdded(false);
            setChoosing(false);
          }}
          onClose={() => setChoosing(false)}
        />
      )}
    </>
  );
}
