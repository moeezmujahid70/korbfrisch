import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { OrderFilters } from "@/components/admin/order-filters";
import { OrderList } from "@/components/admin/order-list";
import { Link } from "@/i18n/navigation";
import { orderQuery } from "@/lib/admin/order-filter";
import { adminGet } from "@/lib/admin/server";
import type { OrderPage } from "@/lib/admin/types";
import { formatDay } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.tabs"))("orders") };
}

export default async function OrdersPage({ searchParams }: PageProps<"/[locale]/admin/orders">) {
  const query = orderQuery(await searchParams);
  const [page, t, locale] = await Promise.all([
    adminGet<OrderPage>(`/orders?${query}`),
    getTranslations("admin.orders"),
    getLocale(),
  ]);
  const oneDay = new URLSearchParams(query).has("delivery_day_id") && page.orders[0];
  return (
    <main className="flex flex-col gap-3 shell pt-5 pb-6 lg:[--shell-width:72rem]">
      <h1 className="text-[26px] font-extrabold text-aubergine">{t("title")}</h1>
      <Link href="/admin/orders/new" className="btn bg-aubergine text-white lg:w-fit lg:px-10">
        {t("add")}
      </Link>
      <OrderFilters key={query} query={query} />
      {oneDay && <h2 className="font-bold">{formatDay(oneDay.delivery_date, locale)}</h2>}
      <OrderList
        key={`${query}:${page.orders.map((o) => o.id + o.status + o.paid)}`}
        first={page}
        query={query}
      />
    </main>
  );
}
