"use client";

import { SlidersHorizontal } from "lucide-react";
import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Link, useRouter } from "@/i18n/navigation";
import { PERIODS, reportQuery } from "@/lib/admin/report-filter";
import { SOURCES, STATUSES } from "@/lib/admin/types";
import { Sheet } from "../sheet";
import { FIELD } from "./ui";

type Props = { query: string; from: string; to: string };

/** All filters live in the page address, as fixed words and dates only. */
export function ReportFilters({ query, from, to }: Props) {
  const t = useTranslations("admin");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const current = Object.fromEntries(new URLSearchParams(query));
  const period = current.period ?? "week";
  const href = (changes: Record<string, string>) =>
    `/admin/reports?${reportQuery({ ...current, ...changes })}`;

  function apply(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const moved = form.from !== from || form.to !== to;
    setOpen(false);
    router.push(href({ ...form, period: moved ? "custom" : period }));
  }

  const select = (name: string, label: string, options: [string, string][]) => (
    <div>
      <label htmlFor={name} className="mb-1 block font-bold">
        {label}
      </label>
      <select id={name} name={name} defaultValue={current[name] ?? ""} className={FIELD}>
        {options.map(([value, text]) => (
          <option key={value} value={value}>
            {text}
          </option>
        ))}
      </select>
    </div>
  );
  const date = (name: "from" | "to", value: string) => (
    <div className="min-w-0">
      <label htmlFor={name} className="mb-1 block font-bold">
        {t(`reports.${name}`)}
      </label>
      <input id={name} name={name} type="date" defaultValue={value} className={FIELD} />
    </div>
  );
  const all: [string, string] = ["", t("orders.all")];

  return (
    <>
      <nav aria-label={t("reports.period")} className="flex flex-wrap gap-2">
        {PERIODS.map((name) => (
          <Link
            key={name}
            href={href({ period: name })}
            aria-current={period === name ? "true" : undefined}
            className="flex min-h-12 shrink-0 items-center rounded-full border border-line bg-white px-4 font-semibold aria-[current]:border-aubergine aria-[current]:bg-aubergine aria-[current]:text-white"
          >
            {t(`reports.${name}`)}
          </Link>
        ))}
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="flex min-h-12 shrink-0 items-center gap-2 rounded-full border border-aubergine bg-white px-4 font-semibold text-aubergine"
        >
          <SlidersHorizontal aria-hidden size={20} />
          {t("reports.filter")}
        </button>
      </nav>
      <Sheet title={t("reports.filter")} open={open} onClose={() => setOpen(false)}>
        <form key={`${query}${from}${to}`} onSubmit={apply} className="flex flex-col gap-4">
          {date("from", from)}
          {date("to", to)}
          {select("by", t("reports.by"), [
            ["delivery", t("reports.delivery")],
            ["ordered", t("reports.ordered")],
          ])}
          {select("status", t("orders.status"), [all, ...STATUSES.map((s): [string, string] => [s, t(`status.${s}`)])])}
          {select("source", t("orders.source"), [all, ...SOURCES.map((s): [string, string] => [s, t(`source.${s}`)])])}
          {select("paid", t("orders.paid"), [
            all,
            ["true", t("order.paid")],
            ["false", t("order.unpaid")],
          ])}
          <button type="submit" className="btn bg-aubergine text-white">
            {t("orders.apply")}
          </button>
        </form>
      </Sheet>
    </>
  );
}
