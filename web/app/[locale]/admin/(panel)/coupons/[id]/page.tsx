import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CouponForm } from "@/components/admin/coupon-form";
import { BackHeader } from "@/components/back-header";
import { adminGet } from "@/lib/admin/server";
import type { AdminCoupon } from "@/lib/admin/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.coupons"))("editTitle") };
}

export default async function EditCouponPage({
  params,
}: PageProps<"/[locale]/admin/coupons/[id]">) {
  const { id } = await params;
  const [coupon, t] = await Promise.all([
    adminGet<AdminCoupon>(`/coupons/${encodeURIComponent(id)}`),
    getTranslations("admin.coupons"),
  ]);
  return (
    <>
      <BackHeader title={t("editTitle")} href="/admin/coupons" heading />
      <CouponForm coupon={coupon} days={coupon} deliveryFeeCents={0} />
    </>
  );
}
