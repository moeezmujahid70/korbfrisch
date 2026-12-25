"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { type AdminFailure, adminSend } from "@/lib/admin/client";
import type { CouponProblem } from "@/lib/admin/types";
import { type Coupon, offerText } from "@/lib/coupon";
import { formatMoney } from "@/lib/format";
import { Notice } from "../notice";
import { Failure } from "./failure";
import { TextField } from "./text-field";

type Props = {
  coupon: Coupon | null;
  goodsCents: number;
  discountCents: number;
  phone: string;
  onChange: (coupon: Coupon | null) => void;
};

/** Offers are often answered in a chat, so the founder can use any coupon, with a warning. */
export function OrderCoupon({ coupon, goodsCents, discountCents, phone, onChange }: Props) {
  const t = useTranslations("admin.coupons");
  const tCoupon = useTranslations("coupon");
  const locale = useLocale();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<CouponProblem | null>(null);
  const [failure, setFailure] = useState<AdminFailure | null>(null);

  async function check() {
    if (!code.trim() || busy) return;
    setBusy(true);
    setFailure(null);
    const result = await adminSend<{ coupon: Coupon; problem: CouponProblem | null }>(
      "POST",
      "/coupons/check",
      { code, goods_cents: goodsCents, phone },
    );
    setBusy(false);
    if (!result.ok) return setFailure(result);
    setProblem(result.data.problem);
    onChange(result.data.coupon);
    setCode("");
  }

  if (coupon) {
    return (
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3 rounded-field border border-field bg-white px-4 py-1">
          <span className="min-w-0 wrap-anywhere">
            <strong>{coupon.code}</strong> ({offerText(coupon, locale)}): −
            {formatMoney(discountCents, locale)}
          </span>
          <button
            type="button"
            onClick={() => {
              onChange(null);
              setProblem(null);
            }}
            className="min-h-12 min-w-12 shrink-0 font-bold text-aubergine underline underline-offset-3"
          >
            {tCoupon("remove")}
          </button>
        </div>
        {problem && (
          <Notice role="status">
            {t(`problem.${problem}`)} {t("anyway")}
          </Notice>
        )}
      </div>
    );
  }
  return (
    <div
      className="flex flex-col gap-3"
      onKeyDown={(event) => {
        if (event.key !== "Enter" || !(event.target instanceof HTMLInputElement)) return;
        event.preventDefault(); // would save the order
        void check();
      }}
    >
      <TextField
        name="coupon"
        label={tCoupon("label")}
        maxLength={40}
        value={code}
        onChange={setCode}
      />
      <Failure failure={failure} />
      <button
        type="button"
        disabled={busy}
        onClick={check}
        className="btn border border-aubergine bg-white text-aubergine"
      >
        {tCoupon("apply")}
      </button>
    </div>
  );
}
