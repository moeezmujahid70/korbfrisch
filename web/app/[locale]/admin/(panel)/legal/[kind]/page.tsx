import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { LegalForm } from "@/components/admin/legal-form";
import { BackHeader } from "@/components/back-header";
import { adminGet } from "@/lib/admin/server";
import type { AdminLegal } from "@/lib/admin/types";
import { LEGAL_KINDS } from "@/lib/api";

type Props = PageProps<"/[locale]/admin/legal/[kind]">;

async function findKind(params: Props["params"]) {
  const { kind } = await params;
  return LEGAL_KINDS.find((known) => known === kind) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const kind = await findKind(params);
  return { title: (await getTranslations("legal"))(kind) };
}

export default async function LegalEditorPage({ params }: Props) {
  const kind = await findKind(params);
  const [page, t] = await Promise.all([
    adminGet<AdminLegal>(`/legal/${kind}`),
    getTranslations("legal"),
  ]);
  return (
    <>
      <BackHeader title={t(kind)} href="/admin/launch" heading />
      <LegalForm kind={kind} page={page} />
    </>
  );
}
