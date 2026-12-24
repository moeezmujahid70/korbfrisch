"use client";

import { useLocale, useTranslations } from "next-intl";
import type { AdminFailure } from "@/lib/admin/client";
import { Notice } from "../notice";

/** Explains why a change was not saved. */
export function Failure({ failure }: { failure: AdminFailure | null }) {
  const t = useTranslations("admin.failure");
  const locale = useLocale();
  if (!failure) return null;
  if (failure.code === "login_required") {
    const here = window.location.pathname + window.location.search;
    return (
      <Notice role="alert">
        <p>{t("login_required")}</p>
        <a
          href={`/${locale}/admin/login?next=${encodeURIComponent(here)}`}
          className="inline-flex min-h-12 items-center font-bold text-aubergine underline underline-offset-3"
        >
          {t("login")}
        </a>
      </Notice>
    );
  }
  const code = failure.code as Parameters<typeof t>[0];
  return <Notice role="alert">{t.has(code) ? t(code) : t("network")}</Notice>;
}
