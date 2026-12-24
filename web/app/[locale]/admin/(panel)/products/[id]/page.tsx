import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { PhotoField } from "@/components/admin/photo-field";
import { ProductForm } from "@/components/admin/product-form";
import { BackHeader } from "@/components/back-header";
import { adminGet } from "@/lib/admin/server";
import type { AdminProduct } from "@/lib/admin/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.product"))("edit") };
}

export default async function ProductPage({ params }: PageProps<"/[locale]/admin/products/[id]">) {
  const { id, locale } = await params;
  if (!/^[1-9]\d{0,8}$/.test(id)) notFound();
  const product = await adminGet<AdminProduct>(`/products/${id}`);
  return (
    <>
      <BackHeader title={product[`name_${locale as Locale}`]} href="/admin/products" heading />
      <PhotoField product={product} />
      <ProductForm product={product} />
    </>
  );
}
