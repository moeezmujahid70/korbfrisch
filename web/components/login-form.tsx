"use client";

import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState, useSyncExternalStore } from "react";
import { type Account, detailsOf, hasDetails } from "@/lib/account";
import { loadPage } from "@/lib/load-page";
import { type Failure, send } from "@/lib/send";
import { createStored } from "@/lib/stored";
import { useDraft } from "@/lib/use-draft";
import { FIELD } from "./admin/ui";
import { Notice } from "./notice";

// Phones often reload the page while someone looks up the code in their inbox.
const sentTo = createStored(
  "korbfrisch.login",
  () => sessionStorage,
  (raw) => {
    const value: unknown = JSON.parse(raw ?? '""');
    return typeof value === "string" ? value : "";
  },
);

const LINK = "min-h-12 min-w-12 font-bold text-aubergine underline underline-offset-3";

type Props = { next: "/account" | "/basket"; orderCode?: string };

export function LoginForm({ next, orderCode }: Props) {
  const t = useTranslations("login");
  const locale = useLocale();
  const { draft } = useDraft();
  const email = useSyncExternalStore(sentTo.subscribe, sentTo.read, () => "");
  const [typed, setTyped] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [sentAgain, setSentAgain] = useState(false);

  async function run<T>(path: string, body: unknown) {
    setBusy(true);
    setFailure(null);
    setSentAgain(false);
    const result = await send<T>("POST", path, body);
    if (!result.ok) setFailure(result);
    return result;
  }

  async function sendCode(to: string) {
    const result = await run("/account/code", { email: to, locale });
    setBusy(false);
    return result.ok;
  }

  async function submitEmail(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const to = String(new FormData(event.currentTarget).get("email")).trim();
    if (await sendCode(to)) sentTo.write(to);
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const code = new FormData(event.currentTarget).get("code");
    const result = await run<Account>("/account/login", { email, code, order_code: orderCode });
    if (!result.ok) {
      setBusy(false);
      return;
    }
    // They just asked to save the details of this order, which are still in this tab.
    // Never those of another account that was used in this tab before.
    const typedHere = !draft.filledFor || draft.filledFor === result.data.email;
    if (orderCode && typedHere && !hasDetails(result.data) && draft.name) {
      await send("PUT", "/account", detailsOf(draft));
    }
    sentTo.write("");
    loadPage(`/${locale}${next}`);
  }

  const problem = failure && (
    <Notice role="alert">{t(`failure.${failure.code as "network"}`)}</Notice>
  );

  if (!email) {
    return (
      // "post" keeps the address out of the URL if the form is sent before the page is ready.
      <form key="email" method="post" onSubmit={submitEmail} className="flex flex-col gap-4">
        <p>{t("intro")}</p>
        <div>
          <label htmlFor="email" className="mb-1 block font-bold">
            {t("email")}
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            maxLength={200}
            value={typed ?? (draft.filledFor ? "" : draft.email)}
            onChange={(event) => setTyped(event.target.value)}
            className={FIELD}
          />
        </div>
        {problem}
        <button type="submit" disabled={busy} className="btn bg-aubergine text-white">
          {busy ? t("sending") : t("send")}
        </button>
        <p className="text-muted">{t("guest")}</p>
      </form>
    );
  }
  return (
    <form key="code" method="post" onSubmit={submitCode} className="flex flex-col gap-4">
      <p role="status" className="break-words">
        {t("sent", { email })}
      </p>
      <div>
        <label htmlFor="code" className="mb-1 block font-bold">
          {t("code")}
        </label>
        <input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          autoFocus
          required
          maxLength={20}
          className={`${FIELD} text-[24px]! font-bold tracking-[0.2em]`}
        />
      </div>
      {problem}
      {sentAgain && <p role="status">{t("sentAgain")}</p>}
      <button type="submit" disabled={busy} className="btn bg-aubergine text-white">
        {busy ? t("sending") : t("submit")}
      </button>
      <div className="flex flex-wrap justify-between gap-x-6">
        <button
          type="button"
          disabled={busy}
          onClick={async () => setSentAgain(await sendCode(email))}
          className={LINK}
        >
          {t("again")}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setTyped(email);
            setFailure(null);
            sentTo.write("");
          }}
          className={LINK}
        >
          {t("other")}
        </button>
      </div>
    </form>
  );
}
