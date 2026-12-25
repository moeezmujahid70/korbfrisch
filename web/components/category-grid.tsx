import { Drumstick, Package, ShoppingBag, Soup } from "lucide-react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { Category } from "@/lib/api";

const ICONS = { meat: Drumstick, groceries: ShoppingBag, masalas: Soup, meal_boxes: Package };

export function CategoryGrid({ categories }: { categories: Category[] }) {
  const t = useTranslations("category");
  return (
    <ul className="grid grid-cols-2 gap-2 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none lg:gap-3">
      {categories.map((category) => {
        const Icon = ICONS[category];
        return (
          <li key={category}>
            <Link
              href={{ pathname: "/shop", query: { category } }}
              className="flex min-h-14 items-center gap-3 rounded-[16px] border border-line bg-white px-3 text-[17px] font-bold"
            >
              <Icon aria-hidden size={24} className="shrink-0 text-aubergine" />
              {t(category)}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
