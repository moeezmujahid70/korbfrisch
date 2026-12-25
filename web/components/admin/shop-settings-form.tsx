"use client";

import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { euroText, parseEuro } from "@/lib/admin/money";
import type { AdminSettings } from "@/lib/admin/types";
import { useChange } from "@/lib/admin/use-change";
import { ActionBar } from "./action-bar";
import { Failure } from "./failure";
import { LeaveGuard } from "./leave-guard";
import { TextField } from "./text-field";

type Key = keyof AdminSettings;
type Form = Record<Key, string>;

const MAX_CENTS = 50_000;
const MONEY = ["min_order_cents", "delivery_fee_cents", "free_delivery_from_cents"] as const;

const toForm = (settings: AdminSettings, locale: "de" | "en"): Form => ({
  min_order_cents: euroText(settings.min_order_cents, locale),
  delivery_fee_cents: euroText(settings.delivery_fee_cents, locale),
  free_delivery_from_cents:
    settings.free_delivery_from_cents === null
      ? ""
      : euroText(settings.free_delivery_from_cents, locale),
  max_orders_per_day: settings.max_orders_per_day?.toString() ?? "",
  notice_de: settings.notice_de ?? "",
  notice_en: settings.notice_en ?? "",
  notice_until: settings.notice_until ?? "",
});

/** What is sent, and the fields that make no sense. An empty optional field switches it off. */
function read(form: Form) {
  const wrong: Key[] = [];
  const euro = (key: (typeof MONEY)[number], least: number) => {
    const cents = parseEuro(form[key]);
    if (cents === null || cents < least || cents > MAX_CENTS) wrong.push(key);
    return cents;
  };
  const count = form.max_orders_per_day.trim();
  if (count && !(/^\d{1,4}$/.test(count) && Number(count) >= 1 && Number(count) <= 1000)) {
    wrong.push("max_orders_per_day");
  }
  const values = {
    min_order_cents: euro("min_order_cents", 0),
    delivery_fee_cents: euro("delivery_fee_cents", 0),
    free_delivery_from_cents: form.free_delivery_from_cents.trim()
      ? euro("free_delivery_from_cents", 1)
      : null,
    max_orders_per_day: count ? Number(count) : null,
    notice_de: form.notice_de,
    notice_en: form.notice_en,
    notice_until: form.notice_until || null,
  };
  return { values, wrong };
}

export function ShopSettingsForm({ settings }: { settings: AdminSettings }) {
  const t = useTranslations("admin.settings");
  const locale = useLocale();
  const { change, busy, failure } = useChange();
  const [saved, setSaved] = useState(() => toForm(settings, locale));
  const [form, setForm] = useState(saved);
  const [wrong, setWrong] = useState<Key[]>([]);
  const [done, setDone] = useState(false);
  const changed = JSON.stringify(form) !== JSON.stringify(saved);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const element = event.currentTarget;
    const { values, wrong } = read(form);
    setWrong(wrong);
    setDone(false);
    if (wrong.length > 0) {
      element.querySelector<HTMLElement>(`[name="${wrong[0]}"]`)?.focus();
      return;
    }
    const result = await change<AdminSettings>("PUT", "/settings", values);
    if (!result.ok) return;
    const now = toForm(result.data, locale);
    setSaved(now);
    setForm(now);
    setDone(true);
  }

  const field = (key: Key, more: object = {}) => (
    <TextField
      name={key}
      label={t(key)}
      value={form[key]}
      onChange={(value) => {
        setForm({ ...form, [key]: value });
        setWrong(wrong.filter((name) => name !== key));
        setDone(false);
      }}
      error={
        wrong.includes(key) ? t(key === "max_orders_per_day" ? "countError" : "error") : undefined
      }
      {...more}
    />
  );
  const empty = <p className="mt-1 text-muted">{t("empty")}</p>;

  return (
    <form noValidate onSubmit={save} className="flex flex-1 flex-col">
      <LeaveGuard active={changed && !busy} />
      <main className="flex flex-col gap-4 shell pt-4 pb-6">
        <p className="text-muted">{t("hint")}</p>
        {field("min_order_cents", { inputMode: "decimal" })}
        {field("delivery_fee_cents", { inputMode: "decimal" })}
        <div>
          {field("free_delivery_from_cents", { inputMode: "decimal" })}
          {empty}
        </div>
        <div>
          {field("max_orders_per_day", { inputMode: "numeric" })}
          {empty}
        </div>
        <h2 className="mt-2 text-[21px] font-extrabold">{t("notice")}</h2>
        {field("notice_de", { long: true, maxLength: 200 })}
        {field("notice_en", { long: true, maxLength: 200 })}
        {field("notice_until", { type: "date" })}
        <Failure failure={failure} />
      </main>
      <ActionBar>
        <p
          role="status"
          className={done ? "pb-2 text-center font-semibold text-aubergine" : "sr-only"}
        >
          {done && t("saved")}
        </p>
        <button type="submit" disabled={busy || !changed} className="btn bg-aubergine text-white">
          {t("save")}
        </button>
      </ActionBar>
    </form>
  );
}
