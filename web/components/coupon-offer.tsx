"use client";

import { TicketPercent } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useEffect, useState } from "react";
import { Link } from "@/i18n/navigation";
import { useCoupon } from "@/lib/basket-context";
import { offerText, termsText } from "@/lib/coupon";
import { checkCoupon } from "./coupon-box";
import { Notice } from "./notice";

/** Opened from a shared link. Checked in the browser, so a link preview does nothing. */
export function CouponOffer({ code }: { code: string }) {
  const t = useTranslations();
  const locale = useLocale();
  const { setCoupon } = useCoupon();
  const [result, setResult] = useState<Awaited<ReturnType<typeof checkCoupon>> | null>(null);
  useEffect(() => {
    let current = true;
    void checkCoupon(code).then((answer) => {
      if (!current) return;
      if (answer.coupon) setCoupon(answer.coupon);
      setResult(answer);
    });
    return () => {
      current = false;
    };
  }, [code, setCoupon]);

  return (
    <>
      <div aria-live="polite" className="flex min-h-40 flex-col justify-center gap-4">
        {!result && <p className="text-center text-muted">{t("coupon.checking")}</p>}
        {result?.coupon && (
          <div className="flex flex-col items-center gap-2 rounded-card bg-lilac p-6 text-center">
            <TicketPercent aria-hidden size={36} className="text-aubergine" />
            <p className="text-[32px] leading-tight font-extrabold text-aubergine">
              {offerText(result.coupon, locale)}
            </p>
            <p>{termsText(result.coupon, locale)}</p>
            <p className="font-semibold">{t("coupon.saved", { code: result.coupon.code })}</p>
          </div>
        )}
        {result?.problem && (
          <Notice>
            <p className="font-semibold">{t(`coupon.reason.${result.problem}`)}</p>
          </Notice>
        )}
      </div>
      <Link href="/shop" className="btn bg-aubergine text-white">
        {t("common.shopNow")}
      </Link>
    </>
  );
}
