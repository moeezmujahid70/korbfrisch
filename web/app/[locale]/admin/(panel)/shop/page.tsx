import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ShopSettingsForm } from "@/components/admin/shop-settings-form";
import { BackHeader } from "@/components/back-header";
import { adminGet } from "@/lib/admin/server";
import type { AdminSettings } from "@/lib/admin/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.settings"))("title") };
}

export default async function ShopSettingsPage() {
  const [settings, t] = await Promise.all([
    adminGet<AdminSettings>("/settings"),
    getTranslations("admin.settings"),
  ]);
  return (
    <>
      <BackHeader title={t("title")} href="/admin" heading />
      <ShopSettingsForm settings={settings} />
    </>
  );
}
