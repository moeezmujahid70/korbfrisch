import { getTranslations } from "next-intl/server";
import { LogoutButton } from "@/components/admin/logout-button";
import { TabBar } from "@/components/admin/tab-bar";
import { LanguageSwitch } from "@/components/language-switch";
import { adminGet } from "@/lib/admin/server";

export default async function PanelLayout({ children }: LayoutProps<"/[locale]/admin">) {
  await adminGet("/session");
  const t = await getTranslations("admin");
  return (
    <>
      <header className="flex items-center justify-between gap-2 border-b border-line px-4 py-2 print:hidden">
        <span className="text-[19px] leading-tight font-extrabold text-aubergine">
          {t("title")}
        </span>
        <div className="flex items-center gap-1">
          <LanguageSwitch />
          <LogoutButton />
        </div>
      </header>
      <div className="flex flex-1 flex-col">{children}</div>
      <TabBar />
    </>
  );
}
