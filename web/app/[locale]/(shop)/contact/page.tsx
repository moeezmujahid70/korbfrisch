import { Mail, MessageCircle, Phone, Send } from "lucide-react";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ContactForm } from "@/components/contact-form";
import { InfoPage } from "@/components/info-page";
import { telegramChat, whatsappChat } from "@/lib/contact";
import { getCatalogue } from "@/lib/server";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("contact");
  return { title: t("title"), description: t("description") };
}

const OUTLINE = "btn border border-aubergine bg-white text-aubergine";

export default async function ContactPage() {
  const [t, catalogue] = await Promise.all([getTranslations("contact"), getCatalogue()]);
  const { info } = catalogue;
  const whatsapp = whatsappChat(catalogue);
  const telegram = telegramChat(catalogue);
  const direct = whatsapp || telegram || info.phone || info.email;
  return (
    <InfoPage title={t("title")}>
      <p>{t("text")}</p>
      {direct && (
        <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2">
          {whatsapp && (
            <a href={whatsapp.url} className="btn bg-whatsapp text-whatsapp-ink">
              <MessageCircle aria-hidden size={22} />
              {t("whatsapp")}
            </a>
          )}
          {telegram && (
            <a href={telegram.url} className="btn bg-telegram text-white">
              <Send aria-hidden size={22} />
              {t("telegram")}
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
        </div>
      )}
      {(whatsapp?.placeholder || telegram?.placeholder) && (
        <p className="text-muted">{t("placeholder")}</p>
      )}
      <h2 className="mt-2 text-[21px] font-extrabold">{t("write")}</h2>
      <ContactForm whatsapp={whatsapp?.url} telegram={telegram?.url} />
    </InfoPage>
  );
}
