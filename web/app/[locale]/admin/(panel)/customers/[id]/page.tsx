import { MessageCircle } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { DeleteCustomer } from "@/components/admin/delete-customer";
import { OrderRow } from "@/components/admin/order-row";
import { BackHeader } from "@/components/back-header";
import { adminGet } from "@/lib/admin/server";
import type { CustomerDetail } from "@/lib/admin/types";
import { formatDateOf, formatMoney } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  // Not the name, because titles end up in the browser history.
  return { title: (await getTranslations("admin.customers"))("title") };
}

export default async function CustomerDetailPage({
  params,
}: PageProps<"/[locale]/admin/customers/[id]">) {
  const { id } = await params;
  const [customer, t, locale] = await Promise.all([
    adminGet<CustomerDetail>(`/customers/${encodeURIComponent(id)}`),
    getTranslations(),
    getLocale(),
  ]);
  const { payment_method: payment } = customer;
  const facts = [
    [t("admin.customers.email"), customer.email],
    [t("admin.customers.phone"), customer.phone],
    [t("admin.customers.address"), [customer.address, customer.room].filter(Boolean).join(", ")],
    [t("admin.customers.payment"), payment && t(`checkout.${payment}`)],
    [t("admin.customers.total"), formatMoney(customer.total_cents, locale)],
  ].filter(([, value]) => value);
  return (
    <>
      <BackHeader title={customer.name ?? customer.email} href="/admin/customers" heading />
      <main className="flex flex-col gap-4 shell pt-4 pb-6">
        <p className="text-muted">
          {t("admin.customers.since", { date: formatDateOf(customer.created_at, locale) })}
        </p>
        <dl className="flex flex-col gap-1.5 rounded-card border border-line bg-white p-4">
          {facts.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="shrink-0 text-muted">{label}</dt>
              <dd className="min-w-0 text-right font-bold wrap-anywhere">{value}</dd>
            </div>
          ))}
        </dl>
        {customer.phone && (
          <a
            href={`https://wa.me/${customer.phone.replace(/\D/g, "")}`}
            target="_blank"
            rel="noreferrer"
            className="btn bg-whatsapp text-whatsapp-ink"
          >
            <MessageCircle aria-hidden size={22} />
            {t("admin.customers.whatsapp")}
          </a>
        )}
        <h2 className="mt-2 text-[21px] font-extrabold">{t("admin.customers.orderList")}</h2>
        {customer.recent.length === 0 ? (
          <p className="text-muted">{t("admin.customers.orders", { count: 0 })}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {customer.recent.map((order) => (
              <OrderRow key={order.id} order={order} />
            ))}
          </ul>
        )}
        <DeleteCustomer id={customer.id} />
      </main>
    </>
  );
}
