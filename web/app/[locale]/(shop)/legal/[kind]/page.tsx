import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InfoPage } from "@/components/info-page";
import { LEGAL_KINDS } from "@/lib/api";
import { parseLegalText } from "@/lib/legal-text";
import { getLegalText } from "@/lib/server";

type Props = PageProps<"/[locale]/legal/[kind]">;

async function findKind(params: Props["params"]) {
  const { kind } = await params;
  return LEGAL_KINDS.find((known) => known === kind) ?? notFound();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const kind = await findKind(params);
  return { title: (await getTranslations("legal"))(kind) };
}

export default async function LegalPage({ params }: Props) {
  const kind = await findKind(params);
  const [page, t, locale] = await Promise.all([
    getLegalText(kind),
    getTranslations("legal"),
    getLocale(),
  ]);
  if (!page) notFound();
  return (
    <InfoPage title={t(kind)}>
      {parseLegalText(page[`text_${locale}`]).map(({ kind: block, lines }, index) =>
        block === "heading" ? (
          <h2 key={index} className="mt-2 text-[21px] font-extrabold break-words">
            {lines[0]}
          </h2>
        ) : block === "list" ? (
          <ul key={index} className="flex list-disc flex-col gap-1.5 pl-5 break-words">
            {lines.map((line, item) => (
              <li key={item}>{line}</li>
            ))}
          </ul>
        ) : (
          <p key={index} className="break-words whitespace-pre-line">
            {lines.join("\n")}
          </p>
        ),
      )}
    </InfoPage>
  );
}
