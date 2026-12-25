"use client";

import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { useRouter } from "@/i18n/navigation";
import {
  type CouponField,
  type CouponForm as Form,
  readCouponForm,
  readValue,
  toCouponForm,
} from "@/lib/admin/coupon-form";
import type { AdminCoupon } from "@/lib/admin/types";
import { useChange } from "@/lib/admin/use-change";
import { COUPON_KINDS, discountCents, offerText } from "@/lib/coupon";
import { formatMoney } from "@/lib/format";
import { Notice } from "../notice";
import { ActionBar } from "./action-bar";
import { Failure } from "./failure";
import { LeaveGuard } from "./leave-guard";
import { TextField } from "./text-field";
import { FIELD } from "./ui";

const EXAMPLE_CENTS = 3500;

type Props = {
  /** Empty for a new coupon. */
  coupon?: AdminCoupon;
  /** Suggested for a new coupon. */
  days: { starts_on: string; ends_on: string };
  deliveryFeeCents: number;
};

export function CouponForm({ coupon, days, deliveryFeeCents }: Props) {
  const t = useTranslations("admin.coupons");
  const locale = useLocale();
  const router = useRouter();
  const { change, busy, failure } = useChange();
  const [saved] = useState<Form>(() =>
    coupon
      ? toCouponForm(coupon, locale)
      : {
          code: "",
          kind: "percent",
          value: "",
          min_order_cents: "",
          ...days,
          max_uses: "",
          max_uses_per_phone: "1",
          note: "",
        },
  );
  const [form, setForm] = useState(saved);
  const [wrong, setWrong] = useState<CouponField[]>([]);
  const [done, setDone] = useState(false);
  const changed = JSON.stringify(form) !== JSON.stringify(saved);
  const value = readValue(form.kind, form.value);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const { terms, offer, wrong } = readCouponForm(form);
    setWrong(wrong);
    if (wrong.length > 0) {
      element.querySelector<HTMLElement>(`[name="${wrong[0]}"]`)?.focus();
      return;
    }
    const result = coupon
      ? await change("PUT", `/coupons/${coupon.id}`, terms)
      : await change("POST", "/coupons", { ...terms, ...offer });
    if (!result.ok) return;
    setDone(true);
    router.push("/admin/coupons");
  }

  const set = (key: CouponField, value: string) => {
    setForm({ ...form, [key]: value });
    setWrong(wrong.filter((name) => name !== key));
  };
  const field = (key: Exclude<CouponField, "kind">, more: object = {}, hint?: string) => (
    <div>
      <TextField
        name={key}
        label={t(`fields.${key}`)}
        value={form[key]}
        onChange={(value) => set(key, value)}
        error={wrong.includes(key) ? t(`errors.${key}`) : undefined}
        {...more}
      />
      {hint && <p className="mt-1 text-muted">{hint}</p>}
    </div>
  );

  return (
    <form noValidate onSubmit={save} className="flex flex-1 flex-col">
      <LeaveGuard active={changed && !busy && !done} />
      <main className="flex flex-col gap-4 shell pt-4 pb-6">
        {coupon ? (
          <div className="rounded-card border border-line bg-white p-4">
            <strong className="block text-[21px] font-extrabold wrap-anywhere">
              {coupon.code}
            </strong>
            {offerText(coupon, locale)}
            <p className="text-muted">{t("fixedHint")}</p>
          </div>
        ) : (
          <>
            <div>
              <label htmlFor="kind" className="mb-1 block font-bold">
                {t("fields.kind")}
              </label>
              <select
                id="kind"
                name="kind"
                value={form.kind}
                onChange={(event) => set("kind", event.target.value)}
                className={FIELD}
              >
                {COUPON_KINDS.map((kind) => (
                  <option key={kind} value={kind}>
                    {t(`kinds.${kind}`)}
                  </option>
                ))}
              </select>
            </div>
            {form.kind !== "free_delivery" &&
              field("value", {
                label: t(form.kind === "percent" ? "percentValue" : "fixedValue"),
                inputMode: form.kind === "percent" ? "numeric" : "decimal",
              })}
            {value !== null && (
              <Notice role="status">
                {t("example", {
                  goods: formatMoney(EXAMPLE_CENTS, locale),
                  discount: formatMoney(
                    discountCents({ kind: form.kind, value }, EXAMPLE_CENTS, deliveryFeeCents),
                    locale,
                  ),
                })}
              </Notice>
            )}
            {field("code", { maxLength: 30, autoCapitalize: "characters" }, t("codeHint"))}
          </>
        )}
        {field("min_order_cents", { inputMode: "decimal" }, t("minimumHint"))}
        {field("starts_on", { type: "date" })}
        {field("ends_on", { type: "date" }, t("daysHint"))}
        {field("max_uses", { inputMode: "numeric" }, t("usesHint"))}
        {field("max_uses_per_phone", { inputMode: "numeric" }, t("noLimit"))}
        {field("note", { maxLength: 200 }, t("noteHint"))}
        <Failure failure={failure} />
      </main>
      <ActionBar>
        <button
          type="submit"
          disabled={busy || done || (!!coupon && !changed)}
          className="btn bg-aubergine text-white"
        >
          {t(coupon ? "save" : "create")}
        </button>
      </ActionBar>
    </form>
  );
}
