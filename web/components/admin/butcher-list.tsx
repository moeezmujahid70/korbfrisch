"use client";

import { Copy, Printer } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import { butcherText, lineName, linePacks } from "@/lib/admin/butcher";
import type { ButcherList as List } from "@/lib/admin/types";
import { formatDay, formatPack } from "@/lib/format";
import { Notice } from "../notice";
import { ActionBar } from "./action-bar";

export function ButcherList({ list, dayId }: { list: List; dayId: string }) {
  const t = useTranslations("admin.butcher");
  const locale = useLocale();
  const [copied, setCopied] = useState<boolean | null>(null);

  async function copy() {
    try {
      await navigator.clipboard.writeText(butcherText(list, locale));
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <main className="flex flex-col gap-4 shell pt-4 pb-6">
        <div>
          <p className="hidden font-bold print:block">Korbfrisch · {t("title")}</p>
          <h1 className="text-[26px] leading-tight font-extrabold text-aubergine">
            {formatDay(list.date, locale)}
          </h1>
          <p className="text-muted">{t("orders", { count: list.orders })}</p>
        </div>
        {list.waiting > 0 && (
          <div className="print:hidden">
            <Notice>
              <p>{t("waiting", { count: list.waiting })}</p>
              <Link
                href={`/admin/orders?status=new&delivery_day_id=${dayId}`}
                className="inline-flex min-h-12 items-center font-bold text-aubergine underline underline-offset-3"
              >
                {t("showNew")}
              </Link>
            </Notice>
          </div>
        )}
        {list.lines.length === 0 ? (
          <p>{t("none")}</p>
        ) : (
          <section className="rounded-card border border-line bg-white p-4">
            <ul className="flex flex-col">
              {list.lines.map((line, index) => (
                <li
                  key={index}
                  className="flex justify-between gap-3 border-b border-line py-2.5 print:py-1"
                >
                  <span>
                    <strong className="block print:mr-3 print:inline">
                      {lineName(line, locale)}
                    </strong>
                    {linePacks(line, locale)}
                  </span>
                  <strong className="shrink-0">{formatPack(line.total_g, "g", locale)}</strong>
                </li>
              ))}
            </ul>
            <p className="flex justify-between gap-3 pt-3 text-[21px] font-extrabold">
              <span>{t("total")}</span>
              <span>{formatPack(list.total_g, "g", locale)}</span>
            </p>
          </section>
        )}
      </main>
      {list.lines.length > 0 && (
        <ActionBar>
          <p
            role="status"
            className={copied === null ? "sr-only" : "pb-2 text-center font-semibold"}
          >
            {copied !== null && t(copied ? "copied" : "copyFailed")}
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={copy} className="btn bg-aubergine text-white">
              <Copy aria-hidden size={20} />
              {t("copy")}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="btn border border-aubergine bg-white text-aubergine"
            >
              <Printer aria-hidden size={20} />
              {t("print")}
            </button>
          </div>
        </ActionBar>
      )}
    </>
  );
}
