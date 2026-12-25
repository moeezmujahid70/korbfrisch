"use client";

import { MessageCircle, Send } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, type InputHTMLAttributes, useRef, useState } from "react";
import { useAccount } from "@/lib/basket-context";
import { withText } from "@/lib/contact";
import { send } from "@/lib/send";
import { FIELD } from "./admin/ui";
import { Notice } from "./notice";

type Key = "name" | "contact" | "text";
type Props = { whatsapp?: string; telegram?: string };

/** Saves the message first, like an order, and then opens the chat if one was chosen. */
export function ContactForm({ whatsapp, telegram }: Props) {
  const t = useTranslations("contact");
  const locale = useLocale();
  const account = useAccount();
  const form = useRef<HTMLFormElement>(null);
  const [wrong, setWrong] = useState<Key[]>([]);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<"too_many" | "network" | null>(null);
  const [done, setDone] = useState(false);

  function refuse(keys: Key[]) {
    setWrong(keys);
    form.current?.querySelector<HTMLElement>(`[name=${keys[0]}]`)?.focus();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    // Which of the buttons was used.
    const chat = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("data-chat");
    setFailure(null);
    const empty = (["name", "contact", "text"] as const).filter((key) => !data[key].trim());
    if (empty.length > 0) return refuse(empty);
    setWrong([]);
    setBusy(true);
    const result = await send("POST", "/messages", { ...data, locale });
    setBusy(false);
    if (!result.ok) {
      const fields = result.details.fields;
      if (Array.isArray(fields)) return refuse(fields as Key[]);
      return setFailure(result.code === "too_many" ? "too_many" : "network");
    }
    setDone(true);
    if (chat) window.location.assign(withText(chat, data.text.trim()));
  }

  if (done) {
    return (
      <div role="status" className="rounded-card bg-lilac p-4">
        <p className="text-[19px] font-extrabold">{t("thanks")}</p>
        <p>{t("thanksText")}</p>
      </div>
    );
  }

  const field = (key: Key, more: InputHTMLAttributes<HTMLInputElement> & { rows?: number }) => {
    const Tag = (key === "text" ? "textarea" : "input") as "input";
    const error = wrong.includes(key);
    return (
      <div>
        <label htmlFor={key} className="mb-1 block font-bold">
          {t(`form.${key}`)}
        </label>
        <Tag
          id={key}
          name={key}
          onChange={() => setWrong(wrong.filter((other) => other !== key))}
          aria-invalid={error || undefined}
          aria-describedby={error ? `${key}-error` : undefined}
          className={FIELD}
          {...more}
        />
        {error && (
          <p id={`${key}-error`} className="mt-1 font-semibold text-aubergine">
            {t(`error.${key}`)}
          </p>
        )}
      </div>
    );
  };

  return (
    <form ref={form} method="post" noValidate onSubmit={submit} className="flex flex-col gap-4">
      {field("name", {
        autoComplete: "name",
        maxLength: 100,
        defaultValue: account?.name ?? "",
      })}
      {field("contact", {
        autoComplete: "email",
        maxLength: 200,
        defaultValue: account?.email ?? "",
      })}
      {field("text", { rows: 5, maxLength: 2000 })}
      <div aria-hidden className="absolute -left-[9999px]">
        <input name="website" tabIndex={-1} autoComplete="off" />
      </div>
      {failure && <Notice role="alert">{t(`error.${failure}`)}</Notice>}
      <button type="submit" disabled={busy} className="btn bg-aubergine text-white">
        {busy ? t("sending") : t("send")}
      </button>
      {whatsapp && (
        <button
          type="submit"
          data-chat={whatsapp}
          disabled={busy}
          className="btn bg-whatsapp text-whatsapp-ink"
        >
          <MessageCircle aria-hidden size={22} />
          {t("sendWhatsapp")}
        </button>
      )}
      {telegram && (
        <button
          type="submit"
          data-chat={telegram}
          disabled={busy}
          className="btn bg-telegram text-white"
        >
          <Send aria-hidden size={22} />
          {t("sendTelegram")}
        </button>
      )}
    </form>
  );
}
