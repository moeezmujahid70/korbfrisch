import { useLocale } from "next-intl";
import type { LegalText } from "@/lib/api";

/** A short text from the founder, at the top of every page of the shop. */
export function ShopNotice({ notice }: { notice: LegalText }) {
  const locale = useLocale();
  return (
    <p
      role="note"
      className="shell bg-saffron-soft py-2 text-center font-semibold wrap-anywhere text-saffron-ink"
    >
      {notice[`text_${locale}`]}
    </p>
  );
}
