"use client";

import { ShoppingBasket } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { useBasketSummary } from "@/lib/basket-context";

export function BasketLink({ className = "" }: { className?: string }) {
  const t = useTranslations("common");
  const { count } = useBasketSummary();
  return (
    <Link
      href="/basket"
      aria-label={t("basket", { count })}
      className={`relative flex size-12 shrink-0 items-center justify-center rounded-[14px] border border-line bg-white text-aubergine ${className}`}
    >
      <ShoppingBasket aria-hidden size={22} />
      {count > 0 && (
        <span
          aria-hidden
          className="absolute -top-1.5 -right-1.5 flex h-6 min-w-6 items-center justify-center rounded-full bg-saffron px-1 font-bold text-saffron-text"
        >
          {count}
        </span>
      )}
    </Link>
  );
}
