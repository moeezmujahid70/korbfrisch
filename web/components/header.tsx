import { ShoppingBasket } from "lucide-react";
import { Link } from "@/i18n/navigation";
import { BasketLink } from "./basket-link";
import { LanguageSwitch } from "./language-switch";

/** For phones. Wide screens show the SiteHeader of the layout instead. */
export function Header() {
  return (
    <header className="flex items-center justify-between gap-2 border-b border-line shell py-2 lg:hidden">
      <Logo />
      <div className="flex items-center gap-2">
        <LanguageSwitch />
        <BasketLink />
      </div>
    </header>
  );
}

export function Logo() {
  return (
    <Link href="/" className="flex min-h-12 items-center gap-2 text-aubergine">
      <span className="flex size-8 items-center justify-center rounded-[9px] bg-aubergine text-saffron">
        <ShoppingBasket aria-hidden size={20} />
      </span>
      <span className="text-[21px] font-extrabold max-[359px]:sr-only">Korbfrisch</span>
    </Link>
  );
}
