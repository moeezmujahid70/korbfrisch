import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CouponOffer } from "@/components/coupon-offer";
import { InfoPage } from "@/components/info-page";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("coupon");
  return { title: t("title"), robots: { index: false, follow: false } };
}

export default async function CouponPage({ params }: PageProps<"/[locale]/c/[code]">) {
  const [{ code }, t] = await Promise.all([params, getTranslations("coupon")]);
  return (
    <InfoPage title={t("title")}>
      <CouponOffer code={decodeURIComponent(code).slice(0, 40)} />
    </InfoPage>
  );
}
