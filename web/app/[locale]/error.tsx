"use client";

import { useTranslations } from "next-intl";

export default function ErrorPage({ retry }: { error: unknown; retry: () => void }) {
  const t = useTranslations("errors");
  return (
    <main className="flex flex-1 flex-col justify-center gap-4 shell py-4 text-center lg:[--shell-width:36rem]">
      <h1 className="text-[26px] leading-tight font-extrabold text-aubergine">{t("pageTitle")}</h1>
      <p>{t("pageText")}</p>
      <button type="button" onClick={retry} className="btn bg-aubergine text-white">
        {t("retry")}
      </button>
    </main>
  );
}
