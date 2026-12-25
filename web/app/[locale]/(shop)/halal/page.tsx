import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InfoPage } from "@/components/info-page";
import { formatDate } from "@/lib/format";
import { getCatalogue } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("halal");
  return { title: t("title"), description: t("description") };
}

export default async function HalalPage() {
  const [t, locale, { info, products }] = await Promise.all([
    getTranslations("halal"),
    getLocale(),
    getCatalogue(),
  ]);
  const { halal } = info;
  if (!halal) notFound();
  const origins = products.filter((p) => p.category === "meat" && p[`origin_${locale}`]);
  const certificate = halal.certificate_key && `/api/images/${halal.certificate_key}-large.webp`;
  return (
    <InfoPage title={t("title")}>
      <p className="whitespace-pre-line">{halal[`text_${locale}`]}</p>
      {(certificate || halal.valid_until) && (
        <h2 className="mt-2 text-[21px] font-extrabold">{t("certificate")}</h2>
      )}
      {certificate && (
        <a href={certificate} className="block" aria-label={t("open")}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={certificate}
            alt={t("certificate")}
            className="w-full rounded-[14px] border border-line bg-white"
          />
        </a>
      )}
      {halal.valid_until && (
        <p className="font-semibold">
          {t("validUntil", { date: formatDate(halal.valid_until, locale) })}
        </p>
      )}
      {origins.length > 0 && (
        <>
          <h2 className="mt-2 text-[21px] font-extrabold">{t("origin")}</h2>
          <dl className="rounded-card border border-line bg-white px-4">
            {origins.map((product) => (
              <div key={product.id} className="border-b border-line py-3 last:border-0">
                <dt className="font-bold">{product[`name_${locale}`]}</dt>
                <dd className="whitespace-pre-line text-muted">{product[`origin_${locale}`]}</dd>
              </div>
            ))}
          </dl>
        </>
      )}
    </InfoPage>
  );
}
