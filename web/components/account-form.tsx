"use client";

import { useTranslations } from "next-intl";
import { type FormEvent, type InputHTMLAttributes, useState } from "react";
import { type Account, detailsFrom } from "@/lib/account";
import { type Failure, send } from "@/lib/send";
import { useDraft } from "@/lib/use-draft";
import { AddressFields, rowsOf } from "./address-fields";
import { FIELD } from "./admin/ui";
import { Notice } from "./notice";

export function AccountForm({ account }: { account: Account }) {
  const t = useTranslations();
  const { update } = useDraft();
  const [rows, setRows] = useState(() => rowsOf(account.addresses));
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const wrongPhone =
    failure?.code === "invalid" && (failure.details.fields as string[]).includes("phone");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    setSaved(false);
    setFailure(null);
    const result = await send<Account>("PUT", "/account", {
      ...data,
      payment_method: data.payment_method ?? null,
      addresses: rows.map(({ label, address, room }) => ({ label, address, room })),
    });
    setBusy(false);
    if (result.ok) {
      setSaved(true);
      setRows(rowsOf(result.data.addresses));
      update(detailsFrom(result.data)); // the order form in this tab
      return;
    }
    setFailure(result);
    if (result.code === "invalid") form.querySelector<HTMLElement>("[name=phone]")?.focus();
  }

  const field = (
    key: "name" | "phone" | "address" | "room",
    attributes: InputHTMLAttributes<HTMLInputElement>,
  ) => (
    <div>
      <label htmlFor={key} className="mb-1 block font-bold">
        {t(`checkout.${key}`)}
      </label>
      <input
        id={key}
        name={key}
        defaultValue={account[key] ?? ""}
        className={FIELD}
        {...attributes}
      />
    </div>
  );

  return (
    <form
      method="post"
      onSubmit={submit}
      onChange={() => setSaved(false)}
      className="mt-2 flex flex-col gap-4"
    >
      <div>
        <h2 className="text-[21px] font-extrabold">{t("account.details")}</h2>
        <p className="text-muted">{t("account.hint")}</p>
      </div>
      {field("name", { autoComplete: "name", maxLength: 100 })}
      <div>
        {field("phone", {
          type: "tel",
          autoComplete: "tel",
          maxLength: 40,
          "aria-invalid": wrongPhone || undefined,
          "aria-describedby": wrongPhone ? "phone-error" : undefined,
        })}
        {wrongPhone && (
          <p id="phone-error" className="mt-1 font-semibold text-aubergine">
            {t("errors.phone")}
          </p>
        )}
      </div>
      {field("address", { autoComplete: "street-address", maxLength: 200 })}
      {field("room", { autoComplete: "off", maxLength: 50 })}
      <AddressFields
        rows={rows}
        onChange={(changed) => {
          setRows(changed);
          setSaved(false);
        }}
      />
      <fieldset>
        <legend className="mb-1 font-bold">{t("account.payment")}</legend>
        <div className="grid grid-cols-2 gap-2">
          {(["cash", "bank_transfer"] as const).map((method) => (
            <label
              key={method}
              className="flex min-h-13 cursor-pointer items-center justify-center rounded-field border-2 border-line bg-white px-2 text-center font-bold has-checked:border-aubergine has-checked:bg-lilac has-checked:text-aubergine has-focus-visible:outline-3 has-focus-visible:outline-saffron"
            >
              <input
                type="radio"
                name="payment_method"
                value={method}
                className="sr-only"
                defaultChecked={account.payment_method === method}
              />
              {t(`checkout.${method}`)}
            </label>
          ))}
        </div>
      </fieldset>
      {failure && !wrongPhone && (
        <Notice role="alert">
          {t(`login.failure.${failure.code === "login_required" ? "login_required" : "network"}`)}
        </Notice>
      )}
      <button type="submit" disabled={busy} className="btn bg-aubergine text-white">
        {t("account.save")}
      </button>
      <p role="status" className="text-center font-bold empty:hidden">
        {saved && t("account.saved")}
      </p>
    </form>
  );
}
