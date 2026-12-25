import type { Metadata } from "next";
import type { Locale } from "next-intl";
import { getTranslations } from "next-intl/server";
import { notFound } from "next/navigation";
import { Header } from "@/components/header";
import { LegalLinks } from "@/components/legal-links";
import { OrderConfirmation } from "@/components/order-confirmation";
import { whatsappChat } from "@/lib/contact";
import { getAccount, getCatalogue, getOrder } from "@/lib/server";
import { whatsappUrl } from "@/lib/whatsapp";

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: (await getTranslations("confirmation"))("title"),
    robots: { index: false, follow: false },
  };
}

export default async function OrderPage({ params }: PageProps<"/[locale]/order/[code]">) {
  const { code, locale } = await params;
  const [order, { settings }, account] = await Promise.all([
    getOrder(code),
    getCatalogue(),
    getAccount(),
  ]);
  if (!order) notFound();
  const chat = whatsappChat({ settings });
  return (
    <>
      <Header />
      <OrderConfirmation
        order={order}
        canSave={settings.accounts && !account}
        whatsapp={chat ? whatsappUrl(chat.url, order, locale as Locale) : undefined}
      />
      <LegalLinks />
    </>
  );
}
