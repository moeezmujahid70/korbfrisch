"use client";

import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Link } from "@/i18n/navigation";
import { type AdminFailure, adminSend } from "@/lib/admin/client";
import type { CustomerPage } from "@/lib/admin/types";
import { formatMoney } from "@/lib/format";
import { Failure } from "./failure";
import { TextField } from "./text-field";

/** The search stays out of the address, because it contains names and phone numbers. */
export function CustomerList({ first }: { first: CustomerPage }) {
  const t = useTranslations("admin.customers");
  const locale = useLocale();
  const [text, setText] = useState("");
  const [query, setQuery] = useState(""); // what the list shows
  const [found, setFound] = useState<CustomerPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [failure, setFailure] = useState<AdminFailure | null>(null);
  const { customers, next } = found ?? first;

  async function load(query: string, before: number | null) {
    setLoading(true);
    setFailure(null);
    const result = await adminSend<CustomerPage>("POST", "/customers/search", { query, before });
    setLoading(false);
    if (!result.ok) return setFailure(result);
    setQuery(query);
    setFound(
      before === null
        ? result.data
        : { ...result.data, customers: [...customers, ...result.data.customers] },
    );
  }

  function search(event: FormEvent) {
    event.preventDefault();
    void load(text, null);
  }

  return (
    <>
      <form onSubmit={search} role="search" className="flex flex-col gap-3 lg:max-w-xl">
        <TextField
          name="query"
          label={t("search")}
          maxLength={100}
          value={text}
          onChange={setText}
        />
        <button
          type="submit"
          disabled={loading}
          className="btn border border-aubergine bg-white text-aubergine"
        >
          {t("find")}
        </button>
      </form>
      <Failure failure={failure} />
      <p role="status" className={customers.length === 0 ? "py-6 text-center" : "sr-only"}>
        {customers.length === 0 && t("none")}
      </p>
      <ul className="flex flex-col gap-3 lg:grid lg:grid-cols-2 xl:grid-cols-3">
        {customers.map((customer) => (
          <li key={customer.id}>
            <Link
              href={`/admin/customers/${customer.id}`}
              className="flex flex-col gap-1 rounded-card border border-line bg-white p-4"
            >
              <strong className="truncate text-[18px]">{customer.name ?? customer.email}</strong>
              {customer.name && <span className="truncate">{customer.email}</span>}
              {customer.phone && <span>{customer.phone}</span>}
              <span className="flex justify-between gap-3 text-muted">
                <span>{t("orders", { count: customer.orders })}</span>
                {customer.orders > 0 && <span>{formatMoney(customer.total_cents, locale)}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {next !== null && (
        <button
          type="button"
          onClick={() => load(query, next)}
          disabled={loading}
          className="btn border border-aubergine bg-white text-aubergine"
        >
          {t("more")}
        </button>
      )}
    </>
  );
}
