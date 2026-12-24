import { useLocale, useTranslations } from "next-intl";
import type { ProductOption } from "@/lib/api";
import { formatMoney, formatPack, formatPerKg } from "@/lib/format";

/** Pack size, pieces and servings as short texts. Unknown facts are left out. */
export function useFacts(option: ProductOption): { pack: string; pieces?: string; serves?: string } {
  const t = useTranslations("common");
  const locale = useLocale();
  const pack = formatPack(option.pack_amount, option.pack_unit, locale);
  return {
    pack: option.pack_approx ? t("about", { pack }) : pack,
    pieces: option.pieces ? t("pieces", { pieces: option.pieces }) : undefined,
    serves: option.serves ? t("serves", { serves: option.serves }) : undefined,
  };
}

export function Price({ option, large = false }: { option: ProductOption; large?: boolean }) {
  const locale = useLocale();
  return (
    <p>
      <strong className={`font-extrabold ${large ? "text-[26px]" : "text-[19px]"}`}>
        {formatMoney(option.price_cents, locale)}
      </strong>{" "}
      <span className="whitespace-nowrap text-muted">
        {formatPerKg(option.price_per_kg_cents, option.pack_unit, locale)}
      </span>
    </p>
  );
}
