"use client";

import { useTranslations } from "next-intl";
import { useRef, useState } from "react";
import { MAX_ADDRESSES, type SavedAddress } from "@/lib/account";
import { FIELD } from "./admin/ui";

export type AddressRow = { id: number; label: string; address: string; room: string };

export const rowsOf = (addresses: SavedAddress[]): AddressRow[] =>
  addresses.map(({ label, address, room }, id) => ({
    id,
    label: label ?? "",
    address,
    room: room ?? "",
  }));

const LINK = "min-h-12 min-w-12 self-start font-bold text-aubergine underline underline-offset-3";

type Props = { rows: AddressRow[]; onChange: (rows: AddressRow[]) => void };

/** The further addresses of an account. The main one is part of the details. */
export function AddressFields({ rows, onChange }: Props) {
  const t = useTranslations();
  const add = useRef<HTMLButtonElement>(null);
  const [added, setAdded] = useState<number | null>(null);

  const field = (row: AddressRow, key: "label" | "address" | "room", maxLength: number) => (
    <div>
      <label htmlFor={`${key}-${row.id}`} className="mb-1 block font-bold">
        {key === "label" ? t("account.addressLabel") : t(`checkout.${key}`)}
      </label>
      <input
        id={`${key}-${row.id}`}
        value={row[key]}
        onChange={({ target }) =>
          onChange(rows.map((r) => (r.id === row.id ? { ...r, [key]: target.value } : r)))
        }
        autoFocus={key === "label" && row.id === added}
        autoComplete="off"
        required={key === "address"}
        pattern={key === "address" ? ".*\\S.*" : undefined} // not only spaces
        maxLength={maxLength}
        className={FIELD}
      />
    </div>
  );

  return (
    <>
      {rows.map((row, index) => (
        <fieldset key={row.id} className="rounded-card border border-line p-4">
          <legend className="px-1 font-extrabold">
            {t("account.further", { number: index + 1 })}
          </legend>
          <div className="flex flex-col gap-4">
            {field(row, "label", 50)}
            {field(row, "address", 200)}
            {field(row, "room", 50)}
            <button
              type="button"
              onClick={() => {
                onChange(rows.filter((r) => r.id !== row.id));
                // The pressed button disappears. At the limit, this one only comes back now.
                requestAnimationFrame(() => add.current?.focus());
              }}
              className={LINK}
            >
              {t("account.remove")}
            </button>
          </div>
        </fieldset>
      ))}
      {rows.length < MAX_ADDRESSES && (
        <button
          ref={add}
          type="button"
          onClick={() => {
            const id = Math.max(-1, ...rows.map((row) => row.id)) + 1;
            setAdded(id);
            onChange([...rows, { id, label: "", address: "", room: "" }]);
          }}
          className={LINK}
        >
          {t("account.addAddress")}
        </button>
      )}
    </>
  );
}
