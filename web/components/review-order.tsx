"use client";

import { MessageCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useRef, useState, useTransition } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import type { OrderRequest } from "@/lib/api";
import { useBasket, useBasketSummary, useCatalogue, useCoupon } from "@/lib/basket-context";
import {
  type CheckoutDraft,
  EMPTY_DRAFT,
  isUnanswered,
  validateDraft,
  withToken,
} from "@/lib/checkout";
import { formatDay, formatMoney, itemName } from "@/lib/format";
import { whatsappChat } from "@/lib/contact";
import { type SubmitResult, submitOrder } from "@/lib/submit-order";
import { useOwnDraft } from "@/lib/use-draft";
import { DeliveryDaySheet } from "./delivery-day-sheet";
import { Notice } from "./notice";
import { Steps } from "./steps";
import { StickyBar } from "./sticky-bar";

type Problem = Extract<SubmitResult, { ok: false }>;

/** Kept for the next order in this tab. */
const remembered = ({
  name,
  phone,
  email,
  address,
  room,
  paymentMethod,
  filledFor,
}: CheckoutDraft) => ({
  name,
  phone,
  email,
  address,
  room,
  paymentMethod,
  filledFor,
});

export function ReviewOrder() {
  const t = useTranslations();
  const locale = useLocale();
  const router = useRouter();
  const { delivery_days: days, settings } = useCatalogue();
  const { basket, ready, complete } = useBasket();
  const summary = useBasketSummary();
  const { setCoupon } = useCoupon();
  const coupon = summary.coupon?.state === "applied" ? summary.coupon : null;
  const { draft, update } = useOwnDraft();
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const [problem, setProblem] = useState<Problem>();
  const [choosingDay, setChoosingDay] = useState(false);
  const [refreshing, startRefresh] = useTransition();
  const locked = useRef(false);

  const incomplete = !summary.canCheckout || Object.keys(validateDraft(draft)).length > 0;
  // Also covers items that sold out: the basket page shows which ones.
  useEffect(() => {
    // While an order is being sent or has just been saved, the basket may already be empty.
    if (ready && !done && !sending && incomplete) router.replace("/basket");
  }, [ready, done, sending, incomplete, router]);
  if (!ready || done || incomplete) return <main className="flex-1" />;

  // Never switch the day silently. The customer has to pick a new one.
  const day = days.find((d) => d.id === draft.deliveryDayId);
  const busy = sending || refreshing;
  // After a lost answer the order may already be saved. Sending the same order again
  // finds it, even if the day has closed in the meantime.
  const maybeSaved = !sending && isUnanswered(draft, basket, coupon?.code);
  const canOrder = !busy && (!!day || maybeSaved);
  const newTotal = draft.agreedTotalCents !== null && draft.agreedTotalCents !== summary.totalCents;
  const total = formatMoney(summary.totalCents, locale);

  async function order(source: OrderRequest["source"]) {
    if (locked.current || draft.deliveryDayId === null) return;
    locked.current = true;
    setSending(true);
    setProblem(undefined);
    const current = {
      ...withToken(draft, basket, coupon?.code),
      agreedTotalCents: summary.totalCents,
    };
    // Saved before sending, so it also survives a reload while the answer is on its way.
    update({ ...current, unanswered: current.clientToken });
    const result = await submitOrder({
      client_token: current.clientToken,
      source,
      locale,
      name: current.name,
      phone: current.phone,
      email: current.email,
      address: current.address,
      room: current.room,
      note: current.note,
      delivery_day_id: draft.deliveryDayId,
      payment_method: current.paymentMethod,
      items: summary.lines.map((line) => ({ option_id: line.optionId, quantity: line.quantity })),
      coupon: coupon?.code ?? null,
      expected_total_cents: summary.totalCents,
      website: current.website,
    });
    if (result.ok) {
      setDone(true);
      complete();
      if (coupon) setCoupon(null); // used
      update({ ...EMPTY_DRAFT, ...remembered(current) });
      const wa = source === "website_whatsapp" ? "?wa=1" : "";
      router.replace(`/order/${result.order.public_code}${wa}`);
      return;
    }
    if (result.code !== "network") update({ unanswered: "" });
    locked.current = false;
    setSending(false);
    setProblem(result);
    // The new total is shown with the reason, and the customer decides again.
    if (result.code === "coupon") setCoupon(null);
    if (
      ["delivery_closed", "unavailable", "below_minimum", "price_changed", "coupon"].includes(
        result.code,
      )
    ) {
      startRefresh(() => {
        router.refresh();
        // In the same transition, so the sheet appears together with the refreshed days.
        if (result.code === "delivery_closed") setChoosingDay(true);
      });
    }
  }

  const message = (() => {
    if (maybeSaved) return t("review.network");
    if (!day) return t("review.delivery_closed");
    if (problem?.code === "coupon") {
      const reason = t(`coupon.reason.${problem.reason ?? "unknown"}`);
      return t("coupon.refused", { reason, amount: total });
    }
    if (newTotal) return t("review.price_changed", { amount: total });
    switch (problem?.code) {
      case "invalid":
        if (problem.fields?.includes("phone")) return t("errors.phone");
        if (problem.fields?.includes("email")) return t("errors.email");
        return t("review.invalid");
      case "too_many":
        return t("review.too_many");
    }
  })();

  const facts = [
    [t("review.itemsAndDelivery", { count: summary.count }), total],
    [t("checkout.day"), day ? formatDay(day.date, locale) : "–"],
    [t("checkout.payment"), t(`checkout.${draft.paymentMethod}`)],
    [t("review.to"), [draft.name, draft.address, draft.room].filter((x) => x.trim()).join(", ")],
    [t("review.phone"), draft.phone],
  ];

  return (
    <>
      <main className="flex flex-1 flex-col lg:grid lg:flex-none lg:grid-cols-[1fr_24rem] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-x-12 lg:gap-y-6 lg:shell lg:pt-4 lg:pb-10">
        <div className="flex flex-col gap-4 shell pt-4 lg:row-span-2 lg:p-0">
          <h2 className="text-[26px] leading-tight font-extrabold text-aubergine">
            {t("review.heading")}
          </h2>
          <Notice>
            <strong>{t("review.notBinding")}</strong> {t("review.notBindingText")}
          </Notice>
          <div className="rounded-card border border-line bg-white p-4">
            <ul className="mb-3 flex flex-col gap-1.5 border-b border-line pb-3">
              {summary.lines.map((line) => (
                <li key={line.optionId} className="flex justify-between gap-3">
                  <span>
                    {line.quantity} × {itemName(line.product!, line.option!, locale)}
                  </span>
                  <span>{formatMoney(line.lineCents, locale)}</span>
                </li>
              ))}
              {coupon && (
                <li className="flex justify-between gap-3 font-semibold">
                  <span className="wrap-anywhere">{t("coupon.line", { code: coupon.code })}</span>
                  <span>−{formatMoney(coupon.discountCents, locale)}</span>
                </li>
              )}
            </ul>
            <dl className="flex flex-col gap-1.5">
              {facts.map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="shrink-0 text-muted">{label}</dt>
                  <dd className="min-w-0 text-right font-bold break-words">{value}</dd>
                </div>
              ))}
            </dl>
            <Link
              href="/basket"
              className="mt-4 flex min-h-12 items-center justify-center rounded-field border border-aubergine font-bold text-aubergine"
            >
              {t("review.edit")}
            </Link>
          </div>
        </div>
        <div className="flex flex-col gap-4 shell pt-4 pb-6 lg:p-0">
          <h2 className="mt-2 text-[21px] font-extrabold">{t("review.next")}</h2>
          <Steps
            steps={[
              { title: t("steps.confirm"), text: t("steps.confirmText") },
              { title: t("steps.butcher"), text: t("steps.butcherText") },
              {
                title: t("steps.delivery"),
                text: day ? formatDay(day.date, locale) : t("steps.deliveryText"),
              },
            ]}
          />
        </div>
        <StickyBar className="lg:col-start-2">
          <div className="flex flex-col gap-2">
            {message && (
              <Notice role="alert">
                <p className="font-semibold">{message}</p>
                {!day && !maybeSaved && (
                  <button
                    type="button"
                    onClick={() => setChoosingDay(true)}
                    className="min-h-12 font-bold text-aubergine underline underline-offset-3"
                  >
                    {t("checkout.chooseDay")}
                  </button>
                )}
              </Notice>
            )}
            <button
              type="button"
              disabled={!canOrder}
              onClick={() => order("website")}
              className="btn bg-aubergine text-white"
            >
              {sending ? t("review.sending") : t("review.orderNow", { amount: total })}
            </button>
            {whatsappChat({ settings }) && (
              <button
                type="button"
                disabled={!canOrder}
                onClick={() => order("website_whatsapp")}
                className="btn bg-whatsapp text-whatsapp-ink"
              >
                <MessageCircle aria-hidden size={22} />
                {t("review.orderWhatsapp")}
              </button>
            )}
          </div>
        </StickyBar>
      </main>
      {choosingDay && (
        <DeliveryDaySheet
          days={days}
          selectedId={day?.id ?? null}
          onSelect={(id) => {
            update({ deliveryDayId: id });
            setProblem(undefined);
          }}
          onClose={() => setChoosingDay(false)}
        />
      )}
    </>
  );
}
