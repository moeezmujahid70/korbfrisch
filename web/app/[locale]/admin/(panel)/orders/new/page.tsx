import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AddOrderForm } from "@/components/admin/add-order-form";
import { BackHeader } from "@/components/back-header";
import { adminGet } from "@/lib/admin/server";
import type { OrderOptions } from "@/lib/admin/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.orders"))("add") };
}

export default async function NewOrderPage() {
  const [options, t] = await Promise.all([
    adminGet<OrderOptions>("/order-options"),
    getTranslations("admin.orders"),
  ]);
  return (
    <>
      <BackHeader title={t("add")} href="/admin/orders" heading />
      <AddOrderForm options={options} />
    </>
  );
}
