import type { Metadata } from "next";
import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { InfoPage } from "@/components/info-page";
import { Link } from "@/i18n/navigation";
import { hasContact } from "@/lib/contact";
import { freeDeliveryFrom } from "@/lib/basket";
import { formatMoney } from "@/lib/format";
import { cutsOf } from "@/lib/products";
import { getCatalogue } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("faq");
  return { title: t("title"), description: t("description") };
}

const more = (href: string, text: string) => (
  <Link
    href={href}
    className="flex min-h-12 items-center font-bold text-aubergine underline underline-offset-3"
  >
    {text}
  </Link>
);

export default async function FaqPage() {
  const [t, locale, catalogue] = await Promise.all([
    getTranslations(),
    getLocale(),
    getCatalogue(),
  ]);
  const { settings, info, products } = catalogue;
  const freeFrom = freeDeliveryFrom(settings);
  const cuts = cutsOf(products, locale);
  // Questions without a known answer are left out.
  const entries: [string, ReactNode][] = [
    [t("faq.order"), t(settings.whatsapp_number ? "faq.orderText" : "faq.orderTextNoWhatsapp")],
    [t("faq.account"), t(settings.accounts ? "faq.accountTextLogin" : "faq.accountText")],
    [t("faq.when"), <>{t("faq.whenText")} {more("/delivery", t("delivery.title"))}</>],
    [t("faq.area"), t("faq.areaText")],
    [
      t("faq.minimum"),
      [
        t("faq.minimumText", {
          minimum: formatMoney(settings.min_order_cents, locale),
          fee: formatMoney(settings.delivery_fee_cents, locale),
        }),
        freeFrom !== null && t("delivery.freeFrom", { amount: formatMoney(freeFrom, locale) }),
      ]
        .filter(Boolean)
        .join(" "),
    ],
    [t("faq.pay"), t("faq.payText")],
    [t("faq.weight"), t("common.weightNote")],
  ];
  if (cuts.length > 0) {
    entries.push([
      t("faq.cuts"),
      <dl key="cuts" className="flex flex-col gap-2">
        {cuts.map(({ name, explanation }) => (
          <div key={name}>
            <dt className="font-bold first-letter:uppercase">{name}</dt>
            <dd>{explanation}</dd>
          </div>
        ))}
      </dl>,
    ]);
  }
  if (info.halal) {
    entries.push([t("faq.halal"), more("/halal", t("halal.title"))]);
  }
  if (hasContact(catalogue)) {
    entries.push([t("faq.question"), more("/contact", t("contact.title"))]);
  }
  return (
    <InfoPage title={t("faq.title")}>
      <div className="rounded-card border border-line bg-white px-4">
        {entries.map(([question, answer]) => (
          <details key={question} className="border-b border-line last:border-0">
            <summary className="min-h-14 cursor-pointer py-3.5 text-[17px] font-bold">
              {question}
            </summary>
            <div className="pb-4">{answer}</div>
          </details>
        ))}
      </div>
    </InfoPage>
  );
}
