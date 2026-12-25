import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CouponCard } from "@/components/admin/coupon-card";
import { Link } from "@/i18n/navigation";
import { adminGet } from "@/lib/admin/server";
import type { AdminCoupon } from "@/lib/admin/types";

const GROUPS = [
  { key: "active", states: ["active"] },
  { key: "planned", states: ["planned"] },
  { key: "ended", states: ["ended", "used_up", "paused"] },
] as const;

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.coupons"))("title") };
}

export default async function CouponsPage() {
  const [coupons, t] = await Promise.all([
    adminGet<AdminCoupon[]>("/coupons"),
    getTranslations("admin.coupons"),
  ]);
  return (
    <main className="flex flex-col gap-3 shell pt-5 pb-6 lg:[--shell-width:72rem]">
      <h1 className="text-[26px] font-extrabold text-aubergine">{t("title")}</h1>
      <Link href="/admin/coupons/new" className="btn bg-aubergine text-white lg:w-fit lg:px-10">
        {t("add")}
      </Link>
      {coupons.length === 0 && <p className="py-6 text-center">{t("none")}</p>}
      {GROUPS.map(({ key, states }) => {
        const found = coupons.filter(({ state }) => states.some((s) => s === state));
        if (found.length === 0) return null;
        return (
          <section key={key} className="flex flex-col gap-3">
            <h2 className="mt-2 text-[21px] font-extrabold">
              {t(`groups.${key}`, { count: found.length })}
            </h2>
            <ul className="flex flex-col gap-3 lg:grid lg:grid-cols-2 xl:grid-cols-3">
              {found.map((coupon) => (
                <li key={coupon.id}>
                  <CouponCard coupon={coupon} />
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
