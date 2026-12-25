"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { type AdminFailure, adminSend } from "@/lib/admin/client";
import type { OrderPage } from "@/lib/admin/types";
import { Failure } from "./failure";
import { OrderRow } from "./order-row";

export function OrderList({ first, query }: { first: OrderPage; query: string }) {
  const t = useTranslations("admin.orders");
  const [more, setMore] = useState<OrderPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<AdminFailure | null>(null);
  const orders = [...first.orders, ...(more?.orders ?? [])];
  const next = more ? more.next : first.next;

  async function showMore() {
    setLoading(true);
    setFailure(null);
    const result = await adminSend<OrderPage>("GET", `/orders?${query}&before=${next}`);
    setLoading(false);
    if (!result.ok) return setFailure(result);
    setMore({ orders: [...(more?.orders ?? []), ...result.data.orders], next: result.data.next });
  }

  if (orders.length === 0) return <p className="py-6 text-center">{t("none")}</p>;
  return (
    <>
      <ul className="flex flex-col gap-3 lg:grid lg:grid-cols-2 xl:grid-cols-3">
        {orders.map((order) => (
          <OrderRow key={order.id} order={order} />
        ))}
      </ul>
      <Failure failure={failure} />
      {next !== null && (
        <button
          type="button"
          onClick={showMore}
          disabled={loading}
          className="btn border border-aubergine bg-white text-aubergine"
        >
          {t("more")}
        </button>
      )}
    </>
  );
}
