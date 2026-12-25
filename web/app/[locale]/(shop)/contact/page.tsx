import { Mail, MessageCircle, Phone } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { InfoPage } from "@/components/info-page";
import { hasContact } from "@/lib/contact";
import { getCatalogue } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("contact");
  return { title: t("title"), description: t("description") };
}

const OUTLINE = "btn border border-aubergine bg-white text-aubergine";

export default async function ContactPage() {
  const [t, catalogue] = await Promise.all([getTranslations("contact"), getCatalogue()]);
  if (!hasContact(catalogue)) notFound();
  const { info, settings } = catalogue;
  return (
    <InfoPage title={t("title")}>
      <p>{t("text")}</p>
      {settings.whatsapp_number && (
        <a
          href={`https://wa.me/${settings.whatsapp_number}`}
          className="btn bg-whatsapp text-whatsapp-ink"
        >
          <MessageCircle aria-hidden size={22} />
          {t("whatsapp")}
        </a>
      )}
      {info.phone && (
        <a href={`tel:${info.phone.replace(/[^+\d]/g, "")}`} className={OUTLINE}>
          <Phone aria-hidden size={22} className="shrink-0" />
          {info.phone}
        </a>
      )}
      {info.email && (
        <a href={`mailto:${info.email}`} className={OUTLINE}>
          <Mail aria-hidden size={22} className="shrink-0" />
          <span className="min-w-0 break-words">{info.email}</span>
        </a>
      )}
    </InfoPage>
  );
}
