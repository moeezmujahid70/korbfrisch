import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { InfoForm } from "@/components/admin/info-form";
import { BackHeader } from "@/components/back-header";
import { adminGet } from "@/lib/admin/server";
import type { AdminInfo } from "@/lib/admin/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.info"))("title") };
}

export default async function InfoPage() {
  const [info, t] = await Promise.all([adminGet<AdminInfo>("/info"), getTranslations("admin.info")]);
  return (
    <>
      <BackHeader title={t("title")} href="/admin/delivery" heading />
      <InfoForm info={info} />
    </>
  );
}
