import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { ButcherList } from "@/components/admin/butcher-list";
import { BackHeader } from "@/components/back-header";
import { adminGet } from "@/lib/admin/server";
import type { ButcherList as List } from "@/lib/admin/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.butcher"))("title") };
}

export default async function ButcherPage({
  searchParams,
}: PageProps<"/[locale]/admin/butcher">) {
  const { delivery_day_id: id } = await searchParams;
  if (typeof id !== "string" || !/^[1-9]\d{0,8}$/.test(id)) notFound();
  const [list, t] = await Promise.all([
    adminGet<List>(`/butcher-list?delivery_day_id=${id}`),
    getTranslations("admin.butcher"),
  ]);
  return (
    <>
      <div className="print:hidden">
        <BackHeader title={t("title")} href="/admin/delivery" />
      </div>
      <ButcherList list={list} />
    </>
  );
}
