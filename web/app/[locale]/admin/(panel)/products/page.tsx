import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ProductRow } from "@/components/admin/product-row";
import { Link } from "@/i18n/navigation";
import { adminGet } from "@/lib/admin/server";
import type { AdminProduct } from "@/lib/admin/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.tabs"))("products") };
}

export default async function ProductsPage() {
  const [products, t] = await Promise.all([
    adminGet<AdminProduct[]>("/products"),
    getTranslations("admin"),
  ]);
  return (
    <main className="flex flex-col gap-3 shell pt-5 pb-6 lg:[--shell-width:72rem]">
      <h1 className="text-[26px] font-extrabold text-aubergine">{t("tabs.products")}</h1>
      <Link href="/admin/products/new" className="btn bg-aubergine text-white lg:w-fit lg:px-10">
        {t("product.add")}
      </Link>
      <ul className="flex flex-col gap-3 lg:grid lg:grid-cols-2 xl:grid-cols-3">
        {products.map((product) => (
          <ProductRow key={product.id} product={product} />
        ))}
      </ul>
    </main>
  );
}
