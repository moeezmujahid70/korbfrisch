"use client";

import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useEffect, useState } from "react";
import { euroText, finalPriceCents, parseEuro, parseGrams } from "@/lib/admin/money";
import type { AdminOrder } from "@/lib/admin/types";
import type { useChange } from "@/lib/admin/use-change";
import { discountCents } from "@/lib/coupon";
import { formatMoney, itemName } from "@/lib/format";
import { Notice } from "../notice";
import { FIELD } from "./ui";

type Props = {
  order: AdminOrder;
  change: ReturnType<typeof useChange>["change"];
  busy: boolean;
  onUnsaved: (unsaved: boolean) => void;
};
type Entry = { weight: string; price: string };

/** Packed weight and price of the meat lines. The other lines keep their price. */
export function FinalWeights({ order, change, busy, onUnsaved }: Props) {
  const t = useTranslations("admin.weights");
  const locale = useLocale();
  const meat = order.items.filter((item) => item.category === "meat" && item.pack_unit === "g");
  const [saved] = useState<Record<number, Entry>>(() =>
    Object.fromEntries(
      meat.map((item) => {
        const { final_weight_g: grams, final_price_cents: price } = item;
        const calculated =
          grams !== null &&
          finalPriceCents(item.unit_price_cents, item.pack_amount, grams) === price;
        return [
          item.id,
          {
            weight: grams?.toString() ?? "",
            price: price === null || calculated ? "" : euroText(price, locale),
          },
        ];
      }),
    ),
  );
  const [entries, setEntries] = useState(saved);
  const [checked, setChecked] = useState(false);
  const unsaved = meat.some(
    ({ id }) => entries[id].weight !== saved[id].weight || entries[id].price !== saved[id].price,
  );
  useEffect(() => {
    onUnsaved(unsaved);
    return () => onUnsaved(false);
  }, [unsaved, onUnsaved]);
  if (meat.length === 0) return null;

  const lines = meat.map((item) => {
    const entry = entries[item.id];
    const grams = parseGrams(entry.weight);
    const typed = parseEuro(entry.price);
    const calculated =
      grams === null ? null : finalPriceCents(item.unit_price_cents, item.pack_amount, grams);
    return {
      item,
      entry,
      grams,
      typed,
      calculated,
      badWeight: entry.weight.trim() !== "" && grams === null,
      badPrice: entry.price.trim() !== "" && typed === null,
      cents: typed ?? calculated ?? item.unit_price_cents * item.quantity,
    };
  });
  const meatIds = new Set(meat.map((item) => item.id));
  const goods =
    lines.reduce((sum, line) => sum + line.cents, 0) +
    order.items
      .filter((item) => !meatIds.has(item.id))
      .reduce((sum, item) => sum + item.unit_price_cents * item.quantity, 0);
  const fee = order.delivery_fee_cents;
  const discount = order.coupon_kind
    ? discountCents({ kind: order.coupon_kind, value: order.coupon_value ?? 0 }, goods, fee)
    : 0;
  const total = goods + fee - discount;
  const tooHigh = total * 10 > order.estimated_total_cents * 11;

  function save(event: FormEvent) {
    event.preventDefault();
    setChecked(true);
    if (lines.some((line) => line.badWeight || line.badPrice)) return;
    void change("PUT", `/orders/${order.id}/final`, {
      items: lines.map(({ item, grams, typed }) => ({
        item_id: item.id,
        final_weight_g: grams,
        final_price_cents: typed,
      })),
      seen: {
        status: order.status,
        paid: order.paid,
        items: order.items.map(({ id, final_weight_g, final_price_cents }) => ({
          item_id: id,
          final_weight_g,
          final_price_cents,
        })),
      },
    });
  }

  return (
    <form
      onSubmit={save}
      noValidate
      className="flex flex-col gap-4 rounded-card border border-line bg-white p-4"
    >
      <h2 className="text-[21px] font-extrabold">{t("title")}</h2>
      {lines.map(({ item, entry, calculated, badWeight, badPrice }) => {
        const name = itemName(
          item,
          { name_de: item.option_name_de, name_en: item.option_name_en },
          locale,
        );
        const field = (key: keyof Entry, bad: boolean, placeholder: string) => (
          <div>
            <label htmlFor={`${key}-${item.id}`} className="mb-1 block">
              {t(key)}
            </label>
            <input
              id={`${key}-${item.id}`}
              value={entry[key]}
              onChange={(event) =>
                setEntries({ ...entries, [item.id]: { ...entry, [key]: event.target.value } })
              }
              inputMode={key === "weight" ? "numeric" : "decimal"}
              autoComplete="off"
              placeholder={placeholder}
              aria-invalid={(checked && bad) || undefined}
              aria-describedby={checked && bad ? `${key}-${item.id}-error` : undefined}
              className={FIELD}
            />
            {checked && bad && (
              <p id={`${key}-${item.id}-error`} className="mt-1 font-semibold text-aubergine">
                {t(`${key}Error`)}
              </p>
            )}
          </div>
        );
        return (
          <fieldset key={item.id}>
            <legend className="mb-1 font-bold">
              {item.quantity} × {name}
            </legend>
            <div className="grid grid-cols-2 items-start gap-2">
              {field("weight", badWeight, String(item.pack_amount * item.quantity))}
              {field(
                "price",
                badPrice,
                euroText(calculated ?? item.unit_price_cents * item.quantity, locale),
              )}
            </div>
          </fieldset>
        );
      })}
      <p className="text-muted">{t("hint")}</p>
      <dl className="grid grid-cols-[1fr_auto] gap-y-1">
        <dt className="text-muted">{t("estimate")}</dt>
        <dd className="text-right">{formatMoney(order.estimated_total_cents, locale)}</dd>
        <dt className="font-bold">{t("newTotal")}</dt>
        <dd className="text-right font-bold">{formatMoney(total, locale)}</dd>
      </dl>
      {tooHigh && <Notice role="alert">{t("tooHigh")}</Notice>}
      <button
        type="submit"
        disabled={busy}
        className="btn border border-aubergine bg-white text-aubergine"
      >
        {t("save")}
      </button>
    </form>
  );
}
