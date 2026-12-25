import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CouponForm } from "@/components/admin/coupon-form";
import { BackHeader } from "@/components/back-header";
import { adminGet } from "@/lib/admin/server";
import type { AdminSettings } from "@/lib/admin/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.coupons"))("add") };
}

/** The date in Berlin, in the form a date field uses. */
const dayIn = (days: number) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Berlin" }).format(
    Date.now() + days * 24 * 60 * 60 * 1000,
  );

export default async function NewCouponPage() {
  const [settings, t] = await Promise.all([
    adminGet<AdminSettings>("/settings"),
    getTranslations("admin.coupons"),
  ]);
  return (
    <>
      <BackHeader title={t("add")} href="/admin/coupons" heading />
      <CouponForm
        days={{ starts_on: dayIn(0), ends_on: dayIn(30) }}
        deliveryFeeCents={settings.delivery_fee_cents}
      />
    </>
  );
}
