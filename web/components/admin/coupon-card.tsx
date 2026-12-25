"use client";

import { MessageCircle } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { routing } from "@/i18n/routing";
import type { AdminCoupon } from "@/lib/admin/types";
import { useChange } from "@/lib/admin/use-change";
import { withText } from "@/lib/contact";
import { couponLink, offerText, shareText } from "@/lib/coupon";
import { formatDate, formatMoney } from "@/lib/format";
import { Notice } from "../notice";
import { Sheet } from "../sheet";
import { Failure } from "./failure";

const LINK =
  "inline-flex min-h-12 min-w-12 items-center font-bold text-aubergine underline underline-offset-3 disabled:opacity-55";

export function CouponCard({ coupon }: { coupon: AdminCoupon }) {
  const t = useTranslations("admin.coupons");
  const locale = useLocale();
  const { change, busy, failure } = useChange();
  const [sharing, setSharing] = useState(false);
  const { id, code, state, uses, max_uses: most, min_order_cents: minimum } = coupon;
  const ended = state === "ended" || state === "used_up" || state === "paused";
  return (
    <article
      aria-label={code}
      className={`flex h-full flex-col gap-1 rounded-card border border-line p-4 ${ended ? "bg-sand" : "bg-white"}`}
    >
      <h3 className="text-[19px] font-extrabold wrap-anywhere">{code}</h3>
      <p className="font-semibold">
        {offerText(coupon, locale)}
        {minimum !== null && ` · ${t("from", { amount: formatMoney(minimum, locale) })}`}
      </p>
      <p>
        {state === "planned"
          ? t("state.planned", { day: formatDate(coupon.starts_on, locale) })
          : t(`state.${state}`, { day: formatDate(coupon.ends_on, locale) })}
      </p>
      <p>{most === null ? t("uses", { uses }) : t("usesOf", { uses, most })}</p>
      {uses > 0 && (
        <p className="text-muted">
          {t("result", {
            discount: formatMoney(coupon.discount_cents, locale),
            sales: formatMoney(coupon.sales_cents, locale),
          })}
        </p>
      )}
      {coupon.note && <p className="text-muted wrap-anywhere">{coupon.note}</p>}
      <Failure failure={failure} />
      <div className="mt-auto flex flex-wrap items-center gap-x-6">
        {!ended && (
          <button type="button" onClick={() => setSharing(true)} className={LINK}>
            {t("share")}
          </button>
        )}
        <Link href={`/admin/coupons/${id}`} className={LINK}>
          {t("edit")}
        </Link>
        <button
          type="button"
          disabled={busy}
          onClick={() => change("PATCH", `/coupons/${id}/paused`, { paused: state !== "paused" })}
          className={LINK}
        >
          {t(state === "paused" ? "resume" : "pause")}
        </button>
      </div>
      <Sheet title={t("shareTitle", { code })} open={sharing} onClose={() => setSharing(false)}>
        {sharing && <Share coupon={coupon} />}
      </Sheet>
    </article>
  );
}

function Share({ coupon }: { coupon: AdminCoupon }) {
  const t = useTranslations("admin.coupons");
  const [language, setLanguage] = useState(useLocale());
  const [copied, setCopied] = useState<"yes" | "failed" | null>(null);
  const { origin } = window.location;
  const text = shareText(coupon, language, origin);
  const link = couponLink(coupon.code, language, origin);

  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setCopied("yes");
    } catch {
      setCopied("failed"); // not permitted, the link is shown above to copy by hand
    }
  }

  return (
    <>
      <Notice>{t("consent")}</Notice>
      <div role="group" aria-label={t("language")} className="flex gap-2">
        {routing.locales.map((locale) => (
          <button
            key={locale}
            type="button"
            lang={locale}
            aria-pressed={locale === language}
            onClick={() => {
              setLanguage(locale);
              setCopied(null);
            }}
            className="min-h-12 flex-1 rounded-full border border-line bg-white px-4 font-semibold aria-pressed:border-aubergine aria-pressed:bg-aubergine aria-pressed:text-white"
          >
            {locale === "de" ? "Deutsch" : "English"}
          </button>
        ))}
      </div>
      <p
        lang={language}
        className="rounded-field border border-line bg-white p-3 whitespace-pre-line wrap-anywhere"
      >
        {text}
      </p>
      <a
        href={withText("https://wa.me/", text)}
        target="_blank"
        rel="noreferrer"
        className="btn bg-whatsapp text-whatsapp-ink"
      >
        <MessageCircle aria-hidden size={22} />
        {t("shareWhatsapp")}
      </a>
      <button
        type="button"
        onClick={copy}
        className="btn border border-aubergine bg-white text-aubergine"
      >
        {t("copy")}
      </button>
      <p role="status" className="text-center font-semibold text-aubergine empty:hidden">
        {copied && t(copied === "yes" ? "copied" : "copyFailed")}
      </p>
    </>
  );
}
