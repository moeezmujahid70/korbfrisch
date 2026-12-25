"use client";

import { useLocale, useTranslations } from "next-intl";
import { useState } from "react";
import { useBasket } from "@/lib/basket-context";
import { EMPTY_DRAFT } from "@/lib/checkout";
import { loadPage } from "@/lib/load-page";
import { send } from "@/lib/send";
import { useDraft } from "@/lib/use-draft";
import { Notice } from "./notice";
import { Sheet } from "./sheet";

/** Logging out and deleting the account. Both leave nothing behind in the browser. */
export function AccountExit() {
  const t = useTranslations();
  const locale = useLocale();
  const { forget } = useBasket();
  const { update } = useDraft();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [asking, setAsking] = useState(false);

  async function leave(method: "POST" | "DELETE", path: string) {
    setBusy(true);
    setFailed(false);
    const result = await send(method, path);
    if (!result.ok && result.code !== "login_required") {
      setBusy(false);
      setFailed(true);
      return;
    }
    forget();
    update(EMPTY_DRAFT);
    loadPage(`/${locale}`);
  }

  const problem = failed && <Notice role="alert">{t("login.failure.network")}</Notice>;
  return (
    <div className="mt-2 flex flex-col gap-3 border-t border-line pt-6">
      {!asking && problem}
      <button
        type="button"
        disabled={busy}
        onClick={() => leave("POST", "/account/logout")}
        className="btn border border-aubergine bg-white text-aubergine"
      >
        {t("account.logOut")}
      </button>
      <button
        type="button"
        disabled={busy}
        onClick={() => setAsking(true)}
        className="min-h-12 font-bold text-aubergine underline underline-offset-3"
      >
        {t("account.delete")}
      </button>
      <Sheet title={t("account.delete")} open={asking} onClose={() => setAsking(false)}>
        <p>{t("account.deleteText")}</p>
        {asking && problem}
        <button
          type="button"
          disabled={busy}
          onClick={() => leave("DELETE", "/account")}
          className="btn bg-aubergine text-white"
        >
          {t("account.delete")}
        </button>
        <button
          type="button"
          onClick={() => setAsking(false)}
          className="btn border border-aubergine bg-white text-aubergine"
        >
          {t("account.keep")}
        </button>
      </Sheet>
    </div>
  );
}
