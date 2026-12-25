"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, useState } from "react";
import { Link } from "@/i18n/navigation";
import type { AdminLegal } from "@/lib/admin/types";
import { useChange } from "@/lib/admin/use-change";
import type { LegalKind } from "@/lib/api";
import { openPoints } from "@/lib/legal-text";
import { Notice } from "../notice";
import { ActionBar } from "./action-bar";
import { Failure } from "./failure";
import { LeaveGuard } from "./leave-guard";
import { Switch } from "./switch";
import { TextField } from "./text-field";

const TEXTS = ["text_de", "text_en"] as const;

const toForm = ({ text_de, text_en, published }: AdminLegal) => ({ text_de, text_en, published });

export function LegalForm({ kind, page }: { kind: LegalKind; page: AdminLegal }) {
  const t = useTranslations("admin.legal");
  const { change, busy, failure } = useChange();
  const [saved, setSaved] = useState(() => toForm(page));
  const [form, setForm] = useState(saved);
  const [done, setDone] = useState(false);
  const changed = JSON.stringify(form) !== JSON.stringify(saved);

  const update = (changes: Partial<typeof form>) => {
    setForm({ ...form, ...changes });
    setDone(false);
  };

  async function save(event: FormEvent) {
    event.preventDefault();
    setDone(false);
    const result = await change<AdminLegal>("PUT", `/legal/${kind}`, form);
    if (!result.ok) return;
    const now = toForm(result.data);
    setSaved(now);
    setForm(now);
    setDone(true);
  }

  return (
    <form noValidate onSubmit={save} className="flex flex-1 flex-col">
      <LeaveGuard active={changed && !busy} />
      <main className="flex flex-col gap-4 shell pt-4 pb-6">
        <Notice>{t("advice")}</Notice>
        <p className="text-muted">{t("format")}</p>
        {!form.text_de && !form.text_en && (
          <button
            type="button"
            onClick={() => update({ text_de: page.draft_de, text_en: page.draft_en })}
            className="btn border border-aubergine bg-white text-aubergine"
          >
            {t("insertDraft")}
          </button>
        )}
        {TEXTS.map((key) => {
          const open = openPoints(form[key]);
          return (
            <div key={key} className="[&_textarea]:min-h-80">
              <TextField
                name={key}
                label={t(key)}
                value={form[key]}
                onChange={(value) => update({ [key]: value })}
                maxLength={50_000}
                long
              />
              {open > 0 && <p className="mt-1 font-semibold">{t("openPoints", { count: open })}</p>}
            </div>
          );
        })}
        <div className="rounded-card border border-line bg-white px-4 py-2">
          <Switch
            label={t("published")}
            checked={form.published}
            onChange={(published) => update({ published })}
          />
        </div>
        {saved.published && (
          <Link
            href={`/legal/${kind}`}
            className="inline-flex min-h-12 items-center font-semibold text-aubergine underline underline-offset-3"
          >
            {t("view")}
          </Link>
        )}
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
