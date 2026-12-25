import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { BackHeader } from "@/components/back-header";
import { CheckoutForm } from "@/components/checkout-form";
import { LegalLinks } from "@/components/legal-links";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("basket"))("title") };
}

export default function BasketPage() {
  const t = useTranslations("basket");
  return (
    <>
      <BackHeader heading title={t("title")} href="/shop" />
      <CheckoutForm />
      <LegalLinks />
    </>
  );
}
