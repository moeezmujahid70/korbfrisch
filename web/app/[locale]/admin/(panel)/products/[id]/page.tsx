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
  const [product, products] = await Promise.all([
    adminGet<AdminProduct>(`/products/${id}`),
    adminGet<AdminProduct[]>("/products"),
  ]);
  const name = product[`name_${locale as Locale}`];
  return (
    <>
      <BackHeader title={name} href="/admin/products" heading />
      <PhotoField name={name} imageKey={product.image_key} path={`/products/${id}/photo`} />
      <ProductForm product={product} others={products.filter((p) => p.id !== product.id)} />
    </>
  );
}
