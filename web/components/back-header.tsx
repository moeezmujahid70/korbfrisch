import { ChevronLeft } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { Link } from "@/i18n/navigation";

type Props = { title: string; href: string; heading?: boolean; children?: ReactNode };

export function BackHeader({ title, href, heading = false, children }: Props) {
  const t = useTranslations("common");
  const Title = heading ? "h1" : "p";
  return (
    <header className="flex min-h-16 items-center gap-1 border-b border-line shell lg:border-0 lg:pt-3">
      <Link
        href={href}
        aria-label={t("back")}
        className="-ml-2 flex size-12 items-center justify-center"
      >
        <ChevronLeft aria-hidden size={26} />
      </Link>
      <Title className="flex-1 text-[19px] font-bold">{title}</Title>
      {children}
    </header>
  );
}
