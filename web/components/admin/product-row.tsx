"use client";

import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { AdminProduct } from "@/lib/admin/types";
import { useChange } from "@/lib/admin/use-change";
import { formatMoney, formatPerKg } from "@/lib/format";
import { ProductPhoto } from "../product-photo";
import { Failure } from "./failure";
import { Switch } from "./switch";

export function ProductRow({ product }: { product: AdminProduct }) {
  const t = useTranslations("admin.product");
  const locale = useLocale();
  const { change, busy, failure } = useChange();
  const option = product.options.find((o) => o.is_default) ?? product.options[0];
  const name = product[`name_${locale}`];
  const id = `product-${product.id}`;
  return (
    <li className="rounded-card border border-line bg-white p-4">
      <Link href={`/admin/products/${product.id}`} className="flex items-center gap-3">
        <ProductPhoto
          name={name}
          imageKey={product.image_key}
          className="size-18 shrink-0 text-[14px]"
        />
        <span>
          <strong id={id} className="block text-[18px] leading-snug">
            {name}
          </strong>
          {formatMoney(option.price_cents, locale)}{" "}
          <span className="text-muted">
            {formatPerKg(option.price_per_kg_cents, option.pack_unit, locale)}
          </span>
          <span className="block font-bold text-aubergine underline underline-offset-3">
            {t("edit")}
          </span>
        </span>
      </Link>
      <div className="mt-2 border-t border-line pt-1">
        <Switch
          label={t("available")}
          describedBy={id}
          checked={product.available}
          disabled={busy}
          onChange={(available) => change("PATCH", `/products/${product.id}`, { available })}
        />
        <Switch
          label={t("shown")}
          describedBy={id}
          checked={!product.hidden}
          disabled={busy}
          onChange={(shown) => change("PATCH", `/products/${product.id}`, { hidden: !shown })}
        />
      </div>
      <Failure failure={failure} />
    </li>
  );
}
