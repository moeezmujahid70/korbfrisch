import type { Metadata } from "next";
import { DemoNotice } from "@/components/demo-notice";
import { ShopNotice } from "@/components/shop-notice";
import { SiteHeader } from "@/components/site-header";
import { ShopProvider } from "@/lib/basket-context";
import { getAccount, getCatalogue } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const { settings } = await getCatalogue();
  return settings.demo_mode ? { robots: { index: false, follow: false } } : {};
}

export default async function ShopLayout({ children }: LayoutProps<"/[locale]">) {
  const [catalogue, account] = await Promise.all([getCatalogue(), getAccount()]);
  return (
    <ShopProvider catalogue={catalogue} account={account}>
      {catalogue.settings.demo_mode && <DemoNotice />}
      {catalogue.settings.notice && <ShopNotice notice={catalogue.settings.notice} />}
      <SiteHeader />
      {children}
    </ShopProvider>
  );
}
