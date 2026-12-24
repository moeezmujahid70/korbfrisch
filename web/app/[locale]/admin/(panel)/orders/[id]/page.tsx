import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { OrderDetail } from "@/components/admin/order-detail";
import { adminGet } from "@/lib/admin/server";
import type { AdminOrder } from "@/lib/admin/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.order"))("title") };
}

export default async function OrderPage({ params }: PageProps<"/[locale]/admin/orders/[id]">) {
  const { id } = await params;
  if (!/^[1-9]\d{0,8}$/.test(id)) notFound();
  return <OrderDetail order={await adminGet<AdminOrder>(`/orders/${id}`)} />;
}
