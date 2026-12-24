"use client";

import { useLocale, useTranslations } from "next-intl";
import type { OptionForm } from "@/lib/admin/product-form";
import { pricePerKg } from "@/lib/admin/product-form";
import { formatPerKg } from "@/lib/format";
import { Switch } from "./switch";
import { TextField } from "./text-field";
import { FIELD } from "./ui";

type Props = {
  option: OptionForm;
  index: number;
  error: (path: string) => string | undefined;
  onChange: (changes: Partial<OptionForm>) => void;
  onDefault: () => void;
  onRemove?: () => void;
};

export function OptionFields({ option, index, error, onChange, onDefault, onRemove }: Props) {
  const t = useTranslations("admin.product");
  const locale = useLocale();
  const perKg = pricePerKg(option);
  const field = (
    key: "name_de" | "name_en" | "explanation_de" | "explanation_en" | "pieces" | "serves" | "price" | "pack",
    path: string,
    more: { maxLength?: number; inputMode?: "decimal" | "numeric"; hint?: string } = {},
  ) => (
    <TextField
      name={`options.${index}.${path}`}
      label={t(`option.${key}`)}
      value={option[key]}
      onChange={(value) => onChange({ [key]: value })}
      error={error(`options.${index}.${path}`)}
      {...more}
    />
  );
  return (
    <fieldset className="flex flex-col gap-3 rounded-card border border-line bg-white p-4">
      <legend className="sr-only">{t("option.title", { number: index + 1 })}</legend>
      <p aria-hidden className="text-[18px] font-extrabold">
        {option[`name_${locale}`] || t("option.title", { number: index + 1 })}
      </p>
      <div className="grid grid-cols-2 items-start gap-2">
        {field("price", "price_cents", { inputMode: "decimal" })}
        {field("pack", "pack_amount", { inputMode: "numeric" })}
      </div>
      {perKg !== null && (
        <p className="text-muted">{formatPerKg(perKg, option.pack_unit, locale)}</p>
      )}
      <div>
        <label htmlFor={`unit-${option.key}`} className="mb-1 block font-bold">
          {t("option.unit")}
        </label>
        <select
          id={`unit-${option.key}`}
          value={option.pack_unit}
          onChange={(event) => onChange({ pack_unit: event.target.value === "ml" ? "ml" : "g" })}
          className={FIELD}
        >
          <option value="g">{t("option.g")}</option>
          <option value="ml">{t("option.ml")}</option>
        </select>
      </div>
      <Switch
        label={t("option.approx")}
        checked={option.pack_approx}
        onChange={(pack_approx) => onChange({ pack_approx })}
      />
      {field("name_de", "name_de", { maxLength: 60 })}
      {field("name_en", "name_en", { maxLength: 60 })}
      {field("explanation_de", "explanation_de", { maxLength: 200 })}
      {field("explanation_en", "explanation_en", { maxLength: 200 })}
      <div className="grid grid-cols-2 items-start gap-2">
        {field("pieces", "pieces", { maxLength: 20 })}
        {field("serves", "serves", { maxLength: 20 })}
      </div>
      <label className="flex min-h-12 items-center gap-3 font-semibold">
        <input
          type="radio"
          name="default"
          checked={option.is_default}
          onChange={onDefault}
          className="size-6 accent-aubergine"
        />
        {t("option.default")}
      </label>
      <Switch
        label={t("available")}
        checked={option.available}
        onChange={(available) => onChange({ available })}
      />
      <Switch
        label={t("shown")}
        checked={!option.hidden}
        onChange={(shown) => onChange({ hidden: !shown })}
      />
      {onRemove && (
        <button
          type="button"
          onClick={onRemove}
          className="min-h-12 font-bold text-aubergine underline underline-offset-3"
        >
          {t("option.remove")}
        </button>
      )}
    </fieldset>
  );
}
