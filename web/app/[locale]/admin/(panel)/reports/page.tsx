import { Download } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { ReportFilters } from "@/components/admin/report-filters";
import { BackHeader } from "@/components/back-header";
import { reportQuery } from "@/lib/admin/report-filter";
import { adminGet } from "@/lib/admin/server";
import { type OrderSource, type OrderStatus, type Report, STATUSES } from "@/lib/admin/types";
import { formatDate, formatDay, formatMoney, itemName } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.reports"))("title") };
}

function Card({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="rounded-card border border-line bg-white p-4">
      <h2 id={id} className="mb-2 text-[19px] font-extrabold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function Rows({ rows }: { rows: { key: string; label: ReactNode; value: string }[] }) {
  return (
    <ul>
      {rows.map(({ key, label, value }) => (
        <li
          key={key}
          className="flex justify-between gap-3 border-b border-line py-2 last:border-0 last:pb-0"
        >
          <span className="min-w-0">{label}</span>
          <strong className="shrink-0">{value}</strong>
        </li>
      ))}
    </ul>
  );
}

export default async function ReportsPage({ searchParams }: PageProps<"/[locale]/admin/reports">) {
  const query = reportQuery(await searchParams);
  const [report, t, locale] = await Promise.all([
    adminGet<Report>(`/reports?${query}`),
    getTranslations("admin"),
    getLocale(),
  ]);
  const { sales, unpaid, customers } = report;
  const money = (cents: number) => formatMoney(cents, locale);
  const filters = new URLSearchParams(query);
  const status = filters.get("status") as OrderStatus | null;
  const source = filters.get("source") as OrderSource | null;
  const paid = filters.get("paid");
  // Named above the figures, so a filtered total is not mistaken for the whole.
  const active = [
    t(filters.get("by") === "ordered" ? "reports.ordered" : "reports.delivery"),
    status && t(`status.${status}`),
    source && t(`source.${source}`),
    paid && t(paid === "true" ? "order.paid" : "order.unpaid"),
  ].filter(Boolean);
  const csv = new URLSearchParams([...filters, ["locale", locale]]);

  return (
    <div className="contents lg:[--shell-width:72rem]">
      <BackHeader title={t("reports.title")} href="/admin" heading />
      <main className="flex flex-col gap-4 shell pt-4 pb-6">
        <ReportFilters query={query} from={report.from} to={report.to} />
        <div>
          <h2 className="text-[21px] leading-tight font-extrabold text-aubergine">
            {report.from === report.to
              ? formatDate(report.from, locale)
              : `${formatDate(report.from, locale)} – ${formatDate(report.to, locale)}`}
          </h2>
          <p className="text-muted">{active.join(" · ")}</p>
        </div>

        <div className="flex flex-col gap-4 lg:block lg:columns-2 lg:gap-6 lg:*:mb-4 lg:*:break-inside-avoid">
          <Card id="sales" title={t("reports.sales")}>
            <p className="text-[32px] leading-tight font-extrabold text-aubergine">
              {money(sales.total_cents)}
            </p>
            <p className="mb-2 text-muted">{t("reports.withoutCancelled")}</p>
            <Rows
              rows={[
                { key: "orders", label: t("reports.count"), value: String(sales.orders) },
                {
                  key: "average",
                  label: t("reports.average"),
                  value: sales.average_cents === null ? "–" : money(sales.average_cents),
                },
                { key: "final", label: t("reports.final"), value: money(sales.final_cents) },
                {
                  key: "estimate",
                  label: t("reports.estimated"),
                  value: money(sales.estimated_cents),
                },
                ...(sales.discount_cents > 0
                  ? [
                      {
                        key: "discount",
                        label: t("reports.discount"),
                        value: money(sales.discount_cents),
                      },
                    ]
                  : []),
                ...(sales.unconfirmed_cents > 0
                  ? [
                      {
                        key: "new",
                        label: t("reports.unconfirmed"),
                        value: money(sales.unconfirmed_cents),
                      },
                    ]
                  : []),
              ]}
            />
          </Card>

          <Card id="unpaid" title={t("reports.unpaid")}>
            <p className="text-[21px] font-extrabold">{money(unpaid.total_cents)}</p>
            <p className="text-muted">{t("reports.unpaidText", { count: unpaid.orders })}</p>
          </Card>

          <div className="flex flex-col gap-4">
            <a
              href={`/api/admin/reports/orders.csv?${csv}`}
              download
              className="btn border border-aubergine bg-white text-aubergine"
            >
              <Download aria-hidden size={20} />
              {t("reports.csv")}
            </a>
            <p className="-mt-2 text-muted">
              {t("reports.csvHint")} {status !== "cancelled" && t("reports.csvSum")}
            </p>
          </div>

          {report.days.length > 0 && (
            <Card id="days" title={t("reports.days")}>
              <Rows
                rows={report.days.map((day) => ({
                  key: day.date,
                  label: (
                    <>
                      {formatDay(day.date, locale)}
                      <span className="block text-muted">
                        {t("reports.orders", { count: day.orders })}
                      </span>
                    </>
                  ),
                  value: money(day.total_cents),
                }))}
              />
            </Card>
          )}
          {report.top.length > 0 && (
            <Card id="top" title={t("reports.top")}>
              <Rows
                rows={report.top.map((item, index) => ({
                  key: String(index),
                  label: (
                    <>
                      {itemName(
                        item,
                        { name_de: item.option_name_de, name_en: item.option_name_en },
                        locale,
                      )}
                      <span className="block text-muted">
                        {t("reports.packs", { count: item.packs })}
                      </span>
                    </>
                  ),
                  value: money(item.total_cents),
                }))}
              />
            </Card>
          )}
          <Card id="statuses" title={t("reports.statuses")}>
            <Rows
              rows={STATUSES.map((s) => ({
                key: s,
                label: t(`status.${s}`),
                value: String(report.statuses[s]),
              }))}
            />
          </Card>
          <Card id="sources" title={t("reports.sources")}>
            <Rows
              rows={report.sources.map((s) => ({
                key: s.source,
                label: (
                  <>
                    {t(`source.${s.source}`)}
                    <span className="block text-muted">
                      {t("reports.orders", { count: s.orders })}
                    </span>
                  </>
                ),
                value: money(s.total_cents),
              }))}
            />
          </Card>
          <Card id="customers" title={t("reports.customers")}>
            <Rows
              rows={[
                {
                  key: "total",
                  label: t("reports.customersTotal"),
                  value: String(customers.total),
                },
                { key: "repeat", label: t("reports.repeat"), value: String(customers.repeat) },
              ]}
            />
            <p className="mt-2 text-muted">{t("reports.customersHint")}</p>
          </Card>
        </div>
      </main>
    </div>
  );
}
