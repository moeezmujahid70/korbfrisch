"use client";

import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Link } from "@/i18n/navigation";
import type { AdminDay } from "@/lib/admin/types";
import { useChange } from "@/lib/admin/use-change";
import { formatDay, formatDeadline } from "@/lib/format";
import { Notice } from "../notice";
import { Sheet } from "../sheet";
import { Failure } from "./failure";
import { Switch } from "./switch";
import { TextField } from "./text-field";

export function DeliveryDayRow({ day }: { day: AdminDay }) {
  const t = useTranslations("admin.delivery");
  const locale = useLocale();
  const { change, busy, failure } = useChange();
  const [asking, setAsking] = useState(false);
  const [editing, setEditing] = useState(false);
  const [deadline, setDeadline] = useState(day.deadline);
  const id = `day-${day.id}`;
  const path = `/delivery-days/${day.id}`;
  const link =
    "inline-flex min-h-12 items-center font-bold text-aubergine underline underline-offset-3";

  async function saveDeadline(event: FormEvent) {
    event.preventDefault();
    const result = await change("PATCH", path, { deadline });
    if (result.ok) setEditing(false);
  }

  return (
    <li className="rounded-card border border-line bg-white p-4">
      <h3 id={id} className="text-[18px] font-bold">
        {formatDay(day.date, locale)}
      </h3>
      <p className="text-muted">
        {t("deadline", { deadline: formatDeadline(day.deadline_at, locale) })}
      </p>
      {day.is_open && !day.orderable && (
        <p className="font-semibold text-saffron-ink">{t("passed")}</p>
      )}
      {day.orderable && day.full && (
        <p className="font-semibold text-saffron-ink">{t("full")}</p>
      )}
      <div className="flex flex-wrap items-center gap-x-5">
        {day.orders > 0 ? (
          <Link href={`/admin/orders?delivery_day_id=${day.id}`} className={link}>
            {t("orders", { count: day.orders })}
          </Link>
        ) : (
          <span className="flex min-h-12 items-center">{t("orders", { count: 0 })}</span>
        )}
        {day.orders > 0 && (
          <Link
            href={`/admin/butcher/${day.id}`}
            aria-describedby={id}
            className={link}
          >
            {t("butcher")}
          </Link>
        )}
        <button
          type="button"
          aria-describedby={id}
          onClick={() => {
            setDeadline(day.deadline);
            setEditing(true);
          }}
          className={link}
        >
          {t("changeDeadline")}
        </button>
      </div>
      <Switch
        label={t("open")}
        describedBy={id}
        checked={day.is_open}
        disabled={busy}
        onChange={(is_open) => {
          if (!is_open && day.orders > 0) setAsking(true);
          else void change("PATCH", path, { is_open });
        }}
      />
      {!editing && <Failure failure={failure} />}

      <Sheet
        title={t("closeTitle", { day: formatDay(day.date, locale) })}
        open={asking}
        onClose={() => setAsking(false)}
      >
        <Notice>{t("closeText", { count: day.orders })}</Notice>
        <button
          type="button"
          onClick={() => {
            setAsking(false);
            void change("PATCH", path, { is_open: false });
          }}
          className="btn bg-aubergine text-white"
        >
          {t("close")}
        </button>
      </Sheet>
      <Sheet title={t("changeDeadline")} open={editing} onClose={() => setEditing(false)}>
        <form onSubmit={saveDeadline} className="flex flex-col gap-4">
          <TextField
            name={`deadline-${day.id}`}
            label={t("deadlineField", { day: formatDay(day.date, locale) })}
            type="datetime-local"
            value={deadline}
            onChange={setDeadline}
          />
          {editing && <Failure failure={failure} />}
          <button type="submit" disabled={busy || !deadline} className="btn bg-aubergine text-white">
            {t("save")}
          </button>
        </form>
      </Sheet>
    </li>
  );
}
