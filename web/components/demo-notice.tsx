import { useTranslations } from "next-intl";

export function DemoNotice() {
  const t = useTranslations("common");
  return <p className="bg-ink shell py-2 text-center text-white">{t("demo")}</p>;
}
