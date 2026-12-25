"use client";

import { CalendarDays } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, type HTMLAttributes, useEffect, useRef, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { suggestionsFor } from "@/lib/suggest";
import { useAccount, useBasket, useBasketSummary, useCatalogue } from "@/lib/basket-context";
import { addressChoices } from "@/lib/account";
import { type CheckoutDraft, validateDraft } from "@/lib/checkout";
import { formatDay, formatDeadline, formatMoney } from "@/lib/format";
import { useOwnDraft } from "@/lib/use-draft";
import { AddressChoice } from "./address-choice";
import { BasketLines } from "./basket-lines";
import { CouponBox, CouponLine } from "./coupon-box";
import { DeliveryDaySheet } from "./delivery-day-sheet";
import { MinimumProgress } from "./minimum-progress";
import { Notice } from "./notice";
import { OrderAgain } from "./order-again";
import { StickyBar } from "./sticky-bar";
import { Suggestions } from "./suggestions";

type Errors = ReturnType<typeof validateDraft>;
type TextKey = "name" | "phone" | "email" | "address" | "room" | "note";

const FIELD =
  "min-h-13 w-full rounded-field border border-field bg-white px-4 py-3 text-[17px] aria-invalid:border-2 aria-invalid:border-aubergine";

export function CheckoutForm() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const form = useRef<HTMLFormElement>(null);
  const catalogue = useCatalogue();
  const { delivery_days: days, settings } = catalogue;
  const { basket, ready } = useBasket();
  const account = useAccount();
  const summary = useBasketSummary();
  const { draft, update } = useOwnDraft();
  const [errors, setErrors] = useState<Errors>({});
  const [choosingDay, setChoosingDay] = useState(false);

  // Remember the suggested day, so it is never swapped for another one unnoticed.
  const firstDayId = days[0]?.id;
  useEffect(() => {
    if (ready && draft.deliveryDayId === null && firstDayId) update({ deliveryDayId: firstDayId });
  });

  if (!ready) return <main className="flex-1" />;
  if (summary.lines.length === 0) {
    return (
      <main className="flex flex-1 flex-col justify-center gap-3 shell py-4 text-center lg:[--shell-width:36rem]">
        <h2 className="text-[21px] font-extrabold">{t("basket.empty")}</h2>
        <p>{t("basket.emptyText")}</p>
        <Link href="/shop" className="btn mt-2 bg-aubergine text-white">
          {t("common.shopNow")}
        </Link>
        <OrderAgain />
      </main>
    );
  }

  const day = days.find((d) => d.id === draft.deliveryDayId);
  const hasMeat = summary.lines.some((line) => line.product?.category === "meat");

  function submit(event: FormEvent) {
    event.preventDefault();
    const complete = { ...draft, deliveryDayId: day?.id ?? null };
    const found = validateDraft(complete);
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) {
      form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    update({ agreedTotalCents: summary.totalCents });
    router.push("/review");
  }

  const text = (
    key: TextKey,
    attributes: HTMLAttributes<HTMLElement> & Record<string, unknown>,
  ) => {
    const error = errors[key];
    const hint = key === "phone" ? "phone-hint" : undefined;
    const Tag = key === "note" ? "textarea" : "input";
    return (
      <div>
        <label htmlFor={key} className="mb-1 block font-bold">
          {t(`checkout.${key}`)}
        </label>
        <Tag
          id={key}
          name={key}
          value={draft[key]}
          onChange={(event: { target: { value: string } }) => {
            update({ [key]: event.target.value } as Partial<CheckoutDraft>);
            if (error) setErrors({ ...errors, [key]: undefined });
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${key}-error` : hint}
          className={FIELD}
          {...attributes}
        />
        {error ? (
          <p id={`${key}-error`} className="mt-1 font-semibold text-aubergine">
            {t(`errors.${error}`)}
          </p>
        ) : (
          hint && (
            <p id={hint} className="mt-1 text-muted">
              {t("checkout.phoneHint")}
            </p>
          )
        )}
      </div>
    );
  };

  return (
    <form ref={form} noValidate onSubmit={submit} className="flex flex-1 flex-col lg:flex-none">
      <main className="flex flex-1 flex-col lg:grid lg:grid-cols-[1fr_24rem] lg:grid-rows-[auto_auto_auto_1fr] lg:items-start lg:gap-x-12 lg:gap-y-4 lg:shell lg:pb-10">
        <div className="flex flex-col gap-4 shell lg:col-start-2 lg:row-start-3 lg:p-0">
          <BasketLines />
          {summary.lines.some((line) => !line.orderable) && (
            <Notice role="alert">{t("basket.unavailableHint")}</Notice>
          )}
          <MinimumProgress />
        </div>
        <Suggestions
          products={suggestionsFor(basket, catalogue)}
          className="shell pt-4 lg:col-start-2 lg:row-start-4 lg:p-0"
        />
        <div className="flex flex-col gap-4 shell pt-4 lg:col-start-1 lg:row-span-4 lg:row-start-1 lg:p-0">
          <h2 className="mt-2 text-[21px] font-extrabold">{t("checkout.details")}</h2>
          {settings.accounts && !account && (
            <p>
              {t("checkout.known")}{" "}
              <Link
                href="/login?next=basket"
                className="inline-flex min-h-12 min-w-12 items-center font-bold text-aubergine underline underline-offset-3"
              >
                {t("login.title")}
              </Link>
            </p>
          )}
          {text("name", { autoComplete: "name", maxLength: 100, required: true })}
          {text("phone", { type: "tel", autoComplete: "tel", maxLength: 40, required: true })}
          {text("email", { type: "email", autoComplete: "email", maxLength: 200 })}
          {account && (
            <AddressChoice
              choices={addressChoices(account)}
              draft={draft}
              onChoose={(changes) => {
                update(changes);
                setErrors({ ...errors, address: undefined });
              }}
            />
          )}
          {text("address", { autoComplete: "street-address", maxLength: 200, required: true })}
          {text("room", { autoComplete: "off", maxLength: 50 })}
          <div aria-hidden className="absolute -left-[9999px]">
            <input
              name="korbfrisch-extra"
              tabIndex={-1}
              autoComplete="off"
              value={draft.website}
              onChange={(event) => update({ website: event.target.value })}
            />
          </div>

          <h2 className="mt-2 text-[21px] font-extrabold">{t("checkout.day")}</h2>
          {day ? (
            <div className="flex items-center gap-3 rounded-field border border-field bg-white px-4 py-2">
              <CalendarDays aria-hidden size={24} className="shrink-0 text-aubergine" />
              <p className="flex-1">
                <strong className="block text-[17px] leading-snug">
                  {formatDay(day.date, locale)}
                </strong>
                <span className="block leading-snug text-muted">
                  {t("banner.deadline", { deadline: formatDeadline(day.deadline_at, locale) })}
                </span>
              </p>
              {days.length > 1 && (
                <button
                  type="button"
                  onClick={() => setChoosingDay(true)}
                  className="min-h-12 font-bold text-aubergine underline underline-offset-3"
                >
                  {t("checkout.change")}
                </button>
              )}
            </div>
          ) : days.length === 0 ? (
            <Notice>{t("checkout.noDay")}</Notice>
          ) : (
            <Notice role="alert">
              <p className="font-semibold">{t("review.delivery_closed")}</p>
              <button
                type="button"
                onClick={() => setChoosingDay(true)}
                className="min-h-12 font-bold text-aubergine underline underline-offset-3"
              >
                {t("checkout.chooseDay")}
              </button>
            </Notice>
          )}

          <fieldset>
            <legend className="mt-2 mb-3 text-[21px] font-extrabold">
              {t("checkout.payment")}
            </legend>
            <div className="grid grid-cols-2 gap-2">
              {(["cash", "bank_transfer"] as const).map((method) => (
                <label
                  key={method}
                  className="flex min-h-13 cursor-pointer items-center justify-center rounded-field border-2 border-line bg-white px-2 text-center font-bold has-checked:border-aubergine has-checked:bg-lilac has-checked:text-aubergine has-focus-visible:outline-3 has-focus-visible:outline-saffron"
                >
                  <input
                    type="radio"
                    name="payment"
                    className="sr-only"
                    checked={draft.paymentMethod === method}
                    onChange={() => update({ paymentMethod: method })}
                  />
                  {t(`checkout.${method}`)}
                </label>
              ))}
            </div>
            <p className="mt-2 text-muted">{t("checkout.nothingOnline")}</p>
          </fieldset>
          {text("note", { rows: 3, maxLength: 500 })}
        </div>
        <div className="flex flex-col gap-4 shell pt-4 pb-6 lg:col-start-2 lg:row-start-1 lg:p-0">
          <CouponBox unanswered={draft.unanswered !== ""} />
          <dl className="mt-2 grid grid-cols-[1fr_auto] gap-y-1.5 border-t border-line pt-4 lg:mt-0 lg:border-0 lg:pt-0">
            <dt>{t("basket.items")}</dt>
            <dd className="text-right">{formatMoney(summary.subtotalCents, locale)}</dd>
            <dt>{t("basket.delivery")}</dt>
            <dd className="text-right">{formatMoney(summary.deliveryCents, locale)}</dd>
            <CouponLine />
            <dt className="text-[19px] font-extrabold">{t("basket.total")}</dt>
            <dd className="text-right text-[19px] font-extrabold">
              {formatMoney(summary.totalCents, locale)}
            </dd>
          </dl>
          {hasMeat && <Notice>{t("common.weightNote")}</Notice>}
        </div>
        <StickyBar className="lg:col-start-2 lg:row-start-2">
          <button
            type="submit"
            disabled={!summary.canCheckout || !day}
            className="btn bg-aubergine text-white"
          >
            {t("basket.review", { amount: formatMoney(summary.totalCents, locale) })}
          </button>
        </StickyBar>
      </main>
      {choosingDay && (
        <DeliveryDaySheet
          days={days}
          selectedId={day?.id ?? null}
          onSelect={(id) => update({ deliveryDayId: id })}
          onClose={() => setChoosingDay(false)}
        />
      )}
    </form>
  );
}
