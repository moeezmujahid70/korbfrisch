"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { useChange } from "@/lib/admin/use-change";
import { Failure } from "./failure";
import { TextField } from "./text-field";

export function AddDayForm() {
  const t = useTranslations("admin.delivery");
  const { change, busy, failure } = useChange();
  const [date, setDate] = useState("");

  async function add(event: FormEvent) {
    event.preventDefault();
    const result = await change("POST", "/delivery-days", { date });
    if (result.ok) setDate("");
  }

  return (
    <section className="flex flex-col gap-3">
      <button
        type="button"
        disabled={busy}
        onClick={() => change("POST", "/delivery-days/next")}
        className="btn bg-aubergine text-white"
      >
        {t("addNext")}
      </button>
      <form
        onSubmit={add}
        className="flex flex-col gap-3 rounded-card border border-line bg-white p-4"
      >
        <TextField name="date" label={t("addDate")} type="date" value={date} onChange={setDate} />
        <p className="text-muted">{t("addHint")}</p>
        <button
          type="submit"
          disabled={busy || !date}
          className="btn border border-aubergine bg-white text-aubergine"
        >
          {t("add")}
        </button>
      </form>
      <Failure failure={failure} />
    </section>
  );
}
