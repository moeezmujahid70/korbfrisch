import { getTranslations } from "next-intl/server";
import { LogoutButton } from "@/components/admin/logout-button";
import { TabBar } from "@/components/admin/tab-bar";
import { LanguageSwitch } from "@/components/language-switch";
import { ThemeSwitch } from "@/components/theme-switch";
import { adminGet } from "@/lib/admin/server";

export default async function PanelLayout({ children }: LayoutProps<"/[locale]/admin">) {
  await adminGet("/session");
  const t = await getTranslations("admin");
  return (
    <>
      <header className="flex items-center justify-between gap-2 border-b border-line shell py-2 print:hidden">
        <span className="text-[19px] leading-tight font-extrabold text-aubergine">
          {t("title")}
        </span>
        <div className="flex items-center gap-1">
          <ThemeSwitch className="mr-2 hidden lg:flex" />
          <LanguageSwitch />
          <LogoutButton />
        </div>
      </header>
      <div className="flex flex-1 flex-col lg:grid lg:grid-cols-[15rem_1fr] print:flex">
        {/* Forms stay readable. Pages with lists ask for more width. */}
        <div className="flex min-w-0 flex-1 flex-col lg:[--shell-width:44rem]">{children}</div>
        <TabBar />
      </div>
    </>
  );
}
