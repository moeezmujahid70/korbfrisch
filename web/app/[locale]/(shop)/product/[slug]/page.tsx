import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { BackHeader } from "@/components/back-header";
import { BasketLink } from "@/components/basket-link";
import { LegalLinks } from "@/components/legal-links";
import { ProductDetail } from "@/components/product-detail";
import { getCatalogue } from "@/lib/server";

async function findProduct(slug: string) {
  const { products } = await getCatalogue();
  return products.find((p) => p.slug === slug) ?? notFound();
}

export async function generateMetadata({
  params,
}: PageProps<"/[locale]/product/[slug]">): Promise<Metadata> {
  const { slug, locale } = await params;
  const product = await findProduct(slug);
  return {
    title: product[`name_${locale as Locale}`],
    description: product[`description_${locale as Locale}`],
  };
}

export default async function ProductPage({ params }: PageProps<"/[locale]/product/[slug]">) {
  const { slug } = await params;
  const product = await findProduct(slug);
  const t = await getTranslations("category");
  return (
    <>
      <BackHeader title={t(product.category)} href="/shop">
        <BasketLink className="lg:hidden" />
      </BackHeader>
      <ProductDetail product={product} />
      <LegalLinks />
    </>
  );
}
