import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AddDayForm } from "@/components/admin/add-day-form";
import { DeliveryDayRow } from "@/components/admin/delivery-day-row";
import { ShopSettingsForm } from "@/components/admin/shop-settings-form";
import { Link } from "@/i18n/navigation";
import { adminGet } from "@/lib/admin/server";
import type { AdminDay, AdminSettings } from "@/lib/admin/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.tabs"))("delivery") };
}

export default async function DeliveryPage() {
  const [days, settings, t] = await Promise.all([
    adminGet<AdminDay[]>("/delivery-days"),
    adminGet<AdminSettings>("/settings"),
    getTranslations("admin"),
  ]);
  return (
    <main className="flex flex-col gap-4 shell pt-5 pb-6 lg:[--shell-width:72rem]">
      <h1 className="text-[26px] font-extrabold text-aubergine">{t("tabs.delivery")}</h1>
      <h2 className="text-[21px] font-extrabold">{t("delivery.days")}</h2>
      {days.length === 0 && <p>{t("delivery.none")}</p>}
      <ul className="flex flex-col gap-3 lg:grid lg:grid-cols-2 xl:grid-cols-3">
        {days.map((day) => (
          <DeliveryDayRow key={day.id} day={day} />
        ))}
      </ul>
      <AddDayForm />
      <ShopSettingsForm settings={settings} />
      <Link href="/admin/info" className="btn border border-aubergine bg-white text-aubergine">
        {t("info.title")}
      </Link>
    </main>
  );
}
