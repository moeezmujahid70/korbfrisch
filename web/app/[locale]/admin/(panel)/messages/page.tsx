import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MessageCard } from "@/components/admin/message-card";
import { BackHeader } from "@/components/back-header";
import { adminGet } from "@/lib/admin/server";
import type { AdminMessage } from "@/lib/admin/types";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("admin.messages"))("title") };
}

export default async function MessagesPage() {
  const [messages, t] = await Promise.all([
    adminGet<AdminMessage[]>("/messages"),
    getTranslations("admin.messages"),
  ]);
  return (
    <>
      <BackHeader title={t("title")} href="/admin" heading />
      <main className="flex flex-col gap-3 shell pt-4 pb-6">
        {messages.length === 0 ? (
          <p className="py-6 text-center">{t("none")}</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {messages.map((message) => (
              <li key={message.id}>
                <MessageCard message={message} />
              </li>
            ))}
          </ul>
        )}
      </main>
    </>
  );
}
