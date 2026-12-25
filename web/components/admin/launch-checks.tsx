"use client";

import { useTranslations } from "next-intl";
import type { Launch } from "@/lib/admin/types";
import { useChange } from "@/lib/admin/use-change";
import { Failure } from "./failure";

/** Points outside the software, ticked by hand and saved right away. */
export function LaunchChecks({ checks }: { checks: Launch["checks"] }) {
  const t = useTranslations("admin.launch");
  const { change, busy, failure } = useChange();
  return (
    <section aria-labelledby="checks" className="rounded-card border border-line bg-white p-4">
      <h2 id="checks" className="text-[19px] font-extrabold">
        {t("checks")}
      </h2>
      <p className="text-muted">{t("checksHint")}</p>
      {(Object.keys(checks) as (keyof typeof checks)[]).map((key) => (
        <label
          key={key}
          className="flex min-h-14 items-center gap-3 border-b border-line py-2 last:border-0"
        >
          <input
            type="checkbox"
            checked={checks[key]}
            disabled={busy}
            onChange={() => change("PUT", `/launch/checks/${key}`, { done: !checks[key] })}
            className="size-6 shrink-0 accent-aubergine"
          />
          {t(`check.${key}`)}
        </label>
      ))}
      <Failure failure={failure} />
    </section>
  );
}
