import { getTranslations } from "next-intl/server";

export default async function TodayPage() {
  const t = await getTranslations("admin.tabs");
  return (
    <main className="px-4 pt-5">
      <h1 className="text-[26px] font-extrabold text-aubergine">{t("today")}</h1>
    </main>
  );
}
