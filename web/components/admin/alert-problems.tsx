"use client";

import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { AlertProblem } from "@/lib/admin/types";
import { useChange } from "@/lib/admin/use-change";
import { Notice } from "../notice";
import { Failure } from "./failure";

/** Telegram messages and emails that did not go out. */
export function AlertProblems({ problems }: { problems: AlertProblem[] }) {
  const t = useTranslations("admin.alerts");
  const { change, busy, failure } = useChange();
  if (problems.length === 0) return null;
  return (
    <>
      <Notice>
        <h2 className="font-bold">{t("title")}</h2>
        <ul>
          {problems.map(({ order_id, number, kind }, index) => (
            <li key={index}>
              <Link
                href={order_id === null ? "/admin/messages" : `/admin/orders/${order_id}`}
                className="inline-flex min-h-12 items-center text-aubergine underline underline-offset-3"
              >
                {number === null
                  ? t("message")
                  : t(kind === "confirmation_email" ? "confirmation" : "alert", { number })}
              </Link>
            </li>
          ))}
        </ul>
        <button
          type="button"
          disabled={busy}
          onClick={() => change("POST", "/alerts/retry")}
          className="btn mt-1 border border-aubergine bg-white text-aubergine"
        >
          {t("retry")}
        </button>
      </Notice>
      <Failure failure={failure} />
    </>
  );
}
