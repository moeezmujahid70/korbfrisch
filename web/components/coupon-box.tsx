"use client";

import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { useBasketSummary, useCoupon } from "@/lib/basket-context";
import { type Coupon, type CouponReason, couponReason } from "@/lib/coupon";
import { formatMoney } from "@/lib/format";
import { send } from "@/lib/send";
import { Notice } from "./notice";

type Problem = CouponReason | "too_many" | "network";

/** Asks the API whether a code works right now. */
export async function checkCoupon(code: string) {
  const result = await send<Coupon>("POST", "/coupons/check", { code });
  if (result.ok) return { coupon: result.data, problem: null };
  const problem: Problem =
    result.code === "coupon"
      ? couponReason(result.details.reason)
      : result.code === "too_many"
        ? "too_many"
        : result.code === "invalid"
          ? "unknown"
          : "network";
  return { coupon: null, problem };
}

/** Whether the code itself is the problem, and not the connection. */
export const isFinal = (problem: Problem) => problem !== "network" && problem !== "too_many";

/** One line for the list of amounts, with a button to take the coupon off again. */
export function CouponLine() {
  const t = useTranslations("coupon");
  const locale = useLocale();
  const { coupon } = useBasketSummary();
  const { setCoupon } = useCoupon();
  if (!coupon) return null;
  return (
    <>
      <dt className="flex flex-wrap items-center gap-x-3 wrap-anywhere">
        {t("line", { code: coupon.code })}
        <button
          type="button"
          onClick={() => setCoupon(null)}
          className="min-h-12 min-w-12 font-bold text-aubergine underline underline-offset-3"
        >
          {t("remove")}
        </button>
      </dt>
      <dd className="self-center text-right">−{formatMoney(coupon.discountCents, locale)}</dd>
    </>
  );
}

/**
 * The field for a code, or what is still missing for the saved coupon.
 * While an order is unanswered it may already be saved and have used up the coupon itself.
 * The coupon then stays, so sending the same order again finds it.
 */
export function CouponBox({ unanswered }: { unanswered: boolean }) {
  const t = useTranslations("coupon");
  const locale = useLocale();
  const { coupon: used } = useBasketSummary();
  const { coupon, setCoupon } = useCoupon();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);

  // A coupon can wait on the phone for weeks, so it is checked again before it counts.
  const code = coupon?.code;
  useEffect(() => {
    if (!code || unanswered) return;
    let current = true;
    void checkCoupon(code).then((result) => {
      if (!current) return;
      if (result.coupon) setCoupon(result.coupon);
      else if (isFinal(result.problem)) {
        setCoupon(null);
        setProblem(result.problem);
      }
    });
    return () => {
      current = false;
    };
  }, [code, unanswered, setCoupon]);

  async function apply() {
    if (!text.trim() || busy) return;
    setBusy(true);
    setProblem(null);
    const result = await checkCoupon(text);
    setBusy(false);
    setProblem(result.problem);
    if (!result.coupon) return;
    setCoupon(result.coupon);
    setText("");
  }

  if (used) {
    if (used.state === "applied") return null;
    return (
      <Notice role="status">
        {used.state === "free"
          ? t("alreadyFree", { code: used.code })
          : t("missing", { code: used.code, amount: formatMoney(used.missingCents, locale) })}
      </Notice>
    );
  }
  return (
    <div>
      <label htmlFor="coupon" className="mb-1 block font-bold">
        {t("label")}
      </label>
      <div className="flex gap-2">
        <input
          id="coupon"
          value={text}
          maxLength={40}
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          onChange={(event) => {
            setText(event.target.value);
            setProblem(null);
          }}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault(); // would send the order form
            void apply();
          }}
          aria-invalid={problem ? true : undefined}
          aria-describedby={problem ? "coupon-error" : undefined}
          className="min-h-13 w-full min-w-0 rounded-field border border-field bg-white px-4 py-3 text-[17px] uppercase aria-invalid:border-2 aria-invalid:border-aubergine"
        />
        <button
          type="button"
          disabled={busy}
          onClick={apply}
          className="min-h-13 shrink-0 rounded-field border border-aubergine bg-white px-5 font-bold text-aubergine"
        >
          {t("apply")}
        </button>
      </div>
      <p id="coupon-error" role="status" className="mt-1 font-semibold text-aubergine empty:hidden">
        {problem && t(`reason.${problem}`)}
      </p>
    </div>
  );
}
