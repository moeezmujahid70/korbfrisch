import type { Metadata } from "next";
import { DemoNotice } from "@/components/demo-notice";
import { SiteHeader } from "@/components/site-header";
import { ShopProvider } from "@/lib/basket-context";
import { getCatalogue } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const { settings } = await getCatalogue();
  return settings.demo_mode ? { robots: { index: false, follow: false } } : {};
}

export default async function ShopLayout({ children }: LayoutProps<"/[locale]">) {
  const catalogue = await getCatalogue();
  return (
    <ShopProvider catalogue={catalogue}>
      {catalogue.settings.demo_mode && <DemoNotice />}
      <SiteHeader />
      {children}
    </ShopProvider>
  );
}
