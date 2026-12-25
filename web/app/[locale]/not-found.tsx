import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export default function NotFound() {
  const t = useTranslations();
  return (
    <main className="flex flex-1 flex-col justify-center gap-4 shell py-4 text-center lg:[--shell-width:36rem]">
      <h1 className="text-[26px] leading-tight font-extrabold text-aubergine">
        {t("product.notFound")}
      </h1>
      <p>{t("product.notFoundText")}</p>
      <Link href="/shop" className="btn bg-aubergine text-white">
        {t("common.shopNow")}
      </Link>
    </main>
  );
}
