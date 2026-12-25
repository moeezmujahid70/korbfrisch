import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BasketBar } from "@/components/basket-bar";
import { DeliveryBanner } from "@/components/delivery-banner";
import { Footer } from "@/components/footer";
import { Header } from "@/components/header";
import { ShopList } from "@/components/shop-list";
import { categoriesOf } from "@/lib/products";
import { getCatalogue } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shop"))("title") };
}

export default async function ShopPage({ searchParams }: PageProps<"/[locale]/shop">) {
  const [{ category }, catalogue] = await Promise.all([searchParams, getCatalogue()]);
  const initial = categoriesOf(catalogue.products).find((c) => c === category);
  return (
    <>
      <Header />
      <DeliveryBanner day={catalogue.delivery_days[0]} />
      <ShopList key={initial ?? "all"} initialCategory={initial} />
      <Footer />
      <BasketBar />
    </>
  );
}
