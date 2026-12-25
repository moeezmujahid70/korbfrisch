import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CustomerList } from "@/components/admin/customer-list";
import { Notice } from "@/components/notice";
import { adminGet } from "@/lib/admin/server";
import type { CustomerPage } from "@/lib/admin/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.customers"))("title") };
}

export default async function CustomersPage() {
  const [page, t] = await Promise.all([
    adminGet<CustomerPage>("/customers"),
    getTranslations("admin.customers"),
  ]);
  return (
    <main className="flex flex-col gap-3 shell pt-5 pb-6 lg:[--shell-width:72rem]">
      <h1 className="text-[26px] font-extrabold text-aubergine">{t("title")}</h1>
      <p className="text-muted">{t("hint")}</p>
      {!page.accounts && <Notice>{t("off")}</Notice>}
      <CustomerList first={page} />
    </main>
  );
}
