import { Mail } from "lucide-react";
import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { AlertProblems } from "@/components/admin/alert-problems";
import { OrderRow } from "@/components/admin/order-row";
import { Notice } from "@/components/notice";
import { ThemeSwitch } from "@/components/theme-switch";
import { Link } from "@/i18n/navigation";
import { adminGet } from "@/lib/admin/server";
import type { OrderRow as Row, Today } from "@/lib/admin/types";
import { formatDay, formatDeadline, formatMoney } from "@/lib/format";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.tabs"))("today") };
}

function Section({
  title,
  none,
  orders,
  children,
}: {
  title: string;
  none: string;
  orders: Row[];
  children?: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h2 className="mt-2 text-[21px] font-extrabold">{title}</h2>
      {children}
      {orders.length === 0 ? (
        <p className="text-muted">{none}</p>
      ) : (
        <ul className="flex flex-col gap-3 lg:grid lg:grid-cols-2 xl:grid-cols-3">
          {orders.map((order) => (
            <OrderRow key={order.id} order={order} />
          ))}
        </ul>
      )}
    </section>
  );
}

export default async function TodayPage() {
  const [today, t, locale] = await Promise.all([
    adminGet<Today>("/today"),
    getTranslations("admin"),
    getLocale(),
  ]);
  const { new_orders: fresh, overdue, deliveries, unpaid, next_day: day, open_days: open } = today;
  return (
    <main className="flex flex-col gap-3 shell pt-5 pb-6 lg:[--shell-width:72rem]">
      <h1 className="text-[26px] font-extrabold text-aubergine">{t("tabs.today")}</h1>
      <AlertProblems problems={today.alerts.problems} />
      {!today.alerts.ready && <Notice>{t("alerts.off")}</Notice>}
      {today.halal_expired && (
        <Notice>
          <p>{t("info.expired")}</p>
          <Link
            href="/admin/info"
            className="inline-flex min-h-12 items-center font-bold text-aubergine underline underline-offset-3"
          >
            {t("info.update")}
          </Link>
        </Notice>
      )}
      {today.open_messages > 0 && (
        <Link
          href="/admin/messages"
          className="btn border border-aubergine bg-white text-aubergine lg:w-fit lg:px-10"
        >
          <Mail aria-hidden size={22} />
          {t("today.messages", { count: today.open_messages })}
        </Link>
      )}
      {day && (
        <p className="rounded-[16px] bg-lilac p-3 text-aubergine">
          <strong className="block">{t("today.next", { day: formatDay(day.date, locale) })}</strong>
          {t("today.deadline", { deadline: formatDeadline(day.deadline_at, locale) })}
        </p>
      )}
      {today.butcher_day && (
        <Link
          href={`/admin/butcher/${today.butcher_day.id}`}
          className="btn border border-aubergine bg-white text-aubergine lg:w-fit lg:px-10"
        >
          {t("today.butcher", { day: formatDay(today.butcher_day.date, locale) })}
        </Link>
      )}
      {open < 3 && (
        <Notice>
          <p>{t("today.fewDays", { count: open })}</p>
          <Link
            href="/admin/delivery"
            className="inline-flex min-h-12 items-center font-bold text-aubergine underline underline-offset-3"
          >
            {t("today.addDays")}
          </Link>
        </Notice>
      )}
      <Section
        title={t("today.new", { count: fresh.length })}
        none={t("today.noNew")}
        orders={fresh}
      />
      {overdue.length > 0 && (
        <Section title={t("today.overdue", { count: overdue.length })} none="" orders={overdue} />
      )}
      <Section
        title={t("today.deliveries", { count: deliveries.length })}
        none={t("today.noDeliveries")}
        orders={deliveries}
      />
      <Section
        title={t("today.unpaid", { count: unpaid.count })}
        none={t("today.noUnpaid")}
        orders={unpaid.orders}
      >
        {unpaid.count > 0 && (
          <p>{t("today.unpaidTotal", { amount: formatMoney(unpaid.total_cents, locale) })}</p>
        )}
      </Section>
      <Link
        href="/admin/messages"
        className="btn mt-2 border border-aubergine bg-white text-aubergine lg:hidden"
      >
        {t("messages.title")}
      </Link>
      <Link
        href="/admin/customers"
        className="btn lg:hidden border border-aubergine bg-white text-aubergine"
      >
        {t("customers.title")}
      </Link>
      <Link
        href="/admin/coupons"
        className="btn lg:hidden border border-aubergine bg-white text-aubergine"
      >
        {t("coupons.title")}
      </Link>
      <Link
        href="/admin/shop"
        className="btn lg:hidden border border-aubergine bg-white text-aubergine"
      >
        {t("settings.title")}
      </Link>
      <Link
        href="/admin/reports"
        className="btn lg:hidden border border-aubergine bg-white text-aubergine"
      >
        {t("reports.title")}
      </Link>
      <Link
        href="/admin/launch"
        className="btn lg:hidden border border-aubergine bg-white text-aubergine"
      >
        {t("launch.title")}
      </Link>
      <ThemeSwitch className="mx-auto mt-2 lg:hidden" />
    </main>
  );
}
