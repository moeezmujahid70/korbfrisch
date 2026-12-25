"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import type { AdminMessage } from "@/lib/admin/types";
import { useChange } from "@/lib/admin/use-change";
import { formatDeadline } from "@/lib/format";
import { Sheet } from "../sheet";
import { Failure } from "./failure";

const LINK =
  "inline-flex min-h-12 min-w-12 items-center font-bold text-aubergine underline underline-offset-3";

export function MessageCard({ message }: { message: AdminMessage }) {
  const t = useTranslations("admin.messages");
  const locale = useLocale();
  const { change, busy, failure } = useChange();
  const [asking, setAsking] = useState(false);
  const { id, name, contact, text, done, created_at } = message;
  const phone = !contact.includes("@");
  return (
    <article
      className={`flex flex-col gap-2 rounded-card border border-line p-4 ${done ? "bg-sand" : "bg-white"}`}
    >
      <h2 className="text-[18px] font-extrabold break-words">{name}</h2>
      <p className="text-muted">{formatDeadline(created_at, locale)}</p>
      <p className="break-words whitespace-pre-wrap">{text}</p>
      <div className="flex flex-wrap gap-x-6">
        <a href={`${phone ? "tel" : "mailto"}:${contact}`} className={`${LINK} min-w-0 break-all`}>
          {contact}
        </a>
        {phone && (
          <a href={`https://wa.me/${contact.replace(/\D/g, "")}`} className={LINK}>
            WhatsApp
          </a>
        )}
      </div>
      <Failure failure={failure} />
      <div className="flex flex-wrap items-center gap-x-6">
        <button
          type="button"
          disabled={busy}
          onClick={() => change("PATCH", `/messages/${id}`, { done: !done })}
          className="min-h-12 rounded-full border border-aubergine bg-white px-5 font-bold text-aubergine"
        >
          {t(done ? "reopen" : "done")}
        </button>
        <button type="button" disabled={busy} onClick={() => setAsking(true)} className={LINK}>
          {t("delete")}
        </button>
      </div>
      <Sheet title={t("deleteTitle")} open={asking} onClose={() => setAsking(false)}>
        <p>{t("deleteText")}</p>
        <button
          type="button"
          disabled={busy}
          onClick={async () => {
            await change("DELETE", `/messages/${id}`);
            setAsking(false);
          }}
          className="btn bg-aubergine text-white"
        >
          {t("delete")}
        </button>
      </Sheet>
    </article>
  );
}
