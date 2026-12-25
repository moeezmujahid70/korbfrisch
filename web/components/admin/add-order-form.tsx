"use client";

import { useLocale, useTranslations } from "next-intl";
import { useRouter as useRefresh } from "next/navigation";
import {
  type ComponentProps,
  type FormEvent,
  type ReactNode,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { useRouter } from "@/i18n/navigation";
import { type AdminFailure, adminSend } from "@/lib/admin/client";
import { EMPTY_ORDER, type NewOrder, orderTotals, parseNewOrder } from "@/lib/admin/new-order";
import { type AdminOrder, type OrderOptions, SOURCES } from "@/lib/admin/types";
import { setQuantity } from "@/lib/basket";
import { type DraftError, validateDraft, withToken } from "@/lib/checkout";
import { formatDay, formatMoney, formatPerKg, itemName } from "@/lib/format";
import { isSoldOut } from "@/lib/products";
import { searchProducts } from "@/lib/search";
import { createStored } from "@/lib/stored";
import { Notice } from "../notice";
import { QuantityStepper } from "../quantity-stepper";
import { ActionBar } from "./action-bar";
import { Failure } from "./failure";
import { OrderCoupon } from "./order-coupon";
import { FIELD } from "./ui";

// Kept until it is saved, so logging in again in between loses nothing.
const stored = createStored("korbfrisch.admin.new-order", () => sessionStorage, parseNewOrder);

type TextKey = "name" | "phone" | "email" | "address" | "room" | "note";
type Errors = Partial<Record<TextKey | "deliveryDayId", DraftError>>;
/** Refusals after which prices, items or days must be loaded again. */
const OUT_OF_DATE = ["price_changed", "unavailable", "delivery_closed"];
const TEXT_KEYS: TextKey[] = ["name", "phone", "email", "address", "room", "note"];

function Row({
  id,
  label,
  error,
  children,
}: {
  id: string;
  label: string;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block font-bold">
        {label}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="mt-1 font-semibold text-aubergine">
          {error}
        </p>
      )}
    </div>
  );
}

export function AddOrderForm({ options }: { options: OrderOptions }) {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const { refresh } = useRefresh();
  const form = useRef<HTMLFormElement>(null);
  const draft = useSyncExternalStore(stored.subscribe, stored.read, () => EMPTY_ORDER);
  const update = (changes: Partial<NewOrder>) => stored.write({ ...stored.read(), ...changes });
  const [query, setQuery] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<AdminFailure | null>(null);

  const totals = orderTotals(draft.basket, options, draft.coupon);
  const day = options.delivery_days.find((d) => d.id === draft.deliveryDayId);
  const found = new Set(searchProducts(options.products, query).map((p) => p.id));
  const choices = options.products.flatMap((product) =>
    product.options
      .filter((option) => found.has(product.id) || draft.basket[option.id])
      .map((option) => ({ product, option })),
  );

  function show(found: Errors) {
    setErrors(found);
    const first = Object.keys(found)[0];
    if (first) form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    return !first;
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    setFailure(null);
    if (!show(validateDraft({ ...draft, deliveryDayId: day?.id ?? null }) as Errors)) return;
    const ready = withToken(draft, draft.basket);
    stored.write(ready);
    setSending(true);
    const result = await adminSend<AdminOrder>("POST", "/orders", {
      client_token: ready.clientToken,
      source: ready.source,
      locale: ready.locale,
      ...Object.fromEntries(TEXT_KEYS.map((key) => [key, ready[key]])),
      delivery_day_id: day?.id,
      payment_method: ready.paymentMethod,
      items: totals.items,
      coupon: ready.coupon?.code ?? null,
      expected_total_cents: totals.totalCents,
    });
    setSending(false);
    if (result.ok) {
      stored.write(EMPTY_ORDER);
      router.push(`/admin/orders/${result.data.id}`);
      return;
    }
    setFailure(result);
    const fields = result.details.fields;
    if (Array.isArray(fields)) {
      const wrong = TEXT_KEYS.filter((key) => fields.includes(key));
      show(Object.fromEntries(wrong.map((key) => [key, key])) as Errors);
    } else if (OUT_OF_DATE.includes(result.code)) {
      refresh();
    }
  }

  const text = (key: TextKey, more: ComponentProps<"input"> & { rows?: number }) => {
    const Tag = (key === "note" ? "textarea" : "input") as "input";
    const error = errors[key];
    return (
      <Row id={key} label={t(`checkout.${key}`)} error={error && t(`errors.${error}`)}>
        <Tag
          id={key}
          name={key}
          value={draft[key]}
          autoComplete="off"
          onChange={(event) => {
            update({ [key]: event.target.value });
            if (error) setErrors({ ...errors, [key]: undefined });
          }}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${key}-error` : undefined}
          className={FIELD}
          {...more}
        />
      </Row>
    );
  };

  return (
    // "post" keeps customer details out of the address if it is sent before the page is ready.
    <form ref={form} method="post" noValidate onSubmit={save} className="flex flex-1 flex-col">
      <main className="flex flex-col gap-4 shell pt-4 pb-6">
        <h2 className="text-[21px] font-extrabold">{t("admin.order.items")}</h2>
        <input
          type="search"
          aria-label={t("shop.search")}
          placeholder={t("shop.search")}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          className={FIELD}
        />
        {choices.length === 0 && <p>{t("shop.nothing")}</p>}
        <ul className="flex flex-col rounded-card border border-line bg-white px-4">
          {choices.map(({ product, option }) => {
            const name = itemName(product, option, locale);
            return (
              <li
                key={option.id}
                className="flex items-center justify-between gap-3 border-b border-line py-3 last:border-0"
              >
                <span className="min-w-0">
                  <strong className="block leading-snug">{name}</strong>
                  {formatMoney(option.price_cents, locale)}{" "}
                  <span className="text-muted">
                    ({formatPerKg(option.price_per_kg_cents, option.pack_unit, locale)})
                  </span>
                  {(isSoldOut(product) || !option.available) && (
                    <span className="block font-semibold text-saffron-ink">
                      {t("common.soldOut")}
                    </span>
                  )}
                </span>
                <QuantityStepper
                  name={name}
                  quantity={draft.basket[option.id] ?? 0}
                  onChange={(quantity) =>
                    update({ basket: setQuantity(draft.basket, option.id, quantity) })
                  }
                />
              </li>
            );
          })}
        </ul>

        <h2 className="mt-2 text-[21px] font-extrabold">{t("admin.newOrder.customer")}</h2>
        {text("name", { maxLength: 100 })}
        {text("phone", { type: "tel", maxLength: 40 })}
        {text("address", { maxLength: 200 })}
        {text("room", { maxLength: 50 })}
        {text("email", { type: "email", maxLength: 200 })}
        {text("note", { rows: 3, maxLength: 500 })}
        <Row id="locale" label={t("admin.newOrder.language")}>
          <select
            id="locale"
            value={draft.locale}
            onChange={(event) => update({ locale: event.target.value === "en" ? "en" : "de" })}
            className={FIELD}
          >
            <option value="de">Deutsch</option>
            <option value="en">English</option>
          </select>
        </Row>

        <h2 className="mt-2 text-[21px] font-extrabold">{t("admin.newOrder.delivery")}</h2>
        <Row
          id="deliveryDayId"
          label={t("checkout.day")}
          error={errors.deliveryDayId && t("errors.day")}
        >
          <select
            id="deliveryDayId"
            name="deliveryDayId"
            value={day?.id ?? ""}
            onChange={(event) => {
              update({ deliveryDayId: Number(event.target.value) || null });
              setErrors({ ...errors, deliveryDayId: undefined });
            }}
            aria-invalid={errors.deliveryDayId ? true : undefined}
            aria-describedby={errors.deliveryDayId ? "deliveryDayId-error" : undefined}
            className={FIELD}
          >
            <option value="">{t("checkout.chooseDay")}</option>
            {options.delivery_days.map((d) => (
              <option key={d.id} value={d.id}>
                {formatDay(d.date, locale)}
                {!d.orderable
                  ? ` (${t("admin.newOrder.closed")})`
                  : d.full && ` (${t("admin.newOrder.full")})`}
              </option>
            ))}
          </select>
        </Row>
        <Row id="payment" label={t("checkout.payment")}>
          <select
            id="payment"
            value={draft.paymentMethod}
            onChange={(event) =>
              update({
                paymentMethod: event.target.value === "bank_transfer" ? "bank_transfer" : "cash",
              })
            }
            className={FIELD}
          >
            <option value="cash">{t("checkout.cash")}</option>
            <option value="bank_transfer">{t("checkout.bank_transfer")}</option>
          </select>
        </Row>
        <Row id="source" label={t("admin.orders.source")}>
          <select
            id="source"
            value={draft.source}
            onChange={(event) =>
              update({ source: SOURCES.find((s) => s === event.target.value) ?? "whatsapp_chat" })
            }
            className={FIELD}
          >
            {SOURCES.map((source) => (
              <option key={source} value={source}>
                {t(`admin.source.${source}`)}
              </option>
            ))}
          </select>
        </Row>

        <OrderCoupon
          coupon={draft.coupon}
          goodsCents={totals.subtotalCents}
          discountCents={totals.discountCents}
          phone={draft.phone}
          onChange={(coupon) => update({ coupon })}
        />

        {totals.items.length > 0 && totals.subtotalCents < options.min_order_cents && (
          <Notice>
            {t("admin.newOrder.belowMinimum", {
              amount: formatMoney(options.min_order_cents, locale),
            })}
          </Notice>
        )}
        {day && !day.orderable && <Notice>{t("admin.newOrder.dayClosed")}</Notice>}
        {day?.orderable && day.full && <Notice>{t("admin.newOrder.dayFull")}</Notice>}
        <Failure failure={failure} />
      </main>
      <ActionBar>
        <button
          type="submit"
          disabled={sending || totals.items.length === 0}
          className="btn bg-aubergine text-white"
        >
          {sending
            ? t("review.sending")
            : t("admin.newOrder.save", { amount: formatMoney(totals.totalCents, locale) })}
        </button>
      </ActionBar>
    </form>
  );
}
