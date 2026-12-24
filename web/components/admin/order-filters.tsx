"use client";

import { Search, SlidersHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { SOURCES, STATUSES } from "@/lib/admin/types";
import { Sheet } from "../sheet";
import { FIELD } from "./ui";

/** All filters live in the page address, as ids and fixed words only. Never names. */
export function OrderFilters({ query }: { query: string }) {
  const t = useTranslations("admin");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [badNumber, setBadNumber] = useState(false);
  const current = new URLSearchParams(query);

  const href = (changes: Record<string, string>) => {
    const next = new URLSearchParams(current);
    next.delete("number");
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    return `/admin/orders${next.size ? `?${next}` : ""}`;
  };

  function find(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = String(new FormData(event.currentTarget).get("number")).trim();
    const number = /^(?:kf-?)?(\d{1,9})$/i.exec(text)?.[1];
    setBadNumber(text !== "" && !number);
    if (number) router.push(`/admin/orders?number=${number}`);
    if (!text) router.push("/admin/orders");
  }

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setOpen(false);
    router.push(href({ source: String(form.get("source")), paid: String(form.get("paid")) }));
  }

  const extra = ["source", "paid", "delivery_day_id"].filter((key) => current.has(key)).length;
  const select = (name: "source" | "paid", options: [string, string][]) => (
    <div>
      <label htmlFor={name} className="mb-1 block font-bold">
        {t(`orders.${name}`)}
      </label>
      <select id={name} name={name} defaultValue={current.get(name) ?? ""} className={FIELD}>
        <option value="">{t("orders.all")}</option>
        {options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </div>
  );

  return (
    <>
      <form onSubmit={find} role="search" className="flex gap-2">
        <input
          name="number"
          aria-label={t("orders.find")}
          aria-describedby={badNumber ? "number-error" : undefined}
          aria-invalid={badNumber || undefined}
          placeholder={t("orders.find")}
          defaultValue={current.get("number") ?? ""}
          inputMode="numeric"
          autoComplete="off"
          className={FIELD}
        />
        <button
          type="submit"
          aria-label={t("orders.search")}
          className="flex size-13 shrink-0 items-center justify-center rounded-field bg-aubergine text-white"
        >
          <Search aria-hidden size={22} />
        </button>
        <button
          type="button"
          aria-label={t("orders.filter", { count: extra })}
          onClick={() => setOpen(true)}
          className={`flex size-13 shrink-0 items-center justify-center rounded-field border border-aubergine text-aubergine ${extra ? "bg-lilac" : "bg-white"}`}
        >
          <SlidersHorizontal aria-hidden size={22} />
        </button>
      </form>
      {badNumber && (
        <p id="number-error" role="alert" className="font-semibold text-aubergine">
          {t("orders.badNumber")}
        </p>
      )}
      <nav aria-label={t("orders.status")} className="-mx-4 flex gap-2 overflow-x-auto px-4 py-1">
        {["", ...STATUSES].map((status) => (
          <Link
            key={status}
            href={href({ status })}
            aria-current={(current.get("status") ?? "") === status ? "true" : undefined}
            className="flex min-h-12 shrink-0 items-center rounded-full border border-line bg-white px-4 font-semibold aria-[current]:border-aubergine aria-[current]:bg-aubergine aria-[current]:text-white"
          >
            {status ? t(`status.${status as (typeof STATUSES)[number]}`) : t("orders.all")}
          </Link>
        ))}
      </nav>
      <Sheet title={t("orders.filter", { count: 0 })} open={open} onClose={() => setOpen(false)}>
        <form key={query} onSubmit={apply} className="flex flex-col gap-4">
          {select("source", SOURCES.map((s) => [s, t(`source.${s}`)]))}
          {select("paid", [
            ["true", t("order.paid")],
            ["false", t("order.unpaid")],
          ])}
          <button type="submit" className="btn bg-aubergine text-white">
            {t("orders.apply")}
          </button>
          <Link
            href="/admin/orders"
            onClick={() => setOpen(false)}
            className="btn border border-aubergine bg-white text-aubergine"
          >
            {t("orders.reset")}
          </Link>
        </form>
      </Sheet>
    </>
  );
}
