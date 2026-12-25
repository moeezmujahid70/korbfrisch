"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter as useRefresh } from "next/navigation";
import { type FormEvent, useRef, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import { type AdminFailure, adminSend } from "@/lib/admin/client";
import {
  checkProduct,
  EMPTY_PRODUCT,
  type FieldErrors,
  MORE_TEXTS,
  newOption,
  type OptionForm,
  type ProductForm as Form,
  REQUIRED_TEXTS,
  type TextKey,
  toForm,
} from "@/lib/admin/product-form";
import type { AdminProduct } from "@/lib/admin/types";
import type { Category } from "@/lib/api";
import { Notice } from "../notice";
import { ActionBar } from "./action-bar";
import { Failure } from "./failure";
import { LeaveGuard } from "./leave-guard";
import { OptionFields } from "./option-fields";
import { Switch } from "./switch";
import { TextField } from "./text-field";
import { FIELD } from "./ui";

const CATEGORIES: Category[] = ["meat", "groceries", "masalas", "meal_boxes"];

const MOST_MATCHES = 4;

type Props = { product?: AdminProduct; others: AdminProduct[] };

export function ProductForm({ product, others }: Props) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const { refresh } = useRefresh();
  const element = useRef<HTMLFormElement>(null);
  const [saved, setSaved] = useState<Form>(() =>
    product ? toForm(product, locale) : EMPTY_PRODUCT,
  );
  const [form, setForm] = useState(saved);
  // Of the data in this form. The page may be refreshed with a newer version in the meantime.
  const [version, setVersion] = useState(product?.version);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<AdminFailure | null>(null);
  const [done, setDone] = useState(false);
  const changed = JSON.stringify(form) !== JSON.stringify(saved);

  const update = (changes: Partial<Form>) => {
    const next = { ...form, ...changes };
    setForm(next);
    // Corrected fields lose their message right away.
    const remaining = checkProduct(next).errors;
    setErrors(Object.fromEntries(Object.entries(errors).filter(([path]) => path in remaining)));
    setDone(false);
  };
  const updateOption = (key: string, changes: Partial<OptionForm>) =>
    update({ options: form.options.map((o) => (o.key === key ? { ...o, ...changes } : o)) });
  const error = (path: string) => errors[path] && t(`admin.product.error.${errors[path]}`);

  function show(found: FieldErrors) {
    setErrors(found);
    const names = Object.keys(found);
    if (names.length === 0) return true;
    const field = [...(element.current?.querySelectorAll<HTMLElement>("[name]") ?? [])].find((e) =>
      names.includes(e.getAttribute("name") ?? ""),
    );
    const details = field?.closest("details");
    if (details) details.open = true;
    field?.focus();
    return false;
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setFailure(null);
    const { errors: found, payload } = checkProduct(form);
    if (!show(found)) return;
    setSending(true);
    const result = product
      ? await adminSend<AdminProduct>("PUT", `/products/${product.id}`, { ...payload, version })
      : await adminSend<AdminProduct>("POST", "/products", payload);
    setSending(false);
    if (!result.ok) {
      setFailure(result);
      const fields = result.details.fields;
      if (Array.isArray(fields)) show(Object.fromEntries(fields.map((f) => [f, "check"])));
      return;
    }
    const now = toForm(result.data, locale);
    setSaved(now);
    setForm(now);
    setVersion(result.data.version);
    setDone(true);
    if (product) refresh();
    else router.replace(`/admin/products/${result.data.id}`);
  }

  const text = (key: TextKey, more: { maxLength: number; long?: boolean }) => (
    <TextField
      key={key}
      name={key}
      label={t(`admin.product.${key}`)}
      value={form[key]}
      onChange={(value) => update({ [key]: value } as Partial<Form>)}
      error={error(key)}
      {...more}
    />
  );

  return (
    <form ref={element} noValidate onSubmit={save} className="flex flex-1 flex-col">
      <LeaveGuard active={changed && !sending} />
      <main className="flex flex-col gap-4 shell pt-4 pb-6">
        <div className="rounded-card border border-line bg-white px-4 py-2">
          <Switch
            label={t("admin.product.available")}
            checked={form.available}
            onChange={(available) => update({ available })}
          />
          <Switch
            label={t("admin.product.shown")}
            checked={!form.hidden}
            onChange={(shown) => update({ hidden: !shown })}
          />
        </div>
        {REQUIRED_TEXTS.flatMap((name) =>
          (["de", "en"] as const).map((l) =>
            text(
              `${name}_${l}`,
              name === "name" ? { maxLength: 100 } : { maxLength: 300, long: true },
            ),
          ),
        )}
        <div>
          <label htmlFor="category" className="mb-1 block font-bold">
            {t("admin.product.category")}
          </label>
          <select
            id="category"
            value={form.category}
            onChange={(event) =>
              update({ category: CATEGORIES.find((c) => c === event.target.value) ?? "meat" })
            }
            className={FIELD}
          >
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {t(`category.${category}`)}
              </option>
            ))}
          </select>
        </div>

        <h2 className="mt-2 text-[21px] font-extrabold">{t("admin.product.options")}</h2>
        <p className="text-muted">{t("admin.product.optionsHint")}</p>
        {errors.options && <Notice role="alert">{t("admin.product.error.default")}</Notice>}
        {form.options.map((option, index) => (
          <OptionFields
            key={option.key}
            option={option}
            index={index}
            error={error}
            onChange={(changes) => updateOption(option.key, changes)}
            onDefault={() =>
              update({ options: form.options.map((o) => ({ ...o, is_default: o === option })) })
            }
            onRemove={
              option.id === null && form.options.length > 1 && !option.is_default
                ? () => update({ options: form.options.filter((o) => o !== option) })
                : undefined
            }
          />
        ))}
        <button
          type="button"
          disabled={form.options.length >= 20}
          onClick={() => update({ options: [...form.options, newOption()] })}
          className="btn border border-aubergine bg-white text-aubergine"
        >
          {t("admin.product.addOption")}
        </button>

        <details className="rounded-card border border-line bg-white px-4">
          <summary className="flex min-h-14 cursor-pointer items-center text-[18px] font-extrabold">
            {t("admin.product.more")}
          </summary>
          <div className="flex flex-col gap-4 pb-4">
            <p className="text-muted">{t("admin.product.moreHint")}</p>
            {MORE_TEXTS.flatMap((name) =>
              (["de", "en"] as const).map((l) =>
                text(`${name}_${l}`, {
                  maxLength: name === "ingredients" || name === "nutrition" ? 1000 : 500,
                  long: true,
                }),
              ),
            )}
          </div>
        </details>
        <details className="rounded-card border border-line bg-white px-4">
          <summary className="flex min-h-14 cursor-pointer items-center text-[18px] font-extrabold">
            {t("admin.product.matches")}
          </summary>
          <fieldset className="pb-4">
            <legend className="text-muted">{t("admin.product.matchesHint")}</legend>
            {others.map(({ id, ...other }) => {
              const checked = form.goes_with.includes(id);
              return (
                <label
                  key={id}
                  className="flex min-h-12 items-center gap-3 border-b border-line text-[17px] last:border-0"
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={!checked && form.goes_with.length >= MOST_MATCHES}
                    onChange={() =>
                      update({
                        goes_with: checked
                          ? form.goes_with.filter((chosen) => chosen !== id)
                          : [...form.goes_with, id],
                      })
                    }
                    className="size-6 shrink-0 accent-aubergine"
                  />
                  {other[`name_${locale}`]}
                </label>
              );
            })}
          </fieldset>
        </details>
        <Failure failure={failure} />
      </main>
      <ActionBar>
        <p
          role="status"
          className={done ? "pb-2 text-center font-semibold text-aubergine" : "sr-only"}
        >
          {done && t("admin.product.saved")}
        </p>
        <button
          type="submit"
          disabled={sending || !changed}
          className="btn bg-aubergine text-white"
        >
          {t(sending ? "admin.product.saving" : "admin.product.save")}
        </button>
      </ActionBar>
    </form>
  );
}
