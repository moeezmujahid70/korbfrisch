"use client";

import { CalendarDays, ClipboardList, Package, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

const TABS = [
  { key: "today", href: "/admin", icon: Sun },
  { key: "orders", href: "/admin/orders", icon: ClipboardList },
  { key: "products", href: "/admin/products", icon: Package },
  { key: "delivery", href: "/admin/delivery", icon: CalendarDays },
] as const;

export function TabBar() {
  const t = useTranslations("admin");
  const pathname = usePathname();
  return (
    <nav
      aria-label={t("sections")}
      className="sticky bottom-0 z-30 grid grid-cols-4 border-t border-line bg-white pb-[env(safe-area-inset-bottom)] print:hidden"
    >
      {TABS.map(({ key, href, icon: Icon }) => {
        const current = href === "/admin" ? pathname === href : pathname.startsWith(href);
        return (
          <Link
            key={key}
            href={href}
            aria-current={current ? "page" : undefined}
            className="flex min-h-16 flex-col items-center justify-center gap-0.5 text-muted aria-[current]:font-bold aria-[current]:text-aubergine"
          >
            <Icon aria-hidden size={22} />
            {t(`tabs.${key}`)}
          </Link>
        );
      })}
    </nav>
  );
}
