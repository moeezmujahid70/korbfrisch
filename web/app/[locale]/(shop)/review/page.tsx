import type { Metadata } from "next";
import { useTranslations } from "next-intl";
import { getTranslations } from "next-intl/server";
import { BackHeader } from "@/components/back-header";
import { LegalLinks } from "@/components/legal-links";
import { ReviewOrder } from "@/components/review-order";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("review"))("title") };
}

export default function ReviewPage() {
  const t = useTranslations("review");
  return (
    <>
      <BackHeader heading title={t("title")} href="/basket" />
      <ReviewOrder />
      <LegalLinks />
    </>
  );
}
