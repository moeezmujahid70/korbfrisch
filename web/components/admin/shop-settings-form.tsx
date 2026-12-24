"use client";

import { useLocale, useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { euroText, parseEuro } from "@/lib/admin/money";
import type { AdminSettings } from "@/lib/admin/types";
import { useChange } from "@/lib/admin/use-change";
import { Failure } from "./failure";
import { TextField } from "./text-field";

const MAX_CENTS = 50_000;
const FIELDS = ["min_order_cents", "delivery_fee_cents"] as const;

export function ShopSettingsForm({ settings }: { settings: AdminSettings }) {
  const t = useTranslations("admin.settings");
  const locale = useLocale();
  const { change, busy, failure } = useChange();
  const [texts, setTexts] = useState({
    min_order_cents: euroText(settings.min_order_cents, locale),
    delivery_fee_cents: euroText(settings.delivery_fee_cents, locale),
  });
  const [checked, setChecked] = useState(false);
  const [saved, setSaved] = useState(false);
  const cents = (key: (typeof FIELDS)[number]) => {
    const value = parseEuro(texts[key]);
    return value !== null && value <= MAX_CENTS ? value : null;
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    setChecked(true);
    setSaved(false);
    if (FIELDS.some((key) => cents(key) === null)) return;
    const result = await change(
      "PUT",
      "/settings",
      Object.fromEntries(FIELDS.map((key) => [key, cents(key)])),
    );
    setSaved(result.ok);
  }

  return (
    <form
      onSubmit={save}
      noValidate
      className="flex flex-col gap-4 rounded-card border border-line bg-white p-4"
    >
      <h2 className="text-[21px] font-extrabold">{t("title")}</h2>
      {FIELDS.map((key) => (
        <TextField
          key={key}
          name={key}
          label={t(key)}
          inputMode="decimal"
          value={texts[key]}
          onChange={(value) => {
            setTexts({ ...texts, [key]: value });
            setSaved(false);
          }}
          error={checked && cents(key) === null ? t("error") : undefined}
        />
      ))}
      <p className="text-muted">{t("hint")}</p>
      <Failure failure={failure} />
      <p role="status" className={saved ? "font-semibold text-aubergine" : "sr-only"}>
        {saved && t("saved")}
      </p>
      <button
        type="submit"
        disabled={busy}
        className="btn border border-aubergine bg-white text-aubergine"
      >
        {t("save")}
      </button>
    </form>
  );
}
