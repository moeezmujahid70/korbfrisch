"use client";

import {
  CalendarDays,
  ChartColumn,
  ClipboardList,
  Info,
  ListChecks,
  Mail,
  Package,
  SlidersHorizontal,
  Sun,
  TicketPercent,
  Users,
} from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

const TABS = [
  { key: "today", href: "/admin", icon: Sun },
  { key: "orders", href: "/admin/orders", icon: ClipboardList },
  { key: "products", href: "/admin/products", icon: Package },
  { key: "delivery", href: "/admin/delivery", icon: CalendarDays },
] as const;

/** Only with room for them. On a phone they are opened from Today and Delivery. */
const MORE = [
  { key: "messages", href: "/admin/messages", icon: Mail },
  { key: "customers", href: "/admin/customers", icon: Users },
  { key: "coupons", href: "/admin/coupons", icon: TicketPercent },
  { key: "settings", href: "/admin/shop", icon: SlidersHorizontal },
  { key: "reports", href: "/admin/reports", icon: ChartColumn },
  { key: "info", href: "/admin/info", icon: Info },
  { key: "launch", href: "/admin/launch", icon: ListChecks },
] as const;

const TAB =
  "min-h-16 flex-col items-center justify-center gap-0.5 text-muted aria-[current]:font-bold aria-[current]:text-aubergine lg:min-h-12 lg:flex-row lg:justify-start lg:gap-3 lg:rounded-field lg:px-3 lg:aria-[current]:bg-lilac";

export function TabBar() {
  const t = useTranslations("admin");
  const pathname = usePathname();
  const isCurrent = (href: string) =>
    href === "/admin" ? pathname === href : pathname.startsWith(href);
  return (
    <nav
      aria-label={t("sections")}
      className="sticky bottom-0 z-30 grid grid-cols-4 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] lg:sticky lg:top-0 lg:order-first lg:flex lg:flex-col lg:gap-1 lg:self-start lg:border-0 lg:bg-transparent lg:p-4 print:hidden"
    >
      {TABS.map(({ key, href, icon: Icon }) => (
        <Link
          key={key}
          href={href}
          aria-current={isCurrent(href) ? "page" : undefined}
          className={`flex ${TAB}`}
        >
          <Icon aria-hidden size={22} />
          {t(`tabs.${key}`)}
        </Link>
      ))}
      {MORE.map(({ key, href, icon: Icon }) => (
        <Link
          key={key}
          href={href}
          aria-current={isCurrent(href) ? "page" : undefined}
          className={`hidden lg:flex ${TAB}`}
        >
          <Icon aria-hidden size={22} />
          {t(`${key}.title`)}
        </Link>
      ))}
    </nav>
  );
}
