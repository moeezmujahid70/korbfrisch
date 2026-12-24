import { ShoppingBasket } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { BasketLink } from "./basket-link";
import { LanguageSwitch } from "./language-switch";

export function Header() {
  return (
    <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2">
      <Link href="/" className="flex min-h-12 items-center gap-2 text-aubergine">
        <span className="flex size-8 items-center justify-center rounded-[9px] bg-aubergine text-saffron">
          <ShoppingBasket aria-hidden size={20} />
        </span>
        <span className="text-[21px] font-extrabold max-[359px]:sr-only">Korbfrisch</span>
      </Link>
      <div className="flex items-center gap-2">
        <LanguageSwitch />
        <BasketLink />
      </div>
    </header>
  );
}
