import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProductForm } from "@/components/admin/product-form";
import { BackHeader } from "@/components/back-header";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.product"))("add") };
}

export default async function NewProductPage() {
  const t = await getTranslations("admin.product");
  return (
    <>
      <BackHeader title={t("add")} href="/admin/products" heading />
      <p className="px-4 pt-4 text-muted">{t("photo.later")}</p>
      <ProductForm />
    </>
  );
}
