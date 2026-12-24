import { useTranslations } from "next-intl";

export function Footer() {
  const t = useTranslations("home");
  return (
    <footer className="bg-aubergine px-4 py-6 text-white">
      <p className="text-[18px] font-extrabold">Korbfrisch</p>
      <p className="mt-2">{t("footer")}</p>
    </footer>
  );
}
