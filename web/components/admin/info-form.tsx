"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import type { AdminInfo } from "@/lib/admin/types";
import { useChange } from "@/lib/admin/use-change";
import { ActionBar } from "./action-bar";
import { Failure } from "./failure";
import { LeaveGuard } from "./leave-guard";
import { PhotoField } from "./photo-field";
import { TextField } from "./text-field";

const TEXTS = ["halal_de", "halal_en"] as const;
type Key = "phone" | "email" | "telegram" | (typeof TEXTS)[number] | "halal_valid_until";
type Form = Record<Key, string>;

const toForm = (info: AdminInfo): Form => ({
  phone: info.phone ?? "",
  email: info.email ?? "",
  telegram: info.telegram ?? "",
  halal_de: info.halal_de ?? "",
  halal_en: info.halal_en ?? "",
  halal_valid_until: info.halal_valid_until ?? "",
});

export function InfoForm({ info }: { info: AdminInfo }) {
  const t = useTranslations("admin.info");
  const { change, busy, failure } = useChange();
  const [saved, setSaved] = useState(() => toForm(info));
  const [form, setForm] = useState(saved);
  const [wrong, setWrong] = useState<string[]>([]);
  const [done, setDone] = useState(false);
  const changed = JSON.stringify(form) !== JSON.stringify(saved);

  async function save(event: FormEvent) {
    event.preventDefault();
    setDone(false);
    const result = await change<AdminInfo>("PUT", "/info", form);
    if (!result.ok) {
      const { fields } = result.details;
      return setWrong(Array.isArray(fields) ? fields : []);
    }
    const now = toForm(result.data);
    setSaved(now);
    setForm(now);
    setWrong([]);
    setDone(true);
  }

  const field = (key: Key, more: object = {}) => (
    <TextField
      key={key}
      name={key}
      label={t(key)}
      value={form[key]}
      onChange={(value) => {
        setForm({ ...form, [key]: value });
        setWrong(wrong.filter((name) => name !== key));
        setDone(false);
      }}
      error={wrong.includes(key) ? t("check") : undefined}
      {...more}
    />
  );

  return (
    <form noValidate onSubmit={save} className="flex flex-1 flex-col">
      <LeaveGuard active={changed && !busy} />
      <main className="flex flex-col gap-4 shell pt-4 pb-6">
        <p className="text-muted">{t("hint")}</p>
        <h2 className="text-[21px] font-extrabold">{t("contact")}</h2>
        {field("phone", { type: "tel", maxLength: 40 })}
        {field("email", { type: "email", maxLength: 200 })}
        {field("telegram", { maxLength: 100 })}
        <p className="-mt-3 text-muted">{t("telegramHint")}</p>
        <h2 className="mt-2 text-[21px] font-extrabold">{t("halal")}</h2>
        <p className="text-muted">{t("halalHint")}</p>
        {TEXTS.map((key) => field(key, { long: true, maxLength: 2000 }))}
        {field("halal_valid_until", { type: "date" })}
        <h3 className="text-[18px] font-extrabold">{t("certificate")}</h3>
        <div className="-mx-4 -mt-4">
          <PhotoField
            name={t("certificate")}
            imageKey={info.certificate_key}
            path="/info/certificate"
            whole
          />
        </div>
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
